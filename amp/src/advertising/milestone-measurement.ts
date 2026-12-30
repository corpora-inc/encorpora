import type { Pool } from "pg";
import { z } from "zod";
import {
  GOOGLE_MILESTONES,
  googleConversionDestinationKey,
  googleDestinationSchema,
  type GoogleConversionDestination,
  type GoogleDataManager,
  type GoogleMilestone,
  type GoogleMilestoneEvent,
} from "./google-data-manager.js";
import {
  CURRENT_ACCOUNT_HOLDER,
  collectAccountConversions,
  deliverAccountConversion,
  diagnoseAccountConversions,
  type AccountConversionQueue,
} from "./google-account-conversions.js";
import { barredSql } from "../research/data-use.js";

/*
 * Google milestone conversions (docs/signup-conversions.md#google-milestone-conversions).
 * Observe-or-bid conversions after the signup, through the same Data Manager
 * path. For the same ad-attributed account holders as the signup: the
 * account holder adds a learner (`learner_added`), an education-funds
 * invoice is created for the account (`invoice_started`), the account's
 * learners answer their first problem (`first_answer`) or reach 20 answers
 * within 30 days of signup (`answers_20`); and, in those 30 days, a family
 * account's learners practice on a second day (`second_day`) or five of them
 * have answered (`learners_5`), or a teacher's account makes its first class
 * (`class_made`). And a join of the AMP study from a Google ad click bound
 * to that join (`study_joined`). Each goes to its own conversion action and
 * says only that the step happened and when; a milestone without a
 * configured destination is neither collected nor sent.
 *
 * No step reads a student of a school's class: the Student data agreement
 * (src/schools/agreement.ts, section 2) keeps student data out of any
 * advertising. A step added here must not either.
 *
 * Where AMP knows an account holder is under 18, it reports none of their
 * steps to an advertising platform (compare Cal. Civ. Code 1798.120(c), which
 * bars sharing a known under-16 consumer's personal information for
 * cross-context advertising without opt-in). `KNOWN_UNDER_18` is how it
 * knows.
 */
export { GOOGLE_MILESTONES, type GoogleMilestone };

/** A UTC instant in whole seconds, so the database (microseconds) and
 * delivery (milliseconds) draw the same line. A start set just before a
 * notice goes live may lead the clock by a day; a later one is a typo that
 * would silently stop every event. */
const NOT_BEFORE_LEAD_MS = 86400_000;
const notBeforeSchema = z.iso
  .datetime({ precision: 0 })
  .refine(
    (at) => Date.parse(at) <= Date.now() + NOT_BEFORE_LEAD_MS,
    "notBefore is more than a day in the future",
  );

/** The events the privacy notice named from 2026-12-06. */
const ACCOUNT_HOLDER_EVENTS = ["learner_added", "invoice_started"] as const;
/** The events a later notice names. Each needs its own `notBefore`, the time
 * that notice went public, so no configuration can backfill one from before
 * it. */
export const NOTICE_GATED_MILESTONES = [
  "first_answer",
  "answers_20",
  "study_joined",
  "second_day",
  "learners_5",
  "class_made",
] as const satisfies readonly GoogleMilestone[];

const destinations = {
  ...Object.fromEntries(
    ACCOUNT_HOLDER_EVENTS.map((milestone) => [
      milestone,
      z
        .strictObject({
          ...googleDestinationSchema.shape,
          notBefore: notBeforeSchema.optional(),
        })
        .optional(),
    ]),
  ),
  ...Object.fromEntries(
    NOTICE_GATED_MILESTONES.map((milestone) => [
      milestone,
      z
        .strictObject({
          ...googleDestinationSchema.shape,
          notBefore: notBeforeSchema,
        })
        .optional(),
    ]),
  ),
} as Record<
  GoogleMilestone,
  z.ZodOptional<
    z.ZodObject<
      typeof googleDestinationSchema.shape & {
        notBefore: z.ZodOptional<typeof notBeforeSchema>;
      }
    >
  >
>;

export const milestoneMeasurementConfig = z
  .strictObject({
    ...destinations,
    /** Forward-only for every event: an event earlier than this UTC instant
     * is never queued, sent or counted, whatever Google's window would
     * allow. An event's own `notBefore` can only move its start later. */
    notBefore: notBeforeSchema.optional(),
  })
  .superRefine((config, ctx) => {
    const keys = configuredMilestones(config).map(([, destination]) =>
      googleConversionDestinationKey(destination),
    );
    if (new Set(keys).size !== keys.length)
      ctx.addIssue({
        code: "custom",
        message: "Each milestone needs its own conversion action",
      });
  });
export type MilestoneMeasurementConfig = z.infer<
  typeof milestoneMeasurementConfig
>;

const later = (a: string | undefined, b: string | undefined) =>
  a === undefined
    ? b
    : b === undefined || Date.parse(a) >= Date.parse(b)
      ? a
      : b;

/** The milestones with a destination, in a fixed order, each with its
 * destination and its start: the later of the configuration's `notBefore`
 * and its own. */
export function configuredMilestones(
  config: Partial<
    Record<
      GoogleMilestone,
      GoogleConversionDestination & { notBefore?: string }
    >
  > & { notBefore?: string },
) {
  return GOOGLE_MILESTONES.flatMap((milestone) => {
    const entry = config[milestone];
    if (!entry) return [];
    const { notBefore, ...destination } = entry;
    return [
      [
        milestone,
        destination as GoogleConversionDestination,
        later(config.notBefore, notBefore),
      ] as const,
    ];
  });
}

/** A milestone conversion must not share the signup's conversion action. */
export function assertSeparateFromSignup(
  config: MilestoneMeasurementConfig,
  signup: GoogleConversionDestination,
) {
  const key = googleConversionDestinationKey(signup);
  if (
    configuredMilestones(config).some(
      ([, destination]) => googleConversionDestinationKey(destination) === key,
    )
  )
    throw new Error("milestone_destination_is_signup_destination");
}

/** Each milestone's source of truth: when it happened (`reached`:
 * account_id, occurred_at, and for a study join the join's id), and whether
 * that record still exists (`exists`, `$1` user_id, `$2` the exported time).
 * Learner added, first answer and 20 answers are the activation milestones
 * the funnel reports read (`first_at`, written when the step happened); a
 * second day and five learners are activation milestones too, whose
 * `first_at` is the answer that completed the step, and so is a class made,
 * whose `first_at` is the class's creation; invoice started is the account's
 * first funding request (an invoice made on the form and claimed keeps its
 * creation time); a study join is the data-sharing choice's `consented_at`. */
const activation = (step: string) => ({
  reached: `SELECT account_id,first_at AS occurred_at FROM amp_activation_milestones WHERE step='${step}'`,
  exists: `SELECT 1 FROM amp_activation_milestones WHERE account_id='amp|'||$1 AND step='${step}' AND date_trunc('milliseconds',first_at)=$2::timestamptz`,
});
const SOURCES: Record<GoogleMilestone, { reached: string; exists: string }> = {
  learner_added: activation("learner_added"),
  invoice_started: {
    reached:
      "SELECT account_id,min(created_at) AS occurred_at FROM amp_funding_requests WHERE account_id LIKE 'amp|%' GROUP BY account_id",
    exists:
      "SELECT 1 FROM amp_funding_requests WHERE account_id='amp|'||$1 AND date_trunc('milliseconds',created_at)=$2::timestamptz",
  },
  first_answer: activation("first_answer"),
  answers_20: activation("answers_20"),
  study_joined: {
    reached:
      "SELECT id,account_id,consented_at AS occurred_at FROM amp_research_consents WHERE study='rr3' AND account_id LIKE 'amp|%' AND withdrawn_at IS NULL",
    exists:
      "SELECT 1 FROM amp_research_consents WHERE study='rr3' AND account_id='amp|'||$1 AND date_trunc('milliseconds',consented_at)=$2::timestamptz",
  },
  second_day: activation("second_day"),
  learners_5: activation("learners_5"),
  class_made: activation("class_made"),
};

/** Where AMP knows an account holder is under 18, it reports none of their
 * steps to an advertising platform (compare Cal. Civ. Code 1798.120(c), which
 * bars sharing a known under-16 consumer's personal information for
 * cross-context advertising without opt-in).
 *
 * What AMP knows: the mark it keeps when a holder gives their own birth year
 * for their own practice and it shows they may be under 18, or applies to the
 * study as a learner under 18 (`barDataUse`, docs/data-use.md: a `barred`
 * row, with no age in it, kept for as long as the account). An account so
 * marked is no candidate for any milestone, and a row already queued for it
 * stops unsent. `account` is an SQL expression for the account id. */
const KNOWN_UNDER_18 = (account: string) => barredSql(account);

/** The steps a notice first named after people had signed up under one that
 * said which steps AMP may tell Google. Someone who signed up under the
 * earlier words keeps them: each of these is reported only for an account
 * whose signup was verified on or after the step's own start, the time the
 * notice naming it went public. */
const NAMED_AFTER_SIGNUPS: ReadonlySet<GoogleMilestone> = new Set([
  "second_day",
  "learners_5",
  "class_made",
]);

/** Engaged: the account's learners reach 20 answers within 30 days of the
 * verified signup. The steps after it keep the same window. */
const ENGAGED_DAYS = 30;
const ENGAGED: ReadonlySet<GoogleMilestone> = new Set([
  "answers_20",
  "second_day",
  "learners_5",
  "class_made",
]);

/** Inside Google's window: a day short of 90 days old, as signups expire.
 * With `notBefore` (parameter `$n`), also not earlier than it. */
const recent = (notBefore: string | undefined, n: number) =>
  `m.occurred_at>now()-interval '89 days' AND m.occurred_at<=now()${notBefore === undefined ? "" : ` AND m.occurred_at>=$${n}::timestamptz`}`;

/** The rows each run may queue: `user_id`, `occurred_at`, `identifiers`,
 * `evidence_id` and `occurrence`. `$1` destination key, `$2` the milestone,
 * `$3` notBefore when set. Every event comes after its click and within 90
 * days of it, and never from an account that withdrew Google collection or
 * whose holder AMP knows to be under 18. */
function candidates(
  milestone: GoogleMilestone,
  limit: number | null,
  notBefore: string | undefined,
) {
  const tail = `${limit ? ` LIMIT ${limit}` : ""}`;
  if (milestone === "study_joined")
    // A join still in force with its own bound click
    // (`amp_ad_study_join_attribution`), by an account with a confirmed
    // address. One per join. A stopped join is never sent.
    return `WITH m AS (${SOURCES[milestone].reached})
    SELECT substr(m.account_id,5) AS user_id,m.occurred_at,c.identifiers,c.id AS evidence_id,m.id::text AS occurrence FROM m
    JOIN amp_ad_study_join_attribution b ON b.consent_id=m.id AND b.account_id=m.account_id
    JOIN amp_ad_click_evidence c ON c.id=b.click_id AND c.provider='google'
    JOIN amp_ad_click_journeys j ON j.id=c.journey_id AND j.account_id=m.account_id AND j.expires_at>now()
    JOIN amp_auth_users u ON u.id=substr(m.account_id,5) AND u."emailVerified"
    WHERE ${recent(notBefore, 3)}
      AND m.occurred_at>=c.first_observed_at AND m.occurred_at<c.first_observed_at+interval '90 days'
      AND NOT EXISTS(SELECT 1 FROM amp_ad_collection_withdrawals w WHERE w.account_id=m.account_id AND w.provider='google')
      AND NOT ${KNOWN_UNDER_18("m.account_id")}
      AND NOT EXISTS(SELECT 1 FROM amp_google_milestone_exports e WHERE e.user_id=substr(m.account_id,5) AND e.milestone=$2 AND e.destination_key=$1 AND e.occurrence=m.id::text)
    ORDER BY m.occurred_at${tail}`;
  // The signup export's eligibility, plus the milestone. One per account.
  return `WITH m AS (${SOURCES[milestone].reached})
    SELECT p.user_id,m.occurred_at,c.identifiers,c.id AS evidence_id,'' AS occurrence FROM amp_parent_followups p
    JOIN m ON m.account_id='amp|'||p.user_id
    JOIN amp_ad_click_journeys j ON j.id=p.acquisition_journey_id AND j.account_id='amp|'||p.user_id AND j.expires_at>now()
    JOIN LATERAL (SELECT id,identifiers,first_observed_at FROM amp_ad_click_evidence c WHERE c.journey_id=j.id AND c.provider='google' AND c.observed_at<=p.verified_at ORDER BY c.first_observed_at DESC,c.sequence DESC LIMIT 1) c ON true
    WHERE p.new_account AND p.verified_at IS NOT NULL AND ${recent(notBefore, 3)}
      AND m.occurred_at>=c.first_observed_at AND m.occurred_at<c.first_observed_at+interval '90 days'${
        ENGAGED.has(milestone)
          ? `
      AND m.occurred_at<=p.verified_at+interval '${ENGAGED_DAYS} days'`
          : ""
      }${
        NAMED_AFTER_SIGNUPS.has(milestone)
          ? // Without a start there is no notice to have signed up under.
            notBefore === undefined
            ? `
      AND false`
            : `
      AND p.verified_at>=$3::timestamptz`
          : ""
      }
      AND NOT EXISTS(SELECT 1 FROM amp_ad_collection_withdrawals w WHERE w.account_id='amp|'||p.user_id AND w.provider='google')
      AND NOT ${KNOWN_UNDER_18("m.account_id")}
      AND NOT EXISTS(SELECT 1 FROM amp_google_milestone_exports e WHERE e.user_id=p.user_id AND e.milestone=$2 AND e.destination_key=$1)
    ORDER BY m.occurred_at${tail}`;
}

/** A study join still eligible, rechecked before each send: the choice is
 * still in force (a stop, including the under-18 stop, cancels it), its own
 * bound Google click sits on an unexpired journey the account owns, the
 * address is confirmed, and Google collection is not withdrawn. Withdrawal,
 * the expiry purge and deletion also remove the click, its binding and its
 * row. `$1` is user_id, `$2` the join (the choice's id). */
const CURRENT_STUDY_JOIN = `SELECT 1 FROM amp_auth_users u
    JOIN amp_research_consents r ON r.id=$2::uuid AND r.study='rr3' AND r.account_id='amp|'||u.id AND r.withdrawn_at IS NULL
    JOIN amp_ad_study_join_attribution b ON b.consent_id=r.id AND b.account_id=r.account_id
    JOIN amp_ad_click_evidence c ON c.id=b.click_id
    JOIN amp_ad_click_journeys j ON j.id=c.journey_id AND j.account_id=b.account_id AND j.expires_at>now()
    WHERE u.id=$1 AND u."emailVerified"
      AND NOT EXISTS(SELECT 1 FROM amp_ad_collection_withdrawals w WHERE w.account_id='amp|'||u.id AND w.provider='google')
      AND NOT ${KNOWN_UNDER_18("'amp|'||u.id")}`;
/** The signup export's holder, rechecked before each send, who is not known
 * to be under 18. `$1` is user_id. */
const CURRENT_HOLDER = `${CURRENT_ACCOUNT_HOLDER}
      AND NOT ${KNOWN_UNDER_18("'amp|'||p.user_id")}`;

const queue = (
  milestone: GoogleMilestone,
  notBefore?: string,
): AccountConversionQueue => ({
  table: "amp_google_milestone_exports",
  milestone,
  prefix: `amp_${milestone}_`,
  candidates: candidates(milestone, 100, notBefore),
  notBefore,
  current: milestone === "study_joined" ? CURRENT_STUDY_JOIN : CURRENT_HOLDER,
  currentByOccurrence: milestone === "study_joined",
  source: SOURCES[milestone].exists,
});

type Client = Pick<GoogleDataManager, "milestone">;

/** Queue each configured milestone's newly eligible accounts. */
export async function collectMilestoneConversions(
  pool: Pool,
  config: MilestoneMeasurementConfig,
) {
  const collected: Partial<Record<GoogleMilestone, number>> = {};
  for (const [milestone, destination, notBefore] of configuredMilestones(
    config,
  ))
    collected[milestone] = await collectAccountConversions(
      pool,
      queue(milestone, notBefore),
      googleConversionDestinationKey(destination),
    );
  return collected;
}

/** Deliver at most one due conversion of a milestone. False when none is due.
 * A queued event earlier than `notBefore` stops unsent. */
export async function deliverMilestoneConversion(
  pool: Pool,
  milestone: GoogleMilestone,
  destination: GoogleConversionDestination,
  client: Client,
  notBefore?: string,
) {
  return deliverAccountConversion(
    pool,
    queue(milestone, notBefore),
    googleConversionDestinationKey(destination),
    (payload) => client.milestone(payload as GoogleMilestoneEvent, "ingest"),
  );
}

export async function diagnoseMilestoneConversions(
  pool: Pool,
  milestone: GoogleMilestone,
  destination: GoogleConversionDestination,
  client: Pick<GoogleDataManager, "status">,
) {
  return diagnoseAccountConversions(
    pool,
    queue(milestone),
    googleConversionDestinationKey(destination),
    client,
  );
}

/** Collect, deliver up to `deliveries` per milestone, and diagnose. */
export async function runMilestoneMeasurement(
  pool: Pool,
  config: MilestoneMeasurementConfig,
  clientFor: (
    destination: GoogleConversionDestination,
  ) => Client & Pick<GoogleDataManager, "status">,
  deliveries = 20,
) {
  const summary: Partial<
    Record<
      GoogleMilestone,
      { collected: number; delivered: number; checked: number }
    >
  > = {};
  for (const [milestone, destination, notBefore] of configuredMilestones(
    config,
  )) {
    const client = clientFor(destination);
    const key = googleConversionDestinationKey(destination);
    const collected = await collectAccountConversions(
      pool,
      queue(milestone, notBefore),
      key,
    );
    let delivered = 0;
    while (
      delivered < deliveries &&
      (await deliverMilestoneConversion(
        pool,
        milestone,
        destination,
        client,
        notBefore,
      ))
    )
      delivered++;
    const checked = await diagnoseAccountConversions(
      pool,
      queue(milestone),
      key,
      client,
    );
    summary[milestone] = { collected, delivered, checked };
  }
  return summary;
}

/** Read-only counts for each configured milestone: accounts that reached it
 * inside Google's window and not before `notBefore`, and those eligible and
 * not yet queued (what the next run would queue). Writes nothing and sends
 * nothing. */
export async function milestoneDryRun(
  pool: Pool,
  config: MilestoneMeasurementConfig,
) {
  const counts: Partial<
    Record<GoogleMilestone, { reached: number; eligible: number }>
  > = {};
  for (const [milestone, destination, notBefore] of configuredMilestones(
    config,
  )) {
    const after = notBefore === undefined ? [] : [notBefore];
    const reached = await pool.query(
      `WITH m AS (${SOURCES[milestone].reached}) SELECT count(*)::int AS n FROM m WHERE ${recent(notBefore, 1)}`,
      after,
    );
    const eligible = await pool.query(
      `SELECT count(*)::int AS n FROM (${candidates(milestone, null, notBefore)}) x`,
      [googleConversionDestinationKey(destination), milestone, ...after],
    );
    counts[milestone] = {
      reached: reached.rows[0].n,
      eligible: eligible.rows[0].n,
    };
  }
  return counts;
}

/** Read-only queue state by milestone: pending, Google's processing status,
 * or the stop reason. Counts only. */
export async function milestoneReport(pool: Pool) {
  return (
    await pool.query<{ milestone: string; state: string; count: number }>(
      `SELECT milestone,state,count(*)::int AS count FROM (
        SELECT milestone,CASE WHEN stopped_reason IS NOT NULL THEN 'stopped:'||stopped_reason
          WHEN receipt IS NULL THEN 'pending' ELSE processing END AS state
        FROM amp_google_milestone_exports) q
      GROUP BY milestone,state ORDER BY milestone,state COLLATE "C"`,
    )
  ).rows;
}
