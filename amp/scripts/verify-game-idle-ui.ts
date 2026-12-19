/**
 * A game screen no one touches, and a visit that ends under a game
 * (docs/rewards.md, "Idle" and "Every end reaches the game"), in a real
 * browser against the real app and API (app-shell-fixture.ts) on a test
 * database, with Sparkscale Springs built on a shelf of its own.
 *
 * On a phone (390 x 844) and a tablet (820 x 1180), in Chromium: the page's
 * clock is moved past Sparkscale's idle seconds with no input, and the game
 * is covered with "Still playing?", the meter told away; its button plays
 * on. Then the visit is ended on the server (as another device saving it
 * would), and the next check-in covers the paused game with the market's
 * line and "Open the market"; reopened, it plays on. Then rewards are
 * turned off under it: the market's closed line and the way back to
 * practice. Pictures go to `--shots` (default artifacts/game-idle);
 * `--port` moves the web server (the API takes the next port).
 *
 *   AMP_TEST_DATABASE_URL=… npx tsx scripts/verify-game-idle-ui.ts
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium as rawChromium, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startShellFixture } from "./app-shell-fixture";
import { practicePath } from "../src/web/features/spaces/identity";
import { GLOBAL_RATE_LIMIT } from "../src/server/app";
import { timeLimit } from "./lib/time-limit";

timeLimit("game idle", 15);

const argument = (key: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const shots = resolve(argument("shots") ?? "artifacts/game-idle");
await mkdir(shots, { recursive: true });

const GAME = "sparkscale";
// A shelf of the one game, built as AMP serves it.
const shelfDir = resolve("artifacts/game-idle-shelf");
if (!existsSync(`${shelfDir}/shelf.json`))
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
         .filter((game) => game.manifest.id === ${JSON.stringify(GAME)})
         .map((game) => place(out, game, build(game.dir)));
       writeFileSync(out + "/shelf.json", JSON.stringify({ schema: SHELF_SCHEMA, games }, null, 2) + "\\n");`,
      shelfDir,
    ],
    { cwd: "../arcade/kit", stdio: "inherit" },
  );
process.env.AMP_REWARDS = "all";
process.env.AMP_ARCADE_SHELF = shelfDir;
const fixture = await startShellFixture({
  webPort: Number(argument("port") ?? 4984),
});
const learner = fixture.paid.jordan.id;
const practice = practicePath(learner);
const arcade = `/learners/${learner}/arcade`;

const { class_id: classId } = (
  await fixture.pool.query<{ class_id: string }>(
    "SELECT class_id FROM amp_families WHERE account_id=$1",
    [fixture.paid.account],
  )
).rows[0]!;
const rewards = (enabled: boolean) =>
  fixture.pool.query(
    `INSERT INTO amp_reward_class_settings(class_id,enabled) VALUES($1,$2)
     ON CONFLICT (class_id) DO UPDATE SET enabled=$2`,
    [classId, enabled],
  );

/** No visit open, and time enough to open the market. */
async function reset(seconds = 1800) {
  await rewards(true);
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
    .click();
  await page
    .locator("header[data-app-bar]")
    .getByRole("timer", { name: /^Time left:/ })
    .waitFor();
}

/** The open visit's word as the server has it. */
const visit = async () =>
  (
    await fixture.pool.query<{ active: boolean; ended_at: Date | null }>(
      "SELECT active, ended_at FROM amp_reward_sessions WHERE learner_id=$1 ORDER BY started_at DESC LIMIT 1",
      [learner],
    )
  ).rows[0]!;

const still = { animations: "disabled", caret: "hide" } as const;

async function run(name: string, viewport: { width: number; height: number }) {
  const browser = await secureChromium(rawChromium).launch();
  const context = await fixture.context(browser, "paid", {
    viewport,
    hasTouch: true,
    deviceScaleFactor: 2,
    colorScheme: "light",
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
  // The page's clock, so ten minutes with no touch take no time. It runs
  // on its own as a real one does until it is moved.
  await page.clock.install();
  try {
    await reset();
    await toArcade(page);
    await page.locator(`[data-game-card="${GAME}"]`).click();
    await page.locator("[data-game-page][data-phase=playing]").waitFor();
    await page.waitForTimeout(800);

    // No input for Sparkscale's idle seconds (its manifest asks 600).
    await page.clock.fastForward(590_000);
    await page.waitForTimeout(300);
    assert.equal(
      await page.locator("[data-game-idle]").count(),
      0,
      `${name}: 590 s with no touch: still playing`,
    );
    await page.clock.fastForward(15_000);
    const idle = page.locator("[data-game-idle]");
    await idle.waitFor();
    const ask = idle.getByRole("button", { name: "Still playing?" });
    await ask.waitFor();
    assert.equal(
      await ask.evaluate((button) => button === document.activeElement),
      true,
      `${name}: the one button has the focus`,
    );
    // The meter is told away.
    await page.clock.fastForward(16_000);
    await page.waitForTimeout(1500);
    assert.equal((await visit()).active, false, `${name}: away while idle`);
    await page.screenshot({ path: `${shots}/idle-${name}.png`, ...still });
    await ask.click();
    await idle.waitFor({ state: "detached" });
    await page.clock.fastForward(16_000);
    await page.waitForTimeout(1500);
    assert.equal((await visit()).active, true, `${name}: here again`);

    // Saved on another device: the next check-in closes it under the game.
    await fixture.pool.query(
      "UPDATE amp_reward_sessions SET ended_at=clock_timestamp(),end_reason='saved' WHERE learner_id=$1 AND ended_at IS NULL",
      [learner],
    );
    await page.clock.fastForward(16_000);
    const closed = page.locator('[data-game-closed="closed"]');
    await closed.waitFor();
    await closed.getByRole("button", { name: "Open the market" }).waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/closed-${name}.png`, ...still });
    await closed.getByRole("button", { name: "Open the market" }).click();
    await closed.waitFor({ state: "detached" });

    // Rewards turned off under the game.
    await rewards(false);
    await page.clock.fastForward(16_000);
    const off = page.locator("[data-game-closed] [data-rewards-off]");
    await off.waitFor();
    await off.getByRole("link", { name: "Return to practice" }).waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({
      path: `${shots}/rewards-off-${name}.png`,
      ...still,
    });
    console.log(`ok ${name}`);
  } catch (error) {
    await page
      .screenshot({ path: `${shots}/failed-${name}.png` })
      .catch(() => undefined);
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

try {
  await run("phone", { width: 390, height: 844 });
  await run("tablet", { width: 820, height: 1180 });
  console.log(`game idle verified; pictures in ${shots}`);
} finally {
  await rewards(true).catch(() => undefined);
  await fixture.close();
}
process.exit(0);
