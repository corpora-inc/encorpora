// @vitest-environment node
import { describe, expect, it } from "vitest";
import { libraryDocumentPaths } from "../catalog";
import {
  PAGES_SITEMAP,
  SITE_PAGES,
  publicPagePaths,
  robotsTxt,
  sitemapIndex,
  urlset,
} from "../sitemap";

const versus = ["/versus/a", "/versus/b"];

describe("the sitemaps", () => {
  it("list every public page once: the site's, the comparisons, then the library's", () => {
    const paths = publicPagePaths(versus);
    expect(paths).toEqual([...SITE_PAGES, ...versus, ...libraryDocumentPaths()]);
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
    expect(robotsTxt()).toBe(
      "User-agent: *\nAllow: /\nSitemap: https://amp.corpora.inc/sitemap.xml\n",
    );
  });
});
