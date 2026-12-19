/**
 * A practice problem over a paused game (features/practice-overlay,
 * docs/rewards.md "A problem inside a game"), in a real browser against the
 * real app and API (app-shell-fixture.ts) on a test database, through the
 * development view (`/learners/<learner>/dev/game-problem`) and the
 * development server's stand-in game.
 *
 * At 320, 390, 768 and 1280 px, in Colorful and in Calm light and dark:
 *
 * - Right: practice's own next problem (the learner held to one skill) opens
 *   over the game without a layout shift or a change of look once shown,
 *   the points badge in its bar from its first frame; focus starts inside,
 *   Tab and Shift+Tab stay inside, the page behind is inert, nothing
 *   reaches past the screen and every bar control is a 44 px target. The
 *   answer is recorded as practice's with the game named on it and pays
 *   practice's minute; "Keep playing" says `correct` and gives focus
 *   back.
 * - Miss: a typed miss, said without judging; `incorrect`.
 * - Hint, Lesson and the film: each opens over the problem and Escape
 *   closes only it; the film plays in the sheet, the address unchanged, and
 *   what was typed is still there after it. ✕ says `declined`, records
 *   nothing, and the problem stays open: asked again, the same one comes.
 * - Skip: practice's Skip (no answer, nothing paid, the worked answer
 *   shown), then `declined`.
 * - Escape: `declined`, focus back; practice afterwards opens that same
 *   open problem, and counts the answers given over the game.
 * - Rewards off: one plain line and the way back, `unavailable`.
 *
 * Screenshots go to `--shots` (default artifacts/game-problem). `--port`
 * moves the web server (the API takes the next port); `--widths 390,1280`
 * narrows the run.
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npx tsx scripts/verify-game-problem-ui.ts [--port 4880]
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium as rawChromium, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startShellFixture } from "./app-shell-fixture";
import { assertLookOnScreen, lookThemes, wearLook } from "./lib/fixture-look";
import { generateProblem } from "../src/math/engine";
import { changePractice } from "../src/server/practice-settings";
import type { SavedProblem } from "../src/server/repository";
import { practicePath } from "../src/web/features/spaces/identity";
import { timeLimit } from "./lib/time-limit";

timeLimit("game problem", 20);

const argument = (key: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const shots = resolve(argument("shots") ?? "artifacts/game-problem");
await mkdir(shots, { recursive: true });
// The fixture's API reads it: rewards offered to every class and family.
process.env.AMP_REWARDS = "all";
const fixture = await startShellFixture({
  webPort: Number(argument("port") ?? 4880),
});
const browser = await secureChromium(rawChromium).launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const learner = fixture.paid.jordan.id;
const view = `/learners/${learner}/dev/game-problem`;
/** Practice held to one skill whose problems are typed numbers. */
const SKILL = "multiply-tens";
/** The default policy's pay for a right answer (src/rewards/variables.ts). */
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
const bank = async () =>
  Number(
    (
      await fixture.pool.query(
        "SELECT COALESCE(sum(amount),0)::int AS b FROM amp_reward_ledger WHERE learner_id=$1",
        [learner],
      )
    ).rows[0].b,
  );
const answers = async () =>
  Number(
    (
      await fixture.pool.query(
        "SELECT count(*)::int AS n FROM amp_attempts WHERE learner_id=$1",
        [learner],
      )
    ).rows[0].n,
  );
const stored = async (id: string) =>
  (
    await fixture.pool.query("SELECT content FROM amp_instances WHERE id=$1", [
      id,
    ])
  ).rows[0]?.content as
    | (SavedProblem & { gameOffer?: { gameId: string; sessionId: string } })
    | undefined;
const attemptOn = async (id: string) =>
  (
    await fixture.pool.query(
      "SELECT outcome FROM amp_attempts WHERE problem_id=$1",
      [id],
    )
  ).rows[0]?.outcome as
    | { correct: boolean; context?: { gameId: string; sessionId: string } }
    | undefined;

/** Practice held to the skill, as a grown-up would set it. */
async function focus() {
  await fixture.repository.transaction(
    fixture.paid.account,
    learner,
    async (tx) => {
      const settings = await tx.practiceSettings();
      if (settings.focusSkillId === SKILL) return;
      await changePractice(tx, {
        kind: "focus",
        skillId: SKILL,
        revision: settings.revision,
        requestId: randomUUID(),
      });
    },
  );
}
/** A typed-number problem with a lesson film (count-objects), open for the
 * learner as practice leaves one: the next ask resumes it. */
async function openFilmed() {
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
  return problem.public.id;
}

/** Every layout shift since the page loaded, and each frame's overlay
 * state and look, from the overlay's first frame. */
const probe = `(() => {
  window.__shifts = [];
  window.__frames = [];
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        window.__shifts.push({ value: entry.value, sources: (entry.sources || []).map((s) => {
          const n = s.node;
          return (n && n.nodeType === 1 ? n.tagName + "." + n.className : String(n && n.nodeName)) + " " + JSON.stringify(s.previousRect) + "->" + JSON.stringify(s.currentRect);
        }).join(" | ") });
    }).observe({ type: "layout-shift", buffered: true });
  } catch {}
  const frame = () => {
    const overlay = document.querySelector("[data-practice-overlay]");
    if (overlay)
      window.__frames.push({
        state: overlay.getAttribute("data-practice-overlay"),
        look: document.documentElement.getAttribute("data-look") || "calm",
        badge: !!overlay.querySelector("[data-rewards-badge]"),
        question: !!overlay.querySelector(".question"),
      });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
})();`;
type Shift = { value: number; sources: string };
type Frame = { state: string; look: string; badge: boolean; question: boolean };
const shifts = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __shifts: Shift[] }).__shifts ?? [],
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
const frames = (page: Page) =>
  page.evaluate(() => {
    const all = (window as unknown as { __frames: Frame[] }).__frames;
    return all.splice(0, all.length);
  });

const overlay = (page: Page) => page.locator("[data-practice-overlay]");
const sheet = (page: Page) =>
  page.locator("[data-practice-overlay] [role=dialog]");
const shownProblem = (page: Page) =>
  sheet(page).locator(".problem-content").getAttribute("data-problem-id");
const outcomes = (page: Page) =>
  page.locator("[data-outcomes]").getAttribute("data-outcomes");
const still = { animations: "disabled", caret: "hide" } as const;
const settle = (page: Page, ms = 450) => page.waitForTimeout(ms);

/** Opens the overlay as the game does, from the stand-in's button. */
async function ask(page: Page, state: "problem" | "unavailable" = "problem") {
  await frames(page);
  // The page as it stood when the game asked: all of it goes inert.
  await page.evaluate(() => {
    (window as unknown as { __page: Element[] }).__page = [
      ...document.body.children,
    ];
  });
  await page.locator("[data-ask-problem]").click();
  await page.locator(`[data-practice-overlay="${state}"]`).waitFor();
  if (state === "problem") await sheet(page).locator(".question").waitFor();
}
/** Closed: the overlay is gone, its outcome said, focus back on the game's
 * control. */
async function closed(page: Page, expected: string[], label: string) {
  await overlay(page).waitFor({ state: "detached" });
  assert.equal(await outcomes(page), expected.join(","), `${label}: outcome`);
  assert.equal(
    await page.evaluate(
      () => document.activeElement?.hasAttribute("data-ask-problem") ?? false,
    ),
    true,
    `${label}: focus back on the game`,
  );
  assert.equal(
    await page.evaluate(
      () =>
        [...document.body.children].filter((node) => node.hasAttribute("inert"))
          .length,
    ),
    0,
    `${label}: the page is live again`,
  );
}
/** The overlay's frame rules: the page behind inert, focus inside and held
 * there, nothing past the screen or the sheet, 44 px bar controls. */
async function framed(page: Page, label: string) {
  assert.deepEqual(
    await page.evaluate(() =>
      (window as unknown as { __page: Element[] }).__page
        .filter(
          (node) =>
            node.isConnected &&
            node.tagName !== "SCRIPT" &&
            !node.hasAttribute("inert"),
        )
        .map((node) => `${node.tagName}#${node.id}.${node.className}`),
    ),
    [],
    `${label}: the page behind is inert`,
  );
  const inside = () =>
    page.evaluate(
      () =>
        !!document.activeElement?.closest(
          "[data-practice-overlay] [role=dialog]",
        ),
    );
  assert.ok(await inside(), `${label}: focus starts inside`);
  for (const key of [...Array(24).fill("Tab"), ...Array(8).fill("Shift+Tab")]) {
    await page.keyboard.press(key);
    assert.ok(await inside(), `${label}: ${key} stays inside`);
  }
  const width = await page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  );
  assert.ok(
    width <= page.viewportSize()!.width + 1,
    `${label}: page is ${width}px wide`,
  );
  const clipped = await page.evaluate(() => {
    const box = document
      .querySelector("[data-practice-overlay] [role=dialog]")!
      .getBoundingClientRect();
    return [
      ...document.querySelectorAll(
        "[data-practice-overlay] [role=dialog] button, [data-practice-overlay] [role=dialog] a[href], [data-practice-overlay] [role=dialog] input",
      ),
    ]
      .map((node) => ({ node, rect: node.getBoundingClientRect() }))
      .filter(
        ({ node, rect }) =>
          rect.width > 0 &&
          getComputedStyle(node).visibility !== "hidden" &&
          (rect.left < box.left - 0.5 ||
            rect.right > box.right + 0.5 ||
            rect.left < -0.5 ||
            rect.right > innerWidth + 0.5),
      )
      .map(
        ({ node, rect }) =>
          `${node.tagName}.${node.className} ${rect.left}-${rect.right}`,
      );
  });
  assert.deepEqual(clipped, [], `${label}: controls clipped`);
  const small = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        "[data-practice-overlay] header button, [data-practice-overlay] header a[href]",
      ),
    ]
      .map((node) => ({
        text: (
          node.getAttribute("aria-label") ||
          node.textContent ||
          ""
        ).trim(),
        box: node.getBoundingClientRect(),
      }))
      // Layout's float error (43.999996) is no smaller target.
      .filter(
        ({ box }) => box.width > 0 && (box.width < 43.99 || box.height < 43.99),
      )
      .map(({ text, box }) => `${text} ${box.width}x${box.height}`),
  );
  assert.deepEqual(small, [], `${label}: small targets in the bar`);
}
/** Types an answer after the pace floor (2 s), as a child would, and
 * checks it. */
async function answer(page: Page, right: boolean) {
  const id = (await shownProblem(page))!;
  const content = await stored(id);
  await page.waitForTimeout(2300);
  const compact = sheet(page).locator(".compact-answer-action");
  if (await compact.isVisible()) await compact.click();
  const field = sheet(page).locator("#answer:visible");
  await field.fill(right ? content!.answer : `${content!.answer}9`);
  await field.press("Enter");
  await sheet(page).locator(".feedback").waitFor();
  return id;
}
const back = (page: Page) =>
  sheet(page).getByRole("button", { name: "Keep playing" });

async function run(page: Page, name: string, look: "calm" | "bold") {
  const session = await page
    .locator("[data-game-problem-preview] code")
    .textContent();
  const ended: string[] = [];

  // Right: practice's own next problem.
  const answered = await answers();
  let before = await bank();
  let seen = (await shifts(page)).length;
  await ask(page);
  await settle(page, 700);
  seen = await steady(page, `${name} the problem opens`, seen);
  const opening = await frames(page);
  const first = opening.findIndex((frame) => frame.state === "problem");
  assert.ok(first >= 0, `${name}: the problem was drawn`);
  assert.ok(
    opening.slice(0, first).every((frame) => frame.state === "loading"),
    `${name}: only the wait comes before the problem`,
  );
  assert.ok(
    opening[first]!.question && opening[first]!.badge,
    `${name}: the problem and its badge come in one frame`,
  );
  assert.ok(
    opening.slice(first).every((frame) => frame.look === opening[first]!.look),
    `${name}: the look never changes under the problem`,
  );
  await assertLookOnScreen(page, look, name);
  const right = (await shownProblem(page))!;
  const offer = (await stored(right))!;
  assert.equal(
    offer.gameOffer?.gameId,
    "stand-in",
    `${name}: offered in the game`,
  );
  assert.equal(offer.gameOffer?.sessionId, session, `${name}: in its session`);
  assert.equal(offer.public.skillId, SKILL, `${name}: practice's focus holds`);
  await page.screenshot({ path: `${shots}/problem-${name}.png`, ...still });
  await framed(page, `${name} problem`);
  await answer(page, true);
  await back(page).waitFor();
  assert.equal(
    await sheet(page).getByRole("button", { name: /^Next/ }).count(),
    0,
    `${name}: no next problem`,
  );
  const credit = await attemptOn(right);
  assert.equal(credit?.correct, true, `${name}: recorded right`);
  assert.deepEqual(
    credit?.context,
    { kind: "game", gameId: "stand-in", sessionId: session },
    `${name}: the game is named on the answer`,
  );
  assert.equal(await bank(), before + PER_ANSWER, `${name}: practice's pay`);
  await settle(page, 600);
  await page.screenshot({ path: `${shots}/right-${name}.png`, ...still });
  await back(page).click();
  ended.push("correct");
  await closed(page, ended, `${name} right`);

  // A miss: said without judging.
  await page.evaluate(([key, id]) => sessionStorage.setItem(key, id), [
    `amp.open-problem.${learner}`,
    await openFilmed(),
  ] as const);
  before = await bank();
  await ask(page);
  const missed = await answer(page, false);
  assert.equal((await attemptOn(missed))?.correct, false, `${name}: a miss`);
  assert.equal(await bank(), before, `${name}: a miss pays nothing`);
  const said = (
    await sheet(page).locator(".feedback").innerText()
  ).toLowerCase();
  assert.ok(
    !/\b(wrong|incorrect|bad|fail(ed)?|oops|careless)\b/.test(said),
    `${name}: a miss is not judged: ${said}`,
  );
  await settle(page, 600);
  await page.screenshot({ path: `${shots}/miss-${name}.png`, ...still });
  await back(page).click();
  ended.push("incorrect");
  await closed(page, ended, `${name} miss`);

  // Hint, Lesson, the film; then ✕ leaves the problem open.
  const filmed = await openFilmed();
  await page.evaluate(([key, id]) => sessionStorage.setItem(key, id), [
    `amp.open-problem.${learner}`,
    filmed,
  ] as const);
  await ask(page);
  assert.equal(
    await shownProblem(page),
    filmed,
    `${name}: the open one resumes`,
  );
  // What was typed survives the film (a phone types in a sheet of its own).
  const typed = (await sheet(page).locator("#answer").isVisible()) ? "7" : "";
  if (typed) await sheet(page).locator("#answer").fill(typed);
  await sheet(page).getByRole("button", { name: "Hint", exact: true }).click();
  await page.locator("dialog[open]").waitFor();
  await settle(page);
  await page.screenshot({ path: `${shots}/hint-${name}.png`, ...still });
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "detached" });
  assert.equal(
    await overlay(page).count(),
    1,
    `${name}: Escape closed the hint only`,
  );
  await sheet(page)
    .getByRole("button", { name: "Lesson", exact: true })
    .click();
  await page.locator("dialog[open]").waitFor();
  await settle(page);
  await page.screenshot({ path: `${shots}/lesson-${name}.png`, ...still });
  const address = page.url();
  await page.locator("dialog[open] [data-film-link]").click();
  await sheet(page).locator(".film-route").waitFor();
  await page.locator("dialog[open]").waitFor({ state: "detached" });
  assert.equal(page.url(), address, `${name}: the film plays in place`);
  await sheet(page).locator(".live").waitFor({ timeout: 20_000 });
  await settle(page, 800);
  await page.screenshot({ path: `${shots}/film-${name}.png`, ...still });
  await page.keyboard.press("Escape");
  await sheet(page).locator(".film-route").waitFor({ state: "detached" });
  assert.equal(
    await shownProblem(page),
    filmed,
    `${name}: back to the problem`,
  );
  if (typed)
    assert.equal(
      await sheet(page).locator("#answer").inputValue(),
      typed,
      `${name}: what was typed is kept`,
    );
  await sheet(page).locator("[data-overlay-close]").click();
  ended.push("declined");
  await closed(page, ended, `${name} ✕`);
  assert.equal(
    await attemptOn(filmed),
    undefined,
    `${name}: ✕ records nothing`,
  );
  assert.equal(
    (await stored(filmed))?.skipped,
    undefined,
    `${name}: not skipped`,
  );

  // Asked again, the same problem; Skip is practice's.
  before = await bank();
  await ask(page);
  assert.equal(await shownProblem(page), filmed, `${name}: closed stays open`);
  await sheet(page).locator(".skip-action").click();
  await sheet(page).locator(".feedback").waitFor();
  await back(page).waitFor();
  assert.equal(
    await attemptOn(filmed),
    undefined,
    `${name}: Skip records no answer`,
  );
  assert.equal(await bank(), before, `${name}: Skip pays nothing`);
  await settle(page, 600);
  await page.screenshot({ path: `${shots}/skip-${name}.png`, ...still });
  await back(page).click();
  ended.push("declined");
  await closed(page, ended, `${name} skip`);

  // Escape closes it; the problem stays open for practice.
  await ask(page);
  const left = (await shownProblem(page))!;
  await settle(page);
  await page.keyboard.press("Escape");
  ended.push("declined");
  await closed(page, ended, `${name} Escape`);
  assert.equal(await answers(), answered + 2, `${name}: two answers counted`);

  // Rewards off: no problem, one plain line, the way back.
  await rewardsSwitch(false);
  await ask(page, "unavailable");
  assert.equal(
    await page.evaluate(() => document.activeElement?.textContent),
    "Keep playing",
    `${name}: its way back has focus`,
  );
  await framed(page, `${name} unavailable`);
  await page.screenshot({ path: `${shots}/unavailable-${name}.png`, ...still });
  await back(page).click();
  ended.push("unavailable");
  await closed(page, ended, `${name} unavailable`);
  await rewardsSwitch(true);

  // Practice afterwards: the problem left open, the answers counted.
  await page.goto(`${fixture.origin}${practicePath(learner)}`);
  const practiced = page.locator(".problem-content");
  await practiced.waitFor();
  assert.equal(
    await practiced.getAttribute("data-problem-id"),
    left,
    `${name}: practice resumes the problem the game left open`,
  );
  await page.screenshot({
    path: `${shots}/practice-after-${name}.png`,
    ...still,
  });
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
let runs = 0;
try {
  await rewardsSwitch(true);
  await focus();
  for (const { look, theme, name: lookName } of lookThemes())
    for (const viewport of widths) {
      const name = `${viewport.width}-${lookName}`;
      await wearLook(fixture.repository, fixture.paid.account, learner, look);
      const context = await fixture.context(browser, "paid", {
        viewport,
        colorScheme: theme,
      });
      await context.addInitScript(probe);
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      page.on("pageerror", (error) =>
        errors.push(`${name}: ${error.message} ${error.stack ?? ""}`),
      );
      page.on("console", (message) => {
        if (message.type() === "error")
          errors.push(`${name}: ${message.text()}`);
      });
      await page.goto(`${fixture.origin}${view}`);
      await page.locator("[data-game-problem-preview]").waitFor();
      await run(page, name, look).catch(async (error: unknown) => {
        await page
          .screenshot({ path: `${shots}/failed-${name}.png` })
          .catch(() => undefined);
        for (const said of errors) console.error(said);
        throw error;
      });
      await context.close();
      runs += 1;
      console.log(`ok ${name}`);
    }
  assert.deepEqual(
    errors.filter((error) => !/net::ERR_ABORTED|Failed to fetch/.test(error)),
    [],
    "no page errors",
  );
  console.log(`game problem verified: ${runs} runs; screenshots in ${shots}`);
} finally {
  await browser.close();
  await fixture.close();
}
// Every case passed (a failure above has already thrown): leave now, whatever
// handle a close left open, as the other fixture checks do.
process.exit(0);
