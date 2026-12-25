// What the button, the field and its line for what is wrong, the stepper, the dialog and the message do beyond the rules every screen is
// held to. Against the built demo pages (controls.html, dialog.html) and nothing else. A keyboard is stood in for by the visual viewport
// growing shorter, as in parts.test.ts.

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, type Page } from "playwright";
import { type Served, serve } from "../../check/src/index.ts";

const BUILT = fileURLToPath(new URL("../dist", import.meta.url));
const DIALOG = '[data-ui="dialog"]', SHEET = '[data-ui="sheet"]', TOAST = '[data-ui="toast"]', BAR = '[data-ui="bar"]';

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

async function onPage(page: string, work: (p: Page) => Promise<void>, size: readonly [number, number] = [390, 844]): Promise<void> {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: true, reducedMotion: "reduce" });
  const p = await context.newPage(), errors: string[] = [];
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (c) => {
    if (c.type() === "error") errors.push(c.text());
  });
  try {
    await p.goto(`${served.url}${page}`);
    await p.locator(BAR).waitFor();
    await p.waitForTimeout(200);
    await work(p);
    assert.deepEqual(errors, [], "errors in the console");
  } finally {
    await context.close();
  }
}

/** A keyboard of `keys` px comes up (0: it goes). */
const keyboard = (p: Page, keys: number) => p.evaluate((keys) => {
  const v = window.visualViewport;
  if (!v) throw new Error("no visual viewport");
  const left = document.documentElement.clientHeight - keys;
  if (keys) Object.defineProperty(v, "height", { get: () => left, configurable: true });
  else delete (v as unknown as { height?: number }).height;
  v.dispatchEvent(new Event("resize"));
}, keys).then(() => p.waitForTimeout(400));

const box = (p: Page, selector: string) => p.locator(selector).first().evaluate((el) => {
  const r = el.getBoundingClientRect();
  return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) };
});
const focused = (p: Page) => p.evaluate(() => {
  const at = document.activeElement;
  return at ? at.id || at.getAttribute("data-ui") || at.tagName : "";
});
/** The focus comes to `id`. A dialog gives it back a moment after it has gone, so this waits for it; it fails if it never comes. */
const focusOn = (p: Page, id: string, why: string) => p.waitForFunction((id) => document.activeElement?.id === id, id, { timeout: 2000 }).then(() => undefined, async () => assert.fail(`${why}: the focus is on ${await focused(p) || "nothing"}, not on #${id}`));
const text = (p: Page, selector: string) => p.locator(selector).first().evaluate((el) => (el.textContent ?? "").trim());

test("a button under way keeps its width, its place and the focus, and a second press does nothing; a button that is off keeps the focus", () => onPage("/controls.html", async (p) => {
  const clear = p.locator("#clear"), save = p.locator("#save");
  // Off: nothing is typed, so there is nothing to clear. It is still a stop for the keyboard, and a press does nothing.
  assert.equal(await clear.getAttribute("aria-disabled"), "true");
  assert.equal(await clear.getAttribute("disabled"), null, "it is not `disabled`: that drops the focus");
  await clear.focus();
  assert.equal(await focused(p), "clear");
  await clear.click({ force: true }); // a person can press it; it answers nothing
  assert.equal(await focused(p), "clear", "pressed while off, it keeps the focus");
  await p.getByLabel("Call sign").fill("K1ABC");
  assert.equal(await clear.getAttribute("aria-disabled"), null);
  const before = await box(p, "#save");
  await save.click();
  assert.equal(await save.getAttribute("aria-busy"), "true");
  assert.deepEqual(await box(p, "#save"), before, "under way, it is where it was and as wide");
  assert.equal(await focused(p), "save", "under way, it keeps the focus");
  await save.click({ force: true }); // at once, as a second tap is: without `force` the test would wait until it is free again
  await save.click({ force: true });
  await p.locator(TOAST).waitFor();
  assert.equal(await text(p, "#saves"), "1", "pressed three times, it saved once");
  assert.equal(await save.getAttribute("aria-busy"), null);
  assert.equal(await p.locator("button:not([type])").count(), 0, "every button says what it is to a form");
}));

test("what is wrong is said in the line kept for it under the field, is tied to the field, and moves nothing", () => onPage("/controls.html", async (p) => {
  const places = async () => [await box(p, '[data-ui="field"] >> nth=1'), await box(p, '[data-ui="stepper"]'), await box(p, "#check"), await box(p, BAR)];
  const sign = p.getByLabel("Call sign"), before = await places();
  assert.equal(await sign.getAttribute("aria-invalid"), null);
  const hint = await sign.getAttribute("aria-describedby");
  assert.equal(await text(p, `[id="${hint}"]`), "As on the licence.", "until something is wrong the field is described by its hint");
  await p.locator("#save").click();
  await p.locator('[data-ui="error"]:not(:empty)').waitFor();
  assert.deepEqual(await places(), before, "nothing under the field moved when the error came");
  assert.equal(await sign.getAttribute("aria-invalid"), "true");
  const [wrong, kept] = ((await sign.getAttribute("aria-describedby")) ?? "").split(" ");
  assert.equal(await text(p, `[id="${wrong}"]`), "Enter a call sign.");
  assert.equal(kept, hint, "the hint is still tied to the field, for a screen reader");
  assert.equal(await p.locator(`[id="${wrong}"]`).getAttribute("role"), "alert", "it is read out when it comes");
  assert.equal(await text(p, "#saves"), "0");
  // The keyboard's own key does what the form's button does.
  await sign.fill("K1ABC");
  await sign.press("Enter");
  await sign.press("Enter"); // twice at once: the form's action is under way, and is not begun again
  await p.locator(TOAST).waitFor();
  assert.equal(await text(p, "#saves"), "1");
  assert.equal(await sign.getAttribute("aria-invalid"), null);
  assert.deepEqual(await places(), before, "nothing moved when the error went");
  const size = await sign.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  assert.ok(size >= 16, `the field's text is ${size} px`);
  assert.equal(await p.locator(`label[for="${await sign.getAttribute("id")}"]`).count(), 1, "the label is the field's own");
}));

test("the stepper: the number is the keyboard's one stop, the buttons do not move, and at a limit a button reads as off and does nothing", () => onPage("/controls.html", async (p) => {
  const value = p.getByRole("spinbutton", { name: "Power" }), less = p.getByRole("button", { name: "Less: Power" }), more = p.getByRole("button", { name: "More: Power" });
  const places = async () => [await less.boundingBox(), await more.boundingBox()];
  const before = await places(), now = () => value.getAttribute("aria-valuenow");
  assert.equal(await now(), "25");
  assert.equal(await value.getAttribute("aria-valuetext"), "25 W");
  await value.focus();
  await p.keyboard.press("ArrowUp");
  assert.equal(await now(), "30");
  await p.keyboard.press("PageUp");
  assert.equal(await now(), "50");
  await p.keyboard.press("End");
  assert.equal(await now(), "100");
  assert.equal(await more.getAttribute("aria-disabled"), "true");
  await more.click({ force: true });
  assert.equal(await now(), "100", "pressed at the limit, it does nothing");
  assert.deepEqual(await places(), before, "the buttons are where they were with a wider number between them");
  await less.click();
  assert.equal(await now(), "95");
  assert.equal(await p.evaluate(() => document.activeElement?.getAttribute("role")), "spinbutton", "a press on a button left the focus on the number");
  await p.keyboard.press("Home");
  assert.equal(await now(), "5");
  assert.equal(await less.getAttribute("aria-disabled"), "true");
  assert.equal(await more.getAttribute("aria-disabled"), null);
  assert.deepEqual(await places(), before);
  assert.equal(await less.getAttribute("tabindex"), "-1", "the buttons are for a finger: the keyboard stops once, on the number");
  for (const b of await places()) assert.ok(b && b.width >= 44 && b.height >= 44, "each button gives a finger 44 px");
}));

test("a message stands above the bottom bar and moves nothing; one that says something failed stays until it is dismissed, one that says something was done goes", { timeout: 60_000 }, () => onPage("/controls.html", async (p) => {
  const form = await box(p, '[data-ui="fit-scroll"]'), bar = await box(p, BAR), check = await box(p, "#check");
  /** The px the region that scrolls is given at its end, for a message to lie over. */
  const room = () => p.locator('[data-ui="fit-scroll"]').evaluate((el) => (getComputedStyle(el, "::after").content === "none" ? 0 : Number.parseFloat(getComputedStyle(el, "::after").height) || 0));
  assert.equal(await room(), 0);
  await p.locator("#check").click();
  const toast = p.locator(TOAST);
  await toast.waitFor();
  const at = await box(p, TOAST);
  assert.ok(at.bottom <= bar.top, `the message ends at ${at.bottom}, and the bar begins at ${bar.top}`);
  assert.deepEqual([await box(p, '[data-ui="fit-scroll"]'), await box(p, BAR)], [form, bar], "the message moved nothing");
  assert.deepEqual(await box(p, "#check"), check, "the button that was pressed is where it was");
  // What it lies over can be brought out from under it: the region is longer by the message's height while it is shown.
  assert.ok((await room()) >= at.height, `the region that scrolls has ${await room()} px more at its end with the message shown, and the message is ${at.height} px high`);
  assert.equal(await p.evaluate(() => document.querySelector('[data-ui="toasts"]')?.closest("body > *")?.parentElement?.tagName === "BODY" && !document.querySelector('[data-ui="toasts"]')?.closest('[data-ui~="shell"], [inert]')), true, "messages come to the page's own body, outside the shell: over a dialog or a sheet, and never inert under one");
  assert.equal(await p.locator(`${TOAST} [role="alert"]`).count(), 1, "what failed is read at once");
  const close = await box(p, '[data-ui="toast-close"]');
  assert.ok(close.width >= 44 && close.height >= 44, "its closing button gives a finger 44 px");
  // With a keyboard up it stands on the keyboard, in what is seen.
  await p.getByLabel("Frequency").focus();
  await keyboard(p, 300);
  const seen = await p.evaluate(() => (window.visualViewport as VisualViewport).offsetTop + (window.visualViewport as VisualViewport).height);
  const up = await box(p, TOAST), barUp = await box(p, BAR);
  assert.ok(up.bottom <= barUp.top && barUp.bottom <= seen + 1 && up.top >= 0, `with a keyboard up the message (${up.top} to ${up.bottom}) stands above the bar (${barUp.top} to ${barUp.bottom}) in what is seen (${seen})`);
  await keyboard(p, 0);
  await p.waitForTimeout(5600);
  assert.equal(await toast.count(), 1, "after 5 s it is still there");
  await p.getByRole("button", { name: "Dismiss" }).click();
  await toast.waitFor({ state: "detached" });
  // Something done: said, and gone by itself.
  await p.getByLabel("Call sign").fill("K1ABC");
  await p.locator("#save").click();
  await toast.waitFor();
  assert.equal(await p.locator(`${TOAST} [role="alert"]`).count(), 0);
  await p.mouse.move(5, 5); // a pointer resting on it would keep it
  await p.waitForTimeout(3000);
  assert.equal(await toast.count(), 1, "after 3 s it is still there");
  await toast.waitFor({ state: "detached", timeout: 4000 });
  assert.equal(await room(), 0, "with the message gone the region is as long as it was");
  // A failure that takes the place of a message on its way out stays: it does not go with the first one's five seconds.
  await p.locator("#save").click();
  await toast.waitFor();
  await p.waitForTimeout(3500);
  await p.locator("#check").click();
  await p.locator(`${TOAST} [role="alert"]`).waitFor();
  await p.mouse.move(5, 5);
  await p.waitForTimeout(3500);
  assert.equal(await text(p, `${TOAST} [data-ui="toast-text"]`), "The radio did not answer.", "7 s after the first message, the failure that replaced it is still said");
}));

for (const size of [[390, 844], [844, 390], [1280, 800]] as const) {
  test(`the dialog: the focus goes to its field, stays inside and goes back; it stands in what a keyboard leaves, placed by no transform, at ${size[0]} by ${size[1]}`, () => onPage("/dialog.html", async (p) => {
    await p.locator("#open").click();
    const dialog = p.locator(DIALOG);
    await dialog.waitFor();
    assert.equal(await p.evaluate(() => document.activeElement?.tagName), "INPUT", "the focus is in the dialog's field, not on its closing button");
    for (let i = 0; i < 7; i++) {
      await p.keyboard.press(i % 3 === 2 ? "Shift+Tab" : "Tab");
      assert.ok(await p.evaluate((q) => !!document.activeElement?.closest(q), DIALOG), "Tab stays in the dialog");
    }
    const stands = async (when: string) => {
      const view = await p.evaluate(() => {
        const v = window.visualViewport as VisualViewport;
        return { top: v.offsetTop, bottom: v.offsetTop + v.height };
      });
      const at = await box(p, DIALOG);
      assert.ok(at.top >= view.top && at.bottom <= view.bottom + 1, `${when}: the dialog (${at.top} to ${at.bottom}) is in what is seen (${view.top} to ${view.bottom})`);
      assert.equal(await dialog.evaluate((el) => getComputedStyle(el).transform), "none", `${when}: it is placed by no transform`);
      return { at, view };
    };
    const rest = await stands("at rest");
    assert.ok(Math.abs((rest.at.top - rest.view.top) - (rest.view.bottom - rest.at.bottom)) <= 24, "at rest it stands in the middle");
    await p.getByLabel("Name", { exact: true }).focus();
    await keyboard(p, size[1] > 500 ? 336 : 200);
    await stands("with a keyboard up");
    const field = await p.getByLabel("Name", { exact: true }).boundingBox(), seen = await p.evaluate(() => (window.visualViewport as VisualViewport).height);
    assert.ok(field && field.y >= 0 && field.y + field.height <= seen + 1, "with a keyboard up its field is whole in what is seen");
    await keyboard(p, 0);
    // What is wrong is said inside it; it stays open.
    await p.locator("#rename").click();
    assert.equal(await text(p, `${DIALOG} [data-ui="error"]`), "Give it a name.");
    await p.getByLabel("Name", { exact: true }).fill("Logbook");
    await p.getByLabel("Name", { exact: true }).press("Enter");
    await dialog.waitFor({ state: "detached" });
    assert.equal(await text(p, "#name"), "Logbook");
    await focusOn(p, "open", "the focus goes back to what opened it");
    // Escape and a touch outside close it too.
    await p.locator("#open").click();
    await dialog.waitFor();
    await p.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await focusOn(p, "open", "after Escape the focus goes back");
    await p.locator("#open").click();
    await dialog.waitFor();
    await p.waitForTimeout(150); // a press in the first 20 ms after it opens is not yet heard as one outside it (Radix listens from the next turn)
    await p.mouse.click(4, size[1] - 4);
    await dialog.waitFor({ state: "detached" });
  }, size));
}

test("a dialog opened from a modal sheet: Escape closes the dialog and leaves the sheet, Tab is the dialog's, and the focus goes back into the sheet", () => onPage("/dialog.html", async (p) => {
  await p.locator("#ask").click();
  const sheet = p.locator(SHEET), dialog = p.locator(DIALOG);
  await sheet.waitFor();
  await p.locator("#clear").click();
  await dialog.waitFor();
  // A question its two buttons answer (`close={null}`): no closing button of its own; and the page's own mark is on it (`marks`).
  assert.equal(await dialog.locator('[data-ui="dialog-close"]').count(), 0, "a dialog whose buttons are its ways out has no closing button");
  assert.equal(await dialog.getAttribute("data-demo-ask"), "clear", "the page's own mark is on the dialog");
  // It is held: a touch outside it answers nothing.
  await p.mouse.click(4, 4);
  await p.waitForTimeout(150);
  assert.equal(await dialog.count(), 1, "a touch outside a held dialog leaves it up");
  assert.ok(await p.evaluate((q) => !!document.activeElement?.closest(q), DIALOG), "and the focus stays in it");
  for (let i = 0; i < 5; i++) {
    await p.keyboard.press("Tab");
    assert.ok(await p.evaluate((q) => !!document.activeElement?.closest(q), DIALOG), "Tab stays in the dialog, over the sheet");
  }
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.equal(await sheet.count(), 1, "Escape closed the dialog and left the sheet");
  await focusOn(p, "clear", "the focus goes back to the sheet's button");
  // With the focus nowhere (what had it went away), a key is still the dialog's and not the sheet's under it.
  await p.locator("#clear").click();
  await dialog.waitFor();
  await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await p.keyboard.press("Tab");
  assert.ok(await p.evaluate((q) => !!document.activeElement?.closest(q), DIALOG), "Tab brought the focus back into the dialog, not down into the sheet");
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.equal(await sheet.count(), 1, "with the focus nowhere, Escape still left the sheet");
  // The page sends the focus on as the dialog closes (Keep them, to the line that says what is kept): it stays where the page sent it.
  await p.locator("#clear").click();
  await dialog.waitFor();
  await p.locator("#keep").click();
  await dialog.waitFor({ state: "detached" });
  await p.waitForTimeout(300); // a dialog gives the focus back a moment after it has gone
  assert.equal(await p.evaluate(() => document.activeElement?.id), "count", "the dialog did not take back the focus the page had sent on");
  // A dialog opened from inside it: Escape closes that one alone, and the focus goes back to the button that opened it.
  await p.locator("#clear").click();
  await dialog.waitFor();
  const inner = p.locator('[data-demo-ask="why"]');
  for (let i = 0; i < 3; i++) {
    await p.locator("#why").click();
    await inner.waitFor();
    assert.ok(await p.evaluate(() => !!document.activeElement?.closest('[data-demo-ask="why"]')), "the focus is in the dialog opened from the dialog");
    assert.equal(await p.locator('[data-demo-ask="clear"]').count(), 1, "the dialog under it stays up while the one over it is open");
    // Radix hands the keys from the dialog under to the one over it a moment after that one is shown (it marks the one under as not to be
    // touched then). A person cannot press a key sooner; a test can, and its Escape would be the lower dialog's.
    await p.waitForFunction(() => (document.querySelector('[data-demo-ask="clear"]') as HTMLElement | null)?.style.pointerEvents === "none");
    // The focus left on nothing, as a press on the inner dialog's blank leaves it, the moment before it closes.
    if (i === 1) await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    if (i === 2) await inner.locator('[data-ui="dialog-close"]').click();
    else await p.keyboard.press("Escape");
    await inner.waitFor({ state: "detached" });
    assert.equal(await p.locator('[data-demo-ask="clear"]').count(), 1, "the dialog under it is still up");
    await focusOn(p, "why", "the focus goes back to the button in the dialog under it");
  }
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  // Its main button does what it says, and the sheet shows it.
  await p.locator("#clear").click();
  await dialog.waitFor();
  await p.locator("#sure").click();
  await dialog.waitFor({ state: "detached" });
  assert.equal(await text(p, "#count"), "0 answers kept.");
  assert.equal(await p.locator("#clear").getAttribute("aria-disabled"), "true");
  await focusOn(p, "clear", "the focus goes back to the sheet's button, off as it now is");
  await p.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  await focusOn(p, "ask", "the sheet closed in its turn, and the focus goes back to what opened it");
}));
