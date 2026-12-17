/**
 * The two doors on `/schools` and the study application in real browsers,
 * against the real API and a real database (docs/schools.md, "Two ways in").
 *
 * Signed out: the doors side by side, the application empty, every question
 * marked when sent blank, half answered and kept across a reload, then sent:
 * the thanks, a notice with every answer to the company mailbox, the row
 * saved with the applicant's mail held (its template has no approval), and
 * this browser's copy cleared. A teacher whose class runs a pilot (Birch Lane
 * School, Room 12 Math): the school card on the class's Today opens the doors,
 * and the application finds their school and role filled in.
 *
 * The doors are balanced: the same height, buttons on one line, no paragraph
 * past two lines, and no word of how the study will work.
 *
 * Chromium at 1280 and WebKit at 390, light and dark, by default; layout
 * checks and no layout shift on each screen. Each browser applies from its
 * own network address. Screenshots of synthetic data only, to --out.
 *
 *     AMP_TEST_DATABASE_URL=... npx tsx scripts/verify-school-study-ui.ts \
 *       [--runs chromium:1280,webkit:390] [--themes light,dark] \
 *       [--out artifacts/school-study] [--port 4416]
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { Pool } from "pg";
import {
  chromium as rawChromium,
  webkit,
  type Browser,
  type Page,
} from "playwright";
import { createServer } from "vite";
import { secureChromium } from "../browser-security.mjs";
import { registerAnalyticsRoutes } from "../src/analytics/routes";
import { registerUnavailableBilling } from "../src/billing/stripe/routes";
import type { LinkedMessage } from "../src/email/email.js";
import { registerFamilyRoutes } from "../src/family/routes";
import {
  studyLabels as label,
  studyPage,
} from "../src/research/school-application";
import { registerSchoolApplicationRoutes } from "../src/research/school-application-routes";
import { SchoolRepository } from "../src/schools/repository";
import { registerSchoolRoutes } from "../src/schools/routes";
import { INQUIRY_MAILBOX } from "../src/schools/share-routes";
import { buildApp } from "../src/server/app";
import { refuseStudentTokens } from "../src/server/auth";
import { ApiError, PostgresRepository } from "../src/server/repository";
import { probe, settle, shellRecord, shiftRecorder } from "./app-shell-probe";
import { migrate } from "./migrate";
import { assertTestDatabaseTarget } from "./test-database-preflight";

const url = process.env.AMP_TEST_DATABASE_URL;
if (!url) throw new Error("AMP_TEST_DATABASE_URL is required");
assertTestDatabaseTarget(url);
const argument = (name: string) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};
const runs = (argument("--runs") ?? "chromium:1280,webkit:390")
  .split(",")
  .map((run) => {
    const [engine, width] = run.split(":");
    return { engine: engine as "chromium" | "webkit", width: Number(width) };
  });
const themes = (argument("--themes") ?? "light,dark").split(",") as (
  "light" | "dark"
)[];
const OUT = argument("--out") ?? "artifacts/school-study";
const webPort = Number(argument("--port") ?? 4416),
  apiPort = webPort + 1,
  origin = `http://127.0.0.1:${webPort}`;
const SIGNED_OUT_KEY = "amp.dev.signedOut";
const DRAFT_KEY = "amp.study-application";

const failures: string[] = [];
let passed = 0;
function check(name: string, ok: boolean, detail: unknown = "") {
  if (ok) passed++;
  else failures.push(`${name}: ${JSON.stringify(detail).slice(0, 400)}`);
}

const schema = `amp_school_study_ui_${randomUUID().replaceAll("-", "")}`;
const admin = new Pool({ connectionString: url, max: 1 });
const scoped = new URL(url);
scoped.searchParams.set("options", `-c search_path=${schema}`);
await admin.query(`CREATE SCHEMA ${schema}`);
await migrate(scoped.href);
const learning = new PostgresRepository(scoped.href);
const db = learning.pool;
const schools = new SchoolRepository(db);

/** One signed-in browser per account: the fixture header says who it is. */
const authenticate = refuseStudentTokens(async (request) => {
  if (request.headers.authorization !== "Bearer amp-local-development")
    throw new ApiError(401, "Sign in to continue");
  const who = request.headers["x-fixture-account"];
  return typeof who === "string" ? who : "development-household";
});
const mailed: { to: string; subject: string; text: string }[] = [];
const mail = async (to: string, { subject, text }: LinkedMessage) => {
  mailed.push({ to, subject, text });
};
// Each browser says which address it applies from (the per-address limit).
const api = buildApp({
  repository: learning,
  authenticate,
  trustedProxies: ["127.0.0.1"],
});
await registerFamilyRoutes(api, { pool: db, authenticate });
await registerSchoolRoutes(api, {
  pool: db,
  authenticate,
  services: {
    secret: "synthetic-school-study-fixture-secret-0123456789",
    origin,
    learning,
    mail,
  },
});
await registerSchoolApplicationRoutes(api, {
  pool: db,
  origins: [origin],
  origin,
  authenticate,
  mail,
});
await registerUnavailableBilling(api, authenticate);
await registerAnalyticsRoutes(api, { pool: db, authenticate });
api.get("/api/v1/auth-config", async () => ({ mode: "development" }));
await api.listen({ host: "127.0.0.1", port: apiPort });
const vite = await createServer({
  cacheDir: "node_modules/.vite-school-study",
  server: {
    hmr: false,
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    proxy: { "/api": `http://127.0.0.1:${apiPort}` },
  },
});
await vite.listen();
await mkdir(OUT, { recursive: true });

/** The teacher persona: their class at Birch Lane School runs its pilot. */
async function teacherInPilot(suffix: string) {
  const org = await schools.createOrg({
    name: "Birch Lane School",
    kind: "school",
    timezone: "America/New_York",
  });
  const klass = await schools.createClass(org.id, { name: "Room 12 Math" });
  const teacher = `fixture-teacher-${suffix}`;
  await schools.addStaff({
    orgId: org.id,
    role: "teacher",
    givenName: "Owen",
    familyName: "Sato",
    accountId: teacher,
    classId: klass.id,
  });
  for (const nickname of ["AB", "CD"])
    await schools.provisionStudent(org.id, {
      birthYear: new Date().getFullYear() - 11,
      nickname,
      classId: klass.id,
    });
  const pilot = await fetch(
    `http://127.0.0.1:${apiPort}/api/v1/school/classes/${klass.id}/pilot/activate`,
    {
      method: "POST",
      headers: {
        authorization: "Bearer amp-local-development",
        "x-fixture-account": teacher,
        "content-type": "application/json",
        origin,
      },
      body: "{}",
    },
  );
  assert.ok(pilot.ok, `pilot ${pilot.status} ${await pilot.text()}`);
  return { org, klass, teacher };
}

let addresses = 0;
async function device(
  browser: Browser,
  width: number,
  theme: "light" | "dark",
  options: { account?: string; signedOut?: boolean } = {},
) {
  const context = await browser.newContext({
    viewport: { width, height: width < 720 ? 844 : 900 },
    colorScheme: theme,
    extraHTTPHeaders: {
      "x-forwarded-for": `198.51.100.${++addresses}`,
      ...(options.account ? { "x-fixture-account": options.account } : {}),
    },
  });
  await context.addInitScript(shiftRecorder);
  if (options.signedOut)
    await context.addInitScript((key) => {
      try {
        sessionStorage.setItem(key, "1");
      } catch {
        /* The blank page before the first navigation has no storage. */
      }
    }, SIGNED_OUT_KEY);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 500 && response.url().includes("/api/"))
      errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
  });
  return { context, page, errors };
}

const settled = async (page: Page) => {
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  await settle(page, 400);
};
async function geometry(page: Page, name: string) {
  const result = await probe(page);
  check(`${name}: no sideways scroll`, result.overflow === 0, result.overflow);
  check(`${name}: targets`, !result.smallTargets.length, result.smallTargets);
  check(
    `${name}: mid-word wraps`,
    !result.midWordWraps.length,
    result.midWordWraps,
  );
  check(`${name}: truncated`, !result.truncated.length, result.truncated);
  check(`${name}: overlaps`, !result.overlaps.length, result.overlaps);
  const { shifts, cls } = await shellRecord(page);
  check(`${name}: CLS ≤ 0.01`, cls <= 0.01, cls);
  check(`${name}: nothing moved`, shifts.length === 0, shifts);
}
const shot = (page: Page, name: string, width: number, theme: string) =>
  page.screenshot({
    path: `${OUT}/${name}-${width}-${theme}.png`,
    fullPage: true,
  });

const part = (page: Page, field: string) =>
  page.locator(`[data-study="${field}"]`);
/** The app's select: a button that opens a list of options. */
const chosen = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).getAttribute("data-value");
async function choose(page: Page, name: string, value: string) {
  await page.getByRole("button", { name, exact: true }).click();
  const list = page.getByRole("listbox", { name, exact: true });
  await list.locator(`[role=option][data-value="${value}"]`).click();
  await list.waitFor({ state: "hidden" });
}
/** Every answer still empty, answered as a fixture school would. */
async function answerRest(page: Page) {
  const text = async (_field: string, name: string, value: string) => {
    const box = page.getByLabel(name, { exact: true });
    if (!(await box.inputValue())) await box.fill(value);
  };
  const select = async (_field: string, name: string, value: string) => {
    if (!(await chosen(page, name))) await choose(page, name, value);
  };
  const pick = async (field: string, name: string) => {
    const group = part(page, field);
    if (
      !(await group
        .locator('[aria-checked="true"],[aria-pressed="true"]')
        .count())
    )
      await group
        .getByRole(
          field === "bands" || field === "tests" ? "button" : "radio",
          { name, exact: true },
        )
        .click();
  };
  await text("name", label.name, "Fixture Leader");
  await select("role", label.role, "school-leader");
  await text("email", label.email, "leader@fixture.example");
  await pick("applyingFor", "A school");
  await text("institution", label.institution, "Fixture Middle School");
  await select("state", label.state, "GA");
  await pick("sector", "Public");
  await pick("bands", "6–8");
  await text("students", label.students, "240");
  await text("teachers", label.teachers, "4");
  await text("program", label.program, "A fixture textbook");
  await select("minutes", label.minutes, "60-90");
  await select("devices", label.devices, "one-each");
  await pick("tests", "MAP Growth");
  await select("frequency", label.frequency, "fall-spring");
  await pick("shareScores", "Yes");
  await pick("startLater", "Maybe");
  await pick("canSign", "Yes");
  await select("start", label.start, "2027-01");
  await text("why", label.why, "Our students arrive years apart in math.");
}

/**
 * Two fields side by side line up (the kit's one field height and one
 * label gap, ui/tokens.css `--field-height`, `--field-label-gap`): in every
 * row of two questions, the two controls' top and bottom edges are equal
 * within 1 px, at 768 and 1280 px.
 */
async function rowsLineUp(page: Page, at: string) {
  const viewport = page.viewportSize()!;
  for (const width of [768, 1280]) {
    await page.setViewportSize({ width, height: viewport.height });
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    const rows = await page.evaluate(() => {
      const control = (part: Element) =>
        part.querySelector<HTMLElement>(
          'input:not([type="hidden"]), textarea, .premium-select, [role="radiogroup"]',
        );
      const parents = new Set(
        [...document.querySelectorAll("[data-study]")].map(
          (part) => part.parentElement!,
        ),
      );
      return [...parents].flatMap((parent) => {
        const parts = [...parent.children].filter((child) =>
          child.matches("[data-study]"),
        );
        if (parts.length !== 2) return [];
        const [a, b] = parts.map((part) => control(part));
        if (!a || !b) return [];
        const [ra, rb] = [a, b].map((el) => el.getBoundingClientRect());
        // Side by side, not stacked.
        if (Math.abs(ra!.left - rb!.left) < 1 || ra!.bottom <= rb!.top)
          return [];
        return [
          {
            fields: parts.map((part) => part.getAttribute("data-study")),
            top: rb!.top - ra!.top,
            bottom: rb!.bottom - ra!.bottom,
          },
        ];
      });
    });
    check(
      `${at} ${width}: rows of two fields`,
      rows.length >= 4,
      rows.map((row) => row.fields.join("+")),
    );
    for (const row of rows)
      check(
        `${at} ${width}: ${row.fields.join(" beside ")} line up`,
        Math.abs(row.top) <= 1 && Math.abs(row.bottom) <= 1,
        row,
      );
  }
  await page.setViewportSize(viewport);
}

async function journey(
  engine: "chromium" | "webkit",
  width: number,
  theme: "light" | "dark",
) {
  const at = `${engine} ${width} ${theme}`;
  const browser = await (
    engine === "webkit" ? webkit : secureChromium(rawChromium)
  ).launch();
  try {
    // A visitor, signed out: the doors.
    const visitor = await device(browser, width, theme, { signedOut: true });
    const { page } = visitor;
    await page.goto(`${origin}/schools#ways`);
    const ways = page.locator("#ways");
    await ways.waitFor();
    await settled(page);
    const top = await ways.evaluate((el) => el.getBoundingClientRect().top);
    check(
      `${at} /schools#ways opens at the doors`,
      top >= -2 && top < 200,
      top,
    );
    for (const heading of ["Get AMP now", "Join the study"])
      check(
        `${at} door "${heading}"`,
        await ways.getByRole("heading", { name: heading }).isVisible(),
      );
    check(
      `${at} the quote door leads to Talk to us`,
      (await ways
        .getByRole("link", { name: "Get a quote" })
        .getAttribute("href")) === "/schools#talk",
    );
    const words = await ways.innerText();
    check(
      `${at} the doors: a quote, or the study as a research partner`,
      /Pay by purchase order or invoice\./.test(words) &&
        /Use AMP free as a research partner\./.test(words) &&
        /we’ll get back to you\./.test(words),
      words,
    );
    check(
      `${at} the doors say nothing of how the study will work`,
      !/lottery|limited|take part fully|rostering|January 2027/i.test(words),
      words,
    );
    // Balanced: the cards the same height, the buttons on one line and the
    // same kind, and no paragraph past two lines.
    const balance = await ways.evaluate((section) => {
      const cards = [...section.querySelectorAll("article")];
      const box = (el: Element) => el.getBoundingClientRect();
      const buttons = cards.map((card) => card.querySelector("a")!);
      const lines = [...section.querySelectorAll("article p")].map((p) => {
        const height = box(p).height;
        const line = parseFloat(getComputedStyle(p).lineHeight);
        return Math.round(height / line);
      });
      return {
        heights: cards.map((card) => Math.round(box(card).height)),
        tops: buttons.map((button) => Math.round(box(button).top)),
        sideBySide: box(cards[0]!).top === box(cards[1]!).top,
        // The look, not the class list: the router marks the link to this
        // page "active".
        kinds: buttons.map((button) => {
          const style = getComputedStyle(button);
          return `${style.backgroundColor} ${style.color} ${style.fontWeight} ${Math.round(box(button).height)}`;
        }),
        lines,
      };
    });
    check(
      `${at} doors: the same height`,
      Math.abs(balance.heights[0]! - balance.heights[1]!) <= 1,
      balance.heights,
    );
    if (balance.sideBySide)
      check(
        `${at} doors: buttons on one line`,
        balance.tops[0] === balance.tops[1],
        balance.tops,
      );
    check(
      `${at} doors: the buttons carry equal weight`,
      balance.kinds[0] === balance.kinds[1],
      balance.kinds,
    );
    check(
      `${at} doors: no paragraph past two lines`,
      balance.lines.every((count) => count <= 2),
      balance.lines,
    );
    await ways.screenshot({ path: `${OUT}/doors-${width}-${theme}.png` });
    await geometry(page, `${at} /schools`);

    // Apply: the application, empty.
    await ways.getByRole("link", { name: "Apply" }).click();
    await page.waitForURL(`${origin}/schools/study`);
    await page
      .getByRole("heading", { level: 1, name: studyPage.title })
      .waitFor();
    await settled(page);
    check(
      `${at} the application: its title and how long it takes, nothing more`,
      await page.getByText(studyPage.note, { exact: true }).isVisible(),
    );
    check(
      `${at} the application says nothing of how the study will work`,
      !/lottery|limited|take part fully|rostering|I understand/i.test(
        await page.locator("main").innerText(),
      ),
    );
    await geometry(page, `${at} /schools/study empty`);
    await shot(page, "form-empty", width, theme);
    await rowsLineUp(page, at);

    // Sent blank: every question says what it needs; nothing is sent.
    const send = page.getByRole("button", { name: studyPage.send });
    await send.click();
    await page
      .locator("[data-field-error]:not(:empty), [role=alert]:not(:empty)")
      .first()
      .waitFor();
    await page.waitForTimeout(400);
    const focused = await page.evaluate(() =>
      document.activeElement
        ?.closest("[data-study]")
        ?.getAttribute("data-study"),
    );
    check(
      `${at} the first question to answer has the focus`,
      focused === "name",
      focused,
    );
    const marked = await page
      .locator("[data-study]")
      .evaluateAll(
        (parts) =>
          parts.filter((el) =>
            /\S/.test(
              [
                ...el.querySelectorAll(
                  '[data-field-error], [id$="-error"], .amp-field-error',
                ),
              ]
                .map((e) => e.textContent)
                .join(""),
            ),
          ).length,
      );
    check(`${at} blank: the questions are marked`, marked >= 15, marked);
    check(
      `${at} blank: nothing sent`,
      mailed.length === sentBefore,
      mailed.length,
    );
    await shot(page, "form-errors", width, theme);

    // Half answered, then a reload: every answer is still there.
    await page.getByLabel(label.name, { exact: true }).fill("Fixture Leader");
    await page
      .getByLabel(label.email, { exact: true })
      .fill("leader@fixture.example");
    await page
      .getByLabel(label.institution, { exact: true })
      .fill("Fixture Middle School");
    await choose(page, label.state, "GA");
    await part(page, "bands")
      .getByRole("button", { name: "6–8", exact: true })
      .click();
    await part(page, "sector")
      .getByRole("radio", { name: "Public", exact: true })
      .click();
    await page.getByLabel(label.students, { exact: true }).fill("240");
    await page.reload();
    await page
      .getByRole("heading", { level: 1, name: studyPage.title })
      .waitFor();
    await settled(page);
    check(
      `${at} reload: answers kept`,
      (await page.getByLabel(label.name, { exact: true }).inputValue()) ===
        "Fixture Leader" &&
        (await page
          .getByLabel(label.institution, { exact: true })
          .inputValue()) === "Fixture Middle School" &&
        (await chosen(page, label.state)) === "GA" &&
        (await page
          .getByLabel(label.students, { exact: true })
          .inputValue()) === "240" &&
        (await part(page, "bands")
          .getByRole("button", { name: "6–8", exact: true })
          .getAttribute("aria-pressed")) === "true" &&
        (await part(page, "sector")
          .getByRole("radio", { name: "Public", exact: true })
          .getAttribute("aria-checked")) === "true",
    );
    check(
      `${at} reload: no errors shown`,
      !(await page.locator("[data-field-error]:not(:empty)").count()),
    );
    await geometry(page, `${at} /schools/study half answered`);
    await shot(page, "form-half-reloaded", width, theme);

    // Sent: the thanks, the notice, the row, and no copy left behind.
    await answerRest(page);
    await send.click();
    const thanks = page
      .getByRole("status")
      .filter({ hasText: studyPage.sent.heading });
    await thanks.waitFor();
    await settled(page);
    check(
      `${at} thanks: we'll get back to you at the address`,
      /We’ll get back to you at leader@fixture\.example\./.test(
        await thanks.innerText(),
      ),
      await thanks.innerText(),
    );
    const start = thanks.getByRole("link", { name: "start a class today" });
    check(
      `${at} thanks: any teacher can start a class`,
      /^\/sign-up/.test((await start.getAttribute("href")) ?? ""),
      await start.getAttribute("href"),
    );
    const notice = mailed.at(-1);
    check(
      `${at} notice to the company mailbox, every answer`,
      notice?.to === INQUIRY_MAILBOX &&
        notice.subject ===
          "Study application: Fixture Middle School (GA), 240 students" &&
        /Why: Our students arrive years apart in math\./.test(notice.text),
      notice,
    );
    check(
      `${at} no mail to the applicant without the founder's go`,
      !mailed.some((entry) => entry.to === "leader@fixture.example"),
    );
    const { rows } = await db.query(
      "SELECT applicant_mail, notice_sent_at IS NOT NULL AS noticed, account_id FROM amp_school_study_applications WHERE lower(email)='leader@fixture.example'",
    );
    check(
      `${at} saved, applicant mail held`,
      rows.length === 1 &&
        rows[0].applicant_mail === "held" &&
        rows[0].noticed &&
        rows[0].account_id === null,
      rows,
    );
    const left = await page.evaluate(
      (key) =>
        JSON.parse(localStorage.getItem(key) ?? "{}")?.state?.draft ?? {},
      DRAFT_KEY,
    );
    check(`${at} this browser's copy cleared`, !Object.keys(left).length, left);
    await geometry(page, `${at} /schools/study sent`);
    await shot(page, "confirmation", width, theme);
    check(
      `${at} visitor: no page errors`,
      !visitor.errors.length,
      visitor.errors,
    );
    await visitor.context.close();

    // A teacher in a pilot: the school card opens the doors; the application
    // knows their school and role.
    const fixture = await teacherInPilot(`${engine}-${width}-${theme}`);
    const teacher = await device(browser, width, theme, {
      account: fixture.teacher,
    });
    await teacher.page.goto(
      `${origin}/school/${fixture.org.id}/classes/${fixture.klass.id}/today`,
    );
    const card = teacher.page.locator('[data-ask="school"]');
    await card.waitFor();
    await card.getByRole("link", { name: "For schools" }).click();
    await teacher.page.waitForURL(`${origin}/schools#ways`);
    const doors = teacher.page.locator("#ways");
    await doors.waitFor();
    await settled(teacher.page);
    const doorsTop = await doors.evaluate(
      (el) => el.getBoundingClientRect().top,
    );
    check(
      `${at} school card lands on the doors`,
      doorsTop >= -2 && doorsTop < 200,
      doorsTop,
    );
    await doors.getByRole("link", { name: "Apply" }).click();
    await teacher.page.waitForURL(`${origin}/schools/study`);
    const institution = teacher.page.getByLabel(label.institution, {
      exact: true,
    });
    await teacher.page.waitForFunction(
      (name) =>
        [...document.querySelectorAll("input")].some(
          (input) => input.value === name,
        ),
      "Birch Lane School",
    );
    check(
      `${at} teacher: school and role filled in`,
      (await institution.inputValue()) === "Birch Lane School" &&
        (await chosen(teacher.page, label.role)) === "teacher" &&
        (await part(teacher.page, "applyingFor")
          .getByRole("radio", { name: "A school", exact: true })
          .getAttribute("aria-checked")) === "true",
    );
    await settled(teacher.page);
    await geometry(teacher.page, `${at} /schools/study teacher`);
    await shot(teacher.page, "teacher-prefilled", width, theme);
    await answerRest(teacher.page);
    await teacher.page
      .getByLabel(label.email, { exact: true })
      .fill(`owen-${engine}-${theme}@fixture.example`);
    await teacher.page.getByRole("button", { name: studyPage.send }).click();
    const sentToo = teacher.page
      .getByRole("status")
      .filter({ hasText: studyPage.sent.heading });
    await sentToo.waitFor();
    check(
      `${at} teacher: the thanks starts a class directly`,
      (await sentToo
        .getByRole("link", { name: "start a class today" })
        .getAttribute("href")) === "/school/start",
    );
    const mine = await db.query(
      "SELECT account_id, institution FROM amp_school_study_applications WHERE email=$1",
      [`owen-${engine}-${theme}@fixture.example`],
    );
    check(
      `${at} teacher: the application keeps their account`,
      mine.rows[0]?.account_id === fixture.teacher &&
        mine.rows[0]?.institution === "Birch Lane School",
      mine.rows,
    );
    check(
      `${at} teacher: no page errors`,
      !teacher.errors.length,
      teacher.errors,
    );
    await teacher.context.close();
  } finally {
    await browser.close();
  }
}

let sentBefore = 0;
let exit = 0;
try {
  for (const { engine, width } of runs)
    for (const theme of themes) {
      sentBefore = mailed.length;
      // Each run applies afresh with the same address: a new database row.
      await db.query("DELETE FROM amp_school_study_applications");
      await journey(engine, width, theme);
    }
  // The doors and the application, counted (the collector flushes on a timer).
  const deadline = Date.now() + 15_000;
  let steps: string[] = [];
  while (Date.now() < deadline) {
    steps = (
      await db.query(
        "SELECT DISTINCT props->>'step' AS step FROM amp_funnel_events WHERE event='school_door' ORDER BY 1",
      )
    ).rows.map((row) => row.step);
    if (steps.length >= 3) break;
    await new Promise((done) => setTimeout(done, 500));
  }
  check(
    "school_door counts the study door, the start and the send",
    ["sent", "start", "study"].every((step) => steps.includes(step)),
    steps,
  );
  if (failures.length) {
    console.error(
      `${failures.length} failed, ${passed} passed:\n${failures.join("\n")}`,
    );
    exit = 1;
  } else console.log(`School study application verified: ${passed} checks`);
} catch (error) {
  console.error(error);
  if (failures.length) console.error(failures.join("\n"));
  exit = 1;
} finally {
  await vite.close();
  await api.close();
  await learning.pool.end();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
}
process.exit(exit);
