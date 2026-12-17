/** Where an ad click may land and be recorded, by the shape of the page's
 * path: the server's check and the public site's guide slug rule. The app's
 * first script tests the same comparison shape (`selfTitledPath`) inline, to
 * keep the pitch small. The server also checks each comparison against the
 * real catalog (`ad-click-sources.ts`); the site emits its capture script
 * only on the guide pages its configuration publishes. Learning routes never
 * match. */
import { selfTitledPath } from "../analytics/page-titles.js";

export const APP_ORIGIN = "https://amp.corpora.inc";
export const SITE_ORIGIN = "https://corpora.inc";

/** An education-funds guide's slug: `/esa/<slug>/` (corpora-site config). */
export const FUNDING_GUIDE_SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const FUNDING_GUIDE_SLUG_MAX = 80;

/** The study's page (docs/research-join.md): an ad click that lands there
 * is bound to the study join it leads to. */
export const STUDY_LANDING_PATH = "/research/pilot";

/** The app page an ad click may land on, as the server records it: home,
 * sign-up, the study's page and the comparisons (`/versus`,
 * `/versus/<slug>`); all but home and sign-up either with a trailing slash,
 * which the static server also serves. */
export function appLandingPath(pathname: string): string | undefined {
  if (pathname === "/" || pathname === "/sign-up") return pathname;
  const path = pathname.replace(/\/$/, "");
  return path === STUDY_LANDING_PATH || selfTitledPath.test(path)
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
