/**
 * The arcade (features/games), in a real browser against the real app and
 * API (app-shell-fixture.ts) on a test database.
 *
 * Rewards on for the learner's class, time in the bank. No game is listed
 * yet (src/rewards/games.ts): the arcade opens the market, says kindly that
 * games are on their way, and offers the way back to the market, with no
 * dead button. A game's address the server doesn't list is not found.
 * "Save my time" from the arcade lands on practice. Every state is checked
 * for horizontal overflow, small targets and layout shift at 320, 390, 768
 * and 1280 px in light and dark; screenshots go to `--shots` (default
 * artifacts/games). `--port` moves the web server (the API takes the next
 * port); `--widths 390,1280` narrows the run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium as rawChromium, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startShellFixture } from "./app-shell-fixture";
import { practicePath } from "../src/web/features/spaces/identity";
import { GLOBAL_RATE_LIMIT } from "../src/server/app";

const argument = (key: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const shots = argument("shots") ?? "artifacts/games";
await mkdir(shots, { recursive: true });
// The fixture's API reads it: rewards offered to every class and family.
process.env.AMP_REWARDS = "all";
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
async function reset() {
  await fixture.pool.query(
    "UPDATE amp_reward_sessions SET charged=0,ended_at=clock_timestamp(),end_reason='saved' WHERE learner_id=$1 AND ended_at IS NULL",
    [learner],
  );
  await fixture.pool.query(
    `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
     VALUES($1,$2,900,'correct',$3,'time-bank-v1',repeat('0',64))`,
    [randomUUID(), learner, `fixture:${randomUUID()}`],
  );
}

/** Every layout shift since the page loaded, input or not. */
const shiftProbe = `(() => {
  window.__gameShifts = [];
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        window.__gameShifts.push({ value: entry.value, sources: (entry.sources || []).map((s) => {
          const n = s.node;
          return (n && n.nodeType === 1 ? n.tagName + "." + n.className : String(n && n.nodeName)) + " " + JSON.stringify(s.previousRect) + "->" + JSON.stringify(s.currentRect);
        }).join(" | ") });
    }).observe({ type: "layout-shift", buffered: true });
  } catch {}
})();`;
type Shift = { value: number; sources: string };
const shifts = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __gameShifts: Shift[] }).__gameShifts ?? [],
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
      [...document.querySelectorAll("main *, dialog[open] *, [role=dialog] *")]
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

/** One run: practice → arcade → the market opens → the empty shelf →
 * an unlisted game → Save my time → practice. */
async function run(page: Page, name: string) {
  await reset();
  await page.goto(`${fixture.origin}${practice}`);
  await page.locator(".question").waitFor();
  // Opened from practice, as the market's door does.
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
  await page.locator("[data-arcade-empty]").waitFor();
  await page.getByRole("button", { name: "Open the market" }).click();
  await page.getByRole("timer", { name: /^Time left:/ }).waitFor();
  await settle(page, 700);
  let seen = await steady(page, `${name} arcade`, 0);
  await page.getByText("New games are on their way.").waitFor();
  // The way back to the market, and nothing that would be refused.
  assert.equal(
    await page.locator("[data-arcade-empty] a[href]").count(),
    1,
    `${name}: one way on from the empty shelf`,
  );
  assert.equal(await page.locator("main [data-game-stage]").count(), 0);
  await noOverflow(page, `${name} arcade`);
  await targets(page, "main", `${name} arcade`);
  await page.screenshot({ path: `${shots}/arcade-empty-${name}.png`, ...still });
  seen = await steady(page, `${name} arcade settled`, seen);

  // A game the server doesn't list: not found.
  await page.goto(`${fixture.origin}${arcade}/not-a-game`);
  await page.getByText(/not found|isn.t here|can.t find/i).first().waitFor();
  await page.screenshot({ path: `${shots}/game-not-found-${name}.png`, ...still });

  // Back in the arcade, Save my time ends the session and lands on practice.
  await page.goBack();
  await page.getByRole("heading", { name: "Arcade", level: 1 }).waitFor();
  await page.getByRole("button", { name: "Save my time" }).click();
  await page.waitForURL(`${fixture.origin}${practice}`);
  await page.locator(".question").waitFor();
  const open = (
    await fixture.pool.query(
      "SELECT count(*)::int AS n FROM amp_reward_sessions WHERE learner_id=$1 AND ended_at IS NULL",
      [learner],
    )
  ).rows[0].n as number;
  assert.equal(open, 0, `${name}: the session was saved`);
}

const still = { animations: "disabled", caret: "hide" } as const;
let nextApiAt = 0;
const requestSpacing = Math.ceil(60000 / (GLOBAL_RATE_LIMIT * 0.8));

const errors: string[] = [];
try {
  for (const theme of ["light", "dark"] as const)
    for (const viewport of [
      { width: 320, height: 640 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
    ].filter(
      (viewport) =>
        !argument("widths") ||
        argument("widths")!.split(",").includes(String(viewport.width)),
    )) {
      const name = `${viewport.width}-${theme}`;
      const context = await fixture.context(browser, "paid", {
        viewport,
        colorScheme: theme,
      });
      await context.addInitScript(shiftProbe);
      // Every view is the same learner's credential, and a view takes about
      // three seconds: keep the real limiter on and pace the runs below its
      // one-minute cap, as verify-choice-ui.ts does.
      await context.route("**/api/**", async (route) => {
        const now = Date.now();
        const wait = Math.max(0, nextApiAt - now);
        nextApiAt = Math.max(now, nextApiAt) + requestSpacing;
        if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
        await route.continue();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      page.on("pageerror", (error) =>
        errors.push(`${name}: ${error.message} ${error.stack ?? ""}`),
      );
      page.on("console", (message) => {
        // The not-found address answers 404 by design.
        if (message.type() === "error" && !/404/.test(message.text()))
          errors.push(`${name}: ${message.text()}`);
      });
      await run(page, name).catch(async (error: unknown) => {
        await page.screenshot({ path: `${shots}/failed-${name}.png` }).catch(() => undefined);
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
