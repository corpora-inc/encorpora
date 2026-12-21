import { LIBRARY_ORIGIN, absoluteUrl, libraryDocumentPaths } from "./catalog";
import { searchPagePaths } from "./search-pages";
import { FILMS_PATH } from "./search/format";
import { arcadePages } from "../public-arcade/catalog";

/*
 * The site's sitemaps (design §3.3): `/sitemap.xml` is an index, and each
 * kind of page has its own file under it. Today one: every public page,
 * the library's from its catalog. No video sitemap: the films are drawn in
 * the browser, and a video sitemap names a video file.
 */

/** The public pages that are not the library's, in the order listed. */
export const SITE_PAGES = [
  "/",
  "/pathways",
  "/schools",
  "/schools/scope-and-sequence",
  "/schools/trust",
  "/schools/study",
  "/research",
  "/research/pilot",
  "/versus",
] as const;

/** The pages sitemap's file, under the index. */
export const PAGES_SITEMAP = "sitemap-pages.xml";

export const escapeXml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Every public page's path: the site's, the search pages
 * (library/search-pages.ts), the films' page, the comparisons (`versusPaths`, in their
 * catalog's order), the public arcade's while it is on
 * (public-arcade/switch.ts), then the library's. Each once. */
export function publicPagePaths(
  versusPaths: readonly string[],
  { arcade = false }: { arcade?: boolean } = {},
): string[] {
  const paths = [
    ...SITE_PAGES,
    ...searchPagePaths(),
    FILMS_PATH,
    ...versusPaths,
    ...(arcade ? arcadePages().map((page) => page.path) : []),
    ...libraryDocumentPaths(),
  ];
  const seen = new Set<string>();
  for (const path of paths) {
    if (!path.startsWith("/") || path.includes("?") || path.includes("#"))
      throw new Error(`Not a public page's path: ${path}`);
    if (seen.has(path)) throw new Error(`Listed twice: ${path}`);
    seen.add(path);
  }
  return paths;
}

/** A `<urlset>` of these paths. */
export function urlset(paths: readonly string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths
    .map((path) => `  <url><loc>${escapeXml(absoluteUrl(path))}</loc></url>`)
    .join("\n")}\n</urlset>\n`;
}

/** The index: one `<sitemap>` per file. */
export function sitemapIndex(files: readonly string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files
    .map((file) => `  <sitemap><loc>${escapeXml(`${LIBRARY_ORIGIN}/${file}`)}</loc></sitemap>`)
    .join("\n")}\n</sitemapindex>\n`;
}

/** Signed-in screens: private, never linked from a public page, and each
 * answered with `X-Robots-Tag: noindex` too (docker/nginx.conf). Prefixes.
 * Never `/api/`: a crawler that renders a public page fetches what the page
 * reads. Never a screen a public page links to (sign-in, sign-up, try it,
 * starting a class): it says noindex itself, which a crawler kept out could
 * never read, and Google lists a blocked address it finds linked. */
export const PRIVATE_PREFIXES = [
  "/account",
  "/family",
  "/me",
  "/learners/",
  "/pay/",
  "/practice",
  "/progress",
  "/profile/",
  "/inventory",
  "/overview",
  "/standings",
  "/design",
  "/join/",
  "/continue/",
  "/clever/",
  "/school/",
] as const;
/** Within a private prefix, what public pages link to. Each ends in `$` so it
 * opens that one address, not a school whose id starts with the same word. */
export const LINKED_SCREENS = ["/school/start$", "/school/connect$"] as const;

/** Whether robots.txt lets a crawler fetch `path`, by Google's rule: the
 * longest matching line wins, Allow on a tie, and `$` anchors the end. */
export function robotsAllows(robots: string, path: string): boolean {
  const longest = (kind: "Allow" | "Disallow") =>
    Math.max(
      -1,
      ...[...robots.matchAll(new RegExp(`^${kind}: (\\S+)$`, "gm"))]
        .map((match) => match[1]!)
        .filter((line) => (line.endsWith("$") ? path === line.slice(0, -1) : path.startsWith(line)))
        .map((line) => line.length),
    );
  return longest("Allow") >= longest("Disallow");
}

/** robots.txt: the public pages open to every crawler, search engines and AI
 * assistants alike; the signed-in screens closed; and the index. */
export const robotsTxt = () =>
  [
    "# AMP's public pages are open to every crawler, search engines and AI",
    "# assistants alike. Signed-in screens are private.",
    "User-agent: *",
    "Allow: /",
    ...PRIVATE_PREFIXES.map((prefix) => `Disallow: ${prefix}`),
    ...LINKED_SCREENS.map((path) => `Allow: ${path}`),
    "",
    `Sitemap: ${LIBRARY_ORIGIN}/sitemap.xml`,
    "",
  ].join("\n");
