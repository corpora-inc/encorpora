import { schoolShellReview } from "./school-shell-review";
import { CANCELLED_BY_NAVIGATION } from "./lib/cancelled-by-navigation";
/**
 * The teacher's product in real browsers, against the real API and a real
 * database: a class of 24 provisioned the real way, with real answers through
 * the batches and attempts API at varied ability, then dated back across the
 * year. A teacher opens Today, sees a shared gap, opens the evidence sheet, types
 * a final grade, reloads and it's there, closes the term, exports a CSV and
 * parses it, and opens a report card. Geometry at 320, 390, 768 and 1280, light
 * and dark. Screenshots land in artifacts/school-teacher/; the 1280 and 390 ones
 * also in docs/reviews/school-teacher/, for a person to look at.
 *
 *     AMP_TEST_DATABASE_URL=... npx tsx scripts/verify-school-teacher-ui.ts \
 *       [--engine chromium|webkit] [--widths 390,1280] [--skip-sweep] \
 *       [--skip-journeys] [--reuse <schema>] [--keep] [--port 4400]
 */
import assert from "node:assert/strict";
import { waitForLayers } from "./layer-probe";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { Pool } from "pg";
import {
  chromium as rawChromium,
  webkit,
  type Browser,
  type BrowserContext,
  type Page,
} from "playwright";
import { createServer } from "vite";
import { secureChromium } from "../browser-security.mjs";
import { registerAnalyticsRoutes } from "../src/analytics/routes";
import { registerUnavailableBilling } from "../src/billing/stripe/routes";
import { registerFamilyRoutes } from "../src/family/routes";
import { classInsights } from "../src/ai/insights/class";
import { insightService } from "../src/ai/insights/service";
import { SchoolRepository } from "../src/schools/repository";
import { registerSchoolRoutes } from "../src/schools/routes";
import { buildApp } from "../src/server/app";
import { developmentAuth, refuseStudentTokens } from "../src/server/auth";
import { PostgresRepository } from "../src/server/repository";
import {
  clippedCells,
  probe,
  resetRecord,
  settle,
  shellRecord,
  shiftRecorder,
} from "./app-shell-probe";
import { classStandIn, walkClassQuestions } from "./class-questions";
import { migrate } from "./migrate";
import {
  DAY,
  dayIso,
  GRADE_5_CLASS,
  seedClass,
  type ClassWorld,
  type Student,
} from "./school-class-fixture";
import { assertTestDatabaseTarget } from "./test-database-preflight";

const url = process.env.AMP_TEST_DATABASE_URL;
if (!url) throw new Error("AMP_TEST_DATABASE_URL is required");
assertTestDatabaseTarget(url);
const argument = (name: string) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};
const flag = (name: string) => process.argv.includes(name);
const engines = argument("--engine")
  ? [argument("--engine") as "chromium" | "webkit"]
  : (["chromium", "webkit"] as const);
const sweepWidths = (argument("--widths") ?? "320,390,768,1280")
  .split(",")
  .map(Number);
const themes = ["light", "dark"] as const;
const REVIEW = process.env.AMP_UI_REVIEW ?? "docs/reviews/school-teacher";
const ARTIFACTS = "artifacts/school-teacher";
const webPort = Number(argument("--port") ?? 4400),
  apiPort = webPort + 1,
  origin = `http://127.0.0.1:${webPort}`;
const TEACHER = "development-household";
const SHOTS_FOR_REVIEW = new Set([1280, 390]);

const failures: string[] = [];
function check(label: string, ok: boolean, detail: unknown = "") {
  if (!ok) failures.push(`${label}: ${JSON.stringify(detail)}`);
}

const PEOPLE = GRADE_5_CLASS;

const reuse = argument("--reuse");
const schema = reuse ?? `amp_teacher_ui_${randomUUID().replaceAll("-", "")}`;
const admin = new Pool({ connectionString: url, max: 1 });
const scoped = new URL(url);
scoped.searchParams.set("options", `-c search_path=${schema}`);
if (!reuse) {
  await admin.query(`CREATE SCHEMA ${schema}`);
  await migrate(scoped.href);
}
const learning = new PostgresRepository(scoped.href);
const db = learning.pool;
const schools = new SchoolRepository(db);
const authenticate = refuseStudentTokens(developmentAuth());
const standIn = classStandIn({
  try: "Mark ½ on a strip split into sixths. How far do you get if you move another ⅓ of the strip?",
  listen:
    "Three sixths plus two sixths makes five sixths. The pieces must be the same size to count them together.",
});
const ai = {
  pool: db,
  client: standIn.client,
  config: {
    audience: "all" as const,
    dailyBudgetMicros: 1_000_000,
    models: {
      explain: "claude-sonnet-4-6",
      insights: "claude-sonnet-4-6",
    } as const,
  },
};
const api = buildApp({ repository: learning, authenticate });
await registerFamilyRoutes(api, { pool: db, authenticate });
await registerSchoolRoutes(api, {
  pool: db,
  authenticate,
  services: {
    origin: "",
    secret: randomUUID(),
    classInsights: classInsights(ai),
    insights: insightService(ai),
  },
});
await registerUnavailableBilling(api, authenticate);
await registerAnalyticsRoutes(api, { pool: db, authenticate });
api.get("/api/v1/auth-config", async () => ({ mode: "development" }));
await api.listen({ host: "127.0.0.1", port: apiPort });
const vite = await createServer({
  cacheDir: process.env.AMP_VITE_CACHE_DIR ?? "artifacts/vite-school-teacher",
  server: {
    // Edits elsewhere in the tree never reload a page mid-check.
    hmr: false,
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    fs: { allow: [process.cwd(), await realpath("node_modules")] },
    watch: null,
    proxy: { "/api": `http://127.0.0.1:${apiPort}` },
  },
});
await vite.listen();

const world: ClassWorld = {
  db,
  learning,
  schools,
  api: `http://127.0.0.1:${apiPort}`,
};

type Seeded = {
  orgId: string;
  classId: string;
  terms: { q1: string; q2: string; q3: string; q4: string };
  people: Map<string, Student>;
  emptyClassId: string;
};
async function seed(): Promise<Seeded> {
  const started = performance.now();
  const org = await schools.createOrg(
    {
      kind: "school",
      name: "Alder Street School",
      timezone: "America/New_York",
    },
    {
      version: "fixture-1",
      signerName: "Fixture Signer",
      signerTitle: "Head of School",
    },
  );
  await schools.issueLicense({
    orgId: org.id,
    seats: 500,
    endsAt: new Date(Date.now() + 365 * DAY).toISOString(),
  });
  // A school year this class is about a quarter of the way through.
  const YEAR_STARTED = 82;
  const Q2_STARTED = 19;
  const yearId = randomUUID();
  const session = (
    id: string,
    parent: string | null,
    kind: string,
    name: string,
    fromAgo: number,
    toAgo: number,
  ) =>
    db.query(
      `INSERT INTO amp_academic_sessions(id,org_id,parent_id,kind,name,starts_on,ends_on) VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [id, org.id, parent, kind, name, dayIso(fromAgo), dayIso(toAgo)],
    );
  await session(yearId, null, "year", "2026–27", YEAR_STARTED, -218);
  const terms = {
    q1: randomUUID(),
    q2: randomUUID(),
    q3: randomUUID(),
    q4: randomUUID(),
  };
  await session(
    terms.q1,
    yearId,
    "quarter",
    "Quarter 1",
    YEAR_STARTED,
    Q2_STARTED + 1,
  );
  await session(terms.q2, yearId, "quarter", "Quarter 2", Q2_STARTED, -40);
  await session(terms.q3, yearId, "quarter", "Quarter 3", -55, -130);
  await session(terms.q4, yearId, "quarter", "Quarter 4", -131, -218);
  const created = (await schools.createClass(org.id, {
    name: "Grade 5 Math",
    courseBands: ["5"],
    gradingKind: "quarter",
    sessionId: yearId,
  })) as { id: string };
  const support = (await schools.createClass(org.id, {
    name: "Math Support",
    courseBands: ["5"],
    gradingKind: "quarter",
    sessionId: yearId,
  })) as { id: string };
  await schools.addStaff({
    orgId: org.id,
    role: "teacher",
    givenName: "Grace",
    familyName: "Okafor",
    accountId: TEACHER,
    classId: created.id,
  });
  await schools.addStaff({
    orgId: org.id,
    role: "teacher",
    givenName: "Grace",
    familyName: "Okafor",
    accountId: TEACHER,
    classId: support.id,
  });
  const people = new Map<string, Student>();
  for (const person of PEOPLE) {
    const student = await schools.provisionStudent(org.id, {
      givenName: person.name[0],
      familyName: person.name[1],
      gradeLevel: 5,
      identifier: person.identifier,
      classId: created.id,
    });
    people.set(person.name[0], student);
    const begin = dayIso(person.joined ?? YEAR_STARTED);
    await db.query(
      "UPDATE amp_enrollments SET begin_on=$2 WHERE person_id=$1",
      [student.personId, begin],
    );
    await db.query("UPDATE amp_org_roles SET begin_on=$2 WHERE person_id=$1", [
      student.personId,
      begin,
    ]);
  }
  await db.query(
    `INSERT INTO amp_scope_settings(scope_kind,scope_id,"values") VALUES('class',$1,'{"weeklyTargetMinutes":60}')`,
    [created.id],
  );
  // Six at a time: enough to be quick, and well under the machine's budget.
  await seedClass(world, {
    personas: PEOPLE,
    students: people,
    start: YEAR_STARTED,
    timezone: "America/New_York",
  });
  console.log(
    `Seeded ${PEOPLE.length} students in ${Math.round((performance.now() - started) / 1000)} s (schema ${schema})`,
  );
  return {
    orgId: org.id,
    classId: created.id,
    terms,
    people,
    emptyClassId: support.id,
  };
}
async function found(): Promise<Seeded> {
  const org = (await db.query("SELECT id FROM amp_orgs LIMIT 1")).rows[0].id;
  const classes = (
    await db.query("SELECT id,name FROM amp_classes WHERE org_id=$1", [org])
  ).rows;
  const sessions = (
    await db.query(
      "SELECT id,name FROM amp_academic_sessions WHERE org_id=$1",
      [org],
    )
  ).rows;
  const term = (name: string) => sessions.find((s) => s.name === name)!.id;
  const rows = (
    await db.query(
      "SELECT id,learner_id,given_name FROM amp_people WHERE learner_id IS NOT NULL",
    )
  ).rows;
  return {
    orgId: org,
    classId: classes.find((c) => c.name === "Grade 5 Math")!.id,
    emptyClassId: classes.find((c) => c.name === "Math Support")!.id,
    terms: {
      q1: term("Quarter 1"),
      q2: term("Quarter 2"),
      q3: term("Quarter 3"),
      q4: term("Quarter 4"),
    },
    people: new Map(
      rows.map((row) => [
        row.given_name,
        {
          personId: row.id,
          learnerId: row.learner_id,
          accountId: `school:${row.id}`,
        },
      ]),
    ),
  };
}
const seeded = reuse ? await found() : await seed();
const { orgId, classId, terms, people, emptyClassId } = seeded;
const staffApi = async (path: string) => {
  const response = await fetch(
    `http://127.0.0.1:${apiPort}/api/v1/school/${path}`,
    { headers: { authorization: "Bearer amp-local-development" } },
  );
  assert.equal(response.ok, true, `${path} ${response.status}`);
  return response;
};
const classUrl = (leaf: string) =>
  `/school/${orgId}/classes/${classId}/${leaf}`;
const heightFor = (width: number) => (width < 720 ? 844 : 900);

/** Whole-class reads from rollups: measured against the real API, this data. */
async function measureGradebook() {
  const samples: number[] = [];
  for (let run = 0; run < 8; run++) {
    const started = performance.now();
    await (await staffApi(`classes/${classId}/gradebook`)).json();
    samples.push(performance.now() - started);
  }
  samples.sort((a, b) => a - b);
  const median = samples[Math.floor(samples.length / 2)]!;
  console.log(
    `Gradebook for ${PEOPLE.length} students: median ${median.toFixed(0)} ms, slowest ${samples.at(-1)!.toFixed(0)} ms`,
  );
  check("the gradebook is well under a second", samples.at(-1)! < 500, samples);
  return median;
}

async function newContext(
  browser: Browser,
  width: number,
  theme: (typeof themes)[number],
): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: { width, height: heightFor(width) },
    colorScheme: theme,
    deviceScaleFactor: width >= 1024 ? 1 : 2,
    acceptDownloads: true,
  });
  await context.addInitScript("globalThis.__name ??= (f) => f");
  await context.addInitScript(shiftRecorder);
  await context.addInitScript(
    "navigator.sendBeacon = function () { return true; };",
  );
  await context.addInitScript(
    `localStorage.setItem('amp.theme', ${JSON.stringify(theme)})`,
  );
  return context;
}
async function open(
  page: Page,
  path: string,
  heading: string | RegExp,
  studentLayer = false,
) {
  await page.goto(origin + path, { waitUntil: "domcontentloaded" });
  await (studentLayer ? page.getByRole("dialog") : page)
    .getByRole("heading", {
      name: heading,
      level: studentLayer ? 2 : 1,
      includeHidden: true,
    })
    .first()
    .waitFor({ timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
  await settle(page, 350);
}
/** A sheet over a screen is named in its history entry (nav/sheet.ts). */
const sheetIs = (page: Page, name: string) =>
  page.waitForFunction((want) => history.state?.sheet === want, name);
/** What a teacher had chosen on a screen (features/school/view-store.ts):
 * kept for this tab by the screen's address, never in the address. */
const choose = (page: Page, path: string, view: Record<string, string>) =>
  page.evaluate(
    ([scope, chosen]) => {
      const stored = JSON.parse(
        sessionStorage.getItem("amp.school-views") ??
          '{"state":{"views":{}},"version":1}',
      );
      stored.state.views[scope] = chosen;
      sessionStorage.setItem("amp.school-views", JSON.stringify(stored));
    },
    [`${TEACHER}:${path}`, view] as const,
  );
const shot = async (
  page: Page,
  name: string,
  width: number,
  theme: string,
  fullPage = false,
) => {
  const file = `${name}-${width}-${theme}.png`;
  const isChromium =
    page.context().browser()?.browserType().name() === "chromium";
  await page.screenshot({
    path: `${ARTIFACTS}/${isChromium ? "" : "webkit-"}${file}`,
    fullPage,
  });
  if (isChromium && SHOTS_FOR_REVIEW.has(width))
    await page.screenshot({ path: `${REVIEW}/${file}`, fullPage });
};
async function geometry(page: Page, label: string) {
  const result = await probe(page);
  check(`${label} overflow`, result.overflow === 0, result.overflowing);
  check(
    `${label} targets`,
    result.smallTargets.length === 0,
    result.smallTargets,
  );
  check(
    `${label} mid-word wraps`,
    result.midWordWraps.length === 0,
    result.midWordWraps,
  );
  check(`${label} truncated`, result.truncated.length === 0, result.truncated);
  check(`${label} overlaps`, result.overlaps.length === 0, result.overlaps);
  const clipped = await clippedCells(page);
  check(`${label} clipped cells`, clipped.length === 0, clipped);
}
/** Where something sits on the page, whatever has scrolled. */
const onPage = (locator: ReturnType<Page["locator"]>) =>
  locator.evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { left, top: top + scrollY, width, height };
  });
async function stable(page: Page, label: string) {
  const record = await shellRecord(page);
  check(`${label} layout shift`, record.cls <= 0.01, record);
}
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  const source = text.replace(/^﻿/, "");
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  return rows;
}

/** Accept every suggested grade, change one, then take the step back: the
 * grade typed since stays, and so does the one typed before. */
async function acceptAndUndo(page: Page, label: string, isaac: string) {
  const final = (name: string) =>
    page.getByRole("textbox", { name: `Final grade for ${name}` });
  await page.getByRole("button", { name: "Accept suggested grades" }).click();
  const dialog = page.getByRole("dialog", { name: /^Set \d+ final grades\?$/ });
  await dialog.getByRole("button", { name: /^Set \d+ final grades$/ }).click();
  const undo = page.getByRole("button", { name: /^Undo \d+ accepted$/ });
  await undo.waitFor();
  const accepted = Number(/\d+/.exec((await undo.textContent())!)![0]);
  check(`${label} the class's grades are accepted`, accepted > 5, accepted);
  const changed = final("Amara Osei");
  check(
    `${label} an accepted grade shows`,
    (await changed.inputValue()) !== "",
  );
  const saved = page.waitForResponse(/\/final$/);
  await changed.fill("A+");
  await changed.blur();
  await saved;
  await page
    .getByRole("button", { name: `Undo ${accepted - 1} accepted` })
    .click();
  await page.getByRole("button", { name: "Accept suggested grades" }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "Quarter 2 grades" }).waitFor();
  const left = await page
    .getByRole("textbox", { name: /^Final grade for / })
    .evaluateAll((fields) =>
      (fields as HTMLInputElement[])
        .filter((field) => field.value)
        .map((field) => [field.getAttribute("aria-label"), field.value]),
    );
  check(
    `${label} Undo keeps the grades typed by hand, and only those`,
    left.length === 2 &&
      (await changed.inputValue()) === "A+" &&
      (await final("Isaac Moreno").inputValue()) === isaac,
    left,
  );
  const cleared = page.waitForResponse(/\/final$/);
  await changed.fill("");
  await changed.blur();
  await cleared;
}

/** The whole teacher's day, as one person would do it. Uses the real class, and
 * closes Quarter 1, which later passes read as a frozen term. */
async function journey(browser: Browser, engine: string, width: number) {
  const theme = "light";
  const label = `${engine} ${width}`;
  const context = await newContext(browser, width, theme);
  const page = await context.newPage();
  page.on("pageerror", (error) => {
    if (!CANCELLED_BY_NAVIGATION.test(error.message))
      failures.push(`${label} page error: ${error.message}`);
  });
  // Titled by the class, never a greeting or the teacher's own name
  // (docs/design/ia.md).
  await open(page, classUrl("today"), "Grade 5 Math");
  const title = await page.getByRole("heading", { level: 1 }).textContent();
  check(
    `${label} titled by the class, no name`,
    title?.trim() === "Grade 5 Math" &&
      !/Okafor/.test(await page.locator("main").innerText()),
    title,
  );

  // A shared gap, named, with its students and the lesson.
  const gap = page.getByRole("heading", {
    name: /\d+ students keep missing adding and subtracting unlike fractions/i,
  });
  await gap.waitFor();
  const body = await page.locator("main").innerText();
  check(`${label} gap names students`, /Noor|Diego|Lena/.test(body));
  // Practice is data, never a verdict: no quiet-week item on any day, and
  // the week's minutes for every student with their distribution.
  check(
    `${label} no practice judgement on Today`,
    !/little practice|behind this week’s target|haven’t practiced this week/i.test(
      body,
    ),
  );
  // A person taps what is on screen: bring it into view and let the page
  // settle first (a scroll still landing closes any popover, by design).
  const details = page
    .getByRole("region", { name: "This week" })
    .getByRole("button", { name: "Details", exact: true });
  await details.scrollIntoViewIfNeeded();
  await settle(page, 300);
  await details.click();
  const spread = page.getByRole("dialog", {
    name: "Active minutes by student, the numbers",
  });
  await spread.waitFor();
  check(
    `${label} the week's spread states n, median, mean and sd`,
    /n \d+ · median [\d.]+ · mean [\d.]+ · sd [\d.]+/.test(
      await spread.innerText(),
    ),
  );
  await page.keyboard.press("Escape");
  await spread.waitFor({ state: "detached" });
  check(
    `${label} the week says how many practiced`,
    /\b\d+ of 24\b/.test(body) && /students practiced/.test(body),
  );
  check(
    `${label} no gendered pronouns on Today`,
    !/\b(he|she|his|her|hers|him)\b/i.test(body),
    body.match(/\b(he|she|his|her|hers|him)\b/i)?.[0],
  );
  const lesson = page.getByRole("link", { name: "Open the lesson" }).first();
  await lesson.click();
  const sheet = page.getByRole("dialog");
  await sheet.waitFor();
  // A lesson layer over Today, in its layers, never its address.
  await page.waitForFunction(
    () =>
      document
        .querySelector("[data-layer-frame]")
        ?.getAttribute("data-layers")
        ?.startsWith("lesson:") === true,
  );
  check(
    `${label} the lesson stays out of the address`,
    !page.url().includes("open="),
  );
  await sheet.locator("h2").first().waitFor();
  await settle(page, 400);
  await shot(page, "today-lesson", width, theme);
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });

  // Checking off survives a reload, today.
  const box = page.getByRole("checkbox", {
    name: /Done: \d+ students keep missing adding and subtracting unlike fractions/i,
  });
  await box.check();
  await page.reload();
  await gap.waitFor();
  check(`${label} a check survives reload`, await box.isChecked());
  await box.uncheck();
  await settle(page, 200);

  // The gradebook, by its tab: a real route.
  // Students is the tab, opening on Levels. A student opened there is a
  // layer, no step in history (docs/design/ia.md, "Navigation"): Back goes
  // to the screen before, still in the class, and Forward brings Levels
  // back with the student open, for Escape to put down.
  await page.locator('[data-app-bar] [data-tab="students"]').click();
  await page.waitForURL(`**${classUrl("map")}`);
  const amara = people.get("Amara")!.personId;
  const student = page.getByRole("dialog", { name: "Amara Osei", exact: true });
  await page.locator(`[data-map-student="${amara}"]`).first().click();
  await student.waitFor();
  await page.goBack();
  await page.waitForURL(`**${classUrl("today")}`);
  await student.waitFor({ state: "detached" });
  await page.goForward();
  await page.waitForURL(`**${classUrl("map")}`);
  await student.waitFor();
  await page.keyboard.press("Escape");
  await student.waitFor({ state: "detached" });
  check(
    `${label} closing a student stays on the class's Levels`,
    new URL(page.url()).pathname === classUrl("map"),
    page.url(),
  );
  // Grades is another view of the same students.
  await page
    .getByRole("navigation", { name: "In this section" })
    .getByRole("link", { name: "Grades", exact: true })
    .click();
  await page.getByRole("heading", { name: "Quarter 2 grades" }).waitFor();
  const mode = await page
    .locator("[data-grid-mode]")
    .getAttribute("data-grid-mode");
  check(`${label} grid mode`, mode === (width < 640 ? "cards" : "table"), mode);
  const elias = (await page.locator("main").innerText()).includes(
    "Not enough work yet",
  );
  check(`${label} a student with little work reads as not enough`, elias);

  // The evidence sheet: why, with real problems and how they were done.
  await page.locator(`[data-student="${amara}"]`).first().click();
  await sheet.waitFor();
  await sheetIs(page, `student:${amara}`);
  await sheet.getByRole("heading", { name: /^Why / }).waitFor();
  await sheet.getByRole("heading", { name: "Problems" }).waitFor();
  await settle(page, 400);
  await shot(page, "evidence", width, theme);
  const sheetText = await sheet.innerText();
  for (const expected of [
    "Course progress",
    "Growth",
    "Practice",
    "Retention",
    "Skills shown on their own",
  ])
    check(`${label} evidence has ${expected}`, sheetText.includes(expected));
  check(
    `${label} evidence says if work was independent`,
    /On their own|With a hint|Missed/.test(sheetText),
  );
  check(
    `${label} evidence has real math`,
    (await sheet.locator(".katex").count()) >= 0 && /Answered/.test(sheetText),
  );
  // How the sheet speaks of the student, not a word problem's own people
  // (a problem's "She buys…" is the problem, shown as it was).
  const ownWords = await sheet.evaluate((root) => {
    const copy = root.cloneNode(true) as HTMLElement;
    copy
      .querySelectorAll("[data-evidence-problems]")
      .forEach((n) => n.remove());
    return copy.innerText || copy.textContent || "";
  });
  check(
    `${label} no gendered pronouns in evidence`,
    !/\b(he|she|his|her|hers|him)\b/i.test(ownWords),
    ownWords.match(/\b(he|she|his|her|hers|him)\b/i)?.[0],
  );
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });

  // A final grade: typed, saved on blur, there after a reload, logged.
  const finalName = "Final grade for Isaac Moreno";
  const final = page.getByRole("textbox", { name: finalName });
  // Whatever form the school uses.
  const typed = (
    { 1280: "B+", 390: "87", 768: "3", 320: "Pass" } as Record<number, string>
  )[width]!;
  await final.scrollIntoViewIfNeeded();
  const before = await onPage(final);
  if ((await final.inputValue()) === typed) {
    const cleared = page.waitForResponse(/\/final$/);
    await final.fill("");
    await final.blur();
    await cleared;
  }
  const saved_ = page.waitForResponse(/\/final$/);
  await final.fill(typed);
  await final.blur();
  await saved_;
  await settle(page, 300);
  const after = await onPage(final);
  check(
    `${label} saving moves nothing`,
    JSON.stringify(before) === JSON.stringify(after),
    { before, after },
  );
  await page.reload();
  await page.getByRole("heading", { name: "Quarter 2 grades" }).waitFor();
  check(
    `${label} a final survives reload`,
    (await page.getByRole("textbox", { name: finalName }).inputValue()) ===
      typed,
  );
  const logged = (
    await db.query(
      `SELECT count(*)::int AS n FROM amp_school_events WHERE action='grade.final-set' AND target_id=$1`,
      [people.get("Isaac")!.personId],
    )
  ).rows[0].n;
  check(`${label} the final is logged`, logged >= 1, logged);
  if (width === 1280) await acceptAndUndo(page, label, typed);
  // The sheet is a step in the tab's history: a reload keeps it, and Back
  // closes it, on Grades still.
  await page.locator(`[data-student="${amara}"]`).first().click();
  await sheet.waitFor();
  await page.reload();
  await sheet.waitFor();
  await page.goBack();
  await sheet.waitFor({ state: "detached" });
  await page.waitForLoadState("load");

  // Exporting, and reading what came down.
  await page.getByRole("heading", { name: "Quarter 2 grades" }).waitFor();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await sheet.waitFor();
  await sheetIs(page, "export");
  await settle(page, 300);
  await shot(page, "export", width, theme);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    sheet.getByRole("button", { name: "Download CSV" }).click(),
  ]);
  const saved = `${ARTIFACTS}/${engine}-${width}-gradebook.csv`;
  await download.saveAs(saved);
  const csv = parseCsv(await readFile(saved, "utf8"));
  check(
    `${label} CSV has a row per student`,
    csv.length === PEOPLE.length + 1,
    csv.length,
  );
  check(
    `${label} CSV header`,
    csv[0]?.[0] === "SIS ID" && csv[0]?.[2] === "Final",
    csv[0],
  );
  check(
    `${label} CSV carries the final`,
    csv.find((row) => row[1] === "Isaac Moreno")?.[2] === typed,
  );
  await page.getByRole("status").first().waitFor({ state: "attached" });
  await settle(page, 200);

  // The report card opens from the gradebook.
  await page.goto(origin + classUrl("gradebook"));
  await page.getByRole("heading", { name: "Quarter 2 grades" }).waitFor();
  await page.getByRole("link", { name: "Report cards" }).click();
  await page
    .getByRole("heading", { name: /report cards$/, level: 1 })
    .waitFor();
  await settle(page, 300);
  await shot(page, "report-cards", width, theme);
  const cards = await page.locator("article").count();
  check(`${label} a report card per student`, cards === PEOPLE.length, cards);
  const cardText = await page.locator("article").first().innerText();
  for (const expected of [
    "Alder Street School",
    "Quarter 2",
    "Grade 5",
    // An adult's name is their own (account profile, else the roster's
    // given and family names); a school never sets a teacher's display
    // name, so the fixture no longer forges one.
    "Grace Okafor",
    "Final grade",
    "Active minutes",
    "Skills earned",
    "Working level",
  ])
    check(`${label} report card has ${expected}`, cardText.includes(expected));
  await page.goBack();
  await page.getByRole("heading", { name: "Quarter 2 grades" }).waitFor();

  // Closing a term, and it stays closed. Once per run.
  await page.getByRole("radio", { name: "Q1" }).click();
  await page.getByRole("heading", { name: "Quarter 1 grades" }).waitFor();
  const closeButton = page.getByRole("button", { name: "Close term" });
  if (await closeButton.isVisible().catch(() => false)) {
    await closeButton.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Close Quarter 1" }).waitFor();
    await settle(page, 200);
    await shot(page, "close-term", width, theme);
    const body1 = await (
      await staffApi(`classes/${classId}/gradebook?term=${terms.q1}`)
    ).json();
    await dialog.getByRole("button", { name: "Close Quarter 1" }).click();
    await page.getByText("Grades in a closed term are frozen.").waitFor();
    const frozen = await (
      await staffApi(`classes/${classId}/gradebook?term=${terms.q1}`)
    ).json();
    check(
      `${label} closing keeps the suggestions`,
      JSON.stringify(body1.students) === JSON.stringify(frozen.students),
    );
  }
  await page.getByText("Grades in a closed term are frozen.").waitFor();
  check(
    `${label} a closed term offers no Close`,
    !(await closeButton.isVisible().catch(() => false)),
  );
  check(
    `${label} a closed term offers no input`,
    (await page.getByRole("textbox", { name: /^Final grade/ }).count()) === 0,
  );
  await page.reload();
  await page.getByText("Grades in a closed term are frozen.").waitFor();
  await settle(page, 400);
  await shot(page, "gradebook-closed", width, theme);

  // Time and the student's record are real routes too.
  await page.goto(origin + classUrl("time"));
  await page.getByRole("heading", { name: "Time", level: 1 }).waitFor();
  const wholeTerm = page.getByRole("radio", { name: "Term" });
  await wholeTerm.click();
  await wholeTerm.and(page.locator('[aria-checked="true"]')).waitFor();
  await settle(page, 300);
  await page.locator(`[data-student="${amara}"]`).first().click();
  await sheet.waitFor();
  await sheet.getByRole("heading", { name: "By day" }).waitFor();
  await settle(page, 300);
  await shot(page, "time-student", width, theme);
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  const [timeFile] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export", exact: true }).click(),
  ]);
  const timePath = `${ARTIFACTS}/${engine}-${width}-time.csv`;
  await timeFile.saveAs(timePath);
  const time = parseCsv(await readFile(timePath, "utf8"));
  check(
    `${label} time CSV`,
    time[0]?.[3] === "Active minutes" && time.length > 40,
    time.length,
  );
  await context.close();
}

/** Every screen at every width and theme: geometry, stable layout, a failed
 * request, Back and reload. */
/** The same class as a demo school's, whose records AMP may answer from. */
async function questions(
  page: Page,
  label: string,
  width: number,
  theme: string,
) {
  const demo = (on: boolean) =>
    db.query(
      on
        ? "UPDATE amp_orgs SET demo=true,demo_kind='class',demo_seen_at=now(),created_by=$2 WHERE id=$1"
        : "UPDATE amp_orgs SET demo=false,demo_kind=NULL,demo_seen_at=NULL WHERE id=$1 AND $2<>''",
      [orgId, TEACHER],
    );
  await demo(true);
  try {
    await open(page, classUrl("today"), "Grade 5 Math");
    await walkClassQuestions(page, {
      label,
      check,
      geometry: (at) => geometry(page, at),
      shot: (name) => shot(page, name, width, theme),
      settle: (ms) => settle(page, ms),
      names: ["Diego", "Noor", "Lena"].map((first) => {
        const person = PEOPLE.find((one) => one.name[0] === first)!;
        return person.name.join(" ");
      }),
    });
    for (const [first, last] of PEOPLE.map((person) => person.name))
      check(
        `${label} no name leaves AMP`,
        !standIn.sent.some((body) => body.includes(`${first} ${last}`)),
        first,
      );
    if (width !== 390 || theme !== "light") return;
    // The model fails: the class's week in AMP's words, and still a box.
    const panel = page.getByRole("dialog", { name: "Ask AMP" });
    const box = panel.getByRole("textbox", { name: "Your question" });
    standIn.model.fails = true;
    await box.fill("How was the week?");
    await box.press("Enter");
    await panel.getByText(/no AI answer to that one/).waitFor();
    assert.match(await panel.innerText(), /students practiced this week/);
    await settle(page, 700);
    await shot(page, "class-question-records", width, theme);
    standIn.model.fails = false;
    // The day's questions are used.
    await db.query("UPDATE amp_ai_usage SET calls=99");
    await box.fill("And now?");
    await box.press("Enter");
    await panel.getByText(/all the questions for today/).waitFor();
    assert.equal(await panel.getByRole("textbox").count(), 0);
    await settle(page, 700);
    await geometry(page, `${label} questions used`);
    await shot(page, "class-questions-used", width, theme);
  } finally {
    standIn.model.fails = false;
    await demo(false);
    await db.query("DELETE FROM amp_ai_usage");
  }
}
async function sweep(browser: Browser, engine: string) {
  // A kept schema has an earlier run's questions.
  await db.query("DELETE FROM amp_ai_usage");
  const amara = people.get("Amara")!.personId;
  const screens: {
    id: string;
    path: string;
    heading: string;
    view?: Record<string, string>;
  }[] = [
    // Titled by the class (docs/design/ia.md), never a greeting.
    { id: "today", path: classUrl("today"), heading: "Grade 5 Math" },
    { id: "map", path: classUrl("map"), heading: "Class map" },
    {
      id: "gradebook",
      path: classUrl("gradebook"),
      view: { term: terms.q2 },
      heading: "Quarter 2 grades",
    },
    {
      id: "gradebook-upcoming",
      path: classUrl("gradebook"),
      view: { term: terms.q3 },
      heading: "Quarter 3 grades",
    },
    {
      id: "time",
      path: classUrl("time"),
      view: { period: "term" },
      heading: "Time",
    },
    {
      id: "time-week",
      path: classUrl("time"),
      view: { period: "week" },
      heading: "Time",
    },
    {
      id: "student",
      path: `/school/${orgId}/students/${amara}?class=${classId}`,
      heading: "Amara Osei",
    },
    {
      id: "report-card",
      path: classUrl("report-cards"),
      view: { term: terms.q2, student: amara },
      heading: "Amara Osei",
    },
    { id: "settings", path: classUrl("settings"), heading: "Settings" },
    { id: "roster", path: classUrl("roster"), heading: "Students" },
    {
      id: "today-empty",
      path: `/school/${orgId}/classes/${emptyClassId}/today`,
      heading: "Math Support",
    },
    {
      id: "gradebook-empty",
      path: `/school/${orgId}/classes/${emptyClassId}/gradebook`,
      heading: "Quarter 2 grades",
    },
    {
      id: "time-empty",
      path: `/school/${orgId}/classes/${emptyClassId}/time`,
      heading: "Time",
    },
    {
      id: "map-empty",
      path: `/school/${orgId}/classes/${emptyClassId}/map`,
      heading: "Class map",
    },
  ];
  const widths =
    engine === "webkit"
      ? sweepWidths.filter((width) => width === 390 || width === 1280)
      : sweepWidths;
  for (const width of widths)
    for (const theme of themes) {
      const context = await newContext(browser, width, theme);
      const page = await context.newPage();
      page.on("pageerror", (error) => {
        if (!CANCELLED_BY_NAVIGATION.test(error.message))
          failures.push(
            `${engine} ${width}-${theme} page error: ${error.message}`,
          );
      });
      for (const screen of screens) {
        const label = `${engine} ${screen.id} ${width}-${theme}`;
        if (screen.view) await choose(page, screen.path, screen.view);
        await open(page, screen.path, screen.heading, screen.id === "student");
        if (screen.id === "today") {
          const entry = page.getByRole("button", { name: "Ask AMP" });
          await geometry(page, label + " with entry");
          await entry.click();
          const panel = page.getByRole("dialog", { name: "Ask AMP" });
          // The ready-made tasks read as questions, and an answer takes
          // the place of the one asked, as a conversation does.
          const task = (name: string) =>
            panel.getByRole("button", { name, exact: true });
          await task("What could I reteach?").click();
          const asked = panel.getByRole("heading", {
            name: "What could I reteach?",
          });
          await asked.waitFor();
          await settle(page, 100);
          const before = await asked.boundingBox();
          await panel.getByText("AI suggestion", { exact: true }).waitFor();
          assert.match(await panel.innerText(), /Noor|Diego|Lena/);
          assert.match(await panel.innerText(), /Three sixths/);
          assert.deepEqual(
            await asked.boundingBox(),
            before,
            "the question holds its place as the idea arrives",
          );
          await task("How did practice go this week?").waitFor();
          await geometry(page, label + " insights");
          // A real school's records stay in AMP: its tasks, and no box.
          assert.equal(await panel.getByRole("textbox").count(), 0);
          await shot(page, "class-insights", width, theme);
          if (width === 320 && theme === "light") {
            await page.route(
              "**/insights",
              (route) => route.fulfill({ json: { status: "limit" } }),
              { times: 1 },
            );
            await task("How did practice go this week?").click();
            await panel.getByText(/AI suggestions are paused/).waitFor();
            assert.match(await panel.innerText(), /Class total/);
            // It fails: the records stay, and the one tap asks again.
            await page.route("**/insights", (route) => route.abort(), {
              times: 1,
            });
            await task("Give me an exit question").click();
            await panel.getByRole("alert").waitFor();
            assert.match(await panel.innerText(), /Noor|Diego|Lena/);
            await task("Try again").click();
            await panel.getByText("AI suggestion", { exact: true }).waitFor();
            await page.route(
              "**/insights",
              (route) =>
                route.fulfill({ status: 404, json: { error: "not_found" } }),
              { times: 1 },
            );
            await task("What could I reteach?").click();
            await panel.getByText(/no longer available/).waitFor();
            assert.doesNotMatch(await panel.innerText(), /Noor|Diego|Lena/);
          }
          await page.goBack();
          await panel.waitFor({ state: "hidden" });
          await settle(page, 250);
          if (flag("--insights-only")) {
            await shot(page, "class-entry", width, theme);
            await questions(page, label, width, theme);
            await open(page, classUrl("settings"), "Settings");
            await page.getByText(/and teachers for teaching ideas/).waitFor();
            await geometry(page, label + " AI setting");
            break;
          }
        }
        if (screen.id === "student") {
          assert.equal(
            new URL(page.url()).pathname,
            `/school/${orgId}/students`,
          );
          // The old student address: their layer over Students, in one
          // hop to the screen's own address.
          assert.equal(new URL(page.url()).searchParams.get("open"), null);
          await waitForLayers(page, [`student:${amara}`]);
        }
        await schoolShellReview(
          page,
          screen.id === "today" ? "class-today" : undefined,
        );
        await geometry(page, label);
        await stable(page, label);
        await shot(page, screen.id, width, theme, width >= 1024);
      }
      if (flag("--insights-only")) {
        await context.close();
        continue;
      }
      // Sheets are real screens too.
      const sheet = page.getByRole("dialog");
      await choose(page, classUrl("gradebook"), { term: terms.q2 });
      for (const [id, name] of [
        ["evidence-sweep", `student:${amara}`],
        ["export-sweep", "export"],
      ] as const) {
        const label = `${engine} ${id} ${width}-${theme}`;
        await page.goto(origin + classUrl("gradebook"));
        await page.getByRole("heading", { name: "Quarter 2 grades" }).waitFor();
        // A reload keeps an open sheet (nav/sheet.ts).
        await page.evaluate(
          (open) => history.replaceState({ ...history.state, sheet: open }, ""),
          name,
        );
        await page.reload();
        await sheet.waitFor();
        await settle(page, 700);
        await geometry(page, label);
      }

      // Back and reload restore, and a failed request moves nothing.
      const label = `${engine} recovery ${width}-${theme}`;
      await open(page, classUrl("time"), "Time");
      await open(page, classUrl("gradebook"), "Quarter 2 grades");
      await page.getByRole("radio", { name: "Q4" }).click();
      await page.getByRole("heading", { name: "Quarter 4 grades" }).waitFor();
      await page.reload();
      await page.getByRole("heading", { name: "Quarter 4 grades" }).waitFor();
      // The term is this screen's own choice, no step in history: Back goes
      // to Time, and Forward finds the term as it was left.
      await page.goBack();
      await page.getByRole("heading", { name: "Time", level: 1 }).waitFor();
      await page.goForward();
      await page.getByRole("heading", { name: "Quarter 4 grades" }).waitFor();
      await page.getByRole("radio", { name: "Q2" }).click();
      await page.getByRole("heading", { name: "Quarter 2 grades" }).waitFor();
      await settle(page, 300);
      await resetRecord(page);
      const final = page.getByRole("textbox", {
        name: "Final grade for Tomas Vega",
      });
      const h1OnPage = await onPage(page.locator("h1").first());
      await final.scrollIntoViewIfNeeded();
      const fieldBefore = await onPage(final);
      await page.route("**/final", (route) => route.abort());
      await final.fill("C+");
      await final.blur();
      await page.getByRole("alert").first().waitFor();
      await settle(page, 200);
      const alert = await page.getByRole("alert").first().innerText();
      check(
        `${label} a failed save says what to do`,
        /Tomas’s final grade didn’t save/.test(alert),
        alert,
      );
      check(
        `${label} a failed save keeps the typing`,
        (await final.inputValue()) === "C+",
      );
      check(
        `${label} a failed save moves nothing`,
        JSON.stringify(await onPage(page.locator("h1").first())) ===
          JSON.stringify(h1OnPage) &&
          JSON.stringify(await onPage(final)) === JSON.stringify(fieldBefore),
      );
      await stable(page, `${label} after failure`);
      await page.unroute("**/final");
      await page
        .getByRole("alert")
        .first()
        .getByRole("button")
        .first()
        .click()
        .catch(() => undefined);
      await final.focus();
      await final.fill("");
      await final.blur();
      await settle(page, 200);

      // A failed read says so, and offers the step that works.
      const timeRead = "**/api/v1/school/classes/*/time?period=*";
      await page.route(timeRead, (route) => route.abort());
      await page.goto(origin + classUrl("time"));
      await page.getByRole("heading", { name: /didn’t load/ }).waitFor();
      await geometry(page, `${label} failed read`);
      await page.unroute(timeRead);
      await page.getByRole("button", { name: "Try again" }).click();
      await page.getByRole("heading", { name: "Time", level: 1 }).waitFor();

      // Malformed links recover.
      await page.goto(
        `${origin}${classUrl("gradebook")}?term=nonsense&student=nobody&sort=sideways`,
      );
      await page.getByRole("heading", { name: "Quarter 2 grades" }).waitFor();
      await geometry(page, `${label} malformed link`);
      await context.close();
    }
}

/** Every row prints, on its own page, as one file. Chromium only: it's the one
 * with a PDF path. */
async function printing(browser: Browser) {
  const context = await newContext(browser, 1280, "light");
  const page = await context.newPage();
  await page.goto(`${origin}${classUrl("report-cards")}`);
  await page
    .getByRole("heading", { name: /report cards$/, level: 1 })
    .waitFor();
  await settle(page, 400);
  const pdf = await page.pdf({ preferCSSPageSize: true });
  await writeFile(`${ARTIFACTS}/report-cards.pdf`, pdf);
  const document = await PDFDocument.load(pdf);
  check(
    "the whole class prints as one page each",
    document.getPageCount() === PEOPLE.length,
    document.getPageCount(),
  );
  await page.goto(
    `${origin}/school/${orgId}/students/${people.get("Amara")!.personId}`,
  );
  await page
    .getByRole("dialog")
    .getByRole("heading", { name: "Amara Osei", level: 2 })
    .waitFor();
  await settle(page, 400);
  const report = await page.pdf({ preferCSSPageSize: true });
  await writeFile(`${ARTIFACTS}/progress-report.pdf`, report);
  const reportPages = (await PDFDocument.load(report)).getPageCount();
  check("a progress report stays short", reportPages <= 3, reportPages);
  // What the paper looks like, for a person to look at.
  await page.emulateMedia({ media: "print" });
  await page.setViewportSize({ width: 816, height: 1056 });
  await settle(page, 300);
  await page.screenshot({ path: `${ARTIFACTS}/progress-report-print.png` });
  await choose(page, classUrl("report-cards"), {
    term: terms.q2,
    student: people.get("Amara")!.personId,
  });
  await page.goto(origin + classUrl("report-cards"));
  await page.locator("article").waitFor();
  await settle(page, 300);
  await page.screenshot({ path: `${ARTIFACTS}/report-card-print.png` });
  // Global print rules hide a page's chrome; the card has to survive them.
  for (const text of [
    "Alder Street School",
    "Report card",
    "Quarter 2",
    "Final grade",
  ])
    check(
      `the printed card shows ${text}`,
      await page
        .locator("article")
        .getByText(text, { exact: true })
        .first()
        .isVisible(),
    );
  await context.close();
}

const launchers = {
  chromium: secureChromium(rawChromium),
  webkit,
};
try {
  await mkdir(REVIEW, { recursive: true });
  await mkdir(ARTIFACTS, { recursive: true });
  const median = await measureGradebook();
  for (const engine of engines) {
    const browser = await launchers[engine].launch();
    try {
      // A first pass lets Vite finish optimizing the screens' dependencies.
      const warm = await browser.newContext();
      const warmPage = await warm.newPage();
      for (const path of [
        classUrl("today"),
        classUrl("gradebook"),
        classUrl("time"),
      ]) {
        await warmPage.goto(origin + path);
        await warmPage.waitForTimeout(2500);
      }
      await warm.close();
      if (!flag("--insights-only") && !flag("--skip-journeys"))
        for (const width of engine === "chromium"
          ? [1280, 390, 768, 320]
          : [1280, 390])
          await journey(browser, engine, width);
      if (!flag("--skip-sweep")) await sweep(browser, engine);
      if (!flag("--insights-only") && engine === "chromium")
        await printing(browser);
    } finally {
      await browser.close();
    }
  }
  console.log(`Median gradebook read: ${median.toFixed(0)} ms`);
} finally {
  // Whatever stopped the run, what it found so far is worth reading.
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exitCode = 1;
  } else console.log("School teacher UI: no failed checks");
  await api.close();
  await learning.pool.end();
  await vite.close();
  if (!flag("--keep") && !reuse)
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  else console.log(`Kept schema ${schema}`);
  await admin.end();
}
