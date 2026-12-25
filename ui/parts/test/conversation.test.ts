// What a talk that fills the screen does beyond the rules every screen is held to: the page under it is left exactly as it was, a new turn is
// drawn up and stays while its answer comes, a source has its own place at each size, and each way out puts one thing away.

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, type Page } from "playwright";
import { type Served, serve } from "../../check/src/index.ts";

const PHONE = [390, 844] as const, UPRIGHT = [820, 1180] as const, WIDE = [1440, 900] as const;
let served: Served;
let browser: Browser;
before(async () => {
  served = await serve(fileURLToPath(new URL("../dist", import.meta.url)));
  browser = await chromium.launch();
});
after(async () => {
  await browser.close();
  await served.close();
});

async function onPage([width, height]: readonly [number, number], work: (p: Page) => Promise<void>, query = ""): Promise<void> {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1200, reducedMotion: "reduce" });
  const p = await context.newPage(), errors: string[] = [];
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (c) => {
    if (c.type() === "error") errors.push(c.text());
  });
  try {
    await p.goto(`${served.url}/conversation.html${query}`);
    await work(p);
    assert.deepEqual(errors, [], "errors in the console");
  } finally {
    await context.close();
  }
}
const ask = async (p: Page, words: string) => {
  await p.locator("[data-ui~=composer] textarea").fill(words);
  await p.keyboard.press("Enter");
};
const done = (p: Page, turn = 1) => p.locator(`[data-ui~=turn]:nth-of-type(${turn})[data-state=done]`).waitFor();
const top = (p: Page, selector: string) => p.locator(selector).last().evaluate((el) => Math.round(el.getBoundingClientRect().top));
const focused = (p: Page) => p.evaluate(() => document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName);

for (const size of [PHONE, UPRIGHT, WIDE])
  test(`closed, the page under it is as it was: its place, its half-written words, the focus (${size[0]})`, async () => {
    await onPage(size, async (p) => {
      await p.getByLabel("Half written").fill("Half a sen");
      const page = p.locator("[data-ui=fit-scroll]");
      await page.evaluate((el) => {
        el.scrollTop = 217;
      });
      await p.click("#open");
      assert.equal(await focused(p), "TEXTAREA", "nothing said yet: the field is ready");
      await ask(p, "How many bones are there?");
      await done(p);
      assert.equal(await p.locator("main").evaluate((el) => el.closest("[inert]") !== null), true, "the page is out of reach meanwhile");
      await p.locator("[data-ui~=talk-leave]").click();
      assert.equal(await p.locator("[data-ui~=conversation]").count(), 0);
      assert.equal(await page.evaluate((el) => el.scrollTop), 217);
      assert.equal(await p.getByLabel("Half written").inputValue(), "Half a sen");
      assert.equal(await focused(p), "open");
      assert.equal(await p.locator("[inert]").count(), 0);
      // Opened again, the talk is there, at its newest turn, and no keyboard is asked for.
      await p.click("#open");
      assert.equal(await p.locator("[data-ui~=turn]").count(), 1);
      assert.notEqual(await focused(p), "TEXTAREA");
    });
  });

test("a second question is drawn up to the top of the room and stays there, however long its answer; a button goes to the end", async () => {
  await onPage(PHONE, async (p) => {
    await p.click("#open");
    await ask(p, "How many bones are there?");
    await done(p);
    const first = await top(p, "[data-ui~=turn-said]"), latest = p.locator("[data-ui~=talk-latest]");
    assert.equal(await latest.isVisible(), false, "a short answer is all in sight");
    await ask(p, "A long one");
    await p.locator("[data-ui~=turn]:nth-of-type(2)").waitFor();
    const tops = new Set<number>();
    for (let i = 0; i < 20; i++) {
      tops.add(await top(p, "[data-ui~=turn-said]"));
      await p.waitForTimeout(100);
    }
    assert.deepEqual([...tops], [first]);
    await latest.waitFor();
    await done(p, 2);
    await latest.click();
    await latest.waitFor({ state: "hidden" });
    assert.equal(await p.locator("[data-ui~=turn-foot]").last().evaluate((el) => el.getBoundingClientRect().bottom <= (el.closest("[data-ui~=talk]")?.getBoundingClientRect().bottom ?? 0)), true);
  });
});

test("a source: in the talk's place on a phone, between the talk and the field on an upright tablet, beside it on a wide screen; nothing said moves", async () => {
  for (const size of [PHONE, UPRIGHT, WIDE])
    await onPage(size, async (p) => {
      await p.click("#open");
      await ask(p, "How many bones are there?");
      await done(p);
      const place = () => Promise.all(["[data-ui~=turn-said]", ".sentence", "[data-ui~=composer]"].map((s) => p.locator(s).last().boundingBox()));
      const was = await place(), cite = p.locator(".cite").nth(2);
      await cite.click();
      const side = await p.locator("[data-ui~=talk-aside]").boundingBox();
      assert.ok(side);
      assert.deepEqual(await place(), was, `at ${size[0]}`);
      if (size === PHONE) {
        assert.equal(Math.round(side.width), size[0]);
        assert.equal(await p.locator("[data-ui~=talk-bar] h1").textContent(), "The skeleton");
        assert.equal(await p.locator("[data-ui~=talk-leave]").getAttribute("aria-label"), "Back");
        assert.equal(await cite.isVisible(), false);
      } else if (size === UPRIGHT) {
        assert.ok(side.y > (was[1]?.y ?? 0) && Math.abs(side.y + side.height - (await p.locator("[data-ui~=talk-foot]").boundingBox().then((b) => b?.y ?? 0))) < 2);
      } else assert.ok(side.x >= (was[2]?.x ?? 0) + (was[2]?.width ?? 0));
      // Escape puts the source away and leaves the talk; pressed again, the talk goes.
      await p.keyboard.press("Escape");
      assert.equal(await p.locator("[data-ui~=conversation][data-aside]").count(), 0);
      assert.deepEqual(await place(), was);
      assert.equal(await focused(p), "cite", "back on what opened it");
      await p.keyboard.press("Escape");
      assert.equal(await p.locator("[data-ui~=conversation]").count(), 0);
    });
});

test("stopped, what there is stays and the same can be asked again; failed, it says so", async () => {
  await onPage(PHONE, async (p) => {
    await ask(p, "A long one");
    await p.locator("[data-state=coming]").waitFor();
    await p.waitForTimeout(700); // past what counts as a second tap
    await p.getByRole("button", { name: "Stop" }).click();
    await p.locator("[data-state=stopped]").waitFor();
    assert.ok((await p.locator(".sentence").count()) > 0);
    await ask(p, "fail");
    await p.getByRole("alert").filter({ hasText: "No answer came." }).waitFor();
    await p.getByRole("alert").getByRole("button", { name: "Try again" }).click();
    await p.locator("[data-ui~=turn]:last-of-type[data-state=done]").waitFor();
    assert.equal(await p.getByRole("alert").count(), 0);
  }, "?page");
});

test("on a phone the talk has most of the screen, and the ready words give way to a keyboard", async () => {
  for (const size of [[412, 677], [360, 640]] as const)
    await onPage(size, async (p) => {
      const share = await p.locator("[data-ui~=talk]").evaluate((el) => el.clientHeight / innerHeight);
      assert.ok(share > 0.76, `the talk has ${Math.round(share * 100)}% at ${size.join("x")}`);
      assert.equal(await p.locator("[data-ui~=talk-quick]").isVisible(), true);
      await p.locator("textarea").focus();
      await p.evaluate(() => {
        Object.defineProperty(window.visualViewport, "height", { get: () => 380, configurable: true });
        window.visualViewport?.dispatchEvent(new Event("resize"));
      });
      await p.locator("[data-ui~=talk-quick]").waitFor({ state: "hidden" });
      assert.equal(await p.locator("[data-ui~=talk-foot]").evaluate((el) => Math.round(el.getBoundingClientRect().bottom)), 380);
    }, "?page");
});
