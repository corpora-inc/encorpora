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
  /** A film's player box: its film id. The box holds what the player
   * needs, from the manifest at build time, so nothing is asked of the
   * server: */
  film: "data-library-film",
  /** …its published data (`data.json`) and narration (`audio.m4a`), */
  filmData: "data-film-data",
  filmAudio: "data-film-audio",
  /** …its title and running time in seconds. */
  filmTitle: "data-film-title",
  filmDuration: "data-film-duration",
  /** The box's state (library/film-host.ts): absent at rest, `starting`
   * while the player loads behind the placeholder, `playing` once the film
   * has started (the placeholder steps aside, the player is the box). */
  filmState: "data-film-state",
  /** The placeholder's play button. */
  filmStart: "data-film-start",
  /** Where the player mounts, under the placeholder. */
  filmStage: "data-film-stage",
  /** The film player's module and its stylesheets (meta names), on pages
   * with a film; loaded only when a visitor reaches for one. */
  filmPlayerMeta: "amp-film-player",
  filmCssMeta: "amp-film-css",
  /** The header's way in: "Sign in", or for a signed-in browser
   * (`html[data-ask="member"]`, the gate's) "Open AMP". */
  signInLink: "data-sign-in-link",
  memberLink: "data-member-link",
  /** "See it on the map": a link to the map (`/pathways`); its value is
   * the skill whose sheet the map opens on arrival (MAP_ARRIVAL_KEY). */
  mapLink: "data-map-link",
} as const;

/** The library's own memory in this browser (`localStorage`). Never sent. */
export const LIBRARY_STORAGE_KEY = "amp.library";
/** "See it on the map", handed to the map in this tab (`sessionStorage`):
 * `{ "skill": <id>, "at": <ms> }`, written on the press and read once by
 * the app as the map loads (web/nav/map-arrival.ts), which opens that
 * skill's sheet over the map. Never in the address: a library page's
 * address is its page, and the map's is the map. */
export const MAP_ARRIVAL_KEY = "amp.map-arrival";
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
