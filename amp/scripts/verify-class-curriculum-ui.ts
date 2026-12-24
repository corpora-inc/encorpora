/**
 * Synthetic school, real routes and teacher controls. Run with
 * AMP_TEST_DATABASE_URL=... npx tsx scripts/verify-class-curriculum-ui.ts
 * Requires a local test database and Chromium.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { Pool } from "pg";
import { chromium as rawChromium, type Browser, type Page } from "playwright";
import { createServer } from "vite";
import { secureChromium } from "../browser-security.mjs";
import { registerAnalyticsRoutes } from "../src/analytics/routes";
import { registerUnavailableBilling } from "../src/billing/stripe/routes";
import { registerFamilyRoutes } from "../src/family/routes";
import { learnerCurriculumGoals } from "../src/schools/curriculum";
import { SchoolRepository } from "../src/schools/repository";
import { registerSchoolRoutes } from "../src/schools/routes";
import { buildApp } from "../src/server/app";
import { refuseStudentTokens } from "../src/server/auth";
import { ApiError, PostgresRepository } from "../src/server/repository";
import { probe, settle, shiftRecorder, shellRecord } from "./app-shell-probe";
import { migrate } from "./migrate";
import { assertTestDatabaseTarget } from "./test-database-preflight";

const url = process.env.AMP_TEST_DATABASE_URL;
if (!url) throw new Error("AMP_TEST_DATABASE_URL is required");
assertTestDatabaseTarget(url);
assert(["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname));
process.env.NODE_ENV = "development";
process.env.AMP_AUTH_MODE = "development";
// Use the shipped availability defaults in both the server and the UI.
delete process.env.AMP_CURRICULUM_PREVIEW;
delete process.env.AMP_CURRICULUM_EDITIONS;
delete process.env.VITE_AMP_CURRICULUM;

const origin = "http://127.0.0.1:5586";
const output = "artifacts/class-curriculum";
await mkdir(output, { recursive: true });
const schema = `amp_curriculum_ui_${randomUUID().replaceAll("-", "")}`;
const admin = new Pool({ connectionString: url, max: 1 });
const scoped = new URL(url);
scoped.searchParams.set("options", `-c search_path=${schema}`);
await admin.query(`CREATE SCHEMA ${schema}`);
const learning = new PostgresRepository(scoped.href);
const db = learning.pool;
const schools = new SchoolRepository(db);
const authenticate = refuseStudentTokens(async (request) => {
  if (request.headers.authorization !== "Bearer amp-local-development")
    throw new ApiError(401, "Sign in to continue");
  const who = request.headers["x-fixture-account"];
  return typeof who === "string" ? who : "development-household";
});
const api = buildApp({ repository: learning, authenticate });
let vite: Awaited<ReturnType<typeof createServer>> | undefined;
let browser: Browser | undefined;
const errors: string[] = [];
const region = (page: Page, name = "Current math") =>
  page.getByRole("region", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
/** A picker's button, named by its label and then the choice it shows. */
const picker = (page: Page, field: string) =>
  page
    .locator("button.premium-select")
    .and(page.getByRole("button", { name: new RegExp(`^${field} `) }));
async function choose(page: Page, field: string, value: string | RegExp) {
  await picker(page, field).click();
  await page
    .getByRole("option", { name: value, exact: typeof value === "string" })
    .click();
}
async function save(page: Page) {
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/curriculum") && r.request().method() === "PUT",
  );
  await dialog(page).getByRole("button", { name: "Save", exact: true }).click();
  assert.equal((await response).status(), 200);
  await dialog(page).waitFor({ state: "hidden" });
}
async function device(
  width: number,
  colorScheme: "light" | "dark",
  account = "fixture-teacher",
) {
  const context = await browser!.newContext({
    viewport: { width, height: 844 },
    colorScheme,
    extraHTTPHeaders: {
      "x-fixture-account": account,
    },
  });
  await context.addInitScript(shiftRecorder);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  return page;
}
async function inspect(page: Page, name: string) {
  await settle(page, 250);
  const result = await probe(page);
  const movement = await shellRecord(page);
  console.log(name, JSON.stringify(result), movement.cls);
  assert(result.overflow <= 1);
  assert.deepEqual(result.smallTargets, []);
  assert.deepEqual(result.truncated, []);
  assert.deepEqual(result.overlaps, []);
  assert.deepEqual(result.midWordWraps, []);
  await page.screenshot({ path: `${output}/${name}.png` });
}
const original = /^Eureka Math · original/;
const squared = /^Eureka Math²/;
const third = /^Grade 5 · Module 3 · Lesson 3$/;
try {
  await migrate(scoped.href);
  await registerFamilyRoutes(api, { pool: db, authenticate });
  await registerSchoolRoutes(api, {
    pool: db,
    authenticate,
    services: { secret: randomUUID(), origin: "", learning },
  });
  await registerUnavailableBilling(api, authenticate);
  await registerAnalyticsRoutes(api, { pool: db, authenticate });
  api.get("/api/v1/auth-config", async () => ({ mode: "development" }));
  await api.listen({ host: "127.0.0.1", port: 5587 });
  vite = await createServer({
    cacheDir: "artifacts/vite-curriculum",
    server: {
      hmr: false,
      host: "127.0.0.1",
      port: 5586,
      strictPort: true,
      proxy: { "/api": "http://127.0.0.1:5587" },
    },
  });
  await vite.listen();
  const district = await schools.createOrg(
    {
      kind: "district",
      name: "Riverbend District",
      timezone: "America/New_York",
    },
    {
      version: "fixture-1",
      signerName: "Fixture Signer",
      signerTitle: "Principal",
    },
  );
  const school = await schools.createOrg({
    kind: "school",
    name: "Alder Street School",
    parentId: district.id,
  });
  await schools.issueLicense({
    orgId: district.id,
    seats: 100,
    endsAt: new Date(Date.now() + 365 * 86400000).toISOString(),
  });
  await schools.addStaff({
    orgId: school.id,
    role: "admin",
    givenName: "Grace",
    familyName: "Lee",
    accountId: "development-household",
  });
  const room = await schools.createClass(school.id, { name: "Grade 5 Math" });
  await schools.addStaff({
    orgId: school.id,
    role: "teacher",
    givenName: "Ana",
    familyName: "Ruiz",
    accountId: "fixture-teacher",
    classId: room.id,
  });
  await schools.addStaff({
    orgId: school.id,
    role: "aide",
    givenName: "Jack",
    familyName: "Lang",
    accountId: "fixture-aide",
    classId: room.id,
  });
  for (const givenName of ["Mia", "Lee"])
    await schools.provisionStudent(school.id, {
      givenName,
      familyName: "Smith",
      gradeLevel: 5,
      classId: room.id,
    });
  const today =
    origin + "/school/" + school.id + "/classes/" + room.id + "/today";
  browser = await secureChromium(rawChromium).launch({ headless: true });
  const principal = await device(768, "light", "development-household");
  await principal.goto(origin + "/school/" + school.id + "/settings");
  const setDefault = async (edition: RegExp) => {
    await region(principal, "Curriculum default").getByRole("button").click();
    await choose(principal, "Curriculum", edition);
    await dialog(principal)
      .getByText(/Teachers choose the focus/)
      .waitFor();
    await dialog(principal)
      .getByText(/Suggested matches are under review/)
      .waitFor();
    await save(principal);
    await region(principal, "Curriculum default")
      .getByRole("button", { name: edition })
      .waitFor();
  };
  await setDefault(original);
  await inspect(principal, "school");
  const page = await device(390, "light");
  const catalog: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("/curricula/")) catalog.push(req.url());
  });
  await page.goto(today);
  await button(page, "Choose a lesson").click();
  assert.deepEqual(catalog, []);
  assert.equal(await picker(page, "Course").getAttribute("data-value"), "");
  assert(await button(page, "Save").isDisabled());
  await dialog(page)
    .getByText(/Choosing a curriculum alone leaves practice mixed/)
    .waitFor();
  await choose(page, "Course", "Grade 5");
  assert(await button(page, "Save").isDisabled());
  await choose(page, "Module", /^Module 3 ·/);
  await choose(page, "Lesson", "Lesson 3");
  await dialog(page)
    .getByText(/about 4 in 5 problems.*1 in 5/i)
    .waitFor();
  await dialog(page).getByText("Prerequisite", { exact: true }).waitFor();
  await save(page);
  await button(page, third).waitFor();
  await page.reload();
  await button(page, third).waitFor();
  await button(page, "Pause").click();
  await button(page, "Resume").click();
  await button(page, "Pause").waitFor();
  await button(page, "Next lesson").click();
  await button(page, /Module 3 · Lesson 4$/).waitFor();
  await button(page, "Previous lesson").click();
  await button(page, third).click();
  await choose(page, "Lesson", "Whole module");
  await save(page);
  await button(page, "Next module").click();
  await button(page, /Grade 5 · Module 4$/).waitFor();
  await button(page, "Previous module").click();
  await button(page, /Grade 5 · Module 3$/).click();
  await choose(page, "Lesson", "Lesson 16");
  await save(page);
  await button(page, "Next lesson").click();
  await button(page, /Grade 5 · Module 4 · Lesson 1$/).click();
  await choose(page, "Curriculum", squared);
  assert.equal(await picker(page, "Course").getAttribute("data-value"), "");
  await choose(page, "Course", "Grade 5");
  await dialog(page)
    .getByText(/Module 1 Teach book .*979-8-89997-215-7/)
    .waitFor();
  await choose(page, "Module", "Module 2");
  await choose(page, "Lesson", "Lesson 14");
  await dialog(page)
    .getByText("Target practice · Partial match")
    .first()
    .waitFor();
  await save(page);
  const fourteen = /Grade 5 · Module 2 .*Lesson 14$/;
  await button(page, fourteen).waitFor();
  // The index omits lesson 15. Next steps to lesson 16 and the bar says so.
  await button(page, "Next lesson").click();
  await button(page, /Grade 5 · Module 2 .*Lesson 16$/).waitFor();
  await button(page, "Previous lesson").click();
  await button(page, fourteen).click();
  await choose(page, "Module", "Module 4");
  // Select by module number without knowing the topic. Step into a
  // topic-specific match and back across the former gap.
  await choose(page, "Lesson", "Lesson 17");
  await dialog(page)
    .getByText(/Suggested for this part/)
    .waitFor();
  await save(page);
  const seventeen = /^Grade 5 · Module 4 · Lesson 17$/;
  await button(page, seventeen).waitFor();
  await button(page, "Next lesson").click();
  await button(page, /Topic C · Lesson 18$/).waitFor();
  await button(page, "Previous lesson").click();
  await button(page, seventeen).click();
  await choose(page, "Topic", "Topic C");
  await choose(page, "Lesson", "Lesson 18");
  await save(page);
  await button(page, /Topic C · Lesson 18$/).click();
  await choose(page, "Curriculum", /^IM®/);
  await dialog(page)
    .locator('a[href="https://creativecommons.org/licenses/by/4.0/"]')
    .waitFor();
  await choose(page, "Course", "Grade 1");
  await choose(page, "Unit", /^Unit 5 ·/);
  await picker(page, "Lesson").click();
  const gap = page.getByRole("option", { name: /^Lesson 4 .*No match$/ });
  await gap.waitFor();
  assert.equal(await gap.getAttribute("aria-disabled"), "true");
  await page.getByRole("option", { name: /^Lesson 3 ·/ }).click();
  await choose(page, "Course", "Algebra 1");
  await choose(page, "Unit", /^Unit 7 ·/);
  await choose(page, "Lesson", /^Lesson 16 ·/);
  await dialog(page)
    .getByText(/Substitute coefficients into the quadratic formula/)
    .waitFor();
  await choose(page, "Course", "Grade 5");
  await choose(page, "Unit", /^Unit 3 ·/);
  await choose(page, "Lesson", /^Lesson 6 ·/);
  await dialog(page)
    .getByText(/Multiply two proper fractions/)
    .waitFor();
  await inspect(page, "unit-390-light");
  await save(page);
  await button(page, /Grade 5 · Unit 3 · Lesson 6$/).click();
  await choose(page, "Curriculum", "None");
  assert(await picker(page, "Course").isDisabled());
  await save(page);
  await region(page).getByRole("button", { name: "None" }).click();
  await choose(page, "Curriculum", "Follow school default");
  await choose(page, "Course", "Grade 5");
  await choose(page, "Module", /^Module 3 ·/);
  await choose(page, "Lesson", "Lesson 3");
  await save(page);
  await button(page, third).waitFor();
  await setDefault(squared);
  await setDefault(original);
  await page.reload();
  await button(page, "Choose a lesson").click();
  await choose(page, "Course", "Grade 5");
  await choose(page, "Module", /^Module 3 ·/);
  await choose(page, "Lesson", "Lesson 3");
  await save(page);
  await button(page, third).waitFor();
  // A rejected write keeps the saved selection and the same occupied area.
  const priorBox = await region(page).boundingBox();
  let rejected = 503;
  await page.route("**/curriculum", async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    await route.fulfill({ status: rejected, json: { message: "Try again." } });
  });
  await button(page, "Next lesson").click();
  await page.locator("[data-app-toast]").waitFor();
  await button(page, third).waitFor();
  assert.deepEqual(await region(page).boundingBox(), priorBox);
  rejected = 409;
  const refresh = page.waitForResponse(
    (r) => r.url().endsWith("/curriculum") && r.request().method() === "GET",
  );
  await button(page, "Next lesson").click();
  assert.equal((await refresh).status(), 200);
  await button(page, third).waitFor();
  await page.context().close();
  // Delay a course and inject empty examples only. Everything else is real.
  const delayed = await device(320, "light", "fixture-aide");
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await delayed.route("**/courses/g5", async (route) => {
    await Promise.race([
      hold,
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
    await route.continue();
  });
  await delayed.route("**/nodes/5-3-3", async (route) => {
    const response = await api.inject({
      method: "GET",
      url: new URL(route.request().url()).pathname,
    });
    await route.fulfill({
      json: { ...response.json(), links: [] },
    });
  });
  const fetching = delayed.waitForRequest("**/courses/g5");
  await delayed.goto(today, { waitUntil: "domcontentloaded" });
  await fetching;
  const loading = delayed.getByText("Loading curriculum", { exact: true });
  await loading.waitFor();
  const reserved = await loading.evaluate(
    (el) => el.parentElement!.parentElement!.getBoundingClientRect().height,
  );
  release();
  await button(delayed, third).waitFor();
  assert.equal((await region(delayed).boundingBox())!.height, reserved);
  assert.equal(await button(delayed, "Pause").count(), 0);
  await button(delayed, third).click();
  await dialog(delayed)
    .getByText("No practice examples are available for this selection.")
    .waitFor();
  assert(await picker(delayed, "Curriculum").isDisabled());
  assert.equal(await button(delayed, "Save").count(), 0);
  await delayed.context().close();
  const empty = await device(390, "light");
  await empty.route("**/curricula", (route) =>
    route.fulfill({ json: { editions: [] } }),
  );
  await empty.goto(today);
  await empty.getByText("No curricula available.").waitFor();
  assert.equal(await region(empty).count(), 0);
  await empty.context().close();
  // Saxon Math: 21 books, each a run of numbered lessons shown in tens.
  for (const width of [390, 1280]) {
    const saxon = await device(width, "light");
    await saxon.goto(today);
    await button(saxon, third).click();
    await choose(saxon, "Curriculum", "Saxon Math");
    await picker(saxon, "Course").click();
    const books = await saxon.getByRole("option").allInnerTexts();
    assert.equal(books.length, 22);
    // Homeschool books by grade, then the school editions, each with its
    // edition.
    assert.deepEqual(
      [1, 7, 10, 13, 16, 20].map((i) => books[i]),
      [
        "Math K · homeschool, 1st edition",
        "Math 7/6 · homeschool, 4th edition",
        "Algebra 1 · 3rd edition",
        "Intermediate 3 · school edition",
        "Course 1 · school edition",
        "Geometry · 1st edition",
      ],
    );
    // The long list is named in four runs.
    for (const [name, count] of [
      ["Homeschool · K to 3", 4],
      ["Homeschool · Math 5/4 to Algebra 1/2", 5],
      ["Homeschool · Algebra 1 and up", 3],
      ["School editions", 9],
    ] as const)
      assert.equal(
        await saxon.getByRole("group", { name }).getByRole("option").count(),
        count,
      );
    await settle(saxon, 400);
    await saxon.screenshot({ path: `${output}/saxon-books-${width}.png` });
    await saxon.getByRole("option", { name: /^Course 1 ·/ }).hover();
    await settle(saxon, 400);
    await saxon.screenshot({
      path: `${output}/saxon-books-school-${width}.png`,
    });
    await saxon.getByRole("option", { name: /^Math 1 ·/ }).click();
    await dialog(saxon)
      .getByText(/Saxon Math 1, homeschool 1st edition, has 130 lessons/)
      .waitFor();
    await choose(saxon, "Section", "Lessons 1–10");
    await picker(saxon, "Lesson").click();
    // Lesson 1 has no match and lesson 10 is an assessment: shown, not chosen.
    for (const name of [
      /^Lesson 1 · .* · No match$/,
      /^Lesson 10 · Assessment · No match$/,
    ])
      assert.equal(
        await saxon.getByRole("option", { name }).getAttribute("aria-disabled"),
        "true",
      );
    await saxon.getByRole("option", { name: /^Lesson 9 ·/ }).click();
    await dialog(saxon)
      .getByText("Target practice · Partial match")
      .first()
      .waitFor();
    await dialog(saxon)
      .getByText(/not affiliated with or endorsed by/)
      .waitFor();
    await save(saxon);
    const lesson = (tens: string, n: number) =>
      new RegExp(`^Math 1 · Lessons ${tens} · Lesson ${n}$`);
    await button(saxon, lesson("1–10", 9)).waitFor();
    // Next steps over the assessment to lesson 11, and Prev steps back.
    await button(saxon, "Next lesson").click();
    await button(saxon, lesson("11–20", 11)).waitFor();
    await button(saxon, "Previous lesson").click();
    await button(saxon, lesson("1–10", 9)).click();
    // Lessons 74 and 75 have no match: Next goes from 73 to 76.
    await choose(saxon, "Section", "Lessons 71–80");
    await choose(saxon, "Lesson", /^Lesson 73 ·/);
    await save(saxon);
    await button(saxon, "Next lesson").click();
    await button(saxon, lesson("71–80", 76)).waitFor();
    await button(saxon, "Previous lesson").click();
    await button(saxon, lesson("71–80", 73)).click();
    // Algebra 1 has two editions with different lessons: the bar says which.
    await choose(saxon, "Course", "Algebra 1 · 3rd edition");
    await choose(saxon, "Section", "Lessons 51–60");
    await choose(saxon, "Lesson", /^Lesson 55 ·/);
    await save(saxon);
    const algebra = button(
      saxon,
      /^Algebra 1 · 3rd edition · Lessons 51–60 · Lesson 55$/,
    );
    await algebra.waitFor();
    await inspect(saxon, `saxon-algebra-${width}`);
    await algebra.click();
    for (const [book, tens, pick, shows] of [
      ["Algebra 1 · 3rd edition", "Lessons 51–60", 55, /./],
      ["Geometry · 1st edition", "Lessons 1–10", 6, /./],
      ["Math 7/6 · homeschool, 4th edition", "Lessons 41–50", 47, /circle/i],
    ] as const) {
      await choose(saxon, "Course", book);
      await choose(saxon, "Section", tens);
      await choose(saxon, "Lesson", new RegExp(`^Lesson ${pick} ·`));
      await dialog(saxon)
        .getByText("Target practice · Partial match")
        .first()
        .waitFor();
      await dialog(saxon).getByText(shows).first().waitFor();
    }
    await inspect(saxon, `saxon-editor-${width}`);
    await save(saxon);
    await button(saxon, /^Math 7\/6 · Lessons 41–50 · Lesson 47$/).waitFor();
    await inspect(saxon, `saxon-today-${width}`);
    // The class's learners now practice toward the lesson's matched skill
    // and problem types.
    const learner = await db.query(
      `SELECT p.learner_id FROM amp_people p JOIN amp_enrollments e ON e.person_id=p.id
       WHERE e.class_id=$1 AND p.learner_id IS NOT NULL LIMIT 1`,
      [room.id],
    );
    const goals = await learnerCurriculumGoals(db, learner.rows[0].learner_id);
    assert.equal(goals.length, 1);
    assert.deepEqual(
      goals[0]!.links
        .filter((l) => l.role === "target")
        .map((l) => [l.skillId, ...(l.templateIds ?? [])]),
      [
        [
          "circle-measurement",
          "circle-circumference-coefficient",
          "pi-as-ratio",
        ],
      ],
    );
    // Back to the lesson the checks below expect.
    await button(saxon, /Lesson 47$/).click();
    await choose(saxon, "Curriculum", "Follow school default");
    await choose(saxon, "Course", "Grade 5");
    await choose(saxon, "Module", /^Module 3 ·/);
    await choose(saxon, "Lesson", "Lesson 3");
    await save(saxon);
    await button(saxon, third).waitFor();
    await saxon.context().close();
  }
  await principal.context().close();
  for (const width of [320, 390, 768, 1280])
    for (const theme of ["light", "dark"] as const) {
      const screen = await device(width, theme);
      await screen.goto(today);
      await button(screen, third).waitFor();
      await inspect(screen, `today-${width}-${theme}`);
      const box = await region(screen).boundingBox();
      await button(screen, third).click();
      await dialog(screen).getByText("Prerequisite", { exact: true }).waitFor();
      await inspect(screen, `editor-${width}-${theme}`);
      await screen.goBack();
      await dialog(screen).waitFor({ state: "hidden" });
      assert.deepEqual(await region(screen).boundingBox(), box);
      await screen.context().close();
    }
  assert.deepEqual(errors, []);
  console.log("Class curriculum verified");
} catch (error) {
  console.error(error);
  await Promise.all(
    browser?.contexts().flatMap((c, index) =>
      c.pages().map(async (page, i) => {
        console.log(
          page.url(),
          (await page.locator("body").innerText()).slice(-720),
        );
        await page.screenshot({
          path: output + "/failure-" + index + "-" + i + ".png",
        });
      }),
    ) ?? [],
  );
  throw error;
} finally {
  await browser?.close();
  await vite?.close();
  await api.close();
  await db.end();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
  console.log("Dropped synthetic schema");
}
