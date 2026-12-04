import type { Pool } from "pg";
import { FILM_MIXES, type FilmMix, type FunnelEvent } from "./events.js";
import { funnelDay } from "./repository.js";

/** The one-product path from the pitch to paid practice. */
export const FUNNEL_STEPS = [
  "landing_view",
  "account_session",
  "starter_choice",
  "problem_rendered",
  "practice_answer",
  "allowance_pause_view",
  "continue_click",
  "checkout_start",
  "checkout_return",
  "purchase",
  "paid_practice_first",
] as const satisfies readonly FunnelEvent[];
const FUNNEL_LABELS = {
  landing_view: "landing",
  account_session: "signed up",
  starter_choice: "starter choice",
  problem_rendered: "first problem",
  practice_answer: "first answer",
  allowance_pause_view: "pause shown",
  continue_click: "Continue",
  checkout_start: "checkout start",
  checkout_return: "checkout return",
  purchase: "purchase",
  paid_practice_first: "paid practice",
} as const satisfies Record<(typeof FUNNEL_STEPS)[number], string>;
/** The retired free-trial path. Printed only when the cohort still has one
 * of its trial-only steps, with the shared later steps kept so an older
 * range reads as it did before. */
export const LEGACY_FUNNEL_STEPS = [
  "landing_view",
  "try_click",
  "placement_answer",
  "placement_done",
  "map_view",
  "practice_answer",
  "paywall_view",
  "plan_view",
  "plan_select",
  "checkout_start",
  "checkout_return",
  "purchase",
  "learner_added",
  "paid_practice_first",
] as const satisfies readonly FunnelEvent[];
const LEGACY_MARKERS = [
  "try_click",
  "placement_answer",
  "placement_done",
  "map_view",
  "paywall_view",
  "plan_view",
  "plan_select",
  "learner_added",
] as const satisfies readonly FunnelEvent[];

/** The signed-out pitch at `/`, then each way in. Buy splits by route; the
 * rest are counted against everyone who saw the pitch. */
export const PITCH_STEPS = [
  "pitch_view",
  "video_play",
  "video_progress:50",
  "video_progress:100",
  "buy_click:funded",
  "buy_click:card",
  "try_click",
  "account_session",
  "checkout_start",
  "purchase",
] as const;
/** The film's live music test: what each mix's listeners went on to do. Only a
 * browser that pressed play heard a mix, so that is the base for every rate. */
const FILM_MIX_SONGS: Record<FilmMix, string> = {
  a: "Let the Light In",
  b: "Rising Up",
  c: "Modus Operandi",
};
export type FilmMixResult = {
  mix: FilmMix;
  song: string;
  played: number;
  watchedHalf: number;
  finished: number;
  triedFree: number;
  signedUp: number;
  buyClicks: number;
  purchased: number;
  /** Share of those who played this mix who signed up. */
  signupRate: number | null;
};
/** In the free trial (from its start, `try_click`): each invitation to buy
 * and Buy from the trial's toolbar or an invitation. */
export const TRIAL_BUY_STEPS = [
  "try_click",
  "invite_view:map",
  "invite_view:workbook",
  "trial_buy_click:card",
  "trial_buy_click:funded",
  "checkout_start",
  "purchase",
] as const;
/** After an ask to buy (features/ask), by event day rather than first
 * visit (an ask comes days into a trial): each step a visitor shown an ask
 * reached in the window. `pay_open:*` is "Choose your plan" opened on that
 * tab; `pay_step:name` its education-funds wizard's last step reached.
 * `invoice` is an education-funds invoice made or used; its settlement is
 * the acquisition report's (funded purchases). */
export const ASK_STEPS = [
  "ask_view",
  "ask_click",
  "pay_open:card",
  "pay_open:esa",
  "pay_step:name",
  "checkout_start",
  "invoice",
  "purchase",
] as const;
export type AskStep = {
  step: (typeof ASK_STEPS)[number];
  visitors: number;
  /** Share of visitors shown an ask who also reached this step. */
  fromAsk: number | null;
};
/** Per moment: visitors shown it, who clicked, who set it aside. */
export type AskMomentRow = {
  moment: string;
  viewed: number;
  clicked: number;
  dismissed: number;
};
export type TrialBuyStep = {
  step: (typeof TRIAL_BUY_STEPS)[number];
  visitors: number;
  /** Share of trial starters who also reached this step. */
  fromTrial: number | null;
};
export type PitchStep = {
  step: (typeof PITCH_STEPS)[number];
  visitors: number;
  /** Share of pitch viewers who also reached this step. */
  fromPitch: number | null;
};

export type FunnelStep = {
  event: string;
  label: string;
  visitors: number;
  /** Share of the previous step's visitors who also reached this one. */
  fromPrevious: number | null;
  fromFirst: number | null;
  /** Previous step's visitors who did not reach this one. */
  dropOff: number;
};
export type Breakdown = {
  key: string;
  visitors: number;
  signedUp: number;
  firstProblem: number;
  purchased: number;
  conversion: number | null;
};
export type FunnelReport = {
  from: string;
  to: string;
  visitors: number;
  steps: FunnelStep[];
  /** The retired trial path, or null when this range has none of its events. */
  legacy: FunnelStep[] | null;
  pitch: PitchStep[];
  filmMixes: FilmMixResult[];
  trialBuy: TrialBuyStep[];
  /** `sheetViews`: visitors who opened "Choose your plan", by any way. */
  ask: { steps: AskStep[]; moments: AskMomentRow[]; sheetViews: number };
  unattributedPurchases: number;
  breakdowns: Record<
    "source" | "device" | "ageBand" | "gradeBand",
    Breakdown[]
  >;
  daysToPurchase: {
    purchasers: number;
    median: number | null;
    p75: number | null;
    buckets: { bucket: string; purchasers: number }[];
  };
  returnVisits: { returned: number; rate: number | null; within7Days: number };
  paywallDismissReasons: { reason: string; count: number }[];
  refunds: {
    purchases: number;
    refunds: number;
    fullRefunds: number;
    rate: number | null;
    requestedReasons: { reason: string; count: number }[];
  };
  archived: { event: string; count: number }[];
};

const customerEvent = `(visitor_id IS NULL OR visitor_id IN (SELECT visitor_id FROM amp_funnel_visitors WHERE traffic_kind NOT IN ('internal','automated')))`;

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

/**
 * Aggregates only: every figure is a count or rate over visitors whose first
 * visit is in the UTC days [from, to). Billing events on those days count too.
 */
export async function funnelReport(
  pool: Pool,
  window: { from: Date; to: Date },
): Promise<FunnelReport> {
  const range = [funnelDay(window.from), funnelDay(window.to)];
  const cohort = `v.first_seen>=$1 AND v.first_seen<$2 AND v.traffic_kind NOT IN ('internal','automated')`;
  const q = async <T extends Record<string, unknown>>(
    sql: string,
    args = range,
  ) => (await pool.query<T>(sql, args)).rows;
  const [{ visitors }] = await q<{ visitors: number }>(
    `SELECT count(*)::int AS visitors FROM amp_funnel_visitors v WHERE ${cohort}`,
  );
  // Per visitor, the funnel steps reached; only counts leave this function.
  // Pitch steps carry their one distinguishing prop (`buy_click:card`).
  const visitorPaths = await q<{ events: string[]; mixes: string[] | null }>(
    `SELECT array_agg(DISTINCT CASE
           WHEN e.event='buy_click' AND e.props->>'from' IN ('chrome','invite')
             THEN 'trial_buy_click:'||(e.props->>'path')
           WHEN e.event='buy_click' THEN 'buy_click:'||(e.props->>'path')
           WHEN e.event='invite_view' THEN 'invite_view:'||(e.props->>'at')
           WHEN e.event='video_progress' THEN 'video_progress:'||(e.props->>'percent')
           ELSE e.event END) AS events,
         array_agg(DISTINCT e.props->>'mix') FILTER (WHERE e.event='video_play' AND e.props ? 'mix') AS mixes
       FROM amp_funnel_events e JOIN amp_funnel_visitors v USING(visitor_id)
       WHERE ${cohort} AND (e.event<>'checkout_return' OR e.props->>'outcome'='success')
       GROUP BY e.visitor_id`,
  );
  const paths = visitorPaths.map((r) => new Set(r.events));
  const reachedCount = (...events: string[]) =>
    paths.filter((path) => events.every((e) => path.has(e))).length;
  const stepsFor = (
    events: readonly string[],
    labelOf: (event: string) => string,
  ): FunnelStep[] => {
    const first = reachedCount(events[0]);
    return events.map((event, i) => {
      const count = reachedCount(event);
      const label = labelOf(event);
      if (i === 0)
        return {
          event,
          label,
          visitors: count,
          fromPrevious: null,
          fromFirst: ratio(count, first),
          dropOff: 0,
        };
      const previous = reachedCount(events[i - 1]);
      const continued = reachedCount(events[i - 1], event);
      return {
        event,
        label,
        visitors: count,
        fromPrevious: ratio(continued, previous),
        fromFirst: ratio(count, first),
        dropOff: previous - continued,
      };
    });
  };
  const steps = stepsFor(
    FUNNEL_STEPS,
    (event) => FUNNEL_LABELS[event as (typeof FUNNEL_STEPS)[number]],
  );
  const legacy = LEGACY_MARKERS.some((event) => reachedCount(event) > 0)
    ? stepsFor(LEGACY_FUNNEL_STEPS, (event) => event)
    : null;
  // A browser that cleared its storage can hear two mixes; it counts for neither.
  const filmMixes: FilmMixResult[] = FILM_MIXES.map((mix) => {
    const heard = visitorPaths
      .filter((r) => r.mixes?.length === 1 && r.mixes[0] === mix)
      .map((r) => new Set(r.events));
    const did = (...events: string[]) =>
      heard.filter((path) => events.some((e) => path.has(e))).length;
    return {
      mix,
      song: FILM_MIX_SONGS[mix],
      played: heard.length,
      watchedHalf: did("video_progress:50"),
      finished: did("video_progress:100"),
      triedFree: did("try_click", "problem_rendered"),
      signedUp: did("account_session"),
      buyClicks: did(
        "buy_click:card",
        "buy_click:funded",
        "trial_buy_click:card",
        "trial_buy_click:funded",
      ),
      purchased: did("purchase"),
      signupRate: ratio(did("account_session"), heard.length),
    };
  });
  const pitchViewers = reachedCount("pitch_view");
  const pitch: PitchStep[] = PITCH_STEPS.map((step) => ({
    step,
    visitors: reachedCount("pitch_view", step),
    fromPitch: ratio(reachedCount("pitch_view", step), pitchViewers),
  }));
  const trialStarters = reachedCount("try_click");
  const trialBuy: TrialBuyStep[] = TRIAL_BUY_STEPS.map((step) => ({
    step,
    visitors: reachedCount("try_click", step),
    fromTrial: ratio(reachedCount("try_click", step), trialStarters),
  }));
  const ask = await askReport(q);
  const [{ unattributed }] = await q<{ unattributed: number }>(
    `SELECT count(*)::int AS unattributed FROM amp_funnel_events
     WHERE event='purchase' AND visitor_id IS NULL AND occurred_on>=$1 AND occurred_on<$2`,
  );
  const breakdown = async (column: string) =>
    (
      await q<{
        key: string;
        visitors: number;
        signed_up: number;
        first_problem: number;
        purchased: number;
      }>(
        `SELECT COALESCE(${column},'unknown') AS key,count(*)::int AS visitors,
           count(*) FILTER (WHERE EXISTS(SELECT 1 FROM amp_funnel_events e
             WHERE e.visitor_id=v.visitor_id
               AND e.event='account_session'))::int AS signed_up,
           count(*) FILTER (WHERE EXISTS(SELECT 1 FROM amp_funnel_events e
             WHERE e.visitor_id=v.visitor_id
               AND e.event='problem_rendered'))::int AS first_problem,
           count(*) FILTER (WHERE v.converted_on IS NOT NULL)::int AS purchased
         FROM amp_funnel_visitors v WHERE ${cohort}
         GROUP BY 1 ORDER BY visitors DESC,key`,
      )
    ).map((r) => ({
      key: r.key,
      visitors: r.visitors,
      signedUp: r.signed_up,
      firstProblem: r.first_problem,
      purchased: r.purchased,
      conversion: ratio(r.purchased, r.visitors),
    }));
  const breakdowns = {
    source: await breakdown("COALESCE(v.utm_source,v.referrer)"),
    device: await breakdown("v.device"),
    ageBand: await breakdown("v.age_band"),
    gradeBand: await breakdown("v.grade_band"),
  };
  const days = (
    await q<{ days: number }>(
      `SELECT (v.converted_on-v.first_seen)::int AS days
       FROM amp_funnel_visitors v WHERE ${cohort} AND v.converted_on IS NOT NULL ORDER BY 1`,
    )
  ).map((r) => r.days);
  const pct = (p: number) =>
    days.length
      ? days[Math.min(days.length - 1, Math.floor(p * days.length))]
      : null;
  const bucketOf = (d: number) =>
    d === 0
      ? "same day"
      : d === 1
        ? "1 day"
        : d <= 7
          ? "2–7 days"
          : d <= 30
            ? "8–30 days"
            : "31+ days";
  const bucketNames = [
    "same day",
    "1 day",
    "2–7 days",
    "8–30 days",
    "31+ days",
  ];
  const [returns] = await q<{ returned: number; within7: number }>(
    `SELECT count(*) FILTER (WHERE r.max_days>=1)::int AS returned,
       count(*) FILTER (WHERE r.min_days BETWEEN 1 AND 7)::int AS within7
     FROM (SELECT v.visitor_id,
       max((e.props->>'daysSinceFirstVisit')::int) AS max_days,
       min(NULLIF((e.props->>'daysSinceFirstVisit')::int,0)) AS min_days
       FROM amp_funnel_visitors v JOIN amp_funnel_events e USING(visitor_id)
       WHERE ${cohort} AND e.event='session_start' GROUP BY v.visitor_id) r`,
  );
  const reasons = (event: string) =>
    q<{ reason: string; count: number }>(
      `SELECT e.props->>'reason' AS reason,count(*)::int AS count
       FROM amp_funnel_events e WHERE e.event='${event}' AND e.occurred_on>=$1 AND e.occurred_on<$2 AND ${customerEvent}
       GROUP BY 1 ORDER BY 2 DESC,1`,
    );
  const [billing] = await q<{
    purchases: number;
    refunds: number;
    full: number;
  }>(
    `SELECT count(*) FILTER (WHERE event='purchase')::int AS purchases,
       count(*) FILTER (WHERE event='refund' AND props->>'upgrade' IS NULL)::int AS refunds,
       count(*) FILTER (WHERE event='refund' AND props->>'full'='true')::int AS full
     FROM amp_funnel_events WHERE occurred_on>=$1 AND occurred_on<$2 AND ${customerEvent}`,
  );
  const archived = await q<{ event: string; count: number }>(
    `SELECT event,sum(count)::int AS count FROM amp_funnel_aggregates
     WHERE month>=date_trunc('month',$1::date) AND month<$2::date GROUP BY 1 ORDER BY 1`,
  );
  return {
    from: range[0],
    to: range[1],
    visitors,
    steps,
    legacy,
    pitch,
    filmMixes,
    trialBuy,
    ask,
    unattributedPurchases: unattributed,
    breakdowns,
    daysToPurchase: {
      purchasers: days.length,
      median: pct(0.5),
      p75: pct(0.75),
      buckets: bucketNames.map((bucket) => ({
        bucket,
        purchasers: days.filter((d) => bucketOf(d) === bucket).length,
      })),
    },
    returnVisits: {
      returned: returns.returned,
      rate: ratio(returns.returned, visitors),
      within7Days: returns.within7,
    },
    paywallDismissReasons: await reasons("paywall_dismiss"),
    refunds: {
      purchases: billing.purchases,
      refunds: billing.refunds,
      fullRefunds: billing.full,
      rate: ratio(billing.refunds, billing.purchases),
      requestedReasons: await reasons("refund_requested"),
    },
    archived,
  };
}

const percent = (value: number | null) =>
  value === null ? "—" : `${(value * 100).toFixed(1)}%`;
function table(headers: string[], rows: (string | number)[][]): string {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => String(r[i]).length)),
  );
  const line = (cells: (string | number)[]) =>
    cells
      .map((c, i) =>
        i === 0 ? String(c).padEnd(widths[i]) : String(c).padStart(widths[i]),
      )
      .join("  ");
  return [
    line(headers),
    widths.map((w) => "-".repeat(w)).join("  "),
    ...rows.map(line),
  ].join("\n");
}

export function formatFunnelReport(report: FunnelReport): string {
  const out: string[] = [
    `AMP funnel, visitors first seen ${report.from} up to ${report.to}: ${report.visitors} visitors`,
    "",
    table(
      ["Step", "Visitors", "From previous", "From landing", "Lost"],
      report.steps.map((s) => [
        s.label,
        s.visitors,
        percent(s.fromPrevious),
        percent(s.fromFirst),
        s.dropOff,
      ]),
    ),
  ];
  if (report.legacy)
    out.push(
      "",
      "Legacy free trial (retired)",
      table(
        ["Step", "Visitors", "From previous", "From landing", "Lost"],
        report.legacy.map((s) => [
          s.event,
          s.visitors,
          percent(s.fromPrevious),
          percent(s.fromFirst),
          s.dropOff,
        ]),
      ),
    );
  if (report.pitch[0]?.visitors)
    out.push(
      "",
      table(
        ["Pitch step", "Visitors", "From pitch"],
        report.pitch.map((s) => [s.step, s.visitors, percent(s.fromPitch)]),
      ),
    );
  if (report.filmMixes.some((m) => m.played))
    out.push(
      "",
      table(
        [
          "Film mix",
          "Played",
          "Half",
          "Finished",
          "Tried free",
          "Signed up",
          "Sign-up rate",
          "Buy clicks",
          "Bought",
        ],
        report.filmMixes.map((m) => [
          `${m.mix}: ${m.song}`,
          m.played,
          m.watchedHalf,
          m.finished,
          m.triedFree,
          m.signedUp,
          percent(m.signupRate),
          m.buyClicks,
          m.purchased,
        ]),
      ),
    );
  if (report.trialBuy[0]?.visitors)
    out.push(
      "",
      table(
        ["Trial buy step", "Visitors", "From trial start"],
        report.trialBuy.map((s) => [s.step, s.visitors, percent(s.fromTrial)]),
      ),
    );
  if (report.ask.steps[0]?.visitors || report.ask.sheetViews)
    out.push(
      "",
      `Asks to buy, by event day ("Choose your plan" opened by ${report.ask.sheetViews} visitors; funded settlement: the acquisition report)`,
      table(
        ["Ask step", "Visitors", "From ask"],
        report.ask.steps.map((s) => [s.step, s.visitors, percent(s.fromAsk)]),
      ),
      "",
      table(
        ["Ask moment", "Shown", "Clicked", "Not now"],
        report.ask.moments.map((m) => [
          m.moment,
          m.viewed,
          m.clicked,
          m.dismissed,
        ]),
      ),
    );
  if (report.unattributedPurchases)
    out.push(
      `Unattributed verified purchases: ${report.unattributedPurchases}`,
    );
  const titles = {
    source: "Source",
    device: "Device",
    ageBand: "Age band",
    gradeBand: "Placed grade",
  };
  for (const [key, rows] of Object.entries(report.breakdowns))
    out.push(
      "",
      table(
        [
          titles[key as keyof typeof titles],
          "Visitors",
          "Signed up",
          "First problem",
          "Purchased",
          "Conversion",
        ],
        rows.map((r) => [
          r.key,
          r.visitors,
          r.signedUp,
          r.firstProblem,
          r.purchased,
          percent(r.conversion),
        ]),
      ),
    );
  const d = report.daysToPurchase;
  out.push(
    "",
    `Days to purchase: ${d.purchasers} purchasers, median ${d.median ?? "—"}, 75th percentile ${d.p75 ?? "—"}`,
    table(
      ["Bucket", "Purchasers"],
      d.buckets.map((b) => [b.bucket, b.purchasers]),
    ),
    "",
    `Return visits: ${report.returnVisits.returned} (${percent(report.returnVisits.rate)}), ${report.returnVisits.within7Days} within 7 days`,
    "",
    table(
      ["Paywall dismissed because", "Count"],
      report.paywallDismissReasons.map((r) => [r.reason, r.count]),
    ),
    "",
    `Refunds: ${report.refunds.refunds} of ${report.refunds.purchases} purchases (${percent(report.refunds.rate)}), ${report.refunds.fullRefunds} full`,
    table(
      ["Refund requested because", "Count"],
      report.refunds.requestedReasons.map((r) => [r.reason, r.count]),
    ),
  );
  if (report.archived.length)
    out.push(
      "",
      table(
        ["Archived converted-visitor events", "Count"],
        report.archived.map((r) => [r.event, r.count]),
      ),
    );
  return out.join("\n");
}

/** The asks' block (ASK_STEPS): visitors shown an ask in the window, what
 * they went on to do in it, and each moment's views, clicks and dismissals.
 * Counts only. */
async function askReport(
  q: <T extends Record<string, unknown>>(sql: string) => Promise<T[]>,
): Promise<FunnelReport["ask"]> {
  // A customer's events in the window (never internal or automated traffic).
  const inWindow = `e.occurred_on>=$1 AND e.occurred_on<$2
    AND e.visitor_id IN (SELECT visitor_id FROM amp_funnel_visitors
      WHERE traffic_kind NOT IN ('internal','automated'))`;
  const rows = await q<{ events: string[] }>(
    `SELECT array_agg(DISTINCT CASE
           WHEN e.event='pay_open' THEN 'pay_open:'||(e.props->>'method')
           WHEN e.event='pay_step' THEN 'pay_step:'||(e.props->>'step')
           WHEN e.event='purchase_attempt' THEN 'invoice'
           ELSE e.event END) AS events
       FROM amp_funnel_events e
       WHERE ${inWindow} AND e.visitor_id IS NOT NULL
         AND (e.event IN ('ask_view','ask_click','pay_open','pay_step','checkout_start','purchase')
           OR (e.event='purchase_attempt'
             AND e.props->>'stage' IN ('funded_invoice','funded_claim')
             AND e.props->>'outcome'='succeeded'))
       GROUP BY e.visitor_id`,
  );
  const shown = rows
    .map((r) => new Set(r.events))
    .filter((path) => path.has("ask_view"));
  const viewers = shown.length;
  const steps = ASK_STEPS.map((step) => {
    const visitors = shown.filter((path) => path.has(step)).length;
    return { step, visitors, fromAsk: ratio(visitors, viewers) };
  });
  const moments = await q<{
    moment: string;
    viewed: number;
    clicked: number;
    dismissed: number;
  }>(
    `SELECT e.props->>'moment' AS moment,
       count(DISTINCT e.visitor_id) FILTER (WHERE e.event='ask_view')::int AS viewed,
       count(DISTINCT e.visitor_id) FILTER (WHERE e.event='ask_click')::int AS clicked,
       count(DISTINCT e.visitor_id) FILTER (WHERE e.event='ask_dismiss')::int AS dismissed
     FROM amp_funnel_events e
     WHERE ${inWindow} AND e.event IN ('ask_view','ask_click','ask_dismiss')
     GROUP BY 1 ORDER BY 1`,
  );
  const [{ sheet }] = await q<{ sheet: number }>(
    `SELECT count(DISTINCT e.visitor_id)::int AS sheet FROM amp_funnel_events e
     WHERE ${inWindow} AND e.event='pay_open'`,
  );
  return { steps, moments, sheetViews: sheet };
}
