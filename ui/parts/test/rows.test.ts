// What rows, a switch, a choice of a few and an empty place do beyond the rules every screen is held to. Against the built demo page (rows.html).

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, type Page } from "playwright";
import { type Served, serve } from "../../check/src/index.ts";

const BUILT = fileURLToPath(new URL("../dist", import.meta.url));
let served: Served;
let browser: Browser;
before(async () => {
  // The browser first: where none is installed this throws, and a server opened before it would keep the run from ever ending.
  browser = await chromium.launch();
  served = await serve(BUILT);
});
after(async () => {
  await browser?.close();
  await served?.close();
});

async function onPage(work: (p: Page) => Promise<void>, size: readonly [number, number] = [390, 844]): Promise<void> {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: true, reducedMotion: "reduce" });
  const p = await context.newPage(), errors: string[] = [];
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (c) => {
    if (c.type() === "error") errors.push(c.text());
  });
  try {
    await p.goto(`${served.url}/rows.html`);
    await p.locator('[data-ui~="row"]').first().waitFor();
    await work(p);
    assert.deepEqual(errors, [], "errors in the console");
  } finally {
    await context.close();
  }
}
const rows = (p: Page) => p.getByRole("list", { name: "Chapters" }).locator('[data-ui~="row"]');
const boxes = (p: Page) => rows(p).evaluateAll((all) => all.map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; }));

test("all of a row is pressed, from edge to edge, and choosing one moves none of them", () => onPage(async (p) => {
  const before = await boxes(p);
  for (const [i, x, y] of [[1, 0.004, 0.5], [2, 0.996, 0.5], [0, 0.5, 0.03], [1, 0.5, 0.98]] as const) {
    const b = await rows(p).nth(i).boundingBox();
    assert.ok(b);
    await p.touchscreen.tap(b.x + b.width * x, b.y + b.height * y);
    assert.equal(await rows(p).nth(i).getAttribute("aria-current"), "true", `row ${i} pressed at ${x} across, ${y} down`);
    assert.equal(await p.locator('[data-ui~="row"][aria-current]').count(), 1, "one is chosen");
  }
  assert.deepEqual(await boxes(p), before);
}));

test("a title is whole however long, a passage stops at two lines, and a link is a link", () => onPage(async (p) => {
  for (const at of [0, 1, 2]) assert.ok(await rows(p).nth(at).locator('[data-ui~="row-title"]').evaluate((el) => el.scrollHeight <= el.clientHeight + 1), `title ${at} is cut`);
  const lines = await rows(p).nth(2).locator('[data-ui~="row-detail"]').evaluate((el) => Math.round(el.clientHeight / Number.parseFloat(getComputedStyle(el).lineHeight)));
  assert.equal(lines, 2);
  assert.equal(await p.getByRole("link", { name: /The whole manual/ }).getAttribute("href"), "#manual");
}, [320, 568]));

test("under way, a row keeps its place and the focus and is not begun twice; off, it does nothing and is still a stop", () => onPage(async (p) => {
  const send = p.locator("#send");
  await send.focus();
  const was = await send.boundingBox();
  await p.keyboard.press("Enter");
  assert.equal(await send.getAttribute("aria-busy"), "true");
  await p.keyboard.press("Enter");
  assert.equal(await p.evaluate(() => document.activeElement?.id), "send");
  assert.deepEqual(await send.boundingBox(), was);
  await p.locator("#send:not([aria-busy])").waitFor();
  const clear = p.getByRole("button", { name: "Clear the record" });
  assert.equal(await clear.getAttribute("aria-disabled"), "true");
  assert.equal(await clear.getAttribute("disabled"), null, "it is not `disabled`: that drops the focus");
  assert.equal(await p.locator('[data-ui~="row"]', { hasText: "Version" }).evaluate((el) => el.tagName), "DIV", "what does nothing is no button");
}));

test("a switch turns over by any part of its row and by the space bar, and says so", () => onPage(async (p) => {
  const one = p.getByRole("switch", { name: "Reminders" });
  assert.equal(await one.getAttribute("aria-checked"), "true");
  await one.click({ position: { x: 4, y: 4 } });
  assert.equal(await one.getAttribute("aria-checked"), "false");
  await one.focus();
  await p.keyboard.press("Space");
  assert.equal(await one.getAttribute("aria-checked"), "true");
}));

test("a choice of a few is one stop for Tab, and the arrows go round it", () => onPage(async (p) => {
  const of = (name: string) => p.getByRole("radio", { name });
  const chosen = () => p.getByRole("radio", { checked: true }).textContent();
  await p.getByRole("switch").focus();
  await p.keyboard.press("Tab");
  assert.equal(await chosen(), "Medium");
  assert.ok(await of("Medium").evaluate((el) => el === document.activeElement));
  await p.keyboard.press("ArrowRight");
  assert.equal(await chosen(), "Large");
  await p.keyboard.press("ArrowRight");
  assert.equal(await chosen(), "Small");
  await p.keyboard.press("Tab");
  assert.equal(await p.evaluate(() => document.activeElement?.id), "send", "Tab leaves it");
}));
