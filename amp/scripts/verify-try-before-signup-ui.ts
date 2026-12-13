/** Try it free, in a real browser on the real accounts, family, learning and
 * visit APIs (docs/parent-signup.md). Visits on (`AMP_VISITS=on`):
 *
 *   email      Try it free → "Where should practice start?" → three answers →
 *              back to the pitch, which offers to pick up → the other five →
 *              the result → sign-up with an email code → "Who answered
 *              these?" → "I did" → practice, with the eight answers kept.
 *   passkey    the same at desktop width with a virtual authenticator, kept
 *              as "A child", who practices on this device.
 *   gpc        Global Privacy Control on: the visit works, no event is sent.
 *
 * Visits off, production's default since 2026-12-12:
 *
 *   off        Try it free is sign-up at once, at phone and desktop width:
 *              no visit request, no try screen on the way; then an email
 *              code, "What brings you to AMP?" and the first problem.
 *   /try-it    the address itself (the open library's Try it free): sign-up
 *              before it paints.
 *   part-way   three answers given while visits were on: Try it free ("Pick
 *              up where you left off") is sign-up, and the new account keeps
 *              the three answers.
 *
 * Every visit request is checked to write nothing until the keep. Run with
 * AMP_TEST_DATABASE_URL; optional --port, --shots <dir>. Synthetic accounts
 * only. */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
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
import { registerSchoolRoutes } from "../src/schools/routes";
import {
  accountsAuth,
  createAccounts,
  registerAccountRoutes,
} from "../src/server/accounts";
import { buildApp } from "../src/server/app";
import { refuseStudentTokens } from "../src/server/auth";
import { PostgresRepository } from "../src/server/repository";
import { registerVisitRoutes } from "../src/server/visit/routes";
import { rowCounts as countRows } from "../tests/helpers/row-counts";
import { registerUnavailableBilling } from "../src/billing/stripe/routes";
import { localRenderer } from "../src/workbook/pdf";
import { visitKeys } from "../src/server/visit/seal";
import type { PublicProblem } from "../src/math/contracts";
import { migrate } from "./migrate";
import { assertTestDatabaseTarget } from "./test-database-preflight";
import {
  preparePracticeAnswer,
  trackPracticeProblems,
} from "./ui-practice-answer";
import { settleArrival } from "./ui-settle";

const chromium = secureChromium(rawChromium);
const argument = (name: string) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};
const port = Number(argument("--port") ?? 4720);
const shots = argument("--shots") ?? "artifacts/try-before-signup-ui";
await mkdir(shots, { recursive: true });
// WebAuthn needs a secure context: `localhost` is one, 127.0.0.1 is not.
const origin = `http://localhost:${port}`;

const url = process.env.AMP_TEST_DATABASE_URL;
if (!url) throw new Error("AMP_TEST_DATABASE_URL is required");
assertTestDatabaseTarget(url);
const schema = `amp_try_ui_${randomUUID().replaceAll("-", "")}`;
const admin = new pg.Pool({ connectionString: url, max: 1 });
await admin.query(`CREATE SCHEMA ${schema}`);
const scoped = new URL(url);
scoped.searchParams.set("options", `-c search_path=${schema}`);
await migrate(scoped.href);
const repository = new PostgresRepository(scoped.href, { development: false });
const db = repository.pool;

// Mail goes nowhere: the sign-up code is read from what would have been sent.
const sent: { to: string; text: string }[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const address = String(input instanceof Request ? input.url : input);
  if (address.startsWith("https://api.resend.com/")) {
    const body = JSON.parse(String(init?.body));
    sent.push({ to: [body.to].flat()[0], text: String(body.text) });
    return Response.json({ id: randomUUID() });
  }
  return realFetch(input, init);
};
const secret = randomBytes(32).toString("hex");
const accounts = await createAccounts(db, {
  baseURL: origin,
  secret,
  production: true,
  passwords: true,
  mail: { apiKey: "re_test", from: "AMP <amp@example.test>" },
  trustedOrigins: [],
});
const authenticate = refuseStudentTokens(accountsAuth(accounts));
const info = console.info.bind(console);
console.info = (...args: unknown[]) => {
  if (!String(args[0] ?? "").startsWith("[accounts]")) info(...args);
};

const renderer = localRenderer();
/** The API and the web app on `port`, with visits on or off (the keys
 * stand either way, as in production). */
async function serve(webPort: number, visits: boolean) {
  const app = buildApp({
    repository,
    authenticate,
    development: false,
    publicUrl: origin,
    workbookRenderer: renderer,
  });
  // The sign-in configuration says whether visits are on.
  const { open } = await registerVisitRoutes(app, {
    open: visits,
    keys: visitKeys({}, secret),
    repository,
    pool: db,
    authenticate,
  });
  await registerAccountRoutes(app, accounts, authenticate, { visits: open });
  await registerFamilyRoutes(app, { pool: db, authenticate });
  // No merchant here: the pitch reads that plainly, as a server without one.
  await registerUnavailableBilling(app, authenticate);
  await registerSchoolRoutes(app, {
    pool: db,
    authenticate,
    services: { secret, origin, learning: repository, renderer },
  });
  await app.listen({ host: "127.0.0.1", port: webPort + 1 });
  const vite = await createServer({
    cacheDir: process.env.AMP_VITE_CACHE_DIR ?? "node_modules/.vite-try-ui",
    logLevel: "error",
    server: {
      hmr: false,
      host: "127.0.0.1",
      port: webPort,
      strictPort: true,
      proxy: { "/api": `http://127.0.0.1:${webPort + 1}` },
    },
  });
  await vite.listen();
  return async () => {
    await vite.close();
    await app.close();
  };
}

const rowCounts = () => countRows(db, schema);

/** Problems as served, so the helper can answer them from their seeds. */
function trackVisitProblems(page: Page) {
  const served = trackPracticeProblems(page);
  page.on("response", async (response) => {
    if (!response.url().endsWith("/visit/batch") || !response.ok()) return;
    try {
      const batch = (await response.json()) as { problems: PublicProblem[] };
      for (const problem of batch.problems) served.set(problem.id, problem);
    } catch (error) {
      if (!page.isClosed()) console.warn("A visit batch wasn't read", error);
    }
  });
}
/** One answer through the screen: right, or a wrong one. */
async function answerVisit(page: Page, correct: boolean) {
  const { problem, submit } = await preparePracticeAnswer(page, correct);
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/visit/attempt")),
    submit(),
  ]);
  assert.equal(response.status(), 200, await response.text());
  const answered = await response.json();
  assert.equal(answered.outcome.problemId, problem.id);
  assert.equal(answered.outcome.correct, correct);
  await page.locator(".next-action").waitFor();
  return answered.answered as number;
}
const next = (page: Page) => page.locator(".next-action").click();

async function noOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  assert.ok(overflow <= 0, `${label}: horizontal overflow ${overflow}px`);
}
async function shot(page: Page, name: string) {
  await settleArrival(page);
  await noOverflow(page, name);
  const width = page.viewportSize()!.width;
  await page.screenshot({
    path: `${shots}/${name}-${width}.png`,
    fullPage: true,
  });
}
/** Funnel events this page sent. */
function recordEvents(page: Page) {
  const events: string[] = [];
  page.on("request", (request) => {
    if (
      !request.url().endsWith("/api/v1/events") ||
      request.method() !== "POST"
    )
      return;
    try {
      for (const event of request.postDataJSON()?.events ?? [])
        events.push(event.event);
    } catch (error) {
      console.warn("An event batch wasn't read", error);
    }
  });
  return events;
}

/** The visit itself, from the pitch to its result. */
async function visit(
  page: Page,
  start: string,
  options: { returning?: boolean; screens?: boolean } = {},
) {
  trackVisitProblems(page);
  const before = await rowCounts();
  await page.goto(`${origin}/`);
  await page.getByRole("button", { name: "Try it free" }).first().click();
  await page.waitForURL(`${origin}/try-it`);
  await page
    .getByRole("heading", { name: "Where should practice start?" })
    .waitFor();
  if (options.screens) await shot(page, "start");
  // Choosing where to start is the start: one tap, no second button.
  assert.equal(
    await page.getByRole("button", { name: "Start", exact: true }).count(),
    0,
  );
  await page.getByRole("option", { name: start }).click();
  await page.locator(".problem-stage .question").waitFor();
  if (options.screens) await shot(page, "problem");
  let answered = 0;
  const answerTo = async (count: number) => {
    while (answered < count) {
      answered = await answerVisit(page, answered % 3 !== 1);
      if (answered < 8) await next(page);
    }
  };
  await answerTo(3);
  if (options.returning) {
    // Back on the pitch: it offers to pick up, and does.
    await page.goto(`${origin}/`);
    const resume = page.getByRole("button", {
      name: "Pick up where you left off",
    });
    await resume.first().waitFor();
    await page
      .getByText("Your 3 answers are saved in this browser.")
      .first()
      .waitFor();
    if (options.screens) await shot(page, "returning-pitch");
    await resume.first().click();
    await page.waitForURL(`${origin}/try-it`);
    await page.locator(".problem-stage .question").waitFor();
  }
  await answerTo(8);
  // Next after the eighth: the result.
  await next(page);
  await page
    .getByRole("heading", { name: "Here’s where practice starts." })
    .waitFor();
  await page.locator("[data-area-rows]").waitFor();
  await page.getByRole("heading", { name: "Keep this result" }).waitFor();
  if (options.screens) await shot(page, "result");
  // Nothing was written anywhere by eight answers and a result.
  assert.deepEqual(await rowCounts(), before, "a visit writes nothing");
}

/** Sign-up with an email code, from the sign-up screen. */
async function signUpByEmail(page: Page, email: string) {
  // Exactly: the footer's "Email support@…" link is not the field.
  await page.getByLabel("Email", { exact: true }).fill(email);
  const password = page.getByLabel("Password", { exact: true });
  if (!(await password.count()))
    await page.getByRole("button", { name: "Use a password instead" }).click();
  await page
    .getByLabel("Password", { exact: true })
    .fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
  const form = page.getByRole("form", { name: "Confirm your email" });
  await form.waitFor();
  await assert.doesNotReject(async () => {
    for (let i = 0; i < 50 && !sent.some((m) => m.to === email); i++)
      await page.waitForTimeout(100);
  });
  const code = /\b(\d{6})\b/.exec(
    sent.filter((m) => m.to === email).at(-1)!.text,
  )![1]!;
  await form.getByLabel("Code").fill(code);
  await form.getByRole("button", { name: "Continue" }).click();
}

/** What a page asked of the visit and the try screen: with visits off,
 * nothing. Vite serves each module at its own path. */
function visitTraffic(page: Page) {
  const asked: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (
      path.startsWith("/api/v1/visit") ||
      /features\/try\/TryScreen/.test(path)
    )
      asked.push(path);
  });
  return asked;
}

/** The learner the keep made, and what it holds. */
async function keptLearner(email: string) {
  const { rows } = await db.query(
    `SELECT l.id,l.adult,l.visit_start,l.free_online_used,
       (SELECT count(*)::int FROM amp_attempts a WHERE a.learner_id=l.id) AS answers
     FROM amp_learners l JOIN amp_auth_users u ON l.account_id='amp|'||u.id
     WHERE u.email=$1 AND l.deleted_at IS NULL`,
    [email],
  );
  assert.equal(rows.length, 1, `${email}: one learner`);
  return rows[0];
}

let browser: Browser | undefined;
let stop = await serve(port, true);
try {
  browser = await chromium.launch({ headless: true });
  const context = (
    width: number,
    extra: Parameters<Browser["newContext"]>[0] = {},
  ) =>
    browser!.newContext({
      viewport: width < 600 ? { width, height: 844 } : { width, height: 900 },
      ...extra,
    });

  // Email code, on a phone.
  {
    const ctx = await context(390);
    const page = await ctx.newPage();
    const events = recordEvents(page);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await visit(page, "3rd to 5th grade", { returning: true, screens: true });
    await page.getByRole("button", { name: "Create a free account" }).click();
    await page.waitForURL(`${origin}/sign-up`);
    // Sign-up says what the account keeps, not "Try AMP free" again.
    await page.getByRole("heading", { name: "Keep your result" }).waitFor();
    await page
      .locator("[data-keep-signup]")
      .getByText("A free account keeps these 8 answers and this level")
      .waitFor();
    assert.equal(await page.locator("[data-free-parent-signup]").count(), 0);
    await shot(page, "sign-up");
    const email = `try-email-${Date.now()}@example.com`;
    await signUpByEmail(page, email);
    await page.waitForURL(`${origin}/start/keep`);
    await page.getByRole("heading", { name: "Who answered these?" }).waitFor();
    await shot(page, "keep");
    await page.getByRole("radio", { name: "I did" }).click();
    await page.getByRole("radio", { name: "Adult" }).click();
    await shot(page, "keep-myself");
    await page.getByRole("button", { name: "Keep these answers" }).click();
    await page.locator(".problem-stage .question").waitFor();
    const learner = await keptLearner(email);
    assert.deepEqual(
      {
        adult: learner.adult,
        start: learner.visit_start,
        used: learner.free_online_used,
        answers: learner.answers,
      },
      { adult: true, start: "3-5", used: 8, answers: 8 },
    );
    assert.equal(
      await page.evaluate(() => localStorage.getItem("amp.visit.v1")),
      null,
      "kept: the browser holds the visit no longer",
    );
    // The keep's event leaves with the next batch (lib/analytics.ts flushes
    // a couple of seconds after an event), after practice has painted.
    for (let i = 0; i < 100 && !events.includes("visit_carried"); i++)
      await page.waitForTimeout(100);
    for (const event of [
      "try_click",
      "visit_start",
      "visit_answer",
      "visit_resume",
      "visit_result_view",
      "visit_keep_click",
      "visit_carried",
    ])
      assert.ok(events.includes(event), `email: ${event} sent`);
    assert.deepEqual(errors, [], "email: no page errors");
    await ctx.close();
  }

  // A virtual passkey, at desktop width, kept for a child.
  {
    const ctx = await context(1280);
    const page = await ctx.newPage();
    const cdp = await (ctx as BrowserContext).newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    await visit(page, "Not sure", { returning: true, screens: true });
    await page.getByRole("button", { name: "Create a free account" }).click();
    await page.waitForURL(`${origin}/sign-up`);
    const email = `try-passkey-${Date.now()}@example.com`;
    await page.getByLabel("Email").fill(email);
    await page
      .getByRole("button", { name: "Create account with a passkey" })
      .click();
    await page.waitForURL(`${origin}/start/keep`);
    await page.getByRole("heading", { name: "Who answered these?" }).waitFor();
    await shot(page, "keep");
    await page.getByRole("radio", { name: "A child" }).click();
    await page.getByRole("button", { name: "Birth year" }).click();
    const year = String(new Date().getFullYear() - 9);
    await page.getByRole("option", { name: year }).click();
    await page.getByLabel("Name (optional)").fill("Robin");
    await shot(page, "keep-child");
    await page.getByRole("button", { name: "Keep these answers" }).click();
    // The child's practice opens on this device, at their next problem.
    await page.locator(".problem-stage .question").waitFor();
    const learner = await keptLearner(email);
    assert.deepEqual(
      {
        adult: learner.adult,
        start: learner.visit_start,
        used: learner.free_online_used,
        answers: learner.answers,
      },
      { adult: false, start: "not-sure", used: 8, answers: 8 },
    );
    await ctx.close();
  }

  // Global Privacy Control: the visit works; no event leaves the browser.
  {
    const ctx = await context(390, { extraHTTPHeaders: { "Sec-GPC": "1" } });
    // On the instance, as verify-engagement-ui.ts does: the prototype's
    // own property can't be redefined where the browser ships GPC.
    await ctx.addInitScript(() =>
      Object.defineProperty(navigator, "globalPrivacyControl", {
        value: true,
      }),
    );
    const page = await ctx.newPage();
    const events = recordEvents(page);
    await visit(page, "Algebra 1");
    assert.equal(
      await page.evaluate(
        () =>
          (navigator as Navigator & { globalPrivacyControl?: boolean })
            .globalPrivacyControl,
      ),
      true,
      "GPC is on in this browser",
    );
    assert.deepEqual(
      events.filter((event) => event.startsWith("visit_")),
      [],
      "GPC: no visit event sent",
    );
    await ctx.close();
  }

  // Three answers given while visits were on, still in this browser as the
  // switch goes off.
  const partWay = await context(390);
  const held = await partWay.newPage();
  {
    trackVisitProblems(held);
    await held.goto(`${origin}/`);
    await held.getByRole("button", { name: "Try it free" }).first().click();
    await held.waitForURL(`${origin}/try-it`);
    await held.getByRole("option", { name: "6th to 8th grade" }).click();
    await held.locator(".problem-stage .question").waitFor();
    for (let answered = 0; answered < 3;) {
      answered = await answerVisit(held, answered !== 1);
      if (answered < 3) await next(held);
    }
  }

  // Visits off (production's default): Try it free is the free account first.
  await stop();
  stop = await serve(port, false);
  for (const width of [390, 1280]) {
    const ctx = await context(width);
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const asked = visitTraffic(page);
    const events = recordEvents(page);
    await page.goto(`${origin}/`);
    const tryFree = page.getByRole("button", { name: "Try it free" }).first();
    await tryFree.waitFor();
    await shot(page, "off-pitch");
    await tryFree.click();
    await page.waitForURL(`${origin}/sign-up`);
    await page.getByLabel("Email", { exact: true }).waitFor();
    // With no visit held, sign-up is the free offer as before 2026-12-05.
    await page.getByRole("heading", { name: "Try AMP free" }).waitFor();
    assert.equal(await page.locator("[data-keep-signup]").count(), 0);
    assert.deepEqual(
      await page
        .getByText(/unavailable|went wrong|try again/i)
        .filter({ visible: true })
        .allInnerTexts(),
      [],
      "off: nothing to read",
    );
    await shot(page, "off-sign-up");
    const email = `try-off-${width}-${Date.now()}@example.com`;
    await signUpByEmail(page, email);
    await page.waitForURL(`${origin}/start`);
    await page
      .getByRole("heading", { name: "What brings you to AMP?" })
      .waitFor();
    await shot(page, "off-start");
    await page.getByRole("link", { name: /^I’m learning for myself/ }).click();
    await page.waitForURL(/\/start\/myself$/);
    await page.getByRole("radio", { name: "Adult", exact: true }).click();
    await page.getByRole("button", { name: "Start practicing" }).click();
    await page.waitForURL(/\/practice/);
    await page.locator(".problem-stage .question").waitFor();
    await shot(page, "off-first-problem");
    assert.deepEqual(asked, [], "off: no visit request, no try screen");
    // One press, one `visit_unavailable`: the pitch's idle preload of
    // `/try-it` records nothing.
    for (let i = 0; i < 50 && !events.includes("visit_unavailable"); i++)
      await page.waitForTimeout(100);
    assert.equal(
      events.filter((event) => event === "visit_unavailable").length,
      1,
      `off: one visit_unavailable (${events.join(",")})`,
    );
    assert.deepEqual(errors, [], "off: no page errors");
    await ctx.close();
  }

  // `/try-it` itself (the open library's Try it free, an older link): sign-up
  // before anything paints, with no try screen on the way.
  {
    const ctx = await context(390);
    const page = await ctx.newPage();
    const asked = visitTraffic(page);
    await page.goto(`${origin}/try-it`);
    await page.waitForURL(`${origin}/sign-up`);
    await page.getByRole("heading", { name: "Try AMP free" }).waitFor();
    assert.deepEqual(asked, [], "/try-it off: no visit request, no try screen");
    assert.match(
      String(
        await page.evaluate(() => sessionStorage.getItem("amp.sign-up-entry")),
      ),
      /pitch-try/,
      "/try-it off: sign-up learns why",
    );
    await ctx.close();
  }

  // The visit part-way when the switch went off: on to sign-up, and the new
  // account keeps its three answers.
  {
    const page = held;
    await page.goto(`${origin}/`);
    const resume = page.getByRole("button", {
      name: "Pick up where you left off",
    });
    await resume.first().click();
    await page.waitForURL(`${origin}/sign-up`);
    const email = `try-part-way-${Date.now()}@example.com`;
    await signUpByEmail(page, email);
    await page.waitForURL(`${origin}/start/keep`);
    await page.getByRole("heading", { name: "Who answered these?" }).waitFor();
    await page.getByRole("radio", { name: "I did" }).click();
    await page.getByRole("radio", { name: "Adult" }).click();
    await page.getByRole("button", { name: "Keep these answers" }).click();
    await page.locator(".problem-stage .question").waitFor();
    const learner = await keptLearner(email);
    assert.deepEqual(
      {
        start: learner.visit_start,
        used: learner.free_online_used,
        answers: learner.answers,
      },
      { start: "6-8", used: 3, answers: 3 },
    );
    await partWay.close();
  }
  console.log(
    "Try it free: email, passkey and GPC (visits on); off and part-way (visits off) pass.",
  );
} finally {
  await browser?.close();
  await stop();
  await repository.close();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
}
