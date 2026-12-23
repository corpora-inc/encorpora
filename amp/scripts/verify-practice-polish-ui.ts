import { practiceStateFixture } from "./lib/practice-state-fixture";
import {
  assertLookOnScreen,
  lookThemes,
  type LookTheme,
} from "./lib/fixture-look";
import type { Look } from "../src/learning/look";
import { secureChromium } from "../browser-security.mjs";
/**
 * Practice polish verification and audit: drives the real practice app (Vite dev server,
 * synthetic learning API) through every response kind. Each case starts a
 * topic, opens the hint and the lesson, answers wrong, answers right, then
 * skips, in chromium and webkit, in Colorful and in Calm light and dark, at
 * phone, tablet and desktop sizes. It records horizontal overflow, layout
 * shift, small targets, truncation, mid-word wraps, tiny text, covered
 * controls, a result mark cut by its scroller, figure fit, axe contrast and
 * keyboard focus, and writes a screenshot of every state.
 *
 * By default it verifies a representative matrix and fails on any finding,
 * any layout shift on a problem state, any axe violation or invisible focus.
 * AUDIT_FULL=1 runs every case at six sizes in chromium and webkit and only
 * reports (amp/docs/reviews/practice-polish/README.md). Narrow either with
 *   AUDIT_BROWSERS=chromium,webkit AUDIT_CASES=number,choice
 *   AUDIT_SIZES=320x568,390x844 AUDIT_THEMES=light AUDIT_OUT=artifacts/...
 *   AMP_UI_LOOKS=bold (Colorful only) or calm
 *
 * Synthetic data only: no database, no account, no network beyond loopback.
 */
import { assertProblemReachable, problemInView } from "./ui-viewports";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { createServer } from "vite";
import {
  chromium as rawChromium,
  webkit,
  type Browser,
  type BrowserContext,
  type Page,
} from "playwright";
const chromium = secureChromium(rawChromium);
import { fixtureMe } from "./me-fixture";
import {
  FIXTURE_FAMILY_ID,
  fixtureFamilies,
  fixtureFamilyProjection,
} from "./family-space-fixture";
import { retentionNotice } from "../src/family/contracts";
import { skills } from "../src/curriculum/catalog";
import { templates, generateProblemFor } from "../src/math/engine";
import { responseForClient } from "../src/math/multi-part-choice";
import { problemLesson } from "../src/content/problem-lessons";
import { defaultPracticeSettings } from "../src/learning/practice-settings";
import type { Outcome } from "../src/server/repository";
import type { GeneratedProblem } from "../src/math/contracts";
import {
  anchors,
  probe,
  settle,
  takeShifts,
  watchShifts,
  type Finding,
} from "./practice-polish-probe";

if (process.env.NODE_ENV === "production")
  throw new Error("The practice audit is local development only");

export const CASES = [
  ["number", "multiply-facts"],
  ["number-plain", "log-equation"],
  ["number-scene", "unit-cube-volume"],
  ["fraction", "unit-piece-size"],
  ["choice", "hierarchy-statement"],
  ["choice-table", "quadratic-from-data"],
  ["choice-radical", "trig-equation-solutions"],
  ["choice-randomization", "randomization-test-decision"],
  // Options that are one unbroken formula each: an ordered list of four
  // decimals, and a matrix. Neither may be cut by a half-width column.
  ["choice-number-list", "staar-order-decimals"],
  ["choice-matrix", "matrix-data-reading"],
  ["choice-scene", "first-quadrant-locate"],
  ["choice-clocks", "clock-minute-match"],
  ["multi-select", "fact-equation-truth-select"],
  ["multi-select-figure", "slope-triangle-statements"],
  ["parts-cards", "booth-equation-slots"],
  ["parts-inline", "fraction-forms-blanks"],
  ["parts-slots", "order-whole-numbers-slots"],
  ["parts-table", "proportional-match-table"],
  ["figure-choice", "graph-of-proportional-rate"],
  ["point-plot", "plot-points"],
  ["work-steps", "scientific-notation-work"],
  ["work-fill", "scale-drawing-work"],
  ["work-proof", "two-column-congruence-proof"],
  ["work-diagram", "partial-products-by-place"],
  ["work-captions", "bracket-steps"],
  ["work-derivation", "solve-justify-linear"],
  ["work-columns", "multidigit-decimal-sum"],
  ["shape-composer", "compose-flat-shape"],
] as const;
const SIZES: [number, number][] = [
  [320, 568],
  [320, 720],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1280, 800],
];
const list = (v: string | undefined) =>
  v
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const full = process.env.AUDIT_FULL === "1";
/** The verify matrix: one case per response surface. */
const VERIFY = [
  "number",
  "choice-scene",
  "choice-table",
  "choice-radical",
  "choice-randomization",
  "choice-number-list",
  "choice-matrix",
  "multi-select-figure",
  "parts-inline",
  "parts-cards",
  "parts-slots",
  "point-plot",
  "figure-choice",
  "work-steps",
  "work-diagram",
  "work-captions",
  "work-derivation",
  "work-columns",
  "shape-composer",
];
const browsers =
  list(process.env.AUDIT_BROWSERS) ??
  (full ? ["chromium", "webkit"] : ["chromium"]);
const caseFilter = list(process.env.AUDIT_CASES) ?? (full ? null : VERIFY);
const cases = CASES.filter(
  ([label]) => !caseFilter || caseFilter.includes(label),
);
const sizes =
  list(process.env.AUDIT_SIZES)?.map(
    (s) => s.split("x").map(Number) as [number, number],
  ) ??
  (full
    ? SIZES
    : ([
        [320, 568],
        [390, 844],
        [768, 1024],
        [1280, 800],
      ] as [number, number][]));
const themes = (list(process.env.AUDIT_THEMES) ?? ["light", "dark"]) as (
  "light" | "dark"
)[];
/** Every pass of a case: Colorful once (one scheme under a device's light
 * and dark), then Calm in each theme (lib/fixture-look.ts; `AMP_UI_LOOKS`
 * narrows a run to one look). */
const passes = lookThemes(themes);
const calmPasses = passes.filter((pass) => pass.look === "calm");
const out = process.env.AUDIT_OUT ?? "artifacts/practice-polish";
const workers = Number(process.env.AUDIT_WORKERS ?? 4);
await mkdir(out, { recursive: true });

const root = new URL("../", import.meta.url).pathname;
const vite = await createServer({
  configFile: new URL("../vite.config.ts", import.meta.url).pathname,
  // Its own cache, or the one a worktree names (vite.config.ts): a worktree
  // that shares another's node_modules cannot share a Vite cache with it.
  cacheDir:
    process.env.AMP_VITE_CACHE_DIR || "node_modules/.vite-practice-polish",
  plugins: [
    {
      name: "practice-polish-fixture-auth",
      enforce: "pre",
      load(id) {
        if (id.split("?")[0] === root + "src/web/auth.ts")
          return `export async function accessSession(){return localStorage.getItem("fixture.parent")?{token:"synthetic",accountId:"fixture-parent"}:null;}export function onSessionChanged(){return()=>{}}export async function signIn(){}export async function signOut(){}export function notifyDeviceSessionChanged(){}export function notifyAccountSessionChanged(){}export async function authConfig(){return {mode:"accounts",passwords:true,providers:[]}}`;
      },
    },
  ],
  server: {
    host: "127.0.0.1",
    port: Number(process.env.AUDIT_PORT ?? 0),
    hmr: false,
  },
});
await vite.listen();
const address = vite.httpServer!.address();
if (!address || typeof address === "string") throw new Error("No address");
const origin = `http://127.0.0.1:${address.port}`;

const account = fixtureMe(
  {
    consent: {
      status: "active",
      policyVersion: "fixture",
      recordedAt: "2026-01-01",
      withdrawnAt: null,
    },
    retained: retentionNotice,
    learners: [
      {
        id: "sample-learner",
        name: "Sample learner",
        birthYear: 2014,
        deletedAt: null,
        access: [],
        stripeLinked: false,
        canPractice: true,
      },
    ],
  },
  "fixture-parent",
);
const frontier = {
  expected: 6,
  overall: { level: 6, sd: 0.7, answered: 42, independent: 30 },
  strands: {},
};

const seedCycles: Record<string, number[]> = {
  "solve-justify-linear": [2, 9, 10],
  // The widest first, where the stage's fit is measured: a sum that
  // reaches the tens has four digits and the point.
  "multidigit-decimal-sum": [2, 10, 20],
};

/** One synthetic learning API per context. `grade` decides the next result. */
async function mockApi(
  context: BrowserContext,
  templateId: string,
  look: Look,
) {
  const state = {
    templateId,
    grade: false,
    problems: new Map<string, GeneratedProblem>(),
    count: 0,
  };
  // The learner's own choice of look, as the server would answer it.
  let practice = { ...defaultPracticeSettings(), look };
  await context.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const body = route.request().postDataJSON() ?? {};
    const json = (value: unknown) => route.fulfill({ json: value });
    if (path === "/api/v1/auth-config")
      return json({ mode: "accounts", passwords: true, providers: [] });
    if (path === "/api/v1/me") return json(account);
    // The parent's family, which the app frame reads for its places.
    if (path === "/api/v1/families") return json(fixtureFamilies());
    if (path === `/api/v1/families/${FIXTURE_FAMILY_ID}`)
      return json(
        fixtureFamilyProjection([
          { id: "sample-learner", name: "Sample learner", birthYear: 2014 },
        ]),
      );
    if (/^\/api\/v1\/catalog(?:\/map)?$/.test(path))
      return json({
        skills,
        templates,
        lessons: [],
        mode: "hosted",
        trial: { free: 100, placement: 10 },
      });
    if (path.endsWith("/progress"))
      return json({ asOf: new Date().toISOString(), skills: [] });
    if (path.endsWith("/frontier")) return json(frontier);
    if (path.endsWith("/books")) return json({ books: [] });
    if (path.endsWith("/practice-state")) {
      if (route.request().method() === "POST")
        practice = { ...practice, revision: practice.revision + 1 };
      return json(practiceStateFixture(practice));
    }
    if (path.endsWith("/batches")) {
      const problemIndex = state.count++;
      const firstSeeds: Record<string, string> = {
        "quadratic-from-data": "independent-68",
        "trig-equation-solutions": "95d3e70d-9422-4921-b88f-0407b2bb0fad",
        "randomization-test-decision": "tablet-independent-5",
        // Four two-place decimals in each option; a four-column matrix.
        "staar-order-decimals": "d-11",
        "matrix-data-reading": "d-2",
        "order-whole-numbers-slots": "721a617f-1a51-4990-8ce8-4357815eb50e",
        // Five pieces in the tray, the most a stage holds.
        "compose-flat-shape": "polish-compose-flat-shape-8",
      };
      const problem = generateProblemFor(
        state.templateId,
        (problemIndex === 0 ? firstSeeds[state.templateId] : undefined) ??
          // Every problem of the case is the surface under test: fill-ins
          // with given lines beside typed ones; column methods with a
          // carry into the tens, then borrowing marks, then no marks.
          (seedCycles[state.templateId]
            ? `polish-${state.templateId}-${seedCycles[state.templateId]![problemIndex % 3]}`
            : undefined) ??
          `polish-${state.templateId}-${problemIndex}`,
        body.figureCapabilities ?? [],
        undefined,
        // The column method is a clause surface, served (as the API does)
        // to a client that declares structured work.
        state.templateId === "multidigit-decimal-sum"
          ? (body.responseCapabilities ?? [])
          : [],
      );
      problem.public = responseForClient(
        problem.public,
        body.responseCapabilities ?? [],
      );
      state.problems.set(problem.public.id, problem);
      return json({
        problems: [problem.public],
        hints: {
          [problem.public.id]: {
            hint: problem.hint,
            ...(problem.hintCue ? { cue: problem.hintCue } : {}),
          },
        },
        lesson: null,
      });
    }
    const problem = state.problems.get(body.problemId);
    const reveal = (extra: Partial<Outcome>): Outcome => ({
      id: crypto.randomUUID(),
      requestId: body.requestId ?? crypto.randomUUID(),
      problemId: body.problemId,
      skillId: problem!.public.skillId,
      templateId: problem!.public.templateId,
      response: body.response ?? "",
      correct: false,
      assisted: false,
      createdAt: new Date().toISOString(),
      answer: problem!.answer,
      explanation: problem!.explanation,
      ...extra,
    });
    if (path.endsWith("/attempts") && problem)
      return json(
        reveal({
          correct: state.grade,
          response: state.grade ? problem.answer : body.response,
        }),
      );
    if (path.endsWith("/skips") && problem)
      return json(reveal({ skipped: true, response: "" }));
    if (path.endsWith("/hints") && problem)
      return json({
        hint: problem.hint,
        ...(problem.hintCue ? { cue: problem.hintCue } : {}),
      });
    if (path.endsWith("/lesson-support") && problem)
      return json({
        recorded: true,
        lesson: problemLesson(
          problem.public.templateId,
          problem.public.seed,
          problem.public.prompt,
          problem.public.response,
          problem,
        ),
      });
    if (path.includes("/events") || path.includes("/engagement"))
      return route.fulfill({ status: 204, body: "" });
    if (path === "/api/v1/billing/prices")
      return json({ available: false, offers: [] });
    console.warn(`unmocked ${route.request().method()} ${path}`);
    return route.fulfill({ status: 404, json: { error: "Synthetic route" } });
  });
  return state;
}

const visibleCheck = (page: Page) =>
  page
    .locator("dialog[open] button, .practice-workspace button")
    .filter({ hasText: /^Check$/ })
    .locator("visible=true")
    .first();

/** Enter some response, by the controls a learner would use. */
async function fill(page: Page, kind: string) {
  const opener = page.locator(".compact-answer-action:visible");
  if (await opener.count()) await opener.click();
  const scope = page.locator("dialog[open]").last();
  const inDialog = (await scope.count()) > 0;
  const area = inDialog ? scope : page.locator(".practice-workspace");
  if (kind.startsWith("number") || kind === "fraction") {
    const keys = kind === "fraction" ? ["3", "/", "4"] : ["7"];
    const pad = area.locator(".math-keypad");
    if (await pad.isVisible())
      for (const k of keys)
        await pad
          .getByRole("button", {
            name: k === "/" ? "Fraction slash" : k,
            exact: true,
          })
          .click();
    else await area.locator("#answer").fill(keys.join(""));
    return;
  }
  if (kind.startsWith("choice")) {
    // A template can draw its options as figure panels (clocks) instead.
    const option = area
      .locator(".choice-option, .figure-panel")
      .locator("visible=true")
      .first();
    await option.scrollIntoViewIfNeeded();
    await option.click();
    return;
  }
  if (kind.startsWith("multi-select")) {
    const text =
      (await area.locator(".selection-count").textContent()) ?? "0 of 2";
    const need = Number(/of (\d+)/.exec(text)?.[1] ?? 2);
    for (let i = 0; i < need; i++)
      await area.locator(".choice-option").nth(i).click();
    return;
  }
  if (kind === "parts-cards") {
    // Each card fills the next empty box; a placed card leaves the tray.
    for (let i = 0; i < 12; i++) {
      const card = page.locator(".multi-part-card:not([disabled])").first();
      if (!(await card.count())) break;
      await card.scrollIntoViewIfNeeded();
      await card.click();
    }
    return;
  }
  if (kind === "parts-table") {
    const rows = page.locator(".multi-part-table tbody tr");
    for (let i = 0; i < (await rows.count()); i++) {
      const cell = rows.nth(i).locator(".multi-part-cell").first();
      await cell.scrollIntoViewIfNeeded();
      await cell.click();
    }
    return;
  }
  if (kind.startsWith("parts")) {
    const blanks = page.locator(".multi-part-blank");
    for (let i = 0; i < (await blanks.count()); i++) {
      await blanks.nth(i).scrollIntoViewIfNeeded();
      await blanks.nth(i).click();
      await page.locator(".multi-part-menu").waitFor();
      await page
        .locator(".multi-part-menu [role=menuitemradio]")
        .first()
        .click();
      await page.locator(".multi-part-menu").waitFor({ state: "detached" });
    }
    return;
  }
  if (kind === "figure-choice") {
    const card = page.locator(".figure-choice-card").first();
    await card.scrollIntoViewIfNeeded();
    await card.click();
    return;
  }
  if (kind === "point-plot") {
    const layer = page.locator(".point-plot-layer").first();
    await layer.scrollIntoViewIfNeeded();
    await layer.focus();
    for (let i = 0; i < 8 && !(await visibleCheck(page).isEnabled()); i++) {
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowUp");
    }
    return;
  }
  if (kind === "shape-composer") {
    await page.locator(".shape-tray button").first().click();
    await page.locator(".shape-grid button").first().click();
    return;
  }
  if (kind.startsWith("work")) {
    for (let pass = 0; pass < 6; pass++) {
      const inputs = page.locator(".work-input");
      for (let i = 0; i < (await inputs.count()); i++) {
        const input = inputs.nth(i);
        if (await input.inputValue()) continue;
        await input.scrollIntoViewIfNeeded();
        // An entry that takes a relation needs one to be complete.
        const kind = await input.getAttribute("placeholder");
        await input.fill(
          kind === "Equation" ? "x=1" : kind === "Inequality" ? "x<1" : "1",
        );
      }
      // Next walks the entries; on the last it closes the keypad.
      const next = page.locator('.work-keypad [data-key="next"]:visible');
      for (let n = 0; n < 24 && (await next.count()); n++) await next.click();
      const choices = page.locator(".work-choice");
      for (let i = 0; i < (await choices.count()); i++) {
        const c = choices.nth(i);
        if (!(await c.locator(".work-choice-placeholder").count())) continue;
        await c.scrollIntoViewIfNeeded();
        await c.click();
        await page.locator(".work-menu").waitFor();
        await page.locator(".work-menu [role=menuitemradio]").first().click();
        await page.locator(".work-menu").waitFor({ state: "detached" });
      }
      if (await visibleCheck(page).isEnabled()) return;
      const add = page.locator(".work-add:visible");
      if ((await add.count()) && (await add.isEnabled())) await add.click();
      else return;
    }
  }
}

type Row = {
  browser: string;
  case: string;
  template: string;
  width: number;
  height: number;
  theme: string;
  mode: string;
  state: string;
  cls: number | null;
  shiftSources: string[];
  moved: string[];
  findings: Finding[];
  axe?: { id: string; impact: string | null; nodes: string[] }[];
  focus?: { order: string[]; invisible: string[] };
  error?: string;
  screenshot: string;
};
const rows: Row[] = [];
const log = `${out}/results.jsonl`;
await writeFile(log, "");
/** Every state is appended as it is measured, so a stopped run keeps its data. */
const push = (row: Row) => {
  rows.push(row);
  return appendFile(log, JSON.stringify(row) + "\n");
};
const unique = (f: Finding[]) => [
  ...new Map(f.map((x) => [`${x.kind}|${x.selector}|${x.text}`, x])).values(),
];

async function axe(page: Page) {
  const result = await new AxeBuilder({ page })
    .include(".practice-workspace")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  return result.violations.map((v) => ({
    id: v.id,
    impact: v.impact ?? null,
    nodes: v.nodes.slice(0, 4).map((n) => n.target.join(" ")),
  }));
}

/** Tab through the workspace: order, and whether each focus is visible. */
async function focusWalk(page: Page) {
  await page
    .locator("body")
    .click({ position: { x: 1, y: 1 } })
    .catch(() => {});
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  const order: string[] = [];
  const invisible: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e || e === document.body) return null;
      const s = getComputedStyle(e);
      const ring =
        (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) ||
        s.boxShadow !== "none";
      const label = (e.getAttribute("aria-label") ?? e.innerText ?? e.tagName)
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 30);
      const id = `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.split(" ")[0] : ""} "${label}"`;
      // A focus ring on a visually hidden radio shows on its label.
      const labelRing = (() => {
        const l = e.closest("label");
        if (!l) return false;
        const ls = getComputedStyle(l);
        return ls.outlineStyle !== "none" && parseFloat(ls.outlineWidth) > 0;
      })();
      return {
        id,
        ring: ring || labelRing,
        inWorkspace: !!e.closest(".practice-workspace"),
      };
    });
    if (!info) continue;
    if (order.includes(info.id)) break;
    order.push(info.id);
    if (!info.ring && info.inWorkspace) invisible.push(info.id);
  }
  return { order, invisible };
}

async function runCase(
  browser: Browser,
  browserName: string,
  [label, templateId]: readonly [string, string],
  [width, height]: [number, number],
  { look, theme, name: tone }: LookTheme,
  mode: "account",
) {
  const phone = width < 600;
  const context = await browser.newContext({
    viewport: { width, height },
    colorScheme: theme,
    // Motion is reduced so screenshots are stable; AUDIT_MOTION=1 keeps it.
    reducedMotion:
      process.env.AUDIT_MOTION === "1" ? "no-preference" : "reduce",
    hasTouch: phone,
    isMobile: phone && browserName === "chromium",
  });
  await context.addInitScript("globalThis.__name ??= (f) => f");
  await context.addInitScript(
    ({ theme }) => {
      localStorage.setItem("fixture.parent", "1");
      localStorage.setItem("amp.theme", theme);
      navigator.sendBeacon = () => true;
    },
    { theme },
  );
  const api = await mockApi(context, templateId, look);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(10_000);
  const dir = `${out}/${browserName}/${width}x${height}-${tone}`;
  await mkdir(dir, { recursive: true });
  const record = async (
    state: string,
    before: Awaited<ReturnType<typeof anchors>> | null,
    extra: Partial<Row> = {},
  ) => {
    await settle(page);
    const shifts = await takeShifts(page);
    const after = await anchors(page);
    const moved = before
      ? (Object.keys(after) as (keyof typeof after)[]).filter(
          (k) =>
            before[k] &&
            after[k] &&
            before[k]!.some((v, i) => Math.abs(v - after[k]![i]!) > 1),
        )
      : [];
    const screenshot = `${dir}/${label}-${state}.png`;
    await page.screenshot({ path: screenshot });
    await push({
      browser: browserName,
      case: label,
      template: templateId,
      width,
      height,
      theme: tone,
      mode,
      state,
      cls: browserName === "chromium" ? shifts.cls : null,
      shiftSources: shifts.sources,
      moved: moved.map(
        (k) => `${k} ${JSON.stringify(before![k])}→${JSON.stringify(after[k])}`,
      ),
      findings: unique(await probe(page)),
      screenshot,
      ...extra,
    });
  };
  try {
    await page.goto(`${origin}/practice`, { timeout: 120_000 });
    await page
      .locator(".problem-content .question")
      .waitFor({ timeout: 60_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    // The pass measures the look it says it does.
    await assertLookOnScreen(page, look, `${label} ${width}×${height}`);
    if (label === "choice-randomization") {
      const id = await page
        .locator(".problem-content")
        .getAttribute("data-problem-id");
      const rendered = api.problems.get(id ?? "")?.public;
      assert.equal(rendered?.templateId, "randomization-test-decision");
      assert.equal(rendered?.seed, "tablet-independent-5");
      if (width >= 768)
        assert.deepEqual(
          await problemInView(page),
          [],
          `${label} ${width}×${height}: the complete study and chart fit`,
        );
    }
    if (
      label === "choice-table" ||
      label === "choice-radical" ||
      label === "parts-slots" ||
      label === "work-columns"
    ) {
      // Match the hosted Chromium gutter on overlay-scrollbar hosts. WebKit
      // does not reserve custom scrollbar space until overflow, so use its
      // native scrollbars and keep the same layout and reachability checks.
      if (browserName === "chromium")
        await page.addStyleTag({
          content:
            ".problem-stage::-webkit-scrollbar { width: 15px; height: 15px; }",
        });
      if (label === "choice-radical") {
        const id = await page
          .locator(".problem-content")
          .getAttribute("data-problem-id");
        if (
          api.problems.get(id ?? "")?.public.prompt !==
          String.raw`How many solutions does $\tan\,x=\sqrt{3}$ have with $0\le x<2\pi$?`
        )
          throw new Error("The radical edge case must be the rendered problem");
        if (browserName === "chromium") {
          const reserved = await page
            .locator(".problem-stage")
            .evaluate(
              (stage) => (stage as HTMLElement).offsetWidth - stage.clientWidth,
            );
          if (reserved !== 30)
            throw new Error(
              `Classic scrollbar gutters were not reserved: ${reserved}`,
            );
        }
      }
      if (label === "work-columns") {
        // The widest sum, as the hosted sweep drew it (7.84 + 6.74 there):
        // at 320 px, between the gutters, it ran 16 px past the stage.
        const id = await page
          .locator(".problem-content")
          .getAttribute("data-problem-id");
        assert.equal(
          (
            api.problems.get(id ?? "")?.public.response as {
              diagram?: { answer: unknown[] };
            }
          ).diagram?.answer.length,
          5,
          "Render the sum that reaches the tens: four digits and the point",
        );
      }
      await assertProblemReachable(page, `${label} ${width}×${height}`);
    }
    if (label === "parts-slots") {
      const id = await page
        .locator(".problem-content")
        .getAttribute("data-problem-id");
      assert.equal(
        api.problems.get(id ?? "")?.public.seed,
        "721a617f-1a51-4990-8ce8-4357815eb50e",
        "Render the five-row ordering question captured by the hosted sweep",
      );
      const spacing = await page
        .locator(".multi-part-slots")
        .evaluate((list) => {
          const rows = [...list.children].map((row) =>
            row.getBoundingClientRect(),
          );
          return {
            count: rows.length,
            gap: parseFloat(getComputedStyle(list).rowGap),
            gaps: rows
              .slice(1)
              .map((row, index) => row.top - rows[index]!.bottom),
            trailing: list.getBoundingClientRect().bottom - rows.at(-1)!.bottom,
          };
        });
      assert.equal(
        spacing.count,
        5,
        "The long ordering case has all five rows",
      );
      assert.ok(
        spacing.gaps.every((gap) => Math.abs(gap - spacing.gap) < 0.5) &&
          Math.abs(spacing.trailing) < 0.5,
        `Answer rows use the grid gap without extra prose-list spacing: ${JSON.stringify(spacing)}`,
      );
      if (width >= 768)
        assert.deepEqual(
          await problemInView(page),
          [],
          `${label} ${width}×${height}: the complete question and five answers fit`,
        );
    }
    if (label === "choice-table") {
      const geometry = await page.locator(".question").evaluate((question) => {
        const table = question.querySelector<HTMLElement>(
          ":scope > .math:has(.mtable)",
        )!;
        const range = document.createRange();
        range.setStart(question, 0);
        range.setEndBefore(table);
        const proseBottom = Math.max(
          ...[...range.getClientRects()].map((r) => r.bottom),
        );
        return {
          tableTop: table.getBoundingClientRect().top,
          proseBottom,
        };
      });
      if (geometry.tableTop < geometry.proseBottom)
        throw new Error(
          `Quadratic table shares its prose row: ${JSON.stringify(geometry)}`,
        );
    }
    await watchShifts(page);
    const deep = !full || theme === "light" || width === 390;
    await record("start", null, {
      ...(deep ? { axe: await axe(page) } : {}),
      ...(deep && !phone ? { focus: await focusWalk(page) } : {}),
    });
    if (label.startsWith("work")) {
      // A step of several fields names each box above it, visibly, and its
      // boxes stay level whatever their names' lengths.
      const named = await page.evaluate(() =>
        [...document.querySelectorAll(".work-row")].flatMap((row) => {
          const cells = [
            ...row.querySelectorAll<HTMLElement>(
              ".work-fields > .work-cell, .work-cells > .work-cell",
            ),
          ];
          if (
            cells.length < 2 ||
            !row.querySelector(".work-fields[data-captioned]")
          )
            return [];
          const boxes = cells.map((c) =>
            c
              .querySelector(".work-input, .work-choice, .work-given")!
              .getBoundingClientRect(),
          );
          const captions = cells.map((c) => {
            const e = c.querySelector<HTMLElement>(".work-cell-caption");
            const b = e?.getBoundingClientRect();
            return {
              text: e?.textContent?.trim() ?? "",
              shown: !!b && b.height > 0 && b.width > 0,
            };
          });
          const level = boxes.every(
            (b) =>
              b.top >= boxes[0]!.bottom ||
              b.bottom <= boxes[0]!.top ||
              Math.abs(b.top - boxes[0]!.top) <= 1,
          );
          return [{ captions, level }];
        }),
      );
      if (
        label === "work-captions" ||
        label === "work-steps" ||
        label === "work-derivation"
      )
        assert.ok(named.length > 0, `${label}: a step of several fields`);
      for (const step of named) {
        assert.ok(
          step.captions.every((c) => c.text && c.shown),
          `${label} ${width}×${height}: every field of a step is named: ${JSON.stringify(step.captions)}`,
        );
        assert.ok(
          step.level,
          `${label} ${width}×${height}: a step's boxes are level`,
        );
      }
    }
    if (label === "shape-composer") {
      // Five pieces sit in one tray row at every width, and on a phone the
      // whole problem fits its stage: no scroll to reach a piece.
      const fit = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll(".shape-tray button")];
        const stage = document.querySelector(".problem-stage")!;
        return {
          pieces: buttons.length,
          rows: new Set(
            buttons.map((b) => Math.round(b.getBoundingClientRect().top)),
          ).size,
          overflow: stage.scrollHeight - stage.clientHeight,
        };
      });
      assert.equal(fit.pieces, 5, "The five-piece tray is the rendered stage");
      assert.equal(fit.rows, 1, `${width}×${height}: the tray is one row`);
      if (phone && height >= 700)
        assert.ok(
          fit.overflow <= 1,
          `${width}×${height}: the shape problem fits its stage (${fit.overflow}px over)`,
        );
    }
    // Touch phones answer on AMP's keypad: the system keyboard never rises
    // over the problem for numeric or worked entry.
    if (phone && browserName === "chromium") {
      const raised = await page.evaluate(() =>
        [...document.querySelectorAll("#answer, .work-input")]
          .filter((e) => e.getAttribute("inputmode") !== "none")
          .map((e) => e.getAttribute("aria-label") ?? e.id),
      );
      if (raised.length)
        rows.at(-1)!.findings.push({
          kind: "system-keyboard",
          selector: "input",
          text: raised.join(", ").slice(0, 80),
          detail: "touch entry would raise the system keyboard",
        });
    }
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
    // Hint
    let before = await anchors(page);
    await page
      .getByRole("button", { name: "Hint", exact: true })
      .first()
      .click();
    await page.locator("dialog[open]").waitFor();
    await page.waitForTimeout(150);
    await record("hint", null);
    await page.keyboard.press("Escape");
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await record("hint-closed", before);
    // Lesson
    before = await anchors(page);
    await page
      .getByRole("button", { name: "Lesson", exact: true })
      .first()
      .click();
    await page.locator("dialog[open]").waitFor();
    await page.waitForTimeout(300);
    if (label === "work-steps" && width === 768) {
      // A superscript's invisible KaTeX box overlapped this part of the chip.
      const word = page.locator("dialog[open] .key-words").getByRole("button", {
        name: "scientific notation, what does this mean?",
        exact: true,
      });
      const box = (await word.boundingBox())!;
      await page.mouse.click(
        box.x + box.width / 2 - 21,
        box.y + box.height / 2,
      );
      const card = page.locator(".term-dialog[open]");
      await card
        .getByRole("heading", { name: "scientific notation", exact: true })
        .waitFor();
      await card.getByRole("button", { name: "Close", exact: true }).click();
      await card.waitFor({ state: "detached" });
    }
    await record("lesson", null, deep ? { axe: await axeDialog(page) } : {});
    await page.keyboard.press("Escape");
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await record("lesson-closed", before);
    // The keypad's room: opening it moves nothing, each entry it walks to
    // is shown above it, and closing it leaves a fitting problem unscrolled.
    if (label.startsWith("work") && phone)
      await assertKeypadRoom(page, `${label} ${width}×${height} ${tone}`, dir);
    // Wrong
    before = await anchors(page);
    await fill(page, label);
    await record("filled", before);
    // The composer's review redraws the board above the feedback sheet; its
    // own suite (verify-shape-composer-ui.ts) checks those states.
    if (label !== "shape-composer") {
      before = await anchors(page);
      api.grade = false;
      const check = visibleCheck(page);
      if (!(await check.isEnabled()))
        throw new Error("Check stayed disabled after fill");
      await check.click();
      await page.locator(".feedback.incorrect").waitFor();
      await page.waitForTimeout(300);
      await record("incorrect", before, deep ? { axe: await axe(page) } : {});
      // Right
      await page.locator(".next-action").click();
      await page.locator(".feedback").waitFor({ state: "detached" });
      await page.waitForTimeout(200);
      await takeShifts(page);
      const slotBoxes = () =>
        page.locator(".multi-part-slots").evaluate((list) => {
          const scroll = list.closest(".problem-stage")!.scrollTop;
          return [
            ...list.querySelectorAll(
              ".multi-part-slot-label, .multi-part-blank",
            ),
          ].map((element) => {
            const r = element.getBoundingClientRect();
            return [r.x, r.y + scroll, r.width, r.height].map(Math.round);
          });
        });
      const unfilledSlots = label === "parts-slots" ? await slotBoxes() : null;
      if (unfilledSlots) await record("long-options", null);
      before = await anchors(page);
      await fill(page, label);
      if (unfilledSlots) {
        assert.deepEqual(
          await slotBoxes(),
          unfilledSlots,
          "Choosing long options preserves the label and picker positions",
        );
        await record("long-options-filled", before);
      }
      before = await anchors(page);
      api.grade = true;
      await visibleCheck(page).click();
      await page.locator(".feedback.correct").waitFor();
      await page.waitForTimeout(1300);
      await record("correct", before);
      if (unfilledSlots)
        assert.deepEqual(
          await slotBoxes(),
          unfilledSlots,
          "Feedback preserves the label and picker positions",
        );
      const why = page.getByRole("button", { name: "See why", exact: true });
      if (await why.count()) {
        before = await anchors(page);
        await why.first().click();
        await page.waitForTimeout(200);
        await record(
          "see-why",
          (await page.locator("dialog[open]").count()) ? null : before,
        );
        if (await page.locator("dialog[open]").count()) {
          await page.keyboard.press("Escape");
        }
      }
      // Skip
      await page.locator(".next-action").click();
      await page.locator(".feedback").waitFor({ state: "detached" });
      await page.waitForTimeout(200);
      await takeShifts(page);
      before = await anchors(page);
      const skip = page.getByRole("button", { name: /Skip/ }).first();
      await skip.click();
      await page.locator(".feedback.skipped").waitFor();
      await page.waitForTimeout(300);
      await record("skipped", before);
    }
  } catch (error) {
    const screenshot = `${dir}/${label}-error.png`;
    await page.screenshot({ path: screenshot }).catch(() => {});
    await push({
      browser: browserName,
      case: label,
      template: templateId,
      width,
      height,
      theme: tone,
      mode,
      state: "error",
      cls: null,
      shiftSources: [],
      moved: [],
      findings: [],
      error: String(error).slice(0, 400),
      screenshot,
    });
  }
  if (errors.length)
    await push({
      browser: browserName,
      case: label,
      template: templateId,
      width,
      height,
      theme: tone,
      mode,
      state: "page-errors",
      cls: null,
      shiftSources: [],
      moved: [],
      findings: [],
      error: errors.join(" | ").slice(0, 400),
      screenshot: "",
    });
  await context.close();
}

/** Stage and keypad geometry while walking a worked problem's entries. */
const stageState = (page: Page) =>
  page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>(".problem-stage")!;
    const s = stage.getBoundingClientRect();
    const pad = document.querySelector(".work-keypad")?.getBoundingClientRect();
    const field = document.activeElement?.closest(".work-entry");
    const f = field?.getBoundingClientRect();
    return {
      scrollTop: stage.scrollTop,
      overflow: stage.scrollHeight - stage.clientHeight,
      top: s.top + stage.clientTop,
      question: document
        .querySelector(".problem-content .question")!
        .getBoundingClientRect().top,
      padTop: pad?.top ?? null,
      field: f ? { top: f.top, bottom: f.bottom } : null,
    };
  });

async function assertKeypadRoom(page: Page, where: string, dir: string) {
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await settle(page);
  await takeShifts(page);
  const closed = await stageState(page);
  const first = page.locator(".problem-stage .work-input").first();
  if (!(await first.count())) return;
  // The entry is its box and, for an expression, the typeset line under it:
  // the keypad keeps both in view (StructuredWorkInput).
  const box = (await first
    .locator(
      "xpath=ancestor::*[contains(concat(' ', @class, ' '), ' work-entry ')][1]",
    )
    .boundingBox())!;
  await first.tap();
  await page.locator(".work-keypad").waitFor();
  await settle(page);
  const opened = await stageState(page);
  assert.ok(opened.field && opened.padTop !== null, `${where}: entry active`);
  assert.ok(
    opened.field!.bottom <= opened.padTop! + 0.5,
    `${where}: the first entry is hidden by the keypad`,
  );
  // An entry the keypad leaves uncovered never scrolls the problem.
  if (box.y + box.height <= opened.padTop! - 12)
    assert.equal(
      opened.question,
      closed.question,
      `${where}: opening the keypad moved the problem`,
    );
  await page.screenshot({ path: `${dir}/${where.split(" ")[0]}-keypad.png` });
  // Next walks every entry; each one shows above the keypad, and the last
  // step can always scroll there.
  const next = page.locator('.work-keypad [data-key="next"]');
  const walk = async (stopAtLast: boolean) => {
    for (let n = 0; n < 40 && (await next.count()); n++) {
      const state = await stageState(page);
      if (state.field && state.padTop !== null) {
        assert.ok(
          state.field.bottom <= state.padTop + 0.5,
          `${where}: entry ${n + 1} is hidden by the keypad ${JSON.stringify(state)}`,
        );
        assert.ok(
          state.field.top >= state.top - 0.5,
          `${where}: entry ${n + 1} is above the stage ${JSON.stringify(state)}`,
        );
      }
      if ((await next.textContent())?.trim() === "Done") {
        if (stopAtLast) return;
        await page.screenshot({
          path: `${dir}/${where.split(" ")[0]}-keypad-last.png`,
        });
      }
      // As fill() does: WebKit's emulated tap does not click a key whose
      // pointerdown is prevented (the keypad keeps focus in the entry).
      await next.click();
      await settle(page);
    }
  };
  await walk(true);
  // Tapping straight back to the first entry, while it shows above the
  // keypad, keeps the keypad's room: nothing drops under the finger.
  const last = await stageState(page);
  const back = (await first.boundingBox())!;
  if (
    last.padTop !== null &&
    back.y >= last.top &&
    back.y + back.height <= last.padTop - 12
  ) {
    await first.tap();
    await settle(page);
    const again = await stageState(page);
    assert.ok(again.padTop !== null, `${where}: the keypad stays open`);
    assert.equal(
      again.question,
      last.question,
      `${where}: tapping from entry to entry moved the problem`,
    );
    await walk(true);
  }
  await walk(false);
  await page.locator(".work-keypad").waitFor({ state: "detached" });
  await settle(page);
  const after = await stageState(page);
  // The keypad's room goes with it: no scroll range is left behind.
  assert.ok(
    after.overflow <= closed.overflow,
    `${where}: closing the keypad left ${after.overflow - closed.overflow}px of room`,
  );
  if (closed.overflow <= 0)
    assert.equal(
      after.scrollTop,
      0,
      `${where}: a fitting problem stays scrolled`,
    );
  const { cls, sources } = await takeShifts(page);
  assert.ok(
    cls <= 0.001,
    `${where}: the keypad shifted layout ${cls.toFixed(4)} ${sources.join(",")}`,
  );
  await page.locator(".problem-stage").evaluate((stage) => {
    stage.scrollTop = 0;
  });
}

async function axeDialog(page: Page) {
  const result = await new AxeBuilder({ page })
    .include("dialog[open]")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  return result.violations.map((v) => ({
    id: v.id,
    impact: v.impact ?? null,
    nodes: v.nodes.slice(0, 4).map((n) => n.target.join(" ")),
  }));
}

/** The probe's inline-target and glyph rules, on known markup: a word with
 * a 44 px invisible hit area passes and one without fails; a hidden "?"
 * badge is exempt from the text size and a hidden letter is not. */
async function probeSelfTest(browser: Browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 600 } });
  await page.addInitScript("globalThis.__name ??= (f) => f");
  const sentence = (hitArea: boolean) =>
    `<main class="practice-workspace"><style>
      .t{display:inline;position:relative;padding:0;border:0;background:none;font:inherit}
      ${hitArea ? ".t::after{content:'';position:absolute;left:50%;top:50%;width:max(100%,44px);height:44px;transform:translate(-50%,-50%)}" : ""}
      .m{font-size:9px}
    </style><p style="font:16px/1.5 sans-serif;margin:120px 20px">Find the
      <button class="t" aria-label="ratio, what does this mean?">ratio<span class="m" aria-hidden="true">?</span></button>
      of the two lengths <span class="m" aria-hidden="true">A</span>.</p></main>`;
  // tsx names functions with __name; probe() runs in the page.
  const shim = "globalThis.__name ??= (f) => f";
  await page.setContent(sentence(true));
  await page.evaluate(shim);
  const passing = await probe(page);
  await page.setContent(sentence(false));
  await page.evaluate(shim);
  const failing = await probe(page);
  // A word whose hit area ends a fraction of a pixel past the viewport's
  // bottom (its point 21 px down, 0.43 px inside, rounds onto the edge) is off screen, not a
  // miss. A word whose area covers part of a boxed control's visible box
  // takes that control's presses: rejected.
  await page.setContent(sentence(true));
  await page.evaluate(shim);
  await page.locator("p").evaluate((p) => {
    const word = p.querySelector(".t")!.getBoundingClientRect();
    const centre = word.top + word.height / 2;
    (p as HTMLElement).style.marginTop =
      `${120 + innerHeight - 21 - 0.43 - centre}px`;
  });
  const atEdge = await probe(page);
  await page.setContent(
    sentence(true).replace(
      "</p></main>",
      '</p><button style="display:block;margin:-115px 0 0 20px;width:200px;height:48px">Check</button></main>',
    ),
  );
  await page.evaluate(shim);
  const overButton = await probe(page);
  // A small inline control below the fold, and a row of small inline
  // controls whose neighbours cover each other, are still caught; a hidden
  // "$" beside an input (no named control around it) is still text.
  await page.setContent(`<main class="practice-workspace"><style>
      .s{display:inline-flex;width:20px;height:24px;padding:0;border:0}
      .m{font-size:9px}</style>
      <p style="width:120px;margin:20px">${Array.from({ length: 12 }, (_, i) => `<button class="s">${i}</button>`).join("")}</p>
      <p style="margin-top:900px">Below <button class="s">x</button> the fold</p>
      <p><span class="m" aria-hidden="true">$</span><input aria-label="Dollars"></p></main>`);
  await page.evaluate(shim);
  const crowded = await probe(page);
  // Stretchable KaTeX paths may extend beyond a clipping box. Removing that
  // clip, or moving the visible box offscreen, must still report overflow.
  await page.setContent(`<main class="practice-workspace">
    <span class="katex" style="display:block;width:28px">
      <span class="hide-tail" style="display:block;width:28px;height:24px;overflow:hidden">
        <svg width="500" height="24"><path d="M0 0H500V24H0Z"/></svg>
      </span>
    </span></main>`);
  await page.evaluate(shim);
  const clippedSvg = await probe(page);
  await page.locator(".hide-tail").evaluate((e) => {
    (e as HTMLElement).style.overflow = "visible";
  });
  const visibleSvg = await probe(page);
  await page.locator(".hide-tail").evaluate((e) => {
    (e as HTMLElement).style.overflow = "hidden";
    (e as HTMLElement).style.marginLeft = "380px";
  });
  const offscreenClip = await probe(page);
  // A scrollport's bottom edge is exclusive: a partly visible input whose
  // centre lies exactly on that edge is below the fold, not under the dock.
  for (const offset of [0, 0.515625]) {
    await page.setContent(`<main class="practice-workspace" style="position:relative">
    <div id="scroller" style="height:${100 + Math.ceil(offset)}px;width:220px;overflow:auto">
      <input aria-label="Scrollable answer" style="display:block;box-sizing:border-box;margin:${76 + offset}px 0 0;width:160px;height:48px;font:16px sans-serif">
      <div style="height:100px"></div>
    </div>
    <button style="display:block;width:220px;height:48px;font:16px sans-serif">Check</button>
  </main>`);
    await page.evaluate(shim);
    const boundaryControl = await probe(page);
    assert.equal(
      boundaryControl.some((f) => f.kind === "covered-control"),
      false,
      "Probe must recognize a control at the scrollport's clipped bottom edge",
    );
    await page.locator("#scroller").evaluate((el) => {
      el.scrollTop = 48;
    });
    const revealedControl = await probe(page);
    assert.equal(
      revealedControl.some((f) => f.kind === "covered-control"),
      false,
      "Scrolling must reveal the control's own hit target",
    );
    await page.locator(".practice-workspace").evaluate((el) => {
      const cover = document.createElement("div");
      cover.style.cssText =
        "position:absolute;top:28px;left:0;width:220px;height:48px;background:white";
      el.append(cover);
    });
    const obscuredControl = await probe(page);
    assert.equal(
      obscuredControl.some((f) => f.kind === "covered-control"),
      true,
      "Probe must still reject a genuinely covered control inside the scrollport",
    );
  }
  // A problem that fits its stage: an empty reservation below it (padding,
  // a min-height) that makes the stage scroll is caught; a problem that
  // really is taller than its stage is not.
  const stage = (inner: string) =>
    page.setContent(`<main class="practice-workspace">
      <div class="problem-stage" style="height:300px;overflow:auto">
        <div class="problem-content" style="padding:20px 6px">
          <h2 class="question" style="margin:0;font:20px/1.4 sans-serif">Fill in the steps</h2>
          ${inner}
        </div>
      </div></main>`);
  await stage(
    `<div class="work" style="padding-bottom:272px"><input aria-label="Step" style="display:block;height:48px"></div>`,
  );
  await page.evaluate(shim);
  const reserved = await probe(page);
  await stage(
    `<div class="work" style="min-height:400px"><input aria-label="Step" style="display:block;height:48px"></div>`,
  );
  await page.evaluate(shim);
  const minHeight = await probe(page);
  await stage(
    `<div class="work"><input aria-label="Step" style="display:block;height:48px"></div>`,
  );
  await page.evaluate(shim);
  const fitting = await probe(page);
  await stage(
    `<div class="work"><input aria-label="Step" style="display:block;height:400px"></div>`,
  );
  await page.evaluate(shim);
  const tall = await probe(page);
  // A result mark's ring: a 3 px spread shadow at a scroller's very edge is
  // cut on two sides; with room inside the scroller it is whole. An inset
  // ring is inside the mark and can't be cut.
  const markIn = (room: number, shadow: string) =>
    page.setContent(`<main class="practice-workspace"><div class="feedback" style="padding:16px">
      <div style="overflow:auto;height:120px;margin:-${room}px;padding:${room}px">
        <span class="result-mark" style="display:block;width:38px;height:38px;border-radius:50%;box-shadow:${shadow}">✕</span>
      </div></div></main>`);
  await markIn(0, "0 0 0 3px oklch(0.6 0.2 40), 0 4px 0 3px rgb(0, 0, 0)");
  await page.evaluate(shim);
  const cutMark = await probe(page);
  await markIn(8, "0 0 0 3px oklch(0.6 0.2 40), 0 4px 0 3px rgb(0, 0, 0)");
  await page.evaluate(shim);
  const roomyMark = await probe(page);
  await markIn(0, "inset 0 0 0 3px oklch(0.6 0.2 40)");
  await page.evaluate(shim);
  const insetMark = await probe(page);
  await page.close();
  const clippedMark = (f: Finding[]) =>
    f.filter((x) => x.kind === "clipped-mark").map((x) => x.detail);
  if (
    clippedMark(cutMark).join() !==
    "the mark's ring is cut by 3.0px at the left, 3.0px at the top"
  )
    throw new Error(
      `Probe misreads a ring cut at a scroller's edge: ${clippedMark(cutMark)}`,
    );
  if (clippedMark(roomyMark).length || clippedMark(insetMark).length)
    throw new Error(
      `Probe flags a ring drawn whole: ${[...clippedMark(roomyMark), ...clippedMark(insetMark)]}`,
    );
  const needless = (f: Finding[]) =>
    f.some((x) => x.kind === "needless-scroll");
  if (!needless(reserved) || !needless(minHeight))
    throw new Error(
      "Probe misses a reservation that scrolls a fitting problem",
    );
  if (needless(fitting) || needless(tall))
    throw new Error("Probe flags a stage whose scroll range is its content");
  if (clippedSvg.some((f) => f.kind === "horizontal-overflow"))
    throw new Error("Probe measures a clipped SVG tail as visible overflow");
  if (
    !visibleSvg.some(
      (f) => f.kind === "horizontal-overflow" && f.selector === "path",
    )
  )
    throw new Error("Probe misses an unclipped SVG path outside the viewport");
  if (
    !offscreenClip.some(
      (f) =>
        f.kind === "horizontal-overflow" && f.selector === "span.hide-tail",
    )
  )
    throw new Error("Probe exempts an offscreen visible clipping box");
  const kinds = (f: Finding[]) => f.map((x) => `${x.kind}:${x.text}`);
  const small = crowded
    .filter((f) => f.kind === "small-target")
    .map((f) => f.text);
  if (!small.includes("6") || !small.includes("x"))
    throw new Error(
      `Probe misses crowded or off-screen inline controls: ${small}`,
    );
  if (!crowded.some((f) => f.kind === "tiny-text" && f.text === "$"))
    throw new Error(
      "Probe exempts a hidden symbol that is not inside a named control",
    );
  if (passing.some((f) => f.kind === "small-target"))
    throw new Error(
      `Probe rejects an inline word with a 44 px hit area: ${kinds(passing)}`,
    );
  if (!failing.some((f) => f.kind === "small-target"))
    throw new Error("Probe accepts an inline word without a hit area");
  if (atEdge.some((f) => f.kind === "small-target"))
    throw new Error(
      `Probe rejects a word whose hit area ends at the viewport's edge: ${kinds(atEdge)}`,
    );
  if (
    !overButton.some(
      (f) => f.kind === "small-target" && /overlaps button/.test(f.detail),
    )
  )
    throw new Error(
      `Probe accepts a word whose hit area covers a button: ${kinds(overButton)}`,
    );
  if (passing.some((f) => f.kind === "tiny-text" && f.text === "?"))
    throw new Error("Probe holds a hidden icon glyph to the text size");
  if (!passing.some((f) => f.kind === "tiny-text" && f.text === "A"))
    throw new Error("Probe exempts a hidden letter from the text size");
}

const started = Date.now();
try {
  for (const name of browsers) {
    const browser = await ({ chromium, webkit } as const)[
      name as "chromium" | "webkit"
    ].launch();
    await probeSelfTest(browser);
    const jobs: (() => Promise<void>)[] = [];
    for (const size of sizes)
      for (const pass of passes)
        for (const c of cases)
          jobs.push(() => runCase(browser, name, c, size, pass, "account"));
    // Long questions and answer rows must fit the narrow landscape column.
    // Explicit viewport filters already describe their own requested coverage.
    const landscapeCases = cases.filter(
      ([label]) => label === "choice-randomization" || label === "parts-slots",
    );
    if (
      !process.env.AUDIT_SIZES &&
      !sizes.some(([w, h]) => w === 1024 && h === 768)
    )
      for (const studyCase of landscapeCases)
        for (const pass of calmPasses)
          jobs.push(() =>
            runCase(browser, name, studyCase, [1024, 768], pass, "account"),
          );
    // The phone where a fitting worked diagram once scrolled (a Galaxy in
    // Chrome, 384×688 CSS px): the problem fits, so the stage must not scroll.
    if (!process.env.AUDIT_SIZES)
      for (const phoneCase of cases.filter(
        ([label]) => label === "work-diagram",
      ))
        for (const pass of calmPasses)
          jobs.push(() =>
            runCase(browser, name, phoneCase, [384, 688], pass, "account"),
          );
    // A 360 px phone, where the five-piece tray once wrapped to two rows
    // and the problem needed a scroll.
    if (!process.env.AUDIT_SIZES)
      for (const phoneCase of cases.filter(
        ([label]) => label === "shape-composer",
      ))
        for (const pass of calmPasses)
          jobs.push(() =>
            runCase(browser, name, phoneCase, [360, 740], pass, "account"),
          );
    let next = 0;
    await Promise.all(
      Array.from({ length: workers }, async () => {
        while (next < jobs.length) {
          const job = jobs[next++]!;
          await job();
          if (next % 20 === 0)
            console.log(`${name}: ${next}/${jobs.length} cases`);
        }
      }),
    );
    await browser.close();
  }
} finally {
  await writeFile(`${out}/results.json`, JSON.stringify(rows, null, 1));
  await vite.close();
}
// A compact summary: counts per finding kind, worst offenders, CLS.
const counts = new Map<string, number>();
for (const r of rows)
  for (const f of r.findings) counts.set(f.kind, (counts.get(f.kind) ?? 0) + 1);
/** Problem states: nothing in the workspace may move between them. */
const steady = new Set([
  "hint-closed",
  "lesson-closed",
  "filled",
  "long-options-filled",
  "incorrect",
  "correct",
  "skipped",
]);
const failures = rows.flatMap((r) => {
  const where = `${r.browser} ${r.width}x${r.height} ${r.theme} ${r.mode} ${r.case} ${r.state}`;
  return [
    ...(r.error ? [`${where}: ${r.error}`] : []),
    ...r.findings.map(
      (f) => `${where}: ${f.kind} ${f.selector} "${f.text}" ${f.detail}`,
    ),
    ...(steady.has(r.state) && ((r.cls ?? 0) > 0.001 || r.moved.length)
      ? [
          `${where}: layout shift ${(r.cls ?? 0).toFixed(4)} ${r.shiftSources.join(",")} ${r.moved.join("; ")}`,
        ]
      : []),
    ...(r.axe ?? []).map(
      (a) => `${where}: axe ${a.id} (${a.impact}) ${a.nodes.join(" | ")}`,
    ),
    ...(r.focus?.invisible ?? []).map((f) => `${where}: invisible focus ${f}`),
  ];
});
console.log({
  seconds: Math.round((Date.now() - started) / 1000),
  states: rows.length,
  errors: rows.filter((r) => r.error).length,
  shifted: rows.filter((r) => (r.cls ?? 0) > 0.001 || r.moved.length).length,
  findings: Object.fromEntries(counts),
});
if (!full) {
  if (failures.length) {
    console.error(failures.slice(0, 60).join("\n"));
    console.error(
      `${failures.length} practice polish failure(s); screenshots in ${out}`,
    );
    process.exitCode = 1;
  } else
    console.log(
      `Practice polish: ${rows.length} states across ${cases.length} response surfaces, ${sizes.length} sizes, ${passes.map((pass) => pass.name).join("/")} and ${browsers.join("+")} passed: no overflow, no shift, 44 px targets, one-line actions, unclipped feedback, visible review, no raw TeX, axe clean; screenshots in ${out}`,
    );
}
