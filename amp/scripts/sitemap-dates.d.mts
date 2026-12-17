/** Sitemap dates; see sitemap-dates.mjs. */
export function bodyText(html: string): string;
export function pageText(html: string): string;
export function digest(html: string): string;
export function sitemapPaths(xml: string): string[];
export function documentFile(path: string): string;
export type PageDates = { pages: Record<string, { digest: string; lastmod: string }> };
export function datePages(input: {
  digests: Record<string, string>;
  seedLedger: unknown;
  builtAt: string;
}): PageDates;
export function withLastmod(xml: string, ledger: PageDates): string;
