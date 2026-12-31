/** The place rule (docs/research-join.md, "Keeping a place"): who is told
 * that a quiet study account's place is about to lapse, when, and when it
 * lapses. One read of every account that holds a place (`readPlaces`; never
 * more than the study has places) and one pure decision for each
 * (`decidePlace`), shared by the follow-up job, which acts on it
 * (parent-followup/study-place/run.ts), and the operator's report, which
 * only counts (`placeReport`, place-report-cli.ts). No server imports: the
 * report runs on plain node in a pod near its memory limit. */
import type { Pool, PoolClient } from "pg";
import {
  OTHER_ACCESS,
  PLACE_ACTIVITY,
  PLACE_PRACTICE,
  STUDY_ONLY,
  TEACHES_OTHERS,
} from "../parent-followup/audience.js";
import {
  POSSIBLY_A_CHILD,
  STUDY_PLACE_TEMPLATES,
} from "../parent-followup/contracts.js";
import { HOLDS } from "./places.js";
import {
  FIRST_CONSENT_VERSION,
  PLACE_EXPIRED_NOTICES,
  PLACE_NOTICE_AFTER_DAYS,
  PLACE_NOTICE_DAYS,
  PLACE_NOTICE_DAYS_FIRST_WORDS,
  PLACE_LAPSES_PER_DAY,
  PLACE_LAPSE_WINDOW_DAYS,
  PLACE_NOTICE_TRIES,
  PLACE_REMINDER_AHEAD_DAYS,
  PLACE_REMINDER_DAYS,
  PLACE_UNWRITTEN_LAPSE_DAYS,
  STUDY_PLACES,
  STUDY_PRACTICE_DAYS,
} from "./join-terms.js";

type Database = Pick<Pool | PoolClient, "query">;

const DAY = 86_400_000;

/** An account that holds a place, with everything the rule reads. */
export interface PlaceRow {
  account_id: string;
  /** The words its choice was made to. */
  version: string;
  consented_at: Date;
  /** The last time it took a lapsed place back. */
  restored_at: Date | null;
  /** `PLACE_ACTIVITY`: the newest step of anyone the place covers, or a
   * removal of learning data, on its own day, when that is newer. */
  last_at: Date | null;
  /** `PLACE_PRACTICE`: the newest step alone. Older than `last_at`, or
   * NULL beside one, when the last activity was a removal. The rule
   * decides on `last_at`; the report says which it was. */
  practiced_at: Date | null;
  /** The zone its days are named in: its open notice's own, kept from when
   * the notice was made, else the account's when the product knows one
   * (`PLACE_ZONE`). */
  zone: string | null;
  /** It joined the study as an educator: the role on the choice it made.
   * Never read from enrollments: every parent is enrolled as the teacher of
   * the family's own class (family/family-class.ts). */
  educator: boolean;
  /** An educator who teaches a class of others now (`TEACHES_OTHERS`): the
   * words say "in your class". Any other member's say "on your account",
   * an educator's too whose only class is their own family's. */
  in_class: boolean;
  /** Study access holds a class of its open: a "Just my class" school it
   * started (migration 0211). Narrower than `educator`. */
  class_held: boolean;
  study_only: boolean;
  possibly_child: boolean;
  /** Rostered as a school's student. */
  student: boolean;
  category: string | null;
  verified: boolean | null;
  current_email: string | null;
  /** The address the follow-up record holds, when there is one. */
  email: string | null;
  has_contact: boolean;
  unsubscribed: boolean;
  suppressed: boolean;
  held: boolean;
  /** A bounce or a complaint read back on any of its mail. */
  undeliverable: string | null;
  /** Its open notice, if any. */
  notice_id: string | null;
  notice_channel: "mail" | "app" | null;
  notice_days: number | null;
  notice_created_at: Date | null;
  noticed_at: Date | null;
  reminded_at: Date | null;
  /** When the provider accepted its last reminder, unless it then failed
   * to send it. */
  reminder_accepted_at: Date | null;
  /** Its notice mail stopped unsent, and why. */
  notice_stopped: string | null;
  /** What the provider said became of its notice mail, read back after it
   * was accepted (`failed`: it never left). */
  notice_delivery: string | null;
  /** Notices of its that closed `unsent` in the last 30 days. */
  unsent: number;
  /** When each of its newest notices that closed `expired` was made, at
   * most `PLACE_EXPIRED_NOTICES` of them. */
  expired: Date[];
  /** Why the newest of those ran out without a lapse (`PLACE_EXPIRED_WHY`). */
  expired_why: string | null;
  /** Why its open notice would have run out, were it to close `expired`
   * now: the same reasons, read the same way. */
  notice_why: string | null;
  now: Date;
}

/** Why the rule leaves an account alone: no notice, no lapse. */
export type PlaceSkip =
  /** It bought, or was otherwise granted, access: the place costs nothing. */
  | "not-study-only"
  | "internal"
  /** Never lapsed: no mail goes to it and none could be answered. */
  | "possibly-a-child"
  | "student"
  /** A confirmed address that mail can't or mustn't reach. */
  | "undeliverable"
  | "suppressed"
  | "held"
  | "no-contact"
  | "email-changed";

export type PlaceDecision =
  | { action: "skip"; reason: PlaceSkip }
  /** Not quiet for `PLACE_NOTICE_AFTER_DAYS`: someone practiced, learning
   * data was removed, or the place was taken, inside them. */
  | { action: "active" }
  /** Its notice no longer counts and closes: someone practiced since it
   * was made, or the account is not quiet after all and nobody has been
   * told yet (practice from before the notice reached it); learning data
   * was removed, which counts on its own day (`removed`); its mail could
   * not be sent (`unsent`); or the days in which it could lapse passed
   * (`expired`). After the last two the account is
   * told again by a later run, with a notice, a mail and a date of its own. */
  | { action: "close"; reason: "practiced" | "removed" | "unsent" | "expired" }
  | { action: "notice"; channel: "mail" | "app"; days: number; since: Date }
  /** No notice of its counts: the mail has not been accepted yet (queued,
   * or held back by another message), stopped unsent for `stopped`, was
   * accepted and then failed at the provider (`delivery-failed`), could
   * not be sent `PLACE_NOTICE_TRIES` times (`unsent`), or, for a notice in
   * the app, its card has not been shown to the signed-in account yet
   * (`not-shown`). It can't lapse. */
  | { action: "waiting"; stopped: string | null }
  /** `PLACE_EXPIRED_NOTICES` notices in a row ran out without a lapse in
   * this quiet period, for `reason`: no more are written, the place stays
   * held, and a person looks (the report lists it). Practice ends it. */
  | { action: "stuck"; reason: string }
  /** Told, and not to lapse now. `until` is the instant the rule's days
   * are up, and `day` the calendar day a mail and the screens name
   * (`dayIn`, in the notice's zone): the place is held through it. `ends`
   * is when the notice is void if the place has not lapsed by then. */
  | { action: "held"; until: Date; day: string; ends: Date }
  | { action: "remind"; until: Date; day: string; ends: Date }
  /** The named day is over everywhere, within the last
   * `PLACE_LAPSE_WINDOW_DAYS`, and any reminder due was accepted in time. */
  | { action: "lapse"; until: Date; day: string; ends: Date };

/** Since when the account has been quiet: its last activity, or the day it
 * took its place (joined, or took a lapsed place back) when that is later.
 * An account that never practiced counts from that day. */
export function quietSince(
  row: Pick<PlaceRow, "last_at" | "consented_at" | "restored_at">,
) {
  return new Date(
    Math.max(
      row.last_at?.getTime() ?? -Infinity,
      row.consented_at.getTime(),
      row.restored_at?.getTime() ?? -Infinity,
    ),
  );
}

/** The zone a date is written in when the product knows none for the
 * account. */
export const PLACE_DEFAULT_ZONE = "America/New_York";

/** The calendar day of an instant in a zone, `YYYY-MM-DD`: what a mail or a
 * screen says as a date, and what the rule compares, so "held until January
 * 28" means through January 28 where the reader is. */
export function dayIn(at: Date, zone: string | null) {
  const format = (timeZone: string) =>
    new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone,
    }).format(at);
  try {
    return format(zone ?? PLACE_DEFAULT_ZONE);
  } catch {
    // A zone this runtime doesn't know.
    return format(PLACE_DEFAULT_ZONE);
  }
}

/** The instant a calendar day (`YYYY-MM-DD`) is over everywhere: its
 * midnight at UTC-12, the last place on earth to end a day. The zone the
 * product holds for an account is often not where the reader is (every
 * family starts on US Eastern), so no place lapses on the day a mail named,
 * wherever its reader is. */
export const dayOverEverywhere = (day: string) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + DAY + 12 * 3600_000);

/** Days from a notice to the earliest lapse, by the words the account
 * agreed to: a member from before the rule was in them has 30 days from
 * the notice. */
export const noticeDays = (version: string) =>
  version === FIRST_CONSENT_VERSION
    ? PLACE_NOTICE_DAYS_FIRST_WORDS
    : PLACE_NOTICE_DAYS;

/** When a noticed place lapses: 30 days after the last activity, and the
 * notice's own days after the notice, whichever is later. An account told
 * only in the app has 44 days from its last activity, and its notice's days
 * run from when its card was first shown to it. */
export function lapseAt(input: {
  since: Date;
  noticedAt: Date;
  days: number;
  channel: "mail" | "app";
}) {
  const quiet =
    input.channel === "app" ? PLACE_UNWRITTEN_LAPSE_DAYS : STUDY_PRACTICE_DAYS;
  return new Date(
    Math.max(
      input.since.getTime() + quiet * DAY,
      input.noticedAt.getTime() + input.days * DAY,
    ),
  );
}

/** Why the rule leaves this account alone, or null. The order is the order
 * a reviewer asks. The mail reasons apply only to an account with a
 * confirmed address: one without is told in the app. */
export function placeSkip(row: PlaceRow): PlaceSkip | null {
  if (!row.study_only) return "not-study-only";
  if (row.category === "internal") return "internal";
  if (row.possibly_child) return "possibly-a-child";
  // A student rostered through a school org gets no mail from what the
  // service learns (worker.ts `stopReason`), so is never lapsed either.
  if (row.student) return "student";
  if (row.verified) {
    if (row.undeliverable) return "undeliverable";
    if (row.suppressed) return "suppressed";
    if (row.held) return "held";
    if (!row.has_contact || row.email === null) return "no-contact";
    if (row.email !== row.current_email) return "email-changed";
  }
  return null;
}

/** What the rule does about one account that holds a place, now. Pure: the
 * job acts on the answer, the report counts it. */
/** Why a notice mail stopped unsent when the fault was the provider's or
 * the network's, not the reader's (worker.ts): the account is told again. */
const RETRIED_STOPS = [
  "retry-window-ended",
  "attempts-exhausted",
  // Its words went out of date while an earlier attempt's outcome was
  // unknown (run.ts `deliverOne`): only fresh words go, on a fresh notice.
  "words-changed",
];

export function decidePlace(row: PlaceRow): PlaceDecision {
  const skip = placeSkip(row);
  if (skip) return { action: "skip", reason: skip };
  const now = row.now.getTime();
  const since = quietSince(row);
  if (row.notice_id) {
    // A notice counts only if made after the last activity: practice after
    // it starts a new quiet period, which needs a new notice.
    const made = row.notice_created_at!.getTime();
    /** Which it was, from `from` on: an answer, or a removal with no
     * answer since. */
    const activity = (from: number): PlaceDecision => {
      const answered =
        row.practiced_at !== null && row.practiced_at.getTime() >= from;
      const removed = row.last_at !== null && row.last_at.getTime() >= from;
      return {
        action: "close",
        reason: !answered && removed ? "removed" : "practiced",
      };
    };
    if (made <= since.getTime()) return activity(made);
    if (!row.noticed_at) {
      // Nobody has been told yet, and the account is no longer quiet,
      // though nothing happened since the notice was made: someone who
      // practiced before it has come to the account or the class since (a
      // student moved into the class, a trial's answers taken in at sign
      // in). The notice's one sentence about practice would be false, so
      // it closes, as for practice, and its mail never goes.
      const from = now - PLACE_NOTICE_AFTER_DAYS * DAY;
      if (since.getTime() > from) return activity(from);
      // A notice in the app counts from when its card is first shown to
      // the signed-in account (place.ts `placeShown`): until then nobody
      // was told, and nothing runs.
      if (row.notice_channel === "app")
        return { action: "waiting", stopped: "not-shown" };
      // A mail the provider could not be reached for is tried again as a
      // new notice. Any other stop holds the place until someone looks.
      return row.notice_stopped && RETRIED_STOPS.includes(row.notice_stopped)
        ? { action: "close", reason: "unsent" }
        : { action: "waiting", stopped: row.notice_stopped };
    }
    // Accepted, and then it never left the provider: nobody was told.
    if (row.notice_delivery === "failed")
      return { action: "waiting", stopped: "delivery-failed" };
    const first = lapseAt({
      since,
      noticedAt: row.noticed_at,
      days: row.notice_days!,
      channel: row.notice_channel!,
    });
    // The days in which it could lapse passed: the rule was off, the job
    // down, the reminder not sent, the day's lapses spent. A place lapses
    // within `PLACE_LAPSE_WINDOW_DAYS` after the day its notice named, or
    // not on that notice at all: it is void, and the account gets a fresh
    // one with a fresh date.
    const ends = new Date(
      dayOverEverywhere(dayIn(first, row.zone)).getTime() +
        PLACE_LAPSE_WINDOW_DAYS * DAY,
    );
    if (now >= ends.getTime()) return { action: "close", reason: "expired" };
    // A last reminder is due to an account that can be written to and has
    // not stopped the optional mail. One that went late names a later day
    // (run.ts `compose`), and the place is held through that one.
    const reminderDue = row.notice_channel === "mail" && !row.unsubscribed;
    const reminded = reminderDue ? row.reminder_accepted_at : null;
    const until = new Date(
      Math.max(
        first.getTime(),
        reminded ? reminded.getTime() + PLACE_REMINDER_AHEAD_DAYS * DAY : 0,
      ),
    );
    const day = dayIn(until, row.zone);
    const over = dayOverEverywhere(day).getTime();
    // The place lapses once the day a mail named is over everywhere, and
    // never without the reminder that was due, accepted in time.
    if (now >= over && (!reminderDue || reminded))
      return { action: "lapse", until, day, ends };
    if (
      reminderDue &&
      !row.reminded_at &&
      now >= first.getTime() - PLACE_REMINDER_DAYS * DAY
    )
      return { action: "remind", until, day, ends };
    return { action: "held", until, day, ends };
  }
  if (now - since.getTime() < PLACE_NOTICE_AFTER_DAYS * DAY)
    return { action: "active" };
  if (row.unsent >= PLACE_NOTICE_TRIES)
    return { action: "waiting", stopped: "unsent" };
  // Fresh notices are bounded. A notice that ran out without a lapse (the
  // reminder never went, the day's lapses were spent, the rule was off) is
  // followed by one more; when that one runs out too, in the same quiet
  // period, writing again would go on without end. The place stays held.
  if (
    row.expired.filter((made) => made.getTime() > since.getTime()).length >=
    PLACE_EXPIRED_NOTICES
  )
    return { action: "stuck", reason: row.expired_why ?? "not-lapsed-in-time" };
  return {
    action: "notice",
    channel: row.verified ? "mail" : "app",
    days: noticeDays(row.version),
    since,
  };
}

/** What the next run decides once this one has closed the account's notice
 * (`close`, for `unsent` or `expired`): the same row without the notice,
 * with it counted among the closed. The report reads it, so an account
 * whose second notice has run out is counted as stuck, which it is, and not
 * as one to tell again. */
export function afterClose(
  row: PlaceRow,
  reason: "unsent" | "expired",
): PlaceDecision {
  return decidePlace({
    ...row,
    notice_id: null,
    notice_channel: null,
    notice_days: null,
    notice_created_at: null,
    noticed_at: null,
    reminded_at: null,
    reminder_accepted_at: null,
    notice_stopped: null,
    notice_delivery: null,
    notice_why: null,
    unsent: row.unsent + (reason === "unsent" ? 1 : 0),
    expired:
      reason === "expired"
        ? [row.notice_created_at!, ...row.expired]
        : row.expired,
    expired_why: reason === "expired" ? row.notice_why : row.expired_why,
  });
}

/** The outbox stage of a notice's mail of one kind: one row per notice and
 * kind (migration 0212). */
export const placeMailStage = (
  kind: keyof typeof STUDY_PLACE_TEMPLATES,
  noticeId: string,
) => `study-place-${kind}-${noticeId.replaceAll("-", "")}`;
/** SQL: the same, for notice row `n`. */
const NOTICE_STAGE = (n: string) =>
  `'study-place-notice-'||replace(${n}.id::text,'-','')`;
const LAPSED_STAGE = (n: string) =>
  `'study-place-lapsed-'||replace(${n}.id::text,'-','')`;

/** SQL, an account id expression: the account's time zone, or NULL. The
 * family's, else its adult learner's, else its school's. */
export const PLACE_ZONE = (account: string) =>
  `COALESCE((SELECT zo.timezone FROM amp_families zf JOIN amp_orgs zo ON zo.id=zf.org_id WHERE zf.account_id=${account}),
    (SELECT za.timezone FROM amp_learners za WHERE za.account_id=${account} AND za.adult AND NOT za.simulation
      AND za.deleted_at IS NULL AND za.timezone IS NOT NULL ORDER BY za.created_at LIMIT 1),
    (SELECT zo.timezone FROM amp_school_starts zs JOIN amp_orgs zo ON zo.id=zs.org_id
      WHERE zs.account_id=${account} AND zs.created_school ORDER BY zs.created_at LIMIT 1))`;

/** SQL, an account id expression: whether study access holds a class of
 * the account open, a class of a "Just my class" school it started
 * (migration 0211) that is not archived. When the place lapses that class
 * has 14 more days. An archived class has no students practicing, so a
 * mail says nothing of it. */
export const PLACE_CLASS_HELD = (account: string) =>
  `EXISTS(SELECT 1 FROM amp_school_starts es JOIN amp_orgs eo ON eo.id=es.org_id AND eo.kind='school' AND eo.solo AND NOT eo.demo
     JOIN amp_classes ec ON ec.org_id=eo.id AND ec.archived_at IS NULL
     WHERE es.account_id=${account} AND es.created_school)`;

/** SQL, an `amp_research_consents` alias: why the account's newest notice
 * that closed `expired` ran out without a lapse, or NULL when none did.
 * `reminder-not-queued`: no run had the rule on in the days its reminder
 * was due. `reminder-not-sent`: the reminder waited (other mail first, the
 * provider's day spent) until the notice was void. `reminder-<why>`: the
 * reminder stopped unsent (the provider refused it, `provider-422`; its
 * own days ran out, `window-ended`). `not-lapsed-in-time`: the reminder
 * went, or none was due, and the place still did not lapse in its
 * `PLACE_LAPSE_WINDOW_DAYS`: the day's lapses were spent, the rule was off
 * or held, the job was down. */
const EXPIRED_WHY = (x: string) =>
  `(SELECT CASE
       WHEN ${x}.channel='app' OR xp.unsubscribed_at IS NOT NULL THEN 'not-lapsed-in-time'
       WHEN xo.id IS NULL THEN 'reminder-not-queued'
       WHEN xo.accepted_at IS NOT NULL AND xo.delivery_status IS DISTINCT FROM 'failed' THEN 'not-lapsed-in-time'
       WHEN xo.accepted_at IS NOT NULL THEN 'reminder-delivery-failed'
       WHEN xo.stopped_reason IS NULL OR xo.stopped_reason='notice-closed' THEN 'reminder-not-sent'
       ELSE 'reminder-'||xo.stopped_reason END
     FROM (SELECT 1) xn
     LEFT JOIN amp_parent_followup_outbox xo ON xo.user_id=substr(${x}.account_id,5)
       AND xo.stage='study-place-reminder-'||replace(${x}.id::text,'-','')
     LEFT JOIN amp_parent_followups xp ON xp.user_id=substr(${x}.account_id,5))`;
export const PLACE_EXPIRED_WHY = (c: string) =>
  `(SELECT ${EXPIRED_WHY("x")} FROM amp_study_place_notices x
     WHERE x.account_id=${c}.account_id AND x.study=${c}.study AND x.closed_reason='expired'
     ORDER BY x.created_at DESC LIMIT 1)`;

/** SQL, a study expression: how many places lapsed in the last 24 hours,
 * what the brake counts (`PLACE_LAPSES_PER_DAY`). */
export const LAPSED_TODAY = (study: string) =>
  `(SELECT count(*)::int FROM amp_study_place_notices ld WHERE ld.study=${study}
     AND ld.lapsed_at>now()-interval '24 hours')`;

/** SQL: the operator's hold is on (pipeline command `hold-study-places`). */
export const PLACE_HELD =
  "EXISTS(SELECT 1 FROM amp_study_place_holds h WHERE h.released_at IS NULL)";

/** How many slices the holders are read in: a run of the job reads one, so
 * never more than about a quarter of the study's places. */
export const PLACE_SLICES = 4;

/** Every account that holds a place in `study` (a choice in force and study
 * access running), or only `accountId`, with what the rule reads. A place
 * that just lapsed is not one: its access runs a few minutes more
 * (`endStudyAccess`), and it is read again only once it is taken back, which
 * closes its notice. Each
 * account costs a few index probes per learner and per student of its
 * class (`PLACE_ACTIVITY`); the study never has more holders than places,
 * and `slice` (0 to `PLACE_SLICES` - 1) reads only that share of them. */
export async function readPlaces(
  db: Database,
  study: string,
  {
    accountId = null,
    slice = null,
  }: { accountId?: string | null; slice?: number | null } = {},
): Promise<PlaceRow[]> {
  return (
    await db.query<PlaceRow>(
      `SELECT c.account_id,c.version,c.consented_at,
         (SELECT max(r.restored_at) FROM amp_study_place_notices r
           WHERE r.account_id=c.account_id AND r.study=c.study) AS restored_at,
         ${PLACE_ACTIVITY("c.account_id")} AS last_at,
         ${PLACE_PRACTICE("c.account_id")} AS practiced_at,
         COALESCE(n.zone,${PLACE_ZONE("c.account_id")}) AS zone,
         c.role='educator' AS educator,
         (c.role='educator' AND ${TEACHES_OTHERS("c.account_id")}) AS in_class,
         ${PLACE_CLASS_HELD("c.account_id")} AS class_held,
         ${STUDY_ONLY("c.account_id")} AS study_only,
         ${POSSIBLY_A_CHILD("c.account_id")} AS possibly_child,
         EXISTS(SELECT 1 FROM amp_people pe JOIN amp_org_roles ro ON ro.person_id=pe.id AND ro.role='student'
           WHERE pe.account_id=c.account_id) AS student,
         k.category,u."emailVerified" AS verified,u.email AS current_email,p.email,
         ct.user_id IS NOT NULL AS has_contact,
         p.unsubscribed_at IS NOT NULL AS unsubscribed,
         ct.suppressed_at IS NOT NULL AS suppressed,ct.hold_reason IS NOT NULL AS held,
         (SELECT b.delivery_status FROM amp_parent_followup_outbox b WHERE b.user_id=u.id
           AND b.delivery_status IN ('bounced','complained') ORDER BY b.delivery_status_at LIMIT 1) AS undeliverable,
         n.id AS notice_id,n.channel AS notice_channel,n.notice_days,n.created_at AS notice_created_at,
         n.noticed_at,n.reminded_at,
         (SELECT o.stopped_reason FROM amp_parent_followup_outbox o
           WHERE o.user_id=u.id AND o.stage=${NOTICE_STAGE("n")} AND o.stopped_at IS NOT NULL) AS notice_stopped,
         (SELECT o.delivery_status FROM amp_parent_followup_outbox o
           WHERE o.user_id=u.id AND o.stage=${NOTICE_STAGE("n")}) AS notice_delivery,
         (SELECT o.accepted_at FROM amp_parent_followup_outbox o
           WHERE o.user_id=u.id AND o.stage='study-place-reminder-'||replace(n.id::text,'-','')
             AND o.delivery_status IS DISTINCT FROM 'failed') AS reminder_accepted_at,
         (SELECT count(*)::int FROM amp_study_place_notices t WHERE t.account_id=c.account_id AND t.study=c.study
           AND t.closed_reason='unsent' AND t.closed_at>now()-interval '30 days') AS unsent,
         ARRAY(SELECT t.created_at FROM amp_study_place_notices t WHERE t.account_id=c.account_id AND t.study=c.study
           AND t.closed_reason='expired' ORDER BY t.created_at DESC LIMIT ${PLACE_EXPIRED_NOTICES}) AS expired,
         ${PLACE_EXPIRED_WHY("c")} AS expired_why,
         CASE WHEN n.id IS NOT NULL THEN ${EXPIRED_WHY("n")} END AS notice_why,
         now() AS now
       FROM amp_research_consents c
       JOIN amp_access_gifts g ON g.source='research' AND g.reference=c.study||':'||c.account_id
         AND g.revoked_at IS NULL AND g.ends_at>now()
       LEFT JOIN amp_auth_users u ON u.id=substr(c.account_id,5) AND c.account_id LIKE 'amp|%'
       LEFT JOIN amp_parent_followups p ON p.user_id=u.id
       LEFT JOIN amp_acquisition_contacts ct ON ct.user_id=u.id
       LEFT JOIN amp_account_classifications k ON k.user_id=u.id
       LEFT JOIN amp_study_place_notices n ON n.account_id=c.account_id AND n.study=c.study AND n.closed_at IS NULL
       WHERE c.study=$1 AND c.withdrawn_at IS NULL AND ($2::text IS NULL OR c.account_id=$2)
         AND n.lapsed_at IS NULL
         AND ($3::int IS NULL OR (hashtext(c.account_id) & ${PLACE_SLICES - 1})=$3)
       ORDER BY c.account_id`,
      [study, accountId, slice],
    )
  ).rows;
}

/** Whether each of the rule's three templates has its approval: the rule
 * does nothing until all have (`amp_mail_template_approvals`). */
export async function placeTemplatesApproved(db: Database) {
  const versions = Object.values(STUDY_PLACE_TEMPLATES);
  const approved = new Set(
    (
      await db.query<{ template_version: string }>(
        "SELECT template_version FROM amp_mail_template_approvals WHERE template_version=ANY($1::text[])",
        [versions],
      )
    ).rows.map((row) => row.template_version),
  );
  return Object.fromEntries(
    versions.map((version) => [version, approved.has(version)]),
  ) as Record<string, boolean>;
}

/** What the rule would do if the job ran now, in numbers only: no account,
 * no address. Reads; changes nothing. The founder reads it before
 * `study_lapse` is switched on, and after. Every holder is read (no slice),
 * each decided by the same function the job acts on (`decidePlace`), and
 * each counted once: `accountedFor` says the counts add up to `holding`. */
export interface PlaceReport {
  study: string;
  /** The database's clock when the holders were read. */
  asOf: string | null;
  /** The study's places (`STUDY_PLACES`). */
  places: number;
  /** Each template and whether it is approved. */
  templates: Record<string, boolean>;
  /** Every template is approved: with `study_lapse` named in the job's
   * stages, the job would act on these counts. */
  ready: boolean;
  /** The operator's hold is on (`hold-study-places`): no run tells, reminds
   * or lapses anyone until it is released, whatever the counts say. */
  held: boolean;
  heldSince: string | null;
  /** When a run last had the rule on, or null: never. */
  lastRun: string | null;
  /** Places the study page counts as taken now (`placesTaken`): what a
   * new member is counted against. */
  taken: number;
  /** Accounts that hold a place now and that the rule reads: `taken`, less
   * a place that lapsed in the last few minutes, whose access is ending. */
  holding: number;
  /** Someone practiced, or the place was taken (joined, or taken back),
   * within the last `PLACE_NOTICE_AFTER_DAYS` days: nothing. */
  active: number;
  /** Not quiet only because learning data was removed in the last
   * `PLACE_NOTICE_AFTER_DAYS` days, which counts as activity on its own
   * day: nobody practiced in that time, and the place was not just taken.
   * A place can be kept this way without practice, by removing again and
   * again; this is how many are. Not in `active`. */
  heldByRemoval: number;
  /** Would get the first notice today: by mail, or only in the app (no
   * confirmed address). Of those, `firstWords` joined before the rule was
   * in the words (30 days from the notice, not 14), `neverPracticed` have
   * no answer at all, and `educators` joined the study as an educator
   * (their own study role: a parent, who teaches the family's own class in
   * the roster, is not one). */
  notice: {
    mail: number;
    app: number;
    firstWords: number;
    neverPracticed: number;
    educators: number;
  };
  /** Would get the last reminder today. */
  reminder: number;
  /** Due to lose free study access: the day they were told is over
   * everywhere and any reminder due was accepted in time. */
  lapse: number;
  /** The brake: at most `perDay` places lapse in any 24 hours. `last24h`
   * have; `waiting` of `lapse` are over what is left of it today.
   * `secondNotice`: if nobody practices, how many accounts the brake alone
   * would keep from lapsing inside their notice's
   * `PLACE_LAPSE_WINDOW_DAYS`, so that they get a second notice with a new
   * date (and, should that one run out too, are `stuck`). Counted over
   * every account told by mail or to be told by mail today, each lapsing
   * as soon as it may, oldest first, `perDay` in any 24 hours. Above zero,
   * more places come due at once than the brake lets through in a week. */
  lapseCap: {
    perDay: number;
    last24h: number;
    waiting: number;
    secondNotice: number;
  };
  /** Told, and not to lapse today. */
  told: number;
  /** Not told in a way that counts, by why: `queued` (the mail is still to
   * go), a reason the mail stopped unsent, `delivery-failed` (accepted,
   * then it never left the provider), `unsent` (tried
   * `PLACE_NOTICE_TRIES` times), `not-shown` (a notice in the app whose
   * card no screen has shown yet). None of these can lapse. */
  waiting: Record<string, number>;
  /** Accounts with no confirmed address, told only in the app, whose notice
   * is open: `shown` have seen its card (their days run from then),
   * `notYetShown` have not, and can't lapse until they do. */
  appOnly: { shown: number; notYetShown: number };
  /** For a person to look at, by why (`PLACE_EXPIRED_WHY`):
   * `PLACE_EXPIRED_NOTICES` notices in a row ran out without a lapse.
   * Nothing more is written to these accounts and their places stay held
   * until someone practices, or someone looks. */
  stuck: Record<string, number>;
  /** Their notice is void (its mail could not be sent, or the days in
   * which it could lapse passed): it would close today and a later run
   * tells them again, with a fresh date. */
  toTellAgain: number;
  /** Practiced since their notice, or practice from before it reached the
   * account while nobody had been told yet: the notice would close. */
  practicedSinceNotice: number;
  /** Learning data was removed since their notice, with no answer since:
   * the notice would close, as for practice. */
  removedSinceNotice: number;
  /** Lapsed, not taken back, with no other access since, and not told
   * that the place lapsed, by why. Told is: the lapse note went and the
   * provider did not then fail it or have it bounce; or, for an account
   * with no confirmed address, the card that named the day, which it saw
   * before it could lapse. Everyone else is here: `queued` (the note is
   * still to go: the minutes after a lapse, the rule off or held, the
   * provider's day spent, no answer yet from the provider, which is tried
   * once a day for as long as it takes), `not-queued` (no note was made),
   * the reason the note stopped unsent, `delivery-failed` or
   * `delivery-bounced`. A count that stays is for a person to look at. */
  lapsedUntold: Record<string, number>;
  /** Left alone, by reason: never told, never lapsed. */
  skipped: Record<string, number>;
  /** If nobody practices: the last day each place is held, counted by
   * calendar day where the account is, soonest first. Every account told,
   * and every account that would be told by mail today (as if its notice
   * went now). Not an account to be told in the app, whose days start when
   * it sees the card. A place lapses the day after its last day, so this
   * is how many places the rule can end, and when at the earliest. */
  lastDay: Record<string, number>;
  /** Lapsed earlier and not taken back (they hold no place now, so they
   * are not in `holding`). */
  lapsed: number;
  /** Every place was read once and counted once: the counts above add up
   * to `holding`, and `holding` is `taken` (counted by its own query, the
   * one joining uses) less the places lapsing now. */
  accountedFor: boolean;
}

/** How many places the brake alone would keep from lapsing inside their
 * notice's days, if nobody practices: each of `due` lapses as soon as it
 * may (`opens`), oldest first, never more than `perDay` in any 24 hours
 * (`lapsed`: when the last day's went), and one that cannot before its
 * notice is void (`ends`) is counted. Pure. */
export function capForecast(
  due: { opens: number; ends: number }[],
  lapsed: number[],
  now: number,
  perDay = PLACE_LAPSES_PER_DAY,
) {
  const times = [...lapsed].sort((a, b) => a - b);
  let late = 0;
  for (const place of [...due].sort((a, b) => a.opens - b.opens)) {
    const free =
      times.length >= perDay ? times[times.length - perDay]! + DAY : -Infinity;
    const at = Math.max(place.opens, now, free);
    if (at >= place.ends) late++;
    else times.push(at);
  }
  return late;
}

export async function placeReport(
  db: Database,
  study: string,
): Promise<PlaceReport> {
  const rows = await readPlaces(db, study);
  const templates = await placeTemplatesApproved(db);
  const report: PlaceReport = {
    study,
    asOf: rows[0]?.now.toISOString() ?? null,
    places: STUDY_PLACES,
    templates,
    ready: !Object.values(templates).includes(false),
    held: false,
    heldSince: null,
    lastRun: null,
    taken: 0,
    holding: rows.length,
    active: 0,
    heldByRemoval: 0,
    notice: { mail: 0, app: 0, firstWords: 0, neverPracticed: 0, educators: 0 },
    reminder: 0,
    lapse: 0,
    lapseCap: {
      perDay: PLACE_LAPSES_PER_DAY,
      last24h: 0,
      waiting: 0,
      secondNotice: 0,
    },
    told: 0,
    waiting: {},
    appOnly: { shown: 0, notYetShown: 0 },
    stuck: {},
    toTellAgain: 0,
    practicedSinceNotice: 0,
    removedSinceNotice: 0,
    lapsedUntold: Object.fromEntries(
      (
        await db.query<{ why: string; n: number }>(
          `SELECT CASE WHEN o.id IS NULL THEN 'not-queued'
               WHEN o.accepted_at IS NOT NULL THEN 'delivery-'||o.delivery_status
               WHEN o.stopped_at IS NOT NULL THEN COALESCE(o.stopped_reason,'stopped')
               ELSE 'queued' END AS why,count(*)::int AS n
           FROM amp_study_place_notices n
           LEFT JOIN amp_parent_followup_outbox o ON o.user_id=substr(n.account_id,5) AND o.stage=${LAPSED_STAGE("n")}
           WHERE n.study=$1 AND n.closed_at IS NULL AND n.lapsed_at IS NOT NULL AND n.channel='mail'
             AND (o.accepted_at IS NULL OR o.delivery_status IN ('failed','bounced'))
             AND NOT ${OTHER_ACCESS("n.account_id")}
           GROUP BY 1 ORDER BY 1`,
          [study],
        )
      ).rows.map(({ why, n }) => [why, n]),
    ),
    skipped: {},
    lastDay: {},
    lapsed: (
      await db.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM amp_study_place_notices WHERE study=$1 AND closed_at IS NULL AND lapsed_at IS NOT NULL",
        [study],
      )
    ).rows[0]!.n,
    accountedFor: false,
  };
  const bump = (counts: Record<string, number>, key: string) => {
    counts[key] = (counts[key] ?? 0) + 1;
  };
  /** When each place may lapse at the earliest and when its notice is
   * void, for the brake's forecast (`capForecast`). */
  const due: { opens: number; ends: number }[] = [];
  for (const row of rows) {
    const decision = decidePlace(row);
    if (decision.action === "skip") bump(report.skipped, decision.reason);
    else if (decision.action === "active") {
      // Active on answers and the day the place was taken alone, or only
      // because of a removal.
      if (
        decidePlace({ ...row, last_at: row.practiced_at }).action === "active"
      )
        report.active++;
      else report.heldByRemoval++;
    } else if (decision.action === "close") {
      if (decision.reason === "practiced") report.practicedSinceNotice++;
      else if (decision.reason === "removed") report.removedSinceNotice++;
      else {
        // The run closes the notice; what it does next is what counts.
        const next = afterClose(row, decision.reason);
        if (next.action === "stuck") bump(report.stuck, next.reason);
        else if (next.action === "waiting")
          bump(report.waiting, next.stopped ?? "queued");
        else report.toTellAgain++;
      }
    } else if (decision.action === "notice") {
      report.notice[decision.channel]++;
      if (decision.days === PLACE_NOTICE_DAYS_FIRST_WORDS)
        report.notice.firstWords++;
      if (!row.practiced_at) report.notice.neverPracticed++;
      if (row.educator) report.notice.educators++;
      // A notice in the app has no day until its card is shown.
      if (decision.channel === "mail") {
        const until = lapseAt({
          since: decision.since,
          noticedAt: row.now,
          days: decision.days,
          channel: decision.channel,
        });
        const day = dayIn(until, row.zone);
        bump(report.lastDay, day);
        const opens = dayOverEverywhere(day).getTime();
        due.push({ opens, ends: opens + PLACE_LAPSE_WINDOW_DAYS * DAY });
      }
    } else if (decision.action === "waiting") {
      bump(report.waiting, decision.stopped ?? "queued");
      if (decision.stopped === "not-shown") report.appOnly.notYetShown++;
    } else if (decision.action === "stuck") bump(report.stuck, decision.reason);
    else {
      bump(report.lastDay, decision.day);
      if (row.notice_channel === "app") report.appOnly.shown++;
      due.push({
        opens: dayOverEverywhere(decision.day).getTime(),
        ends: decision.ends.getTime(),
      });
      if (decision.action === "held") report.told++;
      else if (decision.action === "remind") report.reminder++;
      else report.lapse++;
    }
  }
  report.lastDay = Object.fromEntries(
    Object.entries(report.lastDay).sort(([a], [b]) => a.localeCompare(b)),
  );
  const sum = (counts: Record<string, number>) =>
    Object.values(counts).reduce((total, n) => total + n, 0);
  // Counted by itself, as joining counts (places.ts), in one statement with
  // the places lapsing now: a place lapsed minutes ago is still taken, and
  // the rule no longer reads it.
  const counted = (
    await db.query<{ taken: number; lapsing: number }>(
      `SELECT count(*)::int AS taken,
         count(*) FILTER (WHERE EXISTS(SELECT 1 FROM amp_study_place_notices n WHERE n.account_id=c.account_id
           AND n.study=c.study AND n.closed_at IS NULL AND n.lapsed_at IS NOT NULL))::int AS lapsing
       FROM amp_research_consents c WHERE c.study=$1 AND ${HOLDS("c")}`,
      [study],
    )
  ).rows[0]!;
  report.taken = counted.taken;
  const lane = (
    await db.query<{
      held_at: Date | null;
      ran_at: Date | null;
      lapsed: Date[];
      now: Date;
    }>(
      `SELECT (SELECT h.held_at FROM amp_study_place_holds h WHERE h.released_at IS NULL) AS held_at,
         (SELECT l.ran_at FROM amp_study_place_lane l WHERE l.study=$1) AS ran_at,
         ARRAY(SELECT ld.lapsed_at FROM amp_study_place_notices ld WHERE ld.study=$1
           AND ld.lapsed_at>now()-interval '24 hours' ORDER BY ld.lapsed_at) AS lapsed,
         now() AS now`,
      [study],
    )
  ).rows[0]!;
  report.held = lane.held_at !== null;
  report.heldSince = lane.held_at?.toISOString() ?? null;
  report.lastRun = lane.ran_at?.toISOString() ?? null;
  report.lapseCap.last24h = lane.lapsed.length;
  report.lapseCap.waiting = Math.max(
    0,
    report.lapse - Math.max(0, PLACE_LAPSES_PER_DAY - lane.lapsed.length),
  );
  report.lapseCap.secondNotice = capForecast(
    due,
    lane.lapsed.map((at) => at.getTime()),
    lane.now.getTime(),
  );
  report.accountedFor =
    report.active +
      report.heldByRemoval +
      report.notice.mail +
      report.notice.app +
      report.reminder +
      report.lapse +
      report.told +
      report.practicedSinceNotice +
      report.removedSinceNotice +
      report.toTellAgain +
      sum(report.waiting) +
      sum(report.stuck) +
      sum(report.skipped) ===
      report.holding && report.holding === counted.taken - counted.lapsing;
  return report;
}
