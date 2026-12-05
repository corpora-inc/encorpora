// @vitest-environment node
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import { libraryPages, type SkillPage } from "../catalog";
import type { LibraryAssets } from "../shell";
import { renderSkillPage } from "../skill-page";

/*
 * Every worked example on every skill page reads as a worked example: its
 * question, sentence and answer typeset, no blank's number standing in for
 * the blank, and no list of options to pick from (the page shows the
 * answer and how to reach it, not a problem to answer).
 */

// jsdom ships no types; the document it parses is the DOM's.
const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string) => {
    window: { document: Document; close(): void };
  };
};

const assets: LibraryAssets = {
  css: "/assets/library-00000000.css",
  mathCss: "/assets/library-katex-00000000.css",
  mathFonts: [],
  gate: "/assets/library-gate-00000000.js",
  script: "/assets/library-00000000.js",
  appEntry: "/assets/index-00000000.js",
  appCss: [],
};

/** A blank's number where its box should be: `(1)/18`, `18/(2)`. */
const PLACEHOLDER = /\(\d+\)\s*\/|\/\s*\(\d+\)/;
/** A fraction written as text, `3/4` or the `5/8` of `2 5/8`. */
const BARE_FRACTION = /(?:^|[^\w./?])\d+\s*\/\s*\d+(?![\w/])/;

/** The text a reader sees as text, mathematics taken out. */
function prose(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  for (const math of copy.querySelectorAll(
    ".print-math, .math-display, .katex",
  ))
    math.remove();
  return copy.textContent ?? "";
}

const pages = libraryPages().filter(
  (page): page is SkillPage => page.kind === "skill",
);

describe("worked examples on all skill pages", () => {
  const faults: string[] = [];
  let examples = 0;
  beforeAll(() => {
    for (const page of pages) {
      const html = renderSkillPage(page, assets);
      const start = html.indexOf('aria-labelledby="library-examples"');
      if (start < 0) continue;
      const end = html.indexOf('aria-labelledby="library-try"', start);
      const window = new JSDOM(
        html.slice(html.lastIndexOf("<section", start), end),
      ).window;
      for (const example of window.document.querySelectorAll(
        ".library-example",
      )) {
        examples++;
        const at = `${page.skill.id}: ${example.querySelector("h3")?.textContent}`;
        const read = [
          ["question", example.querySelector(":scope > p:not([class])")],
          ["sentence", example.querySelector(":scope > .library-sentence")],
          ["answer", example.querySelector(":scope > .library-answer")],
        ] as const;
        for (const [part, element] of read) {
          if (!element) continue;
          const text = prose(element);
          if (PLACEHOLDER.test(text))
            faults.push(`${at}: a blank's number in the ${part}: ${text}`);
          if (BARE_FRACTION.test(text))
            faults.push(`${at}: a fraction as text in the ${part}: ${text}`);
        }
        if (example.querySelector("ul, ol:not(.library-steps)"))
          faults.push(`${at}: a list of options`);
        if (
          [...example.querySelectorAll("p")].some((p) =>
            /^\s*Choices:/.test(p.textContent ?? ""),
          )
        )
          faults.push(`${at}: a list of options`);
      }
      window.close();
    }
  }, 600_000);

  it("covers every skill page", () => {
    expect(pages).toHaveLength(336);
    expect(examples).toBeGreaterThan(1000);
  });

  it("has no blank's number, fraction as text or list of options", () => {
    expect(faults).toEqual([]);
  });
});
