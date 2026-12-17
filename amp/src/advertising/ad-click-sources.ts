/** The landing page an ad click is recorded against, checked on the server.
 * App pages are home, sign-up, the study's page and the comparisons that
 * exist in the versus catalog; site pages are the AMP overview, the education-funds index and its
 * guides (`landing-paths.ts`). Only the origin that serves a page may name it. */
import versusCatalog from "../versus/catalog.json";
import { versusPath } from "../versus/catalog.js";
import {
  APP_ORIGIN,
  SITE_ORIGIN,
  STUDY_LANDING_PATH,
  appLandingPath,
  siteLandingPath,
} from "./landing-paths.js";

const appPages = new Set([
  "/",
  "/sign-up",
  STUDY_LANDING_PATH,
  "/versus",
  ...versusCatalog.map((entry) => versusPath(entry.slug)),
]);

/** The canonical URL of `path` on `origin`, or undefined when that origin
 * serves no such landing page. An app path may end in a slash, as the static
 * server serves it; the URL never does. */
export function adClickSourceUrl(
  origin: string,
  path: string,
): string | undefined {
  const page =
    origin === APP_ORIGIN
      ? appLandingPath(path)
      : origin === SITE_ORIGIN
        ? siteLandingPath(path)
        : undefined;
  return page && (origin === SITE_ORIGIN || appPages.has(page))
    ? `${origin}${page}`
    : undefined;
}

/** OpenAI ads lead to AMP's home or sign-up page (the privacy notice says
 * so); its reference is kept from those two pages only. */
export function keepsClickFrom(provider: string, sourceUrl: string): boolean {
  return (
    provider !== "openai" ||
    sourceUrl === `${APP_ORIGIN}/` ||
    sourceUrl === `${APP_ORIGIN}/sign-up`
  );
}

/** A stored source URL names a real landing page exactly. */
export function isAdClickSourceUrl(url: string): boolean {
  const match = /^(https:\/\/[a-z.]+)(\/.*)$/.exec(url);
  return !!match && adClickSourceUrl(match[1]!, match[2]!) === url;
}
