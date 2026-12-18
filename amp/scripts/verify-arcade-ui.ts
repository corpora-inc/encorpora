/**
 * The arcade (features/games), in a real browser against the real app and
 * API (app-shell-fixture.ts) on a test database, with a real shelf of
 * games (`AMP_ARCADE_SHELF`, built by the arcade kit's `npm run shelf`).
 *
 * Rewards on for the learner's class, time in the bank. The arcade shows
 * each game on the shelf by its picture and name; a card opens the game's
 * page: AMP's bar and the game's frame. Each game connects (the kit's
 * handshake) and draws. A request from inside a game's frame to AMP's API
 * is stopped before it leaves (the game's policy), and carries nothing.
 * The bar's pause holds the game and the meter; play resumes both. A game
 * the server doesn't list is not found. Once: Flip Canyon sells a paint for
 * banked time, owned after a reload; its save comes back; time running out
 * in a game ends play and shows "Time's up". Every state is checked for
 * horizontal overflow, small targets and layout shift at 320, 390, 768 and
 * 1280 px in Colorful and in Calm light and dark (lib/fixture-look.ts);
 * screenshots go to `--shots` (default artifacts/arcade). `--shelf <dir>`
 * names a shelf already built (default artifacts/arcade-shelf, built here
 * when missing); `--port` moves the web server (the API takes the next
 * port); `--widths 390,1280` narrows the run.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import {
  chromium as rawChromium,
  type FrameLocator,
  type Page,
} from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startShellFixture } from "./app-shell-fixture";
import { lookThemes, wearLook } from "./lib/fixture-look";
import { practicePath } from "../src/web/features/spaces/identity";
import { GLOBAL_RATE_LIMIT } from "../src/server/app";

const argument = (key: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const shots = argument("shots") ?? "artifacts/arcade";
await mkdir(shots, { recursive: true });

// The shelf: every shippable game, built as AMP serves it.
const shelfDir = resolve(argument("shelf") ?? "artifacts/arcade-shelf");
if (!existsSync(`${shelfDir}/shelf.json`))
  execFileSync("npm", ["run", "-s", "shelf", "--", shelfDir], {
    cwd: "../arcade/kit",
    stdio: "inherit",
  });
const shelf = JSON.parse(readFileSync(`${shelfDir}/shelf.json`, "utf8")) as {
  games: { id: string; manifest: { title: string } }[];
};
const titles = shelf.games.map((game) => game.manifest.title);
assert.ok(shelf.games.length >= 2, "the shelf holds at least two games");
assert.ok(
  shelf.games.some((game) => game.id === "flip-canyon"),
  "Flip Canyon is on the shelf",
);

// The fixture's API reads them: rewards offered to every class and family,
// and the shelf.
process.env.AMP_REWARDS = "all";
process.env.AMP_ARCADE_SHELF = shelfDir;
const fixture = await startShellFixture({
  webPort: Number(argument("port") ?? 4986),
  production: process.argv.includes("--production"),
});
const browser = await secureChromium(rawChromium).launch();
const learner = fixture.paid.jordan.id;
const practice = practicePath(learner);
const arcade = `/learners/${learner}/arcade`;

// Rewards on for the learner's family class (a parent's switch).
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

/** A fresh start for each run: no session open, and time enough to open
 * the market, as answers would have paid it. */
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
const openSession = async () =>
  (
    await fixture.pool.query<{
      activity: string;
      active: boolean;
      problems_asked: number;
    }>(
      "SELECT activity,active,problems_asked FROM amp_reward_sessions WHERE learner_id=$1 AND ended_at IS NULL",
      [learner],
    )
  ).rows[0];

/** Every layout shift since the page loaded, input or not. */
const shiftProbe = `(() => {
  window.__arcadeShifts = [];
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        window.__arcadeShifts.push({ value: entry.value, sources: (entry.sources || []).map((s) => {
          const n = s.node;
          return (n && n.nodeType === 1 ? n.tagName + "." + n.className : String(n && n.nodeName)) + " " + JSON.stringify(s.previousRect) + "->" + JSON.stringify(s.currentRect);
        }).join(" | ") });
    }).observe({ type: "layout-shift", buffered: true });
  } catch {}
})();`;
type Shift = { value: number; sources: string };
const shifts = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __arcadeShifts: Shift[] }).__arcadeShifts ?? [],
  );
async function steady(page: Page, label: string, since: number) {
  const all = await shifts(page);
  const moved = all.slice(since);
  assert.equal(
    moved.reduce((sum, shift) => sum + shift.value, 0),
    0,
    `${label}: layout shift ${moved.map((s) => s.sources).join(" ; ")}`,
  );
  return all.length;
}
async function noOverflow(page: Page, label: string) {
  const width = await page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  );
  assert.ok(
    width <= page.viewportSize()!.width + 1,
    `${label}: page is ${width}px wide`,
  );
  const outside = await page.evaluate(
    () =>
      [
        ...document.querySelectorAll(
          "main *, dialog[open] *, [role=dialog] *, [data-game-page] *",
        ),
      ]
        .map((node) => node.getBoundingClientRect())
        .filter(
          (box) =>
            box.width > 0 && (box.left < -0.5 || box.right > innerWidth + 0.5),
        ).length,
  );
  assert.equal(outside, 0, `${label}: something reaches past the screen`);
}
/** Every button and link on screen is at least 44 px each way. */
async function targets(page: Page, scope: string, label: string) {
  const small = await page.evaluate(
    (scope) =>
      [...document.querySelectorAll(`${scope} button, ${scope} a[href]`)]
        .map((node) => ({
          text: (
            node.getAttribute("aria-label") ||
            node.textContent ||
            ""
          ).trim(),
          box: node.getBoundingClientRect(),
        }))
        .filter(
          ({ box }) => box.width > 0 && (box.width < 44 || box.height < 44),
        )
        .map(({ text, box }) => `${text} ${box.width}x${box.height}`),
    scope,
  );
  assert.deepEqual(small, [], `${label}: small targets`);
}
const settle = (page: Page, ms = 450) => page.waitForTimeout(ms);
const still = { animations: "disabled", caret: "hide" } as const;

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
  await page.getByRole("heading", { name: "Arcade", level: 1 }).waitFor();
}

const gameFrame = (page: Page): FrameLocator =>
  page.frameLocator("[data-game-page] iframe");

/** The game connected (the kit's handshake) and is drawing: two pictures
 * of its frame a moment apart differ. */
async function running(page: Page, label: string) {
  await page.locator("[data-game-page][data-phase=playing]").waitFor();
  const frame = page.locator("[data-game-page] iframe");
  const deadline = Date.now() + 10_000;
  let first = await frame.screenshot();
  for (;;) {
    await page.waitForTimeout(400);
    const next = await frame.screenshot();
    if (!next.equals(first)) return;
    assert.ok(Date.now() < deadline, `${label}: the game draws no frames`);
    first = next;
  }
}

/** From inside the game's frame, AMP's API: stopped before it leaves. */
async function sealed(page: Page, label: string) {
  const child = page
    .frames()
    .find((frame) => frame.url().includes("/api/arcade/"));
  assert.ok(child, `${label}: the game's frame`);
  const reached: string[] = [];
  const watch = (request: { url(): string; frame(): unknown }) => {
    if (request.frame() === child && request.url().includes("/api/v1/"))
      reached.push(request.url());
  };
  page.on("request", watch);
  const tried = await child.evaluate(async (path) => {
    const said: string[] = [];
    for (const url of [path, new URL(path, location.href).href])
      try {
        const response = await fetch(url, { credentials: "include" });
        said.push(`answered ${response.status}`);
      } catch {
        said.push("blocked");
      }
    return { said, origin: self.origin };
  }, `/api/v1/learners/${learner}/rewards`);
  page.off("request", watch);
  assert.equal(tried.origin, "null", `${label}: the frame's origin is opaque`);
  assert.deepEqual(tried.said, ["blocked", "blocked"], `${label}: fetches`);
  assert.deepEqual(reached, [], `${label}: nothing reached the API`);
}

/** One layout run: the shelf, each game's page, pause and back. */
async function run(page: Page, name: string) {
  await reset();
  await toArcade(page);
  await page.getByRole("button", { name: "Open the market" }).click();
  await page.getByRole("timer", { name: /^Time left:/ }).waitFor();
  const cards = page.locator("[data-arcade-shelf] [data-game-card]");
  await cards.first().waitFor();
  // Every game by its name, never its id; every picture painted.
  assert.deepEqual(
    (await cards.allTextContents()).map((text) => text.trim()).sort(),
    [...titles].sort(),
    `${name}: the shelf's cards`,
  );
  await page.waitForFunction(() =>
    [...document.querySelectorAll("[data-game-card] img")].every(
      (image) => (image as HTMLImageElement).naturalWidth > 0,
    ),
  );
  await settle(page, 700);
  let seen = await steady(page, `${name} arcade`, 0);
  await noOverflow(page, `${name} arcade`);
  await targets(page, "main", `${name} arcade`);
  await page.screenshot({ path: `${shots}/arcade-${name}.png`, ...still });

  for (const game of shelf.games) {
    await page.locator(`[data-game-card="${game.id}"]`).click();
    await page.locator(`[data-game-page="${game.id}"]`).waitFor();
    await running(page, `${name} ${game.id}`);
    assert.equal(
      (await openSession())?.activity,
      `game:${game.id}`,
      `${name}: the meter knows the game`,
    );
    await settle(page);
    seen = await steady(page, `${name} ${game.id}`, seen);
    await noOverflow(page, `${name} ${game.id}`);
    await targets(page, "[data-game-bar]", `${name} ${game.id}`);
    await page.screenshot({
      path: `${shots}/game-${game.id}-${name}.png`,
      ...still,
    });
    // The bar's pause: the game held, and the meter told the learner is
    // away; play resumes both.
    await page.locator("[data-game-pause]").click();
    await page.locator("[data-game-held]").waitFor();
    await page.waitForFunction(
      () =>
        document
          .querySelector("[data-game-pause]")
          ?.getAttribute("aria-label") === "Play",
    );
    await expectActive(false, `${name} ${game.id} paused`);
    await page.screenshot({
      path: `${shots}/game-${game.id}-paused-${name}.png`,
      ...still,
    });
    await page.locator("[data-game-held]").getByRole("button").click();
    await page.locator("[data-game-held]").waitFor({ state: "detached" });
    await expectActive(true, `${name} ${game.id} resumed`);
    // The one ✕: back to the arcade.
    await page.locator("[data-game-close]").click();
    await page.locator("[data-arcade-shelf]").waitFor();
    seen = (await shifts(page)).length;
  }

  // A game the server doesn't list: not found.
  await page.goto(`${fixture.origin}${arcade}/not-a-game`);
  await page
    .getByText(/not found|isn.t here|can.t find/i)
    .first()
    .waitFor();
}

/** The meter's record of whether the learner is here, once the page's
 * word reaches it. */
async function expectActive(active: boolean, label: string) {
  const deadline = Date.now() + 20_000;
  while ((await openSession())?.active !== active) {
    assert.ok(Date.now() < deadline, `${label}: active=${active}`);
    await new Promise((done) => setTimeout(done, 250));
  }
}

/** Once: buy in Flip Canyon, its save, a sealed frame, and time's up. */
async function journey(page: Page, name: string) {
  await reset(2400);
  await toArcade(page);
  await page.getByRole("button", { name: "Open the market" }).click();
  await page.getByRole("timer", { name: /^Time left:/ }).waitFor();
  await page.locator('[data-game-card="flip-canyon"]').click();
  await running(page, `${name} flip-canyon`);
  await sealed(page, `${name} flip-canyon`);

  // The garage: Lime is for sale. AMP asks the child, the server sells.
  const game = gameFrame(page);
  await game.getByRole("button", { name: "Garage" }).click();
  await game.getByRole("button", { name: /^Lime, / }).click();
  const ask = page.getByRole("dialog");
  await ask.getByRole("button", { name: "Spend" }).waitFor();
  await page.screenshot({ path: `${shots}/spend-${name}.png`, ...still });
  await ask.getByRole("button", { name: "Spend" }).click();
  await game.getByRole("button", { name: "Lime", exact: true }).waitFor();
  const bought = await fixture.pool.query(
    "SELECT sku FROM amp_game_purchases WHERE learner_id=$1 AND game_id='flip-canyon'",
    [learner],
  );
  assert.deepEqual(
    bought.rows.map((row) => row.sku),
    ["paint-lime"],
    `${name}: the server recorded the purchase`,
  );
  // Wear it: the game stores its save on the server.
  await game.getByRole("button", { name: "Lime", exact: true }).click();
  const deadline = Date.now() + 15_000;
  for (;;) {
    const saved = await fixture.pool.query(
      "SELECT data FROM amp_game_saves WHERE learner_id=$1 AND game_id='flip-canyon'",
      [learner],
    );
    if (JSON.stringify(saved.rows[0]?.data ?? {}).includes("lime")) break;
    assert.ok(Date.now() < deadline, `${name}: the save reached the server`);
    await page.waitForTimeout(250);
  }

  // A reload, as another device would open it: owned, and worn.
  await page.reload();
  await running(page, `${name} flip-canyon again`);
  await gameFrame(page).getByRole("button", { name: "Garage" }).click();
  const lime = gameFrame(page).getByRole("button", {
    name: "Lime",
    exact: true,
  });
  await lime.waitFor();
  assert.match(
    (await lime.getAttribute("class")) ?? "",
    /\bon\b/,
    `${name}: the save came back: Lime is worn`,
  );

  // Time runs out: the meter's charge reaches the bank. Play ends after
  // the round's grace, and the note says so.
  await fixture.pool.query(
    `UPDATE amp_reward_sessions SET charged=GREATEST(0,(SELECT sum(amount) FROM amp_reward_ledger WHERE learner_id=$1)-3)
     WHERE learner_id=$1 AND ended_at IS NULL`,
    [learner],
  );
  await page
    .locator("[data-time-up]")
    .waitFor({ timeout: 90_000 })
    .catch(async (error: unknown) => {
      await page.screenshot({ path: `${shots}/failed-time-up-${name}.png` });
      throw error;
    });
  await page.getByRole("heading", { name: "Time’s up" }).waitFor();
  await noOverflow(page, `${name} time's up`);
  await page.screenshot({ path: `${shots}/time-up-${name}.png`, ...still });
  await page.getByRole("button", { name: "Return to practice" }).click();
  await page.waitForURL(`${fixture.origin}${practice}`);
}

let nextApiAt = 0;
const requestSpacing = Math.ceil(60000 / (GLOBAL_RATE_LIMIT * 0.8));
const widths = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
].filter(
  (viewport) =>
    !argument("widths") ||
    argument("widths")!.split(",").includes(String(viewport.width)),
);

const errors: string[] = [];
async function open(
  name: string,
  viewport: { width: number; height: number },
  theme: "light" | "dark",
) {
  const context = await fixture.context(browser, "paid", {
    viewport,
    colorScheme: theme,
  });
  await context.addInitScript(shiftProbe);
  // Every view is the same learner's credential: keep the real limiter on
  // and pace the learner's API calls below its one-minute cap, as
  // verify-choice-ui.ts does. A game's files carry no credential.
  await context.route("**/api/**", async (route) => {
    if (route.request().url().includes("/api/arcade/")) return route.continue();
    const now = Date.now();
    const wait = Math.max(0, nextApiAt - now);
    nextApiAt = Math.max(now, nextApiAt) + requestSpacing;
    if (wait) await new Promise((done) => setTimeout(done, wait));
    await route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", (error) => {
    // The fixture's own start-up scripts run in every frame, the game's
    // too, where a sandboxed document has no storage: theirs, not the
    // app's or the game's.
    if (
      /sandboxed and lacks the 'allow-same-origin' flag/.test(error.message) &&
      /^\s+at <anonymous>/m.test(error.stack ?? "")
    )
      return;
    errors.push(`${name}: ${error.message} ${error.stack ?? ""}`);
  });
  page.on("console", (message) => {
    // The not-found address answers 404 by design (and AMP logs the
    // refusal); the sealed frame's refused fetches are the policy at work.
    if (
      message.type() === "error" &&
      !/404|code: game-not-found|Content Security Policy|Failed to fetch/.test(
        message.text(),
      )
    )
      errors.push(`${name}: ${message.text()}`);
  });
  return { context, page };
}

try {
  for (const { look, theme, name: lookName } of lookThemes())
    for (const viewport of widths) {
      const name = `${viewport.width}-${lookName}`;
      await wearLook(fixture.repository, fixture.paid.account, learner, look);
      const { context, page } = await open(name, viewport, theme);
      await run(page, name).catch(async (error: unknown) => {
        await page
          .screenshot({ path: `${shots}/failed-${name}.png` })
          .catch(() => undefined);
        throw error;
      });
      await context.close();
      console.log(`ok ${name}`);
    }
  {
    const viewport = widths.at(-1)!;
    const name = `${viewport.width}-journey`;
    const { context, page } = await open(name, viewport, "light");
    await journey(page, name).catch(async (error: unknown) => {
      await page
        .screenshot({ path: `${shots}/failed-${name}.png` })
        .catch(() => undefined);
      throw error;
    });
    await context.close();
    console.log(`ok ${name}`);
  }
  assert.deepEqual(errors, [], "no page errors");
  console.log(`arcade verified; screenshots in ${shots}`);
} finally {
  await browser.close();
  await fixture.close();
}
