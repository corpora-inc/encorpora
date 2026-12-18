import { practiceStateFixture } from "./lib/practice-state-fixture";
import { secureChromium } from "../browser-security.mjs";
import assert from "node:assert/strict";
import {
  openLayers,
  openOf,
  waitForLayers,
  waitForMapView,
  waitForSkills,
} from "./layer-probe";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdir, realpath } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import {
  chromium as rawChromium,
  firefox,
  webkit,
  type Page,
} from "playwright";
const chromium = secureChromium(rawChromium);
import { problemLesson } from "../src/content/problem-lessons";
import { skillTitle, skills } from "../src/curriculum/catalog";
import { generateProblem, templates } from "../src/math/engine";
import { retentionNotice } from "../src/family/contracts";
import { fixtureMe } from "./me-fixture";
import { FREE_ONLINE_PROBLEMS } from "../src/learning/free-allowance";
import {
  defaultPracticeSettings,
  practiceChangeSchema,
  type PracticeSettings,
} from "../src/learning/practice-settings";

// Synthetic identities and progress; real routes, catalog, layout, WebGL, and controls.
const authPath = fileURLToPath(new URL("../src/web/auth.ts", import.meta.url));
const source = `export async function accessSession(){return window.pathwaysAccount ? {token:window.pathwaysAccount,accountId:window.pathwaysAccount} : null;}export function onSessionChanged(fn){const handler=()=>accessSession().then(fn);window.addEventListener('pathways-session',handler);return()=>window.removeEventListener('pathways-session',handler);}export async function signIn(){}export async function signOut(){}export function notifyDeviceSessionChanged(){}export function notifyAccountSessionChanged(){}export async function authConfig(){return {mode:'accounts',passwords:true,providers:[]};}`;
const vite = await createServer({
  cacheDir: process.env.AMP_VITE_CACHE_DIR ?? "artifacts/vite-pathways",
  plugins: [
    {
      name: "pathways-proof-auth",
      enforce: "pre",
      load(id) {
        return id.split("?")[0] === authPath ? source : undefined;
      },
    },
  ],
  server: {
    host: "127.0.0.1",
    port: Number(process.env.AMP_WEB_PORT ?? 0),
    strictPort: true,
    // Other work edits src/web while this runs: no reload mid-proof.
    hmr: false,
    fs: { allow: [process.cwd(), await realpath("node_modules")] },
  },
});
await vite.listen();
const address = vite.httpServer!.address();
assert(address && typeof address !== "string");
const origin = `http://127.0.0.1:${address.port}`;
const browser = await (
  process.env.AMP_MAP_BROWSER === "webkit"
    ? webkit
    : process.env.AMP_MAP_BROWSER === "firefox"
      ? firefox
      : chromium
).launch();
const output = process.env.AMP_MAP_OUTPUT ?? "artifacts/pathways";
await mkdir(output, { recursive: true });
const target = skills.find((s) => s.id === "nonlinear-systems")!;
const other = skills.find((s) => s.id === "nonlinear-intersection-count")!;
const FAMILY_ID = "5b9f0f70-3d8e-45e4-a5f1-bbb98ee213d5";
/** The map's address: a signed-in parent's child has their own
 * (`/family/<family>/kids/<learner>/pathways`, features/spaces/identity.ts);
 * yourself and a guest have `/pathways`, with or without a skill open over
 * it (the skill's own address is its lesson page). */
const assertMap = (pathname: string) =>
  assert.match(
    pathname,
    new RegExp(`^/(?:pathways|family/${FAMILY_ID}/kids/[^/]+/pathways)$`),
  );
function me(account: string, learnerCount = 2, self = false) {
  // Learning for themselves: their own map at /pathways, where they practice
  // (a parent's child's map is the child's to read, never to practice from).
  if (self) {
    const parent = parentMe(account, 1);
    return {
      ...parent,
      // Not a child: the adult's own learner, in the family's practice list
      // (as the server lists it) and in none of the children.
      learners: [],
      family: {
        ...parent.family,
        learners: parent.family.learners.map((learner) => ({
          ...learner,
          adult: true,
        })),
      },
      next: "practice",
      adultPractice: {
        eligible: true,
        learner: { id: `${account}-a`, name: "Sample learner A", active: true },
      },
    };
  }
  return parentMe(account, learnerCount);
}
function parentMe(account: string, learnerCount: number) {
  return fixtureMe(
    {
      consent: {
        status: "active",
        policyVersion: "fixture",
        recordedAt: null,
        withdrawnAt: null,
      },
      learners: [
        {
          id: `${account}-a`,
          name: "Sample learner A",
          birthYear: 2016,
          deletedAt: null,
          access: [],
          stripeLinked: false,
          canPractice: true,
        },
        {
          id: `${account}-b`,
          name: "Sample learner B",
          birthYear: 2014,
          deletedAt: null,
          access: [],
          stripeLinked: false,
          canPractice: false,
        },
      ].slice(0, learnerCount),
      retained: retentionNotice,
    },
    account,
  );
}
/** The family's own projection: each child the family holds, readable. */
function familyProjection(learnerCount: number) {
  const capabilities = {
    readProgress: true,
    readWorkbooks: false,
    createWorkbook: false,
    recordWorkbook: false,
    practiceHere: false,
    continuePurchase: false,
    purchase: false,
    rename: false,
    changeBirthYear: false,
    changePracticeSettings: false,
    allowAiHelp: false,
    manageConsent: false,
    delete: false,
    readGrades: false,
    editGrades: false,
    manageDevices: false,
  };
  const child = (id: string, name: string, birthYear: number) => ({
    id,
    name,
    birthYear,
    gradeLevel: null,
    access: {
      grants: [],
      hasAccess: false,
      canPractice: true,
      learningAllowed: true,
      freeAllowance: {
        problems: { total: 100, used: 0, remaining: 100 },
        workbooks: { total: 0, earned: 0, made: 0, available: 0, nextAt: null },
      },
    },
    week: { minutes: 0, problems: 0, lastPracticed: null },
    nextUp: { kind: "adaptive-practice", learnerId: id, task: null },
    capabilities,
    classes: [],
    paths: {
      progress: `/api/v1/learners/${id}/progress`,
      workbooks: null,
      practiceHere: null,
      continue: null,
    },
  });
  return {
    familyId: FAMILY_ID,
    displayName: null,
    holderName: null,
    role: "holder",
    teachingPlace: null,
    capabilities: {
      readFamily: true,
      addChildren: true,
      manageConsent: true,
      manageBilling: true,
      inviteSecondParent: true,
      manageSecondParent: true,
      readTeaching: false,
      askInsights: false,
    },
    children: [
      child("parent-one-a", "Sample learner A", 2016),
      child("parent-one-b", "Sample learner B", 2014),
    ].slice(0, learnerCount),
    today: {
      date: "2026-11-14",
      tasks: [],
      week: {
        from: "2026-11-09",
        minutes: 0,
        problems: 0,
        skills: 0,
        objectives: 0,
        working: 0,
        students: learnerCount,
      },
    },
  };
}
async function fixture(
  page: Page,
  {
    signedIn = true,
    failProgress = false,
    catalogSkills = skills,
    learnerCount = 2,
    selectedLearnerId = "parent-one-a" as string | null,
    self = false,
  } = {},
) {
  const batches: { templateId?: string }[] = [];
  const practice = new Map<string, PracticeSettings>();
  await page.addInitScript(
    ({ signedIn, selectedLearnerId }) => {
      (window as any).pathwaysAccount = signedIn ? "parent-one" : null;
      // This proof is of the 3D map: the grades view is the default (Q-212).
      localStorage.setItem("amp.pathways-view", "3d");
      // The device's learner, per account (learner-store.ts, version 2).
      localStorage.setItem(
        "amp.learner",
        JSON.stringify({
          state: {
            learners: selectedLearnerId
              ? { "parent-one": selectedLearnerId }
              : {},
          },
          version: 2,
        }),
      );
    },
    { signedIn, selectedLearnerId },
  );
  await page.route("**/api/v1/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith("/practice-state")) {
      const learnerId = pathname.split("/").at(-2)!;
      let state = practice.get(learnerId) ?? defaultPracticeSettings();
      if (route.request().method() === "POST") {
        const change = practiceChangeSchema.parse(
          route.request().postDataJSON(),
        );
        assert.equal(change.kind, "focus");
        assert.equal(change.revision, state.revision);
        if (change.kind === "focus") {
          state = {
            ...state,
            revision: state.revision + 1,
            focusSkillId: change.skillId,
          };
          practice.set(learnerId, state);
        }
      }
      return route.fulfill({ json: practiceStateFixture(state) });
    }
    if (/\/catalog(?:\/map)?$/.test(pathname))
      return route.fulfill({
        json: {
          skills: catalogSkills,
          templates,
          lessons: [],
          mode: "hosted",
          trial: { free: 100, placement: 20 },
        },
      });
    if (pathname.endsWith("/auth-config"))
      return route.fulfill({
        json: { mode: "accounts", passwords: true, providers: [] },
      });
    if (pathname.endsWith("/events"))
      return route.fulfill({ status: 204, body: "" });
    // The parent's family: a child's map is at its own address in it
    // (/family/<family>/kids/<learner>/pathways), so choosing a learner opens
    // that address.
    if (pathname.endsWith("/v1/families"))
      return route.fulfill({
        json: {
          families: [
            {
              familyId: FAMILY_ID,
              displayName: null,
              classId: null,
              orgId: null,
              role: "holder",
              teachingPlace: null,
              capabilities: { readFamily: true, readTeaching: false },
            },
          ],
          next: null,
        },
      });
    if (pathname.endsWith(`/v1/families/${FAMILY_ID}`))
      return route.fulfill({ json: familyProjection(learnerCount) });
    if (pathname.endsWith("/me"))
      return route.fulfill({
        json: me(
          route.request().headers().authorization?.replace("Bearer ", "") ??
            "parent-one",
          learnerCount,
          self,
        ),
      });
    if (pathname.includes("/problem-lessons/"))
      return route.fulfill({
        json: {
          lesson: problemLesson(pathname.split("/").pop()!, "atlas-proof"),
        },
      });
    if (pathname.endsWith("/books"))
      return route.fulfill({ json: { books: [] } });
    if (pathname.endsWith("/batches")) {
      const body = route.request().postDataJSON() as { templateId?: string };
      if (body.templateId)
        assert.equal(
          practice.get(pathname.split("/").at(-2)!)?.focusSkillId,
          templates.find((entry) => entry.id === body.templateId)?.skillId,
          "explicit pathway practice saves the selected skill before requesting a problem",
        );
      batches.push(body);
      return route.fulfill({
        json: {
          problems: [
            {
              ...generateProblem(
                body.templateId ?? "nonlinear-system-read",
                "pathways-ui",
              ).public,
            },
          ],
          lesson: null,
        },
      });
    }
    if (pathname.endsWith("/progress"))
      return route.fulfill(
        failProgress
          ? { status: 503, json: { error: "unavailable" } }
          : {
              json: {
                asOf: new Date().toISOString(),
                skills: pathname.includes("parent-one-a")
                  ? [
                      {
                        skillId: target.id,
                        attempts: 25,
                        independentCorrect: 20,
                        independentOccasions: 0,
                        status: "practicing",
                        reviewDueAt: null,
                      },
                      {
                        skillId: other.id,
                        attempts: 6,
                        independentCorrect: 5,
                        independentOccasions: 2,
                        status: "review-ready",
                        reviewDueAt: null,
                      },
                    ]
                  : [],
              },
            },
      );
    // One skill, for the skill layer: the learner's counts and answers.
    if (/\/learners\/[^/]+\/skills\//.test(pathname)) {
      const skillId = pathname.split("/").at(-1)!;
      const counts =
        pathname.includes("parent-one-a") && skillId === target.id
          ? { attempts: 25, independentCorrect: 20, status: "practicing" }
          : { attempts: 0, independentCorrect: 0, status: "new" };
      return route.fulfill({
        json: {
          skillId,
          evidence: { ...counts, lastPracticedAt: null },
          work: [],
        },
      });
    }
    if (pathname.endsWith("/frontier"))
      return route.fulfill({
        json: {
          expected: 4,
          overall: { level: 7, sd: 0.7, answered: 30, independent: 24 },
          strands: {
            algebra: { level: 9, sd: 0.6, answered: 10, independent: 8 },
            number: { level: 5, sd: 0.5, answered: 20, independent: 16 },
          },
        },
      });
    return route.fulfill({
      status: 404,
      json: { error: "fixture_not_implemented" },
    });
  });
  return batches;
}
async function noOverflow(page: Page) {
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    ),
    false,
    `horizontal overflow: ${JSON.stringify(
      await page.evaluate(() => ({
        viewport: innerWidth,
        offenders: [...document.querySelectorAll(".pathways *")]
          .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
          .map((el) => ({
            tag: el.tagName,
            cls: el.className,
            text: el.textContent?.slice(0, 90),
            right: el.getBoundingClientRect().right,
          }))
          .slice(0, 12),
      })),
    )}`,
  );
  const bad = await page
    .locator(
      ".pathways button,.pathways select,.pathways input,.pathways-go,.pathways li a",
    )
    .evaluateAll((elements) =>
      elements
        .filter((el) => {
          const height = el.getBoundingClientRect().height;
          return height > 0 && height < 43;
        })
        .map((el) => el.textContent),
    );
  assert.deepEqual(bad, [], "44px controls");
  const learner = page
    .locator(".pathways-status")
    .getByRole("button", { name: /^Learner/ });
  if (await learner.count()) {
    assert(
      (await learner
        .locator("[data-word]")
        .first()
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize))) >= 16,
      "readable learner selector text",
    );
    assert(
      (await learner.boundingBox())!.width >= 180,
      "readable learner selector",
    );
  }
}
/** Zooms the 3D map in: its + where the screen shows one; on a phone, where
 * the pinch zooms and + gives way to keep the controls on one row, the
 * wheel over the map, which the map's camera takes the same way. */
async function zoomIn(page: Page) {
  const button = page.getByRole("button", { name: "Zoom in", exact: true });
  if (await button.isVisible()) return button.click();
  const box = (await page.locator(".pathways-canvas canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let step = 0; step < 4; step++) await page.mouse.wheel(0, -120);
}
async function verifySettledLabels(page: Page, animated = false) {
  const overlay = page.locator(".pathways-map-labels");
  const settled = () =>
    page.waitForFunction(
      () => {
        const el = document.querySelector(".pathways-map-labels")!;
        return (
          el.getAttribute("data-moving") === "false" &&
          !!el.querySelector("span")
        );
      },
      undefined,
      { timeout: 8000 },
    );
  await settled();
  const box = (await page.locator(".pathways-canvas canvas").boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  for (const orbit of [false, true]) {
    if (orbit)
      await page.getByRole("button", { name: "3D orbit", exact: true }).click();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 24, y + 12, { steps: 5 });
    await page.waitForTimeout(350);
    assert.equal(
      await overlay.getAttribute("data-moving"),
      "true",
      "labels stay hidden during a held drag, including pointer pauses",
    );
    await page.mouse.up();
    await settled();
  }
  const positions = () =>
    overlay.locator("span").evaluateAll((els) =>
      els.map((el) => ({
        text: el.textContent,
        style: el.getAttribute("style"),
      })),
    );
  const first = await positions();
  await page.waitForTimeout(500);
  assert.deepEqual(
    await positions(),
    first,
    "settled labels do not jump on an idle timer",
  );
  await page.mouse.wheel(0, -80);
  await page.waitForFunction(
    () =>
      document
        .querySelector(".pathways-map-labels")
        ?.getAttribute("data-moving") === "true",
    undefined,
    { timeout: 1500 },
  );
  await settled();
  await page.getByRole("button", { name: "3D orbit", exact: true }).click();
  await settled();
  if (!animated) {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page
      .getByRole("button", { name: "Pause motion", exact: true })
      .waitFor();
    await verifySettledLabels(page, true);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await settled();
    return;
  }
  // A programmatic camera flight stays hidden until its final pose.
  await page.getByRole("button", { name: "Whole map", exact: true }).click();
  await page.waitForFunction(
    () =>
      document
        .querySelector(".pathways-map-labels")
        ?.getAttribute("data-moving") === "true",
    undefined,
    { timeout: 1500 },
  );
  await settled();
  await zoomIn(page);
  await settled();
  await page.getByRole("button", { name: "Whole map", exact: true }).click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 12, y + 8, { steps: 3 });
  await page.waitForTimeout(350);
  assert.equal(
    await overlay.getAttribute("data-moving"),
    "true",
    "interrupting a flight does not reveal labels during a held gesture",
  );
  await page.mouse.up();
  await settled();
  await page.getByRole("button", { name: "Pause motion", exact: true }).click();
  await settled();
  await zoomIn(page);
  await settled();
  // Real touch cancellation must release OrbitControls' held-gesture state.
  if (
    !process.env.AMP_MAP_BROWSER ||
    process.env.AMP_MAP_BROWSER === "chromium"
  ) {
    const cdp = await page.context().newCDPSession(page);
    const points = [
      { x: x - 20, y, id: 1 },
      { x: x + 20, y, id: 2 },
    ];
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points,
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        { x: x - 35, y, id: 1 },
        { x: x + 35, y, id: 2 },
      ],
    });
    await page.waitForTimeout(350);
    assert.equal(
      await overlay.getAttribute("data-moving"),
      "true",
      "pinch keeps labels hidden",
    );
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchCancel",
      touchPoints: [],
    });
    await settled();
    await cdp.detach();
  }
  // Area names remain attached to world positions, including during a held drag.
  await page.getByRole("button", { name: "Whole map", exact: true }).click();
  await settled();
  const areas = page.locator(".area-label");
  assert.equal(await areas.count(), 5); // five areas of math
  const snapshot = () =>
    areas.evaluateAll((els) =>
      els.map((el) => {
        const b = el.getBoundingClientRect();
        return { x: b.x, y: b.y, opacity: getComputedStyle(el).opacity };
      }),
    );
  for (const orbit of [false, true]) {
    if (orbit)
      await page.getByRole("button", { name: "3D orbit", exact: true }).click();
    const before = await snapshot();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 28, y + 16, { steps: 8 });
    const during = await snapshot();
    assert(
      during.every((p) => p.opacity === "1"),
      "area labels remain visible while moving",
    );
    assert(
      during.some(
        (p, i) => Math.hypot(p.x - before[i]!.x, p.y - before[i]!.y) > 3,
      ),
      "area labels follow the graph before release",
    );
    await page.mouse.up();
    await settled();
    const after = await snapshot();
    assert(
      after.every(
        (p, i) => Math.hypot(p.x - during[i]!.x, p.y - during[i]!.y) < 0.1,
      ),
      "area labels never reflow or snap on release",
    );
  }
  await page.getByRole("button", { name: "3D orbit", exact: true }).click();
}
async function verifyLessonRecovery() {
  // Exercise the shared fallback for future per-skill URLs without adding a production route.
  const { RouteError } = await vite.ssrLoadModule(
    "/src/web/ui/LoadingScreen.tsx",
  );
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  try {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        location: new URL(`${origin}/pathways/some-skill`),
      },
    });
    const html = renderToStaticMarkup(
      createElement(RouteError, {
        error: new Error("synthetic"),
        reset: () => {},
      }),
    );
    assert.match(html, /href="\/pathways"/);
    assert.match(html, /Reload page/);
    assert.doesNotMatch(html, /Try again/);
  } finally {
    if (previousWindow)
      Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
  for (const failure of ["chunk", "render", "api", "route"] as const) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    await fixture(page);
    const modulePattern =
      failure === "route" ? "**/PathwaysScreen.tsx*" : "**/SkillLesson.tsx*";
    if (failure === "chunk")
      await page.route(modulePattern, (route) => route.abort("failed"));
    if (failure === "render" || failure === "route")
      await page.route(modulePattern, (route) =>
        route.fulfill({
          contentType: "application/javascript",
          body:
            failure === "route"
              ? 'export function PathwaysScreen(){throw new Error("synthetic route failure")}'
              : 'export default function SkillLesson(){throw new Error("synthetic lesson failure")}',
        }),
      );
    if (failure === "api")
      await page.route("**/api/v1/problem-lessons/**", (route) =>
        route.fulfill({
          status: 503,
          json: { error: "synthetic unavailable" },
        }),
      );
    await page.goto(`${origin}/pathways?skill=${target.id}`);
    if (failure === "route") {
      await page
        .getByRole("button", { name: "Reload page", exact: true })
        .waitFor();
      assert.equal(
        await page
          .getByRole("button", { name: "Try again", exact: true })
          .count(),
        0,
      );
      const back = page.getByRole("link", { name: "Back to map", exact: true });
      // Back to the map that failed: the chosen child's own address.
      assert.equal(
        new URL((await back.getAttribute("href"))!, origin).pathname,
        `/family/${FAMILY_ID}/kids/parent-one-a/pathways`,
      );
      await page.unroute(modulePattern);
      await back.click();
      await page.locator(".pathways-canvas canvas").waitFor();
      await page.close();
      continue;
    }
    // A problem type's lesson, opened over the skill's layer: its one cross
    // puts it down to the skill (Q-8), with no second "back" control.
    const opener = lessonRow(page);
    await opener.waitFor();
    await opener.click();
    const dialog = page.getByRole("dialog").last();
    const close = dialog.getByRole("button", { name: /^Close/ });
    await close.waitFor();
    assert.equal(await dialog.locator("[data-layer-back]").count(), 0);
    assert((await close.boundingBox())!.height >= 44);
    assert.equal(
      await dialog
        .getByRole("button", { name: "Try again", exact: true })
        .count(),
      0,
    );
    await page.screenshot({
      path: `${output}/lesson-${failure}-recovery.png`,
      fullPage: true,
    });
    // Escape goes up one level, to the skill under it, focus back on its
    // row (as the cross does).
    await page.keyboard.press("Escape");
    await lessonOpen(page).waitFor({ state: "detached" });
    await skillLayer(page).waitFor();
    assert(
      await opener.evaluate((el) => el === document.activeElement),
      "its way back returns focus to its row",
    );
    await opener.click();
    if (failure === "api") {
      await page.unroute("**/api/v1/problem-lessons/**");
      await dialog
        .getByRole("button", { name: "Retry lesson", exact: true })
        .click();
      await dialog.getByText("Example", { exact: true }).waitFor();
    } else {
      await page.unroute(modulePattern);
      // The lesson has its own address, so the reload reopens it.
      await dialog
        .getByRole("button", { name: "Reload page", exact: true })
        .click();
      await page
        .getByRole("dialog")
        .getByText("Example", { exact: true })
        .waitFor();
    }
    if (failure === "api") {
      // A layer: in the screen's layers (nav/layer-store.ts), never the
      // address. Escape goes up to the skill; the cross closes the overlay.
      assert.doesNotMatch(page.url(), /[?&]open=/);
      assert.equal((await openOf(page, "lesson")).length, 1);
      await page.keyboard.press("Escape");
      await lessonOpen(page).waitFor({ state: "detached" });
      assert.deepEqual(
        await openOf(page, "skill"),
        [target.id],
        "the skill stays open",
      );
      await dialog.getByRole("button", { name: /^Close/ }).click();
      await dialog.waitFor({ state: "detached" });
      assert.deepEqual(await openLayers(page), []);
    }
    await page.close();
  }
}
/** Resolves once the page has not scrolled for `quietMs`. The popover layer
 * (ui/popover-owner.ts) closes an open picker on any scroll, so a picker
 * opened while a layer's scroll restoration is still landing is closed under
 * the pointer: its option detaches and the click waits out its timeout. */
async function scrollSettled(page: Page, quietMs = 500) {
  // A string, not a function: the TypeScript runner's name helper does not
  // exist in the page.
  await page.evaluate(`new Promise((resolve) => {
    let at = scrollY;
    let since = performance.now();
    const tick = () => {
      if (scrollY !== at) {
        at = scrollY;
        since = performance.now();
      } else if (performance.now() - since >= ${quietMs}) return resolve();
      requestAnimationFrame(tick);
    };
    tick();
  })`);
}
/** Chooses `value` from one of the map's designed pickers (never a native
 * select): open its button, then click the option. The picker opens only
 * once the page has stopped scrolling; if a late scroll still closes it
 * before the click lands (that is its designed behavior), it is opened
 * again, a bounded number of times. */
async function choose(page: Page, label: string, value: string) {
  const button = page.getByRole("button", { name: new RegExp(`^${label}`) });
  assert.equal(await button.getAttribute("aria-haspopup"), "listbox");
  const list = page.getByRole("listbox", { name: label, exact: true });
  for (let attempt = 1; ; attempt++) {
    await scrollSettled(page);
    if ((await button.getAttribute("aria-expanded")) !== "true")
      await button.click();
    try {
      await list
        .locator(`[role="option"][data-value="${value}"]`)
        .click({ timeout: 5_000 });
      break;
    } catch (error) {
      if (attempt === 3) {
        await page.screenshot({
          path: `${output}/picker-failure.png`,
          fullPage: true,
        });
        throw error;
      }
    }
  }
  await list.waitFor({ state: "detached" });
  // Another learner is another address: the picker shows the choice once
  // that map is in.
  for (let tries = 0; ; tries++) {
    if ((await button.getAttribute("data-value")) === value) break;
    assert(tries < 100, `${label} shows ${value}`);
    await page.waitForTimeout(100);
  }
}
/** The one search's field (docs/design/ia.md): skills, lessons, films and
 * math words, grouped once something is typed. */
const SEARCH = "Search";
/** A skill among the grouped search results: a link that opens it over the
 * map; its href shares the map with it (your own map: `/pathways/<id>`; a
 * child's: `?open=skill:<id>`). */
const skillResult = (page: Page, id: string) =>
  page
    .locator(
      `[data-search-results] a[href*="open=skill%3A${encodeURIComponent(id)}"], [data-search-results] a[href$="/pathways/${encodeURIComponent(id)}"]`,
    )
    .first();
/** The skills open over the map, oldest first (nav/layer-store.ts). */
const openSkills = (page: Page) => openOf(page, "skill");
/** The overlay while a lesson is one of its layers. */
const lessonOpen = (page: Page) =>
  page.locator('[data-layer-frame][data-layers*="lesson:"]');
/** The skill layer on top, and a problem type's lesson link in it. */
const skillLayer = (page: Page) => page.locator("[data-skill-layer]").last();
const lessonRow = (page: Page) =>
  skillLayer(page).locator('a[data-entity="lesson"]').first();
/** The search field, read even while a layer hides the page from the
 * accessibility tree. */
const searchField = (page: Page) => page.locator(".pathways-search input");
/** The sheet the map's history entry has open (nav/map-sheet.ts). */
const sheetOf = (page: Page) =>
  page.evaluate(
    () => (history.state as { sheet?: string } | null)?.sheet ?? null,
  );
/** A signed-in parent's /pathways is their child's own address: wait for
 * that before typing, so keys land in the map that stays. */
async function onCanonicalMap(page: Page, signedIn: boolean) {
  if (signedIn)
    await page.waitForURL((url) =>
      url.pathname.startsWith(`/family/${FAMILY_ID}/kids/`),
    );
}
async function verifySearchFilters() {
  for (const [width, colorScheme] of [
    [320, "light"],
    [390, "dark"],
    [768, "light"],
    [1280, "dark"],
  ] as const) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      colorScheme,
      reducedMotion: "reduce",
    });
    try {
      await fixture(page, { signedIn: width !== 390 });
      await page.goto(`${origin}/pathways?topic=L&filter=K`);
      await onCanonicalMap(page, width !== 390);
      const input = page.getByRole("searchbox", {
        name: SEARCH,
        exact: true,
      });
      await input.waitFor();
      assert.equal(await input.inputValue(), "L");
      // The map's stylesheet arrives with its lazy route chunk; under load
      // the field can paint a frame before it. Readable once styled.
      await page
        .waitForFunction(
          (el) => parseFloat(getComputedStyle(el!).fontSize) >= 16,
          await input.elementHandle(),
          { timeout: 5000 },
        )
        .catch(() => undefined);
      assert(
        (await input.evaluate((el) =>
          parseFloat(getComputedStyle(el).fontSize),
        )) >= 16,
        "Search text is readable on phones",
      );
      await input.focus();
      await input.press("Backspace");
      await waitForMapView(page, "topic", "");
      assert.equal(
        await input.inputValue(),
        "",
        "Backspace removes the last character",
      );
      assert(
        await input.evaluate((el) => el === document.activeElement),
        "Deleting keeps the keyboard focused on search",
      );
      await waitForMapView(page, "band", "K");
      // A grown-up's view always names grades: no device toggle.
      assert.equal(
        await page.getByRole("checkbox", { name: /grade numbers/i }).count(),
        0,
      );
      assert(
        await page.locator(".pathways-grade").isVisible(),
        "an active URL filter remains visible so it can be cleared",
      );
      const grade = page.getByRole("button", { name: /^Grade or course/ });
      assert.equal(await grade.getAttribute("data-value"), "K");
      const gradeBox = await grade.boundingBox();
      await choose(page, "Grade or course", "");
      await waitForMapView(page, "band", "");
      assert.equal(
        await grade.getAttribute("data-value"),
        "",
        "All grades clears the grade filter",
      );
      assert.deepEqual(
        await grade.boundingBox(),
        gradeBox,
        "choosing a grade never resizes its picker",
      );
      assert.equal(
        await page.locator(".pathways-skill-list a").count(),
        skills.length,
      );
      // A grown-up's view names grades, so the grade picker stays.
      assert(await grade.isVisible(), "the grade picker stays in the browser");
      await input.pressSequentially("linear", { delay: 10 });
      await waitForMapView(page, "topic", "linear");
      assert.equal(await input.inputValue(), "linear");
      // Founder (phone, "Lo"): results open never widen the page, and the
      // panel holding them ends inside the screen (an ancestor's clip hides
      // the page's own overflow from scrollWidth).
      await page
        .locator("[data-search-results] [data-result]")
        .first()
        .waitFor();
      await noOverflow(page);
      const panel = await page.locator("#pathways-browser").boundingBox();
      assert(
        !!panel && panel.x >= 0 && panel.x + panel.width <= width + 1,
        `the results panel stays on screen at ${width}: ${JSON.stringify(panel)}`,
      );
      await input.press("Escape");
      assert.equal(await page.locator("#pathways-browser").isVisible(), false);
      assert.equal(
        await input.inputValue(),
        "linear",
        "Escape dismisses results without deleting the query",
      );
      assert(await input.evaluate((el) => el === document.activeElement));
      await input.press("Escape");
      assert.equal(
        await page.locator("#pathways-browser").isVisible(),
        false,
        "Repeated Escape does not reopen results",
      );
      assert.equal(await input.inputValue(), "linear");
      await input.fill("L".repeat(101));
      await page.waitForFunction(
        () =>
          (document.querySelector<HTMLInputElement>(".pathways-search input")
            ?.value.length ?? 0) === 100,
      );
      assert.equal(
        (await input.inputValue()).length,
        100,
        "Long paste is bounded before navigation",
      );
      assert.equal(await page.locator("#pathways-browser").isVisible(), true);
      await input.fill("");
      await waitForMapView(page, "topic", "");
      assert.equal(
        await input.inputValue(),
        "",
        "Clearing the search removes the URL filter",
      );
      assertMap(new URL(page.url()).pathname);
      await page.reload();
      await input.waitFor();
      assert.equal(
        await input.inputValue(),
        "",
        "The cleared search survives reload",
      );
      await page.goto(`${origin}/pathways?topic=${"L".repeat(101)}&filter=K`);
      await onCanonicalMap(page, width !== 390);
      await input.waitFor();
      assert.equal(
        await input.inputValue(),
        "",
        "An overlong shared query is ignored without an error screen",
      );
      await input.focus();
      assert.equal(
        await grade.getAttribute("data-value"),
        "K",
        "Other valid filters survive a malformed query",
      );
      await input.fill("linear");
      await waitForMapView(page, "topic", "linear");
      const countingTitle = skillTitle("count-to-20");
      await input.fill(countingTitle);
      await waitForMapView(page, "topic", countingTitle);
      await skillResult(page, "count-to-20").click();
      await waitForSkills(page, ["count-to-20"]);
      await skillLayer(page).waitFor();
      assertMap(new URL(page.url()).pathname);
      // The skill is never a query: on your own map it is the address's
      // path; on a child's map it is the screen's layer.
      assert.equal(new URL(page.url()).searchParams.get("open"), null);
      assert.equal(
        await searchField(page).inputValue(),
        countingTitle,
        "the search stays under the skill",
      );
      // Closing the skill comes back to the search, as it was.
      await page.keyboard.press("Escape");
      await input.waitFor();
      assert.equal(await input.inputValue(), countingTitle);
      await input.fill("");
      await waitForMapView(page, "topic", "");
      await choose(page, "Grade or course", "");
      await waitForMapView(page, "band", "");
      await input.focus();
      await noOverflow(page);
      await page.screenshot({
        path: `${output}/search-cleared-${width}-${colorScheme}.png`,
        fullPage: true,
      });
    } finally {
      await page.close();
    }
  }
  console.log(
    "Pathways search: editing, clear/reset, Escape, long paste/link recovery, focus, reload and browser history passed at four widths.",
  );
}

/** Typing a word letter by letter (premium rule 1): the field and the page
 * never move, and once the results settle nothing in them moves again. Every
 * animation frame records the field, the first result and the scroll. */
async function verifySearchTyping() {
  for (const [width, colorScheme] of [
    [390, "light"],
    [1280, "dark"],
  ] as const) {
    const tag = `search typing ${width} ${colorScheme}`;
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      colorScheme,
    });
    try {
      // The frame recorder below names its function; tsx's keep-names helper
      // must exist in the page too.
      await page.addInitScript({ content: "window.__name = (f) => f;" });
      await fixture(page, { signedIn: true });
      await page.goto(`${origin}/pathways`);
      await onCanonicalMap(page, true);
      const input = page.getByRole("searchbox", { name: SEARCH, exact: true });
      await input.waitFor();
      await page.locator(".pathways-canvas canvas").waitFor();
      await page.waitForTimeout(300);
      await page.evaluate(() => {
        const record = window as unknown as {
          __frames: unknown[];
          __stop?: boolean;
        };
        record.__frames = [];
        const tick = () => {
          const field = document
            .querySelector(".pathways-search input")
            ?.getBoundingClientRect();
          const first = document.querySelector(
            "[data-search-results] [data-result]",
          );
          const box = first?.getBoundingClientRect();
          record.__frames.push({
            at: performance.now(),
            field: field ? [field.x, field.y, field.width, field.height] : null,
            first: first?.getAttribute("href") ?? null,
            box: box ? [box.x, box.y, box.width, box.height] : null,
            scroll: scrollY,
          });
          if (!record.__stop) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await input.click();
      await page.keyboard.type("fraction", { delay: 90 });
      const typed = await page.evaluate(() => performance.now());
      await waitForMapView(page, "topic", "fraction");
      // Well past the search corpus's late arrival.
      await page.waitForTimeout(1500);
      type Frame = {
        at: number;
        field: number[] | null;
        first: string | null;
        box: number[] | null;
        scroll: number;
      };
      const frames = await page.evaluate(() => {
        const record = window as unknown as {
          __frames: unknown[];
          __stop?: boolean;
        };
        record.__stop = true;
        return record.__frames as Frame[];
      });
      assert(frames.length > 30, `${tag}: too few frames recorded`);
      assert(
        await page.locator("[data-search-results] [data-result]").count(),
        `${tag}: "fraction" finds results`,
      );
      const problems: string[] = [];
      for (let i = 1; i < frames.length; i++) {
        const [a, b] = [frames[i - 1]!, frames[i]!];
        if (JSON.stringify(a.field) !== JSON.stringify(b.field))
          problems.push(`frame ${i}: the search field moved`);
        if (a.scroll !== b.scroll)
          problems.push(`frame ${i}: the page scrolled while typing`);
        // Settled: a quarter second after the last key, results shown hold
        // their place. When they first appear is how fast the runner is;
        // the latency budget is verify-search-typing-ui's.
        if (
          a.at > typed + 250 &&
          a.first !== null &&
          (a.first !== b.first ||
            JSON.stringify(a.box) !== JSON.stringify(b.box))
        )
          problems.push(
            `frame ${i}: the results moved after they settled: ${a.first} ${JSON.stringify(a.box)} → ${b.first} ${JSON.stringify(b.box)}`,
          );
      }
      assert.deepEqual(
        problems.slice(0, 6),
        [],
        `${tag}: ${problems.length} movement(s) while typing`,
      );
    } finally {
      await page.close();
    }
  }
  console.log(
    "Pathways search: typing moves neither the field nor the page, and settled results hold still, at 390 and 1280.",
  );
}

/**
 * Your own map opens a skill as its entry's sheet, at the map's address
 * (`/pathways`; nav/map-sheet.ts): opening one pushes the same address,
 * Back closes it to the map, Forward and a reload open it again, and its
 * link is the skill's own page, its lesson (`/pathways/<skill>`), with no
 * query. Closing a
 * skill chosen from the search returns the page to where it was when the
 * search opened (the grades view centres the skill while it is open).
 */
async function verifySkillAddress() {
  const page = await browser.newPage({
    viewport: { width: 360, height: 640 },
    reducedMotion: "reduce",
  });
  try {
    await fixture(page, { signedIn: false });
    await page.addInitScript(() =>
      localStorage.setItem("amp.pathways-view", "grades"),
    );
    await page.goto(`${origin}/pathways`);
    await page.locator("[data-plan-band]").first().waitFor();
    const band = page.locator("[data-plan-band]").nth(3);
    if (!(await band.locator("details[open]").count()))
      await band.locator("summary").click();
    const link = band.locator("[data-plan-skill]").first();
    const id = (await link.getAttribute("data-plan-skill"))!;
    assert.equal(await link.getAttribute("href"), `/pathways/${id}`);
    await link.click();
    await waitForSkills(page, [id]);
    const opened = new URL(page.url());
    assert.equal(opened.pathname, "/pathways");
    assert.equal(opened.search, "");
    assert.equal(await sheetOf(page), `skill:${id}`);
    // Its own page, the lesson, is a plain link in the sheet: a document,
    // never the app's.
    assert.equal(
      await skillLayer(page)
        .locator(`a[data-skill-page="${id}"]`)
        .getAttribute("href"),
      `/pathways/${id}`,
    );
    // A lesson opened over the skill is no history step: Back closes the
    // skill to the map, and the lesson goes with it.
    await lessonRow(page).click();
    await lessonOpen(page).waitFor();
    await page.goBack();
    await waitForLayers(page, []);
    assert.equal(new URL(page.url()).pathname, "/pathways");
    // Forward and a reload show the skill again, as it was left: its lesson
    // over it. Escape goes up a level at a time, to the map.
    await page.goForward();
    await waitForSkills(page, [id]);
    await page.reload();
    await waitForSkills(page, [id]);
    await lessonOpen(page).waitFor();
    await page.keyboard.press("Escape");
    await skillLayer(page).waitFor();
    await page.keyboard.press("Escape");
    await waitForSkills(page, []);
    assert.equal(new URL(page.url()).pathname, "/pathways");

    // The search, from part-way down the page: closing what it found
    // (with ✕, then with Back) returns the page exactly there.
    for (const close of ["button", "back"] as const) {
      await page.evaluate(() => scrollTo({ top: 40, behavior: "instant" }));
      const before = await page.evaluate(() => scrollY);
      const input = searchField(page);
      await input.fill(skillTitle("round-whole-numbers"));
      await skillResult(page, "round-whole-numbers").click();
      await waitForSkills(page, ["round-whole-numbers"]);
      await skillLayer(page).waitFor();
      if (close === "button")
        await page.getByRole("button", { name: "Close", exact: true }).click();
      else await page.goBack();
      await waitForSkills(page, []);
      await page.waitForFunction(
        (top) => Math.abs(scrollY - top) <= 1,
        before,
        { timeout: 5_000 },
      );
      await input.fill("");
    }

    // 3D full screen covers the page's key, so the map carries its own:
    // choosing an area there works.
    await page.getByRole("radio", { name: "3D" }).click();
    await page.locator(".pathways-viewport canvas").waitFor();
    // On a phone the camera's controls are one row of 44 px targets.
    await page.locator('.pathways-camera[data-ready="true"]').waitFor();
    const rows = await page.evaluate(() => {
      const shown = [
        ...document.querySelectorAll<HTMLElement>(".pathways-camera button"),
      ].filter((button) => button.offsetParent);
      return {
        rows: new Set(
          shown.map((button) => Math.round(button.getBoundingClientRect().top)),
        ).size,
        small: shown.filter(
          (button) => button.getBoundingClientRect().height < 44,
        ).length,
      };
    });
    assert.deepEqual(rows, { rows: 1, small: 0 });
    // The key's chips have the corner of the controls they sit with (Browse,
    // the search field, the view choice), not a pill's.
    const corners = await page.evaluate(() =>
      ["[data-area-choice]", ".pathways-toolbar > button"].map(
        (selector) =>
          getComputedStyle(document.querySelector(selector)!).borderRadius,
      ),
    );
    assert.equal(corners[0], corners[1], `chip ${corners[0]}, Browse ${corners[1]}`);
    await page.getByRole("button", { name: "Full screen" }).click();
    const key = page.locator(".pathways-viewport.is-full [data-area-key]");
    await key.waitFor();
    const algebra = key.locator('[data-area-choice="algebra"]');
    await algebra.click();
    assert.equal(await algebra.getAttribute("aria-pressed"), "true");
    const box = (await algebra.boundingBox())!;
    assert.ok(box.y + box.height <= 640 && box.height >= 44);
    await page.getByRole("button", { name: "Exit full screen" }).click();
    await key.waitFor({ state: "detached" });
  } finally {
    await page.close();
  }
}

/**
 * The 3D map is optional: its code is never fetched until 3D is chosen, and
 * when it fails to load or parse (an older browser, a failed deploy) the
 * grades view takes its place with a quiet note, and the list keeps
 * working. Pathways never falls to its route error because of 3D.
 */
async function verifyMapFailure() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  try {
    await fixture(page, { signedIn: false });
    await page.addInitScript(() =>
      localStorage.setItem("amp.pathways-view", "grades"),
    );
    const mapCode: string[] = [];
    page.on("request", (request) => {
      if (/\/Graph(?:[-.][^/]*)?\.(?:tsx|js)(?:\?|$)/.test(request.url()))
        mapCode.push(request.url());
    });
    // Code no engine can parse, in place of the map's module.
    await page.route(/\/features\/pathways\/Graph\.tsx(?:\?|$)/, (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: "export const Graph = (;",
      }),
    );
    await page.goto(`${origin}/pathways`);
    await page.locator("[data-plan-band]").first().waitFor();
    // Long after the screen settles, the map's code is still not asked for.
    await page.evaluate(
      () => new Promise((done) => requestIdleCallback(() => done(null))),
    );
    assert.deepEqual(mapCode, [], "the 3D map's code waits for 3D");
    await page.getByRole("radio", { name: "3D" }).click();
    await page
      .getByRole("status")
      .filter({ hasText: "3D map unavailable here" })
      .waitFor();
    assert.equal(
      await page.locator("[data-route-error], [role=alert]").count(),
      0,
    );
    // The list still works: a skill opens at its address.
    const band = page.locator("[data-plan-band]").nth(2);
    if (!(await band.locator("details[open]").count()))
      await band.locator("summary").click();
    const link = band.locator("[data-plan-skill]").first();
    const id = (await link.getAttribute("data-plan-skill"))!;
    await link.click();
    await waitForSkills(page, [id]);
    assert.equal(new URL(page.url()).pathname, "/pathways");
    assert.equal(await sheetOf(page), `skill:${id}`);
    await noOverflow(page);
    await page.screenshot({ path: `${output}/map-unavailable-390.png` });
  } finally {
    await page.close();
  }
}

/**
 * A skill's layer opened at its address paints once, whole: its header line
 * is held while the catalog loads, and the learner's work on the skill
 * (near its top) arrives with the rest, so nothing in it moves. Measured as
 * layout shift on a phone, with the learner's work answering late.
 */
async function verifySkillLayerShift() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  try {
    await fixture(page, { self: true });
    await page.addInitScript(() => {
      localStorage.setItem("amp.pathways-view", "grades");
      const box = window as unknown as { __cls: number };
      box.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[])
          if (!entry.hadRecentInput) box.__cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    // The learner's work on the skill answers after the catalog.
    await page.route(/\/api\/v1\/learners\/[^/]+\/skills\//, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      await route.fallback();
    });
    await page.goto(`${origin}/pathways/${target.id}`);
    await page.locator("[data-skill-learner]").waitFor();
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    const cls = await page.evaluate(
      () => (window as unknown as { __cls: number }).__cls,
    );
    assert.ok(
      cls <= 0.01,
      `the skill layer moved while it loaded (CLS ${cls})`,
    );
  } finally {
    await page.close();
  }
}

try {
  await verifySearchFilters();
  await verifySkillAddress();
  await verifySkillLayerShift();
  await verifyMapFailure();
  if (!process.env.AMP_MAP_FOCUS) await verifySearchTyping();
  if (!process.env.AMP_MAP_FOCUS) await verifyLessonRecovery();
  for (const width of process.env.AMP_MAP_FOCUS ? [] : [320, 390, 768, 1280])
    for (const theme of ["light", "dark"] as const) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        colorScheme: theme,
        reducedMotion: "reduce",
      });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await fixture(page);
      await page.goto(`${origin}/pathways`);
      await page.locator(".pathways-canvas canvas").waitFor();
      await page
        .getByText(/^2 of \d+ skills earned/)
        .first()
        .waitFor({ state: "attached" });
      // A parent's child's map (the Family space): the child's practice is
      // their own session, from their page or Today, so the bar offers no
      // /practice, which would be the adult's own (resolve.ts).
      assert.equal(await page.locator("[data-shell-action]").count(), 0);
      await noOverflow(page);
      if (width <= 390) {
        const mapBox = (await page.locator(".pathways-canvas").boundingBox())!;
        // No hero above the map: only the bar, the learner's row and the
        // search with the Grades | 3D switch (Q-212), then the map at once,
        // in the screen's top third.
        const toolbar = (await page
          .locator(".pathways-toolbar")
          .boundingBox())!;
        assert(
          mapBox.y - (toolbar.y + toolbar.height) <= 16 &&
            mapBox.y < page.viewportSize()!.height / 3,
          `phone overview is visible without scrolling through a hero (map at ${Math.round(mapBox.y)} px, controls end at ${Math.round(toolbar.y + toolbar.height)} px)`,
        );
        // The map opens whole (Q-9), its areas named; the learner's level
        // is a tap away ("Where you are").
        await page.locator(".area-label").first().waitFor();
        assert.equal(
          await page.locator("[data-whole-map]").getAttribute("data-whole-map"),
          "true",
        );
        // Five areas of math, everywhere (1de420a48).
        assert.equal(await page.locator(".area-label").count(), 5);
        assert(
          await page
            .locator(".area-label")
            .evaluateAll((els) =>
              els.every(
                (el) =>
                  getComputedStyle(el).backgroundColor === "rgba(0, 0, 0, 0)",
              ),
            ),
          "labels outline words without opaque cards",
        );
      }
      await page.screenshot({
        path: `${output}/${width}-${theme}-map.png`,
        fullPage: true,
      });
      assert.equal(
        await page
          .getByRole("button", {
            name: /preview illumination|show my progress/i,
          })
          .count(),
        0,
        "no simulated learner progress in the product",
      );
      // A skill found by the search opens as a layer over the map: the map
      // keeps its size and place under it.
      const mapBox = await page.locator(".pathways-viewport").boundingBox();
      await page
        .getByRole("searchbox", { name: SEARCH, exact: true })
        .fill(target.title);
      await skillResult(page, target.id).click();
      await page
        .getByRole("heading", { name: target.title, exact: true })
        .waitFor();
      assertMap(new URL(page.url()).pathname);
      assert.deepEqual(await openSkills(page), [target.id]);
      assert.deepEqual(
        await page.locator(".pathways-viewport").boundingBox(),
        mapBox,
        "the map keeps its size and place under the skill",
      );
      // The catalog's words are shared with the public map; indexing is not
      // (pathways-metadata.ts): a family's map is never canonical and is
      // marked noindex; the public map is the map, whichever skill is open
      // (the skill's own page is its lesson, at its own address).
      if (/^\/pathways(?:\/|$)/.test(new URL(page.url()).pathname))
        assert.equal(
          await page.locator('link[rel="canonical"]').getAttribute("href"),
          "https://amp.corpora.inc/pathways",
        );
      else {
        assert.equal(await page.locator('link[rel="canonical"]').count(), 0);
        assert.equal(
          await page.locator('meta[name="robots"]').getAttribute("content"),
          "noindex, follow",
        );
      }
      assert.equal(await page.title(), `${target.title} | AMP Pathways`);
      // Read, not practiced, here: practicing from the map is a learner's
      // own (the drill below, learning for themselves).
      assert.equal(
        await page
          .locator("[data-layer-frame]")
          .getByRole("link", { name: "Practice", exact: true })
          .count(),
        0,
      );
      assert.equal(
        await page.locator(".pathways-skill-list .stage-3").count(),
        1,
        "durable crystal survives zero resettable retrievals",
      );
      // The learner's own record on it: its progress, from the skill's read.
      assert.equal(
        await skillLayer(page).getByRole("meter").getAttribute("aria-valuenow"),
        "10",
      );
      const opener = lessonRow(page);
      await opener.click();
      const lesson = page.getByRole("dialog").last();
      await lesson.getByText("Example", { exact: true }).waitFor();
      // One overlay: the lesson slid in over the skill, under one scrim,
      // the trail naming the skill under it.
      assert.equal(await page.locator("[data-layer-scrim]").count(), 1);
      assert.equal(await page.locator("[data-layer-crumb]").count(), 1);
      // Escape goes up a level, back to the skill, focus on its row.
      await page.keyboard.press("Escape");
      await lessonOpen(page).waitFor({ state: "detached" });
      await skillLayer(page).waitFor();
      assert.equal(
        await lessonRow(page).evaluate((el) => el === document.activeElement),
        true,
        "lesson restores keyboard focus",
      );
      if (width === 1280 && theme === "light") {
        // The trail's first step is the skill, too; the cross puts the
        // lesson down, to the skill behind it; the scrim puts the whole
        // overlay away, back to the map.
        await lessonRow(page).click();
        await lessonOpen(page).waitFor();
        await page.locator('[data-layer-crumb="1"]').click();
        await lessonOpen(page).waitFor({ state: "detached" });
        await lessonRow(page).click();
        await lessonOpen(page).waitFor();
        await lesson.locator("[data-layer-close]").click();
        await lessonOpen(page).waitFor({ state: "detached" });
        await skillLayer(page).waitFor();
        await lessonRow(page).click();
        await lessonOpen(page).waitFor();
        await page
          .locator("[data-layer-scrim]")
          .click({ position: { x: 12, y: 12 } });
        await skillLayer(page).waitFor({ state: "detached" });
        // A person's own open: the skill again, for the rest of the walk.
        await page
          .getByRole("searchbox", { name: SEARCH, exact: true })
          .fill(target.title);
        await skillResult(page, target.id).click();
        await page
          .getByRole("heading", { name: target.title, exact: true })
          .waitFor();
      }
      await noOverflow(page);
      await page.screenshot({
        path: `${output}/${width}-${theme}-selected.png`,
        fullPage: true,
      });
      // A refresh brings the skill back over the map, the search kept.
      await page.reload();
      await page
        .getByRole("heading", { name: target.title, exact: true })
        .waitFor();
      assert.equal(await searchField(page).inputValue(), target.title);
      // No estimate jargon on a skill (Q-211).
      assert.equal(
        await skillLayer(page)
          .getByText(/frontier|estimated range/)
          .count(),
        0,
      );
      await page.keyboard.press("Escape");
      await skillLayer(page).waitFor({ state: "detached" });
      assert.deepEqual(await openSkills(page), []);
      await zoomIn(page);
      await noOverflow(page);
      await page.waitForFunction(
        () =>
          document
            .querySelector(".pathways-map-labels")
            ?.getAttribute("data-moving") === "false",
        undefined,
        { timeout: 8000 },
      );
      if (theme === "light" && [390, 1280].includes(width))
        await verifySettledLabels(page);
      assert.deepEqual(errors, []);
      await page.close();
    }
  for (const viewport of process.env.AMP_MAP_FOCUS
    ? []
    : [
        { width: 320, height: 568 },
        { width: 844, height: 390 },
        { width: 1024, height: 768 },
      ]) {
    const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
    await fixture(page, { signedIn: false });
    await page.goto(`${origin}/pathways`);
    await page.locator(".pathways-canvas canvas").waitFor();
    await noOverflow(page);
    await page
      .getByRole("searchbox", { name: SEARCH, exact: true })
      .fill(target.title);
    // Reading results can scroll a phone's page past the map; choosing one
    // brings the map back into view below the bar.
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await skillResult(page, target.id).click();
    await page
      .getByRole("heading", { name: target.title, exact: true })
      .waitFor();
    await noOverflow(page);
    await page.screenshot({
      path: `${output}/${viewport.width}-${viewport.height}-skill.png`,
    });
    await page.keyboard.press("Escape");
    await skillLayer(page).waitFor({ state: "detached" });
    if (viewport.width <= 650)
      await page.waitForFunction(
        () => {
          const map = document.querySelector(".pathways-viewport")!;
          const margin = parseFloat(getComputedStyle(map).scrollMarginTop);
          return map.getBoundingClientRect().top >= margin - 1;
        },
        undefined,
        { timeout: 3000 },
      );
    await noOverflow(page);
    {
      const map = page.locator(".pathways-viewport");
      const before = await map.boundingBox();
      await page
        .getByRole("button", { name: "Full screen", exact: true })
        .click();
      await page.waitForFunction(() =>
        document.querySelector(".pathways-viewport.is-full"),
      );
      const full = await map.boundingBox();
      assert(
        Math.abs(full!.width - viewport.width) <= 1 &&
          Math.abs(full!.height - viewport.height) <= 1,
        `the map alone fills the screen: ${JSON.stringify(full)}`,
      );
      assert(
        await page.evaluate(
          () =>
            getComputedStyle(document.documentElement).overflow === "hidden",
        ),
        "full screen locks the page behind it",
      );
      await page
        .getByRole("button", { name: "Exit full screen", exact: true })
        .click();
      await page.waitForFunction(
        () =>
          !document.querySelector(".pathways-viewport.is-full") &&
          !document.fullscreenElement,
      );
      const after = await map.boundingBox();
      assert(
        Math.abs(after!.width - before!.width) <= 1 &&
          Math.abs(after!.height - before!.height) <= 1,
        "leaving full screen restores the map",
      );
    }
    await page.screenshot({
      path: `${output}/${viewport.width}-${viewport.height}-compact.png`,
      fullPage: true,
    });
    await page.close();
  }
  const drill = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  const batches = await fixture(drill, { self: true });
  await drill.goto(`${origin}/pathways?skill=${target.id}`);
  await drill.getByRole("link", { name: "Practice", exact: true }).click();
  await drill.locator("#problem-prompt").waitFor();
  // The skill is practice's own address (/practice/<learner>/skills/<id>):
  // practice holds to it (its focus, features/practice/curriculum-filter.ts).
  assert.match(
    new URL(drill.url()).pathname,
    new RegExp(`/skills/${target.id}$`),
    "the selected skill is practice's address",
  );
  assert(batches.length > 0, "practice asks for its problems");
  await drill.waitForURL((url) => url.pathname.startsWith("/practice"));
  await drill.close();
  const exactType = templates.filter((t) => t.skillId === target.id).at(-1)!;
  const typed = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  const typedBatches = await fixture(typed);
  await typed.goto(
    `${origin}/practice?skill=${target.id}&template=${exactType.id}`,
  );
  await typed.locator("#problem-prompt").waitFor();
  assert.equal(typedBatches[0]?.templateId, exactType.id);
  await typed.close();
  // A signed-in learner follows a connection, comes Back, and practices the
  // skill's problem type from its lesson.
  const linked = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const linkedBatches = await fixture(linked, { self: true });
  await linked.goto(`${origin}/pathways?skill=${target.id}`);
  await linked.getByRole("heading", { name: target.title }).waitFor();
  const related = skillLayer(linked)
    .locator('a[data-entity="skill"]')
    .filter({ hasText: skillTitle("nonlinear-intersection-reading") });
  await related.click();
  // On your own map a connection is the map's sheet, in the same entry;
  // Escape closes the sheet to the map (opened by its link, there is no
  // map entry behind it to go Back to).
  await waitForSkills(linked, ["nonlinear-intersection-reading"]);
  assert.equal(new URL(linked.url()).pathname, "/pathways");
  assert.equal(await sheetOf(linked), "skill:nonlinear-intersection-reading");
  await linked.keyboard.press("Escape");
  await waitForSkills(linked, []);
  assert.equal(new URL(linked.url()).pathname, "/pathways");
  await linked.goto(`${origin}/pathways/${target.id}`);
  await linked.getByRole("heading", { name: target.title }).waitFor();
  await lessonRow(linked).click();
  await linked
    .getByRole("dialog")
    .getByRole("link", { name: "Practice", exact: true })
    .click();
  await linked.locator("#problem-prompt").waitFor();
  assert.equal(
    linkedBatches[0]?.templateId,
    templates.find((t) => t.skillId === target.id)?.id,
  );
  await linked.waitForURL((url) => url.pathname.startsWith("/practice"));
  await linked.close();

  // Signed out: one count line above the map, no record counts, the way in
  // is sign-up, and the film of the map is under it.
  const guest = await browser.newPage({
    viewport: { width: 320, height: 568 },
  });
  const reelRequests: string[] = [];
  guest.on("request", (request) => {
    if (request.url().includes("facebook.com/reel/2346490016085488"))
      reelRequests.push(request.url());
  });
  await fixture(guest, { signedIn: false });
  // The grades view, every visitor's default (the fixture chose 3D).
  await guest.addInitScript(() =>
    localStorage.setItem("amp.pathways-view", "grades"),
  );
  await guest.goto(`${origin}/pathways?utm_source=example`);
  await guest.locator("[data-plan-band]").first().waitFor();
  assert.equal(
    await guest
      .getByText(
        `Free account · ${FREE_ONLINE_PROBLEMS} free problems for each learner`,
      )
      .count(),
    0,
  );
  // A visitor has no record: each grade says how many skills it holds.
  assert.equal((await guest.locator("[data-plan-total]").count()) > 0, true);
  assert.equal(await guest.getByText(/^0 \/ \d+$/).count(), 0);
  // The film of the map sits under the map, never above it.
  const reel = await guest
    .getByRole("link", { name: "See the map light up" })
    .boundingBox();
  const plan = await guest.locator(".pathways-plan").boundingBox();
  assert.ok(reel && plan && reel.y > plan.y + plan.height - 1);
  assert.equal(
    await guest
      .getByRole("link", { name: "Try it free →" })
      .getAttribute("href"),
    "/sign-up",
  );
  assert.deepEqual(reelRequests, []);
  assert.equal(
    await guest
      .getByRole("link", { name: "See the map light up" })
      .getAttribute("target"),
    "_blank",
  );
  await guest.goto(
    `${origin}/pathways?skill=${target.id}&topic=systems&filter=algebra-2&utm_campaign=unknown`,
  );
  await guest.getByRole("heading", { name: target.title }).waitFor();
  assert.equal(
    await guest.locator('link[rel="canonical"]').getAttribute("href"),
    "https://amp.corpora.inc/pathways",
  );
  assert.equal(
    await guest.locator('meta[name="description"]').getAttribute("content"),
    `${target.description}. Explore this skill and its connections in AMP's free math map.`,
  );
  assert.deepEqual(await openSkills(guest), [target.id]);
  const parentLink = skillLayer(guest)
    .locator('a[data-entity="skill"]')
    .filter({ hasText: skillTitle("nonlinear-intersection-reading") });
  const parentUrl = new URL((await parentLink.getAttribute("href"))!, origin);
  // A connection's link is the skill's own page, shareable; no layer rides
  // in its query.
  assert.equal(parentUrl.pathname, "/pathways/nonlinear-intersection-reading");
  assert.equal(parentUrl.searchParams.get("open"), null);
  // The map's search and grade stay in its view, out of the address.
  assert.equal(parentUrl.searchParams.get("topic"), null);
  assert.equal(
    await skillLayer(guest)
      .getByRole("link", { name: "Try it free", exact: true })
      .getAttribute("href"),
    "/sign-up",
  );
  // Opened by its link (the alias opened the skill as the map's sheet), ✕
  // closes it to the map.
  assert.equal(new URL(guest.url()).pathname, "/pathways");
  assert.equal(await sheetOf(guest), `skill:${target.id}`);
  await guest.getByRole("button", { name: "Close", exact: true }).click();
  await waitForSkills(guest, []);
  assert.equal(new URL(guest.url()).pathname, "/pathways");
  assert.equal(await guest.title(), "Explore Math Skills | AMP Pathways");
  await guest.locator(".pathways-brand").click();
  await guest.waitForURL(origin + "/");
  // Signed out, / is the pitch: its own title and a single, parameter-free canonical.
  await guest.waitForFunction(
    () =>
      document.title ===
      "AMP: Adaptive Math Pathways, a complete math curriculum",
  );
  assert.equal(
    await guest.title(),
    "AMP: Adaptive Math Pathways, a complete math curriculum",
  );
  assert.equal(await guest.locator('link[rel="canonical"]').count(), 1);
  assert.equal(
    await guest.locator('link[rel="canonical"]').getAttribute("href"),
    "https://amp.corpora.inc/",
  );
  await noOverflow(guest);
  await guest.close();

  // Zero learners use the authorized add-learner flow.
  const empty = await browser.newPage({
    viewport: { width: 320, height: 568 },
  });
  await fixture(empty, { learnerCount: 0 });
  await empty.goto(`${origin}/pathways`);
  await empty.getByRole("link", { name: "Add a learner →" }).waitFor();
  assert.equal(
    await empty.getByRole("button", { name: /^Learner/ }).count(),
    0,
  );
  assert.equal(
    await empty
      .getByRole("link", { name: "Add a learner →" })
      .getAttribute("href"),
    "/start",
  );
  await empty.close();
  // Arrival waits for the record before painting the map. Switching learners
  // on the mounted map keeps the compact phone's progress notice visible.
  const pendingPhone = await browser.newPage({
    viewport: { width: 320, height: 568 },
  });
  await fixture(pendingPhone);
  let releaseProgress!: () => void;
  const progressGate = new Promise<void>((resolve) => {
    releaseProgress = resolve;
  });
  let progressAsked!: () => void;
  const progressRequested = new Promise<void>((resolve) => {
    progressAsked = resolve;
  });
  await pendingPhone.route("**/api/v1/learners/*/progress", async (route) => {
    progressAsked();
    await progressGate;
    await route.fallback();
  });
  let releaseSwitchedProgress!: () => void;
  const switchedProgressGate = new Promise<void>((resolve) => {
    releaseSwitchedProgress = resolve;
  });
  try {
    await pendingPhone.goto(`${origin}/pathways`);
    await progressRequested;
    await pendingPhone.getByRole("status", { name: "Loading AMP" }).waitFor();
    assert.equal(
      await pendingPhone.locator(".pathways").count(),
      0,
      "the map waits for its initial record instead of painting empty progress",
    );
    await pendingPhone.screenshot({
      path: `${output}/progress-arrival-pending.png`,
    });
    releaseProgress();
    // The phone row's count paints once the record is in.
    await pendingPhone
      .locator(".pathways-phone-summary", {
        hasText: /^2 of \d+ skills earned$/,
      })
      .waitFor();
    await pendingPhone.route(
      "**/api/v1/learners/parent-one-b/progress",
      async (route) => {
        await switchedProgressGate;
        await route.fallback();
      },
    );
    // Another child's map is their own address (features/spaces/identity.ts):
    // the router holds this map, whole, until that child's record is in,
    // then shows theirs. Nothing empty or half-loaded paints between.
    await pendingPhone.getByRole("button", { name: /^Learner/ }).click();
    await pendingPhone
      .getByRole("listbox", { name: "Learner", exact: true })
      .locator('[role="option"][data-value="parent-one-b"]')
      .click();
    await pendingPhone.waitForTimeout(500);
    assert.equal(
      await pendingPhone
        .locator(".pathways-phone-summary", {
          hasText: /^2 of \d+ skills earned$/,
        })
        .count(),
      1,
      "the shown map stays whole while the next child's record loads",
    );
    await pendingPhone.screenshot({
      path: `${output}/progress-switch-pending.png`,
    });
    releaseSwitchedProgress();
    await pendingPhone.waitForURL((url) =>
      url.pathname.startsWith(`/family/${FAMILY_ID}/kids/parent-one-b/`),
    );
    await pendingPhone
      .locator(".pathways-phone-summary", {
        hasText: /^0 of \d+ skills earned$/,
      })
      .waitFor();
  } finally {
    releaseProgress();
    releaseSwitchedProgress();
    await pendingPhone.close();
  }

  // A direct lesson opens before the map's catalog resolves. The mounted map
  // and its background route preload must share that in-flight request.
  const once = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await fixture(once, { self: true });
  let catalogRequests = 0;
  let catalogAsked!: () => void;
  const asked = new Promise<void>((resolve) => {
    catalogAsked = resolve;
  });
  once.on("request", (r) => {
    if (!/\/catalog(?:\/map)?$/.test(new URL(r.url()).pathname)) return;
    catalogRequests++;
    catalogAsked();
  });
  let releaseCatalog!: () => void;
  const catalogGate = new Promise<void>((resolve) => {
    releaseCatalog = resolve;
  });
  await once.route(/\/api\/v1\/catalog(?:\/map)?$/, async (route) => {
    await catalogGate;
    await route.fallback().catch(() => undefined);
  });
  try {
    await once.goto(`${origin}/pathways?open=lesson:nonlinear-system-read`);
    await asked;
    await once.locator(".pathways").waitFor();
    await once
      .getByRole("dialog")
      .getByText("Example", { exact: true })
      .waitFor();
    releaseCatalog();
    await once
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await once
      .locator(".pathways-phone-summary", {
        hasText: /^2 of \d+ skills earned$/,
      })
      .waitFor();
    await once.waitForLoadState("networkidle");
    assert.equal(catalogRequests, 1, "the map asks for the catalog once");
  } finally {
    releaseCatalog();
    await once.close();
  }

  // Invalid direct and legacy skill URLs do not advertise an indexable skill.
  for (const path of [
    "/pathways/not-a-catalog-skill",
    "/pathways?skill=not-a-catalog-skill",
  ]) {
    const unknown = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    await fixture(unknown, { signedIn: false });
    await unknown.goto(`${origin}${path}`);
    await unknown
      .getByText("This skill isn’t in the curriculum any more.", {
        exact: false,
      })
      .waitFor();
    assert.equal(
      await unknown.locator('meta[name="robots"]').getAttribute("content"),
      // Kept out of the index, its links still followed (pathways-metadata.ts).
      "noindex, follow",
    );
    await unknown.close();
  }

  const long = [...skills].sort(
    (a, b) =>
      b.prerequisites.length +
      skills.filter((skill) => skill.prerequisites.includes(b.id)).length -
      (a.prerequisites.length +
        skills.filter((skill) => skill.prerequisites.includes(a.id)).length),
  )[0]!;
  for (const width of [320, 390]) {
    const phone = await browser.newPage({
      viewport: { width, height: 568 },
      reducedMotion: "reduce",
    });
    await fixture(phone, { signedIn: false });
    await phone.goto(`${origin}/pathways/${long.id}`);
    await phone
      .getByRole("heading", { name: long.title, exact: true })
      .waitFor();
    // The skill's sheet scrolls on its own: its last connection is
    // reachable, and the page under it never moves.
    const last = skillLayer(phone)
      .locator("[data-skill-connections] li:last-child")
      .last();
    await last.evaluate((el) => el.scrollIntoView({ block: "end" }));
    assert(
      await last.evaluate(
        (el) => el.getBoundingClientRect().bottom <= innerHeight + 1,
      ),
      "last relationship stays reachable in the sheet",
    );
    assert.equal(await phone.evaluate(() => scrollY), 0);
    await noOverflow(phone);
    await phone.screenshot({
      path: `${output}/${width}-long-skill.png`,
      fullPage: true,
    });
    await phone.close();
  }

  // A grown-up always has a current learner (adopted by default; the
  // learner store). The one chooser rule (features/spaces/learner-choice.ts):
  // with two or more learners the chooser names the current one and offers
  // the others; with one there is no chooser.
  for (const learnerCount of [1, 2]) {
    const unselected = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    await fixture(unselected, { learnerCount, selectedLearnerId: null });
    await unselected.goto(`${origin}/pathways`);
    await unselected
      .locator('.pathways-summary[aria-busy="false"]')
      .waitFor({ state: "attached" });
    const chooser = unselected.getByRole("button", { name: /^Learner/ });
    if (learnerCount === 1) assert.equal(await chooser.count(), 0);
    else {
      await chooser.waitFor();
      assert.equal(await chooser.count(), 1);
      const current = await chooser.getAttribute("data-value");
      assert.ok(current, "a current learner is chosen");
      const names: Record<string, string> = {
        "parent-one-a": "Sample learner A",
        "parent-one-b": "Sample learner B",
      };
      assert.match(
        (await chooser.textContent()) ?? "",
        new RegExp(names[current!]!),
        "the chooser names the current learner",
      );
      await chooser.click();
      const list = unselected.getByRole("listbox", {
        name: "Learner",
        exact: true,
      });
      assert.equal(await list.locator('[role="option"]').count(), 2);
      await unselected.keyboard.press("Escape");
    }
    assert.equal(
      await unselected.getByRole("link", { name: "Add a learner →" }).count(),
      0,
    );
    await unselected.close();
  }
  // The account-scoped store must not carry earned crystals into another learner or account.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await fixture(page);
  /** Opens the target skill from the map's list, as a learner would. */
  const openTarget = async () => {
    await page.getByRole("button", { name: "Browse skills" }).click();
    await page
      .locator(`#pathways-browser a[href*="skill%3A${target.id}"]`)
      .click();
    await skillLayer(page).waitFor();
  };
  await page.goto(`${origin}/pathways`);
  await page
    .locator('.pathways-summary[aria-busy="false"]', {
      hasText: /^2 of \d+ skills earned/,
    })
    .waitFor({ state: "attached" });
  // A parent's child's map, at the child's own address in the Family space:
  // the child's practice is their own session (from their page or Today),
  // so the bar offers no /practice, which would be the adult's (resolve.ts).
  await page.waitForURL((url) =>
    url.pathname.startsWith(`/family/${FAMILY_ID}/kids/parent-one-a/`),
  );
  assert.equal(await page.locator("[data-shell-action]").count(), 0);
  await choose(page, "Learner", "parent-one-b");
  await page
    .locator('.pathways-summary[aria-busy="false"]', {
      hasText: /^0 of \d+ skills earned/,
    })
    .waitFor({ state: "attached" });
  await openTarget();
  assert.equal(
    await page
      .locator("[data-layer-frame]")
      .getByRole("link", { name: "Practice", exact: true })
      .count(),
    0,
  );
  await page.keyboard.press("Escape");
  await skillLayer(page).waitFor({ state: "detached" });
  // Escape puts the stack away: let that settle before the picker opens
  // over the map.
  await waitForSkills(page, []);
  await page.waitForTimeout(500);
  await choose(page, "Learner", "parent-one-a");
  await page
    .locator('.pathways-summary[aria-busy="false"]', {
      hasText: /^2 of \d+ skills earned/,
    })
    .waitFor({ state: "attached" });
  await page.evaluate(() => {
    (window as any).pathwaysAccount = "parent-two";
    window.dispatchEvent(new Event("pathways-session"));
  });
  await page
    .getByRole("button", { name: /^Learner/ })
    .filter({ hasText: "Choose learner" })
    .waitFor();
  assert.equal(
    await page.locator(".pathways-summary").textContent(),
    `0 of ${skills.length} skills earned · kindergarten through precalculus`,
  );
  await openTarget();
  assert.equal(
    await page
      .locator("[data-layer-frame]")
      .getByRole("link", { name: "Practice", exact: true })
      .count(),
    0,
  );
  await page.close();
  // A live catalog expansion preserves the selected skill, earned evidence and camera.
  const evolving = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
  });
  const growingCatalog = [...skills];
  await evolving.clock.install();
  await fixture(evolving, { catalogSkills: growingCatalog });
  await evolving.goto(`${origin}/pathways`);
  await onCanonicalMap(evolving, true);
  await evolving.locator(".pathways-canvas canvas").waitFor();
  await zoomIn(evolving);
  // Found in the list, the skill is framed; its name is the witness.
  await evolving.getByRole("button", { name: "Browse skills" }).click();
  await evolving
    .locator(`#pathways-browser a[href*="skill%3A${target.id}"]`)
    .click();
  await skillLayer(evolving).waitFor();
  const label = evolving
    .locator(".skill-label")
    .filter({ hasText: target.title });
  await label.waitFor();
  await evolving.waitForTimeout(300);
  const before = (await label.boundingBox())!;
  growingCatalog.push({
    ...target,
    id: "new-catalog-skill",
    title: "New catalog skill",
  });
  await evolving.clock.fastForward(300_100);
  await evolving
    .locator(".pathways-summary")
    .filter({ hasText: `of ${skills.length + 1} skills earned` })
    .waitFor({ state: "attached" });
  await label.waitFor();
  const after = (await label.boundingBox())!;
  assert(
    Math.hypot(before.x - after.x, before.y - after.y) < 15,
    "catalog refresh preserves the explored camera",
  );
  assert.equal(
    await skillLayer(evolving).getByRole("meter").getAttribute("aria-valuenow"),
    "10",
  );
  assert.deepEqual(await openSkills(evolving), [target.id]);
  await evolving.close();
  // The accessible list stays functional without WebGL and on an unauthenticated visit.
  const fallback = await browser.newPage({
    viewport: { width: 320, height: 844 },
  });
  await fixture(fallback, { signedIn: false });
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: any,
      ...args: any[]
    ) {
      if (String(kind).startsWith("webgl")) return null;
      return (original as any).call(this, kind, ...args);
    } as any;
  });
  await fallback.goto(`${origin}/pathways?skill=${target.id}`);
  // No canvas and no camera controls: the flat pathway in the map's place.
  await fallback.locator(".pathways-plan").waitFor();
  assert.equal(await fallback.locator("canvas").count(), 0);
  assert.equal(await fallback.locator(".pathways-camera").count(), 0);
  assert.equal(
    await fallback
      .locator(".pathways-status, .pathways-plan, .pathways-footer")
      .getByText(/\b3D\b|device/)
      .count(),
    0,
  );
  await fallback
    .getByRole("heading", { name: target.title, exact: true })
    .waitFor();
  assert.equal(
    await skillLayer(fallback)
      .getByRole("link", { name: "Try it free", exact: true })
      .getAttribute("href"),
    "/sign-up",
  );
  await noOverflow(fallback);
  await fallback.close();
  const failed = await browser.newPage({
    viewport: { width: 320, height: 844 },
  });
  await fixture(failed, { failProgress: true });
  await failed.goto(`${origin}/pathways`);
  await failed.getByText("Progress didn’t load.", { exact: false }).waitFor();
  await failed.getByRole("button", { name: "Retry", exact: true }).waitFor();
  await noOverflow(failed);
  await failed.close();
  const lost = await browser.newPage({ viewport: { width: 390, height: 900 } });
  await fixture(lost);
  await lost.goto(`${origin}/pathways`);
  await onCanonicalMap(lost, true);
  await lost.locator(".pathways-canvas canvas").waitFor();
  await zoomIn(lost);
  await lost
    .locator("canvas")
    .evaluate((el) =>
      el.dispatchEvent(new Event("webglcontextlost", { cancelable: true })),
    );
  await lost.locator(".pathways-plan").waitFor();
  assert.equal(await lost.locator("canvas").count(), 0);
  assert.equal(await lost.locator(".pathways-camera").count(), 0);
  // Every skill still opens its layer, its grade band unfolded first (bands
  // fold; only the learner's own opens by itself).
  const lostSkill = lost.locator(
    `.pathways-plan [data-plan-skill="${target.id}"]`,
  );
  const lostBand = lost.locator(".pathways-plan [data-plan-band]").filter({
    has: lost.locator(`[data-plan-skill="${target.id}"]`),
  });
  if (!(await lostBand.locator("details[open]").count()))
    await lostBand.locator("summary").first().click();
  await lostSkill.click();
  await lost
    .getByRole("heading", { name: target.title, exact: true })
    .waitFor();
  await lost.waitForTimeout(350);
  assert.equal(
    await lost.locator(".pathways-map-labels span").count(),
    0,
    "pending label timer cannot resurrect labels after context loss",
  );
  await lost.close();
  // Authored navigation works across grade bands without creating prerequisite links.
  for (const width of [320, 390, 768, 1280]) {
    for (const colorScheme of ["light", "dark"] as const) {
      const parity = await browser.newPage({
        viewport: { width, height: 900 },
        colorScheme,
        reducedMotion: "reduce",
      });
      await fixture(parity, { signedIn: false });
      await parity.goto(`${origin}/pathways/odd-and-even`);
      const related = skillLayer(parity);
      await related
        .getByText("When each kit holds two items", { exact: false })
        .waitFor();
      for (const explanation of [
        "Adding an even number keeps a number odd or even",
        "An even positive whole number has 2 as a factor",
        "When each kit holds two items",
        "Even and odd outcomes form sets",
      ])
        assert.equal(
          await related.getByText(explanation, { exact: false }).count(),
          1,
        );

      const application = related.getByRole("link", {
        name: new RegExp(`^${skillTitle("event-sets")}`),
      });
      const href = new URL((await application.getAttribute("href"))!, origin);
      assert.equal(href.pathname, "/pathways/event-sets");
      assert.equal(href.search, "");
      await application.scrollIntoViewIfNeeded();
      await noOverflow(parity);
      await parity.screenshot({
        path: `${output}/connections-${width}-${colorScheme}.png`,
      });
      await application.click();
      await waitForSkills(parity, ["event-sets"]);
      await parity
        .getByRole("heading", { name: skillTitle("event-sets"), exact: true })
        .waitFor();
      // Its connection back opens the other skill in the same sheet.
      await skillLayer(parity)
        .getByRole("link", { name: /^Odd and even/ })
        .click();
      await waitForSkills(parity, ["odd-and-even"]);
      assert.equal(new URL(parity.url()).pathname, "/pathways");
      assert.equal(await sheetOf(parity), "skill:odd-and-even");
      await parity
        .getByRole("heading", {
          name: skillTitle("odd-and-even"),
          exact: true,
        })
        .waitFor();
      await parity.close();
    }
  }
  console.log(
    process.env.AMP_MAP_FOCUS
      ? "Pathways focused cases: guest entry, canonical links, learner states, and phone card scrolling passed."
      : "Pathways: camera gesture/settle checks, 8 viewport/theme cases, guest entry, canonical links, learner states, phone card scrolling, durable crystals, URL restoration, WebGL fallback, and error recovery passed.",
  );
} finally {
  await browser.close();
  await vite.close();
}
