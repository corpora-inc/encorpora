/** The first session's result (features/level/FirstResult.tsx), on the real
 * accounts, family, school and learning APIs, for each persona:
 *
 *   adult          an adult's own practice;
 *   handed         a family's child on the parent's device ("Practice with");
 *   own-device     a family's child of 13 signed in on their own device;
 *   under-13       a family's child of 8 on their own device, alone;
 *   class          a school class's student, who has no result.
 *
 * Six answers are given through the API; the 7th (a miss) and the 8th
 * through the screen. The 7th's feedback shows seven dots and never judges;
 * Next after the 8th opens the result over the next problem (none for the
 * class). The adult's result carries the first-result ask from its first
 * frame; a child's, and its grown-up view, carry no ask and no price (the
 * child's device: docs/commerce-experience.md, "Asking"). Run with
 * AMP_TEST_DATABASE_URL, optional --widths, --themes,
 * --personas, --port, --shots <dir> (screenshots of the result at 390 and
 * 1280). Synthetic accounts only. */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import pg from "pg";
import {
  chromium as rawChromium,
  type Browser,
  type BrowserContext,
  type Page,
} from "playwright";
import { createServer } from "vite";
import { secureChromium } from "../browser-security.mjs";
import { registerFamilyRoutes } from "../src/family/routes";
import { SchoolRepository } from "../src/schools/repository";
import { registerSchoolRoutes } from "../src/schools/routes";
import {
  accountsAuth,
  accountsConfiguration,
  createAccounts,
  registerAccountRoutes,
} from "../src/server/accounts";
import { buildApp } from "../src/server/app";
import { refuseStudentTokens } from "../src/server/auth";
import { PostgresRepository } from "../src/server/repository";
import { localRenderer } from "../src/workbook/pdf";
import { probe, settle, shellRecord, shiftRecorder } from "./app-shell-probe";
import { openHome } from "./launcher";
import { migrate } from "./migrate";
import { assertTestDatabaseTarget } from "./test-database-preflight";
import { todayTitle } from "./today-title";
import {
  answerOne,
  practiceResponse,
  trackPracticeProblems,
} from "./ui-practice-answer";

const chromium = secureChromium(rawChromium);
const argument = (name: string) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};
const PERSONAS = ["adult", "handed", "own-device", "under-13", "class"] as const;
type Persona = (typeof PERSONAS)[number];
const webPort = Number(argument("--port") ?? 4490);
const widths = (argument("--widths") ?? "320,390,768,1280")
  .split(",")
  .map(Number);
const themes = (argument("--themes") ?? "light,dark").split(",") as (
  | "light"
  | "dark"
)[];
const personas = (argument("--personas") ?? PERSONAS.join(",")).split(
  ",",
) as Persona[];
const shots = argument("--shots") ?? "artifacts/first-result-ui";
const apiPort = webPort + 1;
const origin = `http://127.0.0.1:${webPort}`;
await mkdir(shots, { recursive: true });

const url = process.env.AMP_TEST_DATABASE_URL;
if (!url) throw new Error("AMP_TEST_DATABASE_URL is required");
assertTestDatabaseTarget(url);
const schema = `amp_first_ui_${randomUUID().replaceAll("-", "")}`;
const admin = new pg.Pool({ connectionString: url, max: 1 });
await admin.query(`CREATE SCHEMA ${schema}`);
const scoped = new URL(url);
scoped.searchParams.set("options", `-c search_path=${schema}`);
await migrate(scoped.href);

const repository = new PostgresRepository(scoped.href, { development: false });
const db = repository.pool;
const schools = new SchoolRepository(db);
const accounts = await createAccounts(
  db,
  accountsConfiguration({
    AMP_ACCOUNTS_URL: origin,
    AMP_ACCOUNTS_SECRET: randomBytes(32).toString("hex"),
    NODE_ENV: "development",
  } as unknown as NodeJS.ProcessEnv),
);
const authenticate = refuseStudentTokens(accountsAuth(accounts));
const info = console.info.bind(console);
console.info = (...args: unknown[]) => {
  if (!String(args[0] ?? "").startsWith("[accounts]")) info(...args);
};
const renderer = localRenderer();
const app = buildApp({
  repository,
  authenticate,
  publicUrl: origin,
  workbookRenderer: renderer,
});
await registerAccountRoutes(app, accounts, authenticate);
await registerFamilyRoutes(app, {
  pool: db,
  authenticate,
  approvals: { secret: accounts.config.secret, origin },
});
await registerSchoolRoutes(app, {
  pool: db,
  authenticate,
  services: {
    secret: accounts.config.secret,
    origin,
    learning: repository,
    renderer,
  },
});
await app.listen({ host: "127.0.0.1", port: apiPort });
const vite = await createServer({
  cacheDir: process.env.AMP_VITE_CACHE_DIR ?? "node_modules/.vite-first-result",
  server: {
    hmr: false,
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    proxy: { "/api": `http://127.0.0.1:${apiPort}` },
  },
});
await vite.listen();

// A school with seats, for the class's student.
const yearAhead = new Date(Date.now() + 365 * 86_400_000).toISOString();
const district = await schools.createOrg(
  { kind: "district", name: "Fixture District", timezone: "America/Chicago" },
  {
    version: "fixture-1",
    signerName: "Fixture Signer",
    signerTitle: "Head of School",
  },
);
const school = await schools.createOrg({
  kind: "school",
  name: "Fixture School",
  parentId: district.id,
});
await schools.issueLicense({ orgId: district.id, seats: 500, endsAt: yearAhead });
const klass = await schools.createClass(school.id, { name: "Math Class" });

const failures: string[] = [];
const passed: string[] = [];
/** Answers whose feedback deferred the skill's progress (and the dots). */
const deferred: string[] = [];
const check = (label: string, ok: boolean, detail: unknown = "") => {
  if (!ok) failures.push(`${label}: ${JSON.stringify(detail).slice(0, 400)}`);
  else passed.push(label);
};
const PASSWORD = "synthetic long fixture passphrase";
const last: { page: Page | null } = { page: null };

async function newContext(
  browser: Browser,
  width: number,
  theme: "light" | "dark",
): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: { width, height: width < 720 ? 844 : 900 },
    colorScheme: theme,
    timezoneId: "America/Chicago",
    acceptDownloads: true,
  });
  await context.addInitScript(shiftRecorder);
  return context;
}
async function signUp(page: Page, email: string) {
  await page.goto(`${origin}/sign-up`);
  const fallback = page.getByRole("button", { name: "Use a password instead" });
  const password = page.getByLabel("Password", { exact: true });
  await Promise.race([
    fallback.waitFor({ timeout: 20_000 }),
    password.waitFor({ timeout: 20_000 }),
  ]);
  if (await fallback.isVisible()) await fallback.click();
  await page.getByLabel("Email").fill(email);
  await password.fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/account\/ready|\/try|\/start|\/school/);
  const session = await (
    await page.context().request.get(`${origin}/api/auth/get-session`)
  ).json();
  await db.query('UPDATE amp_auth_users SET "emailVerified"=true WHERE id=$1', [
    session.user.id,
  ]);
  return {
    account: `amp|${session.user.id as string}`,
    token: session.session.token as string,
  };
}
async function api(token: string, path: string, body: object) {
  const response = await fetch(`http://127.0.0.1:${apiPort}/api/v1${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      origin,
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  assert.ok(response.ok, `${path} ${response.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
/** Answers through the real batches and attempts API, alternately right and
 * wrong. */
async function seed(token: string, learnerId: string, answers: number) {
  for (let i = 0; i < answers; i++) {
    const batch = await api(token, `/learners/${learnerId}/batches`, {
      count: 1,
    });
    const problem = batch.problems[0];
    assert.ok(problem, "a problem to answer");
    const stored = (
      await db.query("SELECT content FROM amp_instances WHERE id=$1", [
        problem.id,
      ])
    ).rows[0].content;
    await api(token, `/learners/${learnerId}/attempts`, {
      problemId: problem.id,
      requestId: randomUUID(),
      response: practiceResponse(stored, i % 2 === 0),
    });
  }
}
const studentContext = async (
  browser: Browser,
  width: number,
  theme: "light" | "dark",
  personId: string,
) => {
  const { token } = await schools.issueStudentSession({
    personId,
    mode: "personal",
  });
  const context = await newContext(browser, width, theme);
  await context.addInitScript(
    `sessionStorage.setItem('amp.student', ${JSON.stringify(
      JSON.stringify({ token, accountId: `school:${personId}` }),
    )})`,
  );
  return { context, token };
};
/** A family with one child of this birth year; its class and roster person
 * exist once the parent's Today has opened. */
async function family(browser: Browser, birthYear: number, page?: Page) {
  const own = !page;
  const context = own ? await newContext(browser, 1280, "light") : null;
  const parent = page ?? (await context!.newPage());
  const { account } = await signUp(
    parent,
    `parent-${randomUUID().slice(0, 8)}@first.example`,
  );
  const child = await repository.create(account, undefined, birthYear);
  await openHome(parent, origin);
  await parent.waitForURL(/\/family\/[0-9a-f-]{36}$/);
  await todayTitle(parent);
  const personId = (
    await db.query("SELECT id FROM amp_people WHERE learner_id=$1", [child.id])
  ).rows[0].id as string;
  if (own) await context!.close();
  return { child, personId };
}

/** Nothing spills, every target is big enough, nothing overlaps or breaks
 * mid-word, nothing moved. */
async function measured(page: Page, label: string) {
  await settle(page, 300);
  const geometry = await probe(page);
  check(`${label} overflow`, geometry.overflow === 0, geometry.overflow);
  // A glossary term is a word in a sentence of the worked answer: an inline
  // target, which WCAG 2.5.8 excepts from the size rule.
  const small = geometry.smallTargets.filter(
    (target) => !String(target).includes("button.glossary-term"),
  );
  check(`${label} targets`, small.length === 0, small);
  check(`${label} overlaps`, geometry.overlaps.length === 0, geometry.overlaps);
  check(
    `${label} word breaks`,
    geometry.midWordWraps.length === 0,
    geometry.midWordWraps,
  );
  const { cls } = await shellRecord(page);
  check(`${label} CLS`, cls <= 0.01, cls);
}
const shoot = (width: number) => width === 390 || width === 1280;
async function shot(page: Page, name: string) {
  await settle(page, 400);
  await page.screenshot({ path: `${shots}/${name}.png` });
}
const dialog = (page: Page) => page.getByRole("dialog");

async function journey(
  browser: Browser,
  persona: Persona,
  width: number,
  theme: "light" | "dark",
) {
  const label = `${persona} ${width} ${theme}`;
  let context: BrowserContext;
  let page: Page;
  let learnerId: string;
  let name = "";
  if (persona === "adult") {
    context = await newContext(browser, width, theme);
    page = await context.newPage();
    trackPracticeProblems(page);
    const { token } = await signUp(
      page,
      `adult-${randomUUID().slice(0, 8)}@first.example`,
    );
    learnerId = (
      await api(token, "/me/practice", {
        birthYear: 1988,
        timezone: "America/Chicago",
      })
    ).learnerId;
    await seed(token, learnerId, 6);
    await page.goto(`${origin}/practice/${learnerId}`);
  } else if (persona === "handed") {
    context = await newContext(browser, width, theme);
    page = await context.newPage();
    trackPracticeProblems(page);
    const { child, personId } = await family(browser, 2017, page);
    learnerId = child.id;
    name = child.name;
    const { token } = await schools.issueStudentSession({
      personId,
      mode: "shared",
    });
    await seed(token, learnerId, 6);
    await page
      .getByRole("button", { name: `Practice with ${child.name}` })
      .click();
  } else if (persona === "class") {
    const pupil = await schools.provisionStudent(school.id, {
      birthYear: 2014,
      classId: klass.id,
    });
    learnerId = pupil.learnerId;
    const signedIn = await studentContext(
      browser,
      width,
      theme,
      pupil.personId,
    );
    context = signedIn.context;
    page = await context.newPage();
    trackPracticeProblems(page);
    await seed(signedIn.token, learnerId, 6);
    await page.goto(`${origin}/practice/${learnerId}`);
  } else {
    const { child, personId } = await family(
      browser,
      persona === "own-device" ? 2013 : 2018,
    );
    learnerId = child.id;
    name = child.name;
    const signedIn = await studentContext(browser, width, theme, personId);
    context = signedIn.context;
    page = await context.newPage();
    trackPracticeProblems(page);
    await seed(signedIn.token, learnerId, 6);
    await page.goto(`${origin}/practice/${learnerId}`);
  }
  page.setDefaultTimeout(30_000);
  last.page = page;
  await page.waitForURL(/\/practice/);
  await page.locator("[data-problem-id]").first().waitFor();

  // The 7th answer, a miss: seven dots, and every answer helps.
  await answerOne(page, false);
  const finding = page.locator("[data-finding-level]");
  // A drawn or built answer on a phone (pegs, counters, a docked editor)
  // keeps the problem in view: its feedback defers the skill's progress,
  // the dots with it (PracticeWorkspace `progressInSheet`).
  await settle(page, 300);
  const progress = (await page.locator("[data-answer-feedback]").count()) > 0;
  if (persona === "class") {
    check(`${label} no dots for a class`, (await finding.count()) === 0);
  } else if (!progress) {
    deferred.push(`${label} 7th`);
  } else {
    await finding.waitFor();
    check(
      `${label} 7th: seven dots`,
      (await page.locator("[data-level-dots]").getAttribute("data-level-dots")) ===
        "7",
      await finding.innerText(),
    );
    check(
      `${label} 7th: a miss is never judged`,
      (await finding.innerText()).trim() === "Every answer helps find your level",
      await finding.innerText(),
    );
    await measured(page, `${label} feedback`);
    if (shoot(width)) await shot(page, `${persona}-feedback-${width}-${theme}`);
  }
  await page.locator(".next-action").click();
  // The 8th, right: eight dots; Next opens the result.
  await answerOne(page, true);
  await settle(page, 300);
  if (
    persona !== "class" &&
    (await page.locator("[data-answer-feedback]").count()) === 0
  )
    deferred.push(`${label} 8th`);
  else if (persona !== "class")
    check(
      `${label} 8th: eight dots`,
      (await page.locator("[data-level-dots]").getAttribute("data-level-dots")) ===
        "8",
    );
  const before = await page.locator("[data-problem-id]").first().getAttribute("data-problem-id");
  await page.locator(".next-action").click();
  if (persona === "class") {
    await page.waitForFunction(
      (id) =>
        document.querySelector("[data-problem-id]")?.getAttribute("data-problem-id") !== id,
      before,
    );
    await settle(page, 1500);
    check(`${label} no result for a class`, (await dialog(page).count()) === 0);
    await measured(page, `${label} practice`);
    if (shoot(width)) await shot(page, `${persona}-${width}-${theme}`);
    await context.close();
    return;
  }
  const result = page.locator("[data-first-result]");
  await result.waitFor();
  const title = (await dialog(page).locator("h2").first().innerText()).trim();
  const adult = persona === "adult";
  check(
    `${label} title`,
    title === (adult ? "Here’s where you start." : "8 answers done."),
    title,
  );
  check(
    `${label} the next problem is behind it`,
    (await page.locator("[data-problem-id]").first().getAttribute("data-problem-id")) !==
      before,
  );
  check(
    `${label} up next names a skill`,
    (await result.locator("[data-up-next] strong").innerText()).length > 2,
  );
  check(
    `${label} the address carries nothing`,
    !page.url().includes("?"),
    page.url(),
  );
  // The first result's ask (features/ask, in ResultOfferSlot): on an
  // adult's own result, in place as the sheet opens; never where a child is
  // looking, and no price there.
  const asks = dialog(page).locator("[data-ask]");
  if (adult) {
    check(
      `${label} the ask is in place as it opens`,
      (await asks.count()) === 1 &&
        (await asks.first().getAttribute("data-ask")) === "first-result",
      await asks.count(),
    );
    check(
      `${label} the ask opens Plans`,
      await dialog(page).getByRole("link", { name: "See plans" }).isVisible(),
    );
  } else {
    check(`${label} no ask for the child`, (await asks.count()) === 0);
    check(
      `${label} no price for the child`,
      !/\$\s?\d|per (month|year)/i.test(await dialog(page).innerText()),
      await dialog(page).innerText(),
    );
  }
  if (adult) {
    await result.locator("[data-area]").first().waitFor();
    check(
      `${label} five areas`,
      (await result.locator("[data-area]").count()) === 5,
    );
    await result.locator("[data-first-workbook]").waitFor();
    await page
      .locator("[data-first-workbook] p")
      .filter({ hasText: /\d+ problems · about \d+ min/ })
      .waitFor();
  } else {
    check(
      `${label} no grades for the child`,
      !/\bGr \d|Grade \d|Algebra|Precalc|\bK\b/.test(await result.innerText()) &&
        (await result.locator("[data-area]").count()) === 0,
      await result.innerText(),
    );
    check(
      `${label} nothing to type`,
      (await dialog(page).locator("input, textarea, select").count()) === 0,
    );
  }
  await measured(page, `${label} result`);
  if (shoot(width)) await shot(page, `${persona}-result-${width}-${theme}`);

  // A reload keeps it open (history state); Back closes it.
  if (width === 1280 && theme === "light") {
    await page.reload();
    await result.waitFor();
    check(`${label} a reload keeps it`, (await dialog(page).count()) === 1);
  }
  if (!adult) {
    await page.getByRole("button", { name: "Show a grown-up" }).click();
    await result.locator("[data-area]").first().waitFor();
    const turned = (await dialog(page).locator("h2").first().innerText()).trim();
    check(`${label} grown-up title`, turned === `Where ${name} starts`, turned);
    check(
      `${label} grown-up: five areas with grades`,
      (await result.locator("[data-area]").count()) === 5 &&
        /Gr \d|K|Alg/.test(await result.innerText()),
    );
    check(
      `${label} grown-up: nothing to type`,
      (await dialog(page).locator("input, textarea, select").count()) === 0,
    );
    // Still the child's device and session: no ask, no price.
    check(
      `${label} grown-up: no ask, no price`,
      (await dialog(page).locator("[data-ask]").count()) === 0 &&
        !/\$\s?\d|per (month|year)/i.test(await dialog(page).innerText()),
      await dialog(page).innerText(),
    );
    await result.locator("[data-first-workbook]").waitFor();
    await measured(page, `${label} grown-up`);
    if (shoot(width)) await shot(page, `${persona}-grown-up-${width}-${theme}`);
  }
  if (width === 1280 && theme === "light") {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      result.getByRole("button", { name: "Download" }).click(),
    ]);
    check(
      `${label} the workbook downloads`,
      /\.(pdf|html)$/.test(download.suggestedFilename()),
      download.suggestedFilename(),
    );
  }
  await page.getByRole("button", { name: "Keep going" }).click();
  await dialog(page).waitFor({ state: "detached" });
  await page.locator("[data-problem-id]").first().waitFor();
  check(
    `${label} Keep going is the next problem`,
    (await page.locator("[data-problem-id]").first().getAttribute("data-problem-id")) !==
      before,
  );
  // The 9th answer: the dots are done.
  await answerOne(page, true);
  check(`${label} 9th: no dots`, (await finding.count()) === 0);
  await page.locator(".next-action").click();
  await settle(page, 800);
  check(`${label} no second result`, (await dialog(page).count()) === 0);
  await context.close();
}

/** A parent's Today and their child's page carry the first workbook once
 * the child has a result and no workbook. */
async function parentCard(browser: Browser, width: number, theme: "light" | "dark") {
  const label = `parent card ${width} ${theme}`;
  const context = await newContext(browser, width, theme);
  const page = await context.newPage();
  last.page = page;
  const { child, personId } = await family(browser, 2016, page);
  check(
    `${label} none before the result`,
    (await page.locator("[data-first-workbook]").count()) === 0,
  );
  const { token } = await schools.issueStudentSession({
    personId,
    mode: "shared",
  });
  await seed(token, child.id, 8);
  // The app asks for the next problem after each answer, which stores the
  // level the parent's screens read.
  await api(token, `/learners/${child.id}/batches`, { count: 1 });
  await page.reload();
  await todayTitle(page);
  const card = page.locator("[data-first-workbook]");
  await card.waitFor();
  await page
    .locator("[data-first-workbook] p")
    .filter({ hasText: /\d+ problems · about \d+ min/ })
    .waitFor();
  await card.scrollIntoViewIfNeeded();
  await measured(page, `${label} Today`);
  if (shoot(width)) await shot(page, `parent-today-${width}-${theme}`);
  const familyPath = new URL(page.url()).pathname;
  await page.goto(`${origin}${familyPath}/kids/${child.id}`);
  await card.waitFor();
  await card.scrollIntoViewIfNeeded();
  await measured(page, `${label} child page`);
  if (shoot(width)) await shot(page, `parent-child-page-${width}-${theme}`);
  await context.close();
}

let browser: Browser | undefined;
try {
  browser = await chromium.launch();
  for (const width of widths)
    for (const theme of themes) {
      for (const persona of personas)
        await journey(browser, persona, width, theme);
      await parentCard(browser, width, theme);
    }
} catch (error) {
  await last.page
    ?.screenshot({ path: `${shots}/stuck.png` })
    .catch(() => {});
  console.error(`Stopped at ${last.page?.url()}`);
  throw error;
} finally {
  await browser?.close();
  await renderer.close();
  await writeFile(`${shots}/failures.json`, JSON.stringify(failures, null, 1));
  await vite.close();
  await app.close();
  await repository.close();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
  console.info = info;
}
console.log(`${passed.length} checks passed`);
if (deferred.length)
  console.log(`Dots deferred on a compact answer surface: ${deferred.join("; ")}`);
if (failures.length) {
  for (const failure of failures.slice(0, 80)) console.error(failure);
  process.exit(1);
}
console.log("First result browser journeys passed.");
process.exit(0);
