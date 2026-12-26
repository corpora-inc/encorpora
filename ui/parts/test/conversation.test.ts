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

async function onPage([width, height]: readonly [number, number], work: (p: Page) => Promise<void>, query = "", motion = false): Promise<void> {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1200, reducedMotion: motion ? "no-preference" : "reduce" });
  const p = await context.newPage(), errors: string[] = [];
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (c) => {
    if (c.type() === "error") errors.push(c.text());
  });
  try {
    await p.goto(`${served.url}/conversation.html${query}`);
    await work(p).catch((e: unknown) => {
      throw errors.length ? new Error(`errors in the console: ${errors.join("; ").slice(0, 600)}`, { cause: e }) : e;
    });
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
    const room = await p.locator("[data-ui~=talk]").boundingBox(), round = await latest.boundingBox();
    assert.ok(room && round && round.x > room.x + room.width * 0.8 && round.width <= 44, "the button keeps to the right edge of the words");
    assert.equal(await p.locator("[data-ui~=talk-over]").evaluate((el) => getComputedStyle(el, "::before").content), "none", "nothing is faded for it");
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
        assert.ok(side.y > (was[0]?.y ?? 0) && Math.abs(side.y + side.height - (await p.locator("[data-ui~=talk-foot]").boundingBox().then((b) => b?.y ?? 0))) < 2);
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

test("a question put while the last answer is still being written is drawn up to its place, past what goes on growing over it", async () => {
  await onPage(PHONE, async (p) => {
    await ask(p, "A long one");
    await p.waitForTimeout(900);
    await ask(p, "Which bones protect the heart?");
    await p.locator("[data-ui~=turn]:nth-of-type(2)").waitFor();
    await p.waitForTimeout(1200);
    assert.ok((await top(p, "[data-ui~=turn-said]")) < 90);
  }, "?page", true);
});

test("a keyboard that shortens the layout takes the source away and leaves the field; a source opened on a phone held sideways begins at its top", async () => {
  await onPage([1024, 768], async (p) => {
    await ask(p, "How many bones are there?");
    await done(p);
    await p.locator(".cite").first().click();
    await p.locator("textarea").focus();
    await p.setViewportSize({ width: 1024, height: 384 });
    await p.waitForTimeout(400);
    assert.equal(await focused(p), "TEXTAREA");
    assert.equal(await p.locator("textarea").isVisible(), true);
  }, "?page");
  await onPage([568, 320], async (p) => {
    await ask(p, "A long one");
    await done(p);
    const cite = p.locator(".cite").last(), box = p.locator("[data-ui~=talk]");
    await cite.click();
    assert.ok(((await p.locator("[data-ui~=talk-aside] mark").boundingBox())?.y ?? -1) > 0);
    const back = p.locator("[data-ui~=talk-leave]");
    assert.ok(((await back.boundingBox())?.y ?? -1) >= 0);
    await back.click();
    assert.equal(await focused(p), "cite");
    assert.ok((await box.evaluate((el) => el.scrollTop)) > 300, "back at the line it was opened from");
  }, "?page");
});

test("what goes away under the focus loses nobody: a source closed by its button, a retry pressed with a source open, a page that grows behind", async () => {
  await onPage(WIDE, async (p) => {
    await p.click("#open");
    await ask(p, "How many bones are there?");
    await done(p);
    await p.locator(".cite").nth(1).click();
    await p.getByRole("button", { name: "Close: The skeleton" }).click();
    assert.equal(await focused(p), "cite");
    await ask(p, "fail");
    await p.getByRole("alert").getByRole("button", { name: "Try again" }).waitFor();
    await p.locator(".cite").first().click();
    await p.getByRole("button", { name: "Try again" }).click();
    await p.keyboard.press("Escape");
    assert.equal(await p.locator("[data-ui~=conversation]").count(), 1, "Escape took the source away and left the talk");
    assert.equal(await p.locator("[data-ui~=conversation][data-aside]").count(), 0);
    await p.evaluate(() => document.querySelector("[data-ui~=shell]")?.append(document.createElement("input")));
    await p.waitForTimeout(50);
    assert.equal(await p.locator("[data-ui~=shell] > input").evaluate((el) => el.hasAttribute("inert")), true);
  });
});

test("the talk scrolls over the whole width of its pane: its bar at the edge, a wheel over the margin moves it, and the field has the words' own edges", async () => {
  for (const size of [UPRIGHT, WIDE])
    await onPage(size, async (p) => {
      await ask(p, "A long one");
      await done(p);
      const at = await p.evaluate(() => {
        const box = (q: string) => (document.querySelector(q) as HTMLElement).getBoundingClientRect();
        const [talk, words, field, side] = [box("[data-ui~=talk]"), box("[data-ui~=turn]"), box("[data-ui~=composer]"), document.querySelector("[data-ui~=talk-aside]")?.getBoundingClientRect()];
        return { left: talk.left, right: talk.right, end: side?.width ? side.left : innerWidth, words: [words.left, words.right], field: [field.left, field.right] };
      });
      assert.equal(at.left, 0);
      assert.equal(at.right, at.end, "up to the source's column, or the edge of the screen");
      assert.deepEqual(at.field, at.words);
      const room = p.locator("[data-ui~=talk]"), was = await room.evaluate((el) => el.scrollTop);
      await p.mouse.move(8, 400);
      await p.mouse.wheel(0, 200);
      await p.waitForTimeout(200);
      assert.ok((await room.evaluate((el) => el.scrollTop)) > was);
    }, "?page");
});

test("a turn that was at its place from the start leaves nothing waiting: the next scroll, whoever makes it, is not thrown back", async () => {
  await onPage(PHONE, async (p) => {
    // Failed and asked again, the only turn is a new one, and there is nothing to draw up.
    await ask(p, "A long one, fail");
    await p.locator("[data-ui~=turn][data-state=failed] button").click();
    await done(p);
    const room = p.locator("[data-ui~=talk]");
    await room.evaluate((el) => {
      el.scrollTop = 200;
    });
    await p.waitForTimeout(400);
    assert.equal(await room.evaluate((el) => Math.round(el.scrollTop)), 200);
  }, "?page", true);
});

test("a keyboard brings the end of the newest turn into sight, and never pushes what is to be answered off the top", async () => {
  await onPage(PHONE, async (p) => {
    await ask(p, "A long one");
    await done(p);
    const at = () => p.evaluate(() => {
      const r = (q: string) => (document.querySelector(q) as Element).getBoundingClientRect(), room = r("[data-ui~=talk]");
      return { asks: Math.round(r("[data-asks]").top - room.top), room: Math.round(room.height) };
    });
    // What a product marks as asked: here the second sentence, with more under it than the room will hold.
    await p.locator("[data-ui~=turn] .sentence").nth(1).evaluate((el) => el.setAttribute("data-asks", ""));
    await p.locator("[data-ui~=talk]").evaluate((el) => {
      el.scrollTop = 0;
    });
    await p.locator("textarea").focus();
    const before = await at();
    await p.setViewportSize({ width: 390, height: 520 });
    await p.waitForTimeout(400);
    const after = await at();
    assert.ok(after.room < before.room - 120, "the room is shorter");
    assert.ok(after.asks >= 0 && after.asks < 60, `what is asked stands at ${after.asks} px`);
  }, "?page");
});

test("the script takes the shape its styles have, also where the page counts their widths by the reader's letters", async () => {
  await onPage([800, 1100], async (p) => {
    // As a product does it on an iPhone or an iPad, where a media query does not know the letters: each width in the sheets, times their size.
    await p.evaluate(() => {
      const go = (rules: CSSRuleList) => {
        for (const rule of rules) {
          // A build writes them as `max-width: 43.74em` or as `width <= 43.74em`.
          if (rule instanceof CSSMediaRule) rule.media.mediaText = rule.media.mediaText.replace(/(m(?:in|ax)-width: ?|\bwidth ?[<>]=? ?)([\d.]+)em/g, (_, is: string, n: string) => `${is}${Number(n) * 16 * 1.235}px`);
          if (rule instanceof CSSGroupingRule) go(rule.cssRules);
        }
      };
      for (const sheet of document.styleSheets) go(sheet.cssRules);
      document.documentElement.style.fontSize = "123.5%";
    });
    await p.waitForTimeout(100);
    await ask(p, "How many bones are there?");
    await done(p);
    await p.locator(".cite").first().click();
    // 800 px of these letters is a phone's width: the source takes the talk's place.
    const side = p.locator("[data-ui~=talk-aside]"), body = await p.locator("[data-ui~=talk-body]").boundingBox();
    assert.equal(await p.locator("[data-ui~=conversation]").getAttribute("data-covered"), "");
    assert.deepEqual(await side.boundingBox(), body);
  }, "?page");
});
