/**
 * The app's popovers on a phone, in a real browser: chart tips, the curve's
 * readout and a figure's Details obey one rule. At most one is open; a tap
 * outside (blank page, a heading, another chart), a scroll, the same target
 * again, Escape and Back each close it, and a tap on another target moves it.
 * Opening one moves nothing and never covers what was tapped. (That no school
 * screen scrolls sideways is the house rules' to say: house-screens.ts.)
 *
 * By default the check starts its own stack, as CI would, with the demo
 * school's leader (scripts/design-personas.ts); or point it at a running,
 * seeded preview:
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npx tsx scripts/verify-mobile-popovers-ui.ts [--port 4932]
 *   npx tsx scripts/verify-mobile-popovers-ui.ts --origin http://127.0.0.1:4910
 */
import assert from "node:assert/strict";
import {
  chromium as rawChromium,
  type Browser,
  type BrowserContextOptions,
  type Locator,
  type Page,
} from "playwright";
import { secureChromium } from "../browser-security.mjs";
import {
  PERSONA_PASSPHRASE,
  personaEmail,
} from "../src/web/features/dev/persona-list";
import { startPersonaStack } from "./persona-stack";

const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const OUT = "artifacts/mobile-popovers";
const stack = argument("origin")
  ? null
  : await startPersonaStack({
      webPort: Number(argument("port") ?? 4932),
      personas: ["school"],
      name: "popovers_ui",
      out: OUT,
    });
const origin = argument("origin") ?? stack!.origin;

async function signIn(browser: Browser) {
  const context = await browser.newContext();
  const response = await context.request.post(
    `${origin}/api/auth/sign-in/email`,
    {
      headers: { Origin: origin! },
      data: { email: personaEmail("school"), password: PERSONA_PASSPHRASE },
    },
  );
  assert.ok(response.ok(), `the school persona signs in: ${response.status()}`);
  const state = await context.storageState();
  await context.close();
  return state;
}

type State = BrowserContextOptions["storageState"];
const phone = (
  width: number,
  state: State,
  colorScheme: "light" | "dark" = "light",
) => ({
  viewport: { width, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
  colorScheme,
  storageState: state,
});

/** Load a screen and wait for what it draws, then for the page to settle. */
async function load(page: Page, path: string, ready: string) {
  await page.goto(`${origin}${path}`, { waitUntil: "load" });
  await page.locator(ready).first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(400);
}

/** The popovers showing now: tips, the curve's readout, Details. */
const visibleOpen = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-tip-open]")]
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return (
          box.width > 0 &&
          getComputedStyle(element).visibility !== "hidden" &&
          box.bottom > 0 &&
          box.top < innerHeight
        );
      })
      .map((element) => element.textContent ?? ""),
  );
async function expectOpen(page: Page, count: number, step: string) {
  // Placement is before paint; give a frame for React to commit.
  await page.waitForTimeout(120);
  const open = await visibleOpen(page);
  assert.equal(
    open.length,
    count,
    `${step}: ${open.length} open (${open.join(" | ")})`,
  );
  return open;
}

/** Tap a spot of `locator` that is plain content (or its centre). */
async function tap(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  await locator.tap();
}

async function scrollBy(page: Page, y: number) {
  await page.evaluate((dy) => window.scrollBy(0, dy), y);
  await page.waitForTimeout(150);
}

/** Opening a tip moves nothing on the page, and never covers its target. */
async function opensInPlace(page: Page, target: Locator, step: string) {
  await target.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    y: scrollY,
  }));
  const box = (await target.boundingBox())!;
  await target.tap();
  const open = await expectOpen(page, 1, step);
  const after = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    y: scrollY,
  }));
  assert.deepEqual(after, before, `${step}: the page moved`);
  const moved = (await target.boundingBox())!;
  assert.equal(
    Math.round(moved.y),
    Math.round(box.y),
    `${step}: the target moved`,
  );
  const tip = await page.evaluate(() => {
    const element = [
      ...document.querySelectorAll<HTMLElement>("[data-tip-open]"),
    ].find((candidate) => getComputedStyle(candidate).position === "fixed");
    const r = element?.getBoundingClientRect();
    return r
      ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
      : null;
  });
  if (tip) {
    const overlaps =
      tip.left < box.x + box.width &&
      tip.right > box.x &&
      tip.top < box.y + box.height &&
      tip.bottom > box.y;
    assert.ok(!overlaps, `${step}: the tip covers its own target`);
  }
  return open[0]!;
}

/** Every way a tip in `zone` must close or move. */
async function tipRules(
  page: Page,
  name: string,
  targets: Locator,
  outside: { blank: Locator; heading: Locator; chart: Locator },
) {
  assert.ok((await targets.count()) >= 2, `${name}: at least two tip targets`);
  const first = targets.nth(0);
  const second = targets.nth(1);
  const reset = async () => {
    await page.keyboard.press("Escape");
    await expectOpen(page, 0, `${name}: reset`);
  };

  const text = await opensInPlace(page, first, `${name}: tap opens`);
  await tap(outside.blank);
  await expectOpen(page, 0, `${name}: a tap on blank page closes`);

  await opensInPlace(page, first, `${name}: reopen`);
  await tap(outside.heading);
  await expectOpen(page, 0, `${name}: a tap on a heading closes`);

  await opensInPlace(page, first, `${name}: reopen`);
  await tap(outside.chart);
  await page.waitForTimeout(120);
  const after = await visibleOpen(page);
  // That chart's own popover, if it has one, takes this one's place.
  assert.ok(
    after.length <= 1 && after[0] !== text,
    `${name}: a tap on another chart closes this tip (${after.join(" | ")})`,
  );
  await reset();

  await opensInPlace(page, first, `${name}: reopen`);
  await second.tap();
  const moved = await expectOpen(
    page,
    1,
    `${name}: a tap on another cell moves it`,
  );
  assert.notEqual(moved[0], text, `${name}: it moved to the other cell`);
  await second.tap();
  await expectOpen(page, 0, `${name}: the same target again closes`);

  await opensInPlace(page, first, `${name}: reopen`);
  await scrollBy(page, -240);
  await expectOpen(page, 0, `${name}: a scroll closes`);

  await opensInPlace(page, first, `${name}: reopen`);
  await page.keyboard.press("Escape");
  await expectOpen(page, 0, `${name}: Escape closes`);

  await opensInPlace(page, first, `${name}: reopen`);
  await page.evaluate(() => dispatchEvent(new PopStateEvent("popstate")));
  await expectOpen(page, 0, `${name}: Back closes`);
}

const browser = await secureChromium(rawChromium).launch();
try {
  const state = await signIn(browser);
  const context = await browser.newContext(phone(390, state, "dark"));
  await context.addInitScript("globalThis.__name = (fn) => fn;");
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error("page error:", error));
  // The leader's school, and one of its classes, as its list links them.
  await page.goto(`${origin}/school`);
  await page.waitForURL(/\/school\/[0-9a-f-]{36}(\/|$)/);
  const school = new URL(page.url()).pathname.match(
    /^\/school\/[0-9a-f-]{36}/,
  )![0];
  const link = page.locator(`main a[href^="${school}/classes/"]`).first();
  await link.waitFor();
  const classId = (await link.getAttribute("href"))!.match(
    /\/classes\/([0-9a-f-]{36})/,
  )![1]!;
  const paths = {
    practice: `${school}/practice`,
    standing: `${school}/standing`,
    time: `${school}/classes/${classId}/time`,
  };

  console.log(
    "One popover, closed by any tap outside, a scroll, Escape or Back",
  );
  await load(page, paths.practice, "[data-tip-card]");
  const heat = page.locator('[data-tip-card][data-tip*="week of"]');
  await tipRules(page, "Practice heat map", heat, {
    // Plain text: what the growth chart says.
    blank: page.locator('[class*="growthLead"]').first(),
    heading: page.locator("#overview-dose"),
    chart: page.locator('[class*="column"][data-tip]').first(),
  });
  // The founder's two: a heat tip, then a Weekly practice bar; a heat tip,
  // then a scroll up to the term.
  const bars = page.locator('[class*="column"][data-tip]');
  await opensInPlace(page, heat.nth(2), "heat tip");
  await tap(bars.nth(3));
  await expectOpen(page, 1, "a bar's tip replaces the heat tip");
  await page.keyboard.press("Escape");
  await opensInPlace(page, heat.nth(2), "heat tip");
  await page.evaluate(() =>
    document.querySelector("#practice-trend")!.scrollIntoView(),
  );
  await page.waitForTimeout(150);
  await expectOpen(page, 0, "scrolling up to the term closes the heat tip");

  console.log("  ok Practice heat map, bars");

  // The curve's readout.
  await load(page, paths.standing, '[role="img"][data-size="large"]');
  const plot = page.locator('[role="img"][data-size="large"]').first();
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  const at = (share: number) => ({
    position: { x: box.width * share, y: box.height * 0.6 },
  });
  await plot.tap(at(0.5));
  const first = await expectOpen(page, 1, "curve: a tap opens its readout");
  await plot.tap(at(0.7));
  const moved = await expectOpen(
    page,
    1,
    "curve: a tap elsewhere on it moves it",
  );
  assert.notEqual(moved[0], first[0], "curve: the readout moved");
  await plot.tap(at(0.7));
  await expectOpen(page, 0, "curve: the same spot again closes");
  await plot.tap(at(0.5));
  await tap(page.locator("main h1"));
  await expectOpen(page, 0, "curve: a tap on the heading closes");
  await plot.tap(at(0.5));
  await scrollBy(page, 120);
  await expectOpen(page, 0, "curve: a scroll closes");
  await plot.scrollIntoViewIfNeeded();
  await plot.tap(at(0.5));
  await tap(page.locator('[class*="ridgeName"]').first());
  // That press opened a class: the readout is gone with the page.
  await expectOpen(page, 0, "curve: a tap on a class row closes");
  console.log("  ok standing curve");

  // The class's Time heat map.
  await load(page, paths.time, "[data-tip]");
  const cells = page.locator("main [data-tip]");
  await tipRules(page, "class Time heat map", cells, {
    blank: page.getByText(/^[A-Z][a-z]+ \d+ to [A-Z][a-z]+ \d+$/).first(),
    heading: page.getByRole("heading", { name: "Where the time went" }),
    chart: page.locator('main [class*="skillBars"]').first(),
  }).catch(async (error) => {
    await page.screenshot({ path: `${OUT}/failed-time.png`, fullPage: true });
    throw error;
  });
  console.log("  ok class Time heat map");

  // Practice and growth: Details.
  await load(page, paths.practice, "[data-tip-card]");
  // Every student's dots, and their numbers, are behind one line.
  const more = page.getByText("Every student, and week by week");
  const details = page.getByRole("button", { name: "Details" }).first();
  if (!(await details.isVisible())) await more.tap();
  await details.waitFor({ timeout: 60_000 });
  await details.scrollIntoViewIfNeeded();
  const height = await page.evaluate(
    () => document.documentElement.scrollHeight,
  );
  await details.tap();
  const opened = await expectOpen(page, 1, "Details: a tap opens");
  assert.match(
    opened[0]!,
    /r = .*95% CI.*n = .*Slope.*Minutes a week.*Growth, grade levels.*An association, not a measured effect/s,
  );
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollHeight),
    height,
    "Details: opening moved the page",
  );
  await details.tap();
  await expectOpen(page, 0, "Details: the button again closes");
  await details.tap();
  await tap(page.locator("#overview-dose"));
  await expectOpen(page, 0, "Details: a tap on a heading closes");
  await details.tap();
  await scrollBy(page, 100);
  await expectOpen(page, 0, "Details: a scroll closes");
  await details.scrollIntoViewIfNeeded();
  await details.tap();
  await tap(heat.nth(1));
  await expectOpen(page, 1, "Details: a heat tip replaces it");
  await page.keyboard.press("Escape");
  // By keyboard: focus moves in, Escape returns it to the button.
  await details.focus();
  // Focusing may scroll the page; that scroll lands before a person's Enter.
  await page.waitForTimeout(200);
  await page.keyboard.press("Enter");
  await expectOpen(page, 1, "Details: Enter opens");
  assert.ok(
    await page.evaluate(
      () => !!document.activeElement?.closest('[role="dialog"]'),
    ),
    "Details: focus moves into the details",
  );
  await page.keyboard.press("Escape");
  await expectOpen(page, 0, "Details: Escape closes");
  assert.ok(
    await details.evaluate((element) => element === document.activeElement),
    "Details: focus returns to the button",
  );
  console.log("  ok Details");
  await context.close();

  console.log("verify-mobile-popovers-ui: all passed");
} finally {
  await browser.close();
  await stack?.stop();
}
