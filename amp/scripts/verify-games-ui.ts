/**
 * The arcade and a game in play (features/games), in a real browser against
 * the real app and API (app-shell-fixture.ts) on a test database.
 *
 * Rewards on for the learner's class, points earned: practice at a skill
 * opens the arcade (its history entry records practice, as an in-app link
 * does; a refresh keeps it). The arcade starts a visit, buys one minute of
 * a game and opens it at its own address. The game boots in its sandboxed
 * player and the server's clock counts in the bar. The game's time is then
 * shortened on the server, and a refresh restores the same game with the
 * server's time left; at zero the game pauses under an in-app "Time's up"
 * note, and "Return to practice" lands on the same practice address and its
 * problem. Every screen and state is checked for horizontal overflow and
 * layout shift at 320, 390, 768 and 1280 px in light and dark; screenshots
 * go to `--shots` (default artifacts/games). `--port` moves the web server
 * (the API takes the next port); `--widths 390,1280` narrows the run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium as rawChromium, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startShellFixture } from "./app-shell-fixture";
import { practicePath } from "../src/web/features/spaces/identity";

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

/** A fresh start for each run: nothing open, points enough to open the
 * market and buy a minute, as answers would have paid them. */
async function reset() {
  await fixture.pool.query(
    "UPDATE amp_game_sessions SET ended_at=LEAST(clock_timestamp(),ends_at) WHERE learner_id=$1 AND ended_at IS NULL",
    [learner],
  );
  await fixture.pool.query(
    "UPDATE amp_market_visits SET ended_at=LEAST(clock_timestamp(),ends_at) WHERE learner_id=$1 AND ended_at IS NULL",
    [learner],
  );
  for (let i = 0; i < 25; i++)
    await fixture.pool.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version)
       VALUES($1,$2,1,'correct',$3,'rewards-default-v1')`,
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

/** One run: practice → arcade → a game → time's up → practice. */
async function run(page: Page, name: string) {
  await reset();
  // Every /games/ document (the player, then the game) arrives with the CSP
  // sandbox, so it runs on an opaque origin even if opened directly.
  const gameDocuments: { url: string; csp: string }[] = [];
  page.on("response", (response) => {
    if (
      response.request().resourceType() === "document" &&
      new URL(response.url()).pathname.startsWith("/games/")
    )
      gameDocuments.push({
        url: response.url(),
        csp: response.headers()["content-security-policy"] ?? "",
      });
  });
  await page.goto(`${fixture.origin}${practice}`);
  const question = page.locator(".problem-stage .question");
  await question.waitFor();
  const problem = (await question.textContent())?.trim();
  // Opened from practice, as the market's link does: the arcade's entry
  // records practice, and the refresh shows it survives a full load.
  await page.evaluate((arcade) => {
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
      arcade,
    );
  }, arcade);
  await page.reload();
  await page.getByRole("heading", { name: "Arcade", level: 1 }).waitFor();
  await settle(page);
  let seen = (await shifts(page)).length;
  await noOverflow(page, `${name} arcade before a visit`);
  await targets(page, "main", `${name} arcade before a visit`);
  await page.screenshot({
    path: `${shots}/arcade-closed-${name}.png`,
    fullPage: true,
  });

  // A visit: the market line becomes the visit's clock in the same box.
  const status = page.locator("section[aria-label=Market]");
  const before = await status.boundingBox();
  await page.getByRole("button", { name: "Start a visit" }).click();
  await page.getByRole("timer", { name: /^Market visit:/ }).waitFor();
  await settle(page);
  const after = await status.boundingBox();
  assert.ok(before && after, `${name}: the market line is laid out`);
  assert.ok(
    Math.abs(before.height - after.height) < 0.5 &&
      Math.abs(before.y - after.y) < 0.5,
    `${name}: starting a visit moved the market line ${JSON.stringify(before)} -> ${JSON.stringify(after)}`,
  );
  seen = await steady(page, `${name} a visit starts`, seen);
  await noOverflow(page, `${name} arcade in a visit`);
  await targets(page, "main", `${name} arcade in a visit`);
  await page.screenshot({
    path: `${shots}/arcade-visit-${name}.png`,
    fullPage: true,
  });

  // One minute of Colossus.
  const tile = page.locator("li", {
    has: page.getByRole("heading", { name: "Colossus" }),
  });
  await tile.getByRole("button", { name: "Play" }).click();
  const sheet = page.getByRole("dialog", { name: "Colossus" });
  await sheet.waitFor();
  await settle(page);
  // Down to one minute: the stepper's least.
  const fewer = sheet.getByRole("button", { name: "Decrease minutes" });
  while (await fewer.isEnabled()) await fewer.click();
  await sheet.getByRole("button", { name: "Play 1 minute" }).waitFor();
  await noOverflow(page, `${name} choosing minutes`);
  await targets(page, "[role=dialog]", `${name} choosing minutes`);
  await page.screenshot({ path: `${shots}/arcade-choose-${name}.png` });
  await sheet.getByRole("button", { name: "Play 1 minute" }).click();
  await page.waitForURL(`${fixture.origin}${arcade}/colossus`);

  // The game in its sandboxed player, the server's minute in the bar.
  const timer = page.getByRole("timer", { name: /^Game time:/ });
  await timer.waitFor();
  const frame = page.locator("iframe[title=Colossus]");
  assert.equal(await frame.getAttribute("sandbox"), "allow-scripts");
  const pack = page
    .frameLocator("iframe[title=Colossus]")
    .frameLocator("iframe");
  await pack.locator("canvas").first().waitFor({ timeout: 30000 });
  assert.deepEqual(
    gameDocuments.map(({ url }) => new URL(url).pathname.split("/").at(-1)),
    ["index.html", "pack.html"],
    `${name}: the player and the game were loaded`,
  );
  for (const { url, csp } of gameDocuments)
    assert.ok(
      csp.split("; ").includes("sandbox allow-scripts"),
      `${name}: ${url} has the CSP sandbox (${csp})`,
    );
  // The game plays under it: its canvas keeps drawing, and takes a tap.
  const game = page.frames().find((f) => f.url().endsWith("/pack.html"))!;
  const drawn = () =>
    game.evaluate(() => document.querySelector("canvas")!.toDataURL());
  const first = await drawn();
  await pack.locator("canvas").first().click();
  await settle(page, 1500);
  assert.notEqual(await drawn(), first, `${name}: the game is drawing`);
  const time = (await timer.textContent())?.trim() ?? "";
  assert.match(
    time,
    /^(1:00|0:5\d)$/,
    `${name}: a minute on the clock (${time})`,
  );
  const bar = await page.locator("iframe[title=Colossus]").boundingBox();
  await noOverflow(page, `${name} game`);
  const close = await page
    .getByRole("button", { name: "Close the game" })
    .boundingBox();
  assert.ok(
    close && close.width >= 44 && close.height >= 44,
    `${name}: 44 px close`,
  );
  await page.screenshot({ path: `${shots}/game-${name}.png` });

  // The server ends the minute early; a refresh restores the same game at
  // the server's time, then time's up.
  await fixture.pool.query(
    "UPDATE amp_game_sessions SET ends_at=clock_timestamp()+interval '5 seconds' WHERE learner_id=$1 AND ended_at IS NULL",
    [learner],
  );
  await page.reload();
  await timer.waitFor();
  const left = (await timer.textContent())?.trim() ?? "";
  assert.match(
    left,
    /^0:0[0-5]$/,
    `${name}: the refresh reads the server's time (${left})`,
  );
  const restored = await page.locator("iframe[title=Colossus]").boundingBox();
  assert.ok(
    bar && restored && Math.abs(bar.y - restored.y) < 0.5,
    `${name}: the frame keeps its place`,
  );
  const note = page.getByRole("dialog", { name: "Time’s up" });
  await note.waitFor({ timeout: 15000 });
  await settle(page);
  // The frame stays where it is under the note: nothing moves.
  const under = await page.locator("iframe[title=Colossus]").boundingBox();
  assert.ok(
    restored &&
      under &&
      Math.abs(restored.y - under.y) < 0.5 &&
      Math.abs(restored.height - under.height) < 0.5,
    `${name}: time's up moved the game`,
  );
  await noOverflow(page, `${name} time's up`);
  await targets(page, "[role=dialog]", `${name} time's up`);
  // The visit still has time: the arcade is offered as well.
  await note.getByRole("button", { name: "Return to the arcade" }).waitFor();
  await page.screenshot({ path: `${shots}/time-up-${name}.png` });

  await note.getByRole("button", { name: "Return to practice" }).click();
  await page.waitForURL(`${fixture.origin}${practice}`);
  await question.waitFor();
  assert.equal(
    (await question.textContent())?.trim(),
    problem,
    `${name}: practice is where it was left`,
  );
}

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
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      page.on("pageerror", (error) => {
        // The fixture's own init scripts (they choose the learner in
        // storage) run in every frame, the games' sandboxed frames too,
        // where storage is out of reach. Not the app's error.
        if (
          /lacks the 'allow-same-origin' flag/.test(error.message) &&
          /^\s*at <anonymous>:\d+:\d+\s*$/m.test(error.stack ?? "")
        )
          return;
        errors.push(`${name}: ${error.message} ${error.stack ?? ""}`);
      });
      page.on("console", (message) => {
        if (message.type() !== "error") return;
        // A game frame has an opaque origin, so its storage is out of reach;
        // the games guard it, log it and keep a best score in memory.
        if (
          message.location().url.includes("/games/") &&
          /lacks the 'allow-same-origin' flag/.test(message.text())
        )
          return;
        errors.push(`${name}: ${message.text()}`);
      });
      await run(page, name);
      await context.close();
      console.log(`ok ${name}`);
    }
  assert.deepEqual(errors, [], "no page errors");
  console.log(`games UI verified; screenshots in ${shots}`);
} finally {
  await browser.close();
  await fixture.close();
}
