/**
 * Practice's badge and the market's time bank (features/market), in a real
 * browser against the real app and API (app-shell-fixture.ts) on a test
 * database.
 *
 * Rewards on for the learner's family class, practice held to one skill
 * (its address names the skill): the badge is in the bar from the first
 * frame and agrees with the server's bank after a wrong answer (nothing)
 * and after right ones (+60 each); when the bank reaches the entry minimum
 * the badge becomes the way in. It opens a session and lands on the hub;
 * browser Back returns to practice, and the hub says on its way out that
 * the learner is not there: the session stays open and spends nothing, and
 * the badge goes back in to the same session, under the minimum or not.
 * Hub → studio → hub → arcade (its shelf empty, said kindly), the time
 * left and "Earn more" at the app bar's end, in the same box on each, with
 * no Sign out beside them and nothing of them in the screen's own content;
 * a refresh restores the screen and the same session; "Earn more" ends it,
 * keeps the exact rest, and returns to the same practice address and
 * problem. A second session runs the bank out on the hub: "Time's up",
 * kindly, returns to the same problem too. Then, on each of the hub, the
 * studio and the arcade, the bar's end in each state the server can say
 * (counting, paused, the last round, free, no visit open): the button holds
 * one box through all of them, on the bar's one row.
 *
 * Rewards off for the class: practice has no badge, asks for no rewards,
 * loads none of the market's code and its practice-state is as before.
 * With `--off-shots <dir>`, only that: practice with rewards off on one
 * fixed problem, screenshot and DOM written to the directory, so a run on
 * the base commit and one here can be compared (`--compare-off <dir>`).
 *
 * Every balance the badge can draw, one digit to its widest abbreviation,
 * fits inside it, and the badge keeps one box for all of them.
 *
 * Every screen and state is checked for horizontal overflow, 44 px targets
 * and layout shift at 320, 390, 768 and 1280 px, in Colorful and in Calm
 * light and dark (lib/fixture-look.ts). Screenshots go to `--shots`
 * (default artifacts/practice-loop). `--port` moves the web server (the API
 * takes the next port); `--widths 390,1280` narrows the run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium as rawChromium, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startShellFixture } from "./app-shell-fixture";
import { lookThemes, wearLook, assertLookOnScreen } from "./lib/fixture-look";
import { generateProblem } from "../src/math/engine";
import { practicePath } from "../src/web/features/spaces/identity";
import { timeLimit } from "./lib/time-limit";

timeLimit("practice loop", 20);

const argument = (key: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const shots = argument("shots") ?? "artifacts/practice-loop";
const offOnly = argument("off-shots");
const compareOff = argument("compare-off");
await mkdir(offOnly ?? shots, { recursive: true });
// The fixture's API reads it: rewards offered to every class and family.
process.env.AMP_REWARDS = "all";
const fixture = await startShellFixture({
  webPort: Number(argument("port") ?? 4996),
  production: process.argv.includes("--production"),
});
const browser = await secureChromium(rawChromium).launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const learner = fixture.paid.jordan.id;
/** Practice held to one skill whose problems are typed numbers: the
 * address a learner opens from a skill, which a visit must return to. */
const SKILL = "multiply-tens";
const practice = practicePath(learner, { skill: SKILL });
const market = `/learners/${learner}/market`;
/** The default policy's numbers (src/rewards/variables.ts). */
const ENTRY = 600;
const PER_ANSWER = 60;

const { class_id: classId } = (
  await fixture.pool.query<{ class_id: string }>(
    "SELECT class_id FROM amp_families WHERE account_id=$1",
    [fixture.paid.account],
  )
).rows[0]!;
async function rewardsSwitch(enabled: boolean) {
  await fixture.pool.query(
    `INSERT INTO amp_reward_class_settings(class_id,enabled) VALUES($1,$2)
     ON CONFLICT (class_id) DO UPDATE SET enabled=$2`,
    [classId, enabled],
  );
}
/** The bank as the server shows it: the ledger less an open session's
 * charge. */
const balance = async () =>
  Number(
    (
      await fixture.pool.query(
        `SELECT COALESCE((SELECT sum(amount) FROM amp_reward_ledger WHERE learner_id=$1),0)::int
           -COALESCE((SELECT floor(charged) FROM amp_reward_sessions WHERE learner_id=$1 AND ended_at IS NULL),0)::int AS b`,
        [learner],
      )
    ).rows[0].b,
  );
const sessions = async (open = false) =>
  Number(
    (
      await fixture.pool.query(
        `SELECT count(*)::int AS n FROM amp_reward_sessions WHERE learner_id=$1${open ? " AND ended_at IS NULL" : ""}`,
        [learner],
      )
    ).rows[0].n,
  );

/** The learner's bank set to `target` with one ledger row: earned to rise,
 * spent to fall (the ledger is append-only), under the converted rows'
 * terms. */
async function setBalance(target: number) {
  const change = target - (await balance());
  if (change === 0) return;
  await fixture.pool.query(
    `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
     VALUES($1,$2,$3,$4,$5,'time-bank-v1',repeat('0',64))`,
    [
      randomUUID(),
      learner,
      change,
      change > 0 ? "correct" : "purchase",
      `fixture:${randomUUID()}`,
    ],
  );
}

/** Sets the open session's charge, holding the learner's row lock as the
 * server's requests do. */
async function spend(charged: number) {
  const client = await fixture.pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT 1 FROM amp_learners WHERE id=$1 FOR UPDATE", [
      learner,
    ]);
    const { rowCount } = await client.query(
      "UPDATE amp_reward_sessions SET charged=$2 WHERE learner_id=$1 AND ended_at IS NULL",
      [learner, charged],
    );
    await client.query("COMMIT");
    assert.equal(rowCount, 1, "one session open to spend from");
  } finally {
    client.release();
  }
}

/** A fresh start: no session open, and `seconds` in the bank. */
async function reset(seconds: number) {
  await fixture.pool.query(
    "UPDATE amp_reward_sessions SET charged=0,ended_at=clock_timestamp(),end_reason='saved' WHERE learner_id=$1 AND ended_at IS NULL",
    [learner],
  );
  await setBalance(seconds);
}

/** Every layout shift since the page loaded, input or not. */
const shiftProbe = `(() => {
  window.__loopShifts = [];
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        window.__loopShifts.push({ value: entry.value, sources: (entry.sources || []).map((s) => {
          const n = s.node;
          const what = n && n.nodeType === 1 ? n.tagName + "." + n.className : n && n.nodeType === 3 ? "text in " + (n.parentElement && n.parentElement.tagName + "." + n.parentElement.className) + " " + JSON.stringify((n.textContent || "").slice(0, 40)) : String(n && n.nodeName);
          return what + " " + JSON.stringify(s.previousRect) + "->" + JSON.stringify(s.currentRect);
        }).join(" | ") });
    }).observe({ type: "layout-shift", buffered: true });
  } catch {}
})();`;
type Shift = { value: number; sources: string };
const shifts = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __loopShifts: Shift[] }).__loopShifts ?? [],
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
          "main *, [data-app-bar] *, dialog[open] *, [role=dialog] *",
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
/** Every button and link in `scope` is at least 44 px each way. */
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
/** At the top of the page nothing on it starts under the fixed app bar. */
async function underTheBar(page: Page, label: string) {
  const covered = await page.evaluate(() => {
    window.scrollTo(0, 0);
    const bar = document
      .querySelector("[data-app-bar]")!
      .getBoundingClientRect();
    return [...document.querySelectorAll("main *")]
      .map((node) => ({ node, box: node.getBoundingClientRect() }))
      .filter(
        ({ box }) =>
          box.width > 0 && box.height > 0 && box.top < bar.bottom - 0.5,
      )
      .map(({ node, box }) => `${node.tagName}.${node.className} ${box.top}`);
  });
  assert.deepEqual(covered, [], `${label}: content under the bar`);
}
const still = { animations: "disabled", caret: "hide" } as const;

const badge = (page: Page) => page.locator("[data-rewards-badge]");
const shownProblem = (page: Page) =>
  page.locator(".problem-content").getAttribute("data-problem-id");
/** The badge's number, as drawn. */
const badgeNumber = async (page: Page) =>
  Number(
    ((await badge(page).locator("[class*=number]").textContent()) ?? "")
      .replace(/,/g, "")
      .trim(),
  );
/** The badge agrees with the server's ledger (it reads again after each
 * answer; the number is the server's). */
async function agrees(page: Page, label: string) {
  const expected = await balance();
  await page
    .waitForFunction(
      (n) =>
        document
          .querySelector("[data-rewards-badge] [class*=number]")
          ?.textContent?.replace(/,/g, "")
          .trim() === String(n),
      expected,
      { timeout: 8000 },
    )
    .catch(() => undefined);
  assert.equal(await badgeNumber(page), expected, `${label}: badge = server`);
}

/** Answers the problem on screen, right or wrong, as a child would: after
 * the pace floor (2 s), typed, then Check. */
async function answer(page: Page, right: boolean) {
  const id = await shownProblem(page);
  const stored = (
    await fixture.pool.query("SELECT content FROM amp_instances WHERE id=$1", [
      id,
    ])
  ).rows[0].content as { answer: string };
  await page.waitForTimeout(2300);
  const compact = page.locator(".compact-answer-action");
  if (await compact.isVisible()) await compact.click();
  await page
    .locator("#answer:visible")
    .fill(right ? stored.answer : `${stored.answer}9`);
  await page.locator("#answer:visible").press("Enter");
  await page.locator(".feedback").waitFor();
}
async function next(page: Page) {
  await page.locator(".next-action").click();
  await page.locator(".feedback").waitFor({ state: "detached" });
  await page.locator(".question").waitFor();
}

/** The market's end of the app bar: its box on this screen. */
const statusBox = (page: Page) =>
  page.locator("header[data-app-bar] [data-market-bar]").boundingBox();
/** The way back to practice, at the bar's end. */
const backButton = (page: Page) =>
  page.locator("header[data-app-bar] [data-market-back]");

/** A screen of the market: the time and the way back are the bar's end,
 * on its one row, with no Sign out and no family icon beside them;
 * nothing of them is in the screen's own content. */
async function marketBar(page: Page, label: string) {
  const found = await page.evaluate(() => {
    const bar = document.querySelector("header[data-app-bar]")!;
    const main = document.querySelector("main")!;
    const end = bar.querySelector("[data-market-bar]");
    const back = bar.querySelector("[data-market-back]");
    return {
      frame: bar.getAttribute("data-bar"),
      ends: bar.querySelectorAll("[data-market-bar]").length,
      signOut: /Sign out/.test(bar.textContent ?? ""),
      ways: bar.querySelectorAll(
        "[data-session-sign-out], [data-handed-home], [data-session-mark]",
      ).length,
      inMain: main.querySelectorAll(
        "[data-market-bar], [data-market-back], [role=timer], [data-session-status]",
      ).length,
      height: bar.getBoundingClientRect().height,
      top: getComputedStyle(bar).paddingTop,
      endRow: end
        ? [end.getBoundingClientRect().top, end.getBoundingClientRect().bottom]
        : null,
      barRow: [
        bar.getBoundingClientRect().top,
        bar.getBoundingClientRect().bottom,
      ],
      // The logo's mark and words, and a shown name, end at least 8 px
      // before the market's end begins.
      crowded: end
        ? [
            ...bar.querySelectorAll("[data-navigation-trigger] > *"),
            bar.querySelector("[data-place-name] [data-shown]"),
          ]
            .filter((node): node is Element => !!node)
            .filter((node) => getComputedStyle(node).visibility !== "hidden")
            .some((node) => {
              const range = document.createRange();
              range.selectNodeContents(node);
              const right = Math.max(
                node.getBoundingClientRect().right *
                  Number(node.tagName.toLowerCase() === "svg"),
                range.getBoundingClientRect().right,
              );
              return right + 8 > end.getBoundingClientRect().left + 0.5;
            })
        : null,
      wraps: back
        ? back.getBoundingClientRect().height > 44.5 ||
          (back as HTMLElement).scrollWidth > (back as HTMLElement).clientWidth
        : null,
    };
  });
  assert.equal(found.frame, "market", `${label}: the market's bar`);
  assert.equal(found.ends, 1, `${label}: one end of the market in the bar`);
  assert.equal(found.signOut, false, `${label}: no Sign out in the bar`);
  assert.equal(found.ways, 0, `${label}: no other way out in the bar`);
  assert.equal(found.inMain, 0, `${label}: nothing of it in the screen`);
  assert.equal(
    found.height - parseFloat(found.top),
    56,
    `${label}: the bar is one row`,
  );
  assert.ok(
    found.endRow &&
      found.endRow[0]! >= found.barRow[0]! - 0.5 &&
      found.endRow[1]! <= found.barRow[1]! + 0.5,
    `${label}: the market's end sits inside the bar ${JSON.stringify(found)}`,
  );
  assert.equal(found.wraps, false, `${label}: the button's words never wrap`);
  assert.equal(found.crowded, false, `${label}: nothing runs into it`);
  await targets(page, "[data-app-bar]", `${label} bar`);
}
const timeLeft = (page: Page) =>
  page.getByRole("timer", { name: /^Time left:/ });

async function run(page: Page, name: string) {
  await reset(ENTRY - 2 * PER_ANSWER);
  const before = await sessions();
  await page.goto(`${fixture.origin}${practice}`);
  await page.locator(".question").waitFor();
  await badge(page).waitFor();
  await settle(page);
  let seen = await steady(page, `${name} practice opens`, 0);
  assert.equal(await badge(page).getAttribute("data-state"), "progress");
  assert.equal(
    await page.evaluate(() =>
      document.documentElement.hasAttribute("data-rewards-points"),
    ),
    true,
  );
  await agrees(page, `${name} first paint`);
  // One count of points: Colorful's own chip steps aside.
  assert.equal(
    await page.evaluate(
      () =>
        [...document.querySelectorAll("[class*=chip]")].filter(
          (node) =>
            getComputedStyle(node).display !== "none" &&
            (node as HTMLElement).offsetWidth > 0 &&
            /Celebration/.test(node.className),
        ).length,
    ),
    0,
    `${name}: Colorful's chip is not shown beside the badge`,
  );
  await noOverflow(page, `${name} practice`);
  await targets(page, "[data-app-bar]", `${name} practice bar`);
  await page.screenshot({ path: `${shots}/practice-${name}.png`, ...still });

  // A wrong answer earns nothing: the badge still says the server's number.
  // Each verdict's window (the badge's tick, its read again, the ring, the
  // way in arriving) moves nothing; typing an answer is practice's own.
  const box = await badge(page).boundingBox();
  await answer(page, false);
  seen = (await shifts(page)).length;
  await settle(page, 800);
  await agrees(page, `${name} wrong answer`);
  seen = await steady(page, `${name} a wrong answer's verdict`, seen);
  await next(page);
  // Right: a minute in the bank, the badge ticks "+60".
  await answer(page, true);
  seen = (await shifts(page)).length;
  await agrees(page, `${name} right answer`);
  await page
    .locator("[data-rewards-badge] [class*=gain]")
    .filter({ hasText: `+${PER_ANSWER}` })
    .waitFor({ state: "attached", timeout: 4000 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${shots}/practice-tick-${name}.png` });
  await settle(page, 900);
  seen = await steady(page, `${name} a minute banked`, seen);
  await next(page);
  // Right again: the bank holds the entry minimum, the badge is the way in.
  await answer(page, true);
  seen = (await shifts(page)).length;
  await agrees(page, `${name} entry minimum met`);
  await page
    .getByRole("button", { name: /^Open the market/ })
    .waitFor({ timeout: 8000 });
  await settle(page, 1000);
  seen = await steady(page, `${name} the way in arrives`, seen);
  const after = await badge(page).boundingBox();
  assert.ok(
    box &&
      after &&
      Math.abs(box.x - after.x) < 0.5 &&
      Math.abs(box.width - after.width) < 0.5,
    `${name}: the badge kept its place ${JSON.stringify(box)} -> ${JSON.stringify(after)}`,
  );
  await next(page);
  await settle(page);
  await noOverflow(page, `${name} practice, market open`);
  await page.screenshot({
    path: `${shots}/practice-open-${name}.png`,
    ...still,
  });
  const left = await shownProblem(page);

  // In: one session, the hub.
  await page.getByRole("button", { name: /^Open the market/ }).click();
  await page.waitForURL(`${fixture.origin}${market}`);
  await page.getByRole("heading", { name: "Market", level: 1 }).waitFor();
  await timeLeft(page).waitFor();
  await page.getByRole("button", { name: "Earn more" }).waitFor();
  assert.equal(await sessions(), before + 1, `${name}: one session started`);
  await settle(page, 700);
  seen = (await shifts(page)).length;
  await noOverflow(page, `${name} hub`);
  await targets(page, "main", `${name} hub`);
  await underTheBar(page, `${name} hub`);
  await marketBar(page, `${name} hub`);
  // The child's own market keeps the device handed to them: their sign-in,
  // their menu (lib/family-practice-history.ts).
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("amp.student.handed")),
    "1",
    `${name}: the hub is still the child's sign-in`,
  );
  const hubStatus = await statusBox(page);
  await page.screenshot({ path: `${shots}/hub-${name}.png`, ...still });

  // Back: practice leaves the session open (a return within the resume
  // window costs no minimum); the hub's last word says the learner is not
  // there, so nothing more is spent.
  const opened = await sessions();
  await page.goBack();
  await page.locator(".question").waitFor();
  assert.equal(
    await shownProblem(page),
    left,
    `${name}: Back kept the problem`,
  );
  const away = async () =>
    (
      await fixture.pool.query(
        "SELECT active FROM amp_reward_sessions WHERE learner_id=$1 AND ended_at IS NULL",
        [learner],
      )
    ).rows[0]?.active as boolean | undefined;
  for (let i = 0; i < 40 && (await away()) !== false; i++)
    await page.waitForTimeout(100);
  assert.equal(await away(), false, `${name}: the hub said the learner left`);
  assert.equal(
    await sessions(true),
    1,
    `${name}: practice left the session open`,
  );
  await agrees(page, `${name} back from the market`);
  await page.screenshot({
    path: `${shots}/practice-return-${name}.png`,
    ...still,
  });
  // The badge goes back in to the same session.
  await page.getByRole("button", { name: /^Open the market/ }).click();
  await page.waitForURL(`${fixture.origin}${market}`);
  await timeLeft(page).waitFor();
  assert.equal(await sessions(), opened, `${name}: the same session`);
  await page.goBack();
  await page.locator(".question").waitFor();

  // Plenty in the bank, and in again.
  await reset(5000);
  await page.reload();
  await page.locator(".question").waitFor();
  await page.getByRole("button", { name: /^Open the market/ }).click();
  await page.waitForURL(`${fixture.origin}${market}`);
  await timeLeft(page).waitFor();

  // Hub → studio → hub → arcade: the clock in the same box on each.
  await page.getByRole("link", { name: "Studio" }).click();
  await page.getByRole("heading", { name: "Studio", level: 1 }).waitFor();
  await timeLeft(page).waitFor();
  await settle(page, 700);
  const studioStatus = await statusBox(page);
  assert.ok(
    hubStatus &&
      studioStatus &&
      Math.abs(hubStatus.x - studioStatus.x) < 0.5 &&
      Math.abs(hubStatus.y - studioStatus.y) < 0.5 &&
      Math.abs(hubStatus.width - studioStatus.width) < 1 &&
      Math.abs(hubStatus.height - studioStatus.height) < 0.5,
    `${name}: the bar's end is the hub's in the studio ${JSON.stringify([hubStatus, studioStatus])}`,
  );
  await marketBar(page, `${name} studio`);
  await noOverflow(page, `${name} studio`);
  await page.screenshot({ path: `${shots}/studio-${name}.png`, ...still });
  await underTheBar(page, `${name} studio`);
  // The whole page, as a full-page capture draws it, and the page scrolled
  // halfway, as a child sees it: the bar is fixed, so it covers only what
  // has scrolled under it.
  await page.screenshot({
    path: `${shots}/studio-full-${name}.png`,
    fullPage: true,
    ...still,
  });
  await page.evaluate(() =>
    window.scrollTo(
      0,
      (document.documentElement.scrollHeight - innerHeight) / 2,
    ),
  );
  await settle(page, 300);
  await page.screenshot({
    path: `${shots}/studio-scrolled-${name}.png`,
    ...still,
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("link", { name: "Market" }).click();
  await page.waitForURL(`${fixture.origin}${market}`);
  await page.getByRole("link", { name: "Arcade" }).click();
  await page.getByRole("heading", { name: "Arcade", level: 1 }).waitFor();
  await timeLeft(page).waitFor();
  // No game listed yet: said kindly, with the way back.
  await page.locator("[data-arcade-empty]").waitFor();
  await page.getByText("New games are on their way.").waitFor();
  await settle(page, 700);
  const arcadeStatus = await statusBox(page);
  assert.ok(
    hubStatus &&
      arcadeStatus &&
      Math.abs(hubStatus.x - arcadeStatus.x) < 0.5 &&
      Math.abs(hubStatus.y - arcadeStatus.y) < 0.5 &&
      Math.abs(hubStatus.width - arcadeStatus.width) < 1 &&
      Math.abs(hubStatus.height - arcadeStatus.height) < 0.5,
    `${name}: the bar's end is the hub's in the arcade ${JSON.stringify([hubStatus, arcadeStatus])}`,
  );
  await marketBar(page, `${name} arcade`);
  await noOverflow(page, `${name} arcade`);
  await targets(page, "main", `${name} arcade`);
  await page.screenshot({ path: `${shots}/arcade-${name}.png`, ...still });

  // A refresh restores the screen and the same session.
  const open = await sessions();
  await page.reload();
  await page.getByRole("heading", { name: "Arcade", level: 1 }).waitFor();
  await timeLeft(page).waitFor();
  assert.equal(
    await sessions(),
    open,
    `${name}: a refresh is the same session`,
  );

  // Earn more: the session ends, the exact rest is kept, practice is
  // where it was left.
  await page.getByRole("button", { name: "Earn more" }).click();
  await page.waitForURL(`${fixture.origin}${practice}`);
  await page.locator(".question").waitFor();
  assert.equal(
    await shownProblem(page),
    left,
    `${name}: the same problem after the market`,
  );
  assert.equal(await sessions(true), 0, `${name}: the session ended`);
  const saved = (
    await fixture.pool.query(
      `SELECT floor(charged)::int AS c,end_reason,
         (SELECT amount FROM amp_reward_ledger r WHERE r.id=s.ledger_id) AS ledger
       FROM amp_reward_sessions s WHERE learner_id=$1 ORDER BY started_at DESC LIMIT 1`,
      [learner],
    )
  ).rows[0] as { c: number; end_reason: string; ledger: number };
  assert.equal(saved.end_reason, "saved");
  assert.equal(
    saved.ledger,
    -saved.c,
    `${name}: one ledger row, the session's charge`,
  );
  assert.equal(await balance(), 5000 - saved.c, `${name}: the exact rest kept`);
  await badge(page).waitFor();
  await page.waitForFunction(
    () =>
      document
        .querySelector("[data-rewards-badge]")
        ?.getAttribute("data-state") === "open",
  );
  await agrees(page, `${name} after the market`);

  // A second session runs the bank out on the hub: time's up, kindly, and
  // back to practice.
  await reset(ENTRY);
  await page.reload();
  await page.locator(".question").waitFor();
  const again = await shownProblem(page);
  await page.getByRole("button", { name: /^Open the market/ }).click();
  await page.waitForURL(`${fixture.origin}${market}`);
  await timeLeft(page).waitFor();
  // The session has spent all but one second of the bank (a quarter a
  // second in the hub: four seconds left). Under the learner's lock, as
  // the server writes, so a check-in in flight can't write over it.
  await spend(ENTRY - 1);
  await page.reload();
  const note = page.getByRole("dialog", { name: "Time’s up" });
  await note.waitFor({ timeout: 15000 });
  await settle(page);
  await noOverflow(page, `${name} time's up`);
  await targets(page, "[role=dialog]", `${name} time's up`);
  await page.screenshot({ path: `${shots}/time-up-${name}.png` });
  assert.equal(await balance(), 0, `${name}: the bank spent, never below zero`);
  await note.getByRole("button", { name: "Return to practice" }).click();
  await page.waitForURL(`${fixture.origin}${practice}`);
  await page.locator(".question").waitFor();
  assert.equal(
    await shownProblem(page),
    again,
    `${name}: the same problem after time's up`,
  );
  await barStates(page, name);
}

/** What the server can say of a visit, as the page reads it (its state and
 * each check-in's answer), for the bar's end in each. */
const barModes = {
  counting: (session: Record<string, unknown>) => session,
  paused: (session: Record<string, unknown>) => ({
    ...session,
    problemHoldSeconds: 900,
  }),
  "last-round": (session: Record<string, unknown>) => ({
    ...session,
    standing: "grace",
    graceSeconds: 14,
  }),
  free: (session: Record<string, unknown>) => ({ ...session, rate: 0 }),
  closed: () => null,
} as const;
const barLabels: Record<keyof typeof barModes, string | null> = {
  counting: "Time left",
  paused: "Paused",
  "last-round": "Last round",
  free: "Time here",
  closed: null,
};

/** On the hub, the studio and the arcade: the bar's end in each state, its
 * button in one box through all of them (the count's box holds its place,
 * unseen with no visit), on the bar's one row, and a screenshot of each. */
async function barStates(page: Page, name: string) {
  await reset(5000);
  await page.goto(`${fixture.origin}${practice}`);
  await page.locator(".question").waitFor();
  await page.getByRole("button", { name: /^Open the market/ }).click();
  await page.waitForURL(`${fixture.origin}${market}`);
  await timeLeft(page).waitFor();
  let first: { x: number; y: number; width: number; height: number } | null =
    null;
  for (const [screen, heading] of [
    ["market", "Market"],
    ["studio", "Studio"],
    ["arcade", "Arcade"],
  ] as const)
    for (const mode of Object.keys(barModes) as (keyof typeof barModes)[]) {
      const rewrite = barModes[mode];
      await page.unrouteAll({ behavior: "wait" });
      await page.route(
        /\/api\/v1\/learners\/[^/]+\/rewards(\/session(\/check-in)?)?$/,
        async (route) => {
          const response = await route.fetch();
          const body = await response.json().catch(() => null);
          if (!body || !("session" in body) || !body.session)
            return route.fulfill({ response });
          const session = rewrite(body.session);
          return route.fulfill({
            response,
            json: { ...body, session, ...(session ? {} : { ended: null }) },
          });
        },
      );
      await page.goto(`${fixture.origin}/learners/${learner}/${screen}`);
      // By its element: with no visit, the overlay hides the screen from
      // the accessibility tree.
      await page.locator("main h1", { hasText: heading }).waitFor();
      const label = barLabels[mode];
      if (label)
        await page
          .locator("header[data-app-bar] [data-market-time='']")
          .getByText(label, { exact: true })
          .waitFor();
      else await page.getByRole("dialog", { name: "Market" }).waitFor();
      await settle(page, 500);
      const tag = `${name} ${screen} ${mode}`;
      const box = await backButton(page).boundingBox();
      assert.ok(box, `${tag}: the way back is there`);
      first ??= box;
      assert.ok(
        Math.abs(box.x - first.x) < 0.5 &&
          Math.abs(box.y - first.y) < 0.5 &&
          Math.abs(box.width - first.width) < 0.5,
        `${tag}: the way back holds its box ${JSON.stringify([first, box])}`,
      );
      if (mode !== "closed") await marketBar(page, tag);
      else await targets(page, "[role=dialog]", tag);
      await noOverflow(page, tag);
      await page.screenshot({
        path: `${shots}/bar-${screen}-${mode}-${name}.png`,
        ...still,
      });
    }
  // Each of the experiment's words (`copy.backToPractice`) fits the bar's
  // one row beside the longest count, at every width.
  for (const words of ["Earn more", "Back to earning", "Save time"]) {
    await page.unrouteAll({ behavior: "wait" });
    await page.route(
      /\/api\/v1\/learners\/[^/]+\/rewards(\/session(\/check-in)?)?$/,
      async (route) => {
        const response = await route.fetch();
        const body = await response.json().catch(() => null);
        if (!body?.session) return route.fulfill({ response });
        return route.fulfill({
          response,
          json: {
            ...body,
            ...("copy" in body ? { copy: { backToPractice: words } } : {}),
            // The longest count a visit shows: hours.
            balance: Math.max(body.balance, 35_999),
            session: { ...body.session, rate: 1 },
          },
        });
      },
    );
    await page.goto(`${fixture.origin}${market}`);
    await page.locator("main h1", { hasText: "Market" }).waitFor();
    await backButton(page).filter({ hasText: words }).waitFor();
    await settle(page, 300);
    const tag = `${name} "${words}"`;
    await marketBar(page, tag);
    await noOverflow(page, tag);
    await page.screenshot({
      path: `${shots}/bar-words-${words.replaceAll(" ", "-").toLowerCase()}-${name}.png`,
      ...still,
    });
  }
  await page.unrouteAll({ behavior: "wait" });
  // Back to practice, where the run's look is read.
  await backButton(page).click();
  await page.locator(".question").waitFor();
}

/** Every balance the badge can draw fits inside its number's box, and the
 * badge is one box for all of them: one digit, three, the widest exact
 * number, and the widest of each abbreviation. Ends at a zero balance. */
async function balances(page: Page, name: string) {
  const drawn: [number, string][] = [
    [7, "7"],
    [999, "999"],
    [9_999, "9,999"],
    [999_999, "999k"],
    [999_999_999, "999M"],
  ];
  let first: { x: number; y: number; width: number; height: number } | null =
    null;
  for (const [target, text] of drawn) {
    await setBalance(target);
    await page.goto(`${fixture.origin}${practice}`);
    await page.locator(".question").waitFor();
    await page.waitForFunction(
      (text) =>
        document
          .querySelector("[data-rewards-badge] [class*=number]")
          ?.textContent?.trim() === text,
      text,
      { timeout: 8000 },
    );
    await settle(page);
    // The number's ink against its box: never cut off at either side.
    const fit = await page.evaluate(() => {
      const number = document.querySelector(
        "[data-rewards-badge] [class*=number]",
      )!;
      const range = document.createRange();
      range.selectNodeContents(number);
      const ink = range.getBoundingClientRect();
      const room = number.parentElement!.getBoundingClientRect();
      return { ink: [ink.left, ink.right], room: [room.left, room.right] };
    });
    assert.ok(
      fit.ink[0]! >= fit.room[0]! - 0.5 && fit.ink[1]! <= fit.room[1]! + 0.5,
      `${name}: ${text} fits the badge ${JSON.stringify(fit)}`,
    );
    const box = await badge(page).boundingBox();
    assert.ok(box, `${name}: a badge at ${text}`);
    first ??= box;
    assert.ok(
      Math.abs(box.x - first.x) < 0.5 &&
        Math.abs(box.width - first.width) < 0.5,
      `${name}: the badge is one box at ${text} ${JSON.stringify(first)} -> ${JSON.stringify(box)}`,
    );
    await noOverflow(page, `${name} practice at ${text}`);
    await targets(page, "[data-app-bar]", `${name} practice bar at ${text}`);
    if (text === "9,999")
      await page.screenshot({
        path: `${shots}/practice-widest-${name}.png`,
        ...still,
      });
  }
  await setBalance(0);
}

/** The batch practice is served for the rewards-off comparison: one fixed
 * problem, made here and stored nowhere, so a run on another commit shows
 * the same screen. */
const fixedProblem = generateProblem(
  "multiply-by-tens",
  "00000000-0000-4000-8000-0000000000aa",
);
/** Rewards off for the class: practice as it was, no rewards requests, no
 * market code, no badge. Returns a screenshot and the bar's and the
 * problem's DOM. */
async function off(page: Page, name: string) {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  const states: unknown[] = [];
  page.on("response", async (response) => {
    if (
      /\/practice-state$/.test(new URL(response.url()).pathname) &&
      response.request().method() === "GET"
    )
      states.push(await response.json().catch(() => null));
  });
  await page.route("**/batches", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          json: {
            problems: [fixedProblem.public],
            lesson: null,
            selection: [
              {
                problemId: fixedProblem.public.id,
                reason: "fixture",
                strand: "operations",
              },
            ],
          },
        })
      : route.fallback(),
  );
  await page.goto(`${fixture.origin}${practicePath(learner)}`);
  await page.locator(".question").waitFor();
  await settle(page, 900);
  assert.equal(await badge(page).count(), 0, `${name}: no badge`);
  assert.equal(
    await page.evaluate(() =>
      document.documentElement.hasAttribute("data-rewards-points"),
    ),
    false,
  );
  const rewardsCalls = requests.filter((url) =>
    /\/rewards(\/|$)/.test(new URL(url).pathname),
  );
  assert.deepEqual(rewardsCalls, [], `${name}: no rewards requests`);
  const marketCode = requests.filter((url) =>
    /(PracticePoints|practice-ahead|features\/market)/.test(url),
  );
  assert.deepEqual(marketCode, [], `${name}: no market code`);
  for (const state of states)
    assert.ok(
      state && typeof state === "object" && !("rewards" in state),
      `${name}: practice-state is as before`,
    );
  await noOverflow(page, `${name} practice, rewards off`);
  const shot = await page.screenshot(still);
  const dom = await page.evaluate(() => {
    const strip = (node: Element | null) =>
      (node?.outerHTML ?? "")
        // Hashed module names and ids differ between builds.
        .replace(/_[\w-]+_[\w]{5}\b/g, "_")
        .replace(/\s(id|for|aria-[a-z]+)="[^"]*:[^"]*"/g, "");
    return {
      root: [...document.documentElement.attributes]
        .map((a) => `${a.name}=${a.name === "style" ? "" : a.value}`)
        .sort(),
      bar: strip(document.querySelector("[data-app-bar]")),
      main: strip(document.querySelector("main")),
      // Every box on the screen, where it is and how big.
      boxes: [...document.querySelectorAll("body *")]
        .map((node) => node.getBoundingClientRect())
        .filter((box) => box.width > 0 && box.height > 0)
        .map((box) =>
          [box.x, box.y, box.width, box.height]
            .map((n) => Math.round(n * 10) / 10)
            .join(","),
        ),
    };
  });
  return { shot, dom };
}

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
try {
  for (const { look, theme, name: lookName } of lookThemes())
    for (const viewport of widths) {
      const name = `${viewport.width}-${lookName}`;
      await wearLook(fixture.repository, fixture.paid.account, learner, look);
      const context = await fixture.context(browser, "paid", {
        viewport,
        colorScheme: theme,
      });
      await context.addInitScript(shiftProbe);
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      page.on("pageerror", (error) =>
        errors.push(`${name}: ${error.message} ${error.stack ?? ""}`),
      );
      page.on("console", (message) => {
        if (message.type() === "error")
          errors.push(`${name}: ${message.text()}`);
      });
      if (offOnly || compareOff) {
        await rewardsSwitch(false);
        const { shot, dom } = await off(page, name);
        await assertLookOnScreen(page, look, name);
        if (offOnly) {
          await writeFile(`${offOnly}/off-${name}.png`, shot);
          await writeFile(`${offOnly}/off-${name}.json`, JSON.stringify(dom));
        } else {
          await writeFile(`${shots}/off-${name}.png`, shot);
          const base = JSON.parse(
            await readFile(`${compareOff}/off-${name}.json`, "utf8"),
          );
          assert.deepEqual(dom, base, `${name}: rewards-off DOM = base`);
          // Colorful's hue is the learner's own (celebration/hue.ts), and
          // each run's learner is new: its boxes and DOM are compared, the
          // calm looks' pixels too.
          if (look !== "bold") {
            const baseShot = await readFile(`${compareOff}/off-${name}.png`);
            assert.ok(
              shot.equals(baseShot),
              `${name}: rewards-off practice is pixel for pixel the base's`,
            );
          }
        }
      } else {
        await rewardsSwitch(true);
        await balances(page, name);
        await run(page, name).catch(async (error: unknown) => {
          // What the screen showed when a check failed.
          await page
            .screenshot({ path: `${shots}/failed-${name}.png` })
            .catch(() => undefined);
          // And what the page said before it failed.
          for (const said of errors) console.error(said);
          throw error;
        });
        await assertLookOnScreen(page, look, name);
      }
      await context.close();
      console.log(`ok ${name}`);
    }
  // A request the browser stops when a page moves on is no error.
  assert.deepEqual(
    errors.filter((error) => !/net::ERR_ABORTED|Failed to fetch/.test(error)),
    [],
    "no page errors",
  );
  console.log(
    offOnly
      ? `rewards-off practice written to ${offOnly}`
      : `practice loop verified; screenshots in ${shots}`,
  );
} finally {
  await browser.close();
  await fixture.close();
}
// Every case passed (a failure above has already thrown): leave now, whatever
// handle a close left open, as the other fixture checks do.
process.exit(0);
