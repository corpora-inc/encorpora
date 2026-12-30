import { errorDetailsSchema } from "./error-details.js";
import {
  purchaseAttemptSchema,
  purchaseActionSchema,
} from "./purchase-attempt.js";
import { entryContextSchema } from "./entry-context.js";
export { REFERRER_CATEGORIES, DEVICE_CLASSES } from "./entry-context.js";
import { BROWSER_KINDS } from "./browser-kind.js";
import { CAMPAIGN_NAMES } from "./campaign-names.js";
export { BROWSER_KINDS } from "./browser-kind.js";
import { z } from "zod";
import { visitStarts, VISIT_ANSWERS } from "../learning/visit-start.js";
import { siteActionSchema } from "./site-actions.js";
import { engagementSchema, TRAFFIC_KINDS, SCREENS } from "./engagement.js";

/**
 * The AMP funnel vocabulary, shared by the server and the web app. It is
 * fixed: the collection endpoint rejects any other name. Props are small,
 * closed objects with no free text, so event props cannot carry names, emails, answers or raw errors.
 * The optional envelope account scope is independently authenticated.
 */
export const FUNNEL_EVENTS = [
  "landing_view",
  "try_click",
  "placement_answer",
  "placement_done",
  "map_view",
  "practice_answer",
  "practice_skip",
  "lesson_open",
  "hint_use",
  "mastery",
  "email_saved",
  "session_start",
  "paywall_view",
  "paywall_dismiss",
  "plan_view",
  "plan_select",
  "checkout_start",
  "checkout_return",
  "purchase",
  "learner_added",
  "paid_practice_first",
  "refund_requested",
  "refund",
  "level_check_view",
  "purchase_attempt",
  "purchase_action",
  "trial_problem_view",
  "auth_failure",
  "page_view",
  "problem_rendered",
  "learning_request",
  "client_error",
  "external_runtime_error",
  "account_session",
  "auth_request",
  "pitch_view",
  "video_play",
  "video_progress",
  "buy_click",
  "workbook_click",
  "invite_view",
  "video_seconds",
  "first_interaction",
  "pitch_buy_seen",
  "starter_choice",
  "allowance_pause_view",
  "continue_click",
  "setup_step",
  "invoice_step",
  "plans_view",
  "ask_view",
  "ask_click",
  "ask_dismiss",
  "pay_open",
  "first_result_view",
  "first_result_print",
  "first_result_keep_going",
  "show_grown_up",
  "checkpoint_view",
  "checkpoint_keep_going",
  "checkpoint_print",
  "visit_start",
  "visit_answer",
  "visit_result_view",
  "visit_keep_click",
  "visit_sign_in_click",
  "visit_resume",
  "visit_unavailable",
  "visit_carried",
  "school_door",
  "pay_method",
  "pay_step",
  "research_join",
] as const;
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

/** Written only by the billing code from verified provider events. */
export const SERVER_ONLY_EVENTS = [
  "purchase",
  "refund",
] as const satisfies readonly FunnelEvent[];
export type ServerOnlyEvent = (typeof SERVER_ONLY_EVENTS)[number];
export type ClientEvent =
  Exclude<FunnelEvent, ServerOnlyEvent> | "page_engagement" | "site_action";

export const GRADE_BANDS = [
  "K",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "algebra-1",
  "geometry",
  "algebra-2",
] as const;
/** Coarse bands only; a birth year is never sent. */
export const AGE_BANDS = [
  "under-6",
  "6-8",
  "9-11",
  "12-14",
  "15-plus",
] as const;
export const PAYWALL_REASONS = ["limit", "choice"] as const;
export const PAYWALL_DISMISS_REASONS = [
  "closed",
  "not-now",
  "price",
  "need-more-practice",
  "ask-another-adult",
  "other",
] as const;
export const REFUND_REASONS = [
  "not-a-fit",
  "price",
  "duplicate",
  "technical",
  "unrecognized",
  "other",
] as const;
export const PLAN_INTERVALS = ["year", "month"] as const;
export const PITCH_PROGRAMS = ["ar-efa", "az-esa", "nh-efa"] as const;
/** Quartiles of the pitch video reached, each recorded once per tab. */
export const VIDEO_QUARTILES = [25, 50, 75, 100] as const;
/** Early watch marks: the quartiles of a long film are too coarse for the first
 * seconds, where most viewers decide. */
export const VIDEO_SECONDS = [3, 10, 20, 30] as const;
export const INTERACTION_KINDS = ["pointer", "key", "scroll"] as const;
/** The music mixes of the pitch film. Each browser hears one, for a live test. */
export const FILM_MIXES = ["a", "b", "c"] as const;
export type FilmMix = (typeof FILM_MIXES)[number];
export const BUY_PATHS = ["funded", "card"] as const;
/** Where a Buy control sits: the signed-out pitch, the free trial's toolbar,
 * or a trial invitation card. */
export const BUY_PLACES = ["pitch", "chrome", "invite"] as const;
/** Where a free-trial invitation to buy appeared. */
export const INVITE_PLACES = ["map", "workbook"] as const;
/** "What brings you to AMP?": the five answers on `/start`. */
export const STARTER_ANSWERS = [
  "myself",
  "parent",
  "tutor",
  "teacher",
  "school",
] as const;
/** The first-run screens after "What brings you to AMP?", by persona
 * (docs/engagement-measurement.md#activation-milestones). */
export const SETUP_STEPS = [
  "choose",
  "verify-email",
  "name",
  "kids",
  "ready",
  "students",
  "join",
  "year",
  "school",
] as const;
export const SETUP_ACTIONS = ["view", "complete"] as const;
/** The ESA/EFA invoice form, step by step: the page, each field's first
 * change, the term chosen, submit, and its outcome. */
export const INVOICE_STEPS = [
  "view",
  "term",
  "email",
  "student",
  "submit",
  "error",
  "success",
] as const;
export const INVOICE_ERRORS = [
  "validation",
  "unavailable",
  "network",
  "other",
] as const;
/** Who a first result is for (web/features/level/first-result.ts). */
export const FIRST_RESULT_FOR = ["adult", "child"] as const;
/** Who an allowance pause is for. A parent or a child is the family; a
 * teacher looking at a class is the class. */
export const PAUSE_FOR = ["family", "adult", "class"] as const;
/** The moments an ask to buy appears at (features/ask): the first result,
 * a workbook made, each checkpoint after the first result (20 to 90 free
 * problems, learning/checkpoints.ts) and the pause at 100. "25" was the
 * retired milestone card's (round 2026-12-02): valid for one release, so a
 * tab still open on it is counted. */
export const ASK_MOMENTS = [
  "first-result",
  "workbook",
  "20",
  "25",
  "30",
  "40",
  "50",
  "60",
  "70",
  "80",
  "90",
  "100",
] as const;
/** Who an ask speaks to. */
export const ASK_PERSONAS = ["parent", "adult", "tutor", "teacher"] as const;
/** Where an ask's action leads: "Choose your plan" (the pay sheet), or
 * /schools. "plans" was the retired Plans page's: kept, so an older tab's
 * click still counts. */
export const ASK_TARGETS = ["plans", "pay", "schools"] as const;
/** The two doors on `/schools` (quote, study), and the study application
 * started and sent. */
export const SCHOOL_DOOR_STEPS = ["quote", "study", "start", "sent"] as const;
/** Joining the study from `/research/pilot` (docs/research-join.md): the
 * application started (its first answer), sent on to the account step, back
 * signed in at the data-sharing step, agreed, a learner under 18 sent to a
 * parent, or the application left before it was sent (`stop`, with the
 * question it stopped at). The first answer after is `first_answer`
 * (activation). */
export const RESEARCH_JOIN_STEPS = [
  "start",
  "apply",
  "account",
  "agree",
  "ask-parent",
  "stop",
] as const;
/** Where a study application stopped: its first required question still
 * unanswered, or `continue` with every one answered. A question's name,
 * never its answer. */
export const RESEARCH_JOIN_QUESTIONS = [
  "age",
  "learners",
  "grades",
  "setting",
  "state",
  "continue",
] as const;
/** How "Choose your plan" was opened: the menu, an ask, Settings' plan, or
 * the pause (the retired Plans page's `plans_view` said the same). */
export const PAY_FROM = ["menu", "ask", "settings", "pause"] as const;
/** The pay sheet's tab: card, or education funds. */
export const PAY_METHODS = ["card", "esa"] as const;
/** The education-funds steps of the pay sheet. */
export const PAY_STEPS = ["program", "plan", "name"] as const;

const index = z.number().int().min(0).max(100_000);
/** An ask to buy: its moment and who it spoke to. */
const ask = z.strictObject({
  moment: z.enum(ASK_MOMENTS),
  persona: z.enum(ASK_PERSONAS),
});
const none = z.strictObject({});
/** A checkpoint's place on the free meter: 20, 30 … 90. */
const checkpointAt = z.number().int().min(20).max(90).multipleOf(10);
const checkpoint = z.strictObject({
  at: checkpointAt,
  for: z.enum(FIRST_RESULT_FOR),
});

export const funnelPropsSchemas = {
  page_engagement: engagementSchema,
  page_view: z.strictObject({
    screen: z.enum(SCREENS),
    page: z.enum([
      "sign-up",
      "sign-in",
      "reset-password",
      "trial-start",
      "trial-practice",
      "trial-map",
      "trial-plans",
      "starter",
      "funding-az",
      "funding-ar",
      "funding-nh",
      "invoice",
      "other",
    ]),
  }),
  account_session: none,
  /** The answer chosen on "What brings you to AMP?". */
  starter_choice: z.strictObject({
    answer: z.enum(STARTER_ANSWERS),
  }),
  /** The pause when a free allowance ends. */
  allowance_pause_view: z.strictObject({
    for: z.enum(PAUSE_FOR),
  }),
  /** "Continue with AMP" on that pause. */
  continue_click: none,
  /** The first result, shown after the answer that reaches it. */
  first_result_view: z.strictObject({ for: z.enum(FIRST_RESULT_FOR) }),
  /** Its workbook downloaded. */
  first_result_print: z.strictObject({ for: z.enum(FIRST_RESULT_FOR) }),
  /** "Keep going" from it. */
  first_result_keep_going: z.strictObject({ for: z.enum(FIRST_RESULT_FOR) }),
  /** A child's result turned to the grown-up's view, at a checkpoint when
   * `at` says which. Collects nothing. */
  show_grown_up: z.strictObject({ at: checkpointAt.optional() }),
  /** A checkpoint over practice (learning/checkpoints.ts), shown after the
   * answer or skip that reaches it, by who it is for. */
  checkpoint_view: checkpoint,
  /** "Keep practicing" from it. */
  checkpoint_keep_going: checkpoint,
  /** Its workbook downloaded. */
  checkpoint_print: checkpoint,
  /** Answering before an account (web/features/try): where it started. */
  visit_start: z.strictObject({ start: z.enum(visitStarts) }),
  /** A visit's answer, by its count (1 to the first result's). */
  visit_answer: z.strictObject({
    answered: z.number().int().min(1).max(VISIT_ANSWERS),
  }),
  /** The visit's result, after its last answer. */
  visit_result_view: none,
  /** A way to keep a visit's answers, chosen on its result: "Create a free
   * account" (`account`) or "Join the study" (`study`). None before
   * 2026-12-15, when the account was the only way. `from`: chosen where
   * Explain was tapped, not on the result. */
  visit_keep_click: z.strictObject({
    to: z.enum(["account", "study"]).optional(),
    from: z.enum(["explain"]).optional(),
  }),
  /** "Sign in" from a visit. */
  visit_sign_in_click: none,
  /** A visit picked up again in a later page. */
  visit_resume: none,
  /** A visit couldn't start or go on, and the visitor is offered sign-up
   * instead. Try it free's question before a visit
   * (features/pitch/visit-available.ts): the server said visits are off
   * ("off"), didn't answer in time ("timeout"), or the request failed
   * ("network"). A visit already under way: none on this server
   * ("unavailable", also every Try it free refusal recorded before
   * 2026-12-07), or too many from one address ("busy"). */
  visit_unavailable: z.strictObject({
    reason: z.enum(["unavailable", "busy", "off", "timeout", "network"]),
  }),
  /** A visit's answers became a new learner's. */
  visit_carried: z.strictObject({
    answered: z.number().int().min(1).max(VISIT_ANSWERS),
    as: z.enum(["myself", "parent"]),
  }),
  /** A door chosen on `/schools`, or the study application started or sent. */
  school_door: z.strictObject({ step: z.enum(SCHOOL_DOOR_STEPS) }),
  /** A step of joining the study, with the ad campaign the tab arrived from
   * (a known one only), so joins split by source even when the visitor's
   * first touch was another. Never an answer to the application. */
  research_join: z
    .strictObject({
      step: z.enum(RESEARCH_JOIN_STEPS),
      question: z.enum(RESEARCH_JOIN_QUESTIONS).optional(),
      campaign: z.enum(CAMPAIGN_NAMES).optional(),
    })
    // Only a stop names its question. No message: this ships in the entry.
    .refine((p) => (p.step === "stop") === !!p.question),
  /** A first-run screen shown, or its step done, with the persona when the
   * screen belongs to one ("What brings you to AMP?" and email confirmation
   * come before or outside a persona). */
  setup_step: z.strictObject({
    persona: z.enum(STARTER_ANSWERS).optional(),
    step: z.enum(SETUP_STEPS),
    action: z.enum(SETUP_ACTIONS),
  }),
  /** The ESA/EFA invoice form, for one program. Never what was typed. */
  invoice_step: z
    .strictObject({
      program: z.enum(PITCH_PROGRAMS),
      step: z.enum(INVOICE_STEPS),
      error: z.enum(INVOICE_ERRORS).optional(),
    })
    .refine((p) => (p.step === "error") === (p.error !== undefined), {
      message: "Only an error step carries an error category",
    }),
  problem_rendered: z.strictObject({ mode: z.enum(["trial", "practice"]) }),
  learning_request: z.strictObject({
    attemptId: z.uuidv4(),
    operation: z.enum([
      "problem",
      "answer",
      "skip",
      "hint",
      "progress",
      "trial",
      "catalog",
    ]),
    outcome: z.enum(["started", "succeeded", "failed", "cancelled"]),
    failure: z
      .enum([
        "authentication",
        "permission",
        "validation",
        "unavailable",
        "network",
        "contract",
      ])
      .optional(),
  }),
  external_runtime_error: z.strictObject({
    browser: z.enum(BROWSER_KINDS),
    screen: z.enum(SCREENS),
    count: z.number().int().min(1).max(1_000_000),
  }),
  client_error: z.strictObject({
    code: z.enum(["chunk_reload", "chunk_reload_blocked"]).optional(),
    reloadBlock: z
      .enum(["recent", "storage", "payment", "input", "native"])
      .optional(),
    ...errorDetailsSchema.shape,
    kind: z.enum(["error", "unhandled_rejection", "render"]),
    screen: z.enum(SCREENS),
    boundary: z.enum(["caught", "uncaught"]).optional(),
    /** In-app webview or standard browser, from user-agent markers. */
    browser: z.enum(BROWSER_KINDS).optional(),
  }),
  auth_request: z.strictObject({
    attemptId: z.uuidv4(),
    stage: z.enum([
      "configuration",
      "screen",
      "prepare",
      "social",
      "password",
      "passkey",
      "session",
    ]),
    outcome: z.enum(["started", "succeeded", "failed"]),
    provider: z.enum(["google", "apple", "microsoft", "github"]).optional(),
    ...errorDetailsSchema.pick({ exception: true, category: true }).shape,
  }),
  site_action: siteActionSchema,
  landing_view: z.strictObject({
    ...entryContextSchema.shape,
    browser: z.enum(BROWSER_KINDS).optional(),
  }),
  try_click: none,
  /** The signed-out parent pitch at `/`, with the funded program it names. */
  pitch_view: z.strictObject({ program: z.enum(PITCH_PROGRAMS).optional() }),
  video_play: z.strictObject({ mix: z.enum(FILM_MIXES).optional() }),
  video_progress: z.strictObject({
    percent: z.literal(VIDEO_QUARTILES),
    mix: z.enum(FILM_MIXES).optional(),
  }),
  video_seconds: z.strictObject({
    seconds: z.literal(VIDEO_SECONDS),
    mix: z.enum(FILM_MIXES).optional(),
  }),
  /** The first real input on the pitch: only its kind, never its contents. */
  first_interaction: z.strictObject({ kind: z.enum(INTERACTION_KINDS) }),
  /** The pitch's main Buy control came into view. */
  pitch_buy_seen: none,
  buy_click: z.strictObject({
    path: z.enum(BUY_PATHS),
    from: z.enum(BUY_PLACES).optional(),
  }),
  invite_view: z.strictObject({ at: z.enum(INVITE_PLACES) }),
  workbook_click: none,
  trial_problem_view: none,
  auth_failure: z.strictObject({
    method: z.enum(["passkey", "social"]),
    reason: z.enum(["exists", "cancelled", "failed", "incomplete"]),
    provider: z.enum(["google", "apple", "microsoft", "github"]).optional(),
    ...errorDetailsSchema.pick({ exception: true, category: true }).shape,
    promptDelayMs: z.number().int().min(0).max(60000).optional(),
    userActivation: z.boolean().optional(),
  }),
  placement_answer: z.strictObject({ index }),
  placement_done: z.strictObject({
    gradeBand: z.enum(GRADE_BANDS),
    ageBand: z.enum(AGE_BANDS).optional(),
  }),
  map_view: none,
  practice_answer: z.strictObject({ index }),
  /** A neutral pass. Per-template skip rates come from the problem records
   * (`npm run report:insights`), never from this anonymous stream. */
  practice_skip: none,
  lesson_open: none,
  hint_use: none,
  mastery: none,
  email_saved: none,
  session_start: z.strictObject({
    daysSinceFirstVisit: z.number().int().min(0).max(3650),
  }),
  /** Plans opened, and the program the account pays with, if any. */
  /** The retired Plans page, opened (round 2026-12-03): kept so an older
   * tab's events still count; "Choose your plan" records `pay_open`. */
  plans_view: z.strictObject({
    from: z.enum(PAY_FROM),
    program: z.enum(PITCH_PROGRAMS).optional(),
  }),
  ask_view: ask,
  ask_click: ask.extend({ to: z.enum(ASK_TARGETS) }),
  ask_dismiss: ask,
  /** "Choose your plan" opened: the tab it shows first, how it was opened
   * (none: a learner's own link, a shared address), and the account's
   * program, if any. */
  pay_open: z.strictObject({
    method: z.enum(PAY_METHODS),
    from: z.enum(PAY_FROM).optional(),
    program: z.enum(PITCH_PROGRAMS).optional(),
  }),
  /** The reader chose a tab of "Choose your plan". */
  pay_method: z.strictObject({ method: z.enum(PAY_METHODS) }),
  /** A step of its education-funds wizard, shown. */
  pay_step: z.strictObject({ step: z.enum(PAY_STEPS) }),
  paywall_view: z.strictObject({ reason: z.enum(PAYWALL_REASONS) }),
  paywall_dismiss: z.strictObject({ reason: z.enum(PAYWALL_DISMISS_REASONS) }),
  plan_view: none,
  plan_select: z.strictObject({ interval: z.enum(PLAN_INTERVALS) }),
  purchase_attempt: purchaseAttemptSchema,
  purchase_action: purchaseActionSchema,
  checkout_start: z.strictObject({ interval: z.enum(PLAN_INTERVALS) }),
  checkout_return: z.strictObject({ outcome: z.enum(["success", "cancel"]) }),
  purchase: z.strictObject({ interval: z.enum(PLAN_INTERVALS) }),
  learner_added: z.strictObject({ ageBand: z.enum(AGE_BANDS).optional() }),
  paid_practice_first: none,
  refund_requested: z.strictObject({ reason: z.enum(REFUND_REASONS) }),
  /** The free assessment's level check, shown after `index` problems. */
  level_check_view: z.strictObject({ index }),
  refund: z.strictObject({
    full: z.boolean(),
    /** A partial refund of the same purchase that later became full. */
    upgrade: z.literal(true).optional(),
    reason: z.enum(REFUND_REASONS).optional(),
  }),
} as const satisfies Record<
  FunnelEvent | "page_engagement" | "site_action",
  z.ZodType
>;

export type FunnelProps<
  E extends FunnelEvent | "page_engagement" | "site_action",
> = z.input<(typeof funnelPropsSchemas)[E]>;

/** `crypto.randomUUID()` output: a random version-4 UUID. */
export const visitorIdSchema = z.uuidv4();

/** One event inside a batch; `at` is the client's epoch-milliseconds clock. */
export const clientEventSchema = z
  .strictObject({
    event: z.enum([...FUNNEL_EVENTS, "page_engagement", "site_action"]),
    props: z.unknown().optional(),
    at: z.number().int().positive().max(8_640_000_000_000_000),
    id: z.uuidv4().optional(),
    sessionId: z.uuidv4().optional(),
  })
  .transform((value, ctx) => {
    if ((SERVER_ONLY_EVENTS as readonly string[]).includes(value.event)) {
      ctx.addIssue({ code: "custom", message: "server-only event" });
      return z.NEVER;
    }
    const props = funnelPropsSchemas[value.event].safeParse(value.props ?? {});
    if (!props.success) {
      ctx.addIssue({ code: "custom", message: "invalid props" });
      return z.NEVER;
    }
    return { ...value, props: props.data };
  });

export const MAX_EVENTS_PER_BATCH = 25;
export const MAX_BATCH_BYTES = 8192;

/** The body of `POST /api/v1/events`. `trial` is the device's trial token,
 * used by legacy clients only to read a coarse age band and never stored. */
export const eventBatchSchema = z.strictObject({
  visitorId: visitorIdSchema,
  accountScope: z.string().min(1).max(256).optional(),
  accountGeneration: z.union([z.literal("initial"), z.uuidv4()]).optional(),
  context: z.optional(entryContextSchema),
  traffic: z.enum(TRAFFIC_KINDS).optional(),
  trial: z
    .string()
    .regex(/^[A-Za-z0-9_-]{16,128}$/)
    .optional(),
  events: z.array(clientEventSchema).min(1).max(MAX_EVENTS_PER_BATCH),
});
export type EventBatch = z.infer<typeof eventBatchSchema>;

/** Validate one event's props, for server-side writers and tests. */
export function parseFunnelProps<E extends FunnelEvent>(
  event: E,
  props: unknown,
): z.output<(typeof funnelPropsSchemas)[E]> {
  return funnelPropsSchemas[event].parse(props ?? {}) as z.output<
    (typeof funnelPropsSchemas)[E]
  >;
}
