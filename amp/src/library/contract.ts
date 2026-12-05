/**
 * The open library's page contract: the class names, data attributes and
 * storage keys that its documents (built in Node, `amp/src/library/*.tsx`),
 * its stylesheet (`library.css`) and its two small scripts (the pre-paint
 * gate, `web/library-gate.ts`, and `web/library-entry.ts`) agree on. Every
 * page type (a skill page today; watch, grade and worksheet pages next)
 * builds on these names, so one script and one stylesheet serve them all.
 *
 * Pure constants, no imports: the gate's budget is half a kilobyte.
 */

/** `<body class>` of every library document. */
export const LIBRARY_CLASS = "library";

/* On `<html>`. Separate constants, not an object: the gate is tiny. */
/** The ask slot's state, set by the gate before first paint: `card` (the
 * ask), `member` (signed in on this device: no ask, and the hand-off says
 * "Practice in AMP") or `off` (nothing). Absent without JavaScript: the
 * card shows, as a plain link. */
export const ASK_ATTR = "data-ask";
/** What "Try it free" says, from the visit this browser holds: `fresh`,
 * `resume` or `result` (web/library-entry.ts). Absent: `fresh`. */
export const VISIT_ATTR = "data-visit";
/** `app`: the app boots over the document (set by the gate when this
 * history entry is the app's: a refresh inside the map). */
export const BOOT_ATTR = "data-boot";

export type AskState = "card" | "member" | "off";
export type VisitLabel = "fresh" | "resume" | "result";

/** Data attributes inside a page. */
export const DATA = {
  /** The page itself (`<main>`): `kind`, `band` and `skill` for its events. */
  kind: "data-library-kind",
  band: "data-library-band",
  skill: "data-library-skill",
  /** The one ask slot of a page. */
  askSlot: "data-ask-slot",
  /** "Not now" in the ask card. */
  askDismiss: "data-ask-dismiss",
  /** A hand-off to `/try-it` (`href="/try-it"`). Its value is where it sits:
   * `ask` (the card) or `page` (in the page). */
  tryLink: "data-try",
  /** One label of a hand-off, shown when `html[data-visit]` matches. */
  tryLabel: "data-try-label",
  /** A "Check" panel (`<details>`), numbered 1 to 3. */
  check: "data-check",
  /** A library video: its film id. */
  video: "data-library-video",
  /** "See it on the map": boots the app over the page. */
  mapBoot: "data-map-boot",
  /** The app's entry and stylesheets, for booting it (meta names). */
  appEntryMeta: "amp-app-entry",
  appCssMeta: "amp-app-css",
} as const;

/** The library's own memory in this browser (`localStorage`). Never sent. */
export const LIBRARY_STORAGE_KEY = "amp.library";
/** Days "Not now" quiets the ask card. */
export const ASK_QUIET_DAYS = 14;

/** Page kinds, as `library_view` reports them. */
export const LIBRARY_KINDS = [
  "hub",
  "grade",
  "skill",
  "film",
  "worksheet",
] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];
