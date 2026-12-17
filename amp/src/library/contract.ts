/**
 * The open library's page contract: the class names, data attributes and
 * storage keys that its documents (built in Node, `amp/src/library/*.tsx`),
 * its stylesheet (`library.css`) and its two small scripts (the pre-paint
 * gate, `web/library-gate.ts`, and `web/library-entry.ts`) agree on. Every
 * page type (skill, watch, worksheet, hub and guide pages)
 * builds on these names, so one script and one stylesheet serve them all.
 *
 * Pure constants, no imports: the gate's budget is half a kilobyte.
 */

/** `<body class>` of every library document. */
export const LIBRARY_CLASS = "library";

/* On `<html>`. Separate constants, not an object: the gate is tiny. */
/** Who the page asks, set by the gate before first paint: `reader` (the
 * pitch, "What AMP adds"), `member` (signed in on this device: no pitch, a
 * plain "Practice in AMP") or `off` (a student's device: no pitch, no ask).
 * Absent without JavaScript: the pitch shows, its action a plain link. */
export const ASK_ATTR = "data-ask";
/** What "Try it free" says, from the visit this browser holds: `fresh`,
 * `resume` or `result` (web/library-entry.ts). Absent: `fresh`. */
export const VISIT_ATTR = "data-visit";

export type AskState = "reader" | "member" | "off";
export type VisitLabel = "fresh" | "resume" | "result";

/** Data attributes inside a page. */
export const DATA = {
  /** The page itself (`<main>`): `kind`, `band` and `skill` for its events. */
  kind: "data-library-kind",
  band: "data-library-band",
  skill: "data-library-skill",
  /** The pitch (library/pitch.tsx): what AMP adds to the free page, with
   * its terms and the hand-off to `/try-it`. A reader's alone. */
  pitch: "data-library-pitch",
  /** A search page's first hand-off, under its heading
   * (library/search-page.tsx): the pitch's action, so seeing it is seeing
   * the pitch. */
  pitchAction: "data-library-pitch-action",
  /** A link in the pitch's terms: its value names it for the events
   * (`funds`, `refund`). */
  pitchLink: "data-pitch-link",
  /** A hand-off to `/try-it` (`href="/try-it"`). Its value is where it sits:
   * `pitch` (the pitch's action) or `page` (a signed-in browser's plain
   * "Practice in AMP"). */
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
  /** Search (library/find.tsx): the header's way to it (a link to `/find`
   * that opens the search over the page), the search itself (`dialog` over
   * a page, `page` on `/find`, `films` on `/films`), and the files its script loads when a
   * visitor reaches for it (meta names), never before. */
  findLink: "data-find-link",
  finder: "data-finder",
  findScriptMeta: "amp-find",
  findIndexMeta: "amp-find-index",
  /** What each film says, on `/films` (library/search/format.ts `Narration`). */
  findSaidMeta: "amp-find-said",
  /** A film's card on `/films` (library/films-page.tsx): its slug. A search
   * there shows the same cards. */
  filmCard: "data-film-card",
  /** "See it on the map": a link to the map (`/pathways`); its value is
   * the skill whose sheet the map opens on arrival (MAP_ARRIVAL_KEY). */
  mapLink: "data-map-link",
} as const;

/** "See it on the map", handed to the map in this tab (`sessionStorage`):
 * `{ "skill": <id>, "at": <ms> }`, written on the press and read once by
 * the app as the map loads (web/nav/map-arrival.ts), which opens that
 * skill's sheet over the map. Never in the address: a library page's
 * address is its page, and the map's is the map. */
export const MAP_ARRIVAL_KEY = "amp.map-arrival";

/** Page kinds, as `library_view` reports them. */
export const LIBRARY_KINDS = [
  "hub",
  "grade",
  "skill",
  "film",
  "worksheet",
  "find",
  "guide",
  "films",
] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];
