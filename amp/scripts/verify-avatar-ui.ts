/**
 * The avatar studio (features/avatar, docs/avatar.md), in a real browser
 * against the real app and API (app-shell-fixture.ts) on a test database.
 *
 * Rewards on for the learner's class, points earned, the studio opened
 * from practice. The avatar draws (its canvas holds a real picture, not a
 * blank or one flat colour). A visit starts; a top is tried on, bought and
 * worn; glasses are worn from the free items; a refresh keeps both, and
 * back and forward move between the slots. The server then ends the visit:
 * "Time's up" returns to the same practice address and its problem. Every
 * state is checked for horizontal overflow, small targets and layout shift
 * at 320, 390, 768 and 1280 px in light and dark. Screenshots go to
 * `--shots` (default artifacts/avatar); `--widths 390,1280` narrows the run.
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
const shots = argument("shots") ?? "artifacts/avatar";
await mkdir(shots, { recursive: true });
process.env.AMP_REWARDS = "all";
const fixture = await startShellFixture({
  webPort: Number(argument("port") ?? 4988),
  production: process.argv.includes("--production"),
});
// Headless Chrome draws WebGL in software here, as a machine without a GPU.
const browser = await secureChromium(rawChromium).launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const learner = fixture.paid.jordan.id;
const practice = practicePath(learner);
const studio = (slot: string) => `/learners/${learner}/studio/${slot}`;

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

/** Each run starts with no visit, nothing bought or worn, and points
 * enough to open the market and buy a top. */
async function reset() {
  for (const table of ["amp_game_sessions", "amp_market_visits"])
    await fixture.pool.query(
      `UPDATE ${table} SET ended_at=LEAST(clock_timestamp(),ends_at) WHERE learner_id=$1 AND ended_at IS NULL`,
      [learner],
    );
  await fixture.pool.query("DELETE FROM amp_reward_equipped WHERE learner_id=$1", [learner]);
  await fixture.pool.query("DELETE FROM amp_reward_inventory WHERE learner_id=$1", [learner]);
  for (let i = 0; i < 25; i++)
    await fixture.pool.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version)
       VALUES($1,$2,1,'correct',$3,'rewards-default-v1')`,
      [randomUUID(), learner, `fixture:${randomUUID()}`],
    );
}
const equipped = async () =>
  Object.fromEntries(
    (
      await fixture.pool.query<{ slot: string; item_id: string }>(
        "SELECT slot,item_id FROM amp_reward_equipped WHERE learner_id=$1",
        [learner],
      )
    ).rows.map((row) => [row.slot, row.item_id]),
  );

const shiftProbe = `(() => {
  window.__shifts = [];
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        window.__shifts.push({ value: entry.value, sources: (entry.sources || []).map((s) => {
          const n = s.node;
          return (n && n.nodeType === 1 ? n.tagName + "." + n.className : String(n && n.nodeName)) + " " + JSON.stringify(s.previousRect) + "->" + JSON.stringify(s.currentRect);
        }).join(" | ") });
    }).observe({ type: "layout-shift", buffered: true });
  } catch {}
})();`;
type Shift = { value: number; sources: string };
const shifts = (page: Page) =>
  page.evaluate(() => (window as unknown as { __shifts: Shift[] }).__shifts ?? []);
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
  assert.ok(width <= page.viewportSize()!.width + 1, `${label}: page is ${width}px wide`);
  const outside = await page.evaluate(
    () =>
      [...document.querySelectorAll("main *, [role=dialog] *")]
        .filter((node) => !node.closest("[role=group]"))
        .map((node) => node.getBoundingClientRect())
        .filter((box) => box.width > 0 && (box.left < -0.5 || box.right > innerWidth + 0.5)).length,
  );
  assert.equal(outside, 0, `${label}: something reaches past the screen`);
}
async function targets(page: Page, scope: string, label: string) {
  const small = await page.evaluate(
    (scope) =>
      [...document.querySelectorAll(`${scope} button, ${scope} a[href]`)]
        .map((node) => ({
          text: (node.getAttribute("aria-label") || node.textContent || "").trim(),
          box: node.getBoundingClientRect(),
        }))
        .filter(({ box }) => box.width > 0 && (box.width < 44 || box.height < 44))
        .map(({ text, box }) => `${text} ${box.width}x${box.height}`),
    scope,
  );
  assert.deepEqual(small, [], `${label}: small targets`);
}
/** The stage's canvas holds a picture: many colours, not a blank. */
async function drawn(page: Page, label: string) {
  await page.locator("main canvas[data-avatar]").scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () => document.querySelector<HTMLCanvasElement>("main canvas[data-avatar]")?.dataset.avatar === "3d",
    null,
    { timeout: 60000 },
  );
  await page.waitForTimeout(1200);
  const colours = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("main canvas[data-avatar]")!;
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    const seen = new Set<number>();
    for (let i = 0; i < data.length; i += 4 * 37)
      seen.add((data[i]! >> 3) * 1024 + (data[i + 1]! >> 3) * 32 + (data[i + 2]! >> 3));
    return seen.size;
  });
  assert.ok(colours > 60, `${label}: the avatar is drawn (${colours} colours)`);
  return colours;
}
const settle = (page: Page, ms = 450) => page.waitForTimeout(ms);
const action = (page: Page) => page.locator("[data-studio-action]");

async function run(page: Page, name: string) {
  await reset();
  await page.goto(`${fixture.origin}${practice}`);
  const question = page.locator(".problem-stage .question");
  await question.waitFor();
  const problem = (await question.textContent())?.trim();
  // Opened from practice, as the market's link does.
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
  }, studio("top"));
  await page.reload();
  await page.getByRole("heading", { name: "Studio", level: 1 }).waitFor();
  const colours = await drawn(page, `${name} studio`);
  let seen = await steady(page, `${name} the studio paints`, 0);
  await noOverflow(page, `${name} studio before a visit`);
  await targets(page, "main", `${name} studio before a visit`);
  await page.screenshot({ path: `${shots}/studio-closed-${name}.png`, fullPage: true });

  // A visit: the market line becomes its clock in the same box.
  await page.getByRole("button", { name: "Start a visit" }).click();
  await page.getByRole("timer", { name: /^Market visit:/ }).waitFor();
  await settle(page);
  seen = await steady(page, `${name} a visit starts`, seen);

  // Try on a top: free, and the step is the price.
  const stripes = page.getByRole("button", { name: /Stripes/ });
  await stripes.click();
  const buyButton = action(page).getByRole("button", { name: /^Buy for \d+ points$/ });
  await buyButton.waitFor();
  assert.equal(await stripes.getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: "Back to your look" }).waitFor();
  await settle(page, 800);
  seen = await steady(page, `${name} trying on`, seen);
  await noOverflow(page, `${name} trying on`);
  await targets(page, "main", `${name} trying on`);
  await page.screenshot({ path: `${shots}/studio-try-${name}.png`, fullPage: true });

  // Buy it: the server takes the points and the top goes on.
  await buyButton.click();
  await action(page).getByText("Wearing now").waitFor();
  assert.equal((await equipped()).top, "top-stripes", `${name}: the top is worn`);
  await page.getByRole("button", { name: "Back to your look" }).waitFor({ state: "detached" });
  await settle(page, 1400);
  seen = await steady(page, `${name} buying`, seen);
  await page.screenshot({ path: `${shots}/studio-bought-${name}.png`, fullPage: true });

  // Free glasses, from the extras.
  await page.getByRole("link", { name: "Extras" }).click();
  await page.waitForURL(`${fixture.origin}${studio("accessory")}`);
  await page.getByRole("button", { name: /Round glasses/ }).click();
  await action(page).getByRole("button", { name: "Wear it" }).click();
  await action(page).getByRole("button", { name: "Take it off" }).waitFor();
  const worn = await equipped();
  assert.ok(worn.accessory?.startsWith("accessory-glasses-round"), `${name}: glasses worn`);
  await settle(page, 1400);
  seen = await steady(page, `${name} wearing`, seen);
  await noOverflow(page, `${name} wearing`);
  await targets(page, "main", `${name} wearing`);

  // A refresh keeps the slot and what is worn; back and forward move
  // between slots.
  await page.reload();
  await page.getByRole("heading", { name: "Studio", level: 1 }).waitFor();
  await action(page).getByRole("button", { name: "Take it off" }).waitFor();
  assert.ok(page.url().endsWith(studio("accessory")), `${name}: the slot survives a refresh`);
  await drawn(page, `${name} after a refresh`);
  await page.screenshot({ path: `${shots}/studio-worn-${name}.png`, fullPage: true });
  await page.goBack();
  await page.waitForURL(`${fixture.origin}${studio("top")}`);
  await action(page).getByText("Wearing now").waitFor();
  await page.goForward();
  await page.waitForURL(`${fixture.origin}${studio("accessory")}`);

  // The server ends the visit: time's up, back to practice.
  await fixture.pool.query(
    "UPDATE amp_market_visits SET ends_at=clock_timestamp()+interval '3 seconds' WHERE learner_id=$1 AND ended_at IS NULL",
    [learner],
  );
  await page.reload();
  const note = page.getByRole("dialog", { name: "Time’s up" });
  await note.waitFor({ timeout: 20000 });
  await settle(page);
  await noOverflow(page, `${name} time's up`);
  await targets(page, "[role=dialog]", `${name} time's up`);
  await page.screenshot({ path: `${shots}/studio-time-up-${name}.png` });
  await note.getByRole("button", { name: "Return to practice" }).click();
  await page.waitForURL(`${fixture.origin}${practice}`);
  await question.waitFor();
  assert.equal((await question.textContent())?.trim(), problem, `${name}: practice is where it was left`);
  return colours;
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
        !argument("widths") || argument("widths")!.split(",").includes(String(viewport.width)),
    )) {
      const name = `${viewport.width}-${theme}`;
      const context = await fixture.context(browser, "paid", { viewport, colorScheme: theme });
      await context.addInitScript(shiftProbe);
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      page.on("pageerror", (error) => errors.push(`${name}: ${error.message} ${error.stack ?? ""}`));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`${name}: ${message.text()}`);
      });
      const colours = await run(page, name).catch(async (error) => {
        await page.screenshot({ path: `${shots}/failed-${name}.png`, fullPage: true });
        throw error;
      });
      const stats = await page.evaluate(() =>
        (window as unknown as { __ampAvatar?: () => unknown }).__ampAvatar?.(),
      );
      await context.close();
      console.log(`ok ${name} (${colours} colours) ${JSON.stringify(stats ?? null)}`);
    }
  assert.deepEqual(errors, [], "no page errors");
  console.log(`avatar studio verified; screenshots in ${shots}`);
} finally {
  await browser.close();
  await fixture.close();
}
