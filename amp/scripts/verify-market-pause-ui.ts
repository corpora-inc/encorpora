/**
 * Two faults a phone walk found, in a real browser (WebKit, 390 x 844)
 * against the real app and API (app-shell-fixture.ts) on a test database,
 * with Sparkscale Springs on a shelf of its own (docs/rewards.md, "The
 * market's bar"):
 *
 * 1. A game paused with the bar's button: the bar's count holds exactly
 *    and reads "Paused" for five seconds; on Play it goes on from the held
 *    number and never jumps back up.
 * 2. "Earn more" with the bank under the entry minimum: practice's badge
 *    never reads "Open the market", from its first paint; it says how far
 *    the market is.
 *
 * Pictures go to `--shots` (default artifacts/market-pause); `--shelf`
 * names a shelf with Sparkscale already built (default
 * artifacts/game-idle-shelf, as verify-game-idle-ui.ts builds it); `--port`
 * moves the web server (the API takes the next port).
 *
 *   AMP_TEST_DATABASE_URL=… npx tsx scripts/verify-market-pause-ui.ts
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { webkit, type Page } from "playwright";
import { startShellFixture } from "./app-shell-fixture";
import { practicePath } from "../src/web/features/spaces/identity";
import { GLOBAL_RATE_LIMIT } from "../src/server/app";
import { timeLimit } from "./lib/time-limit";

timeLimit("market pause", 15);

const argument = (key: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const shots = resolve(argument("shots") ?? "artifacts/market-pause");
await mkdir(shots, { recursive: true });

const GAME = "sparkscale";
const shelfDir = resolve(argument("shelf") ?? "artifacts/game-idle-shelf");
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
  webPort: Number(argument("port") ?? 4988),
});
const learner = fixture.paid.jordan.id;
const practice = practicePath(learner);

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

/** No visit open, and exactly `seconds` in the bank. */
async function bank(seconds: number) {
  await fixture.pool.query(
    "UPDATE amp_reward_sessions SET charged=0,ended_at=clock_timestamp(),end_reason='saved' WHERE learner_id=$1 AND ended_at IS NULL",
    [learner],
  );
  const held = Number(
    (
      await fixture.pool.query<{ sum: string | null }>(
        "SELECT sum(amount) FROM amp_reward_ledger WHERE learner_id=$1",
        [learner],
      )
    ).rows[0]!.sum ?? 0,
  );
  // Up as answers pay it, down as a purchase spends it.
  if (seconds !== held)
    await fixture.pool.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
       VALUES($1,$2,$3,$4,$5,'time-bank-v1',repeat('0',64))`,
      [
        randomUUID(),
        learner,
        seconds - held,
        seconds > held ? "correct" : "purchase",
        `fixture:${randomUUID()}`,
      ],
    );
}

/** Practice, then `to` opened from it, as the market's door does, and the
 * market opened there. */
async function fromPractice(page: Page, to: string) {
  await page.goto(`${fixture.origin}${practice}`);
  await page.locator(".question").waitFor();
  await page.evaluate((target) => {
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
      target,
    );
  }, to);
  await page.reload();
  await page
    .getByRole("dialog", { name: "Market" })
    .getByRole("button", { name: "Open the market" })
    .click();
  await page.getByRole("timer", { name: /^Time left:/ }).waitFor();
}

/** The game bar's count and its label, as shown. */
const bar = (page: Page) =>
  page.locator("[data-game-bar] [role=timer]").evaluate((timer) => ({
    time: timer.textContent ?? "",
    label: timer.previousElementSibling?.textContent ?? "",
  }));
const seconds = (clock: string) => {
  const [m, s] = clock.split(":").map(Number);
  return m! * 60 + s!;
};
const still = { animations: "disabled", caret: "hide" } as const;

const browser = await webkit.launch();
const context = await fixture.context(browser, "paid", {
  viewport: { width: 390, height: 844 },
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
try {
  // 1. The bar's pause in a game.
  await bank(1800);
  await fromPractice(page, `/learners/${learner}/arcade`);
  await page.locator(`[data-game-card="${GAME}"]`).click();
  await page.locator("[data-game-page][data-phase=playing]").waitFor();
  await page.waitForTimeout(2500);
  const playing = await bar(page);
  assert.equal(playing.label, "Time left", "playing: the count says so");
  await page.locator("[data-game-pause]").click();
  await page.locator("[data-game-held]").waitFor();
  const held = await bar(page);
  const reads = [held];
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(1000);
    reads.push(await bar(page));
  }
  console.log("paused, each second:", reads.map((r) => r.time).join(" "));
  for (const read of reads)
    assert.deepEqual(read, { time: held.time, label: "Paused" }, "paused");
  assert.ok(
    seconds(playing.time) - seconds(held.time) <= 1,
    `paused at the number shown (${playing.time} → ${held.time})`,
  );
  await page.screenshot({ path: `${shots}/game-paused-390.png`, ...still });
  await page
    .locator("[data-game-held]")
    .getByRole("button", { name: "Play" })
    .click();
  const after: string[] = [];
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(500);
    const read = await bar(page);
    after.push(read.time);
    assert.ok(
      seconds(read.time) <= seconds(held.time),
      `never above the held number on play (${held.time} → ${read.time})`,
    );
  }
  console.log("played on, each half second:", after.join(" "));
  const last = await bar(page);
  assert.equal(last.label, "Time left");
  assert.ok(
    seconds(held.time) - seconds(last.time) <= 5,
    `goes on from the held number (${held.time} → ${last.time})`,
  );
  await page.screenshot({ path: `${shots}/game-played-390.png`, ...still });

  // 2. Earn more with the bank under the minimum. 602 s at the hub's
  // quarter second a second: under 600 after 8 s.
  await bank(602);
  await fromPractice(page, `/learners/${learner}/market`);
  await page.waitForTimeout(12000);
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __badge: string[] }).__badge = seen;
    const read = () => {
      const label = document
        .querySelector("[data-rewards-badge]")
        ?.getAttribute("aria-label");
      if (label && seen.at(-1) !== label) seen.push(label);
    };
    new MutationObserver(read).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-label"],
    });
  });
  await page.locator("[data-market-back]").click();
  await page.locator(".question").waitFor();
  await page.locator("[data-rewards-badge]").waitFor();
  await page.waitForTimeout(2500);
  const labels = await page.evaluate(
    () => (window as unknown as { __badge: string[] }).__badge,
  );
  console.log("practice's badge, every label it showed:", labels);
  assert.ok(labels.length > 0, "the badge was seen");
  for (const label of labels)
    assert.doesNotMatch(label, /Open the market/, "never offers the market");
  assert.match(labels.at(-1)!, /more opens? the market$/);
  await page.screenshot({ path: `${shots}/earn-more-badge-390.png`, ...still });
  console.log(`market pause verified; pictures in ${shots}`);
} catch (error) {
  await page.screenshot({ path: `${shots}/failed.png` }).catch(() => undefined);
  throw error;
} finally {
  await context.close();
  await browser.close();
  await fixture.close();
}
process.exit(0);
