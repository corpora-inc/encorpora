/** Answering before an account (docs/parent-signup.md), in a real browser on
 * the real accounts, family, learning and visit APIs:
 *
 *   email      Try it free → "Where should practice start?" → three answers
 *              (the first a warm-up) → back to the pitch, which offers to
 *              pick up → the other five → the result (pathways with no grade
 *              names, a free account and the study) → sign-up with an email
 *              code → "Who answered these?" → "I did" → practice, with the
 *              eight answers kept.
 *   passkey    the same at desktop width with a virtual authenticator, kept
 *              as "A child", who practices on this device.
 *   study      the result's "Join the study" at desktop width: the study's
 *              application, sign-up with a passkey (which says the answers
 *              come too), sharing, "Who answered these?" → "A child": the
 *              eight answers kept, the study's access and enrolment theirs.
 *              At phone width, the study's first screen from the result.
 *   tablet     768 x 1024: the result, its offers side by side, its sign-up.
 *   explain    at 320, 390, 768 and 1280 px, light and dark: Explain after an
 *              answer says live AI comes with signing in, moves nothing, and
 *              leads to sign-up with the answer still held.
 *   gpc        Global Privacy Control on: the visit works, no event is sent.
 *   off        a server with no visit keys: Try it free is sign-up, with
 *              nothing to read.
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
import { researchConsent } from "../src/research/join-terms";
import { registerResearchJoinRoutes } from "../src/research/join-routes";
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
import { shellRecord, shiftRecorder } from "./app-shell-probe";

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
/** The API and the web app on `port`, with visits on or off. */
async function serve(webPort: number, visits: boolean) {
  const app = buildApp({
    repository,
    authenticate,
    development: false,
    publicUrl: origin,
    workbookRenderer: renderer,
  });
  await registerAccountRoutes(app, accounts, authenticate);
  const families = await registerFamilyRoutes(app, { pool: db, authenticate });
  // No merchant here: the pitch reads that plainly, as a server without one.
  await registerUnavailableBilling(app, authenticate);
  await registerSchoolRoutes(app, {
    pool: db,
    authenticate,
    services: { secret, origin, learning: repository, renderer },
  });
  // No mail: the company mailbox's notice is not part of this walk.
  await registerResearchJoinRoutes(app, {
    pool: db,
    families,
    authenticate,
    origin,
  });
  await registerVisitRoutes(app, {
    keys: visits ? visitKeys({}, secret) : null,
    repository,
    pool: db,
    authenticate,
    aiHelp: true,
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
/** Funnel events this page sent: their names, and each with its props. */
function recordEvents(page: Page) {
  const events: string[] = [];
  const sentWith: { event: string; props?: Record<string, unknown> }[] = [];
  page.on("request", (request) => {
    if (
      !request.url().endsWith("/api/v1/events") ||
      request.method() !== "POST"
    )
      return;
    try {
      for (const event of request.postDataJSON()?.events ?? []) {
        events.push(event.event);
        sentWith.push({ event: event.event, props: event.props });
      }
    } catch (error) {
      console.warn("An event batch wasn't read", error);
    }
  });
  return Object.assign(events, { sentWith });
}
/** Waits for the analytics batch that carries `event` to leave. */
async function sentEvent(
  page: Page,
  events: ReturnType<typeof recordEvents>,
  event: string,
) {
  for (let i = 0; i < 100 && !events.includes(event); i++)
    await page.waitForTimeout(100);
  return events.sentWith.filter((entry) => entry.event === event);
}

/** Grade names a visit never shows (its start's own tiles aside). */
const GRADE_WORDS =
  /\b(Gr|Grade|Grades|Kindergarten|Alg|Algebra [12]|Precalc(ulus)?|level)\b|\b\d+(st|nd|rd|th)\b/i;
async function noGradeWords(page: Page, selector: string, label: string) {
  const text = await page.locator(selector).innerText();
  const found = GRADE_WORDS.exec(text);
  assert.equal(found, null, `${label}: shows "${found?.[0]}" in ${text}`);
}

/** The visit itself, from the pitch to its result. */
async function visit(
  page: Page,
  start: string,
  options: { returning?: boolean; screens?: boolean } = {},
) {
  trackVisitProblems(page);
  await page.addInitScript(shiftRecorder);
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
      // The first answers are a warm-up; then the visit finds where
      // practice starts. It never names a level or a grade.
      const finding = page.locator("[data-finding-level]");
      if (await finding.count()) {
        const words = await finding.innerText();
        assert.match(
          words,
          answered <= 3
            ? /^Warm-up$/
            : /^(Finding where practice starts|Every answer helps find the start)$/,
          `answer ${answered}: ${words}`,
        );
        assert.doesNotMatch(words, /level|grade/i);
      }
      if (answered === 1 && options.screens) await shot(page, "warm-up");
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
  // Next after the eighth: the result, which arrives without moving
  // anything already painted.
  const shifted = (await shellRecord(page)).cls;
  await next(page);
  await page
    .getByRole("heading", { name: "Your starting point is set." })
    .waitFor();
  await page.locator("[data-visit-pathways]").waitFor();
  await page
    .getByRole("heading", { name: "Keep this starting point" })
    .waitFor();
  await page.getByRole("heading", { name: "Or join the AMP study" }).waitFor();
  // Five pathways; the warm-up's eight answers head them, the right ones
  // checked (every answer but the 2nd, 5th and 8th was right).
  assert.equal(await page.locator("[data-pathway]").count(), 5);
  assert.equal(await page.locator("[data-answer-trail] i").count(), 8);
  assert.equal(
    await page.locator("[data-answer-trail]").getAttribute("data-answer-trail"),
    "5",
  );
  assert.ok(
    (await page.locator("[data-pathway] li[data-right]").count()) > 0,
    "a right answer's skill is checked on its pathway",
  );
  // The result is a starting point, never a grade.
  await noGradeWords(page, "[data-visit-result]", "result");
  await settleArrival(page);
  const cls = (await shellRecord(page)).cls - shifted;
  assert.ok(cls <= 0.01, `result: layout shift ${cls.toFixed(4)}`);
  if (options.screens) await shot(page, "result");
  // Nothing was written anywhere by eight answers and a result.
  assert.deepEqual(await rowCounts(), before, "a visit writes nothing");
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

  // Explain before an account.
  for (const width of [320, 390, 768, 1280])
    for (const colorScheme of ["light", "dark"] as const) {
      const ctx = await context(width, { colorScheme });
      const page = await ctx.newPage();
      const events = recordEvents(page);
      trackVisitProblems(page);
      await page.addInitScript(shiftRecorder);
      await page.goto(`${origin}/try-it`);
      await page.getByRole("option", { name: "3rd to 5th grade" }).click();
      await page.locator(".problem-stage .question").waitFor();
      assert.equal(
        await page.getByRole("button", { name: "Explain" }).count(),
        0,
        "not before an answer",
      );
      await answerVisit(page, false);
      await settleArrival(page);
      const name = (part: string) =>
        `${shots}/explain-${part}-${width}-${colorScheme}.png`;
      await page.screenshot({ path: name("answer") });
      const shifted = (await shellRecord(page)).cls;
      await page.getByRole("button", { name: "Explain" }).click();
      const wall = page.getByRole("dialog", { name: "Sign in for live AI" });
      await wall.getByText("Why is mine wrong?").waitFor();
      const signUp = wall.getByRole("button", {
        name: "Create a free account",
      });
      for (const button of [
        signUp,
        wall.getByRole("button", { name: "Sign in", exact: true }),
      ]) {
        const box = (await button.boundingBox())!;
        assert.ok(box.height >= 44, `${width}: target ${box.height}px`);
        assert.ok(
          box.y >= 0 && box.y + box.height <= page.viewportSize()!.height,
          `${width}: a way on is out of view`,
        );
      }
      // A short panel, never the whole screen.
      assert.ok(
        (await wall.boundingBox())!.height < page.viewportSize()!.height * 0.6,
        `${width}: the panel is too tall`,
      );
      await settleArrival(page);
      await noOverflow(page, `explain ${width}`);
      const cls = (await shellRecord(page)).cls - shifted;
      assert.ok(cls <= 0.01, `explain ${width}: shift ${cls.toFixed(4)}`);
      await page.screenshot({ path: name("wall") });
      // Closing it goes back to the answer.
      await wall.getByRole("button", { name: "Close panel" }).click();
      await page.locator(".next-action").waitFor();
      await page.getByRole("button", { name: "Explain" }).click();
      await signUp.click();
      await page.waitForURL(`${origin}/sign-up`);
      assert.deepEqual(
        (await sentEvent(page, events, "visit_keep_click")).map((e) => e.props),
        [{ to: "account", from: "explain" }],
      );
      assert.equal(
        await page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("amp.visit.v1")!).entries.length,
        ),
        1,
        "the answer is still held for the new account",
      );
      await ctx.close();
    }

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
    // Sign-up says what the account keeps, not "Try AMP free" again: the
    // answers as the result showed them, the list, and the study.
    await page
      .getByRole("heading", { name: "Keep your starting point" })
      .waitFor();
    const pitch = page.locator("[data-keep-signup]");
    await pitch.getByText("Starting point set").waitFor();
    await pitch.getByRole("img", { name: "8 answers, 5 right" }).waitFor();
    await pitch.getByText("These 8 answers, kept").waitFor();
    await pitch.getByText("Practice picks up right here").waitFor();
    await pitch
      .getByRole("link", { name: "Or join the AMP study: full AMP, free" })
      .waitFor();
    assert.equal(await page.locator("[data-free-parent-signup]").count(), 0);
    await shot(page, "sign-up");
    const email = `try-email-${Date.now()}@example.com`;
    await page.getByLabel("Email").fill(email);
    const password = page.getByLabel("Password", { exact: true });
    if (!(await password.count()))
      await page
        .getByRole("button", { name: "Use a password instead" })
        .click();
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
    assert.deepEqual(
      (await sentEvent(page, events, "visit_keep_click")).map((e) => e.props),
      [{ to: "account" }],
      "email: the account was the way chosen",
    );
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
    await page
      .getByRole("heading", { name: "Keep your starting point" })
      .waitFor();
    await shot(page, "sign-up");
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

  // A tablet (768 x 1024): the result's offers side by side, and its sign-up.
  {
    const ctx = await context(768, { viewport: { width: 768, height: 1024 } });
    const page = await ctx.newPage();
    await visit(page, "3rd to 5th grade", { screens: true });
    const offers = await page
      .locator("[data-visit-offer]")
      .evaluateAll((cards) =>
        cards.map((card) => card.getBoundingClientRect().top),
      );
    assert.equal(offers.length, 2);
    assert.ok(
      Math.abs(offers[0]! - offers[1]!) < 1,
      "tablet: offers side by side",
    );
    await page.getByRole("button", { name: "Create a free account" }).click();
    await page.waitForURL(`${origin}/sign-up`);
    await page
      .getByRole("heading", { name: "Keep your starting point" })
      .waitFor();
    await shot(page, "sign-up");
    await ctx.close();
  }

  // The study, at phone width: its first screen from the result.
  {
    const ctx = await context(390);
    const page = await ctx.newPage();
    await visit(page, "6th to 8th grade");
    await shot(page, "result-study");
    await page.getByRole("button", { name: "Join the study" }).click();
    await page.waitForURL(`${origin}/research/pilot`);
    await page.getByRole("heading", { name: "Apply to join" }).waitFor();
    await shot(page, "study");
    await ctx.close();
  }

  // The study, at desktop width, with a passkey: the answers come too.
  {
    const ctx = await context(1280);
    const page = await ctx.newPage();
    const events = recordEvents(page);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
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
    await visit(page, "3rd to 5th grade");
    await page.getByRole("button", { name: "Join the study" }).click();
    await page.waitForURL(`${origin}/research/pilot`);
    await page.getByRole("heading", { name: "Apply to join" }).waitFor();
    await shot(page, "study");
    const card = page.locator("[data-join-step=apply]");
    await card.getByRole("radio", { name: "Parent", exact: true }).click();
    await card.getByLabel("How many children").fill("1");
    await card.getByRole("button", { name: "3–5" }).click();
    for (const [label, option] of [
      ["Where they learn math", "At home (including ESA families)"],
      ["State", "Arizona"],
    ] as const) {
      await page.getByRole("button", { name: label, exact: true }).click();
      await page
        .getByRole("listbox")
        .getByRole("option", { name: option, exact: true })
        .click();
    }
    await card.getByRole("button", { name: "Continue", exact: true }).click();
    await page.waitForURL(
      (address) =>
        address.pathname === "/sign-up" &&
        address.searchParams.get("return") === "research",
    );
    // The study's sign-up says the visit's answers come along.
    await page
      .locator("[data-research-signup]")
      .getByText(
        "Joining the study continues right after this. Your 8 answers come too.",
      )
      .waitFor();
    await shot(page, "study-sign-up");
    const email = `try-study-${Date.now()}@example.com`;
    await page.getByLabel("Email").fill(email);
    await page
      .getByRole("button", { name: "Create account with a passkey" })
      .click();
    await page.waitForURL((address) => address.pathname === "/research/pilot");
    await page
      .getByRole("heading", { name: researchConsent.heading })
      .waitFor();
    await page.getByRole("checkbox", { name: researchConsent.agree }).check();
    await page.getByRole("button", { name: researchConsent.action }).click();
    // Joined: the answers first, as any new account that answered keeps them.
    await page.waitForURL(`${origin}/start/keep`);
    await page.getByRole("heading", { name: "Who answered these?" }).waitFor();
    await shot(page, "study-keep");
    await page.getByRole("radio", { name: "A child" }).click();
    await page.getByRole("button", { name: "Birth year" }).click();
    await page
      .getByRole("option", { name: String(new Date().getFullYear() - 9) })
      .click();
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
      // Study access covers them: the answers spend no free allowance.
      { adult: false, start: "3-5", used: 0, answers: 8 },
    );
    // The study's choice, its access and the kept learner's enrolment.
    const account = (
      await db.query(
        "SELECT 'amp|'||id AS account FROM amp_auth_users WHERE email=$1",
        [email],
      )
    ).rows[0].account as string;
    const study = (
      await db.query(
        `SELECT
           (SELECT count(*)::int FROM amp_research_consents
             WHERE study='rr3' AND account_id=$1 AND withdrawn_at IS NULL) AS sharing,
           (SELECT count(*)::int FROM amp_access_gifts
             WHERE account_id=$1 AND source='research') AS gifts,
           (SELECT count(*)::int FROM amp_research_participants p
             JOIN amp_learners l ON l.id=p.learner_id
             WHERE p.study='rr3' AND l.account_id=$1 AND p.withdrawn_at IS NULL) AS enrolled`,
        [account],
      )
    ).rows[0];
    assert.deepEqual(study, { sharing: 1, gifts: 1, enrolled: 1 });
    assert.equal(
      await page.evaluate(() => localStorage.getItem("amp.visit.v1")),
      null,
      "study: kept, the browser holds the visit no longer",
    );
    assert.deepEqual(
      (await sentEvent(page, events, "visit_keep_click")).map((e) => e.props),
      [{ to: "study" }],
      "study: the study was the way chosen",
    );
    assert.ok(
      (await sentEvent(page, events, "visit_carried")).length === 1,
      "study: visit_carried sent",
    );
    assert.deepEqual(errors, [], "study: no page errors");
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

  // No visit keys on this server: Try it free is sign-up, and says nothing.
  await stop();
  stop = await serve(port, false);
  {
    const ctx = await context(390);
    const page = await ctx.newPage();
    await page.goto(`${origin}/`);
    await page.getByRole("button", { name: "Try it free" }).first().click();
    await page.waitForURL(`${origin}/sign-up`);
    await page.getByLabel("Email").waitFor();
    // With no visit held, sign-up is the free offer as before.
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
    await ctx.close();
  }
  console.log(
    "Answering before an account: email, passkey, study, GPC and off pass.",
  );
} finally {
  await browser?.close();
  await stop();
  await repository.close();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
}
