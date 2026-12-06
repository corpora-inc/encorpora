import { LIBRARY_ORIGIN, absoluteUrl, libraryDocumentPaths } from "./catalog";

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

/** Every public page's path: the site's, the comparisons (`versusPaths`, in
 * their catalog's order), then the library's. Each once. */
export function publicPagePaths(versusPaths: readonly string[]): string[] {
  const paths = [...SITE_PAGES, ...versusPaths, ...libraryDocumentPaths()];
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

/** robots.txt: everything open, and the index. */
export const robotsTxt = () =>
  `User-agent: *\nAllow: /\nSitemap: ${LIBRARY_ORIGIN}/sitemap.xml\n`;
