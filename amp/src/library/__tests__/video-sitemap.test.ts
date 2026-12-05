// @vitest-environment node
// Node, not jsdom: the catalog draws problems with node:crypto, which the
// browser transform stubs (vite.config.ts). Pages are parsed with jsdom.
/*
 * The video sitemap (design §3.3): one entry per watch page, saying what
 * the page's own VideoObject and `<video>` say, and listed in the index.
 */
import { createRequire } from "node:module";
import { expect, test } from "vitest";
import { absoluteUrl, libraryPages, type FilmPage } from "../catalog";
import type { LibraryAssets } from "../shell";
import { PAGES_SITEMAP, sitemapIndex } from "../sitemap";
import { VIDEO_SITEMAP, videoSitemap } from "../video-sitemap";
import { renderWatchPage } from "../watch-page";

const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (
    text: string,
    options?: { contentType?: string },
  ) => { window: { document: Document } };
};

const VIDEO_NS = "http://www.google.com/schemas/sitemap-video/1.1";
const assets: LibraryAssets = {
  css: "/assets/library-aaaaaaaa.css",
  mathCss: "/assets/library-katex-aaaaaaaa.css",
  mathFonts: [],
  gate: "/assets/library-gate-aaaaaaaa.js",
  script: "/assets/library-bbbbbbbb.js",
  appEntry: "/assets/index-cccccccc.js",
  appCss: ["/assets/index-dddddddd.css"],
};

const films = libraryPages().filter(
  (page): page is FilmPage => page.kind === "film",
);
const xml = videoSitemap(films);
const doc = new JSDOM(xml, { contentType: "application/xml" }).window.document;
const tag = (parent: Element, name: string) =>
  parent.getElementsByTagNameNS(VIDEO_NS, name)[0]?.textContent ?? null;

test("is well-formed XML in the video namespace", () => {
  expect(doc.getElementsByTagName("parsererror").length).toBe(0);
  expect(doc.documentElement.localName).toBe("urlset");
  expect(xml).toContain(`xmlns:video="${VIDEO_NS}"`);
});

test("lists every watch page once, and only watch pages", () => {
  expect(films.length).toBeGreaterThan(0);
  const locs = [...doc.getElementsByTagName("url")].map(
    (url) => url.getElementsByTagName("loc")[0]!.textContent,
  );
  expect(locs).toEqual(films.map((page) => absoluteUrl(page.path)));
  expect(new Set(locs).size).toBe(locs.length);
});

test("says what each page says: file, poster, title, description, length, date", () => {
  const urls = [...doc.getElementsByTagName("url")];
  films.forEach((page, i) => {
    const url = urls[i]!;
    const page_ = new JSDOM(
      renderWatchPage(page, assets, { transcript: "/assets/t-aaaaaaaa.txt" }),
    ).window.document;
    const data = JSON.parse(
      page_.querySelector('script[type="application/ld+json"]')!.textContent!,
    )["@graph"].find((node: { "@type": string }) => node["@type"] === "VideoObject");
    expect(url.getElementsByTagNameNS(VIDEO_NS, "video").length).toBe(1);
    expect(tag(url, "content_loc")).toBe(data.contentUrl);
    expect(tag(url, "thumbnail_loc")).toBe(data.thumbnailUrl);
    expect(tag(url, "thumbnail_loc")).toBe(
      page_.querySelector("video")!.getAttribute("poster"),
    );
    expect(tag(url, "title")).toBe(page_.querySelector("h1")!.textContent);
    expect(tag(url, "description")).toBe(data.description);
    expect(tag(url, "description")!.length).toBeLessThanOrEqual(2048);
    // The description is text the page shows (its transcript opens with it).
    const bare = (text: string) => text.replace(/…$/, "").replace(/\s+/g, "");
    expect(bare(page_.querySelector("main")!.textContent!)).toContain(
      bare(tag(url, "description")!),
    );
    const seconds = Number(tag(url, "duration"));
    expect(Number.isInteger(seconds)).toBe(true);
    expect(seconds).toBeGreaterThanOrEqual(1);
    expect(seconds).toBeLessThanOrEqual(28800);
    expect(seconds).toBe(Math.round(page.film.durationSeconds));
    expect(tag(url, "publication_date")).toBe(data.uploadDate);
    expect(tag(url, "family_friendly")).toBe("yes");
    // Never a player page: the file plays on our watch page.
    expect(tag(url, "player_loc")).toBeNull();
  });
});

test("the sitemap index lists it beside the pages sitemap", () => {
  const index = sitemapIndex([PAGES_SITEMAP, VIDEO_SITEMAP]);
  expect(VIDEO_SITEMAP).toBe("video-sitemap.xml");
  expect(index).toContain(`<loc>${absoluteUrl(`/${VIDEO_SITEMAP}`)}</loc>`);
});
