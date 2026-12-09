/** Where an ad click may land and be recorded, by the shape of the page's
 * path: the server's check and the public site's guide slug rule. The app's
 * first script tests the same comparison shape (`selfTitledPath`) inline, to
 * keep the pitch small; a library page's capture (web/library-ad-click.ts)
 * tests the library's own shape (library/paths.ts `LIBRARY_PAGE`). The
 * server also checks each comparison and library page against the real
 * catalogs (`ad-click-sources.ts`); the site emits its capture script only on
 * the guide pages its configuration publishes. Learning routes never match. */
import { selfTitledPath } from "../analytics/page-titles.js";
// An open library page: a skill's lesson (`/pathways/<skill>`) or a film's
// (`/films/<slug>`), as library/paths.ts names them.
import { LIBRARY_PAGE } from "../library/paths.js";

export const APP_ORIGIN = "https://amp.corpora.inc";
export const SITE_ORIGIN = "https://corpora.inc";

/** An education-funds guide's slug: `/esa/<slug>/` (corpora-site config). */
export const FUNDING_GUIDE_SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const FUNDING_GUIDE_SLUG_MAX = 80;

/** The app page an ad click may land on, as the server records it: home,
 * sign-up, the comparisons (`/versus`, `/versus/<slug>`) and the library's
 * pages, each with or without a trailing slash, which the static server also
 * serves. */
export function appLandingPath(pathname: string): string | undefined {
  if (pathname === "/" || pathname === "/sign-up") return pathname;
  const path = pathname.replace(/\/$/, "");
  return selfTitledPath.test(path) || LIBRARY_PAGE.test(path)
    ? path
    : undefined;
}

/** The public site page an ad click may land on: the AMP overview, the
 * education-funds index, or a guide. */
export function siteLandingPath(pathname: string): string | undefined {
  if (pathname === "/amp/" || pathname === "/esa/") return pathname;
  const slug = /^\/esa\/([^/]+)\/$/.exec(pathname)?.[1];
  return slug &&
    slug.length <= FUNDING_GUIDE_SLUG_MAX &&
    FUNDING_GUIDE_SLUG.test(slug)
    ? pathname
    : undefined;
}
