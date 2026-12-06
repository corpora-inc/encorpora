/** The landing page an ad click is recorded against, checked on the server.
 * App pages are home, sign-up and the comparisons that exist in the versus
 * catalog; site pages are the AMP overview, the education-funds index and its
 * guides (`landing-paths.ts`). Only the origin that serves a page may name it. */
import versusCatalog from "../versus/catalog.json";
import { versusPath } from "../versus/catalog.js";
import {
  APP_ORIGIN,
  SITE_ORIGIN,
  appLandingPath,
  siteLandingPath,
} from "./landing-paths.js";

const appPages = new Set([
  "/",
  "/sign-up",
  "/versus",
  ...versusCatalog.map((entry) => versusPath(entry.slug)),
]);

/** The canonical URL of `path` on `origin`, or undefined when that origin
 * serves no such landing page. */
export function adClickSourceUrl(
  origin: string,
  path: string,
): string | undefined {
  const page =
    origin === APP_ORIGIN
      ? appLandingPath(path) === path && appPages.has(path)
      : origin === SITE_ORIGIN && siteLandingPath(path) === path;
  return page ? `${origin}${path}` : undefined;
}

/** A stored source URL names a real landing page exactly. */
export function isAdClickSourceUrl(url: string): boolean {
  const match = /^(https:\/\/[a-z.]+)(\/.*)$/.exec(url);
  return !!match && adClickSourceUrl(match[1]!, match[2]!) === url;
}
