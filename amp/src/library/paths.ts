/*
 * The library's page addresses, with nothing heavy behind them: the catalog
 * (catalog.ts) builds every page at these, and the server checks an ad's
 * landing page against them (advertising/ad-click-sources.ts) without
 * loading the catalog's lessons or transcripts.
 */

export const skillPath = (id: string) => `/pathways/${id}`;
/** A film's watch page (design §2); its slug is `filmSlug`. */
export const filmPath = (slug: string) => `/films/${slug}`;
/** The shape of both (tests/acquisition-sources.test.ts holds every page to
 * it). Not the map (`/pathways`), which is the app's. */
export const LIBRARY_PAGE = /^\/(?:pathways|films)\/[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * A watch page's slug (design §2): the film id without its `--variant`.
 * A slug, once published, never changes: `SLUG_PINS` keeps the ones that
 * aren't the rule's, and a new film whose slug is taken fails the build
 * (pin one of the two here) rather than moving a page that exists
 * (films.ts).
 */
export const SLUG_PINS: Record<string, string> = {
  // The skill's first watch page was its lesson video's, at this address.
  "add-fractions--sa": "fraction-addition",
};
export const filmSlug = (id: string) =>
  SLUG_PINS[id] ?? id.replace(/--[a-z0-9-]+$/, "");
