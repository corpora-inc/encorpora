import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { chromium as rawChromium } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { lessons } from "../src/content/lessons";
import { publicationHtml } from "../src/content/publications";
const chromium = secureChromium(rawChromium);

test("long printed lesson examples retain complete printable question, step and answer groups", {
  skip: !existsSync(chromium.executablePath()) && "Chromium not installed",
}, () => {
  const directory = mkdtempSync(join(tmpdir(), "amp-lesson-pagination-"));
  try {
    const documents = ["nonlinear-data-model", "quadratic-parameter-root", "counting"].flatMap((id) => {
      const lesson = lessons.find((item) => item.id === id);
      assert.ok(lesson);
      const file = join(directory, `${id}.html`);
      writeFileSync(file, publicationHtml(lesson, "lesson"));
      return ["Letter", "A4"].map((format) => ({ file, format }));
    });
    const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/print-layout-oracle.ts"], {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      input: JSON.stringify(documents), encoding: "utf8", timeout: 60_000,
    });
    assert.equal(result.status, 0, result.stderr || String(result.error));
    assert.deepEqual(JSON.parse(result.stdout), { documents: 6, rejectedMutations: 32 });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("a portrait figure prints beside its table of boxes, so each problem fits a page", {
  skip: !existsSync(chromium.executablePath()) && "Chromium not installed",
}, () => {
  // Five rulers to read stand 705 px tall at their legible size; with the
  // count table under them, a problem was taller than a Letter page.
  const directory = mkdtempSync(join(tmpdir(), "amp-portrait-table-"));
  try {
    const lesson = lessons.find((item) => item.id === "measure-fraction-plot-lesson");
    assert.ok(lesson);
    const documents = (["workbook", "solutions"] as const).flatMap((kind) => {
      const html = publicationHtml(lesson, kind);
      assert.match(html, /class="print-figure-pair"><div[^>]*><svg class="figure scene-figure"[^>]*>.*?<\/svg><\/div><div class="print-pair-response"><table class="print-match">/s);
      const file = join(directory, `${kind}.html`);
      writeFileSync(file, html);
      return ["Letter", "A4"].map((format) => ({ file, format }));
    });
    const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/print-layout-oracle.ts"], {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      input: JSON.stringify(documents), encoding: "utf8", timeout: 60_000,
    });
    assert.equal(result.status, 0, result.stderr || String(result.error));
    assert.deepEqual(JSON.parse(result.stdout), { documents: 4, rejectedMutations: 32 });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("a solution's answer line and a display equation hold their fractions inside their own boxes", {
  skip: !existsSync(chromium.executablePath()) && "Chromium not installed",
}, async () => {
  // A stacked fraction rose 4 px above an answer line with no top padding,
  // and above a display equation whose margin a page break drops; where
  // either began a page, the numerator printed in the previous page's margin.
  const cases = [
    ["independent-events-probability", "solutions", ".exercise--solutions>p:last-child"],
    ["fraction-forms-blanks", "lesson", ".math-display:has(.mfrac)"],
  ] as const;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route(/^https?:/, (route) => route.abort());
    await page.emulateMedia({ media: "print" });
    await page.setViewportSize({ width: 680, height: 1200 });
    for (const [id, kind, selector] of cases) {
      const lesson = lessons.find((item) => item.id === id);
      assert.ok(lesson, id);
      await page.setContent(publicationHtml(lesson, kind));
      await page.evaluate(() => document.fonts.ready);
      const rises = await page.evaluate((selector) =>
        [...document.querySelectorAll<HTMLElement>(selector)].map((box) => {
          const top = box.getBoundingClientRect().top;
          const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
          let highest = top;
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (node.parentElement?.closest(".katex-mathml") || !node.textContent?.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const rect of range.getClientRects()) if (rect.height) highest = Math.min(highest, rect.top);
          }
          return top - highest;
        }), selector);
      assert.ok(rises.length >= 1, `${id} ${kind} has ${selector}`);
      assert.ok(Math.max(...rises) <= 0.5, `${id} ${kind}: rises ${rises.map((r) => r.toFixed(1)).join(" ")}`);
    }
  } finally {
    await browser.close();
  }
});
