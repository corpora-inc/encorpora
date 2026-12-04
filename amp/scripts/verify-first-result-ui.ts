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
 * frame. A child's has one action beside Keep going, "Show a grown-up", and
 * no price; it turns to the grown-up view (title, what AMP does, the levels
 * with grades above the fold, the workbook, the plan with the offers'
 * price, Keep practicing in reach): See plans on the parent's device handed
 * over, where plans are and "Send me a link" on the child's own sign-in,
 * "Send a link" otherwise (a share sheet for under-13, the panel's Copy and
 * Open email for the others), and nothing reaches AMP.
 *
 * Then the checkpoints after it (learning/checkpoints.ts), at 390, 768 and 1280:
 * an adult's own at 20, 30 and 90 (their lines, the workbook, the plan's one
 * line and price from the offers, Keep practicing); a child's at 20, 30 and
 * 90 on the parent's device, ending in See plans to the pay sheet in the
 * parent's session, and at 30 on their own sign-in, each with its grown-up
 * view; and an Arizona ESA parent's Today card at 20, 30 and 90 (the
 * program's invoice, no scholarship line; Not now holds until the next
 * checkpoint). The child's and the adult's views fit a phone held upright
 * without scrolling.
 *
 * Then the rows (--parts rows): a parent's Today, their child's page and
 * /me, at every width, with no control within a spacing step of a line, and
 * Today's first-workbook Download in one column with the rows' Practice.
 *
 * Run with AMP_TEST_DATABASE_URL, optional --widths, --themes, --personas,
 * --parts, --port, --shots <dir> (screenshots at 390 and 1280; the grown-up view also at 768),
 * --grown-up-shots <dir>. Synthetic accounts only. */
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
import {
  probe,
  resetRecord,
  settle,
  shellRecord,
  shiftRecorder,
} from "./app-shell-probe";
import {
  GROWN_UP_MAIL,
  GROWN_UP_SHARE,
  GROWN_UP_TEXT,
} from "../src/web/features/level/grown-up-message";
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
const PERSONAS = [
  "adult",
  "handed",
  "own-device",
  "under-13",
  "class",
] as const;
type Persona = (typeof PERSONAS)[number];
const webPort = Number(argument("--port") ?? 4490);
const widths = (argument("--widths") ?? "320,390,768,1280")
  .split(",")
  .map(Number);
const themes = (argument("--themes") ?? "light,dark").split(",") as (
  "light" | "dark"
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
await schools.issueLicense({
  orgId: district.id,
  seats: 500,
  endsAt: yearAhead,
});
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

/** A browser with a share sheet ("sheet": one that records what it was
 * given and closes as shared) or without one ("none", the default, so no
 * engine's own sheet ever opens under test). */
type ShareMode = "sheet" | "none";
async function newContext(
  browser: Browser,
  width: number,
  theme: "light" | "dark",
  share: ShareMode = "none",
): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: { width, height: width < 720 ? 844 : 900 },
    colorScheme: theme,
    timezoneId: "America/Chicago",
    acceptDownloads: true,
  });
  await context.addInitScript(shiftRecorder);
  await context.addInitScript((mode: ShareMode) => {
    const proto = Navigator.prototype as unknown as Record<string, unknown>;
    delete proto.share;
    delete proto.canShare;
    if (mode !== "sheet") return;
    const given: unknown[] = [];
    (window as unknown as { __shared: unknown[] }).__shared = given;
    Object.defineProperty(Navigator.prototype, "share", {
      configurable: true,
      value: (data: unknown) => {
        given.push(data);
        return Promise.resolve();
      },
    });
  }, share);
  // "Copy" on a child's result, read back from the clipboard.
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin,
  });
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
  // The accounts server limits sign-ups from one address: a long run meets
  // "Too many attempts", which asks for a minute's wait, then goes on.
  for (let attempt = 0; ; attempt++) {
    await page.getByRole("button", { name: "Create account" }).click();
    const limited = page.getByText("Too many attempts");
    const outcome = await Promise.race([
      page.waitForURL(/\/account\/ready|\/try|\/start|\/school/).then(
        () => "in" as const,
        () => "stuck" as const,
      ),
      limited.waitFor().then(
        () => "limited" as const,
        () => "stuck" as const,
      ),
    ]);
    if (outcome === "in") break;
    if (outcome === "stuck")
      throw new Error(`sign-up didn't finish: ${page.url()}`);
    if (attempt === 3) throw new Error("sign-up stayed limited");
    await page.waitForTimeout(61_000);
  }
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
  share: ShareMode = "none",
) => {
  const { token } = await schools.issueStudentSession({
    personId,
    mode: "personal",
  });
  const context = await newContext(browser, width, theme, share);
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
  const { account, token } = await signUp(
    parent,
    `parent-${randomUUID().slice(0, 8)}@first.example`,
  );
  const made = await repository.create(account, undefined, birthYear);
  // Named as the design personas' child is (design-personas.ts), so the
  // shots read as the founder's review sees them.
  const renamed = await parent
    .context()
    .request.post(`${origin}/api/v1/family/learners/${made.id}/rename`, {
      headers: { authorization: `Bearer ${token}` },
      data: { name: "Wren" },
    });
  if (!renamed.ok()) throw new Error(`rename: ${await renamed.text()}`);
  const child = { ...made, name: "Wren" };
  await openHome(parent, origin);
  await parent.waitForURL(/\/family\/[0-9a-f-]{36}$/);
  await todayTitle(parent);
  const personId = (
    await db.query("SELECT id FROM amp_people WHERE learner_id=$1", [child.id])
  ).rows[0].id as string;
  if (own) await context!.close();
  return { child, personId, account, token };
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
  const { cls, shifts } = await shellRecord(page);
  check(`${label} CLS`, cls <= 0.01, { cls, shifts: shifts.slice(-6) });
}
const shoot = (width: number) => width === 390 || width === 1280;
/** The grown-up view's shots: a tablet's too, where the sheet is at the side. */
const shootGrownUp = (width: number) => shoot(width) || width === 768;
async function shot(page: Page, name: string) {
  await settle(page, 400);
  await page.screenshot({ path: `${shots}/${name}.png` });
}
const dialog = (page: Page) => page.getByRole("dialog");

/**
 * "Send a link" in the grown-up view (features/level/SendLink.tsx): with a
 * share sheet, it opens with the fixed message and AMP's home page and says
 * nothing after; without one, a panel in the view with the message, Copy
 * (the exact text, then "Copied." in the button's own size) and Open email
 * (a draft with no address). Nothing reaches AMP: no request carries the
 * message, and nothing is posted, not even an event (a child's result sheet
 * is a student's session, which sends none).
 */
async function sendLink(
  page: Page,
  label: string,
  name: "Send a link" | "Send me a link",
  mode: ShareMode,
  screenshot: string | null,
) {
  const send = dialog(page).getByRole("button", { name, exact: true });
  check(`${label} ${name} is there`, await send.isVisible());
  const posted: string[] = [];
  const listen = (request: import("playwright").Request) => {
    const body = request.postData() ?? "";
    if (body.includes("picks every next problem") || body.includes("@"))
      posted.push(`${request.method()} ${request.url()} carries the message`);
    else if (request.method() !== "GET")
      posted.push(`${request.method()} ${request.url()}`);
  };
  page.on("request", listen);
  await resetRecord(page);
  if (mode === "sheet") {
    await send.click();
    await settle(page, 300);
    const given = await page.evaluate(
      () => (window as unknown as { __shared: unknown[] }).__shared,
    );
    check(
      `${label} the share sheet gets the message and the home page`,
      JSON.stringify(given) === JSON.stringify([GROWN_UP_SHARE]),
      given,
    );
    check(
      `${label} nothing said after the sheet`,
      (await dialog(page).locator("[data-send-panel]").count()) === 0 &&
        !/\bsent\b|copied/i.test(await dialog(page).innerText()),
      await dialog(page).innerText(),
    );
  } else {
    check(
      `${label} ${name} folds a panel`,
      (await send.getAttribute("aria-expanded")) === "false",
    );
    await send.click();
    const panel = dialog(page).locator("[data-send-panel]");
    await panel.waitFor();
    check(
      `${label} the panel's message, exactly`,
      (await panel.locator("[data-send-message]").innerText()).trim() ===
        GROWN_UP_TEXT,
      await panel.locator("[data-send-message]").innerText(),
    );
    const mail = panel.locator("[data-send-mail]");
    check(
      `${label} Open email is a draft with no address`,
      (await mail.innerText()).trim() === "Open email" &&
        (await mail.getAttribute("href")) === GROWN_UP_MAIL,
      await mail.getAttribute("href"),
    );
    await settle(page, 400);
    check(`${label} the panel is in view`, await panel.isVisible());
    const copy = panel.locator("[data-send-copy]");
    const box = async () => {
      const [a, b] = [await copy.boundingBox(), await mail.boundingBox()];
      return JSON.stringify([a, b]);
    };
    const before = await box();
    await copy.click();
    await copy.locator("[data-shown]", { hasText: "Copied." }).waitFor();
    check(
      `${label} Copy copies the exact text`,
      (await page.evaluate(() => navigator.clipboard.readText())) ===
        GROWN_UP_TEXT,
      await page.evaluate(() => navigator.clipboard.readText()),
    );
    check(`${label} Copied. moves nothing`, (await box()) === before, [
      before,
      await box(),
    ]);
    check(
      `${label} never says sent`,
      !/\bsent\b/i.test(await dialog(page).innerText()),
      await dialog(page).innerText(),
    );
    check(
      `${label} panel: nothing to type`,
      (await panel.locator("input, textarea, select").count()) === 0,
    );
    await measured(page, `${label} send panel`);
  }
  if (screenshot) await page.screenshot({ path: screenshot });
  // Long enough for any batch the page would send.
  await settle(page, 2500);
  check(`${label} send: nothing posted`, posted.length === 0, posted);
  page.off("request", listen);
}

const priceShown = /\$\s?\d|\ba\s(month|year)\b/i;
const pitch: Record<number, RegExp> = {
  20: /workbooks don’t run out/,
  30: /come back for review, so they stay learned/,
  90: /free problems left\./,
};
const grownUpShots = argument("--grown-up-shots") ?? `${shots}/grown-up-view`;
await mkdir(grownUpShots, { recursive: true });

/** The grown-up view's foot bar ends at the sheet body's bottom edge: the
 * body's foot padding is the bar's own, and nothing blank sits below it,
 * short content or long, scrolled or not. */
async function footHeld(page: Page, label: string, state: string) {
  const foot = await page.evaluate(() => {
    const bar = document
      .querySelector("[data-grown-up-view] [data-keep-going]")!
      .parentElement!.getBoundingClientRect();
    let scroller = document.querySelector<HTMLElement>(
      "[data-grown-up-view]",
    )!.parentElement!;
    while (!/auto|scroll/.test(getComputedStyle(scroller).overflowY))
      scroller = scroller.parentElement!;
    return {
      bar: Math.round(bar.bottom * 10) / 10,
      sheet: Math.round(scroller.getBoundingClientRect().bottom * 10) / 10,
    };
  });
  check(
    `${label} grown-up ${state}: the bar at the sheet's foot`,
    Math.abs(foot.bar - foot.sheet) <= 1,
    foot,
  );
}
/** The levels fill their rows: each area's level reaches the sheet body's
 * right padding, whatever the screen (a side sheet is as narrow as a phone). */
async function chartFills(page: Page, label: string) {
  const chart = await page.evaluate(() => {
    const view = document.querySelector<HTMLElement>("[data-grown-up-view]")!;
    let scroller = view.parentElement!;
    while (!/auto|scroll/.test(getComputedStyle(scroller).overflowY))
      scroller = scroller.parentElement!;
    const box = scroller.getBoundingClientRect();
    const edge =
      box.right - parseFloat(getComputedStyle(scroller).paddingRight);
    const levels = [...view.querySelectorAll("[data-area] [role=img]")].map(
      (el) => el.getBoundingClientRect().right,
    );
    return { edge, right: Math.max(...levels), lowest: Math.min(...levels) };
  });
  check(
    `${label} grown-up: the levels fill each row to the sheet's padding`,
    chart.edge - chart.right <= 1 && chart.edge - chart.lowest <= 1,
    chart,
  );
}

/**
 * The grown-up view of a family's child's sheet (FirstResult.tsx
 * `GrownUpView`), turned by "Show a grown-up": the title with the child's
 * name, one sentence on what AMP does, the levels by area with grades above
 * the fold on a phone, what moved (a checkpoint's), the workbook, the plan
 * with the offers' price, Keep practicing always in reach, and the way to
 * plans on this device: See plans on the parent's device handed over
 * (`take-back`), where plans are and Send me a link on the child's own
 * sign-in (`link`). Nothing moves as it turns.
 */
async function grownUpView(
  page: Page,
  label: string,
  {
    name,
    offer,
    at,
    share,
    screenshot,
  }: {
    name: string;
    offer: "take-back" | "link";
    at?: number;
    share: ShareMode;
    screenshot: string | null;
  },
) {
  const child = dialog(page);
  check(
    `${label} child's view: no price`,
    !priceShown.test(await child.innerText()),
    await child.innerText(),
  );
  check(
    `${label} child's view: one action beside the primary`,
    JSON.stringify(
      await child
        .locator("[data-first-result] button, [data-checkpoint] button")
        .allInnerTexts(),
    ) ===
      JSON.stringify([
        at === undefined ? "Keep going" : "Keep practicing",
        "Show a grown-up",
      ]),
    await child.locator("button").allInnerTexts(),
  );
  await resetRecord(page);
  await page.getByRole("button", { name: "Show a grown-up" }).click();
  const view = dialog(page).locator("[data-grown-up-view]");
  await view.waitFor();
  await view.locator("[data-area]").first().waitFor();
  await view.locator("[data-ask-offer]:not([aria-busy])").waitFor();
  if (at !== undefined)
    await view
      .locator("[data-progress-lines] li:not([aria-hidden])")
      .first()
      .waitFor();
  await view
    .locator("[data-first-workbook] p")
    .filter({ hasText: /\d+ problems · about \d+ min/ })
    .waitFor();
  const title = (await dialog(page).locator("h2").first().innerText()).trim();
  check(`${label} grown-up title`, title === `${name}’s math so far`, title);
  check(
    `${label} grown-up: what AMP does, in one sentence`,
    (await view.locator("[data-grown-up-about]").innerText()).trim() ===
      `AMP finds ${name}’s level in each part of math and picks every next problem from it.`,
  );
  check(
    `${label} grown-up: five areas with grades`,
    (await view.locator("[data-area]").count()) === 5 &&
      /Gr \d|\bK\b|Alg/.test(await view.innerText()),
  );
  const plan = view.locator(`[data-grown-up-plan="${offer}"]`);
  const planText = (await plan.innerText()).replaceAll(" ", " ");
  check(
    `${label} grown-up: the plan's line and the offers' bare price`,
    (at === undefined
      ? new RegExp(`Keep ${name} going with a plan\\.`)
      : pitch[at]!
    ).test(planText) &&
      /\$123\.45 a year or \$12\.34 a month\./.test(planText) &&
      !/Unlimited practice/.test(planText),
    planText,
  );
  if (offer === "take-back")
    check(
      `${label} grown-up: See plans; Send a link at the foot`,
      (await plan.getByRole("button", { name: "See plans" }).isVisible()) &&
        (await view
          .getByRole("button", { name: "Send a link", exact: true })
          .count()) === 1 &&
        (await view.getByRole("button", { name: "Send me a link" }).count()) ===
          0,
    );
  else
    check(
      `${label} grown-up: no pay button on the child's own sign-in; where plans are, and Send me a link at the foot`,
      (await view.getByRole("button", { name: "See plans" }).count()) === 0 &&
        (await view.getByRole("link", { name: "See plans" }).count()) === 0 &&
        /Plans are on your own AMP page at amp\.corpora\.inc\./.test(
          planText,
        ) &&
        (await view
          .locator("[data-keep-going] ~ [data-send-link]")
          .getByText("Send me a link")
          .count()) === 1 &&
        (await view
          .getByRole("button", { name: "Send a link", exact: true })
          .count()) === 0,
      planText,
    );
  check(
    `${label} grown-up: nothing to type`,
    (await view.locator("input, textarea, select").count()) === 0,
  );
  // Above the fold on a phone: the title, the sentence and the levels; and
  // Keep practicing is always in reach.
  const keep = view.locator("[data-keep-going]");
  const fold = await page.evaluate(() => {
    const bar = document
      .querySelector("[data-grown-up-view] [data-keep-going]")!
      .parentElement!.getBoundingClientRect();
    const areas = [
      ...document.querySelectorAll("[data-grown-up-view] [data-area]"),
    ];
    const lastArea = areas[areas.length - 1]!.getBoundingClientRect();
    return {
      barTop: bar.top,
      barBottom: bar.bottom,
      levels: lastArea.bottom,
      height: innerHeight,
    };
  });
  check(
    `${label} grown-up: the levels above the fold, Keep practicing in view`,
    fold.levels <= fold.barTop + 1 &&
      fold.barBottom <= fold.height + 1 &&
      (await keep.isVisible()),
    fold,
  );
  await measured(page, `${label} grown-up`);
  await chartFills(page, label);
  await footHeld(page, label, "at its top");
  if (screenshot) await page.screenshot({ path: screenshot });
  // Scrolled to its end: the plan and the foot, measured and shot again.
  const scrolled = await page.evaluate(() => {
    const body = [
      ...document.querySelectorAll<HTMLElement>("[role=dialog] *"),
    ].find(
      (el) =>
        el.scrollHeight > el.clientHeight + 1 &&
        /auto|scroll/.test(getComputedStyle(el).overflowY),
    );
    if (!body) return false;
    body.scrollTop = body.scrollHeight;
    return true;
  });
  if (scrolled) {
    await measured(page, `${label} grown-up, at its end`);
    await footHeld(page, label, "at its end");
    if (screenshot)
      await page.screenshot({ path: screenshot.replace(/\.png$/, "-end.png") });
  }
  await sendLink(
    page,
    `${label} grown-up`,
    offer === "link" ? "Send me a link" : "Send a link",
    share,
    null,
  );
  await footHeld(page, label, "after Send a link");
}

/** See plans on a parent's device in the child's hands: the device goes back
 * to the parent and paying opens over the child's page. */
async function seePlans(
  page: Page,
  label: string,
  family: string,
  childId: string,
) {
  await dialog(page).getByRole("button", { name: "See plans" }).click();
  await page.waitForURL(new RegExp(`/family/${family}/kids/${childId}/pay$`));
  await page.locator("[data-pay]").waitFor();
  check(
    `${label} See plans: the pay sheet, in the parent's session`,
    (await page.evaluate(() => sessionStorage.getItem("amp.student"))) === null,
    page.url(),
  );
}

/**
 * The finish of a screen's rows (a family's Today, a child's page, /me): no
 * control within a spacing step (8 px, `--space-2`) of a divider or a card's
 * edge, above, below or beside it; and on Today, the first workbook's
 * Download and each learner row's action are one column: the same right
 * edge, width and height.
 */
async function rowsFinish(page: Page, label: string) {
  await settle(page, 400);
  const faults = await page.evaluate(() => {
    const STEP = 8;
    const main = document.querySelector("main") ?? document.body;
    const controls = [
      ...main.querySelectorAll<HTMLElement>("button, a[href], [role=button]"),
    ].filter((control) => {
      const box = control.getBoundingClientRect();
      const style = getComputedStyle(control);
      const clear = (color: string) =>
        /rgba\(.*,\s*0\)$|transparent/.test(color);
      // A control with a box of its own (a fill or an outline): a text link
      // or a quiet button has no edge to touch a line with.
      const boxed =
        !clear(style.backgroundColor) ||
        (parseFloat(style.borderTopWidth) > 0 && !clear(style.borderTopColor));
      return (
        boxed &&
        control.checkVisibility({ contentVisibilityAuto: true }) &&
        box.height >= 36 &&
        box.width > 0 &&
        style.visibility !== "hidden"
      );
    });
    const lines: {
      el: Element;
      x1: number;
      x2: number;
      y1: number;
      y2: number;
      side: string;
    }[] = [];
    const seen = (color: string) => !/rgba\(.*,\s*0\)$|transparent/.test(color);
    for (const el of main.querySelectorAll("*")) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const edge = (side: "Top" | "Bottom" | "Left" | "Right") =>
        parseFloat(style[`border${side}Width`]) > 0 &&
        style[`border${side}Style`] !== "none" &&
        seen(style[`border${side}Color`]);
      if (edge("Top"))
        lines.push({
          el,
          x1: box.left,
          x2: box.right,
          y1: box.top,
          y2: box.top,
          side: "top",
        });
      if (edge("Bottom"))
        lines.push({
          el,
          x1: box.left,
          x2: box.right,
          y1: box.bottom,
          y2: box.bottom,
          side: "bottom",
        });
      if (edge("Left"))
        lines.push({
          el,
          x1: box.left,
          x2: box.left,
          y1: box.top,
          y2: box.bottom,
          side: "left",
        });
      if (edge("Right"))
        lines.push({
          el,
          x1: box.right,
          x2: box.right,
          y1: box.top,
          y2: box.bottom,
          side: "right",
        });
    }
    const name = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : ""} "${(el.textContent ?? "").trim().slice(0, 24)}"`;
    const out: string[] = [];
    for (const control of controls) {
      const box = control.getBoundingClientRect();
      for (const line of lines) {
        if (
          line.el === control ||
          control.contains(line.el) ||
          (line.el.contains(control) &&
            line.el.getBoundingClientRect().width === box.width &&
            line.el.getBoundingClientRect().height === box.height)
        )
          continue;
        // A control's own group (a segmented row of buttons) frames it on purpose.
        if (
          line.el.matches(
            "[role=tablist], [role=radiogroup], [role=group], fieldset, input, select, textarea, button, a[href]",
          )
        )
          continue;
        let gap: number | null = null;
        if (line.y1 === line.y2) {
          if (line.x2 <= box.left || line.x1 >= box.right) continue;
          const y = line.y1;
          gap =
            y <= box.top ? box.top - y : y >= box.bottom ? y - box.bottom : 0;
        } else {
          if (line.y2 <= box.top || line.y1 >= box.bottom) continue;
          const x = line.x1;
          gap =
            x <= box.left ? box.left - x : x >= box.right ? x - box.right : 0;
        }
        if (gap < STEP - 0.5)
          out.push(
            `${name(control)} ${gap.toFixed(1)}px from the ${line.side} line of ${name(line.el)}`,
          );
      }
    }
    // One column: Download and each learner row's action.
    const align: string[] = [];
    for (const list of document.querySelectorAll("[data-family-kids]")) {
      const download = list.querySelector("[data-first-workbook] button");
      if (!download) continue;
      const d = download.getBoundingClientRect();
      for (const action of list.querySelectorAll(
        "[data-learner-row] > :last-child :is(a, button)",
      )) {
        const a = action.getBoundingClientRect();
        if (
          Math.abs(a.right - d.right) > 0.5 ||
          Math.abs(a.width - d.width) > 0.5 ||
          Math.abs(a.height - d.height) > 0.5
        )
          align.push(
            `Download ${d.width.toFixed(1)}x${d.height.toFixed(1)} right ${d.right.toFixed(1)} vs ${name(action)} ${a.width.toFixed(1)}x${a.height.toFixed(1)} right ${a.right.toFixed(1)}`,
          );
      }
    }
    return { touching: [...new Set(out)], align };
  });
  check(
    `${label} no control on a line`,
    faults.touching.length === 0,
    faults.touching.slice(0, 6),
  );
  check(
    `${label} Download and Practice in one column`,
    faults.align.length === 0,
    faults.align,
  );
}

/** A parent's Today and their child's page with the first workbook (a
 * child past the first result, no workbook yet), and the adult's own record:
 * their rows' finish, at every width. */
async function rows(browser: Browser, width: number, theme: "light" | "dark") {
  const context = await newContext(browser, width, theme);
  await offersOn(context);
  const page = await context.newPage();
  last.page = page;
  page.setDefaultTimeout(30_000);
  const {
    child,
    personId,
    token: parentToken,
  } = await family(browser, 2016, page);
  const { token } = await schools.issueStudentSession({
    personId,
    mode: "shared",
  });
  await seed(token, child.id, 9);
  // The parent's own practice, for the "You" row and /me.
  await api(parentToken, "/me/practice", {
    birthYear: 1985,
    timezone: "America/Chicago",
  }).catch((error: unknown) => console.warn("own practice", error));
  const label = `rows ${width} ${theme}`;
  await page.reload();
  await todayTitle(page);
  const kids = page
    .locator("[data-family-kids]")
    .filter({ visible: true })
    .first();
  await kids
    .locator("[data-first-workbook] p")
    .filter({ hasText: /\d+ problems · about \d+ min/ })
    .waitFor();
  await rowsFinish(page, `${label} Today`);
  await measured(page, `${label} Today`);
  if (shoot(width)) {
    await page.screenshot({
      path: `${grownUpShots}/today-rows-${width}-${theme}.png`,
      fullPage: true,
    });
  }
  await page.goto(`${origin}${new URL(page.url()).pathname}/kids/${child.id}`);
  await page.locator(`[data-child-page="${child.id}"]`).waitFor();
  await page
    .locator("[data-first-workbook] p")
    .filter({ hasText: /\d+ problems · about \d+ min/ })
    .waitFor();
  await rowsFinish(page, `${label} child's page`);
  await measured(page, `${label} child's page`);
  if (shoot(width))
    await page.screenshot({
      path: `${grownUpShots}/child-page-${width}-${theme}.png`,
      fullPage: true,
    });
  await page.goto(`${origin}/me`);
  await page.locator("main").first().waitFor();
  await settle(page, 1500);
  await rowsFinish(page, `${label} /me`);
  if (shoot(width))
    await page.screenshot({ path: `${grownUpShots}/me-${width}-${theme}.png` });
  await context.close();
}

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
    // A child alone on their own device has a share sheet; the 13-year-old
    // and the handed device have none (the panel).
    const signedIn = await studentContext(
      browser,
      width,
      theme,
      personId,
      persona === "under-13" ? "sheet" : "none",
    );
    context = signedIn.context;
    page = await context.newPage();
    trackPracticeProblems(page);
    await seed(signedIn.token, learnerId, 6);
    await page.goto(`${origin}/practice/${learnerId}`);
  }
  page.setDefaultTimeout(30_000);
  last.page = page;
  await offersOn(context);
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
      (await page
        .locator("[data-level-dots]")
        .getAttribute("data-level-dots")) === "7",
      await finding.innerText(),
    );
    check(
      `${label} 7th: a miss is never judged`,
      (await finding.innerText()).trim() ===
        "Every answer helps find your level",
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
      (await page
        .locator("[data-level-dots]")
        .getAttribute("data-level-dots")) === "8",
    );
  const before = await page
    .locator("[data-problem-id]")
    .first()
    .getAttribute("data-problem-id");
  await page.locator(".next-action").click();
  if (persona === "class") {
    await page.waitForFunction(
      (id) =>
        document
          .querySelector("[data-problem-id]")
          ?.getAttribute("data-problem-id") !== id,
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
    (await page
      .locator("[data-problem-id]")
      .first()
      .getAttribute("data-problem-id")) !== before,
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
      !/\bGr \d|Grade \d|Algebra|Precalc|\bK\b/.test(
        await result.innerText(),
      ) && (await result.locator("[data-area]").count()) === 0,
      await result.innerText(),
    );
    check(
      `${label} nothing to type`,
      (await dialog(page).locator("input, textarea, select").count()) === 0,
    );
  }
  await measured(page, `${label} result`);
  if (shoot(width)) await shot(page, `${persona}-result-${width}-${theme}`);
  if (adult)
    check(
      `${label} an adult's result: no grown-up view, no link`,
      (await dialog(page)
        .locator("[data-show-grown-up], [data-send-link]")
        .count()) === 0,
    );

  // A reload keeps it open (history state); Back closes it.
  if (width === 1280 && theme === "light") {
    await page.reload();
    await result.waitFor();
    check(`${label} a reload keeps it`, (await dialog(page).count()) === 1);
  }
  if (!adult) {
    if (shootGrownUp(width))
      await page.screenshot({
        path: `${grownUpShots}/child-${persona}-first-result-${width}-${theme}.png`,
      });
    await grownUpView(page, label, {
      name,
      offer: persona === "handed" ? "take-back" : "link",
      share: persona === "under-13" ? "sheet" : "none",
      screenshot: shootGrownUp(width)
        ? `${grownUpShots}/grown-up-${persona}-first-result-${width}-${theme}.png`
        : null,
    });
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
  await page
    .getByRole("button", { name: adult ? "Keep going" : "Keep practicing" })
    .click();
  await dialog(page).waitFor({ state: "detached" });
  await page.locator("[data-problem-id]").first().waitFor();
  check(
    `${label} Keep going is the next problem`,
    (await page
      .locator("[data-problem-id]")
      .first()
      .getAttribute("data-problem-id")) !== before,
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
async function parentCard(
  browser: Browser,
  width: number,
  theme: "light" | "dark",
) {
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

/* The checkpoints (learning/checkpoints.ts). */
const checkpointWidths = (argument("--checkpoint-widths") ?? "390,768,1280")
  .split(",")
  .map(Number);
const checkpointShots = argument("--checkpoint-shots") ?? shots;
await mkdir(checkpointShots, { recursive: true });
/** Which journeys run: `--parts first-result,checkpoints,rows` (all, by
 * default). */
const parts = new Set(
  (argument("--parts") ?? "first-result,checkpoints,rows").split(","),
);

/** The plans' prices and the Arizona ESA invoice offer, as the server would
 * sell them: amounts no screen could have written in (only offers carry
 * them). */
async function offersOn(context: BrowserContext) {
  const offer = (interval: "year" | "month", amountMinor: number) => ({
    id: interval.repeat(64).slice(0, 64),
    mode: "test",
    currency: "USD",
    amountMinor,
    formattedAmount: "fixture",
    interval,
    learnerCount: 1,
  });
  await context.route("**/api/v1/billing/prices", (route) =>
    route.fulfill({
      json: {
        available: true,
        offers: [offer("year", 12_345), offer("month", 1_234)],
      },
    }),
  );
  await context.route("**/api/v1/funding/invoice-offers", (route) =>
    route.fulfill({
      json: {
        offers: [
          {
            id: "az-annual",
            revision: "r1",
            programId: "az-esa",
            programName: "Arizona Empowerment Scholarship Account",
            productTitle: "AMP, one year",
            totalMinor: 43_210,
            currency: "USD",
            instructions: "",
            termMonths: 12,
            jurisdiction: "AZ",
            productDescription: "",
            taxMinor: 0,
            destinationUrl: "https://example.com/",
            merchant: { supportEmail: "billing@example.com" },
          },
        ],
      },
    }),
  );
}
/** The funnel events this page sent, as the collector receives them. */
function sentEvents(page: Page) {
  const events: { event: string; props?: Record<string, unknown> }[] = [];
  page.on("request", (request) => {
    if (!request.url().endsWith("/api/v1/events")) return;
    try {
      events.push(...(request.postDataJSON()?.events ?? []));
    } catch {
      // Not a batch.
    }
  });
  return events;
}
/** A checkpoint's sheet fits a phone held upright: nothing in it scrolls. */
async function fits(page: Page, label: string) {
  const scrolled = await dialog(page).evaluate((root) =>
    [root, ...root.querySelectorAll<HTMLElement>("*")]
      .filter(
        (node) =>
          node.scrollHeight > node.clientHeight + 2 &&
          /auto|scroll/.test(getComputedStyle(node).overflowY),
      )
      .map(
        (node) => `${node.className} ${node.scrollHeight}/${node.clientHeight}`,
      ),
  );
  check(`${label} fits without scrolling`, scrolled.length === 0, scrolled);
}
/** Answer once through the screen and press Next: the checkpoint at `at`
 * opens over the next problem. */
async function reach(page: Page, at: number, label: string) {
  await page.locator("[data-problem-id]").first().waitFor();
  await answerOne(page, true);
  const before = await page
    .locator("[data-problem-id]")
    .first()
    .getAttribute("data-problem-id");
  await page.locator(".next-action").click();
  const sheet = page.locator(`[data-checkpoint][data-at="${at}"]`);
  await sheet.waitFor();
  await sheet
    .locator("[data-progress-lines] li:not([aria-hidden])")
    .first()
    .waitFor();
  check(
    `${label} the next problem is behind it`,
    (await page
      .locator("[data-problem-id]")
      .first()
      .getAttribute("data-problem-id")) !== before,
  );
  check(
    `${label} the address carries nothing`,
    !page.url().includes("?"),
    page.url(),
  );
  const lines = await sheet.locator("[data-progress-lines] li").allInnerTexts();
  check(
    `${label} one or two lines`,
    lines.length >= 1 && lines.length <= 2,
    lines,
  );
  return { sheet, lines, before };
}
async function keepPracticing(
  page: Page,
  label: string,
  before: string | null,
) {
  await page.getByRole("button", { name: "Keep practicing" }).click();
  await dialog(page).waitFor({ state: "detached" });
  check(
    `${label} Keep practicing is the next problem`,
    (await page
      .locator("[data-problem-id]")
      .first()
      .getAttribute("data-problem-id")) !== before,
  );
}

async function adultCheckpoints(
  browser: Browser,
  width: number,
  theme: "light" | "dark",
) {
  const context = await newContext(browser, width, theme);
  await offersOn(context);
  const page = await context.newPage();
  last.page = page;
  page.setDefaultTimeout(30_000);
  trackPracticeProblems(page);
  const events = sentEvents(page);
  const { token } = await signUp(
    page,
    `adult-cp-${randomUUID().slice(0, 8)}@first.example`,
  );
  const learnerId = (
    await api(token, "/me/practice", {
      birthYear: 1988,
      timezone: "America/Chicago",
    })
  ).learnerId as string;
  let used = 0;
  for (const at of [20, 30, 90]) {
    const label = `adult checkpoint ${at} ${width} ${theme}`;
    await seed(token, learnerId, at - 1 - used);
    used = at;
    await page.goto(`${origin}/practice/${learnerId}`);
    const { sheet, lines, before } = await reach(page, at, label);
    const title = (await dialog(page).locator("h2").first().innerText()).trim();
    check(`${label} title`, title === `${at} problems done.`, title);
    check(
      `${label} lines are the adult's`,
      lines.every((l) => /^You |more problems done/.test(l)),
      lines,
    );
    const ask = sheet.locator(`[data-ask="${at}"]`);
    await ask.locator("[data-ask-offer]:not([aria-busy])").waitFor();
    check(
      `${label} its one line`,
      pitch[at]!.test(await ask.innerText()),
      await ask.innerText(),
    );
    check(
      `${label} the price is the offers', bare`,
      /\$12\.34\sa\smonth, or \$123\.45\sa\syear\./.test(
        await ask.locator("[data-ask-offer]").innerText(),
      ) && !/Unlimited practice/.test(await ask.innerText()),
      await ask.innerText(),
    );
    check(
      `${label} Keep practicing leads`,
      (
        await sheet.locator("[data-keep-going]").getAttribute("class")
      )?.includes("primary") === true &&
        !(
          await ask.locator("[data-ask-plans]").getAttribute("class")
        )?.includes("primary"),
    );
    if (at === 90) {
      check(
        `${label} the scholarship line writes to us`,
        (await ask.locator("a[href^='mailto:']").count()) === 1,
      );
    }
    if (at % 20 === 0) {
      await sheet.locator("[data-first-workbook]").waitFor();
      await sheet
        .locator("[data-first-workbook] p")
        .filter({ hasText: /\d+ problems · about \d+ min/ })
        .waitFor();
    } else {
      check(
        `${label} the free workbooks left`,
        /^\d free workbooks? left to print\.$/.test(
          await sheet.locator("[data-workbooks-left]").innerText(),
        ),
      );
    }
    if (width < 720) await fits(page, label);
    await measured(page, label);
    await settle(page, 400);
    await page.screenshot({
      path: `${checkpointShots}/adult-${at}-${width}-${theme}.png`,
    });
    if (at === 20 && width === 1280 && theme === "light") {
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        sheet.getByRole("button", { name: "Download" }).click(),
      ]);
      check(
        `${label} the workbook downloads`,
        /\.(pdf|html)$/.test(download.suggestedFilename()),
      );
    }
    await keepPracticing(page, label, before);
  }
  await settle(page, 2500);
  for (const at of [20, 30, 90]) {
    check(
      `adult ${width} ${theme} checkpoint_view at ${at}`,
      events.some(
        (e) =>
          e.event === "checkpoint_view" &&
          e.props?.at === at &&
          e.props?.for === "adult",
      ),
      events.map((e) => e.event),
    );
    check(
      `adult ${width} ${theme} ask_view at ${at}`,
      events.some(
        (e) => e.event === "ask_view" && e.props?.moment === String(at),
      ),
    );
  }
  check(
    `adult ${width} ${theme} keep going recorded`,
    events.filter((e) => e.event === "checkpoint_keep_going").length === 3,
  );
  await context.close();
}

/** A family's child's checkpoints: on the parent's device handed to them
 * (`handed`, at 20, 30 and 90, See plans at the last) or on their own
 * sign-in (`own`, at 30): the child's view, then the grown-up view. */
async function childCheckpoints(
  browser: Browser,
  width: number,
  theme: "light" | "dark",
  mode: "handed" | "own",
) {
  let context: BrowserContext;
  let page: Page;
  let token: string;
  let child: { id: string; name: string };
  let familyId = "";
  if (mode === "handed") {
    context = await newContext(browser, width, theme);
    page = await context.newPage();
    const made = await family(browser, 2017, page);
    child = made.child;
    familyId = /\/family\/([0-9a-f-]{36})/.exec(page.url())![1]!;
    token = (
      await schools.issueStudentSession({
        personId: made.personId,
        mode: "shared",
      })
    ).token;
  } else {
    const made = await family(browser, 2017);
    child = made.child;
    const signedIn = await studentContext(browser, width, theme, made.personId);
    context = signedIn.context;
    token = signedIn.token;
    page = await context.newPage();
  }
  await offersOn(context);
  last.page = page;
  page.setDefaultTimeout(30_000);
  trackPracticeProblems(page);
  const points = mode === "handed" ? [20, 30, 90] : [30];
  let used = 0;
  let opened = false;
  for (const at of points) {
    const label = `child ${mode} checkpoint ${at} ${width} ${theme}`;
    await seed(token, child.id, at - 1 - used);
    used = at;
    if (!opened && mode === "handed") {
      await page
        .getByRole("button", { name: `Practice with ${child.name}` })
        .click();
      await page.waitForURL(/\/practice/);
    } else if (!opened) await page.goto(`${origin}/practice/${child.id}`);
    else await page.reload();
    opened = true;
    const { sheet, lines, before } = await reach(page, at, label);
    const title = (await dialog(page).locator("h2").first().innerText()).trim();
    check(`${label} title`, title === `${at} problems done.`, title);
    check(
      `${label} no grade, no price, no ask, no workbook`,
      !/\bGr \d|Grade \d|\bK\b/.test(lines.join(" ")) &&
        !priceShown.test(await dialog(page).innerText()) &&
        (await dialog(page).locator("[data-ask]").count()) === 0 &&
        (await sheet
          .locator("[data-first-workbook], [data-workbooks-left]")
          .count()) === 0,
      await dialog(page).innerText(),
    );
    check(
      `${label} nothing to type`,
      (await dialog(page).locator("input, textarea, select").count()) === 0,
    );
    if (width < 720) await fits(page, label);
    await measured(page, label);
    const shotOf = (view: string) =>
      at === 30 || mode === "handed"
        ? `${at === 30 ? grownUpShots : checkpointShots}/${view}-${mode}-checkpoint-${at}-${width}-${theme}.png`
        : null;
    const childShot = shotOf("child");
    if (childShot) await page.screenshot({ path: childShot });
    await grownUpView(page, label, {
      name: child.name,
      offer: mode === "handed" ? "take-back" : "link",
      at,
      share: "none",
      screenshot: shotOf("grown-up"),
    });
    if (mode === "handed" && at === points[points.length - 1]) {
      await seePlans(page, label, familyId, child.id);
      break;
    }
    await keepPracticing(page, label, before);
  }
  await context.close();
}

/** An Arizona ESA parent: Today's card for the child's latest checkpoint. */
async function programParent(
  browser: Browser,
  width: number,
  theme: "light" | "dark",
) {
  const context = await newContext(browser, width, theme);
  await offersOn(context);
  const page = await context.newPage();
  last.page = page;
  page.setDefaultTimeout(30_000);
  const events = sentEvents(page);
  const { child, personId, account } = await family(browser, 2016, page);
  await db.query(
    "INSERT INTO amp_account_programs(account_id,program,source) VALUES($1,'az-esa','account') ON CONFLICT (account_id) DO UPDATE SET program='az-esa',source='account'",
    [account],
  );
  const { token } = await schools.issueStudentSession({
    personId,
    mode: "shared",
  });
  let used = 0;
  for (const at of [20, 30, 40, 90]) {
    const label = `ESA parent ${at} ${width} ${theme}`;
    await seed(token, child.id, at - used);
    used = at;
    await page.reload();
    await todayTitle(page);
    const card = page.locator(`[data-ask="${at}"]`);
    await card.waitFor();
    // The card lays out whole from its first frame: its price, program and
    // progress were read before it showed, so it never grows.
    const first = (await card.boundingBox())?.height;
    check(
      `${label} whole from its first frame`,
      (await card.locator("[aria-busy], .amp-skeleton").count()) === 0,
    );
    await settle(page, 1200);
    check(
      `${label} never grows`,
      (await card.boundingBox())?.height === first,
      [first, (await card.boundingBox())?.height],
    );
    // Today's own late parts (its first-workbook card) are Today's; from
    // here, nothing moves.
    await resetRecord(page);
    const text = await card.innerText();
    check(
      `${label} what moved, about the child`,
      new RegExp(`^${child.name} |more problems done`).test(
        await card.locator("[data-ask-progress]").innerText(),
      ),
      text,
    );
    check(
      `${label} the program's invoice, never approval`,
      /\$432\.10\sa\syear, paid from your Arizona ESA by invoice\./.test(
        text,
      ) && !/approved|covered/i.test(text),
      text,
    );
    if (at === 90)
      check(
        `${label} no scholarship line`,
        !/Cost in the way/.test(text),
        text,
      );
    else if (at !== 40)
      check(`${label} its one line`, pitch[at]!.test(text), text);
    await card.scrollIntoViewIfNeeded();
    await measured(page, label);
    if (at !== 40)
      await page.screenshot({
        path: `${checkpointShots}/esa-parent-${at}-${width}-${theme}.png`,
      });
    if (at === 30) {
      // Not now: aside until the next checkpoint, across a reload.
      await card.getByRole("button", { name: "Not now" }).click();
      await card.waitFor({ state: "detached" });
      await page.reload();
      await todayTitle(page);
      await settle(page, 800);
      check(
        `${label} Not now holds`,
        (await page.locator("[data-ask]").count()) === 0,
      );
    }
  }
  await settle(page, 2500);
  check(
    `ESA parent ${width} ${theme} ask_dismiss at 30`,
    events.some((e) => e.event === "ask_dismiss" && e.props?.moment === "30"),
    events.map((e) => e.event),
  );
  await context.close();
}

let browser: Browser | undefined;
try {
  browser = await chromium.launch();
  if (parts.has("first-result"))
    for (const width of widths)
      for (const theme of themes) {
        for (const persona of personas)
          await journey(browser, persona, width, theme);
        await parentCard(browser, width, theme);
      }
  if (parts.has("checkpoints"))
    for (const width of checkpointWidths)
      for (const theme of themes) {
        await adultCheckpoints(browser, width, theme);
        await childCheckpoints(browser, width, theme, "handed");
        await childCheckpoints(browser, width, theme, "own");
        await programParent(browser, width, theme);
      }
  if (parts.has("rows"))
    for (const width of widths)
      for (const theme of themes) await rows(browser, width, theme);
} catch (error) {
  await last.page?.screenshot({ path: `${shots}/stuck.png` }).catch(() => {});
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
  console.log(
    `Dots deferred on a compact answer surface: ${deferred.join("; ")}`,
  );
if (failures.length) {
  for (const failure of failures.slice(0, 80)) console.error(failure);
  process.exit(1);
}
console.log("First result and checkpoint browser journeys passed.");
process.exit(0);
