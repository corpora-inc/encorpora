import { z } from "zod";
import { skills } from "../curriculum/catalog.js";
import { gradeBandOrder } from "../content/lesson-text.js";
import {
  FUNNEL_EVENTS,
  MAX_EVENTS_PER_BATCH,
  clientEventSchema,
  eventBatchSchema,
  type FunnelProps,
} from "./events.js";

/*
 * The open library's events (src/library/, the open-library design's
 * "Measurement"): what a reader of a library page does, by page kind, grade band and
 * public catalog id. Never what anyone typed, never an address.
 *
 * Their own module, read only by the collector (analytics/routes.ts): the
 * app's entry carries the funnel's schemas for its own collector client
 * (web/lib/analytics.ts), and has no room for the library's (its budget,
 * scripts/check-bundle-budget.ts). The library's script (web/library-entry.ts)
 * imports only these types.
 *
 * `library_ask_*` are not the app's `ask_*`: those are asks to buy, by
 * moment and persona. The library asks to answer, at `/try-it`.
 */
export const LIBRARY_EVENTS = [
  "library_view",
  "library_check",
  "library_video",
  "library_ask_view",
  "library_ask_click",
  "library_ask_dismiss",
] as const;
export type LibraryOwnEvent = (typeof LIBRARY_EVENTS)[number];

/** Page kinds (library/contract.ts `LIBRARY_KINDS`). */
const kind = z.enum(["hub", "grade", "skill", "film", "worksheet"]);
const skill = z.enum(skills.map((entry) => entry.id) as [string, ...string[]]);
const band = z.enum(gradeBandOrder as [string, ...string[]]);
/** A film id (content/lesson-films.ts), with any `--variant`. */
const film = z
  .string()
  .max(96)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*(?:--[a-z0-9-]+)?$/);
const asked = z.strictObject({ kind });

export const libraryPropsSchemas = {
  /** A library page, as it loads. */
  library_view: z.strictObject({
    kind,
    band: band.optional(),
    skill: skill.optional(),
  }),
  /** A "Check" panel opened: which of the page's three problems. */
  library_check: z.strictObject({
    skill,
    index: z.number().int().min(1).max(3),
  }),
  /** A library video played, then played to its end. */
  library_video: z.strictObject({
    film,
    place: z.enum(["skill", "film"]),
    step: z.enum(["play", "complete"]),
  }),
  /** The ask card came into view, was followed, or was quieted. */
  library_ask_view: asked,
  library_ask_click: asked,
  library_ask_dismiss: asked,
} as const satisfies Record<LibraryOwnEvent, z.ZodType>;

/** `try_click` from a library page: where the hand-off sat, and the skill
 * the page was about. The app's own (the pitch's) carries no props. */
export const libraryTryClick = z.strictObject({
  place: z.literal("library"),
  skill: skill.optional(),
});

/** Every event a library page sends: its own, and three of the funnel's. */
export type LibraryEvent =
  | LibraryOwnEvent
  | "try_click"
  | "landing_view"
  | "visit_unavailable";
export type LibraryEventProps<E extends LibraryEvent> =
  E extends LibraryOwnEvent
    ? z.input<(typeof libraryPropsSchemas)[E]>
    : E extends "try_click"
      ? z.input<typeof libraryTryClick>
      : E extends "landing_view" | "visit_unavailable"
        ? FunnelProps<E>
        : never;

const envelope = {
  at: z.number().int().positive().max(8_640_000_000_000_000),
  id: z.uuidv4().optional(),
  sessionId: z.uuidv4().optional(),
};

/** One library event in a batch. */
const libraryEventSchema = z
  .strictObject({
    event: z.enum([...LIBRARY_EVENTS, "try_click"]),
    props: z.unknown().optional(),
    ...envelope,
  })
  .transform((value, ctx) => {
    const schema =
      value.event === "try_click"
        ? libraryTryClick
        : libraryPropsSchemas[value.event];
    const props = schema.safeParse(value.props ?? {});
    if (!props.success) {
      ctx.addIssue({ code: "custom", message: "invalid props" });
      return z.NEVER;
    }
    return { ...value, props: props.data };
  });

/** The collector's batch: the funnel's events or the library's. A
 * `try_click` with no props is the pitch's (`funnelPropsSchemas`); one with
 * a place is a library page's. */
export const collectorBatchSchema = eventBatchSchema.extend({
  events: z
    .array(z.union([clientEventSchema, libraryEventSchema]))
    .min(1)
    .max(MAX_EVENTS_PER_BATCH),
});
export type CollectorBatch = z.infer<typeof collectorBatchSchema>;

/** Every event name the collector stores (the database's check lists the
 * same, migrations/). */
export const STORED_EVENTS = [...FUNNEL_EVENTS, ...LIBRARY_EVENTS];
