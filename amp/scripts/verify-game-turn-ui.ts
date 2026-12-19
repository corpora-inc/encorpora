/**
 * A landscape game on an upright phone (docs/rewards.md, "A game's page"),
 * in a real browser against the real app and API (app-shell-fixture.ts) on
 * a test database, with Flip Canyon built on a shelf of its own.
 *
 * At 390 x 844 with touch, in Chromium and in WebKit: Flip Canyon's page is
 * turned from its first paint (the bar along the phone's right side, the
 * game's frame filling the rest, its own viewport landscape). Real taps and
 * a held press at points worked out through the turn land on the control
 * under them inside the game's frame: the garage, a paint, the title's
 * Play, the right half of the road (the gas), the results card's offer.
 * AMP's bar and AMP's question before a spend are turned with the game.
 * Practice's problem opens upright over the page; when it closes, the game
 * is turned again, every frame in between included. Pictures go to
 * `--shots` (default artifacts/game-turn). `--port` moves the web server
 * (the API takes the next port); `--engines chromium` narrows the run.
 *
 *   AMP_TEST_DATABASE_URL=… npm run test:game-turn-ui
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import {
  chromium as rawChromium,
  webkit,
  type Frame,
  type Locator,
  type Page,
} from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startShellFixture } from "./app-shell-fixture";
import { practicePath } from "../src/web/features/spaces/identity";
import { GLOBAL_RATE_LIMIT } from "../src/server/app";
import { timeLimit } from "./lib/time-limit";

timeLimit("game-turn", 15);

const argument = (key: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const shots = resolve(argument("shots") ?? "artifacts/game-turn");
await mkdir(shots, { recursive: true });
const engines = (argument("engines") ?? "chromium,webkit").split(",");

// A shelf of Flip Canyon alone, built as AMP serves it.
const shelfDir = resolve("artifacts/game-turn-shelf");
if (!existsSync(`${shelfDir}/shelf.json`))
  // The kit's own steps (arcade/kit/bin/shelf.ts) for Flip Canyon alone.
  execFileSync(
    "node",
    [
      "--input-type=module",
      "-e",
      `import { candidates, build, place, SHELF_SCHEMA } from "./bin/shelf.ts";
       import { mkdirSync, writeFileSync } from "node:fs";
       const out = process.argv[1];
       mkdirSync(out, { recursive: true });
       const games = candidates("../games")
         .filter((game) => game.manifest.id === "flip-canyon")
         .map((game) => place(out, game, build(game.dir)));
       writeFileSync(out + "/shelf.json", JSON.stringify({ schema: SHELF_SCHEMA, games }, null, 2) + "\\n");`,
      shelfDir,
    ],
    { cwd: "../arcade/kit", stdio: "inherit" },
  );
process.env.AMP_REWARDS = "all";
process.env.AMP_ARCADE_SHELF = shelfDir;
const fixture = await startShellFixture({
  webPort: Number(argument("port") ?? 4966),
});
const learner = fixture.paid.jordan.id;
const practice = practicePath(learner);
const arcade = `/learners/${learner}/arcade`;
const viewport = { width: 390, height: 844 };

const { class_id: classId } = (
  await fixture.pool.query<{ class_id: string }>(
    "SELECT class_id FROM amp_families WHERE account_id=$1",
    [fixture.paid.account],
  )
).rows[0]!;
await fixture.pool.query(
  `INSERT INTO amp_reward_class_settings(class_id,enabled) VALUES($1,true)
   ON CONFLICT (class_id) DO UPDATE SET enabled=true`,
  [classId],
);

/** No visit open, and time enough to open the market. */
async function reset(seconds = 900) {
  await fixture.pool.query(
    "UPDATE amp_reward_sessions SET charged=0,ended_at=clock_timestamp(),end_reason='saved' WHERE learner_id=$1 AND ended_at IS NULL",
    [learner],
  );
  await fixture.pool.query(
    `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
     VALUES($1,$2,$3,'correct',$4,'time-bank-v1',repeat('0',64))`,
    [randomUUID(), learner, seconds, `fixture:${randomUUID()}`],
  );
}

/** Practice, then the arcade opened from it, as the market's door does. */
async function toArcade(page: Page) {
  await page.goto(`${fixture.origin}${practice}`);
  await page.locator(".question").waitFor();
  await page.evaluate((to) => {
    const state = (history.state ?? {}) as Record<string, unknown>;
    history.pushState(
      {
        ...state,
        key: Math.random().toString(36).slice(2),
        __TSR_key: Math.random().toString(36).slice(2),
        __TSR_index: Number(state.__TSR_index ?? 0) + 1,
        ampPrevious: location.pathname + location.search,
      },
      "",
      to,
    );
  }, arcade);
  await page.reload();
  await page.locator("main h1", { hasText: "Arcade" }).waitFor();
  await page
    .getByRole("dialog", { name: "Market" })
    .getByRole("button", { name: "Open the market" })
    .tap();
  await page
    .locator("header[data-app-bar]")
    .getByRole("timer", { name: /^Time left:/ })
    .waitFor();
}

const near = (a: number, b: number, label: string, within = 1.5) =>
  assert.ok(Math.abs(a - b) <= within, `${label}: ${a} is not ${b}`);
/** The turned screen's transform: a quarter turn clockwise, moved right by
 * the phone's width. */
const TURNED = `matrix(0, 1, -1, 0, ${viewport.width}, 0)`;
const rounded = (transform: string) =>
  transform.replace(/-?\d+(\.\d+)?(e-?\d+)?/g, (n) =>
    String(Math.round(Number(n) * 1000) / 1000 || 0),
  );

const gameFrame = (page: Page): Frame => {
  const frame = page
    .frames()
    .find((candidate) => candidate.url().includes("/api/arcade/"));
  assert.ok(frame, "the game's frame");
  return frame;
};

/** Where a point of the game's frame (its own coordinates) is on the
 * phone: through the frame's place in the screen and the screen's turn,
 * as the stylesheet sets them. */
async function onPhone(page: Page, x: number, y: number) {
  return page.evaluate(
    ([x, y]) => {
      const screen = document.querySelector<HTMLElement>("[data-game-screen]")!;
      let ox = 0;
      let oy = 0;
      for (
        let node: HTMLElement | null = document.querySelector<HTMLElement>(
          "[data-game-page] iframe",
        );
        node && node !== screen;
        node = node.offsetParent as HTMLElement | null
      ) {
        ox += node.offsetLeft;
        oy += node.offsetTop;
      }
      const turn = new DOMMatrix(getComputedStyle(screen).transform);
      const point = turn.transformPoint(new DOMPoint(ox + x, oy + y));
      return { x: point.x, y: point.y };
    },
    [x, y] as const,
  );
}

/** A control's centre inside the game's frame, the topmost thing there. */
async function centreOf(control: Locator, label: string) {
  await control.waitFor();
  const centre = await control.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const top = document.elementFromPoint(x, y);
    return {
      x,
      y,
      covered:
        top && (top === element || element.contains(top))
          ? null
          : `${top?.tagName}.${top?.className}`,
    };
  });
  assert.equal(centre.covered, null, `${label}: nothing covers it`);
  return centre;
}

/** A finger on a control inside the turned game: a touch at the point on
 * the phone the control is drawn at. */
async function tapInGame(page: Page, control: Locator, label: string) {
  const { x, y } = await centreOf(control, label);
  const point = await onPhone(page, x, y);
  await page.touchscreen.tap(point.x, point.y);
}

/** A finger on one of AMP's own controls, at its centre on the phone. */
async function tapOnPhone(page: Page, control: Locator) {
  await control.waitFor();
  const box = (await control.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

const still = { animations: "disabled", caret: "hide" } as const;

async function run(engine: string) {
  const browser =
    engine === "webkit"
      ? await webkit.launch()
      : await secureChromium(rawChromium).launch();
  const context = await fixture.context(browser, "paid", {
    viewport,
    hasTouch: true,
    deviceScaleFactor: 2,
    colorScheme: "light",
  });
  // The screen's transform as it first enters the page, before it paints.
  await context.addInitScript(() => {
    const seen = new MutationObserver(() => {
      const screen = document.querySelector("[data-game-screen]");
      if (!screen) return;
      (window as unknown as { __firstTurn: string }).__firstTurn =
        getComputedStyle(screen).transform;
      seen.disconnect();
    });
    seen.observe(document, { childList: true, subtree: true });
  });
  // Every view is the same learner's credential: keep below the limiter.
  let nextApiAt = 0;
  const spacing = Math.ceil(60000 / (GLOBAL_RATE_LIMIT * 0.8));
  await context.route("**/api/**", async (route) => {
    if (route.request().url().includes("/api/arcade/")) return route.continue();
    const now = Date.now();
    const wait = Math.max(0, nextApiAt - now);
    nextApiAt = Math.max(now, nextApiAt) + spacing;
    if (wait) await new Promise((done) => setTimeout(done, wait));
    await route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  // From the game's page on. The fixture's own start-up scripts run in
  // every frame, the game's too, where a sandboxed document has no storage
  // (Chromium's words, and WebKit's from its inspector's bootstrap): theirs,
  // not the app's or the game's. Before it, the arcade's reload cancels its
  // reads, which WebKit reports as errors.
  const errors: string[] = [];
  let watching = false;
  page.on("pageerror", (error) => {
    if (
      !watching ||
      /sandboxed and lacks the 'allow-same-origin' flag/.test(error.message) ||
      (error.name === "SecurityError" &&
        /web-inspector:\/\/bootstrap/.test(error.stack ?? ""))
    )
      return;
    errors.push(`${error.message} ${error.stack ?? ""} at ${page.url()}`);
  });
  try {
    await reset();
    await toArcade(page);
    watching = true;
    await tapOnPhone(page, page.locator('[data-game-card="flip-canyon"]'));
    await page.locator("[data-game-page][data-phase=playing]").waitFor();
    await page.waitForTimeout(600);

    // Turned from the first paint: the bar along the right side, the frame
    // filling the rest, the game's own viewport landscape.
    const first = await page.evaluate(
      () => (window as unknown as { __firstTurn?: string }).__firstTurn,
    );
    assert.equal(rounded(first ?? "none"), TURNED, `${engine}: first paint`);
    const geometry = await page.evaluate(() => {
      const box = (selector: string) => {
        const { x, y, width, height } = document
          .querySelector(selector)!
          .getBoundingClientRect();
        return { x, y, width, height };
      };
      const frame = document.querySelector<HTMLIFrameElement>(
        "[data-game-page] iframe",
      )!;
      return {
        transform: getComputedStyle(
          document.querySelector("[data-game-screen]")!,
        ).transform,
        bar: box("[data-game-bar]"),
        frame: box("[data-game-page] iframe"),
        local: { width: frame.clientWidth, height: frame.clientHeight },
        scroll: document.documentElement.scrollWidth,
      };
    });
    assert.equal(rounded(geometry.transform), TURNED, `${engine}: turned`);
    near(geometry.bar.y, 0, `${engine}: the bar's top`);
    near(geometry.bar.height, viewport.height, `${engine}: the bar's length`);
    near(
      geometry.bar.x + geometry.bar.width,
      viewport.width,
      `${engine}: the bar on the right side`,
    );
    near(geometry.frame.x, 0, `${engine}: the frame's left`);
    near(
      geometry.frame.width + geometry.bar.width,
      viewport.width,
      `${engine}: the frame and the bar fill the width`,
    );
    near(
      geometry.frame.height,
      viewport.height,
      `${engine}: the frame's length`,
    );
    near(geometry.local.width, viewport.height, `${engine}: the game's width`);
    assert.ok(
      geometry.local.width > geometry.local.height * 1.8,
      `${engine}: the game is wide`,
    );
    assert.ok(geometry.scroll <= viewport.width, `${engine}: no overflow`);
    const inside = await gameFrame(page).evaluate(() => ({
      width: innerWidth,
      height: innerHeight,
      landscape: matchMedia("(orientation: landscape)").matches,
    }));
    assert.ok(inside.landscape, `${engine}: the game sees landscape`);
    await page.screenshot({ path: `${shots}/turned-${engine}.png`, ...still });

    // AMP's question before a spend: inside the turned screen.
    const game = page.frameLocator("[data-game-page] iframe");
    await tapInGame(
      page,
      game.getByRole("button", { name: "Garage" }),
      `${engine} Garage`,
    );
    await tapInGame(
      page,
      game.getByRole("tab", { name: "Paint" }),
      `${engine} Paint`,
    );
    await tapInGame(
      page,
      game.getByRole("button", { name: /^Lime, / }),
      `${engine} Lime`,
    );
    const ask = page.getByRole("dialog", { name: /^Spend / });
    await ask.getByRole("button", { name: "Not now" }).waitFor();
    assert.ok(
      await ask.evaluate((dialog) => !!dialog.closest("[data-game-screen]")),
      `${engine}: the spend's question is in the turned screen`,
    );
    const asked = (await ask.boundingBox())!;
    assert.ok(asked.height > asked.width, `${engine}: the question is turned`);
    await page.waitForTimeout(300);
    await page.screenshot({
      path: `${shots}/spend-turned-${engine}.png`,
      ...still,
    });
    await tapOnPhone(page, ask.getByRole("button", { name: "Not now" }));
    await ask.waitFor({ state: "detached" });
    await page.locator("[data-game-page] iframe").focus();
    await page.keyboard.press("Escape");

    // The title's Play: a tap inside the turned frame starts a level.
    await tapInGame(
      page,
      game.locator(".screen.home .play"),
      `${engine} title's Play`,
    );
    await game.locator(".hud:not([hidden])").waitFor();

    // AMP's bar, turned: pause and play by touch. With under a minute
    // left (the server's number, at the next check-in), the game offers
    // more time after the level.
    await fixture.pool.query(
      `UPDATE amp_reward_sessions SET charged=GREATEST(0,(SELECT sum(amount) FROM amp_reward_ledger WHERE learner_id=$1)-55)
       WHERE learner_id=$1 AND ended_at IS NULL`,
      [learner],
    );
    await tapOnPhone(page, page.locator("[data-game-pause]"));
    await page.locator("[data-game-held]").waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({
      path: `${shots}/paused-turned-${engine}.png`,
      ...still,
    });
    await tapOnPhone(
      page,
      page.locator("[data-game-held]").getByRole("button"),
    );
    await page.locator("[data-game-held]").waitFor({ state: "detached" });
    await page.waitForTimeout(800);

    // A held press on the right half of the road is the gas: the buggy
    // drives to the finish only if the press lands on that side.
    const road = await gameFrame(page).evaluate(() => ({
      x: innerWidth * 0.78,
      y: innerHeight * 0.45,
      top: (() => {
        const element = document.elementFromPoint(
          innerWidth * 0.78,
          innerHeight * 0.45,
        );
        return element?.tagName ?? "nothing";
      })(),
    }));
    assert.equal(road.top, "CANVAS", `${engine}: the road is under the finger`);
    const gas = await onPhone(page, road.x, road.y);
    await page.mouse.move(gas.x, gas.y);
    await page.mouse.down();
    await game.locator(".result-card .offer").waitFor({ timeout: 45_000 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `${shots}/offer-turned-${engine}.png`,
      ...still,
    });

    // The offer: practice's problem opens upright, over the page.
    await tapInGame(
      page,
      game.locator(".result-card .offer"),
      `${engine} the offer`,
    );
    const overlay = page.locator('[data-practice-overlay="problem"]');
    await overlay.waitFor();
    await page.waitForTimeout(500);
    const upright = await overlay.evaluate((element) => {
      let turned = false;
      for (let node: Element | null = element; node; node = node.parentElement)
        if (getComputedStyle(node).transform !== "none") turned = true;
      const { x, y, width, height } = element.getBoundingClientRect();
      return {
        turned,
        inScreen: !!element.closest("[data-game-screen]"),
        box: { x, y, width, height },
      };
    });
    assert.equal(upright.turned, false, `${engine}: the problem is upright`);
    assert.equal(upright.inScreen, false, `${engine}: over the page`);
    assert.deepEqual(
      upright.box,
      { x: 0, y: 0, ...viewport },
      `${engine}: the problem fills the phone`,
    );
    await page.screenshot({
      path: `${shots}/problem-upright-${engine}.png`,
      ...still,
    });

    // Closed: the game is turned again, and was turned in every frame.
    await page.evaluate(() => {
      const frames: string[] = [];
      (window as unknown as { __turns: string[] }).__turns = frames;
      const record = () => {
        const screen = document.querySelector("[data-game-screen]");
        frames.push(screen ? getComputedStyle(screen).transform : "gone");
        if (frames.length < 600) requestAnimationFrame(record);
      };
      requestAnimationFrame(record);
    });
    await tapOnPhone(page, overlay.getByRole("button", { name: "Close" }));
    await page
      .locator("[data-practice-overlay]")
      .waitFor({ state: "detached" });
    await page.waitForTimeout(700);
    const turns = await page.evaluate(() =>
      (window as unknown as { __turns: string[] }).__turns.splice(0),
    );
    assert.ok(turns.length > 10, `${engine}: frames recorded`);
    assert.deepEqual(
      [...new Set(turns.map(rounded))],
      [TURNED],
      `${engine}: turned in every frame`,
    );
    await page.locator("[data-game-page][data-phase=playing]").waitFor();
    await page.screenshot({
      path: `${shots}/after-problem-turned-${engine}.png`,
      ...still,
    });
    assert.deepEqual(errors, [], `${engine}: no page errors`);
    console.log(`ok ${engine}`);
  } catch (error) {
    await page
      .screenshot({ path: `${shots}/failed-${engine}.png` })
      .catch(() => undefined);
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

try {
  for (const engine of engines) await run(engine);
  console.log(`game turn verified; pictures in ${shots}`);
} finally {
  await fixture.close();
}
process.exit(0);
