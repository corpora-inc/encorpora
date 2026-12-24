// Every part's demo page against every rule of the conformance check (../../check), at every size its screen has.
// The pages are the built ones (`vite build`, which `npm test` runs first).

import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { check, readProduct, render, serve } from "../../check/src/index.ts";

const BUILT = fileURLToPath(new URL("../dist", import.meta.url));
const SCREENS = fileURLToPath(new URL("../demo/screens.json", import.meta.url));

test("every part's demo page passes every rule of the conformance check", { timeout: 900_000 }, async () => {
  const { product, dir } = await readProduct(SCREENS);
  const served = await serve(BUILT);
  const browser = await chromium.launch();
  try {
    const report = await check(product, { url: served.url, dir, browser, jobs: 4 });
    assert.equal(report.findings.length, 0, `\n${render(report)}`);
    assert.ok(report.judged.length >= 16 * 3, `only ${report.judged.length} screen-sizes were judged`);
  } finally {
    await browser.close();
    await served.close();
  }
});
