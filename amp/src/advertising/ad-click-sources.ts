/** The landing page an ad click is recorded against, checked on the server.
 * App pages are home, sign-up, the comparisons that exist in the versus
 * catalog and the open library's pages that exist (a skill's lesson, a
 * film's page); site pages are the AMP overview, the education-funds index
 * and its guides (`landing-paths.ts`). Only the origin that serves a page may
 * name it. */
import versusCatalog from "../versus/catalog.json";
import { versusPath } from "../versus/catalog.js";
import { skills } from "../curriculum/catalog.js";
import { lessonFilms } from "../content/lesson-films.js";
import { filmPath, filmSlug, skillPath } from "../library/paths.js";
import {
  APP_ORIGIN,
  SITE_ORIGIN,
  appLandingPath,
  siteLandingPath,
} from "./landing-paths.js";

/** Every app page an ad click may be recorded on, as its path. */
export const appLandingPages: ReadonlySet<string> = new Set([
  "/",
  "/sign-up",
  "/versus",
  ...versusCatalog.map((entry) => versusPath(entry.slug)),
  // The library's pages, as library/catalog.ts builds them: every skill's,
  // and every lesson film's (tests/acquisition-sources.test.ts keeps the
  // two lists equal).
  ...skills.map((skill) => skillPath(skill.id)),
  ...Object.values(lessonFilms).map((film) => filmPath(filmSlug(film.id))),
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
  return page && (origin === SITE_ORIGIN || appLandingPages.has(page))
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
