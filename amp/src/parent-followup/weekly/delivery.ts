/**
 * Queues and sends an issue of AMP Weekly in the follow-up job
 * (docs/weekly-mail.md). It is one mail to many people at a set time, so it
 * has its own lane beside the automatic notes: its own audience
 * (audience.ts), its own pace, and a stop that works in the middle of an
 * issue. A send itself is the worker's: one row per account and issue, the
 * address's lock, one immutable payload, one provider key per row, and one
 * record of what went (worker.ts).
 */
import type { Pool, PoolClient } from "pg";
import { clearFirstName, type FollowupMail, type MailConfig } from "../mail.js";
import { WEEKLY_PREFIX } from "../contracts.js";
import { STAGE_ORDER, lastMail, mailLockKey, mailWait } from "../ledger.js";
import { accountProgram } from "../program.js";
import {
  ACQUISITION_MAIL_LIVE,
  ProviderSetupError,
  abandonRow,
  deferRow,
  dispatchRow,
  leaseRow,
  providerDisclosed,
  settleRow,
  stopRow,
  type Delivery,
  type LeasedRow,
  type Transport,
} from "../worker.js";
import { WEEKLY_HOLD, queueWeekly } from "./audience.js";
import { loadIssues, type WeeklyIssue } from "./issue.js";
import { imageUrl, weeklyMail } from "./mail.js";

/** The frame of words around an issue (mail.ts). */
export const WEEKLY_TEMPLATE = "weekly-v1";

/** An issue starts within this long of its time or not at all: switching the
 * weekly on, or a late release, never sends an old issue. */
export const START_HOURS = 6;
/** What has not gone by then stays unsent. Long enough for an issue on the
 * provider's free plan to reach its third day's quota (below). */
export const SEND_HOURS = 36;

/** At most this many copies a run, a run a minute. */
export const WEEKLY_PER_RUN = 20;
/** Between two copies: two a second at most. The provider allows a team ten
 * requests a second across all its keys, and sign-in and purchase mail need
 * theirs meanwhile (https://resend.com/docs/api-reference/rate-limit). */
export const WEEKLY_SPACING_MS = 500;

/** The provider's free plan sends 100 mails a day, reset at midnight UTC;
 * its paid plans have no daily limit
 * (https://resend.com/docs/knowledge-base/account-quotas-and-limits). On the
 * free plan every answer says how much of the day is used, and the weekly
 * leaves this much of it for sign-in, consent and purchase mail. */
export const FREE_PLAN_DAILY = 100;
export const FREE_PLAN_RESERVE = 30;

const HOUR = 3600_000;

/** The operator's stop (pipeline command `hold-weekly`): while one is open,
 * nothing of the weekly is queued or sent. */
const HELD =
  "EXISTS(SELECT 1 FROM amp_weekly_holds h WHERE h.released_at IS NULL)";
const held = async (db: Pool | PoolClient) =>
  (await db.query(`SELECT ${HELD} AS held`)).rows[0].held === true;

/** Whether the picture an issue points at is being served. */
export type PictureCheck = (url: string) => Promise<boolean>;
const pictureServed: PictureCheck = async (url) => {
  try {
    const response = await fetch(url, {
      method: "HEAD",
      signal: AbortSignal.timeout(10_000),
    });
    return (
      response.ok &&
      (response.headers.get("content-type") ?? "").startsWith("image/")
    );
  } catch {
    return false;
  }
};

/** Whether an issue has something to do now: to be queued, once, for everyone
 * who gets it, or copies due. */
async function agenda(pool: Pool, issue: WeeklyIssue) {
  const { rows } = await pool.query<{ queued: boolean; due: boolean }>(
    `SELECT EXISTS(SELECT 1 FROM amp_parent_followup_outbox WHERE stage=$1) AS queued,
       EXISTS(SELECT 1 FROM amp_parent_followup_outbox WHERE stage=$1 AND accepted_at IS NULL AND stopped_at IS NULL
         AND available_at<=now() AND (lease_until IS NULL OR lease_until<=now())) AS due`,
    [issue.key],
  );
  const age = Date.now() - issue.sendAt.getTime();
  return {
    queue: !rows[0]!.queued && age >= 0 && age < START_HOURS * HOUR,
    due: rows[0]!.due,
  };
}

/** Stops for good what is queued and unsent of any issue, for one reason: a
 * row past its deadline, or all of them. It asks no issue's file, so an issue
 * that was renamed or taken out of the release leaves nothing open: an open
 * record would hold every other message to that person (ledger.ts). */
async function stopQueued(pool: Pool, reason: "window-ended" | "stage-off") {
  const { rows } = await pool.query<{ n: number }>(
    `WITH stopped AS (UPDATE amp_parent_followup_outbox SET stopped_at=now(),stopped_reason=$1,lease_until=NULL
         WHERE stage LIKE '${WEEKLY_PREFIX}%' AND accepted_at IS NULL AND stopped_at IS NULL
           AND (lease_until IS NULL OR lease_until<=now()) AND ($1='stage-off' OR send_by<=now()) RETURNING id),
       given AS (UPDATE amp_acquisition_messages SET status='cancelled'
         WHERE outbox_id IN (SELECT id FROM stopped) AND status='sending')
     SELECT count(*)::int AS n FROM stopped`,
    [reason],
  );
  return rows[0]!.n;
}

/** A queued row with its reader and its gates, as of now. */
const ROW = `SELECT o.id,o.user_id,o.stage,o.payload,o.attempts,o.first_dispatch_at,o.send_by,
    p.email,p.unsubscribe_token,u.name AS account_name,
    ${WEEKLY_HOLD("o.stage", "o.id")} AS hold,
    a.answers,a.child_answers
  FROM amp_parent_followup_outbox o JOIN amp_auth_users u ON u.id=o.user_id
  LEFT JOIN amp_parent_followups p ON p.user_id=u.id
  LEFT JOIN amp_acquisition_contacts c ON c.user_id=u.id
  LEFT JOIN amp_account_classifications k ON k.user_id=u.id
  CROSS JOIN LATERAL (SELECT count(*)::int AS answers,(count(*) FILTER (WHERE NOT l.adult))::int AS child_answers
    FROM amp_learners l JOIN amp_attempts t ON t.learner_id=l.id
    WHERE l.account_id='amp|'||u.id AND l.deleted_at IS NULL AND NOT l.simulation) a`;
interface Row {
  id: string;
  user_id: string;
  stage: string;
  payload: FollowupMail | null;
  attempts: number;
  first_dispatch_at: Date | null;
  send_by: Date;
  email: string;
  unsubscribe_token: string;
  account_name: string | null;
  hold: string | null;
  answers: number;
  child_answers: number;
}

/** Why a row may not go, or null: the audience's own rule, asked again, then
 * the limits every row has (worker.ts `stopReason`): a retry repeats the same
 * key only while the provider still remembers it. */
export function weeklyStop(
  row: Pick<Row, "hold" | "send_by" | "attempts" | "first_dispatch_at">,
  live: boolean,
): string | null {
  if (!live) return "founder-managed";
  if (row.hold) return row.hold;
  if (row.send_by.getTime() <= Date.now()) return "window-ended";
  if (row.attempts >= 8) return "attempts-exhausted";
  if (
    row.first_dispatch_at &&
    Date.now() - row.first_dispatch_at.getTime() >= 23 * HOUR - 15_000
  )
    return "retry-window-ended";
  return null;
}

/** Puts a leased row back in the queue as if this attempt had not been made:
 * the provider certainly has not taken it. Its record is given back too,
 * unless an earlier attempt's outcome is still unknown. */
export async function returnRow(pool: Pool, { id, lease }: LeasedRow) {
  await pool.query(
    `WITH back AS (UPDATE amp_parent_followup_outbox SET attempts=attempts-1,
         first_dispatch_at=CASE WHEN attempts=1 THEN NULL ELSE first_dispatch_at END,
         available_at=now()+interval '1 minute',lease_until=NULL
       WHERE id=$1 AND lease_id=$2 AND accepted_at IS NULL AND stopped_at IS NULL
       RETURNING id,attempts)
     UPDATE amp_acquisition_messages m SET status='cancelled' FROM back
     WHERE m.outbox_id=back.id AND m.status='sending' AND back.attempts=0`,
    [id, lease],
  );
}

type Step = {
  delivery: Delivery;
  /** The provider was asked. */
  offered?: true;
  dailyUsed?: number;
  limited?: "rate" | "quota";
};

/** Sends one due copy of an issue, or says why it did not go. */
async function deliverOne(
  pool: Pool,
  config: MailConfig,
  send: Transport,
  issue: WeeklyIssue,
  live: boolean,
): Promise<Step | null> {
  const db = await pool.connect();
  let job: LeasedRow;
  try {
    await db.query("BEGIN");
    const claim = (
      await db.query<{ id: string; email: string }>(
        `SELECT o.id,p.email FROM amp_parent_followup_outbox o JOIN amp_parent_followups p ON p.user_id=o.user_id
         WHERE o.stage=$1 AND o.accepted_at IS NULL AND o.stopped_at IS NULL AND o.available_at<=now()
           AND (o.lease_until IS NULL OR o.lease_until<=now()) AND NOT ${HELD}
         ORDER BY o.available_at,o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED`,
        [issue.key],
      )
    ).rows[0];
    if (!claim) {
      await db.query("COMMIT");
      return null;
    }
    // Every other sender to this address waits here (ledger.ts), so what is
    // read next stays true until this row's claim is on record.
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      mailLockKey(claim.email),
    ]);
    const row = (await db.query<Row>(`${ROW} WHERE o.id=$1`, [claim.id]))
      .rows[0]!;
    const reason = weeklyStop(row, live);
    if (reason) {
      await stopRow(db, row.id, reason);
      await db.query("COMMIT");
      return { delivery: { stopped: reason } };
    }
    // One message at a time: it waits for any other, and any automatic note
    // due now goes first.
    const ledger = (
      await db.query(
        `SELECT mail.last_at,mail.in_flight,now() AS now,
           EXISTS(SELECT 1 FROM amp_parent_followup_outbox s JOIN amp_parent_followups sp ON sp.user_id=s.user_id
             WHERE s.id<>o.id AND (s.user_id=o.user_id OR lower(sp.email)=lower(p.email)) AND s.stage=ANY($2::text[])
               AND s.accepted_at IS NULL AND s.stopped_at IS NULL AND s.available_at<=now()) AS earlier_due
         FROM amp_parent_followup_outbox o JOIN amp_parent_followups p ON p.user_id=o.user_id
         CROSS JOIN LATERAL ${lastMail("o.user_id", "p.email", { exceptOutbox: "o.id" })} mail
         WHERE o.id=$1`,
        [row.id, STAGE_ORDER],
      )
    ).rows[0];
    const wait = mailWait({
      lastAt: ledger.last_at,
      inFlight: ledger.in_flight,
      earlierDue: ledger.earlier_due,
      now: ledger.now,
    });
    if (wait) {
      await deferRow(db, row.id, wait.until);
      await db.query("COMMIT");
      return { delivery: { deferred: wait.reason } };
    }
    const mail =
      row.payload ??
      weeklyMail(
        config,
        issue,
        { email: row.email, token: row.unsubscribe_token },
        {
          firstName: clearFirstName(row.account_name),
          answered: row.answers > 0,
          answers:
            row.child_answers && !(await providerDisclosed(db))
              ? null
              : row.answers,
          fundsProgram: await accountProgram(db, row.user_id),
        },
      );
    job = await leaseRow(db, row, mail, {
      purpose: "followup",
      intentKey: issue.key,
      approvedAt: ledger.now,
      // The words were reviewed in the repository: which ones went out.
      approval: `issue:${issue.key}:${issue.digest}`,
    });
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
  // The last look before it leaves; a request in flight cannot be recalled.
  if (await held(pool)) {
    await returnRow(pool, job);
    return { delivery: { deferred: "weekly-held" } };
  }
  const fresh = (
    await pool.query<Row>(
      `${ROW} WHERE o.id=$1 AND o.lease_id=$2
        AND o.lease_until>now()+interval '15 seconds' AND o.accepted_at IS NULL AND o.stopped_at IS NULL`,
      [job.id, job.lease],
    )
  ).rows[0];
  if (!fresh || weeklyStop({ ...fresh, attempts: fresh.attempts - 1 }, live))
    return { delivery: await abandonRow(pool, job) };
  const answer = await dispatchRow(send, job);
  if (answer && "limited" in answer) {
    await returnRow(pool, job);
    return {
      delivery: { deferred: `provider-${answer.limited}-limit` },
      offered: true,
      limited: answer.limited,
    };
  }
  return {
    delivery: await settleRow(pool, job, answer),
    offered: true,
    ...(answer && "accepted" in answer && answer.dailyUsed !== undefined
      ? { dailyUsed: answer.dailyUsed }
      : {}),
  };
}

/** The provider's next day: midnight UTC. */
export const nextQuotaDay = () => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
};

/** Leaves the rest of an issue queued until `until`. */
const pauseIssue = (pool: Pool, issue: WeeklyIssue, until: Date) =>
  pool.query(
    `UPDATE amp_parent_followup_outbox SET available_at=greatest(available_at,$2::timestamptz)
     WHERE stage=$1 AND accepted_at IS NULL AND stopped_at IS NULL AND (lease_until IS NULL OR lease_until<=now())`,
    [issue.key, until],
  );

export interface WeeklyRun {
  /** Switched on, and not held by the operator. */
  state: "off" | "held" | "on";
  queued: number;
  sent: number;
  unclear: number;
  stopped: Record<string, number>;
  deferred: Record<string, number>;
  /** Why the run ended early, when it did. */
  ended: string | null;
  /** Something an operator should look at: the job exits 1. */
  failed: boolean;
}

export interface WeeklyOptions {
  /** `weekly` is in `AMP_PARENT_FOLLOWUP_STAGES` (contracts.ts). */
  on: boolean;
  issues?: () => readonly WeeklyIssue[];
  served?: PictureCheck;
  live?: boolean;
  limit?: number;
  spacingMs?: number;
  /** No copy is started after this instant: the job has a deadline. */
  until?: number;
  log?: (line: string) => void;
}

/** The weekly's part of one run of the job: queue the issue whose time has
 * come, then send what is due, a little at a time. Counts only, never an
 * address. */
export async function runWeekly(
  pool: Pool,
  config: MailConfig,
  send: Transport,
  {
    on,
    issues = loadIssues,
    served = pictureServed,
    live = ACQUISITION_MAIL_LIVE,
    limit = WEEKLY_PER_RUN,
    spacingMs = WEEKLY_SPACING_MS,
    until = Infinity,
    log = (line) => console.error(line),
  }: WeeklyOptions,
): Promise<WeeklyRun> {
  const run: WeeklyRun = {
    state: "on",
    queued: 0,
    sent: 0,
    unclear: 0,
    stopped: {},
    deferred: {},
    ended: null,
    failed: false,
  };
  const report = (severity: string, event: string, detail: object) =>
    log(JSON.stringify({ event: `weekly-${event}`, severity, ...detail }));
  const stopAll = async (reason: "window-ended" | "stage-off") => {
    const stopped = await stopQueued(pool, reason);
    if (stopped) run.stopped[reason] = stopped;
  };
  if (!on) {
    // Switched off, what is still queued stops for good, as any stage's rows
    // do (worker.ts). To pause an issue and go on with it, hold it.
    run.state = "off";
    await stopAll("stage-off");
    return run;
  }
  await stopAll("window-ended");
  if (await held(pool)) {
    run.state = "held";
    return run;
  }
  const now = Date.now();
  // Past its last copy's deadline an issue has nothing left to do.
  const current = issues().filter(
    ({ sendAt }) =>
      sendAt.getTime() <= now && now < sendAt.getTime() + SEND_HOURS * HOUR,
  );
  let offered = 0;
  for (const issue of current) {
    const { queue, due } = await agenda(pool, issue);
    if (!queue && !due) continue;
    // Asked again in every run that sends: an issue may be corrected while
    // it goes out, and a letter to everyone never goes with a hole in it.
    const picture = imageUrl(config.origin, issue);
    if (picture && !(await served(picture))) {
      run.failed = true;
      report("ERROR", "picture-missing", { issue: issue.key });
      continue;
    }
    if (queue)
      run.queued += await queueWeekly(pool, {
        key: issue.key,
        template: WEEKLY_TEMPLATE,
        sendAt: issue.sendAt,
        sendBy: new Date(issue.sendAt.getTime() + SEND_HOURS * HOUR),
        subject: issue.content.subject,
      });
    // A row that stops or waits costs the provider nothing, so only copies
    // offered to it count toward the pace; the bound is on all of them.
    for (let looked = 0; looked < 20 * limit && !run.ended; looked++) {
      if (offered >= limit) run.ended = "run-full";
      else if (Date.now() >= until) run.ended = "out-of-time";
      if (run.ended) break;
      let step: Step | null;
      try {
        step = await deliverOne(pool, config, send, issue, live);
      } catch (error) {
        if (!(error instanceof ProviderSetupError)) throw error;
        run.unclear++;
        run.failed = true;
        run.ended = `provider-${error.status}`;
        report("ERROR", "provider-setup", { status: error.status });
        break;
      }
      if (!step) break;
      const { delivery } = step;
      if ("sent" in delivery) run.sent++;
      else if ("unclear" in delivery) {
        // The provider did not answer: the rest waits for the next run.
        run.unclear++;
        run.ended = "provider-unclear";
      } else if ("deferred" in delivery) {
        run.deferred[delivery.deferred] =
          (run.deferred[delivery.deferred] ?? 0) + 1;
        if (delivery.deferred === "weekly-held") run.ended = "weekly-held";
      } else
        run.stopped[delivery.stopped] =
          (run.stopped[delivery.stopped] ?? 0) + 1;
      if (step.limited === "rate") run.ended = "provider-rate-limit";
      if (step.limited === "quota") {
        // The day's (or month's) mail is spent, for sign-in mail too.
        run.ended = "provider-quota";
        run.failed = true;
        await pauseIssue(pool, issue, nextQuotaDay());
        report("ERROR", "provider-quota", { until: nextQuotaDay() });
      } else if (
        step.dailyUsed !== undefined &&
        step.dailyUsed >= FREE_PLAN_DAILY - FREE_PLAN_RESERVE
      ) {
        run.ended = "free-plan-reserve";
        await pauseIssue(pool, issue, nextQuotaDay());
        report("WARNING", "free-plan-reserve", {
          used: step.dailyUsed,
          until: nextQuotaDay(),
        });
      }
      if (step.offered) {
        offered++;
        if (!run.ended && spacingMs)
          await new Promise((resolve) => setTimeout(resolve, spacingMs));
      }
    }
    if (run.ended) break;
  }
  return run;
}
