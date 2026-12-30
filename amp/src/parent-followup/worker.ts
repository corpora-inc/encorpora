import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { draftHash } from "../acquisition/pipeline.js";
import { disclosesResend } from "../parent-consent/resend.js";
import type { ConsentPolicy } from "../parent-consent/contracts.js";
import {
  ACQUISITION_INTENTS,
  DEFAULT_STAGES,
  POSSIBLY_A_CHILD,
  STUDY_PLACE_PREFIX,
  VARIANT_TEMPLATES,
  WEEKLY_PREFIX,
  isReminder,
  rowSwitch,
  type AutomaticStage,
  type FollowupSwitch,
  type MailPersona,
} from "./contracts.js";
import { FREE_ONLINE_PROBLEMS } from "../learning/free-allowance.js";
import {
  INVOICE_STARTED,
  LAST_ACTIVITY,
  PURCHASED,
  STUDY_ONLY,
} from "./audience.js";
import { HOLDOUT_REASON, heldOut } from "./holdout.js";
import {
  OffersUnavailable,
  serverOffers,
  type OffersReader,
  type PlanOffers,
} from "./offers.js";
import {
  clearFirstName,
  followupMail,
  saleOf,
  type FollowupMail,
  type MailConfig,
  type MailContent,
} from "./mail.js";
import { accountProgram } from "./program.js";
import { pendingAccessAtLimit } from "../funding-purchase/pending-access.js";
import { firstSession, learnerProgress, nextSkill } from "./summary.js";
import { FIRST_RESULT_MIN_ANSWERS } from "./planner.js";
import {
  MAIL_CAP,
  MAIL_RECHECK_MINUTES,
  lastMail,
  mailLockKey,
  mailWait,
  stagesBefore,
} from "./ledger.js";
/** The provider's answer to one send. `limited` is a 429, a certain refusal:
 * its rate limit, or the account's daily or monthly quota. `dailyUsed` is the
 * day's count so far, which Resend sends only to an account on its free plan
 * (`x-resend-daily-quota`). Null is an outcome nobody knows. */
export type Transport = (
  mail: FollowupMail,
  id: string,
) => Promise<
  | { accepted: string; dailyUsed?: number }
  | { stopped: string }
  | { setup: number }
  | { limited: "rate" | "quota" }
  | null
>;
/** The provider refused our credentials or sending setup (HTTP 401 or 403):
 * our fault, not the recipient's. The row is retried like any unclear
 * outcome and the run ends at once, so one bad key costs one attempt. The
 * message names the status, never the key. */
export class ProviderSetupError extends Error {
  constructor(readonly status: number) {
    super(
      `Mail provider refused our setup (HTTP ${status}): check the provider key and sending domain. Delivery stopped for this run; rows retry.`,
    );
    this.name = "ProviderSetupError";
  }
}
/** What became of one row: sent with the provider's id, stopped with its
 * reason, unclear (retried later with the same key), or deferred with its
 * reason: another message reached the person inside the window
 * (ledger.ts), so the row stays queued until it has passed. */
export type Delivery =
  | { sent: string }
  | { stopped: string }
  | { unclear: string }
  | { deferred: string };

/**
 * Whether automatic mail may reach an acquisition contact. On since the
 * founder's go (docs/parent-signup.md, "Going live"; migration 0167 dropped
 * the 0072 trigger that stopped those rows as they were queued). Every new
 * account is one, so setting this back to false stops all automatic mail at
 * the next row, whatever the queue holds.
 */
export const ACQUISITION_MAIL_LIVE = true;

/** Everything a row's gates and words need, read with the row. */
const ROW = `SELECT o.*,p.email,p.unsubscribe_token,p.unsubscribed_at,
  u.email AS current_email,u."emailVerified" AS verified,u.name AS account_name,
  c.user_id IS NOT NULL AS has_contact,c.suppressed_at,c.hold_reason,
  -- A bounce or a complaint read back on any of the account's mail (readback.ts).
  (SELECT b.delivery_status FROM amp_parent_followup_outbox b WHERE b.user_id=o.user_id
    AND b.delivery_status IN ('bounced','complained') ORDER BY b.delivery_status_at LIMIT 1) AS undeliverable,
  EXISTS(SELECT 1 FROM amp_acquisition_contact_events e WHERE e.user_id=o.user_id AND e.kind='reply') AS replied,
  k.category,
  a.approved_at AS template_approved_at,a.reference AS template_reference,
  COALESCE(f.persona,(SELECT m.persona FROM amp_activation_milestones m
    WHERE m.account_id='amp|'||o.user_id AND m.step='persona_chosen')) AS persona,
  ${POSSIBLY_A_CHILD("'amp|'||o.user_id")} AS possibly_child,
  EXISTS(SELECT 1 FROM amp_people pe JOIN amp_org_roles r ON r.person_id=pe.id AND r.role='student'
    WHERE pe.account_id='amp|'||o.user_id) AS student,
  ${PURCHASED("'amp|'||o.user_id")} AS purchased,
  -- The founder's record already holds this intent (a hand welcome, say):
  -- one message per intent, so this row never sends.
  EXISTS(SELECT 1 FROM amp_acquisition_messages m WHERE m.user_id=o.user_id
    AND m.intent_key=CASE o.stage ${Object.entries(ACQUISITION_INTENTS)
      .map(([stage, { intentKey }]) => `WHEN '${stage}' THEN '${intentKey}'`)
      .join(" ")} END
    AND m.outbox_id IS DISTINCT FROM o.id) AS intent_taken,
  EXISTS(SELECT 1 FROM amp_acquisition_messages m WHERE m.user_id=o.user_id AND m.purpose='followup'
    AND m.status='sent' AND m.sent_at>now()-interval '3 days') AS recent_followup,
  EXISTS(SELECT 1 FROM amp_parent_followup_outbox r WHERE r.user_id=o.user_id AND r.stage='first_result') AS first_result_queued,
  (SELECT count(*)::int FROM amp_learners l JOIN amp_attempts t ON t.learner_id=l.id
    WHERE l.account_id='amp|'||o.user_id AND l.deleted_at IS NULL AND NOT l.simulation) AS answers,
  EXISTS(SELECT 1 FROM amp_activation_milestones m WHERE m.account_id='amp|'||o.user_id AND m.step='class_created') AS has_class,
  l.id AS learner,l.adult AS learner_adult,l.free_workbooks_used,
  l.name AS learner_name,l.name_pending AS learner_name_pending,l.free_online_used AS learner_free_used
  FROM amp_parent_followup_outbox o JOIN amp_parent_followups p ON p.user_id=o.user_id
  JOIN amp_auth_users u ON u.id=p.user_id
  LEFT JOIN amp_acquisition_contacts c ON c.user_id=o.user_id
  LEFT JOIN amp_account_classifications k ON k.user_id=o.user_id
  LEFT JOIN amp_mail_template_approvals a ON a.template_version=o.template_version
  LEFT JOIN amp_first_runs f ON f.account_id='amp|'||o.user_id
  LEFT JOIN amp_learners l ON l.id=o.learner_id AND l.deleted_at IS NULL AND NOT l.simulation`;

type Row = Record<string, any>;

/** A message sent by hand (SQL, a ledger row `m`), or the weekly: the job
 * sends that too, but to a reader it is the same mail it was by hand, so a
 * reminder keeps the same distance from it. */
const HAND_OR_WEEKLY = `(m.channel<>'app' OR m.intent_key LIKE '${WEEKLY_PREFIX}%')`;

/** What a reminder's stops read beyond `ROW` (contracts.ts
 * `REMINDER_STAGES`), in a query of their own, so the other stages' rows
 * are read as before:
 * - `answered_since`: an answer of the account's real learners after the
 *   row's moment (a quiet note's last answer);
 * - `recent_hand`: a hand message sent in the last 3 days (the weekly, a
 *   hand follow-up or reply), the nudge's own rule for hand mail;
 * - `hand_since`: a hand message sent or reserved after the row's moment
 *   (the free-start-finished note's send);
 * - `invoice_started`: an education-funds invoice started (audience.ts);
 * - `study_only`: access through the AMP study alone (audience.ts).
 * A variant's row (contracts.ts `VARIANT_TEMPLATES`) reads them too. */
async function withReminderFacts(db: Pool | PoolClient, row: Row) {
  if (
    !isReminder(row.stage) &&
    rowSwitch(row.stage, row.template_version) === row.stage
  )
    return row;
  const facts = (
    await db.query(
      `SELECT
         COALESCE(${LAST_ACTIVITY("'amp|'||o.user_id")}>o.moment_at,false) AS answered_since,
         EXISTS(SELECT 1 FROM amp_acquisition_messages m WHERE m.user_id=o.user_id AND ${HAND_OR_WEEKLY}
           AND m.status='sent' AND m.sent_at>now()-interval '3 days') AS recent_hand,
         EXISTS(SELECT 1 FROM amp_acquisition_messages m WHERE m.user_id=o.user_id AND ${HAND_OR_WEEKLY}
           AND m.status IN ('sent','sending') AND COALESCE(m.sent_at,m.claimed_at)>o.moment_at) AS hand_since,
         ${INVOICE_STARTED("'amp|'||o.user_id", "p.email")} AS invoice_started,
         ${STUDY_ONLY("'amp|'||o.user_id")} AS study_only
       FROM amp_parent_followup_outbox o JOIN amp_parent_followups p ON p.user_id=o.user_id
       WHERE o.id=$1`,
      [row.id],
    )
  ).rows[0];
  return { ...row, ...facts };
}

/** Whether a quiet reminder goes to its account as a study member's: the
 * switch is on and the study is the account's only access. Practice and
 * workbooks have no limit there, so what is left of the free start neither
 * stops the note nor is named in it. */
const asStudyMember = (row: Row, stages: readonly FollowupSwitch[]) =>
  (row.stage === "come_back" || row.stage === "quiet_workbook") &&
  stages.includes("study_reminders") &&
  row.study_only === true;

/** Why a row may not send, or null. The order is the order a reviewer asks.
 * `stages` are the stages switched on (`followupStages`): a row of any
 * other stage stops as `stage-off`, whatever approval its template has. */
export function stopReason(
  row: Row,
  live: boolean,
  stages: readonly FollowupSwitch[] = DEFAULT_STAGES,
): string | null {
  const persona = row.persona as MailPersona;
  const stage = row.stage as string;
  if (row.category === "internal") return "not-a-prospect";
  // A row of a template that is no longer the stage's (the rejected v1s)
  // never sends, whatever approval it has.
  const running = rowSwitch(stage, row.template_version);
  if (!running) return "retired";
  if (!stages.includes(running)) return "stage-off";
  if (row.has_contact && !live) return "founder-managed";
  if (!row.has_contact) return "no-contact";
  if (row.undeliverable) return row.undeliverable as string;
  if (row.unsubscribed_at) return "unsubscribed";
  if (row.suppressed_at) return "suppressed";
  if (row.hold_reason) return "held";
  if (row.replied) return "replied";
  if (row.email !== row.current_email) return "email-changed";
  if (!row.verified) return "email-unverified";
  if (!row.template_approved_at) return "template-not-approved";
  if (row.send_by && row.send_by.getTime() <= Date.now()) return "window-ended";
  // A student rostered through a school org uses AMP as a school service.
  // California SOPIPA (Bus. & Prof. Code 22584(b)(1)) bars targeting such a
  // student with ads from what the service learns. An address at a school
  // or student domain alone is no stop (founder, 2026-12-17): someone who
  // signed up on their own gets the mail like anyone else.
  if (row.student) return "student";
  if (row.possibly_child) return "possibly-a-child";
  if (row.intent_taken)
    return stage === "welcome" ? "already-welcomed" : "already-sent";
  // It says the account is in the study: not once it has left.
  if (running === "welcome_study" && !row.study_only) return "not-in-study";
  if (running === "next_day") {
    if (persona === "tutor" || persona === "teacher" || persona === "school")
      return "not-for-persona";
    if (!row.learner) return "learner-deleted";
    if (row.answered_since) return "answered-since";
    // Practice is paused: no next problem is ready.
    if (!row.purchased && row.learner_free_used >= FREE_ONLINE_PROBLEMS)
      return "free-start-finished";
    if (row.recent_hand) return "recent-mail";
  }
  if (running === "nudge") {
    if (persona === "school") return "not-for-persona";
    if (row.first_result_queued) return "first-result-reached";
    if (
      persona === "teacher"
        ? row.has_class
        : row.answers >= FIRST_RESULT_MIN_ANSWERS
    )
      return "first-result-reached";
    if (row.recent_followup) return "recent-mail";
  }
  // The notes about a learner's own work: parent and "myself" accounts.
  if (
    stage === "first_result" ||
    stage === "progress" ||
    stage === "trial_end"
  ) {
    if (persona === "tutor" || persona === "teacher" || persona === "school")
      return "not-for-persona";
    if (!row.learner) return "learner-deleted";
  }
  // Half the free problems is old news once they are all used.
  if (stage === "progress" && row.learner_free_used >= FREE_ONLINE_PROBLEMS)
    return "free-start-finished";
  // The free start's end is a sales note: a prospect's alone.
  if (stage === "trial_end") {
    if (row.purchased) return "purchased";
    if (row.category && row.category !== "prospect") return "not-a-prospect";
  }
  // The reminders: a prospect's parent or "myself" account that has not
  // paid (docs/parent-signup.md, "Reminders"). Their facts come from
  // `withReminderFacts`; the cap is read under the address's lock.
  if (isReminder(stage)) {
    const study = asStudyMember(row, stages);
    if (persona === "tutor" || persona === "teacher" || persona === "school")
      return "not-for-persona";
    if (!row.learner) return "learner-deleted";
    if (row.purchased && !study) return "purchased";
    if (row.category && row.category !== "prospect") return "not-a-prospect";
    if (stage === "after_trial") {
      if (row.invoice_started) return "invoice-started";
      if (row.hand_since) return "hand-message-since";
    } else {
      if (row.answered_since) return "answered-since";
      if (!study && row.learner_free_used >= FREE_ONLINE_PROBLEMS)
        return "free-start-finished";
      if (row.recent_hand) return "recent-mail";
      // Never a button that fails: the workbook note goes only while the
      // learner has a free workbook to print (learning/free-allowance.ts).
      if (stage === "quiet_workbook" && !study && row.free_workbooks_used >= 5)
        return "no-workbook-left";
    }
  }
  if (row.attempts >= 8) return "attempts-exhausted";
  if (
    row.first_dispatch_at &&
    Date.now() - row.first_dispatch_at.getTime() >= 23 * 3600_000 - 15_000
  )
    return "retry-window-ended";
  return null;
}

/** Whether the consent notice in force names the mail provider: only then
 * may a child's learning numbers go in a mail. Production's answer:
 * `SELECT policy->'notice'->'processors' FROM amp_consent_policy`. */
export async function providerDisclosed(db: PoolClient) {
  const row = (
    await db.query<{ policy: ConsentPolicy }>(
      "SELECT policy FROM amp_consent_policy WHERE singleton AND enabled AND reviewed_until>now()",
    )
  ).rows[0];
  return disclosesResend(row?.policy ?? null);
}

async function compose(
  db: PoolClient,
  config: MailConfig,
  row: Row,
  /** The plans on sale, read before the transaction (`deliverParentFollowup`),
   * or why they could not be; null when they were not read. */
  read: PlanOffers | OffersUnavailable | null,
  stages: readonly FollowupSwitch[],
): Promise<FollowupMail> {
  const stage = row.stage as AutomaticStage;
  const running = rowSwitch(row.stage, row.template_version);
  const study = asStudyMember(row, stages);
  const persona = (row.persona ?? null) as MailPersona;
  const firstName = clearFirstName(row.account_name);
  // The free start, the scholarship, the funds and the plan lines are sales
  // lines: only for a prospect, never for a paying, family, staff or
  // internal account.
  const prospect =
    (!row.category || row.category === "prospect") && !row.purchased;
  let content: MailContent;
  if (stage === "progress" || stage === "trial_end") {
    const own = row.learner_adult === true;
    // A child's numbers and name go in a mail only when the consent notice
    // in force names the mail provider (`providerDisclosed`).
    const numbers = own || (await providerDisclosed(db));
    const fundsProgram = prospect
      ? await accountProgram(db, row.user_id)
      : null;
    // The offers decide the price and the way to pay: for the end of the
    // free start, and for a prospect's progress note, which states the price
    // once. Never read here: under the address's lock no network call waits.
    const needed = stage === "trial_end" || prospect;
    if (needed && !read) throw new OffersUnavailable("not-read");
    if (needed && read instanceof OffersUnavailable) throw read;
    const offers = needed ? (read as PlanOffers) : null;
    // Never a price note without a price.
    if (needed && !saleOf(offers, fundsProgram).price)
      throw new OffersUnavailable("nothing-on-sale");
    const note = {
      persona,
      firstName,
      own,
      learnerName:
        numbers && !own && !row.learner_name_pending
          ? clearFirstName(row.learner_name)
          : null,
      progress: numbers ? await learnerProgress(db, row.learner) : null,
      prospect,
      fundsProgram,
    };
    content =
      stage === "progress"
        ? {
            stage,
            ...note,
            offers,
            freeLeft:
              prospect && numbers
                ? Math.max(0, FREE_ONLINE_PROBLEMS - row.learner_free_used)
                : null,
            next: numbers ? await nextSkill(db, row.learner) : null,
          }
        : { stage, ...note, offers: offers! };
  } else if (stage === "come_back" || stage === "after_trial") {
    const own = row.learner_adult === true;
    const numbers = own || (await providerDisclosed(db));
    // The way to pay is the note after the free start's alone.
    const fundsProgram =
      stage === "after_trial" && prospect
        ? await accountProgram(db, row.user_id)
        : null;
    const note = {
      persona,
      firstName,
      own,
      learnerName:
        numbers && !own && !row.learner_name_pending
          ? clearFirstName(row.learner_name)
          : null,
      prospect,
      fundsProgram,
    };
    if (stage === "come_back")
      content = {
        stage,
        ...note,
        progress: numbers ? await learnerProgress(db, row.learner) : null,
        next: numbers ? await nextSkill(db, row.learner) : null,
        freeLeft:
          numbers && !study
            ? Math.max(0, FREE_ONLINE_PROBLEMS - row.learner_free_used)
            : null,
      };
    else {
      // How to pay, with a price: never without one, as at the free start's
      // end. Read before the transaction, like the others.
      if (!read) throw new OffersUnavailable("not-read");
      if (read instanceof OffersUnavailable) throw read;
      if (!saleOf(read, fundsProgram).price)
        throw new OffersUnavailable("nothing-on-sale");
      // An invoice starts access while the program pays, unless the account
      // (or its address) is at the limit of unpaid access for that program
      // and this learner (docs/funded-purchases.md, "Access while payment is
      // pending"; pending-access.ts): then practice starts when the program
      // pays, never at the invoice.
      const bridgeUsed = fundsProgram
        ? await pendingAccessAtLimit(db, {
            accountId: `amp|${row.user_id}`,
            email: row.current_email ?? row.email,
            programId: fundsProgram,
            learnerId: row.learner,
          })
        : false;
      content = { stage, ...note, progress: null, offers: read, bridgeUsed };
    }
  } else if (stage === "quiet_workbook") {
    const own = row.learner_adult === true;
    const numbers = own || (await providerDisclosed(db));
    content = {
      stage,
      persona,
      firstName,
      own,
      learnerName:
        numbers && !own && !row.learner_name_pending
          ? clearFirstName(row.learner_name)
          : null,
      workbooksLeft:
        numbers && !study ? Math.max(0, 5 - row.free_workbooks_used) : null,
      ...(study ? { study } : {}),
      workbookUrl: new URL(`/learners/${row.learner}/workbooks`, config.origin)
        .href,
    };
  } else if (running === "welcome_study" || running === "next_day") {
    content = { stage: running, firstName };
  } else if (stage === "welcome") {
    content = {
      stage,
      persona,
      firstName,
      prospect,
      started: row.answers > 0,
      hasClass: row.has_class === true,
      fundsProgram: prospect ? await accountProgram(db, row.user_id) : null,
    };
  } else if (stage === "nudge") {
    content = { stage, persona, firstName, started: row.answers > 0 };
  } else {
    const own = row.learner_adult === true;
    const numbers = own || (await providerDisclosed(db));
    content = {
      stage,
      persona,
      firstName,
      own,
      session: numbers ? await firstSession(db, row.learner) : null,
      workbookUrl:
        row.free_workbooks_used < 5 || row.purchased
          ? new URL(`/learners/${row.learner}/workbooks`, config.origin).href
          : null,
    };
  }
  return followupMail(config, {
    email: row.email,
    token: row.unsubscribe_token,
    content,
  });
}

/** Stops a row for good, unsent, and gives back its open claim in the
 * founder's record. */
export async function stopRow(db: PoolClient, id: string, reason: string) {
  await db.query(
    "UPDATE amp_parent_followup_outbox SET stopped_at=now(),stopped_reason=$2,lease_until=NULL WHERE id=$1",
    [id, reason],
  );
  await db.query(
    "UPDATE amp_acquisition_messages SET status='cancelled' WHERE outbox_id=$1 AND status='sending'",
    [id],
  );
}

/** Leaves a row queued, not to be claimed before `until`. */
export async function deferRow(db: PoolClient, id: string, until: Date) {
  await db.query(
    "UPDATE amp_parent_followup_outbox SET available_at=$2,lease_until=NULL WHERE id=$1",
    [id, until],
  );
}

/** How a send reads in the founder's record: its intent, and the approval it
 * goes out under. */
export interface ClaimRecord {
  purpose: "welcome" | "followup";
  intentKey: string;
  approvedAt: Date;
  approval: string;
  /** The words differ from those of an earlier try whose outcome nobody
   * knows, and still go (the place rule's lapse note alone,
   * study-place/run.ts): the record takes the words that go now. */
  reworded?: boolean;
}
/** A row claimed for one send, under its lease. */
export interface LeasedRow {
  id: string;
  lease: string;
  mail: FollowupMail;
}

/** Claims a row for one send: its lease and its immutable payload, and the
 * send in the founder's record as a claimed draft
 * (`amp_acquisition_messages`, channel `app`). A send the provider refused
 * outright, so its record was given back, takes the same record again, with
 * the words that go this time: the notes and the weekly send what they
 * wrote the first time, the place rule writes its words at each send
 * (study-place/run.ts), and the record is what went. */
export async function leaseRow(
  db: PoolClient,
  row: { id: string; user_id: string },
  mail: FollowupMail,
  record: ClaimRecord,
): Promise<LeasedRow> {
  const lease = randomUUID();
  await db.query(
    `UPDATE amp_parent_followup_outbox SET lease_id=$3,payload=$2,attempts=attempts+1,lease_until=now()+interval '2 minutes',first_dispatch_at=COALESCE(first_dispatch_at,clock_timestamp()) WHERE id=$1`,
    [row.id, mail, lease],
  );
  const sender = (mail.from.match(/<([^>]+)>/)?.[1] ?? mail.from).toLowerCase();
  const draftId = `outbox:${row.id}`;
  await db.query(
    `INSERT INTO amp_acquisition_messages(id,user_id,purpose,intent_key,sender,recipient,subject,body,content_hash,draft_id,
       status,approved_at,approval_reference,claimed_at,claim_id,channel,outbox_id)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'sending',$11,$12,now(),$13,'app',$14)
     ON CONFLICT(outbox_id) DO UPDATE SET status='sending',claimed_at=now(),claim_id=excluded.claim_id,
         sender=excluded.sender,recipient=excluded.recipient,subject=excluded.subject,body=excluded.body,
         content_hash=excluded.content_hash
       WHERE amp_acquisition_messages.status='cancelled'
         OR ($15::boolean AND amp_acquisition_messages.status='sending')`,
    [
      randomUUID(),
      row.user_id,
      record.purpose,
      record.intentKey,
      sender,
      mail.to.toLowerCase(),
      mail.subject,
      mail.text,
      draftHash({
        sender,
        recipient: mail.to.toLowerCase(),
        subject: mail.subject,
        body: mail.text,
        draftId,
      }),
      draftId,
      record.approvedAt,
      record.approval,
      lease,
      row.id,
      record.reworded === true,
    ],
  );
  return { id: row.id, lease, mail };
}

/** Stops a leased row whose gates changed between its claim and its send, and
 * gives back its record, also when an unsubscribe stopped the row meanwhile.
 * Only while the lease is still this run's: a run that stalled past it leaves
 * both to the run that took the row over. On its first attempt the row was
 * never offered to the provider, and no longer says it was. */
export async function abandonRow(
  pool: Pool,
  { id, lease }: LeasedRow,
): Promise<Delivery> {
  const stopped = await pool.query(
    `WITH mine AS (UPDATE amp_parent_followup_outbox SET stopped_at=now(),stopped_reason='preferences-changed',lease_until=NULL,
           first_dispatch_at=CASE WHEN attempts=1 THEN NULL ELSE first_dispatch_at END
         WHERE id=$1 AND lease_id=$2 AND accepted_at IS NULL RETURNING id),
       given AS (UPDATE amp_acquisition_messages SET status='cancelled'
         WHERE outbox_id IN (SELECT id FROM mine) AND status='sending')
     SELECT id FROM mine`,
    [id, lease],
  );
  return stopped.rowCount
    ? { stopped: "preferences-changed" }
    : { unclear: "superseded" };
}

/** Hands a leased row to the provider, under the row's own idempotency key,
 * so a repeat of the same send is refused there. A throw is an outcome
 * nobody knows. */
export async function dispatchRow(
  send: Transport,
  { id, mail }: LeasedRow,
  /** A key of the caller's own for this row, where one row may go in more
   * than one set of words (the place rule's lapse note, study-place/run.ts). */
  key = `amp-parent-followup-${id}`,
): Promise<Awaited<ReturnType<Transport>>> {
  try {
    return await send(mail, key);
  } catch {
    /* Same key and payload on retry. */
    return null;
  }
}

/** Records the provider's answer on the row and in the founder's record, both
 * or neither: a run that dies here leaves the row leased, and the next one
 * repeats the same send under the same key. When an unsubscribe stopped the
 * row while the request was out, it stays stopped, and the record still says
 * what became of the send: left `sending`, it would hold every later message
 * to the person. */
export async function settleRow(
  pool: Pool,
  { id, lease }: LeasedRow,
  result: Awaited<ReturnType<Transport>>,
): Promise<Delivery> {
  const accepted = result && "accepted" in result ? result.accepted : null;
  const stopped = result && "stopped" in result ? result.stopped : null;
  const db = await pool.connect();
  let mine: boolean;
  let overtaken = false;
  try {
    await db.query("BEGIN");
    // A setup fault (401, 403) is an unclear outcome for the row: neither
    // accepted nor stopped, same key next time, under the usual limits.
    const updated = await db.query(
      `UPDATE amp_parent_followup_outbox SET accepted_at=CASE WHEN $2::text IS NOT NULL THEN now() ELSE NULL END,
    receipt=$2,stopped_at=CASE WHEN $3::text IS NOT NULL THEN now() ELSE NULL END,stopped_reason=$3,
    available_at=now()+interval '5 minutes',lease_until=NULL WHERE id=$1 AND lease_id=$4 AND accepted_at IS NULL AND stopped_at IS NULL`,
      [id, accepted, stopped, lease],
    );
    mine = Boolean(updated.rowCount);
    if (!mine)
      overtaken = Boolean(
        (
          await db.query(
            "SELECT 1 FROM amp_parent_followup_outbox WHERE id=$1 AND lease_id=$2 AND accepted_at IS NULL AND stopped_at IS NOT NULL FOR UPDATE",
            [id, lease],
          )
        ).rowCount,
      );
    if ((mine || overtaken) && accepted)
      await db.query(
        `WITH sent AS (UPDATE amp_acquisition_messages SET status='sent',sent_at=now(),provider_message_id=$2,provider_thread_id=$2
         WHERE outbox_id=$1 AND status='sending' RETURNING user_id,intent_key,sent_at)
       INSERT INTO amp_acquisition_contact_events(id,user_id,event_key,kind,occurred_at,details)
       SELECT $3,user_id,'app-sent-'||$1,'sent',sent_at,jsonb_build_object('channel','app','intentKey',intent_key,'outboxId',$1::text)
       FROM sent ON CONFLICT(user_id,event_key) DO NOTHING`,
        [id, accepted, randomUUID()],
      );
    else if ((mine && stopped) || overtaken)
      // The provider refused it, or no retry will ask again.
      await db.query(
        "UPDATE amp_acquisition_messages SET status='cancelled' WHERE outbox_id=$1 AND status='sending'",
        [id],
      );
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
  if (result && "setup" in result) throw new ProviderSetupError(result.setup);
  if (!mine && !(overtaken && accepted)) return { unclear: "superseded" };
  if (accepted) return { sent: accepted };
  if (stopped) return { stopped };
  return { unclear: "no-answer" };
}

/** What a delivery run is given beyond the transport. `live` exists for
 * tests of the switched-off path; the job passes nothing and gets
 * `ACQUISITION_MAIL_LIVE`. `stages` are the stages switched on (the job
 * passes `followupStages(env)`; nothing means `DEFAULT_STAGES`). `offers`
 * reads the plans on sale for the notes with a price (default: the AMP
 * server at `config.origin`). `tally`, when given, hears what became of each
 * row with the row's stage (the job's line counts them by stage). */
export interface DeliveryOptions {
  live?: boolean;
  stages?: readonly FollowupSwitch[];
  offers?: OffersReader;
  tally?: (stage: string, delivery: Delivery) => void;
}

/** The stages whose words read the plans on sale. */
const OFFER_STAGES: readonly AutomaticStage[] = [
  "progress",
  "trial_end",
  "after_trial",
];

/** The plans on sale when a row that may need them is due, read outside any
 * transaction; the reason when they could not be read; null when no such row
 * is due or no such stage is on. */
async function offersIfDue(
  pool: Pool,
  stages: readonly FollowupSwitch[],
  offers: OffersReader,
): Promise<PlanOffers | OffersUnavailable | null> {
  const on = OFFER_STAGES.filter((stage) => stages.includes(stage));
  if (!on.length) return null;
  const due = await pool.query(
    `SELECT 1 FROM amp_parent_followup_outbox WHERE stage=ANY($1::text[]) AND payload IS NULL
       AND accepted_at IS NULL AND stopped_at IS NULL AND available_at<=now() LIMIT 1`,
    [on],
  );
  if (!due.rowCount) return null;
  try {
    return await offers();
  } catch (error) {
    if (error instanceof OffersUnavailable) return error;
    throw error;
  }
}

/** A bounded scheduler job. Immutable payload and provider idempotency cover
 * lost responses. */
export async function deliverParentFollowup(
  pool: Pool,
  config: MailConfig,
  send: Transport,
  options: DeliveryOptions = {},
): Promise<Delivery | false> {
  let stage: string | null = null;
  const claimed = (at: string) => {
    stage = at;
  };
  let delivery: Delivery | false;
  try {
    delivery = await deliverOne(pool, config, send, options, claimed);
  } catch (error) {
    // A provider setup fault halts the run, which counts the row unclear
    // (`deliverDue`): the stage's count says the same, so they add up.
    if (error instanceof ProviderSetupError && stage && options.tally)
      options.tally(stage, { unclear: "provider-setup" });
    throw error;
  }
  if (delivery && stage && options.tally) options.tally(stage, delivery);
  return delivery;
}

async function deliverOne(
  pool: Pool,
  config: MailConfig,
  send: Transport,
  {
    live = ACQUISITION_MAIL_LIVE,
    stages = DEFAULT_STAGES,
    offers = serverOffers(config.origin),
  }: DeliveryOptions,
  claimed: (stage: string) => void,
): Promise<Delivery | false> {
  // The plans on sale are read here, before the transaction, never under a
  // row's lock or the address's: only when a progress or free-start-finished
  // row is due (the live stages' runs read nothing), once per reader.
  const read = await offersIfDue(pool, stages, offers);
  const db = await pool.connect();
  let job: LeasedRow;
  try {
    await db.query("BEGIN");
    const claim = (
      await db.query(`${ROW}
      WHERE o.accepted_at IS NULL AND o.stopped_at IS NULL AND o.available_at<=now()
        AND (o.lease_until IS NULL OR o.lease_until<=now())
        -- The weekly has its own delivery and pace (weekly/delivery.ts), and
        -- so have the place rule's mails (study-place/run.ts).
        AND o.stage NOT LIKE '${WEEKLY_PREFIX}%'
        AND o.stage NOT LIKE '${STUDY_PLACE_PREFIX}%'
      ORDER BY o.available_at,o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED`)
    ).rows[0];
    if (!claim) {
      await db.query("COMMIT");
      return false;
    }
    claimed(claim.stage);
    const row = await withReminderFacts(db, claim);
    const reason = stopReason(row, live, stages);
    if (reason) {
      await stopRow(db, row.id, reason);
      await db.query("COMMIT");
      return { stopped: reason };
    }
    // One message at a time (ledger.ts): under the address's lock, which the
    // pipeline's hand reservations take too, read the ledger. A row that
    // must wait stays queued, never stopped: it is not claimed again before
    // the window has passed, and then its own gates decide again.
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      mailLockKey(row.email),
    ]);
    // A reminder also reads how many messages the person had lately: the
    // cap (`MAIL_CAP`) stops it, under the same lock, before any wait.
    const nextDay = row.template_version === VARIANT_TEMPLATES.next_day.version;
    const reminder = isReminder(row.stage) || nextDay;
    const ledger = (
      await db.query(
        `SELECT mail.last_at,mail.in_flight,${reminder ? "mail.recent," : ""}now() AS now,
           EXISTS(SELECT 1 FROM amp_parent_followup_outbox s JOIN amp_parent_followups sp ON sp.user_id=s.user_id
             WHERE s.id<>o.id AND (s.user_id=o.user_id OR lower(sp.email)=lower(p.email)) AND s.stage=ANY($2::text[])
               AND s.accepted_at IS NULL AND s.stopped_at IS NULL AND s.available_at<=now()) AS earlier_due
         FROM amp_parent_followup_outbox o JOIN amp_parent_followups p ON p.user_id=o.user_id
         CROSS JOIN LATERAL ${lastMail("o.user_id", "p.email", { exceptOutbox: "o.id", ...(reminder ? { recent: true } : {}) })} mail
         WHERE o.id=$1`,
        [row.id, stagesBefore(row.stage)],
      )
    ).rows[0];
    if (reminder && ledger.recent >= MAIL_CAP) {
      await stopRow(db, row.id, "mail-cap");
      await db.query("COMMIT");
      return { stopped: "mail-cap" };
    }
    const wait = mailWait({
      lastAt: ledger.last_at,
      inFlight: ledger.in_flight,
      earlierDue: ledger.earlier_due,
      now: ledger.now,
    });
    if (wait) {
      await deferRow(db, row.id, wait.until);
      await db.query("COMMIT");
      return { deferred: wait.reason };
    }
    // Held out here, past every stop and wait and before anything is
    // composed or recorded, so both halves are the same accounts but for the
    // note: none of it reaches the ledger.
    if (nextDay && heldOut(row.template_version, row.user_id)) {
      await db.query(
        "UPDATE amp_parent_followup_outbox SET stopped_at=now(),stopped_reason=$2,lease_until=NULL WHERE id=$1",
        [row.id, HOLDOUT_REASON],
      );
      await db.query("COMMIT");
      return { stopped: HOLDOUT_REASON };
    }
    let mail: FollowupMail;
    try {
      mail = row.payload ?? (await compose(db, config, row, read, stages));
    } catch (error) {
      // The plans on sale could not be read, or nothing is on sale: the row
      // waits and asks again, and stops `window-ended` at its own deadline.
      // The run's line counts it under `deferred`.
      if (!(error instanceof OffersUnavailable)) throw error;
      console.error(
        JSON.stringify({
          event: "parent-followup-offers-unavailable",
          severity: "WARNING",
          reason: error.reason,
        }),
      );
      await db.query(
        `UPDATE amp_parent_followup_outbox SET available_at=now()+interval '${MAIL_RECHECK_MINUTES} minutes',lease_until=NULL WHERE id=$1`,
        [row.id],
      );
      await db.query("COMMIT");
      return {
        deferred:
          error.reason === "nothing-on-sale"
            ? "nothing-on-sale"
            : "offers-unavailable",
      };
    }
    job = await leaseRow(db, row as { id: string; user_id: string }, mail, {
      ...ACQUISITION_INTENTS[row.stage as AutomaticStage],
      approvedAt: row.template_approved_at,
      approval: `template:${row.template_version}:${row.template_reference}`,
    });
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
  // Recheck immediately before dispatch: the row's own gates, read again. An
  // in-flight request cannot be recalled.
  const fresh = (
    await pool.query(
      `${ROW} WHERE o.id=$1 AND o.lease_id=$2
      AND o.lease_until>now()+interval '15 seconds' AND o.accepted_at IS NULL AND o.stopped_at IS NULL`,
      [job.id, job.lease],
    )
  ).rows[0];
  const again = fresh && (await withReminderFacts(pool, fresh));
  if (!again || stopReason(again, live, stages)) return abandonRow(pool, job);
  return settleRow(pool, job, await dispatchRow(send, job));
}

/** One run of the job: up to `limit` due rows, and what became of each. A
 * setup fault ends the run and is logged as an error with its status. */
export async function deliverDue(
  pool: Pool,
  config: MailConfig,
  send: Transport,
  {
    limit = 20,
    log = (line: string) => console.error(line),
    stages,
    offers = serverOffers(config.origin),
    byStage,
  }: {
    limit?: number;
    log?: (line: string) => void;
    /** Filled, when given, with what became of each stage's rows: the job's
     * line reports it. */
    byStage?: Record<string, StageCounts>;
  } & Pick<DeliveryOptions, "stages" | "offers"> = {},
) {
  const run = {
    processed: 0,
    sent: 0,
    unclear: 0,
    stopped: {} as Record<string, number>,
    deferred: {} as Record<string, number>,
    halted: null as number | null,
  };
  while (run.processed < limit) {
    let delivery: Delivery | false;
    try {
      // One offers reader for the run: the plans are read once at most.
      delivery = await deliverParentFollowup(pool, config, send, {
        stages,
        offers,
        ...(byStage ? { tally: tallyInto(byStage) } : {}),
      });
    } catch (error) {
      if (!(error instanceof ProviderSetupError)) throw error;
      run.processed++;
      run.unclear++;
      run.halted = error.status;
      log(
        JSON.stringify({
          event: "parent-followup-provider-setup",
          severity: "ERROR",
          status: error.status,
          message: error.message,
        }),
      );
      break;
    }
    if (!delivery) break;
    run.processed++;
    if ("sent" in delivery) run.sent++;
    else if ("unclear" in delivery) run.unclear++;
    else if ("deferred" in delivery)
      run.deferred[delivery.deferred] =
        (run.deferred[delivery.deferred] ?? 0) + 1;
    else
      run.stopped[delivery.stopped] = (run.stopped[delivery.stopped] ?? 0) + 1;
  }
  return run;
}
/** What became of one stage's rows in a run. */
export type StageCounts = {
  sent: number;
  unclear: number;
  stopped: Record<string, number>;
  deferred: Record<string, number>;
};
const tallyInto =
  (byStage: Record<string, StageCounts>) =>
  (stage: string, delivery: Delivery) => {
    const counts = (byStage[stage] ??= {
      sent: 0,
      unclear: 0,
      stopped: {},
      deferred: {},
    });
    if ("sent" in delivery) counts.sent++;
    else if ("unclear" in delivery) counts.unclear++;
    else if ("deferred" in delivery)
      counts.deferred[delivery.deferred] =
        (counts.deferred[delivery.deferred] ?? 0) + 1;
    else
      counts.stopped[delivery.stopped] =
        (counts.stopped[delivery.stopped] ?? 0) + 1;
  };

export function resendTransport(config: MailConfig): Transport {
  return async (mail, id) => {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": id,
      },
      body: JSON.stringify(mail),
    });
    if (response.ok) {
      const result = (await response.json()) as { id?: string };
      if (typeof result.id !== "string") return null;
      const used = response.headers.get("x-resend-daily-quota");
      return {
        accepted: result.id,
        ...(used && /^\d+$/.test(used) ? { dailyUsed: Number(used) } : {}),
      };
    }
    // Refused for how much was sent, never for the message: `rate_limit_exceeded`,
    // or `daily_quota_exceeded` and `monthly_quota_exceeded`
    // (https://resend.com/docs/api-reference/errors).
    if (response.status === 429)
      return {
        limited: /quota_exceeded/.test(await response.text())
          ? "quota"
          : "rate",
      };
    if (response.status === 401 || response.status === 403)
      return { setup: response.status };
    return [400, 409, 422].includes(response.status)
      ? { stopped: `provider-${response.status}` }
      : null;
  };
}
