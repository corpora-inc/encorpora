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
 * provider key per row, one record in the founder's ledger). Its words are
 * written when it goes, never before: a mail names a day, and a mail kept
 * from an earlier try would name the wrong one (`deliverOne`). What differs is who may be written to. The first notice and the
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
import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { endStudyAccess } from "../../access-grants/repository.js";
import {
  JOIN_STUDY,
  PLACE_LAPSES_PER_DAY,
  PLACE_LAPSE_WINDOW_DAYS,
  PLACE_NOTICE_AFTER_DAYS,
  PLACE_REMINDER_AHEAD_DAYS,
} from "../../research/join-terms.js";
import {
  LAPSED_TODAY,
  PLACE_CLASS_HELD,
  PLACE_DEFAULT_ZONE,
  PLACE_HELD,
  PLACE_SLICES,
  PLACE_ZONE,
  dayOverEverywhere,
  dayIn,
  decidePlace,
  lapseAt,
  placeMailStage,
  placeTemplatesApproved,
  quietSince,
  readPlaces,
  type PlaceRow,
} from "../../research/place-rule.js";
import { STUDY_CLASS_GRACE_DAYS } from "../../schools/pilot-access.js";
import {
  OTHER_ACCESS,
  PLACE_ACTIVITY,
  STUDY_ONLY,
  TEACHES_OTHERS,
} from "../audience.js";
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
import { nextQuotaDay, returnRow } from "../weekly/delivery.js";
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

/** On the provider's free plan (weekly/delivery.ts `FREE_PLAN_DAILY`, 100
 * mails a day for everything), the rule's mail goes only while less than
 * this much of the day is used: the other half is for sign-in, consent and
 * purchase mail, the automatic notes and the weekly, which a run sends
 * first. Reached, the lane's mail waits for the provider's next day. A paid
 * plan reports no daily use and has no daily limit. */
export const PLACE_PLAN_SHARE = 50;

const HOUR = 3600_000;
const DAY = 24 * HOUR;

export interface PlaceRun {
  /** `off`: the stage is not switched on. `unapproved`: a template waits
   * for its approval. `held`: the operator's hold is on
   * (`hold-study-places`). In each nothing was read or done. */
  state: "off" | "unapproved" | "held" | "on";
  /** Accounts holding a place that this run read (one slice of them). */
  read: number;
  /** Told: a notice made, its mail queued or, with no confirmed address,
   * shown in the app. */
  noticed: number;
  /** The last reminder queued. */
  reminded: number;
  lapsed: number;
  /** Due to lapse, and waiting on the day's cap (`PLACE_LAPSES_PER_DAY`). */
  capped: number;
  /** The lane's mail waits for the provider's next day: the day's quota is
   * short (`PLACE_PLAN_SHARE`) or spent. */
  mailPaused: boolean;
  /** Told, with the mail not accepted yet or the card in the app not
   * shown yet: none of these can lapse. */
  waiting: number;
  /** Two notices in a row ran out without a lapse: nothing more is written
   * to these, their places stay held, and a person looks (the report says
   * why). */
  stuck: number;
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
/** The operator's hold is on: read by every run and under every lock, so
 * it stops what a run in progress has not done yet. */
const held = async (db: Pick<PoolClient, "query">) =>
  (await db.query(`SELECT ${PLACE_HELD} AS held`)).rows[0].held === true;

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
 * address. An account without one is told in the app alone, and its notice
 * counts from when its card is first shown to it (place.ts `placeShown`),
 * not from now. */
async function tell(pool: Pool, study: string, accountId: string) {
  return locked(pool, accountId, async (client) => {
    // Decided again under the lock: an answer, a plan bought or sharing
    // stopped since the run read the account means no notice.
    if (await held(client)) return false;
    const row = (await readPlaces(client, study, { accountId }))[0];
    const decision = row && decidePlace(row);
    if (!row || decision?.action !== "notice") return false;
    const id = randomUUID();
    const made = await client.query(
      // Since when the account has been quiet is not kept: it can be an
      // answer's own time, and the row outlives the answer (migration 0214).
      `INSERT INTO amp_study_place_notices(id,account_id,study,channel,notice_days,zone)
       VALUES($1,$2,$3,$4,$5,$6)
       ON CONFLICT(account_id,study) WHERE closed_at IS NULL DO NOTHING`,
      [
        id,
        accountId,
        study,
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

/** Queues the last reminder, once, decided again under the lock. It may
 * go late (other mail first): it then names a later day (`compose`), and
 * it is not sent at all once a lapse two days after it would fall outside
 * the notice's window. */
async function remind(pool: Pool, study: string, accountId: string) {
  return locked(pool, accountId, async (client) => {
    if (await held(client)) return false;
    const row = (await readPlaces(client, study, { accountId }))[0];
    const decision = row && decidePlace(row);
    if (!row || decision?.action !== "remind") return false;
    const marked = await client.query(
      "UPDATE amp_study_place_notices SET reminded_at=now() WHERE id=$1 AND closed_at IS NULL AND lapsed_at IS NULL AND reminded_at IS NULL",
      [row.notice_id],
    );
    if (!marked.rowCount) return false;
    await queueMail(
      client,
      accountId,
      row.notice_id!,
      "reminder",
      // Late enough to be worth sending: two days' warning, and up to two
      // more for the day it names to end everywhere, inside the window.
      new Date(
        dayOverEverywhere(decision.day).getTime() +
          (PLACE_LAPSE_WINDOW_DAYS - PLACE_REMINDER_AHEAD_DAYS - 2) * DAY,
      ),
    );
    return true;
  });
}

/** Closes a notice that no longer counts, and stops what is unsent of it. */
async function close(
  pool: Pool,
  row: PlaceRow,
  reason: "practiced" | "removed" | "exempt" | "unsent" | "expired",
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
 * nothing. Never while the operator's hold is on, and never past the day's
 * cap (`PLACE_LAPSES_PER_DAY`), counted under the study's own lock so two
 * runs at once cannot both spend the last of it: `capped`. */
export async function lapsePlace(
  pool: Pool,
  study: string,
  accountId: string,
): Promise<boolean | "capped"> {
  return locked(pool, accountId, async (client) => {
    if (await held(client)) return false;
    const row = (await readPlaces(client, study, { accountId }))[0];
    if (!row || decidePlace(row).action !== "lapse") return false;
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      `study-place-lapses:${study}`,
    ]);
    const spent = (
      await client.query<{ n: number }>(`SELECT ${LAPSED_TODAY("$1")} AS n`, [
        study,
      ])
    ).rows[0]!.n;
    if (spent >= PLACE_LAPSES_PER_DAY) return "capped";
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
    ((SELECT sc.role FROM amp_research_consents sc WHERE sc.account_id=n.account_id AND sc.study=n.study
        ORDER BY sc.consented_at DESC,sc.id DESC LIMIT 1)='educator'
      AND ${TEACHES_OTHERS("'amp|'||o.user_id")}) IS TRUE AS in_class,
    ${PLACE_CLASS_HELD("'amp|'||o.user_id")} AS class_held,
    ${STUDY_ONLY("'amp|'||o.user_id")} AS study_only,
    ${OTHER_ACCESS("'amp|'||o.user_id")} AS other_access,
    (SELECT max(LEAST(sg.ends_at,sg.revoked_at)) FROM amp_access_gifts sg WHERE sg.account_id='amp|'||o.user_id
      AND sg.source='research' AND sg.activated_at IS NOT NULL) AS study_ended_at,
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
  in_class: boolean;
  class_held: boolean;
  study_only: boolean;
  /** Access bought or given apart from the study (`OTHER_ACCESS`). */
  other_access: boolean;
  /** When its study access ends or ended (a running one, far ahead): what
   * the hold on its class is counted from (`amp_class_study_end`). */
  study_ended_at: Date | null;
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
    | "restored_at"
    | "study_only"
    | "other_access"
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
    // The notice says nobody has practiced in the last two weeks. That
    // stops being so without anything newer than the notice when someone
    // who practiced before it comes to the account or the class (a student
    // moved in, a trial's answers taken in): the notice closes
    // (`decidePlace`), and its mail does not go.
    if (
      kind === "notice" &&
      row.now.getTime() -
        quietSince({
          last_at: row.last_at,
          consented_at: row.consented_at,
          restored_at: row.restored_at,
        }).getTime() <
        PLACE_NOTICE_AFTER_DAYS * DAY
    )
      return "practiced";
  }
  // A lapse note says the place can be taken back. An account that has
  // since bought or been given other access has nothing to take back, and
  // its screens show no such button (research/place.ts `placeStanding`).
  else if (row.other_access) return "other-access";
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
  // A try with no answer is repeated under its key for a day, while the
  // provider remembers the key, eight times at most; after that a notice
  // or a reminder stops and the account is told afresh. A lapse note has
  // no later notice to replace it: the place has lapsed and the account
  // must be told. So it is never given up for want of an answer: after
  // its eight tries it goes once a day (`deliverStep`) until the provider
  // takes it, the place is taken back, or the account has other access. A
  // day on, the provider takes it as a new message; if an earlier one did
  // arrive, the account reads the same true note twice.
  if (kind !== "lapsed" && row.attempts >= LAPSE_NOTE_QUICK_TRIES)
    return "attempts-exhausted";
  if (
    kind !== "lapsed" &&
    row.first_dispatch_at &&
    row.now.getTime() - row.first_dispatch_at.getTime() >= 23 * HOUR - 15_000
  )
    return "retry-window-ended";
  return null;
}

/** Tries of one mail a few minutes apart (worker.ts `settleRow`): every
 * mail's limit, and a lapse note's before it goes once a day. */
const LAPSE_NOTE_QUICK_TRIES = 8;

/** The last calendar day that is over everywhere on earth before an
 * instant: what a mail may say something runs "through". */
const lastWholeDayBefore = (at: Date) =>
  new Date(at.getTime() - 36 * HOUR).toISOString().slice(0, 10);

/** The words of one mail, from the row as of now. The day the place is
 * held through is counted from this send for the notice (its time runs
 * from when it goes), and from the notice's own for the reminder. Always a
 * day ahead: 14 or 30 days on for a notice, two or more for a reminder.
 * A lapse note says what is true whenever it goes: the day the place
 * lapsed, and, where study access held a class open, the day that class
 * can practice through, left out once that day is past. No mail says when
 * anyone last practiced. */
function compose(config: MailConfig, row: MailRow): FollowupMail {
  const kind = kindOf(row.stage);
  const since = quietSince({
    last_at: row.last_at,
    consented_at: row.consented_at ?? row.notice_created_at!,
    restored_at: row.restored_at,
  });
  const first = lapseAt({
    since,
    noticedAt: kind === "notice" ? row.now : (row.noticed_at ?? row.now),
    days: row.notice_days!,
    channel: "mail",
  });
  // A reminder that goes late names a day at least two days on: the rule
  // counts the same from when the provider takes it (`decidePlace`).
  const until =
    kind === "reminder"
      ? new Date(
          Math.max(
            first.getTime(),
            row.now.getTime() + PLACE_REMINDER_AHEAD_DAYS * DAY,
          ),
        )
      : first;
  // After a lapse the class has at least `STUDY_CLASS_GRACE_DAYS` from
  // when study access ended (migration 0211 `amp_class_pilot_until`).
  const classThrough =
    kind === "lapsed" && row.class_held && row.study_ended_at
      ? lastWholeDayBefore(
          new Date(row.study_ended_at.getTime() + STUDY_CLASS_GRACE_DAYS * DAY),
        )
      : null;
  return placeMail(config, {
    kind,
    email: row.email!,
    token: row.unsubscribe_token!,
    content: {
      firstName: clearFirstName(row.account_name),
      inClass: row.in_class,
      classHeld: row.class_held,
      classThrough:
        classThrough && classThrough >= dayIn(row.now, row.zone)
          ? classThrough
          : null,
      until: dayIn(until, row.zone),
      lapsedOn: row.lapsed_at ? dayIn(row.lapsed_at, row.zone) : null,
      firstWords: row.notice_days !== null && row.notice_days > 14,
    },
  });
}

/** The same mail to the same reader, word for word. */
const sameWords = (a: FollowupMail, b: FollowupMail) =>
  a.to === b.to && a.subject === b.subject && a.text === b.text;

/** The provider key of a lapse note: the row's and its words' together.
 * When its words change while an earlier try has no answer (the member's
 * name, the class's day gone by), the new words still go: under a key
 * of their own, where the row's would refuse them as a second message. The
 * same mail has the same key however often it is tried. */
const lapseNoteKey = (id: string, mail: FollowupMail) =>
  `amp-parent-followup-${id}-${createHash("sha256")
    .update(JSON.stringify([mail.to, mail.subject, mail.text]))
    .digest("hex")
    .slice(0, 16)}`;

type Step = {
  delivery: Delivery;
  /** Why the last look before the send refused the mail, where it did
   * (the row itself says `preferences-changed`, worker.ts `abandonRow`). */
  refused?: string;
  offered?: true;
  limited?: "rate" | "quota";
  /** How much of the provider's day is used, when it says (free plan). */
  dailyUsed?: number;
};

/** Why a lapse note stops without anyone being left untold: the place was
 * taken back or the account left (the notice closed, or is gone with the
 * account), or it has other access now and nothing to take back. */
const LAPSE_NOTE_NOT_DUE = ["notice-closed", "notice-gone", "other-access"];

/** Sends one due mail of the rule, or says why it did not go, and which
 * of the three it was. */
async function deliverOne(
  pool: Pool,
  config: MailConfig,
  send: Transport,
  live: boolean,
): Promise<(Step & { kind?: StudyPlaceMailKind }) | null> {
  const seen: { kind?: StudyPlaceMailKind } = {};
  const step = await deliverStep(pool, config, send, live, seen);
  return step && { ...step, kind: seen.kind };
}

async function deliverStep(
  pool: Pool,
  config: MailConfig,
  send: Transport,
  live: boolean,
  seen: { kind?: StudyPlaceMailKind },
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
    seen.kind = kind;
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
    // (ledger.ts `MAIL_CAP`, worker.ts `recent_hand`). They never stop a
    // first notice or a last reminder: it waits and goes later, and the
    // account's time runs from then (a late reminder names a later day,
    // and stops only when its own window ends).
    const crowded =
      ledger.recent >= MAIL_CAP
        ? "mail-cap"
        : row.recent_hand
          ? "recent-mail"
          : null;
    if (crowded && kind !== "lapsed") {
      await deferRow(
        db,
        row.id,
        new Date(ledger.now.getTime() + PLACE_NOTICE_WAIT_HOURS * HOUR),
      );
      await db.query("COMMIT");
      return { delivery: { deferred: crowded } };
    }
    // The words are written now, from the notice as it stands: a mail names
    // a day, and words kept from an earlier try (the provider's limit, the
    // rule off or held since) would name a day the rule no longer holds the
    // place through, or one already past.
    let mail = compose(config, row);
    let reworded = false;
    // While an earlier try's outcome is unknown, only the same mail may go
    // again under the row's key (one provider key per row, worker.ts).
    if (row.payload && row.attempts > 0) {
      if (sameWords(row.payload, mail))
        // The same words: the mail of that try goes again as it was stored,
        // so the provider is asked the same thing, whatever a deploy has
        // changed in the markup, the headers or the sender since.
        mail = row.payload;
      else if (kind !== "lapsed") {
        // A notice or a reminder whose words have changed is not sent: the
        // row stops, and the rule tells the account afresh, with a notice
        // and a date of its own (`decidePlace`).
        await stopRow(db, row.id, "words-changed");
        await db.query("COMMIT");
        return { delivery: { stopped: "words-changed" } };
      }
      // A lapse note still goes, in its words of now (`lapseNoteKey`).
      else reworded = true;
    }
    job = await leaseRow(db, row, mail, {
      purpose: "followup",
      intentKey: row.stage,
      approvedAt: ledger.now,
      approval: `template:${STUDY_PLACE_TEMPLATES[kind]}`,
      reworded,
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
  if (!fresh) {
    // The claim ran out before the send (a slow run), or another run has
    // the row. A lapse note stops only for a reason: it goes back, and a
    // later run sends it.
    if (kind === "lapsed") {
      await returnRow(pool, job);
      return { delivery: { deferred: "claim-ended" } };
    }
    return { delivery: await abandonRow(pool, job) };
  }
  const refused = placeMailStop(
    { ...fresh, attempts: fresh.attempts - 1 },
    live,
  );
  if (refused) return { delivery: await abandonRow(pool, job), refused };
  // Only the words of this moment leave: no place mail names a day other
  // than its notice's. A mail written the minute before midnight where its
  // reader is, or before an answer came in, goes back and is written again.
  if (!sameWords(job.mail, compose(config, fresh))) {
    await returnRow(pool, job);
    return { delivery: { deferred: "words-changed" } };
  }
  const answer = await dispatchRow(
    send,
    job,
    kind === "lapsed" ? lapseNoteKey(job.id, job.mail) : undefined,
  );
  if (answer && "limited" in answer) {
    await returnRow(pool, job);
    return {
      delivery: { deferred: `provider-${answer.limited}-limit` },
      offered: true,
      limited: answer.limited,
    };
  }
  let delivery: Delivery | undefined;
  try {
    delivery = await settleRow(pool, job, answer);
  } finally {
    // A lapse note with no answer, or one the provider could not be asked
    // for (its setup at fault, which throws): after its quick tries it
    // waits a day, not five minutes, and goes on being tried.
    if (
      kind === "lapsed" &&
      fresh.attempts >= LAPSE_NOTE_QUICK_TRIES &&
      (!delivery || "unclear" in delivery)
    )
      await pool.query(
        `UPDATE amp_parent_followup_outbox SET available_at=now()+interval '1 day'
         WHERE id=$1 AND lease_id=$2 AND accepted_at IS NULL AND stopped_at IS NULL AND lease_until IS NULL`,
        [job.id, job.lease],
      );
  }
  return {
    delivery,
    offered: true,
    ...(answer && "accepted" in answer && answer.dailyUsed !== undefined
      ? { dailyUsed: answer.dailyUsed }
      : {}),
  };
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
    capped: 0,
    mailPaused: false,
    waiting: 0,
    stuck: 0,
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
  const stopped = approved && (await held(pool));
  if (!approved || stopped) {
    // Switched off, a template unapproved, or the operator's hold: nothing
    // is read, queued, sent or lapsed, and the screens stop saying "held
    // until" (research/place.ts): at once when a run finds the rule off or
    // held, and within `PLACE_RULE_FRESH_HOURS` when no run comes. What was
    // queued stays as it is and goes on when the rule is on again, each
    // mail decided again then; a notice whose days ran out meanwhile is
    // void (`decidePlace`). Only a send left without
    // an answer gives up its claim on the person, so no other message to
    // them waits on a mail that will not go (ledger.ts; the weekly's off
    // does the same). A claim is taken again when the mail does go.
    await pool.query(
      `UPDATE amp_acquisition_messages m SET status='cancelled' FROM amp_parent_followup_outbox o
       WHERE m.outbox_id=o.id AND m.status='sending' AND o.stage LIKE '${STUDY_PLACE_PREFIX}%'
         AND o.accepted_at IS NULL AND o.stopped_at IS NULL AND (o.lease_until IS NULL OR o.lease_until<=now())`,
    );
    // Off: the lane's clock stops at once, and with it "held until".
    if (!stopped)
      await pool.query(
        "UPDATE amp_study_place_lane SET ran_at=NULL WHERE study=$1 AND ran_at IS NOT NULL",
        [study],
      );
    run.state = stopped ? "held" : on ? "unapproved" : "off";
    return run;
  }
  // The lane's clock: the rule is on as of now.
  const lane = (
    await pool.query<{ paused: boolean }>(
      `INSERT INTO amp_study_place_lane(study,ran_at) VALUES($1,now())
       ON CONFLICT(study) DO UPDATE SET ran_at=now()
       RETURNING COALESCE(mail_paused_until>now(),false) AS paused`,
      [study],
    )
  ).rows[0]!;
  run.mailPaused = lane.paused;
  await syncNoticed(pool, study);
  const read = await readPlaces(pool, study, { slice });
  run.read = read.length;
  // Lapses in the order their days ran out, so the day's cap is spent on
  // the places that have waited longest.
  const decided = read.map((row) => ({ row, decision: decidePlace(row) }));
  const due = (entry: (typeof decided)[number]) =>
    entry.decision.action === "lapse" ? entry.decision.until.getTime() : 0;
  decided.sort((a, b) => due(a) - due(b));
  let left = actions;
  let capped = false;
  for (const { row, decision } of decided) {
    const act =
      decision.action === "notice" ||
      decision.action === "remind" ||
      decision.action === "lapse" ||
      decision.action === "close" ||
      (decision.action === "skip" && row.notice_id !== null);
    if (decision.action === "waiting") run.waiting++;
    if (decision.action === "stuck") run.stuck++;
    if (!act) continue;
    // The day's lapses are spent: the rest are not tried.
    if (decision.action === "lapse" && capped) continue;
    if (left <= 0) {
      run.over++;
      continue;
    }
    left--;
    try {
      if (decision.action === "notice") {
        if (await tell(pool, study, row.account_id)) run.noticed++;
      } else if (decision.action === "remind") {
        if (await remind(pool, study, row.account_id)) run.reminded++;
      } else if (decision.action === "lapse") {
        const lapsed = await lapsePlace(pool, study, row.account_id);
        if (lapsed === "capped") capped = true;
        else if (lapsed) run.lapsed++;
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
  // How many places wait on the cap, in every slice: what the job's line
  // says. Read only on a run that met the cap.
  if (capped)
    run.capped = (await readPlaces(pool, study, {})).filter(
      (row) => decidePlace(row).action === "lapse",
    ).length;
  // Then the mails that are due, unless the provider's day is short.
  const pause = async (
    severity: "WARNING" | "ERROR",
    reason: string,
    used?: number,
  ) => {
    const next = nextQuotaDay();
    await pool.query(
      "UPDATE amp_study_place_lane SET mail_paused_until=$2 WHERE study=$1",
      [study, next],
    );
    run.mailPaused = true;
    log(
      JSON.stringify({
        event: "study-place-mail-paused",
        severity,
        reason,
        ...(used === undefined ? {} : { used }),
        until: next.toISOString(),
      }),
    );
  };
  try {
    // Rows that stop or wait are not offered to the provider; a run looks
    // at no more than a few times its sends of them.
    for (
      let sent = 0, looked = 0;
      !run.mailPaused &&
      sent < mails &&
      looked < mails * 5 &&
      Date.now() < until;
      looked++
    ) {
      if (await held(pool)) break;
      const step = await deliverOne(pool, config, send, live);
      if (!step) break;
      const { delivery } = step;
      if ("sent" in delivery) run.sent++;
      else if ("unclear" in delivery) run.unclear++;
      else if ("stopped" in delivery) {
        bump(run.stopped, delivery.stopped);
        // A lapse note that will not go: an account lost its place and was
        // not told, unless it took the place back or got other access
        // meanwhile (`LAPSE_NOTE_NOT_DUE`), also between the claim and the
        // send, where the row says only that something changed and the
        // last look says what (`refused`). The report counts these
        // (`lapsedUntold`); the job fails once so it shows.
        const why = step.refused ?? delivery.stopped;
        if (step.kind === "lapsed" && !LAPSE_NOTE_NOT_DUE.includes(why)) {
          run.failed = true;
          log(
            JSON.stringify({
              event: "study-place-lapse-note-unsent",
              severity: "ERROR",
              reason: why,
            }),
          );
        }
      } else bump(run.deferred, delivery.deferred);
      if (step.limited === "quota") {
        // The day's (or month's) mail is spent, for sign-in mail too.
        run.failed = true;
        await pause("ERROR", "provider-quota");
      } else if (
        step.dailyUsed !== undefined &&
        step.dailyUsed >= PLACE_PLAN_SHARE
      )
        await pause("WARNING", "free-plan-share", step.dailyUsed);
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
