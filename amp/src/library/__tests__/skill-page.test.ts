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
    ).toEqual(["/pathways", "/sign-in", "/"]);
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

  it("hands off with plain links to /try-it and one ask slot", () => {
    const tries = [...doc.querySelectorAll("a[data-try]")];
    expect(tries.length).toBeGreaterThanOrEqual(2);
    for (const link of tries) expect(link.getAttribute("href")).toBe("/try-it");
    expect(doc.querySelectorAll("[data-ask-slot]")).toHaveLength(1);
    expect(doc.querySelector("[data-ask-slot] [data-ask-dismiss]")?.textContent).toBe(
      "Not now",
    );
  });

  it("carries no query string, no embedded picture, no price and no assumed reader", () => {
    for (const el of doc.querySelectorAll("[href],[src],[poster]"))
      for (const name of ["href", "src", "poster"]) {
        const value = el.getAttribute(name);
        if (value) expect(value, value).not.toContain("?");
      }
    expect(html).not.toMatch(/data:image\/[a-z+]+;base64,[\w+/=]{1024}/);
    const text = doc.body.textContent!;
    expect(text).not.toMatch(/your child|\bprice\b|per month|\/mo\b/i);
    expect(doc.querySelector("form,input,textarea")).toBeNull();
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
    expect(doc.querySelector('link[rel="preload"][as="font"]')).not.toBeNull();
    const plain = fixtures
      .map(render)
      .filter(({ html }) => !html.includes('class="katex'));
    for (const { doc } of plain)
      expect(doc.querySelector(`link[href="${assets.mathCss}"]`)).toBeNull();
  });
});
