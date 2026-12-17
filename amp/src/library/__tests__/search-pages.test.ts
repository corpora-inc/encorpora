// @vitest-environment node
import { filmsByGrade } from "../films-page";
import { filmsGradeId } from "../search/format";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { templates } from "../../math/engine";
import { PUBLIC_GRADES, publicGrade } from "../../workbook/public-edition";
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  TITLE_MAX,
  TITLE_SUFFIX,
  hasPage,
  libraryPages,
} from "../catalog";
import {
  gradeSample,
  placementSamples,
  renderSearchPage,
} from "../search-page";
import {
  searchPagePaths,
  searchPages,
  worksheetPath,
  worksheetPages,
  type SearchPage,
} from "../search-pages";
import type { LibraryAssets } from "../shell";

// jsdom ships no types; the document it parses is the DOM's.
const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string) => { window: { document: Document } };
};

const assets: LibraryAssets = {
  css: "/assets/library-css00000.css",
  mathCss: "/assets/library-katex-00000000.css",
  mathFonts: ["/assets/KaTeX_Main-Regular-00000000.woff2"],
  gate: "/assets/library-gate-00000000.js",
  script: "/assets/library-00000000.js",
  filmPlayer: "/assets/library-film-00000000.js",
  filmCss: "/assets/library-film-00000000.css",
  find: "/assets/library-search-00000000.js",
  findIndex: "/assets/library-search-index-00000000.json",
  findFilms: "/assets/library-search-films.json", findSaid: "/assets/library-search-said.json",
};

/** The grades' places on `/films`, and the page itself. */
const filmsIds = ["", ...filmsByGrade().map(({ band }) => filmsGradeId(band))];
const pages = searchPages();
const rendered = new Map(
  pages.map((page) => {
    const html = renderSearchPage(page, assets, {
      url: "https://amp.corpora.inc/assets/pathway-cards/x.png",
      alt: "A card",
    });
    return [page.path, { html, doc: new JSDOM(html).window.document }] as const;
  }),
);
/** The content AMP's generator and catalog wrote, not the page's own
 * copy: sample problems, their answers, worked examples, skill and film
 * lists. */
const GENERATED =
  ".library-sheet, .library-key, .library-problems, .lesson-example, .library-skill-list, .library-film-list";
/** What a reader sees: the body's text, KaTeX's MathML copy left out; or
 * only the page's own words. */
function text(page: SearchPage, own = false) {
  const body = rendered.get(page.path)!.doc.body.cloneNode(true) as HTMLElement;
  body
    .querySelectorAll(
      `.katex-mathml, script, style${own ? `, ${GENERATED}` : ""}`,
    )
    .forEach((node) => node.remove());
  return body.textContent!.replace(/\s+/g, " ").trim();
}

describe("the search pages", () => {
  it("have one worksheet page per grade and course, a hub, and the guides", () => {
    expect(worksheetPages().map((page) => page.band)).toEqual([
      ...PUBLIC_GRADES,
    ]);
    expect(searchPagePaths()).toEqual(
      expect.arrayContaining([
        "/worksheets",
        "/worksheets/kindergarten",
        "/worksheets/1st-grade",
        "/worksheets/8th-grade",
        "/worksheets/algebra-1",
        "/worksheets/precalculus",
        "/math-placement-test",
        "/math-ai",
        "/learn-algebra",
      ]),
    );
    expect(worksheetPath("6")).toBe("/worksheets/6th-grade");
    expect(new Set(searchPagePaths()).size).toBe(pages.length);
  });

  it("title and describe each page once, within what search shows, with its search in the title", () => {
    const all = [...libraryPages(), ...pages];
    expect(new Set(all.map((page) => page.title)).size).toBe(all.length);
    expect(new Set(all.map((page) => page.description)).size).toBe(all.length);
    for (const page of pages) {
      expect(page.title.endsWith(TITLE_SUFFIX)).toBe(true);
      expect(page.title.length).toBeLessThanOrEqual(
        TITLE_MAX + TITLE_SUFFIX.length,
      );
      expect(page.description.length).toBeGreaterThanOrEqual(DESCRIPTION_MIN);
      expect(page.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
      expect(page.title.toLowerCase()).toContain(page.query);
    }
  });

  describe.each(pages.map((page) => [page.path, page] as const))(
    "%s",
    (_, page) => {
      const { doc } = rendered.get(page.path)!;
      const words = text(page);

      it("is a whole document: one h1, its canonical, its data", () => {
        expect(doc.querySelectorAll("h1")).toHaveLength(1);
        expect(doc.querySelector("h1")!.textContent).toBe(page.heading);
        expect(
          doc.querySelector('link[rel="canonical"]')!.getAttribute("href"),
        ).toBe(`https://amp.corpora.inc${page.path}`);
        const data = JSON.parse(
          doc.querySelector('script[type="application/ld+json"]')!.textContent!,
        );
        const crumbs = data["@graph"].find(
          (node: { "@type": string }) => node["@type"] === "BreadcrumbList",
        );
        expect(
          crumbs.itemListElement.map((item: { name: string }) => item.name),
        ).toEqual(page.breadcrumbs.map((crumb) => crumb.label));
        expect(
          doc.querySelector("main")!.getAttribute("data-library-kind"),
        ).toBe(page.kind);
        expect(words.length).toBeGreaterThan(2000);
      });

      it("sells infinite, personalized workbooks, with no price and no reader assumed", () => {
        expect(words).toContain("Infinite, personalized workbooks");
        expect(words).not.toMatch(
          /your (?:child|kid|son|daughter)|printable|unlimited/i,
        );
        // A problem may be about a price; the page's own words never are.
        expect(text(page, true)).not.toMatch(/\$\s?\d|price|cost/i);
      });

      it("names no other program", () => {
        const catalog = JSON.parse(
          readFileSync(
            new URL("../../versus/catalog.json", import.meta.url),
            "utf8",
          ),
        ) as { name: string }[];
        for (const { name } of catalog) expect(words).not.toContain(name);
      });

      it("hands off to the free start, and links only pages that exist", () => {
        expect(
          doc.querySelectorAll('a[href="/try-it"][data-try="pitch"]').length,
        ).toBeGreaterThan(0);
        for (const link of doc.querySelectorAll<HTMLAnchorElement>(
          "main a[href^='/']",
        )) {
          const href = link.getAttribute("href")!;
          if (href.startsWith("/films#") || href === "/films")
            expect(filmsIds, href).toContain(href.split("#")[1] ?? "");
          else if (/^\/(?:pathways|films)\//.test(href))
            expect(hasPage(href), href).toBe(true);
          else if (
            href.startsWith("/worksheets") ||
            ["/math-placement-test", "/math-ai", "/learn-algebra"].includes(
              href,
            )
          )
            expect(searchPagePaths(), href).toContain(href);
        }
      });
    },
  );

  it("show each grade a sample its own grade's composer made, the same every build", () => {
    for (const band of PUBLIC_GRADES) {
      const sample = gradeSample(band);
      expect(sample.problems.length).toBeGreaterThanOrEqual(6);
      for (const item of sample.spec.sections.flatMap(
        (section) => section.items,
      ))
        expect(
          publicGrade(
            templates.find((template) => template.id === item.templateId)!,
          ),
        ).toBe(band);
      expect(gradeSample(band).spec).toEqual(sample.spec);
    }
    expect(placementSamples()).toHaveLength(7);
  });

  it("don't repeat one grade's words on another: each says its own", () => {
    // Sentences of 40 characters or more, shared between two grades' pages:
    // the hand-off panel and a few framing lines, never the substance.
    const sentences = (page: SearchPage) =>
      new Set(
        text(page)
          .split(/(?<=[.?!])\s+/)
          .filter((sentence) => sentence.length >= 40),
      );
    const grades = worksheetPages().map(sentences);
    for (let a = 0; a < grades.length; a++)
      for (let b = a + 1; b < grades.length; b++) {
        const shared = [...grades[a]!].filter((sentence) =>
          grades[b]!.has(sentence),
        );
        expect(
          shared.length / Math.min(grades[a]!.size, grades[b]!.size),
        ).toBeLessThan(0.25);
      }
  });
});
