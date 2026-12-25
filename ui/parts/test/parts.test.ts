// What the parts do beyond the rules every screen is held to: the composer's manners, the sheet's three ways of closing,
// the shell under a fling, a moving address bar and a keyboard. Against the built demo page (sheet.html) and nothing else.
//
// A keyboard is stood in for by the visual viewport growing shorter under a field that has the focus: that is what a
// phone's keyboard does to a page. A phone's address bar is the window growing and shrinking. Android's disagreement
// between the window's height and what is seen is made by hand. What only a phone can prove is listed in README.md.

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, type Page } from "playwright";
import { drag as dragBy, type Finger, finger, type Served, serve } from "../../check/src/index.ts";

const BUILT = fileURLToPath(new URL("../dist", import.meta.url));
const SIZES = [[360, 740], [412, 915], [390, 844], [820, 1180]] as const;
const TALK = '[data-ui="fit-scroll"]', FOOT = '[data-ui="bar"]', SHEET = '[data-ui="sheet"]', HEAD = '[data-ui="sheet-head"]', BODY = '[data-ui="sheet-body"]';

let served: Served;
let browser: Browser;
let how: Finger;
before(async () => {
  // The browser first: where none is installed this throws, and a server opened before it would keep the run from ever ending.
  browser = await chromium.launch();
  served = await serve(BUILT);
  how = await finger(browser); // what moves a page in this browser: the check finds out once
});
after(async () => {
  await browser?.close();
  await served?.close();
});

async function onPage(width: number, height: number, work: (p: Page) => Promise<void>, page = "/sheet.html"): Promise<void> {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, reducedMotion: "reduce" });
  const p = await context.newPage(), errors: string[] = [];
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (c) => {
    if (c.type() === "error") errors.push(c.text());
  });
  try {
    await p.goto(`${served.url}${page}`);
    await p.locator(`${TALK} .msg`).first().waitFor();
    await p.waitForTimeout(300);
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

/** The window says it is 124 px higher than what is seen, as Chrome on Android does while its bars move; or says the truth again. */
const disagree = (p: Page, on: boolean) => p.evaluate((on) => {
  const w = window as unknown as { __own?: PropertyDescriptor | undefined };
  if (on) {
    w.__own = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerHeight", { get: () => document.documentElement.clientHeight + 124, configurable: true });
  } else if (w.__own) Object.defineProperty(window, "innerHeight", w.__own);
  window.visualViewport?.dispatchEvent(new Event("resize"));
}, on).then(() => p.waitForTimeout(350));

/** A finger drawn `by` px down the glass from the point (up, when negative), as far as the glass allows, again and again. */
const drag = async (p: Page, x: number, y: number, by: number) => {
  const cdp = await p.context().newCDPSession(p);
  await dragBy(p, cdp, how, x, y, -by);
  await cdp.detach();
  await p.waitForTimeout(150);
};

const middle = async (p: Page, selector: string) => {
  const box = await p.locator(selector).first().boundingBox();
  assert.ok(box, `${selector} is not on the page`);
  return { ...box, cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
};

test("what scrolls is as wide as the screen, and its words stand in one column with what is in the bar, beside a scrollbar that takes width too", { timeout: 60_000 }, async () => {
  // With its bars shown, and with them hidden: a browser that hides them still keeps their room where a region asks for it, and the measure must say so.
  for (const options of [{ ignoreDefaultArgs: ["--hide-scrollbars"] }, {}]) {
    const desk = await chromium.launch(options);
    try {
      // A Mac draws its scrollbars over the page unless a page gives them a width: here they are given one, as Windows does.
      for (const width of [390, 1032, 1280, 1376]) {
        const p = await desk.newPage({ viewport: { width, height: 800 } });
        await p.goto(`${served.url}/composer.html`);
        await p.addStyleTag({ content: "* { scrollbar-width: auto; scrollbar-color: auto } ::-webkit-scrollbar { width: 15px }" });
        await p.locator(`${TALK} .msg`).first().waitFor();
        await p.evaluate(() => window.dispatchEvent(new Event("resize")));
        await p.waitForTimeout(200);
        const at = await p.evaluate(([talk, foot]) => {
          const sides = (q: string) => {
            const r = (document.querySelector(q) as Element).getBoundingClientRect();
            return [Math.round(r.left), Math.round(r.right)];
          };
          const el = document.querySelector(talk) as HTMLElement;
          return { region: sides(talk), bar: sides(foot), words: sides(`${talk} .msg`), field: sides(`${foot} [data-ui~="composer"]`), rail: el.offsetWidth - el.clientWidth };
        }, [TALK, FOOT] as const);
        assert.ok(at.rail > 0, "this browser's scrollbar takes width");
        assert.deepEqual([at.region, at.bar], [[0, width], [0, width]], `at ${width}: from edge to edge`);
        assert.deepEqual(at.words, at.field, `at ${width}: one column`);
        await p.close();
      }
    } finally {
      await desk.close();
    }
  }
});

test("a browser's own bar, told late and never corrected, moves nothing: the numbers of an iPad at rest", { timeout: 60_000 }, () => onPage(1032, 1244, async (p) => {
  // Safari, iPadOS 27.2, 2026-12-25, its bar shrunk by a scroll and back, nothing typed in: the layout 1244, the window 1237, seen 1202, for as long as it lay there.
  await p.evaluate(() => {
    Object.defineProperty(window, "innerHeight", { get: () => 1237, configurable: true });
    Object.defineProperty(window.visualViewport, "height", { get: () => 1202, configurable: true });
    window.visualViewport?.dispatchEvent(new Event("resize"));
  });
  await p.waitForTimeout(1200);
  const at = await p.evaluate((foot) => {
    const root = document.documentElement;
    return { keyboard: root.style.getPropertyValue("--ui-keyboard"), keys: root.dataset["uiKeys"] ?? null, foot: Math.round((document.querySelector(foot) as Element).getBoundingClientRect().bottom) };
  }, FOOT);
  assert.deepEqual(at, { keyboard: "0px", keys: null, foot: 1244 });
  // The focus in a field, with keys of its own joined to the device: nothing more is covered, and nothing moves. Then the strip a tablet shows over the page.
  const foot = async (seen: number) => {
    await p.evaluate((seen) => {
      Object.defineProperty(window.visualViewport, "height", { get: () => seen, configurable: true });
      window.visualViewport?.dispatchEvent(new Event("resize"));
    }, seen);
    await p.waitForTimeout(1200);
    return p.locator(FOOT).evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
  };
  await p.getByLabel("Say something").focus();
  assert.equal(await foot(1202), 1244, "the focus alone lifts nothing");
  assert.equal(await foot(1147), 1147, "the strip over the page is stood on");
}));

test("a page the browser has drawn up, with no keyboard, is followed: the head and the foot stand at the edges of what is seen", { timeout: 60_000 }, () => onPage(1032, 1244, async (p) => {
  // Safari, iPadOS 27.2, 2026-12-25: 20 px for a field focused as the screen opened; 383 px for 8 s after a keyboard had gone. Boxes are counted here from the layout.
  for (const [seen, from] of [[1224, 20], [861, 383], [1244, 0]] as const) {
    await p.evaluate(([seen, from]) => {
      Object.defineProperty(window.visualViewport, "height", { get: () => seen, configurable: true });
      Object.defineProperty(window.visualViewport, "offsetTop", { get: () => from, configurable: true });
      window.visualViewport?.dispatchEvent(new Event("scroll"));
    }, [seen, from] as const);
    await p.waitForTimeout(1200);
    const at = await p.evaluate((foot) => [".bar", foot].map((q) => (document.querySelector(q) as Element).getBoundingClientRect()).map((r, i) => Math.round(i ? r.bottom : r.top)), FOOT);
    assert.deepEqual(at, [from, from + seen], `${seen} px seen from ${from}`);
  }
}));

test("a phone on its side is no enlarged window: the foot stays on the edge", { timeout: 60_000 }, async () => {
  // A Galaxy S26 Ultra in Chrome, turned: 747 by 241.
  const phone = await browser.newContext({ viewport: { width: 747, height: 241 }, hasTouch: true, isMobile: true });
  const p = await phone.newPage();
  try {
    await p.goto(`${served.url}/shell.html`);
    await p.locator(`${TALK} .msg`).first().waitFor();
    await p.waitForTimeout(300);
    const at = await p.evaluate((foot) => ({ side: document.documentElement.hasAttribute("data-ui-side"), low: document.documentElement.hasAttribute("data-ui-low"), foot: Math.round((document.querySelector(foot) as Element).getBoundingClientRect().bottom) }), FOOT);
    assert.deepEqual(at, { side: true, low: false, foot: 241 });
  } finally {
    await phone.close();
  }
});

for (const [width, height] of SIZES) {
  test(`the shell and the composer: only the talk scrolls, the foot keeps to the bottom edge and stands on a keyboard, at ${width} by ${height}`, { timeout: 120_000 }, () => onPage(width, height, async (p) => {
    const edge = () => p.evaluate(([talkAt, footAt]) => {
      const v = window.visualViewport as VisualViewport, bottom = v.offsetTop + v.height;
      const box = (q: string) => (document.querySelector(q) as Element).getBoundingClientRect();
      const foot = box(footAt), under = document.elementFromPoint(innerWidth / 2, bottom - 3), talk = document.querySelector(talkAt) as Element, last = (talk.lastElementChild as Element).getBoundingClientRect();
      return { gap: Math.round(bottom - foot.bottom), field: Math.round(box(`${footAt} textarea`).bottom - bottom), send: Math.round(box(`${footAt} .primary`).bottom - bottom), page: Math.round(scrollY + (document.scrollingElement?.scrollTop ?? 0)),
        foot: !!under?.closest(footAt), at: Math.round(talk.scrollTop), room: Math.round(talk.clientHeight), last: Math.round(last.bottom - foot.top), chips: (document.querySelector(".chips") as Element).getClientRects().length > 0 };
    }, [TALK, FOOT] as const);
    const stands = async (when: string) => {
      const at = await edge();
      assert.deepEqual({ gap: at.gap, page: at.page, foot: at.foot }, { gap: 0, page: 0, foot: true }, `${when}: the foot is on the bottom edge, nothing shows under it, the page itself has not moved`);
      assert.ok(at.field <= 0 && at.send <= 0, `${when}: the field and its button are whole above the edge`);
      return at;
    };
    const field = p.getByLabel("Say something"), begun = (await stands("at first")).at;
    await drag(p, width / 2, height * 0.4, -700);
    assert.notEqual((await stands("the talk drawn up")).at, begun, "it is the talk that scrolls");
    await drag(p, width / 2, height * 0.4, 20000);
    assert.equal((await stands("flung past its beginning")).at, 0);
    await drag(p, width / 2, height * 0.4, -20000);
    await stands("flung past its end");
    const foot = await middle(p, FOOT);
    await drag(p, width / 2, foot.cy, 400);
    await stands("a pull begun on the foot, down");
    await drag(p, width / 2, foot.cy, -400);
    await stands("a pull begun on the foot, up");
    // Safari on an iPad draws the layout up over the keys: nothing of it is covered, and a keyboard is up all the same.
    if (width < 700) {
      const keys = Math.round(height * 0.45);
      await field.tap();
      const said = await p.evaluate((keys) => {
        const v = window.visualViewport as VisualViewport, high = document.documentElement.clientHeight, root = document.documentElement, glass = document.querySelector(".ui-glass") as HTMLElement;
        Object.defineProperty(v, "height", { get: () => high - keys, configurable: true });
        Object.defineProperty(v, "offsetTop", { get: () => keys, configurable: true });
        // The fixed part as Safari gives it there: counted from the top of what is seen, so its lower edge is not the layout's height.
        glass.getBoundingClientRect = () => new DOMRect(0, -keys, 0, high);
        v.dispatchEvent(new Event("resize"));
        const told = { keys: root.dataset["uiKeys"], covered: root.style.getPropertyValue("--ui-keyboard"), top: root.style.getPropertyValue("--ui-view-top") };
        Reflect.deleteProperty(v, "height");
        Reflect.deleteProperty(v, "offsetTop");
        Reflect.deleteProperty(glass, "getBoundingClientRect");
        v.dispatchEvent(new Event("resize"));
        return told;
      }, keys);
      assert.deepEqual(said, { keys: "low", covered: "0px", top: `${keys}px` }, "the page drawn up over the keys: a keyboard is up, nothing is covered");
      await field.blur();
      await p.waitForTimeout(1100);
    }
    await p.setViewportSize({ width, height: height + 56 });
    await p.waitForTimeout(350);
    await stands("the address bar gone");
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(350);
    await stands("the address bar back");
    await disagree(p, true);
    await stands("the window's height 124 px more than what is seen");
    await disagree(p, false);
    // A phone's browser says its own bar is back a moment before the layout knows it: with nothing typed in, that is no keyboard to stand on.
    const covered = () => p.evaluate(() => document.documentElement.style.getPropertyValue("--ui-keyboard"));
    await keyboard(p, 56);
    assert.equal(await covered(), "0px", "56 px less seen and no field in use: the browser's own bar, not a keyboard");
    await keyboard(p, 0);

    // A keyboard.
    const keys = width < 700 ? Math.round(height * 0.55) : 400;
    await p.evaluate((talkAt) => document.querySelector(talkAt)?.scrollTo(0, 1e6), TALK);
    await field.tap();
    await keyboard(p, keys);
    let at = await stands("with a keyboard up");
    assert.ok(at.room >= 100, `with a keyboard up ${at.room} px are left to the talk`);
    if (width < 700) assert.equal(at.chips, false, "on a phone what can be spared gives its room to the talk while a keyboard is up");
    await field.fill(Array.from({ length: 14 }, (_, i) => `line ${i + 1} of a long paste`).join("\n"));
    const grown = await field.evaluate((el) => ({ height: el.getBoundingClientRect().height, inside: el.scrollHeight > el.clientHeight + 4, type: parseFloat(getComputedStyle(el).fontSize) }));
    const most = Math.min(150, Math.ceil((height - keys) * 0.35) + 2);
    assert.ok(grown.height > 100 && grown.height <= most && grown.inside, `the field grew to its limit, five lines or 35% of what is seen, and scrolls inside itself (${grown.height}, at most ${most})`);
    assert.ok(grown.type >= 16, "type of 16 px or more, so an iPhone does not enlarge the page on focus");
    await stands("with a long paste in the field");
    assert.deepEqual(await field.evaluate((el) => [el.getAttribute("enterkeyhint"), el.getAttribute("autocapitalize"), el.getAttribute("autocomplete")]), ["send", "sentences", "off"]);

    // Sent by the keyboard's own key; a line broken with Shift; nothing sent while a word is composed.
    await field.fill("one");
    await p.keyboard.press("Shift+Enter");
    await p.keyboard.type("two");
    assert.equal(await field.inputValue(), "one\ntwo");
    const mine = () => p.locator(".msg.mine").count();
    await p.keyboard.press("Enter");
    assert.equal(await mine(), 1);
    assert.ok(await field.evaluate((el) => el === document.activeElement && !(el as HTMLTextAreaElement).value), "sent, and the focus is still in the empty field");
    await p.waitForTimeout(1600); // what it began is over

    // A fast double tap sends once and stops nothing; the button does not take the focus.
    await field.fill("again");
    const button = await middle(p, `${FOOT} .primary`);
    await p.touchscreen.tap(button.cx, button.cy);
    await p.touchscreen.tap(button.cx, button.cy);
    await p.waitForTimeout(200);
    assert.deepEqual([await mine(), await p.locator("#stopped").textContent()], [2, "0"], "sent once, and the second tap stopped nothing");
    assert.ok(await field.evaluate((el) => el === document.activeElement), "the button did not take the focus from the field");
    // After a moment the same button stops what is under way.
    await p.waitForTimeout(650);
    await p.touchscreen.tap(button.cx, button.cy);
    assert.equal(await p.locator("#stopped").textContent(), "1");
    // An empty field sends nothing, and Return in it stops nothing that is under way: only the button stops.
    await p.keyboard.press("Enter");
    assert.equal(await mine(), 2);
    await field.fill("and this");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(700);
    await p.keyboard.press("Enter");
    assert.deepEqual([await mine(), await p.locator("#stopped").textContent()], [3, "1"], "Return in the empty field stopped nothing");
    await p.waitForTimeout(1600); // what it began is over
    assert.equal(await p.locator(`${FOOT} .primary`).getAttribute("aria-disabled"), "true");
    await keyboard(p, 0);
    at = await stands("after the keyboard went");
    assert.equal(at.chips, true);

    // A button of the page does not bring the keyboard up.
    await field.evaluate((el) => (el as HTMLElement).blur());
    await p.locator(".chips button").first().tap();
    assert.ok(await field.evaluate((el) => el !== document.activeElement));

    // A keyboard that shortens the layout itself (an app's web view that resizes): the same.
    if (width < 700) {
      await field.tap();
      await p.setViewportSize({ width, height: 330 });
      await p.waitForTimeout(400);
      const short = await stands("the layout itself shortened to 330 px with the focus in the field");
      assert.equal(short.chips, false);
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(400);
      await stands("the layout whole again");
    }
    // Turned on its side with a keyboard up: the field still shows.
    if (width < 700) {
      await p.setViewportSize({ width: height, height: width });
      await field.tap();
      await keyboard(p, Math.round(width * 0.5));
      const low = await edge();
      assert.ok(low.field <= 0 && low.send <= 0 && low.page === 0, `on its side with a keyboard up the field and its button show (${JSON.stringify(low)})`);
    }
  }));

  if (width < 700) test(`a sheet beside the work keeps its height when the keyboard is for a field of the page, at ${width} by ${height}`, { timeout: 60_000 }, () => onPage(width, height, async (p) => {
    await p.locator("#open").tap();
    await p.locator(SHEET).waitFor();
    await p.waitForTimeout(300);
    await p.getByLabel("Say something").focus(); // the page's own field: the sheet is not modal here
    await keyboard(p, Math.round(height * 0.55));
    const at = await p.locator(SHEET).evaluate((el) => {
      const v = window.visualViewport as VisualViewport, r = el.getBoundingClientRect();
      return { top: Math.round(r.top - v.offsetTop), gap: Math.round(v.offsetTop + v.height - r.bottom), low: document.documentElement.dataset["uiKeys"] };
    });
    assert.deepEqual([at.low, at.gap], ["low", 0], "the keyboard leaves little, and the sheet stands on it");
    assert.ok(at.top >= 15, `it does not take all that is seen: its top is ${at.top} px from the top`);
  }, "/sheet.html?beside"));

  if (width < 700) test(`a sheet typed in, with less to see than its head and field take, scrolls whole, at ${width} by ${height}`, { timeout: 60_000 }, () => onPage(width, height, async (p) => {
    await p.locator("#open").tap();
    const field = p.getByLabel("Your question");
    await field.waitFor();
    await p.waitForTimeout(300);
    await keyboard(p, height - 96); // 96 px are left: less than the head, the field and their room
    await field.evaluate((el) => el.scrollIntoView({ block: "nearest" }));
    await p.waitForTimeout(100);
    const at = await field.evaluate((el, sheetAt) => {
      const v = window.visualViewport as VisualViewport, r = el.getBoundingClientRect(), sheet = el.closest(sheetAt) as Element;
      return { over: Math.round(v.offsetTop - r.top), under: Math.round(r.bottom - v.offsetTop - v.height), scrolls: sheet.scrollHeight > sheet.clientHeight, page: Math.round(scrollY) };
    }, SHEET);
    assert.ok(at.scrolls, "the sheet scrolls whole");
    assert.ok(at.over <= 0 && at.under <= 0, `the field is whole in what is seen (${at.over} px over, ${at.under} px under)`);
    assert.equal(at.page, 0, "and the page behind has not moved");
  }));

  if (width < 700) test(`the sheet: it stands on the keyboard whole, the page behind is still, and it is closed three ways, at ${width} by ${height}`, { timeout: 120_000 }, () => onPage(width, height, async (p) => {
    const edge = () => p.evaluate(([talkAt, sheetAt]) => {
      const v = window.visualViewport as VisualViewport, bottom = v.offsetTop + v.height;
      const box = (q: string) => (document.querySelector(q) as Element).getBoundingClientRect(), sheet = box(sheetAt);
      return { gap: Math.round(bottom - sheet.bottom), top: Math.round(sheet.top - v.offsetTop), field: Math.round(box(`${sheetAt} textarea`).bottom - bottom), send: Math.round(box(`${sheetAt} .primary`).bottom - bottom),
        fieldAt: Math.round(box(`${sheetAt} textarea`).top), high: Math.round(sheet.height), page: Math.round(scrollY), talk: Math.round((document.querySelector(talkAt) as Element).scrollTop), still: !!document.querySelector("main")?.closest("[inert]"),
        inside: !!document.activeElement?.closest(sheetAt) };
    }, [TALK, SHEET] as const);
    const open = p.locator("#open"), field = p.getByLabel("Your question");
    await open.tap();
    await field.waitFor();
    await p.waitForTimeout(300);
    let at = await edge();
    assert.deepEqual({ gap: at.gap, page: at.page, still: at.still, inside: at.inside }, { gap: 0, page: 0, still: true, inside: true }, "opened: on the bottom edge, the page behind inert, the focus in its field");
    assert.ok((await middle(p, HEAD)).height >= 44, "a grab area of 44 px or more");
    // Its entrance has run, once: drawn down a little and let go, it goes back where it was and does not come in again.
    assert.equal(await p.locator(SHEET).getAttribute("data-entered"), "", "the entrance is over");
    const grab = await middle(p, HEAD);
    await p.mouse.move(grab.cx, grab.cy);
    await p.mouse.down();
    await p.mouse.move(grab.cx, grab.cy + 30, { steps: 3 });
    assert.equal((await edge()).gap, -30, "it follows the finger down");
    await p.mouse.up();
    assert.equal(await p.locator(SHEET).evaluate((el) => getComputedStyle(el).animationName), "none", "let go short of closing, it does not come in again");
    await p.waitForTimeout(300);
    assert.equal((await edge()).gap, 0, "and it is back on the bottom edge");
    const talk = at.talk;
    // A touch outside closes it, and the focus goes back where it was.
    await p.touchscreen.tap(width / 2, 24);
    await p.locator(SHEET).waitFor({ state: "detached" });
    assert.ok(await open.evaluate((el) => el === document.activeElement), "closed by a touch outside, the focus is back on what opened it");
    assert.equal(await p.locator("main").evaluate((el) => !!el.closest("[inert]")), false);
    // Drawn down by its head, it closes.
    await open.tap();
    await field.waitFor();
    const head = await middle(p, HEAD);
    await p.mouse.move(head.x + 40, head.y + 20);
    await p.mouse.down();
    await p.mouse.move(head.x + 40, head.y + 160, { steps: 6 });
    await p.mouse.up();
    await p.locator(SHEET).waitFor({ state: "detached" });
    // Escape closes it.
    await open.tap();
    await field.waitFor();
    await p.keyboard.press("Escape");
    await p.locator(SHEET).waitFor({ state: "detached" });
    // A keyboard: the sheet's lower edge is the keyboard's top, all of it can be seen, and the page does not show between.
    await open.tap();
    await field.waitFor();
    const keys = Math.round(height * 0.55);
    await keyboard(p, keys);
    at = await edge();
    assert.ok(at.gap === 0 && at.top >= 0 && at.field <= 0 && at.send <= 0 && at.page === 0, `with a keyboard up it stands on it, whole: ${JSON.stringify(at)}`);
    await disagree(p, true);
    assert.equal((await edge()).gap, 0, "the window's height 124 px more than what is seen: still on the keyboard");
    await disagree(p, false);
    // The answer arrives in the part that scrolls: the field and the sheet do not move.
    await field.fill("Where is it?");
    await p.keyboard.press("Enter");
    await p.locator("#answers p").waitFor();
    const after = await edge();
    assert.deepEqual([after.fieldAt, after.high, after.gap, after.top], [at.fieldAt, at.high, 0, at.top], "nothing moved when the answer came");
    assert.ok(await p.locator(BODY).evaluate((el) => el.scrollHeight > el.clientHeight), "the answer scrolls inside the sheet");
    const body = await middle(p, BODY);
    await drag(p, width / 2, body.cy, -3000);
    await drag(p, width / 2, body.cy, 3000);
    const flung = await edge();
    assert.deepEqual([flung.page, flung.talk, flung.gap], [0, talk, 0], "flung past both its ends, the page and the talk behind have not moved");
    // The focus does not leave it.
    for (let i = 0; i < 7; i++) {
      await p.keyboard.press("Tab");
      const on = await p.evaluate((sheetAt) => {
        const a = document.activeElement;
        return a && a !== document.body && !a.closest(sheetAt) ? `${a.tagName}.${a.className}#${a.id}, inert: ${!!a.closest("[inert]")}` : "";
      }, SHEET);
      assert.equal(on, "", "Tab does not reach the page behind");
    }
    await keyboard(p, 0);
    assert.equal((await edge()).gap, 0, "the keyboard gone: on the bottom edge, no gap");
  }));
}
