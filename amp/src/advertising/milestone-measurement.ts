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

/*
 * Google milestone conversions (docs/signup-conversions.md#google-milestone-conversions).
 * Observe-only conversions after the signup, for the same ad-attributed
 * account holders and through the same Data Manager path: the account holder
 * adds a learner (`learner_added`), and an education-funds invoice is created
 * for the account (`invoice_started`). Each goes to its own conversion
 * action; a milestone without a configured destination is neither collected
 * nor sent. Learner activity (answers, workbooks) is not reported: the
 * privacy notice keeps learning activity and progress out of ad events.
 */
export { GOOGLE_MILESTONES, type GoogleMilestone };

const destinations = {
  learner_added: googleDestinationSchema.optional(),
  invoice_started: googleDestinationSchema.optional(),
} satisfies Record<GoogleMilestone, unknown>;

/** A start set just before a notice goes live may lead the clock by a day;
 * a later one is a typo that would silently stop every event. */
const NOT_BEFORE_LEAD_MS = 86400_000;

export const milestoneMeasurementConfig = z
  .strictObject({
    ...destinations,
    /** Forward-only: an event earlier than this UTC instant is never
     * queued, sent or counted, whatever Google's window would allow. Whole
     * seconds, so the database (microseconds) and delivery (milliseconds)
     * draw the same line. */
    notBefore: z.iso
      .datetime({ precision: 0 })
      .refine(
        (at) => Date.parse(at) <= Date.now() + NOT_BEFORE_LEAD_MS,
        "notBefore is more than a day in the future",
      )
      .optional(),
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

/** The milestones with a destination, in a fixed order. */
export function configuredMilestones(
  config: Partial<Record<GoogleMilestone, GoogleConversionDestination>>,
) {
  return GOOGLE_MILESTONES.flatMap((milestone) => {
    const destination = config[milestone];
    return destination ? [[milestone, destination] as const] : [];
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

/** Each milestone's source of truth: when the account first reached it
 * (`reached`: account_id, occurred_at), and whether that record still exists
 * (`exists`, `$1` user_id, `$2` the exported time). Learner added is the activation milestone the
 * funnel reports read; invoice started is the account's first funding request
 * (an invoice made on the form and claimed keeps its creation time). */
const SOURCES: Record<GoogleMilestone, { reached: string; exists: string }> = {
  learner_added: {
    reached:
      "SELECT account_id,first_at AS occurred_at FROM amp_activation_milestones WHERE step='learner_added'",
    exists:
      "SELECT 1 FROM amp_activation_milestones WHERE account_id='amp|'||$1 AND step='learner_added' AND date_trunc('milliseconds',first_at)=$2::timestamptz",
  },
  invoice_started: {
    reached:
      "SELECT account_id,min(created_at) AS occurred_at FROM amp_funding_requests WHERE account_id LIKE 'amp|%' GROUP BY account_id",
    exists:
      "SELECT 1 FROM amp_funding_requests WHERE account_id='amp|'||$1 AND date_trunc('milliseconds',created_at)=$2::timestamptz",
  },
};

/** Inside Google's window: a day short of 90 days old, as signups expire.
 * With `notBefore` (parameter `$n`), also not earlier than it. */
const recent = (notBefore: string | undefined, n: number) =>
  `m.occurred_at>now()-interval '89 days' AND m.occurred_at<=now()${notBefore === undefined ? "" : ` AND m.occurred_at>=$${n}::timestamptz`}`;

/** The signup export's eligibility, plus the milestone: reached after the
 * attributed click and within 90 days of it. `$1` destination key, `$2` the
 * milestone, `$3` notBefore when set. */
function candidates(
  milestone: GoogleMilestone,
  limit: number | null,
  notBefore: string | undefined,
) {
  return `WITH m AS (${SOURCES[milestone].reached})
    SELECT p.user_id,m.occurred_at,c.identifiers,c.id AS evidence_id FROM amp_parent_followups p
    JOIN m ON m.account_id='amp|'||p.user_id
    JOIN amp_ad_click_journeys j ON j.id=p.acquisition_journey_id AND j.account_id='amp|'||p.user_id AND j.expires_at>now()
    JOIN LATERAL (SELECT id,identifiers,first_observed_at FROM amp_ad_click_evidence c WHERE c.journey_id=j.id AND c.provider='google' AND c.observed_at<=p.verified_at ORDER BY c.first_observed_at DESC,c.sequence DESC LIMIT 1) c ON true
    WHERE p.new_account AND p.verified_at IS NOT NULL AND ${recent(notBefore, 3)}
      AND m.occurred_at>=c.first_observed_at AND m.occurred_at<c.first_observed_at+interval '90 days'
      AND NOT EXISTS(SELECT 1 FROM amp_ad_collection_withdrawals w WHERE w.account_id='amp|'||p.user_id AND w.provider='google')
      AND NOT EXISTS(SELECT 1 FROM amp_google_milestone_exports e WHERE e.user_id=p.user_id AND e.milestone=$2 AND e.destination_key=$1)
    ORDER BY m.occurred_at${limit ? ` LIMIT ${limit}` : ""}`;
}

const queue = (
  milestone: GoogleMilestone,
  notBefore?: string,
): AccountConversionQueue => ({
  table: "amp_google_milestone_exports",
  milestone,
  prefix: `amp_${milestone}_`,
  candidates: candidates(milestone, 100, notBefore),
  notBefore,
  current: CURRENT_ACCOUNT_HOLDER,
  source: SOURCES[milestone].exists,
});

type Client = Pick<GoogleDataManager, "milestone">;

/** Queue each configured milestone's newly eligible accounts. */
export async function collectMilestoneConversions(
  pool: Pool,
  config: MilestoneMeasurementConfig,
) {
  const collected: Partial<Record<GoogleMilestone, number>> = {};
  for (const [milestone, destination] of configuredMilestones(config))
    collected[milestone] = await collectAccountConversions(
      pool,
      queue(milestone, config.notBefore),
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
  for (const [milestone, destination] of configuredMilestones(config)) {
    const client = clientFor(destination);
    const key = googleConversionDestinationKey(destination);
    const collected = await collectAccountConversions(
      pool,
      queue(milestone, config.notBefore),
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
        config.notBefore,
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
  const { notBefore } = config;
  const after = notBefore === undefined ? [] : [notBefore];
  for (const [milestone, destination] of configuredMilestones(config)) {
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
