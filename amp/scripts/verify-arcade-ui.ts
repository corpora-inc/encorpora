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
 * in a game ends play and shows "Time's up". A game's entry opened as a
 * page of its own runs at an opaque origin (the policy's `sandbox`). At
 * 390 px in each look, Deepswarm asks for a problem (its sealed cache, or
 * rising again after a fall): practice's problem opens over the paused game, its Hint, Lesson and film
 * leave the meter stopped, only the bar shows a clock (the game is told
 * the bar shows the time and draws none of its own), a right answer adds
 * practice's minute to the bar's clock, the game shows what the answer
 * meant (the cache bursting open, or the light rising, with the minute)
 * with the choices it asked from gone, and the game goes on. Every state is checked for
 * horizontal overflow, small targets and layout shift at 320, 390, 768 and
 * 1280 px in Colorful and in Calm light and dark (lib/fixture-look.ts);
 * screenshots go to `--shots` (default artifacts/arcade). `--shelf <dir>`
 * names a shelf already built (default artifacts/arcade-shelf, built here
 * when missing); `--port` moves the web server (the API takes the next
 * port); `--widths 390,1280` narrows the run; `--only problem` runs the
 * problem pass alone, `--only release` a game opened while a release rolls
 * out: from an address no server has, then one no server ever answers, with
 * the meter told away until it plays.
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
  type Locator,
  type Page,
} from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startShellFixture } from "./app-shell-fixture";
import { lookThemes, wearLook } from "./lib/fixture-look";
import { practicePath } from "../src/web/features/spaces/identity";
import { GLOBAL_RATE_LIMIT } from "../src/server/app";
import { generateProblem } from "../src/math/engine";
import type { SavedProblem } from "../src/server/repository";
import { DEFAULT_VALUES } from "../src/rewards/variables";
import { onlyNamed } from "./lib/only";
import { timeLimit } from "./lib/time-limit";

timeLimit("arcade", 20);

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
  // By its element: with no visit open, the market's overlay hides the
  // screen from the accessibility tree.
  await page.locator("main h1", { hasText: "Arcade" }).waitFor();
}

/** No visit open: the overlay's one step opens it, and the bar's end
 * counts the time left. */
async function openMarket(page: Page) {
  await page
    .getByRole("dialog", { name: "Market" })
    .getByRole("button", { name: "Open the market" })
    .click();
  await page
    .locator("header[data-app-bar]")
    .getByRole("timer", { name: /^Time left:/ })
    .waitFor();
}

const gameFrame = (page: Page): FrameLocator =>
  page.frameLocator("[data-game-page] iframe");

/** A tap on a control inside a game's frame. Playwright's pointer click
 * cannot be used there on CI's Linux runner: its hit test in the sandboxed
 * frame lands one frame-offset below the control (2026-12-19, run
 * 50435766683: DIVE at y 389-431 in a frame 64 px down the page, the hint
 * at y 449-481 reported "intercepts pointer events", while the element at
 * DIVE's centre was DIVE). On a Mac it lands. This proves from inside the
 * frame what that click's checks prove: the control is visible, enabled
 * and the topmost thing at its centre. Then it clicks it. Every control
 * here acts on click. Not proved: a trusted pointer sequence (pointerdown,
 * pointerup), which no game control here listens for. */
async function tapInGame(control: Locator, label: string) {
  await control.waitFor();
  assert.ok(await control.isEnabled(), `${label}: enabled`);
  const covered = await control.evaluate((element) => {
    element.scrollIntoView({ block: "nearest", inline: "nearest" });
    const { x, y, width, height } = element.getBoundingClientRect();
    const top = document.elementFromPoint(x + width / 2, y + height / 2);
    if (top && (top === element || element.contains(top))) return null;
    return top ? `${top.tagName}.${top.className}` : "nothing";
  });
  assert.equal(covered, null, `${label}: nothing covers it at its centre`);
  await control.dispatchEvent("click");
}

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
  await openMarket(page);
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

/** The bar's count loses a digit (from ten hours, from one), and nothing
 * beside it moves. */
async function hourPass(page: Page, name: string, hours: 10 | 1) {
  await reset();
  const { bank } = (
    await fixture.pool.query<{ bank: number }>(
      "SELECT COALESCE(sum(amount),0)::int AS bank FROM amp_reward_ledger WHERE learner_id=$1",
      [learner],
    )
  ).rows[0]!;
  // A few seconds over, to be seen crossing: the shelf spends the
  // bank at a quarter of the clock's pace, so its clock shows four times it.
  const change = (hours * 3600 + 12) / 4 - bank;
  if (change !== 0)
    await fixture.pool.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
       VALUES($1,$2,$3,$4,$5,'time-bank-v1',repeat('0',64))`,
      [
        randomUUID(),
        learner,
        change,
        change > 0 ? "correct" : "game-time",
        `fixture:${randomUUID()}`,
      ],
    );
  await toArcade(page);
  await openMarket(page);
  const time = page.locator("[data-market-time] [role=timer]");
  const over = `${hours}:00:`;
  assert.ok((await time.textContent())?.startsWith(over), `${name}: over`);
  await page.waitForFunction(
    (before) =>
      !document
        .querySelector("[data-market-time] [role=timer]")
        ?.textContent?.startsWith(before),
    over,
    { timeout: 60_000 },
  );
  await settle(page);
  await steady(page, `${name}: a digit fewer`, 0);
  await noOverflow(page, `${name}: a digit fewer`);
}

/** A game opened while a release rolls out (features/games/start.tsx). */
async function releasePass(page: Page, name: string) {
  const id = "foldfox";
  await reset();
  await toArcade(page);
  await openMarket(page);
  // Read by a server of the release before: its address is no one's now.
  await page.route(
    new RegExp(`/rewards/games/${id}$`),
    async (route) => {
      const response = await route.fetch();
      const game = (await response.json()) as { entry: string };
      game.entry = game.entry.replace(/[0-9a-f]{20}/, "0".repeat(20));
      await route.fulfill({ response, json: game });
    },
    { times: 1 },
  );
  await page.locator(`[data-game-card="${id}"]`).click();
  await running(page, `${name} the release before`);
  await expectActive(true, `${name} in play`);
  await settle(page);
  const seen = await steady(page, `${name} the release before`, 0);

  // No server answers: said so, uncharged, and "Try again" starts it.
  const files = new RegExp(`/api/arcade/${id}/.*/index\\.html$`);
  await page.route(files, (route) =>
    route.fulfill({ status: 404, contentType: "text/plain", body: "" }),
  );
  await page.locator("[data-game-close]").click();
  await page.locator("[data-arcade-shelf]").waitFor();
  await page.locator(`[data-game-card="${id}"]`).click();
  await page.locator("[data-game-page][data-phase=loading]").waitFor();
  await expectActive(false, `${name} waiting`);
  const failed = page.locator("[data-game-failed]");
  await failed.waitFor({ timeout: 45_000 });
  await settle(page);
  await steady(page, `${name} no server has it`, seen);
  await noOverflow(page, `${name} no server has it`);
  await targets(page, "[data-game-failed]", `${name} no server has it`);
  await page.screenshot({
    path: `${shots}/release-failed-${name}.png`,
    ...still,
  });
  assert.deepEqual(await failed.getByRole("button").allTextContents(), [
    "Try again",
    "Arcade",
  ]);
  assert.equal((await openSession())?.active, false, `${name}: uncharged`);
  // Giving up is logged, once: the one error this pass is meant to cause.
  const logged = `${name}: [arcade] ${id} did not start`;
  assert.deepEqual(
    errors.filter((error) => error === logged),
    [logged],
  );
  errors.splice(errors.indexOf(logged), 1);
  await page.unroute(files);
  await failed.getByRole("button", { name: "Try again" }).click();
  await running(page, `${name} tried again`);
  await expectActive(true, `${name} tried again`);
}

/** Once: buy in Flip Canyon, its save, a sealed frame, and time's up. */
async function journey(page: Page, name: string) {
  await reset(2400);
  await toArcade(page);
  await openMarket(page);
  await page.locator('[data-game-card="flip-canyon"]').click();
  await running(page, `${name} flip-canyon`);
  await sealed(page, `${name} flip-canyon`);
  const entry = page
    .frames()
    .find((frame) => frame.url().includes("/api/arcade/"))!
    .url();

  // The garage: Lime is for sale on its Paint shelf. AMP asks the child,
  // the server sells.
  const game = gameFrame(page);
  await tapInGame(
    game.getByRole("button", { name: "Garage" }),
    `${name} Garage`,
  );
  await tapInGame(game.getByRole("tab", { name: "Paint" }), `${name} Paint`);
  await tapInGame(
    game.getByRole("button", { name: /^Lime, / }),
    `${name} Lime`,
  );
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
  await tapInGame(
    game.getByRole("button", { name: "Lime", exact: true }),
    `${name} wear Lime`,
  );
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
  await tapInGame(
    gameFrame(page).getByRole("button", { name: "Garage" }),
    `${name} Garage again`,
  );
  await tapInGame(
    gameFrame(page).getByRole("tab", { name: "Paint" }),
    `${name} Paint again`,
  );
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
  // Last, so no page beside the game's takes it off screen while it plays.
  await alone(page, entry, `${name} flip-canyon`);
}

/** The game's entry opened as a page of its own, outside AMP's frame: the
 * policy's `sandbox` still gives it an opaque origin. Its own errors there
 * (no host to connect to) are not this check's. */
async function alone(page: Page, entry: string, label: string) {
  const top = await page.context().newPage();
  try {
    const response = await top.goto(entry);
    assert.match(
      response?.headers()["content-security-policy"] ?? "",
      /(^|;)\s*sandbox allow-scripts\s*(;|$)/,
      `${label}: the entry's policy`,
    );
    assert.equal(
      await top.evaluate(() => self.origin),
      "null",
      `${label}: the entry opened alone has an opaque origin`,
    );
  } finally {
    await top.close();
  }
}

/** The clock in the game's bar, in seconds (`clockText`: m:ss or h:mm:ss). */
async function clock(page: Page) {
  const text =
    (await page.locator("[data-game-bar] [role=timer]").textContent()) ?? "";
  const parts = text.trim().split(":").map(Number);
  assert.ok(
    parts.length >= 2 && parts.every(Number.isFinite),
    `the clock reads "${text}"`,
  );
  return parts.reduce((total, part) => total * 60 + part, 0);
}
const visit = async () =>
  (
    await fixture.pool.query<{
      id: string;
      charged: number;
      problems_asked: number;
      open: boolean;
    }>(
      "SELECT id,charged,problems_asked,problem_opened_at IS NOT NULL AS open FROM amp_reward_sessions WHERE learner_id=$1 AND ended_at IS NULL",
      [learner],
    )
  ).rows[0];
/** A typed-number problem with a lesson film (count-objects), left open
 * in practice so the game's ask resumes it: its answer is known. */
async function leaveFilmedOpen() {
  let problem = generateProblem("count-objects", randomUUID());
  while (problem.public.response.kind !== "number")
    problem = generateProblem("count-objects", randomUUID());
  await fixture.repository.transaction(
    fixture.paid.account,
    learner,
    async (tx) => {
      const settings = await tx.practiceSettings();
      await tx.saveProblem({
        ...problem,
        practiceEpoch: settings.epoch,
        practiceRevision: settings.revision,
        selection: { reason: "fixture", strand: "operations" },
      } as SavedProblem);
    },
  );
  return problem;
}

/** Deepswarm on a phone: the game asks, the child answers practice's
 * problem right, and plays on with the time it added. */
async function problemPass(page: Page, name: string) {
  await reset(2400);
  await toArcade(page);
  await openMarket(page);
  await page.locator('[data-game-card="deepswarm"]').click();
  await running(page, `${name} deepswarm`);
  // The problem the overlay will resume, as practice leaves one open.
  const problem = await leaveFilmedOpen();
  await page.evaluate(([key, id]) => sessionStorage.setItem(key, id), [
    `amp.open-problem.${learner}`,
    problem.public.id,
  ] as const);
  // Dive and play on, taking an upgrade at each level, until the game
  // asks: the sealed cache every third level, or rising again after a fall.
  const game = gameFrame(page);
  // Exactly: DIVERS is a button beside it.
  await tapInGame(
    game.getByRole("button", { name: "DIVE", exact: true }),
    `${name} DIVE`,
  );
  // One stroke, and then none: nothing comes until a child has swum, and one
  // who swims no more falls.
  const sea = (await page.locator("[data-game-page] iframe").boundingBox())!;
  await page.waitForTimeout(1_000);
  await page.mouse.move(sea.x + sea.width / 2, sea.y + sea.height * 0.6);
  await page.mouse.down();
  await page.mouse.move(sea.x + sea.width * 0.8, sea.y + sea.height * 0.6, {
    steps: 8,
  });
  await page.waitForTimeout(700);
  await page.mouse.up();
  const seal = game.locator("button.hz-seal-offer");
  const rise = game.getByRole("button", { name: "RISE AGAIN" });
  const upgrade = game.locator(".hz-open button.hz-card:not(.hz-sealed)");
  const askBy = Date.now() + 200_000;
  let asks: "chest" | "revive" | null = null;
  while (!asks) {
    assert.ok(Date.now() < askBy, `${name}: the game never asked`);
    if (await seal.isVisible()) asks = "chest";
    else if (await rise.isVisible()) asks = "revive";
    else if (await upgrade.first().isVisible())
      await tapInGame(upgrade.first(), `${name} an upgrade`);
    else await page.waitForTimeout(400);
  }
  await settle(page);
  await page.screenshot({
    path: `${shots}/problem-1-offer-${name}.png`,
    ...still,
  });
  // The bar's clock as the game asks; the problem stops it.
  const before = await clock(page);
  await tapInGame(asks === "chest" ? seal : rise, `${name} the ${asks} ask`);
  const sheet = page.locator("[data-practice-overlay] [role=dialog]");
  await page.locator('[data-practice-overlay="problem"]').waitFor();
  await sheet.locator(".question").waitFor();
  assert.equal(
    await sheet.locator(".problem-content").getAttribute("data-problem-id"),
    problem.public.id,
    `${name}: practice's open problem`,
  );
  await settle(page);
  await page.screenshot({
    path: `${shots}/problem-2-asked-${name}.png`,
    ...still,
  });
  const opened = (await visit())!;
  assert.equal(opened.open, true, `${name}: the problem is open`);
  // The bar's clock holds still while it is open, and the bar says so. It
  // is the only clock: AMP tells the game its bar shows the time
  // (`settings.hostClock`), and the game draws none of its own.
  const held = async () => ({
    bar: await clock(page),
    label: await page
      .locator("[data-game-bar] [role=timer]")
      .getAttribute("aria-label"),
    gameClock: await game.locator(".hz-clock").isVisible(),
  });
  const first = await held();
  await page.waitForTimeout(5_000);
  const second = await held();
  assert.equal(second.bar, first.bar, `${name}: the bar's time holds`);
  assert.match(second.label ?? "", /^Paused:/, `${name}: the bar says paused`);
  assert.equal(
    first.gameClock || second.gameClock,
    false,
    `${name}: the game draws a clock beside the bar's`,
  );
  assert.equal(opened.problems_asked, 1, `${name}: one asked`);

  // Hint, Lesson and the film: the meter stays stopped through all three.
  await sheet.getByRole("button", { name: "Hint", exact: true }).click();
  await page.locator("dialog[open]").waitFor();
  await settle(page);
  await page.screenshot({
    path: `${shots}/problem-3-hint-${name}.png`,
    ...still,
  });
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "detached" });
  await sheet.getByRole("button", { name: "Lesson", exact: true }).click();
  await page.locator("dialog[open]").waitFor();
  await settle(page);
  await page.screenshot({
    path: `${shots}/problem-4-lesson-${name}.png`,
    ...still,
  });
  await page.locator("dialog[open] [data-film-link]").click();
  await sheet.locator(".film-route").waitFor();
  await sheet.locator(".live").waitFor({ timeout: 20_000 });
  await settle(page, 800);
  await page.screenshot({
    path: `${shots}/problem-5-film-${name}.png`,
    ...still,
  });
  // Longer than a check-in's spacing, on the film.
  await page.waitForTimeout(6_000);
  await page.keyboard.press("Escape");
  await sheet.locator(".film-route").waitFor({ state: "detached" });
  const helped = (await visit())!;
  assert.equal(helped.open, true, `${name}: still open after the help`);
  assert.equal(
    helped.charged,
    opened.charged,
    `${name}: nothing charged while it was open`,
  );

  // The right answer, after the pace floor; then back to the game.
  await page.waitForTimeout(2300);
  const compact = sheet.locator(".compact-answer-action");
  if (await compact.isVisible()) await compact.click();
  const field = sheet.locator("#answer:visible");
  await field.fill(String(problem.answer));
  await field.press("Enter");
  await sheet.locator(".feedback").waitFor();
  await settle(page);
  await page.screenshot({
    path: `${shots}/problem-6-right-${name}.png`,
    ...still,
  });
  const attempt = (
    await fixture.pool.query(
      "SELECT outcome FROM amp_attempts WHERE problem_id=$1",
      [problem.public.id],
    )
  ).rows[0]?.outcome as
    | { correct: boolean; context?: { gameId: string; sessionId: string } }
    | undefined;
  assert.equal(attempt?.correct, true, `${name}: answered right`);
  assert.deepEqual(
    attempt?.context,
    { kind: "game", gameId: "deepswarm", sessionId: opened.id },
    `${name}: the game and the visit are named on the answer`,
  );
  await sheet.getByRole("button", { name: "Keep playing" }).click();
  await page.locator("[data-practice-overlay]").waitFor({ state: "detached" });
  // The game hears the outcome once the server has closed the problem
  // (the learner's requests are paced here, so it can take a moment) and
  // says what it meant, in a moment of its own: the cache bursts open with
  // what it gave, or the light rises, with the minute added. The choices it
  // asked from are gone by then, never on screen doing nothing.
  const moment = game.locator(".hz-moment.hz-on");
  await moment.waitFor();
  const meant = {
    title: await moment.locator(".hz-moment-title").textContent(),
    kicker: await moment.locator(".hz-moment-kicker").allTextContents(),
    time: await moment.locator(".hz-moment-time").textContent(),
    seal: await seal.isVisible(),
    rise: await rise.isVisible(),
    cards: await game.locator(".hz-picks.hz-open").isVisible(),
    fallen: await game.locator(".hz-modal.hz-open .hz-overbtns").isVisible(),
  };
  if (asks === "chest")
    assert.deepEqual(meant.kicker, ["CACHE OPEN"], `${name}: the cache opens`);
  else assert.equal(meant.title, "RISEN", `${name}: the child rises`);
  assert.match(
    meant.time ?? "",
    /^\+\d+:\d\d$/,
    `${name}: the moment shows the time added`,
  );
  assert.deepEqual(
    [meant.seal, meant.rise, meant.cards, meant.fallen],
    [false, false, false, false],
    `${name}: the choices asked from are still on screen`,
  );
  await page.screenshot({
    path: `${shots}/problem-7-meant-${name}.png`,
  });
  await (asks === "chest" ? seal : rise).waitFor({ state: "hidden" });
  await settle(page);
  await page.screenshot({
    path: `${shots}/problem-8-playing-${name}.png`,
    ...still,
  });
  const closed = (await visit())!;
  assert.equal(closed.open, false, `${name}: the problem is closed`);
  assert.equal(closed.problems_asked, 1, `${name}: an answer counts`);
  // The bar's clock shows the minute practice paid.
  const pay = DEFAULT_VALUES["earn.secondsPerRightAnswer"];
  const deadline = Date.now() + 15_000;
  let after = await clock(page);
  while (after < before + pay - 10) {
    assert.ok(
      Date.now() < deadline,
      `${name}: the clock went from ${before} to ${after}`,
    );
    await page.waitForTimeout(250);
    after = await clock(page);
  }
  // Never more than the pay: the meter was held while the problem was open,
  // and runs again only for what is played after it.
  assert.ok(
    after <= before + pay,
    `${name}: the clock went from ${before} to ${after}, more than ${pay} added`,
  );
  // The game goes on: drawing, the meter running.
  await running(page, `${name} deepswarm after the problem`);
  await expectActive(true, `${name} deepswarm after the problem`);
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

const only = argument("only");
onlyNamed(only, ["problem", "release", "hour"]);
try {
  for (const { look, theme, name: lookName } of lookThemes())
    for (const viewport of only ? [] : widths) {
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
  // The problem pass: a phone, in each look.
  // Each look has its own letters, so the count's width is its own too.
  if (!only || only === "hour")
    for (const { look, theme, name: lookName } of lookThemes())
      for (const hours of [10, 1] as const) {
        const name = `${widths[0]!.width}-${lookName}-${hours}h`;
        await wearLook(fixture.repository, fixture.paid.account, learner, look);
        const { context, page } = await open(name, widths[0]!, theme);
        await hourPass(page, name, hours);
        await context.close();
        console.log(`ok ${name}`);
      }
  if (
    only !== "release" &&
    only !== "hour" &&
    widths.some((viewport) => viewport.width === 390)
  )
    for (const { look, theme, name: lookName } of lookThemes()) {
      const name = `390-${lookName}`;
      await wearLook(fixture.repository, fixture.paid.account, learner, look);
      const { context, page } = await open(
        `${name} problem`,
        { width: 390, height: 844 },
        theme,
      );
      await problemPass(page, name).catch(async (error: unknown) => {
        await page
          .screenshot({ path: `${shots}/failed-problem-${name}.png` })
          .catch(() => undefined);
        throw error;
      });
      await context.close();
      console.log(`ok ${name} problem`);
    }
  if (only !== "problem" && only !== "hour")
    for (const viewport of new Set([widths[0]!, widths.at(-1)!])) {
      const name = `${viewport.width}-release`;
      const { context, page } = await open(name, viewport, "light");
      await releasePass(page, name).catch(async (error: unknown) => {
        await page
          .screenshot({ path: `${shots}/failed-${name}.png` })
          .catch(() => undefined);
        throw error;
      });
      await context.close();
      console.log(`ok ${name}`);
    }
  if (!only) {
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
// Every case passed (a failure above has already thrown): leave now, whatever
// handle a close left open, as the other fixture checks do.
process.exit(0);
