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
    // Every screen of the list was judged, at one size at the least: a part cannot fall out of the check unseen.
    for (const screen of product.screens) assert.ok(report.judged.some((j) => j.screen === screen.name), `${screen.name} was not judged at any size`);
    assert.ok(report.judged.length >= 16 * 5, `only ${report.judged.length} screen-sizes were judged`);
  } finally {
    await browser.close();
    await served.close();
  }
});
