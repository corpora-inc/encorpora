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
  PLACE_ACTIVITY,
  STUDY_ONLY,
  TEACHES_A_CLASS,
} from "../parent-followup/audience.js";
import {
  POSSIBLY_A_CHILD,
  STUDY_PLACE_TEMPLATES,
} from "../parent-followup/contracts.js";
import { HOLDS } from "./places.js";
import {
  FIRST_CONSENT_VERSION,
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
  /** `PLACE_ACTIVITY`: the newest step of anyone the place covers. */
  last_at: Date | null;
  /** The zone its days are named in: its open notice's own, kept from when
   * the notice was made, else the account's when the product knows one
   * (`PLACE_ZONE`). */
  zone: string | null;
  /** It teaches a class: one whose students' practice keeps the place
   * (`TEACHES_A_CLASS`). */
  educator: boolean;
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
  /** Practiced inside `PLACE_NOTICE_AFTER_DAYS`. */
  | { action: "active" }
  /** Its notice no longer counts and closes: someone practiced since it
   * was made; its mail could not be sent (`unsent`); or the days in which
   * it could lapse passed (`expired`). After the last two the account is
   * told again by a later run, with a notice, a mail and a date of its own. */
  | { action: "close"; reason: "practiced" | "unsent" | "expired" }
  | { action: "notice"; channel: "mail" | "app"; days: number; since: Date }
  /** No notice of its counts: the mail has not been accepted yet (queued,
   * or held back by another message), stopped unsent for `stopped`, was
   * accepted and then failed at the provider (`delivery-failed`), or could
   * not be sent `PLACE_NOTICE_TRIES` times (`unsent`). It can't lapse. */
  | { action: "waiting"; stopped: string | null }
  /** Told, and not to lapse now. `until` is the instant the rule's days
   * are up, and `day` the calendar day a mail and the screens name
   * (`dayIn`, in the notice's zone): the place is held through it. */
  | { action: "held"; until: Date; day: string }
  | { action: "remind"; until: Date; day: string }
  /** The named day is over everywhere, within the last
   * `PLACE_LAPSE_WINDOW_DAYS`, and any reminder due was accepted in time. */
  | { action: "lapse"; until: Date; day: string };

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
 * only in the app has 44 days from its last activity. */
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
const RETRIED_STOPS = ["retry-window-ended", "attempts-exhausted"];

export function decidePlace(row: PlaceRow): PlaceDecision {
  const skip = placeSkip(row);
  if (skip) return { action: "skip", reason: skip };
  const now = row.now.getTime();
  const since = quietSince(row);
  if (row.notice_id) {
    // A notice counts only if made after the last activity: practice after
    // it starts a new quiet period, which needs a new notice.
    if (row.notice_created_at!.getTime() <= since.getTime())
      return { action: "close", reason: "practiced" };
    if (!row.noticed_at)
      // A mail the provider could not be reached for is tried again as a
      // new notice. Any other stop holds the place until someone looks.
      return row.notice_stopped && RETRIED_STOPS.includes(row.notice_stopped)
        ? { action: "close", reason: "unsent" }
        : { action: "waiting", stopped: row.notice_stopped };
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
    if (
      now >=
      dayOverEverywhere(dayIn(first, row.zone)).getTime() +
        PLACE_LAPSE_WINDOW_DAYS * DAY
    )
      return { action: "close", reason: "expired" };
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
      return { action: "lapse", until, day };
    if (
      reminderDue &&
      !row.reminded_at &&
      now >= first.getTime() - PLACE_REMINDER_DAYS * DAY
    )
      return { action: "remind", until, day };
    return { action: "held", until, day };
  }
  if (now - since.getTime() < PLACE_NOTICE_AFTER_DAYS * DAY)
    return { action: "active" };
  if (row.unsent >= PLACE_NOTICE_TRIES)
    return { action: "waiting", stopped: "unsent" };
  return {
    action: "notice",
    channel: row.verified ? "mail" : "app",
    days: noticeDays(row.version),
    since,
  };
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

/** SQL, an account id expression: the account's time zone, or NULL. The
 * family's, else its adult learner's, else its school's. */
export const PLACE_ZONE = (account: string) =>
  `COALESCE((SELECT zo.timezone FROM amp_families zf JOIN amp_orgs zo ON zo.id=zf.org_id WHERE zf.account_id=${account}),
    (SELECT za.timezone FROM amp_learners za WHERE za.account_id=${account} AND za.adult AND NOT za.simulation
      AND za.deleted_at IS NULL AND za.timezone IS NOT NULL ORDER BY za.created_at LIMIT 1),
    (SELECT zo.timezone FROM amp_school_starts zs JOIN amp_orgs zo ON zo.id=zs.org_id
      WHERE zs.account_id=${account} AND zs.created_school ORDER BY zs.created_at LIMIT 1))`;

/** SQL, an account id expression: whether study access holds a class of
 * the account open, a "Just my class" school it started (migration 0211).
 * When the place lapses that class has 14 more days. */
export const PLACE_CLASS_HELD = (account: string) =>
  `EXISTS(SELECT 1 FROM amp_school_starts es JOIN amp_orgs eo ON eo.id=es.org_id AND eo.kind='school' AND eo.solo AND NOT eo.demo
     WHERE es.account_id=${account} AND es.created_school)`;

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
         COALESCE(n.zone,${PLACE_ZONE("c.account_id")}) AS zone,
         ${TEACHES_A_CLASS("c.account_id")} AS educator,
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
  /** Practiced within the last `PLACE_NOTICE_AFTER_DAYS` days: nothing. */
  active: number;
  /** Would get the first notice today: by mail, or only in the app (no
   * confirmed address). Of those, `firstWords` joined before the rule was
   * in the words (30 days from the notice, not 14), `neverPracticed` have
   * no answer at all, and `educators` have a class the place covers. */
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
   * have; `waiting` of `lapse` are over what is left of it today. */
  lapseCap: { perDay: number; last24h: number; waiting: number };
  /** Told, and not to lapse today. */
  told: number;
  /** Not told in a way that counts, by why: `queued` (the mail is still to
   * go), a reason the mail stopped unsent, `delivery-failed` (accepted,
   * then it never left the provider), `unsent` (tried
   * `PLACE_NOTICE_TRIES` times). None of these can lapse. */
  waiting: Record<string, number>;
  /** Their notice is void (its mail could not be sent, or the days in
   * which it could lapse passed): it would close today and a later run
   * tells them again, with a fresh date. */
  toTellAgain: number;
  /** Practiced since their notice: the notice would close. */
  practicedSinceNotice: number;
  /** Left alone, by reason: never told, never lapsed. */
  skipped: Record<string, number>;
  /** If nobody practices: the last day each place is held, counted by
   * calendar day where the account is, soonest first. Every account told,
   * and every account that would be told today (as if its notice went
   * now). A place lapses the day after its last day, so this is how many
   * places the rule can end, and when at the earliest. */
  lastDay: Record<string, number>;
  /** Lapsed earlier and not taken back (they hold no place now, so they
   * are not in `holding`). */
  lapsed: number;
  /** Every place was read once and counted once: the counts above add up
   * to `holding`, and `holding` is `taken` (counted by its own query, the
   * one joining uses) less the places lapsing now. */
  accountedFor: boolean;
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
    notice: { mail: 0, app: 0, firstWords: 0, neverPracticed: 0, educators: 0 },
    reminder: 0,
    lapse: 0,
    lapseCap: { perDay: PLACE_LAPSES_PER_DAY, last24h: 0, waiting: 0 },
    told: 0,
    waiting: {},
    toTellAgain: 0,
    practicedSinceNotice: 0,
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
  for (const row of rows) {
    const decision = decidePlace(row);
    if (decision.action === "skip") bump(report.skipped, decision.reason);
    else if (decision.action === "active") report.active++;
    else if (decision.action === "close") {
      if (decision.reason === "practiced") report.practicedSinceNotice++;
      else report.toTellAgain++;
    } else if (decision.action === "notice") {
      report.notice[decision.channel]++;
      if (decision.days === PLACE_NOTICE_DAYS_FIRST_WORDS)
        report.notice.firstWords++;
      if (!row.last_at) report.notice.neverPracticed++;
      if (row.educator) report.notice.educators++;
      const until = lapseAt({
        since: decision.since,
        noticedAt: row.now,
        days: decision.days,
        channel: decision.channel,
      });
      bump(report.lastDay, dayIn(until, row.zone));
    } else if (decision.action === "waiting")
      bump(report.waiting, decision.stopped ?? "queued");
    else {
      bump(report.lastDay, decision.day);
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
      lapsed: number;
    }>(
      `SELECT (SELECT h.held_at FROM amp_study_place_holds h WHERE h.released_at IS NULL) AS held_at,
         (SELECT l.ran_at FROM amp_study_place_lane l WHERE l.study=$1) AS ran_at,
         ${LAPSED_TODAY("$1")} AS lapsed`,
      [study],
    )
  ).rows[0]!;
  report.held = lane.held_at !== null;
  report.heldSince = lane.held_at?.toISOString() ?? null;
  report.lastRun = lane.ran_at?.toISOString() ?? null;
  report.lapseCap.last24h = lane.lapsed;
  report.lapseCap.waiting = Math.max(
    0,
    report.lapse - Math.max(0, PLACE_LAPSES_PER_DAY - lane.lapsed),
  );
  report.accountedFor =
    report.active +
      report.notice.mail +
      report.notice.app +
      report.reminder +
      report.lapse +
      report.told +
      report.practicedSinceNotice +
      report.toTellAgain +
      sum(report.waiting) +
      sum(report.skipped) ===
      report.holding && report.holding === counted.taken - counted.lapsing;
  return report;
}
