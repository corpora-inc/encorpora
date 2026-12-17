// @vitest-environment node
import { describe, expect, it } from "vitest";
import { libraryDocumentPaths } from "../catalog";
import { searchPagePaths } from "../search-pages";
import {
  PAGES_SITEMAP,
  SITE_PAGES,
  publicPagePaths,
  robotsAllows,
  robotsTxt,
  sitemapIndex,
  urlset,
} from "../sitemap";

const versus = ["/versus/a", "/versus/b"];

describe("the sitemaps", () => {
  it("list every public page once: the site's, the search pages, the comparisons, then the library's", () => {
    const paths = publicPagePaths(versus);
    expect(paths).toEqual([
      ...SITE_PAGES,
      ...searchPagePaths(),
      "/films",
      ...versus,
      ...libraryDocumentPaths(),
    ]);
    expect(paths).toContain("/worksheets/6th-grade");
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain("/pathways/fraction-addition");
    expect(paths.some((path) => path.includes("?"))).toBe(false);
  });

  it("refuses a page twice, or an address with a query", () => {
    expect(() => publicPagePaths(["/versus"])).toThrow(/twice/);
    expect(() => publicPagePaths(["/versus/a?x=1"])).toThrow(/path/);
  });

  it("write a pages sitemap, an index naming it, and robots naming the index", () => {
    const pages = urlset(["/", "/pathways/fraction-addition"]);
    expect(pages).toContain(
      "<loc>https://amp.corpora.inc/pathways/fraction-addition</loc>",
    );
    expect(pages).toContain("<loc>https://amp.corpora.inc/</loc>");
    expect(pages.match(/<url>/g)).toHaveLength(2);
    const index = sitemapIndex([PAGES_SITEMAP]);
    expect(index).toContain("<sitemapindex");
    expect(index).toContain(
      "<sitemap><loc>https://amp.corpora.inc/sitemap-pages.xml</loc></sitemap>",
    );
    expect(robotsTxt()).toMatch(/^User-agent: \*\nAllow: \/\n/m);
    expect(robotsTxt()).toContain("\nSitemap: https://amp.corpora.inc/sitemap.xml\n");
  });

  it("close the signed-in screens and nothing public", () => {
    const robots = robotsTxt();
    const disallowed = [...robots.matchAll(/^Disallow: (.+)$/gm)].map((m) => m[1]!);
    expect(disallowed).toContain("/account");
    expect(disallowed).toContain("/school/");
    const open = (path: string) => robotsAllows(robots, path);
    for (const path of [...publicPagePaths(versus), "/api/v1/billing/prices", "/assets/x.js", "/sign-in", "/sign-up", "/try-it", "/school/start", "/school/connect", "/schools"])
      expect(open(path), path).toBe(true);
    for (const path of ["/account", "/family/x", "/me", "/me/level", "/school/abc/classes", "/school/startup-academy/classes", "/school/connector", "/practice", "/join/abc"])
      expect(open(path), path).toBe(false);
  });
});
