/**
 * The place rule's part of the follow-up job (docs/research-join.md,
 * "Keeping a place"): tells a quiet study account that its place will
 * lapse, reminds it, lapses it, and sends the three mails. Off unless
 * `AMP_PARENT_FOLLOWUP_STAGES` names `study_lapse`, and until each of its
 * three templates has the founder's approval: then nothing is read, queued,
 * sent or lapsed.
 *
 * Like the weekly it is a lane of its own beside the automatic notes
 * (weekly/delivery.ts): the notes' worker never claims its rows, and a send
 * is the worker's own (one row per notice and kind, the address's lock, one
 * immutable payload, one provider key per row, one record in the founder's
 * ledger). What differs is who may be written to. The first notice and the
 * lapse note are about the account's access, so they go to an account that
 * stopped the optional mail too (mail.ts cites the law); the last reminder
 * does not.
 *
 * One run: read a slice of the accounts that hold a place and decide each
 * (research/place-rule.ts), act on at most `PLACE_ACTIONS_PER_RUN`, then
 * send the mails that are due, a few at a time. Every step can be repeated:
 * a notice is one open row per account, a mail one outbox row per notice
 * and kind, and a lapse is decided again under the account's lock.
 */
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { endStudyAccess } from "../../access-grants/repository.js";
import { JOIN_STUDY } from "../../research/join-terms.js";
import {
  PLACE_DEFAULT_ZONE,
  PLACE_SLICES,
  PLACE_ZONE,
  PLACE_HAS_CLASS,
  dayIn,
  decidePlace,
  lapseAt,
  placeMailStage,
  placeTemplatesApproved,
  quietSince,
  readPlaces,
  type PlaceRow,
} from "../../research/place-rule.js";
import { PLACE_ACTIVITY, STUDY_ONLY } from "../audience.js";
import {
  POSSIBLY_A_CHILD,
  STUDY_PLACE_PREFIX,
  STUDY_PLACE_TEMPLATES,
  WEEKLY_PREFIX,
  type StudyPlaceMailKind,
} from "../contracts.js";
import {
  MAIL_CAP,
  STAGE_ORDER,
  lastMail,
  mailLockKey,
  mailWait,
} from "../ledger.js";
import { clearFirstName, type FollowupMail, type MailConfig } from "../mail.js";
import { returnRow } from "../weekly/delivery.js";
import {
  ACQUISITION_MAIL_LIVE,
  ProviderSetupError,
  abandonRow,
  deferRow,
  dispatchRow,
  leaseRow,
  settleRow,
  stopRow,
  type Delivery,
  type LeasedRow,
  type Transport,
} from "../worker.js";
import { placeMail } from "./mail.js";

/** At most this many accounts are told, reminded, lapsed or closed a run. */
export const PLACE_ACTIONS_PER_RUN = 300;
/** At most this many of its mails a run, a run a minute. */
export const PLACE_MAILS_PER_RUN = 20;
/** Between two mails (the weekly's pace, weekly/delivery.ts). */
export const PLACE_SPACING_MS = 500;
/** How long a first notice waits when the person has had `MAIL_CAP`
 * messages in the cap's days, or a hand message in the last three: it goes
 * later, and the account's time runs from when it does. */
export const PLACE_NOTICE_WAIT_HOURS = 24;

const HOUR = 3600_000;

export interface PlaceRun {
  /** `off`: the stage is not switched on. `unapproved`: a template waits
   * for its approval. Either way nothing was read or done. */
  state: "off" | "unapproved" | "on";
  /** Accounts holding a place that this run read (one slice of them). */
  read: number;
  /** Told: a notice made, its mail queued or, with no confirmed address,
   * shown in the app. */
  noticed: number;
  /** The last reminder queued. */
  reminded: number;
  lapsed: number;
  /** Told, with the mail not accepted yet: none of these can lapse. */
  waiting: number;
  /** A notice closed: the account practiced, or the rule no longer reads it. */
  closed: number;
  /** Mails the provider accepted. */
  sent: number;
  unclear: number;
  stopped: Record<string, number>;
  deferred: Record<string, number>;
  /** Left for a later run: over this run's limit. */
  over: number;
  /** Something an operator should look at: the job exits 1. */
  failed: boolean;
}

export interface PlaceOptions {
  /** `study_lapse` is in `AMP_PARENT_FOLLOWUP_STAGES` (contracts.ts). */
  on: boolean;
  study?: string;
  live?: boolean;
  /** Which slice of the holders to read; null reads all (tests). A run of
   * the job reads one at random, so each account is read every few runs. */
  slice?: number | null;
  actions?: number;
  mails?: number;
  spacingMs?: number;
  /** No mail is started after this instant: the job has a deadline. */
  until?: number;
  log?: (line: string) => void;
}

const bump = (counts: Record<string, number>, key: string) => {
  counts[key] = (counts[key] ?? 0) + 1;
};
const userOf = (accountId: string) => accountId.slice(4);

/** A notice counts from when the founder's ledger shows the provider took
 * its mail: copied to the notice here, so the rule reads one table. */
const syncNoticed = (pool: Pool, study: string) =>
  pool.query(
    `UPDATE amp_study_place_notices n SET noticed_at=m.sent_at
     FROM amp_parent_followup_outbox o JOIN amp_acquisition_messages m ON m.outbox_id=o.id AND m.status='sent'
     WHERE n.study=$1 AND n.closed_at IS NULL AND n.noticed_at IS NULL AND n.channel='mail'
       AND o.user_id=substr(n.account_id,5) AND o.stage='${STUDY_PLACE_PREFIX}notice-'||replace(n.id::text,'-','')`,
    [study],
  );

/** Queues one of a notice's mails: one row per notice and kind. */
const queueMail = (
  db: Pick<PoolClient, "query">,
  accountId: string,
  noticeId: string,
  kind: StudyPlaceMailKind,
  sendBy: Date | null,
) =>
  db.query(
    `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,available_at,send_by,moment_at)
     VALUES($1,$2,$3,$4,now(),COALESCE($5::timestamptz,now()+interval '1 year'),now())
     ON CONFLICT(user_id,stage) DO NOTHING`,
    [
      randomUUID(),
      userOf(accountId),
      placeMailStage(kind, noticeId),
      STUDY_PLACE_TEMPLATES[kind],
      sendBy,
    ],
  );

/** One transaction under the account's lock, the one every change to its
 * study access takes (family/repository.ts `transaction`). */
async function locked<T>(
  pool: Pool,
  accountId: string,
  action: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout='5s'");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      accountId,
    ]);
    const result = await action(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Tells an account: the notice row, and its mail when it has a confirmed
 * address. An account without one is told in the app alone, from now. */
async function tell(pool: Pool, study: string, accountId: string) {
  return locked(pool, accountId, async (client) => {
    // Decided again under the lock: an answer, a plan bought or sharing
    // stopped since the run read the account means no notice.
    const row = (await readPlaces(client, study, { accountId }))[0];
    const decision = row && decidePlace(row);
    if (!row || decision?.action !== "notice") return false;
    const id = randomUUID();
    const made = await client.query(
      `INSERT INTO amp_study_place_notices(id,account_id,study,quiet_since,channel,notice_days,zone,noticed_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,CASE WHEN $5='app' THEN now() END)
       ON CONFLICT(account_id,study) WHERE closed_at IS NULL DO NOTHING`,
      [
        id,
        accountId,
        study,
        decision.since,
        decision.channel,
        decision.days,
        // The zone its days are named in, from now on (migration 0212).
        row.zone ?? PLACE_DEFAULT_ZONE,
      ],
    );
    if (!made.rowCount) return false;
    if (decision.channel === "mail")
      await queueMail(client, accountId, id, "notice", null);
    return true;
  });
}

/** Queues the last reminder, once, to go before the place's last day ends. */
async function remind(pool: Pool, row: PlaceRow, until: Date) {
  return locked(pool, row.account_id, async (client) => {
    const marked = await client.query(
      "UPDATE amp_study_place_notices SET reminded_at=now() WHERE id=$1 AND closed_at IS NULL AND lapsed_at IS NULL AND reminded_at IS NULL",
      [row.notice_id],
    );
    if (!marked.rowCount) return false;
    await queueMail(client, row.account_id, row.notice_id!, "reminder", until);
    return true;
  });
}

/** Closes a notice that no longer counts, and stops what is unsent of it. */
async function close(
  pool: Pool,
  row: PlaceRow,
  reason: "practiced" | "exempt" | "unsent",
) {
  return locked(pool, row.account_id, async (client) => {
    const closed = await client.query(
      "UPDATE amp_study_place_notices SET closed_at=now(),closed_reason=$2 WHERE id=$1 AND closed_at IS NULL AND lapsed_at IS NULL",
      [row.notice_id, reason],
    );
    if (!closed.rowCount) return false;
    await client.query(
      `WITH stopped AS (UPDATE amp_parent_followup_outbox SET stopped_at=now(),stopped_reason='notice-closed',lease_until=NULL
         WHERE user_id=$1 AND stage=ANY($2::text[]) AND accepted_at IS NULL AND stopped_at IS NULL
           AND (lease_until IS NULL OR lease_until<=now()) RETURNING id)
       UPDATE amp_acquisition_messages SET status='cancelled' WHERE outbox_id IN (SELECT id FROM stopped) AND status='sending'`,
      [
        userOf(row.account_id),
        (["notice", "reminder"] as const).map((kind) =>
          placeMailStage(kind, row.notice_id!),
        ),
      ],
    );
    return true;
  });
}

/** Lapses a place: free study access ends (`endStudyAccess`, and with it
 * the hold on the account's class, migration 0211), the notice says when,
 * and the lapse note is queued. The choice to share stays in force and
 * nothing of the account's history changes. Decided again under the
 * account's lock, so an answer a moment ago, or a second run, changes
 * nothing. */
export async function lapsePlace(pool: Pool, study: string, accountId: string) {
  return locked(pool, accountId, async (client) => {
    const row = (await readPlaces(client, study, { accountId }))[0];
    if (!row || decidePlace(row).action !== "lapse") return false;
    const marked = await client.query(
      "UPDATE amp_study_place_notices SET lapsed_at=now() WHERE id=$1 AND closed_at IS NULL AND lapsed_at IS NULL AND noticed_at IS NOT NULL",
      [row.notice_id],
    );
    if (!marked.rowCount) return false;
    await endStudyAccess(client, accountId, study);
    if (row.notice_channel === "mail")
      await queueMail(client, accountId, row.notice_id!, "lapsed", null);
    return true;
  });
}

/** A queued mail of the rule with its reader, its notice and its gates, as
 * of now. */
const ROW = `SELECT o.id,o.user_id,o.stage,o.payload,o.attempts,o.first_dispatch_at,o.send_by,
    p.email,p.unsubscribe_token,p.unsubscribed_at IS NOT NULL AS unsubscribed,
    u.email AS current_email,u."emailVerified" AS verified,u.name AS account_name,
    c.user_id IS NOT NULL AS has_contact,c.suppressed_at IS NOT NULL AS suppressed,c.hold_reason IS NOT NULL AS held,
    (SELECT b.delivery_status FROM amp_parent_followup_outbox b WHERE b.user_id=o.user_id
      AND b.delivery_status IN ('bounced','complained') ORDER BY b.delivery_status_at LIMIT 1) AS undeliverable,
    k.category,
    ${POSSIBLY_A_CHILD("'amp|'||o.user_id")} AS possibly_child,
    EXISTS(SELECT 1 FROM amp_people pe JOIN amp_org_roles ro ON ro.person_id=pe.id AND ro.role='student'
      WHERE pe.account_id='amp|'||o.user_id) AS student,
    n.id AS notice_id,n.study,n.channel,n.notice_days,n.created_at AS notice_created_at,n.noticed_at,
    n.lapsed_at,n.closed_at,
    (SELECT sc.consented_at FROM amp_research_consents sc WHERE sc.account_id=n.account_id AND sc.study=n.study
      AND sc.withdrawn_at IS NULL) AS consented_at,
    (SELECT max(r.restored_at) FROM amp_study_place_notices r WHERE r.account_id=n.account_id AND r.study=n.study) AS restored_at,
    ${PLACE_ACTIVITY("'amp|'||o.user_id")} AS last_at,
    COALESCE(n.zone,${PLACE_ZONE("'amp|'||o.user_id")}) AS zone,
    ${PLACE_HAS_CLASS("'amp|'||o.user_id")} AS educator,
    ${STUDY_ONLY("'amp|'||o.user_id")} AS study_only,
    (SELECT count(*)::int FROM amp_acquisition_messages hm WHERE hm.user_id=o.user_id
      AND (hm.channel<>'app' OR hm.intent_key LIKE '${WEEKLY_PREFIX}%')
      AND hm.status='sent' AND hm.sent_at>now()-interval '3 days') AS recent_hand,
    now() AS now
  FROM amp_parent_followup_outbox o JOIN amp_auth_users u ON u.id=o.user_id
  LEFT JOIN amp_parent_followups p ON p.user_id=u.id
  LEFT JOIN amp_acquisition_contacts c ON c.user_id=u.id
  LEFT JOIN amp_account_classifications k ON k.user_id=u.id
  LEFT JOIN amp_study_place_notices n ON n.id=right(o.stage,32)::uuid`;

interface MailRow {
  id: string;
  user_id: string;
  stage: string;
  payload: FollowupMail | null;
  attempts: number;
  first_dispatch_at: Date | null;
  send_by: Date;
  email: string | null;
  unsubscribe_token: string | null;
  unsubscribed: boolean;
  current_email: string | null;
  verified: boolean | null;
  account_name: string | null;
  has_contact: boolean;
  suppressed: boolean;
  held: boolean;
  undeliverable: string | null;
  category: string | null;
  possibly_child: boolean;
  student: boolean;
  notice_id: string | null;
  study: string | null;
  channel: "mail" | "app" | null;
  notice_days: number | null;
  notice_created_at: Date | null;
  noticed_at: Date | null;
  lapsed_at: Date | null;
  closed_at: Date | null;
  consented_at: Date | null;
  restored_at: Date | null;
  last_at: Date | null;
  zone: string | null;
  educator: boolean;
  study_only: boolean;
  recent_hand: number;
  now: Date;
}

const kindOf = (stage: string) =>
  stage.slice(STUDY_PLACE_PREFIX.length).split("-")[0] as StudyPlaceMailKind;

/** Why one of the rule's mails may not go, or null. The notice and the
 * lapse note never ask whether the person stopped the optional mail
 * (mail.ts); the reminder does. Every other gate is the automatic notes'
 * own (worker.ts `stopReason`), and the limits every row has. */
export function placeMailStop(
  row: Pick<
    MailRow,
    | "stage"
    | "email"
    | "unsubscribe_token"
    | "unsubscribed"
    | "current_email"
    | "verified"
    | "has_contact"
    | "suppressed"
    | "held"
    | "undeliverable"
    | "category"
    | "possibly_child"
    | "student"
    | "notice_id"
    | "notice_created_at"
    | "lapsed_at"
    | "closed_at"
    | "consented_at"
    | "study_only"
    | "last_at"
    | "send_by"
    | "attempts"
    | "first_dispatch_at"
    | "now"
  >,
  live: boolean,
): string | null {
  const kind = kindOf(row.stage);
  if (!live) return "founder-managed";
  if (!row.notice_id) return "notice-gone";
  // Closed: the account practiced, took the place back, or left.
  if (row.closed_at) return "notice-closed";
  if (kind === "lapsed" ? !row.lapsed_at : !!row.lapsed_at)
    return "notice-moved-on";
  if (kind !== "lapsed") {
    if (!row.consented_at) return "not-in-study";
    // It bought a plan, or its study access ended another way, since the
    // notice was made: the rule no longer reads it (`placeSkip`).
    if (!row.study_only) return "not-study-only";
    if (row.last_at && row.last_at > row.notice_created_at!) return "practiced";
  }
  if (row.email === null || row.unsubscribe_token === null || !row.has_contact)
    return "no-contact";
  if (row.email !== row.current_email) return "email-changed";
  if (!row.verified) return "email-unverified";
  if (row.undeliverable) return row.undeliverable;
  if (row.suppressed) return "suppressed";
  if (row.held) return "held";
  if (row.category === "internal") return "internal";
  if (row.student) return "student";
  if (row.possibly_child) return "possibly-a-child";
  if (kind === "reminder") {
    if (row.unsubscribed) return "unsubscribed";
    if (row.send_by <= row.now) return "window-ended";
  }
  if (row.attempts >= 8) return "attempts-exhausted";
  if (
    row.first_dispatch_at &&
    row.now.getTime() - row.first_dispatch_at.getTime() >= 23 * HOUR - 15_000
  )
    return "retry-window-ended";
  return null;
}

/** The words of one mail, from the row as of now. The day the place is
 * held through is counted from this send for the notice (its time runs
 * from when it goes), and from the notice's own for the reminder. */
function compose(config: MailConfig, row: MailRow): FollowupMail {
  const kind = kindOf(row.stage);
  const since = quietSince({
    last_at: row.last_at,
    consented_at: row.consented_at ?? row.notice_created_at!,
    restored_at: row.restored_at,
  });
  const until = lapseAt({
    since,
    noticedAt: kind === "notice" ? row.now : (row.noticed_at ?? row.now),
    days: row.notice_days!,
    channel: "mail",
  });
  return placeMail(config, {
    kind,
    email: row.email!,
    token: row.unsubscribe_token!,
    content: {
      firstName: clearFirstName(row.account_name),
      educator: row.educator,
      practiced: row.last_at ? dayIn(row.last_at, row.zone) : null,
      until: dayIn(until, row.zone),
      firstWords: row.notice_days !== null && row.notice_days > 14,
    },
  });
}

type Step = { delivery: Delivery; offered?: true; limited?: "rate" | "quota" };

/** Sends one due mail of the rule, or says why it did not go. */
async function deliverOne(
  pool: Pool,
  config: MailConfig,
  send: Transport,
  live: boolean,
): Promise<Step | null> {
  const db = await pool.connect();
  let job: LeasedRow;
  let kind: StudyPlaceMailKind;
  try {
    await db.query("BEGIN");
    const claim = (
      await db.query<{ id: string; email: string | null }>(
        `SELECT o.id,p.email FROM amp_parent_followup_outbox o LEFT JOIN amp_parent_followups p ON p.user_id=o.user_id
         WHERE o.stage LIKE '${STUDY_PLACE_PREFIX}%' AND o.accepted_at IS NULL AND o.stopped_at IS NULL AND o.available_at<=now()
           AND (o.lease_until IS NULL OR o.lease_until<=now())
         ORDER BY o.available_at,o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED`,
      )
    ).rows[0];
    if (!claim) {
      await db.query("COMMIT");
      return null;
    }
    // Every other sender to this address waits here (ledger.ts).
    if (claim.email)
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        mailLockKey(claim.email),
      ]);
    const row = (await db.query<MailRow>(`${ROW} WHERE o.id=$1`, [claim.id]))
      .rows[0]!;
    kind = kindOf(row.stage);
    const reason = placeMailStop(row, live);
    if (reason) {
      await stopRow(db, row.id, reason);
      await db.query("COMMIT");
      return { delivery: { stopped: reason } };
    }
    // One message at a time: it waits for any other, and any automatic note
    // due now goes first.
    const ledger = (
      await db.query(
        `SELECT mail.last_at,mail.in_flight,mail.recent,now() AS now,
           EXISTS(SELECT 1 FROM amp_parent_followup_outbox s JOIN amp_parent_followups sp ON sp.user_id=s.user_id
             WHERE s.id<>o.id AND (s.user_id=o.user_id OR lower(sp.email)=lower(p.email)) AND s.stage=ANY($2::text[])
               AND s.accepted_at IS NULL AND s.stopped_at IS NULL AND s.available_at<=now()) AS earlier_due
         FROM amp_parent_followup_outbox o JOIN amp_parent_followups p ON p.user_id=o.user_id
         CROSS JOIN LATERAL ${lastMail("o.user_id", "p.email", { exceptOutbox: "o.id", recent: true })} mail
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
    // The reminders' cap and their distance from a hand message
    // (ledger.ts `MAIL_CAP`, worker.ts `recent_hand`). They stop a last
    // reminder, as they stop any reminder. They never stop a first notice:
    // it waits and goes later, and the account's time runs from then.
    const crowded =
      ledger.recent >= MAIL_CAP
        ? "mail-cap"
        : row.recent_hand
          ? "recent-mail"
          : null;
    if (crowded && kind === "reminder") {
      await stopRow(db, row.id, crowded);
      await db.query("COMMIT");
      return { delivery: { stopped: crowded } };
    }
    if (crowded && kind === "notice") {
      await deferRow(
        db,
        row.id,
        new Date(ledger.now.getTime() + PLACE_NOTICE_WAIT_HOURS * HOUR),
      );
      await db.query("COMMIT");
      return { delivery: { deferred: crowded } };
    }
    job = await leaseRow(db, row, row.payload ?? compose(config, row), {
      purpose: "followup",
      intentKey: row.stage,
      approvedAt: ledger.now,
      approval: `template:${STUDY_PLACE_TEMPLATES[kind]}`,
    });
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
  // The last look before it leaves; a request in flight cannot be recalled.
  const fresh = (
    await pool.query<MailRow>(
      `${ROW} WHERE o.id=$1 AND o.lease_id=$2
        AND o.lease_until>now()+interval '15 seconds' AND o.accepted_at IS NULL AND o.stopped_at IS NULL`,
      [job.id, job.lease],
    )
  ).rows[0];
  if (!fresh || placeMailStop({ ...fresh, attempts: fresh.attempts - 1 }, live))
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
  return { delivery: await settleRow(pool, job, answer), offered: true };
}

/** The place rule's part of one run of the job. Counts only, never an
 * account or an address. */
export async function runStudyPlaces(
  pool: Pool,
  config: MailConfig,
  send: Transport,
  {
    on,
    study = JOIN_STUDY,
    live = ACQUISITION_MAIL_LIVE,
    slice = Math.floor(Math.random() * PLACE_SLICES),
    actions = PLACE_ACTIONS_PER_RUN,
    mails = PLACE_MAILS_PER_RUN,
    spacingMs = PLACE_SPACING_MS,
    until = Infinity,
    log = (line) => console.error(line),
  }: PlaceOptions,
): Promise<PlaceRun> {
  const run: PlaceRun = {
    state: "on",
    read: 0,
    noticed: 0,
    reminded: 0,
    lapsed: 0,
    waiting: 0,
    closed: 0,
    sent: 0,
    unclear: 0,
    stopped: {},
    deferred: {},
    over: 0,
    failed: false,
  };
  const approved =
    on && !Object.values(await placeTemplatesApproved(pool)).includes(false);
  if (!approved) {
    // Switched off, or a template unapproved: nothing is read, queued, sent
    // or lapsed. What was queued stays as it is and goes on when the rule
    // is on again, each mail decided again then. Only a send left without
    // an answer gives up its claim on the person, so no other message to
    // them waits on a mail that will not go (ledger.ts; the weekly's off
    // does the same). A claim is taken again when the mail does go.
    await pool.query(
      `UPDATE amp_acquisition_messages m SET status='cancelled' FROM amp_parent_followup_outbox o
       WHERE m.outbox_id=o.id AND m.status='sending' AND o.stage LIKE '${STUDY_PLACE_PREFIX}%'
         AND o.accepted_at IS NULL AND o.stopped_at IS NULL AND (o.lease_until IS NULL OR o.lease_until<=now())`,
    );
    run.state = on ? "unapproved" : "off";
    return run;
  }
  await syncNoticed(pool, study);
  const rows = await readPlaces(pool, study, { slice });
  run.read = rows.length;
  let left = actions;
  for (const row of rows) {
    const decision = decidePlace(row);
    const act =
      decision.action === "notice" ||
      decision.action === "remind" ||
      decision.action === "lapse" ||
      decision.action === "close" ||
      (decision.action === "skip" && row.notice_id !== null);
    if (decision.action === "waiting") run.waiting++;
    if (!act) continue;
    if (left <= 0) {
      run.over++;
      continue;
    }
    left--;
    try {
      if (decision.action === "notice") {
        if (await tell(pool, study, row.account_id)) run.noticed++;
      } else if (decision.action === "remind") {
        if (await remind(pool, row, decision.until)) run.reminded++;
      } else if (decision.action === "lapse") {
        if (await lapsePlace(pool, study, row.account_id)) run.lapsed++;
      } else if (
        await close(
          pool,
          row,
          decision.action === "close" ? decision.reason : "exempt",
        )
      )
        run.closed++;
    } catch (error) {
      // One account's trouble never holds back the others; the job fails
      // so it shows. The code only: a database error's detail can quote
      // the row.
      run.failed = true;
      log(
        JSON.stringify({
          event: "study-place-failed",
          severity: "ERROR",
          action: decision.action,
          code: (error as { code?: string }).code ?? null,
        }),
      );
    }
  }
  // Then the mails that are due.
  try {
    // Rows that stop or wait are not offered to the provider; a run looks
    // at no more than a few times its sends of them.
    for (
      let sent = 0, looked = 0;
      sent < mails && looked < mails * 5 && Date.now() < until;
      looked++
    ) {
      const step = await deliverOne(pool, config, send, live);
      if (!step) break;
      const { delivery } = step;
      if ("sent" in delivery) run.sent++;
      else if ("unclear" in delivery) run.unclear++;
      else if ("stopped" in delivery) bump(run.stopped, delivery.stopped);
      else bump(run.deferred, delivery.deferred);
      // The provider's limit: the rest waits for a later run.
      if (step.limited) break;
      if (step.offered) {
        sent++;
        if (spacingMs) await new Promise((done) => setTimeout(done, spacingMs));
      }
    }
  } catch (error) {
    if (!(error instanceof ProviderSetupError)) throw error;
    run.failed = true;
    log(
      JSON.stringify({
        event: "study-place-provider-setup",
        severity: "ERROR",
        status: error.status,
      }),
    );
  }
  await syncNoticed(pool, study);
  return run;
}
