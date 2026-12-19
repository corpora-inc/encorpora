/**
 * The avatar studio (features/avatar, docs/avatar.md), in a real browser
 * against the real app and API (app-shell-fixture.ts) on a test database.
 *
 * Rewards on for the learner's class, time in the bank, the studio opened
 * from practice. The avatar draws (its canvas holds a real picture, not a
 * blank or one flat colour). The market opens; a top is tried on, bought
 * and worn; glasses are worn from the free items; a refresh keeps both, and
 * back and forward move between the slots. Then the bank runs out in the
 * studio: "Time's up" returns to the same practice address and its problem.
 * A press on Buy while the purchase is on its way buys once. After the
 * last item on a shelf is tried on, the whole stage is still on screen, and
 * on a phone of 390x844 or taller two full rows of the shelf show under it. Every
 * state is checked for horizontal overflow, small targets and layout shift
 * at 320, 390, 768 and 1280 px in light and dark. Screenshots go to
 * `--shots` (default artifacts/avatar), as the screen shows them: the studio
 * fits the window, and a full-page capture would resize it, moving what it
 * measures; `--widths 390,1280` narrows the run; `--look bloom` draws the
 * avatar in another look (src/avatar/registry.ts, `#avatar-look=`).
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium as rawChromium, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startShellFixture } from "./app-shell-fixture";
import { practicePath } from "../src/web/features/spaces/identity";
import { timeLimit } from "./lib/time-limit";

timeLimit("avatar studio", 20);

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

/** Each run starts with no session open, nothing bought or worn, and
 * time enough to open the market and buy a top. */
async function reset() {
  await fixture.pool.query(
    "UPDATE amp_reward_sessions SET charged=0,ended_at=clock_timestamp(),end_reason='saved' WHERE learner_id=$1 AND ended_at IS NULL",
    [learner],
  );
  await fixture.pool.query("DELETE FROM amp_reward_equipped WHERE learner_id=$1", [learner]);
  await fixture.pool.query("DELETE FROM amp_reward_inventory WHERE learner_id=$1", [learner]);
  await fixture.pool.query(
    `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
     VALUES($1,$2,1500,'correct',$3,'time-bank-v1',repeat('0',64))`,
    [randomUUID(), learner, `fixture:${randomUUID()}`],
  );
}
const purchases = async () =>
  Number(
    (
      await fixture.pool.query(
        "SELECT count(*)::int AS n FROM amp_reward_ledger WHERE learner_id=$1 AND reason='purchase'",
        [learner],
      )
    ).rows[0].n,
  );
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
        // A row that scrolls sideways (the colours, the kinds) holds its
        // overflow inside itself.
        .filter((node) => {
          for (let up = node.parentElement; up; up = up.parentElement) {
            const x = getComputedStyle(up).overflowX;
            if (x === "auto" || x === "scroll") return false;
          }
          return true;
        })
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
/** The whole stage is on screen: a reaction plays where it is seen. */
async function stageInView(page: Page, label: string) {
  const box = await page.locator("[data-studio-stage]").boundingBox();
  const { width, height } = page.viewportSize()!;
  assert.ok(box, `${label}: the stage is there`);
  assert.ok(
    box.y >= -0.5 && box.x >= -0.5 && box.y + box.height <= height + 0.5 && box.x + box.width <= width + 0.5,
    `${label}: the stage is out of view (${Math.round(box.y)} to ${Math.round(box.y + box.height)} of ${height})`,
  );
}
/** Try on the last item on the shelf (the page scrolls to it): the stage
 * is still in full view. */
async function lastTileKeepsStage(page: Page, label: string) {
  // After a move between slots, the route's own scroll to the top first.
  await settle(page);
  const last = page.locator("main ul[aria-label] > li").last().getByRole("button");
  await last.click();
  await settle(page, 300);
  await stageInView(page, label);
  // On a phone the shelf scrolls under the pinned dock: at least two full
  // rows of items show there (a common phone, 390x844, and taller), the
  // avatar still in view above them.
  const rows = await page.evaluate(() => {
    if (innerWidth >= 700 || innerHeight < 800) return { count: 2, seen: "" };
    const nav = document.querySelector("nav[aria-label='Kinds of items']")!.getBoundingClientRect();
    const tops = new Set<number>();
    const all: string[] = [];
    for (const li of document.querySelectorAll("main ul[aria-label] > li")) {
      const r = li.getBoundingClientRect();
      all.push(`${Math.round(r.top)}-${Math.round(r.bottom)}`);
      if (r.top >= nav.bottom - 0.5 && r.bottom <= innerHeight + 0.5) tops.add(Math.round(r.top));
    }
    return { count: tops.size, seen: `kinds end at ${Math.round(nav.bottom)}, tiles ${[...new Set(all)].join(" ")}` };
  });
  assert.ok(rows.count >= 2, `${label}: ${rows.count} full row(s) of the shelf show under the stage (${rows.seen})`);
}
const settle = (page: Page, ms = 450) => page.waitForTimeout(ms);
/** The address, whatever `--look` put after the `#`. */
const at = (path: string) => (url: URL) => url.href.split("#")[0] === `${fixture.origin}${path}`;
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
  // By its element: the closed visit's overlay hides the screen from the
  // accessibility tree as soon as it opens.
  await page.locator("main h1", { hasText: "Studio" }).waitFor();
  const colours = await drawn(page, `${name} studio`);
  let seen = await steady(page, `${name} the studio paints`, 0);
  await noOverflow(page, `${name} studio before the market opens`);
  await targets(page, "main", `${name} studio before the market opens`);
  await page.screenshot({ path: `${shots}/studio-closed-${name}.png` });

  // No visit open: an overlay says so, with the one step that works. The
  // market opens: the bar's end counts the time left, beside "Earn more",
  // in the box it held unseen.
  const closed = page.getByRole("dialog", { name: "Market" });
  await closed.waitFor();
  const bar = page.locator("header[data-app-bar]");
  const backBefore = await bar.locator("[data-market-back]").boundingBox();
  await closed.getByRole("button", { name: "Open the market" }).click();
  await bar.getByRole("timer", { name: /^Time left:/ }).waitFor();
  await bar.getByRole("button", { name: "Earn more" }).waitFor();
  await closed.waitFor({ state: "detached" });
  const backAfter = await bar.locator("[data-market-back]").boundingBox();
  assert.ok(
    backBefore && backAfter &&
      Math.abs(backBefore.x - backAfter.x) < 0.5 &&
      Math.abs(backBefore.width - backAfter.width) < 0.5,
    `${name}: the way back holds its place as the market opens`,
  );
  assert.equal(
    await page.locator("main [role=timer], main [data-market-bar]").count(),
    0,
    `${name}: nothing of the bar's end in the studio's own content`,
  );
  assert.doesNotMatch(
    (await bar.textContent()) ?? "",
    /Sign out/,
    `${name}: no Sign out in the studio's bar`,
  );
  await settle(page);
  seen = await steady(page, `${name} the market opens`, seen);

  // Try on a top: free, and the step is the price.
  const stripes = page.getByRole("button", { name: /Stripes/ });
  await stripes.click();
  const buyButton = action(page).getByRole("button", { name: /^Buy for [\d,]+ points$/ });
  await buyButton.waitFor();
  assert.equal(await stripes.getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: "Undo try-on" }).waitFor();
  await settle(page, 800);
  seen = await steady(page, `${name} trying on`, seen);
  await noOverflow(page, `${name} trying on`);
  await targets(page, "main", `${name} trying on`);
  await page.screenshot({ path: `${shots}/studio-try-${name}.png` });

  await lastTileKeepsStage(page, `${name} the last top`);
  await stripes.click();
  await buyButton.waitFor();

  // Buy it, pressed twice: the server takes its price once and the top
  // goes on.
  const bought = await purchases();
  await buyButton.click();
  await buyButton.click({ timeout: 1000 }).catch(() => undefined);
  await action(page).getByText("Wearing now").waitFor();
  assert.equal((await equipped()).top, "top-stripes", `${name}: the top is worn`);
  assert.equal(await purchases(), bought + 1, `${name}: bought once`);
  await page.getByRole("button", { name: "Undo try-on" }).waitFor({ state: "detached" });
  await settle(page, 1400);
  seen = await steady(page, `${name} buying`, seen);
  await page.screenshot({ path: `${shots}/studio-bought-${name}.png` });

  // Free glasses, from the extras.
  await page.getByRole("link", { name: "Extras" }).click();
  await page.waitForURL(at(studio("accessory")));
  await lastTileKeepsStage(page, `${name} the last extra`);
  await page.getByRole("button", { name: /Round glasses/ }).click();
  await stageInView(page, `${name} round glasses`);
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
  assert.ok(page.url().split("#")[0]!.endsWith(studio("accessory")), `${name}: the slot survives a refresh`);
  await drawn(page, `${name} after a refresh`);
  await page.screenshot({ path: `${shots}/studio-worn-${name}.png` });
  await page.goBack();
  await page.waitForURL(at(studio("top")));
  await action(page).getByText("Wearing now").waitFor();
  await page.goForward();
  await page.waitForURL(at(studio("accessory")));

  // The bank runs out in the studio: all but a second of it spent (four
  // seconds at a quarter a second), then time's up, back to practice.
  // Under the learner's row lock, as the server writes, so a check-in in
  // flight can't write over it.
  const client = await fixture.pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT 1 FROM amp_learners WHERE id=$1 FOR UPDATE", [learner]);
    await client.query(
      `UPDATE amp_reward_sessions SET charged=(SELECT sum(amount) FROM amp_reward_ledger WHERE learner_id=$1)-1
       WHERE learner_id=$1 AND ended_at IS NULL`,
      [learner],
    );
    await client.query("COMMIT");
  } finally {
    client.release();
  }
  await page.reload();
  const note = page.getByRole("dialog", { name: "Time’s up" });
  await note.waitFor({ timeout: 20000 });
  await settle(page);
  await noOverflow(page, `${name} time's up`);
  await targets(page, "[role=dialog]", `${name} time's up`);
  await page.screenshot({ path: `${shots}/studio-time-up-${name}.png` });
  await note.getByRole("button", { name: "Return to practice" }).click();
  await page.waitForURL(at(practice));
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
      const look = argument("look");
      if (look)
        await context.addInitScript((id) => {
          if (!location.hash.includes("avatar-look"))
            history.replaceState(history.state, "", `${location.href.split("#")[0]}#avatar-look=${id}`);
        }, look);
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
// Every case passed (a failure above has already thrown): leave now, whatever
// handle a close left open, as the other fixture checks do.
process.exit(0);
