// @vitest-environment node
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { libraryPages, pageAt, type SkillPage } from "../catalog";
import type { LibraryAssets } from "../shell";
import { renderSkillPage } from "../skill-page";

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

/** Three skills: an early grade with a film, a middle grade with math
 * notation, a high-school course. */
const fixtures = ["fraction-addition", "exponent-laws", "complex-numbers"];

function render(id: string) {
  const page = pageAt(`/pathways/${id}`) as SkillPage;
  const html = renderSkillPage(page, assets, {
    url: "https://amp.corpora.inc/assets/pathway-cards/x.png",
    alt: "A card",
  });
  return { page, html, doc: new JSDOM(html).window.document };
}

describe.each(fixtures)("the skill page for %s", (id) => {
  const { page, html, doc } = render(id);
  const head = doc.head;

  it("is a whole document with its own head, canonical and title", () => {
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(doc.title).toBe(page.title);
    expect(head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      `https://amp.corpora.inc/pathways/${id}`,
    );
    expect(
      head.querySelector('meta[name="description"]')?.getAttribute("content"),
    ).toBe(page.description);
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
    expect(doc.querySelector("h1")?.textContent).toBe(page.skill.title);
  });

  it("runs the gate before any stylesheet, defers its script, and loads no app", () => {
    const scripts = [...doc.querySelectorAll("script")];
    const gate = scripts.find((s) => s.getAttribute("src") === assets.gate)!;
    expect(gate.hasAttribute("defer") || gate.hasAttribute("async")).toBe(false);
    const order = [...head.children];
    const firstSheet = order.findIndex(
      (el) => el.tagName === "LINK" && el.getAttribute("rel") === "stylesheet",
    );
    expect(order.indexOf(gate)).toBeLessThan(firstSheet);
    expect(
      scripts.find((s) => s.getAttribute("src") === assets.script)?.hasAttribute("defer"),
    ).toBe(true);
    expect(doc.querySelector('script[type="module"]')).toBeNull();
    // No app, and nothing to boot one with: the address is this page.
    expect(head.querySelector('meta[name^="amp-app"]')).toBeNull();
    expect(
      doc.querySelector("a[data-map-link]")?.getAttribute("href"),
    ).toBe("/pathways");
    // The header's way in: one of the two shows, by the gate.
    expect(
      [...doc.querySelectorAll(".library-header nav a")].map((a) =>
        a.getAttribute("href"),
      ),
    ).toEqual(["/find", "/films", "/pathways", "/sign-in", "/"]);
    // No inline script but structured data.
    for (const script of scripts.filter((s) => !s.hasAttribute("src")))
      expect(script.getAttribute("type")).toBe("application/ld+json");
  });

  it("teaches: lessons, worked examples, and three problems with a Check each", () => {
    const sections = [...doc.querySelectorAll("main h2")].map((h) => h.textContent);
    expect(sections).toContain("Worked examples");
    expect(sections).toContain("Try these");
    const problems = doc.querySelectorAll(".library-problem");
    expect(problems).toHaveLength(3);
    problems.forEach((problem, index) => {
      const check = problem.querySelector("details[data-check]")!;
      expect(check.getAttribute("data-check")).toBe(String(index + 1));
      expect(check.hasAttribute("open")).toBe(false);
      expect(check.querySelector("summary")?.textContent).toBe("Check");
      expect(check.textContent).toMatch(/Answer/);
    });
  });

  it("hands off with plain links to /try-it: the pitch's, and a signed-in browser's", () => {
    const tries = [...doc.querySelectorAll("a[data-try]")];
    expect(tries.map((link) => link.getAttribute("data-try"))).toEqual([
      "pitch",
      "page",
    ]);
    for (const link of tries) expect(link.getAttribute("href")).toBe("/try-it");
    expect(doc.querySelectorAll("[data-library-pitch]")).toHaveLength(1);
    // Nothing to dismiss: the pitch is part of the page.
    expect(doc.querySelector("[data-ask-slot],[data-ask-dismiss]")).toBeNull();
    // After the problems, before the neighbors.
    const main = [...doc.querySelector("main")!.children];
    const at = (selector: string) =>
      main.findIndex((el) => el.matches(selector));
    expect(at("[data-library-pitch]")).toBeGreaterThan(
      main.findIndex((el) => el.querySelector("#library-try")),
    );
    expect(at("[data-library-pitch]")).toBeLessThan(at(".library-neighbors"));
  });

  it("carries no query string, no embedded picture, no price outside the pitch's terms, and no assumed reader", () => {
    for (const el of doc.querySelectorAll("[href],[src],[poster]"))
      for (const name of ["href", "src", "poster"]) {
        const value = el.getAttribute(name);
        if (value) expect(value, value).not.toContain("?");
      }
    expect(html).not.toMatch(/data:image\/[a-z+]+;base64,[\w+/=]{1024}/);
    const text = doc.body.textContent!;
    expect(text).not.toMatch(/your (?:child|kid)|\bprice\b|per month|\/mo\b/i);
    const terms = doc.querySelector(".library-pitch-terms")!.textContent!;
    expect(text.replace(terms, "")).not.toMatch(/\$\d/);
    // The search over the page is the one field.
    expect(
      [...doc.querySelectorAll("form,input,textarea")].filter(
        (el) => !el.closest(".library-find-dialog"),
      ),
    ).toEqual([]);
  });

  it("describes itself as a lesson with breadcrumbs, never a video object", () => {
    const data = JSON.parse(
      doc.querySelector('script[type="application/ld+json"]')!.textContent!,
    );
    const types = data["@graph"].map((node: { "@type": string }) => node["@type"]);
    expect(types).toEqual(["LearningResource", "BreadcrumbList"]);
    expect(html).not.toContain("VideoObject");
    const crumbs = data["@graph"][1].itemListElement;
    expect(crumbs.map((c: { name: string }) => c.name)).toEqual([
      "Pathways",
      page.skill.title,
    ]);
    const visible = [...doc.querySelectorAll(".library-crumbs li")].map((li) =>
      li.textContent?.trim(),
    );
    expect(visible).toEqual(["Pathways", page.skill.title]);
  });

  it("sets each lesson as the app's lesson sheet", () => {
    const sheets = doc.querySelectorAll(".library-lesson > .problem-lesson");
    expect(sheets.length).toBe(
      page.lessons.length || (doc.getElementById("lesson") ? 1 : 0),
    );
    page.lessons.forEach((lesson, i) => {
      const sheet = sheets[i]!;
      const labels = [...sheet.querySelectorAll(":scope > section > h3")].map(
        (h) => h.textContent,
      );
      expect(labels.slice(0, 3)).toEqual([
        "Goals",
        "A worked example",
        "Method",
      ]);
      const example = sheet.querySelector(":scope > .lesson-example")!;
      expect(
        example.querySelectorAll(":scope > ol:not([type]) > li"),
      ).toHaveLength(lesson.workedExample.steps.length);
      const answer = example.querySelector(":scope > .lesson-example-answer")!;
      expect(answer.firstChild?.textContent).toBe("Answer: ");
      expect(answer.querySelector("strong")).not.toBeNull();
      // "Watch for": the callout, its label, every caution.
      const watch = sheet.querySelector(":scope > .lesson-watch")!;
      expect(watch.querySelector(":scope > strong")?.textContent).toBe(
        "Watch for",
      );
      expect(
        lesson.pitfalls.length === 1
          ? watch.tagName
          : watch.querySelectorAll("li").length,
      ).toBe(lesson.pitfalls.length === 1 ? "P" : lesson.pitfalls.length);
      // The principle and its topics in the tinted panel.
      const formal = sheet.querySelector(":scope > .lesson-formal");
      if (formal) {
        expect(formal.querySelector(":scope > h3")?.textContent).toBe(
          "Principle and definitions",
        );
        expect(
          formal.querySelectorAll(".lesson-principle > .lesson-topic > h4")
            .length,
        ).toBeGreaterThan(0);
      }
      // Nothing of the app's other lesson layout, and no partner note.
      expect(
        sheet.querySelector(".reference-lesson, .lesson-partner"),
      ).toBeNull();
    });
  });

  it("links glossary words to definitions in the document", () => {
    const words = [...doc.querySelectorAll("main .glossary-term")];
    expect(words.length).toBeGreaterThan(0);
    const ids = [...doc.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const word of words) {
      expect(word.tagName).toBe("BUTTON");
      expect(word.getAttribute("type")).toBe("button");
      expect(word.getAttribute("aria-label")).toMatch(
        /, what does this mean\?$/,
      );
      const definition = doc.getElementById(
        word.getAttribute("popovertarget")!,
      )!;
      expect(definition, word.textContent ?? "").not.toBeNull();
      expect(definition.getAttribute("popover")).toBe("auto");
      expect(definition.getAttribute("role")).toBe("dialog");
      expect(
        doc.getElementById(definition.getAttribute("aria-labelledby")!)
          ?.textContent,
      ).toBeTruthy();
      expect(
        definition.querySelector(".term-card-plain")?.textContent,
      ).toBeTruthy();
      const close = definition.querySelector("button.term-card-close")!;
      expect(close.getAttribute("popovertarget")).toBe(definition.id);
      expect(close.getAttribute("popovertargetaction")).toBe("hide");
      expect(close.getAttribute("aria-label")).toBe("Close");
    }
  });

  it("keeps its headings in order", () => {
    let level = 1;
    for (const heading of doc.querySelectorAll("main h1, main h2, main h3, main h4")) {
      const next = Number(heading.tagName[1]);
      expect(next, heading.textContent ?? "").toBeLessThanOrEqual(level + 1);
      level = next;
    }
  });
});

describe("what differs between the three", () => {
  it("shows its film in the player's box, with nothing of the player loaded", () => {
    const { doc, html } = render("fraction-addition");
    const box = doc.querySelector("[data-library-film]")!;
    expect(box).not.toBeNull();
    expect(box.getAttribute("data-film-data")).toMatch(/^https:\/\/.+\/data\.json$/);
    expect(box.getAttribute("data-film-audio")).toMatch(/^https:\/\/.+\/audio\.m4a$/);
    expect(box.querySelector("button[data-film-start]")).not.toBeNull();
    expect(doc.querySelector("video")).toBeNull();
    expect(html).not.toMatch(/\.mp4|\.vtt/);
    expect(html).not.toMatch(/<(?:script|link)[^>]+library-film-/);
    // A skill with no film yet (films keep coming, so none is named here).
    const bare = libraryPages().find((page) => page.kind === "skill" && !page.films.length);
    expect(bare).toBeDefined();
    expect(render(bare!.path.split("/").at(-1)!).doc.querySelector("[data-library-film]")).toBeNull();
  });

  it("renders math at build time, and links KaTeX only where there is math", () => {
    const { doc, html } = render("exponent-laws");
    expect(html).toContain('class="katex');
    expect(doc.querySelector(`link[href="${assets.mathCss}"]`)).not.toBeNull();
    const plain = fixtures
      .map(render)
      .filter(({ html }) => !html.includes('class="katex'));
    for (const { doc } of plain)
      expect(doc.querySelector(`link[href="${assets.mathCss}"]`)).toBeNull();
  });

  it("preloads math fonts only where the first screen shows math", () => {
    const fonts = (id: string) =>
      render(id).doc.querySelectorAll('link[rel="preload"][as="font"]').length;
    // Its film fills the first screen; the formulas start below it.
    expect((pageAt("/pathways/exponent-laws") as SkillPage).films.length).toBeGreaterThan(0);
    expect(fonts("exponent-laws")).toBe(0);
    // No film: the lesson, formulas and all, starts in the first screen.
    expect((pageAt("/pathways/binomial-theorem") as SkillPage).films).toEqual([]);
    expect(fonts("binomial-theorem")).toBe(assets.mathFonts.length);
    // A formula in "On this page", above any film.
    expect(fonts("matrix-inverses")).toBe(assets.mathFonts.length);
  });
});
