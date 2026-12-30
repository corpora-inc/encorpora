/**
 * Joining the AMP study in a real browser, on the real accounts, family,
 * learning and research APIs and a real database (docs/research-join.md).
 * Everyone here is synthetic; nothing is mailed.
 *
 *   1. A parent, signed out, at /research/pilot: the application, the
 *      existing sign-up (which says joining continues after it), back to the
 *      sharing step with its box unticked and its button waiting, Join the
 *      study, the kids step, and the child's first problem, answered. The
 *      database then holds the choice with its words' version, the study
 *      access gift, the child's enrolment and the first answer. Account,
 *      Privacy shows Research study; Stop sharing says free study access
 *      ends too, stops it, ends the child's study grant within minutes (an
 *      answer in flight still counts) and offers the way back.
 *   2. A learner who says they are 13 to 17: the page sends them to a
 *      parent and offers no way on. On the way, the answers given as a
 *      parent are kept through the change of role, and an educator is asked
 *      about their students.
 *   3. An adult learner, signed out: the application, sign-up, sharing,
 *      their birth year, their first problem.
 *   4. A parent when every place is taken: the application, sign-up and
 *      sharing as before; Join the study answers in the card, "All 1,000
 *      places are taken", with Open AMP as its one action. The database
 *      holds no choice and no access for them, and their application,
 *      waiting. Open AMP leads to the account's own AMP: for a new account,
 *      where it starts.
 *
 * What taking part means, under the card, says how a place is kept.
 *
 * Keeping a place (journey 1, before Privacy): the place rule's own job
 * tells the quiet account, then lapses it; the home's card and Account,
 * Privacy say "held until <day>", then "lapsed on <day>" with Take your place
 * back, which gives the place back with nothing agreed again.
 *
 * The application asks one thing at a time: "I am" alone, then the
 * questions that answer needs opening under it, with nothing above them
 * moving, and Continue waiting faintly until every required answer is in.
 *
 * Chromium at 390 and 1280. Screenshots of each step go to --shots
 * (default artifacts/research-join).
 *
 *     AMP_TEST_DATABASE_URL=... npx tsx scripts/verify-research-join-ui.ts [--port 4520] [--shots dir] [--widths 390,1280]
 */
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import pg from "pg";
import { chromium as rawChromium, type Browser, type Page } from "playwright";
import { createServer } from "vite";
import { secureChromium } from "../browser-security.mjs";
import { registerAnalyticsRoutes } from "../src/analytics/routes";
import { registerFamilyRoutes } from "../src/family/routes";
import { dataUse, effectiveAt } from "../src/policy/data-use";
import { registerParentFollowupRoutes } from "../src/parent-followup/routes";
import { STUDY_PLACES, researchConsent } from "../src/research/join-terms";
import { pilotPage } from "../src/research/report";
import { registerResearchJoinRoutes } from "../src/research/join-routes";
import { runPipelineCommand } from "../src/acquisition/pipeline";
import { STUDY_PLACE_TEMPLATES } from "../src/parent-followup/contracts";
import { runStudyPlaces } from "../src/parent-followup/study-place/run";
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
import { probe, settle, shellRecord, shiftRecorder } from "./app-shell-probe";
import { migrate } from "./migrate";
import { assertTestDatabaseTarget } from "./test-database-preflight";
import { fieldButton, returnToParent } from "./ui-controls";
import { answerOne, trackPracticeProblems } from "./ui-practice-answer";

const chromium = secureChromium(rawChromium);
const argument = (name: string) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};
const webPort = Number(argument("--port") ?? 4520);
const apiPort = webPort + 1;
const origin = `http://127.0.0.1:${webPort}`;
const shots = argument("--shots") ?? "artifacts/research-join";
const widths = (argument("--widths") ?? "390,1280").split(",").map(Number);
await mkdir(shots, { recursive: true });

const url = process.env.AMP_TEST_DATABASE_URL;
if (!url) throw new Error("AMP_TEST_DATABASE_URL is required");
assertTestDatabaseTarget(url);
const schema = `amp_join_ui_${randomUUID().replaceAll("-", "")}`;
const admin = new pg.Pool({ connectionString: url, max: 1 });
await admin.query(`CREATE SCHEMA ${schema}`);
const scoped = new URL(url);
scoped.searchParams.set("options", `-c search_path=${schema}`);
await migrate(scoped.href);

const repository = new PostgresRepository(scoped.href, { development: false });
const db = repository.pool;
const accounts = await createAccounts(
  db,
  accountsConfiguration({
    AMP_ACCOUNTS_URL: origin,
    // A fresh secret each run: nothing here outlives the process.
    AMP_ACCOUNTS_SECRET: randomBytes(32).toString("hex"),
    NODE_ENV: "development",
    // Sign-ups are recorded, as in production; no mail job runs here.
    AMP_PARENT_FOLLOWUP: "enabled",
  } as unknown as NodeJS.ProcessEnv),
);
const authenticate = refuseStudentTokens(accountsAuth(accounts));
const info = console.info.bind(console);
console.info = (...args: unknown[]) => {
  if (!String(args[0] ?? "").startsWith("[accounts]")) info(...args);
};
const app = buildApp({ repository, authenticate, publicUrl: origin });
await registerAccountRoutes(app, accounts, authenticate);
const families = await registerFamilyRoutes(app, { pool: db, authenticate });
await registerSchoolRoutes(app, {
  pool: db,
  authenticate,
  services: { secret: accounts.config.secret, origin },
});
await registerAnalyticsRoutes(app, { pool: db, authenticate });
await registerParentFollowupRoutes(app, {
  pool: db,
  origin,
  authenticate,
  enabled: true,
});
// No mail: the company mailbox's notice is not part of this walk.
await registerResearchJoinRoutes(app, {
  pool: db,
  families,
  authenticate,
  origin,
});
// The place rule's three mails, read and approved, as they must be before
// the job tells or lapses anyone.
for (const templateVersion of Object.values(STUDY_PLACE_TEMPLATES))
  await runPipelineCommand(db, {
    action: "approve-template",
    templateVersion,
    reference: "synthetic approval for the walk",
  });
await app.listen({ host: "127.0.0.1", port: apiPort });
const vite = await createServer({
  cacheDir:
    process.env.AMP_VITE_CACHE_DIR ?? "node_modules/.vite-research-join",
  server: {
    hmr: false,
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    proxy: { "/api": `http://127.0.0.1:${apiPort}` },
  },
});
await vite.listen();

const failures: string[] = [];
const check = (label: string, ok: boolean, detail: unknown = "") => {
  if (!ok) failures.push(`${label}: ${JSON.stringify(detail).slice(0, 400)}`);
};
const PASSWORD = "synthetic long fixture passphrase";

async function newPage(browser: Browser, width: number) {
  const context = await browser.newContext({
    viewport: { width, height: width < 720 ? 844 : 900 },
    timezoneId: "America/Phoenix",
  });
  await context.addInitScript(shiftRecorder);
  const page = await context.newPage();
  page.on("pageerror", (error) =>
    failures.push(`page error at ${page.url()}: ${error.message}`),
  );
  page.on("console", (message) => {
    if (message.type() === "error")
      console.error(`[browser] ${message.text().slice(0, 300)}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 500)
      failures.push(
        `${response.status()} from ${new URL(response.url()).pathname}`,
      );
  });
  return page;
}

/** Nothing spills, nothing overlaps, every target is big enough, and the
 * page did not move under the reader. */
async function measured(page: Page, label: string) {
  await settle(page, 300);
  const geometry = await probe(page);
  check(`${label} overflow`, geometry.overflow === 0, geometry.overflow);
  check(
    `${label} targets`,
    geometry.smallTargets.length === 0,
    geometry.smallTargets,
  );
  check(`${label} overlaps`, geometry.overlaps.length === 0, geometry.overlaps);
  const { cls, shifts } = await shellRecord(page);
  check(`${label} CLS`, cls <= 0.01, { cls, shifts: shifts.slice(-6) });
}
async function shot(page: Page, name: string, full = false) {
  await settle(page, 400);
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: full });
}

/** A premium select (ui/Select): its button, then the option. */
async function pick(page: Page, label: string, option: string) {
  await fieldButton(page, label).click();
  await page
    .getByRole("listbox")
    .getByRole("option", { name: option, exact: true })
    .click();
}

/** The search ad's labels (analytics/campaign-names.ts `research-search`). */
const AD = "utm_campaign=research-search&utm_source=google&utm_medium=cpc";

async function application(page: Page, as: "parent" | "learner", tag: string) {
  // The parent arrives from the study's search ad.
  await page.goto(`${origin}/research/pilot${as === "parent" ? `?${AD}` : ""}`);
  await page
    .getByRole("heading", { name: "Join the AMP pilot study" })
    .waitFor();
  await page.getByRole("heading", { name: "Apply to join" }).waitFor();
  await measured(page, `${tag} application`);
  await shot(page, `${tag}-1-page`);
  // How a place is kept, with what taking part means, outside the card.
  const kept = page
    .locator("section", {
      has: page.getByRole("heading", { name: pilotPage.exchange.heading }),
    })
    .last();
  const keptWords = await kept.innerText();
  check(
    `${tag} the page says how a place is kept`,
    (await kept
      .getByRole("heading", { name: pilotPage.places.heading })
      .isVisible()) &&
      pilotPage.places.paragraphs.every((words) => keptWords.includes(words)),
    keptWords,
  );
  const card = page.locator("[data-join-step=apply]");
  // The application starts on the first screen: its first question's
  // answers are in full view before any scroll (docs/research-join.md).
  const first = await card
    .getByRole("radiogroup", { name: "I am" })
    .boundingBox();
  const fold = page.viewportSize()!.height;
  check(
    `${tag} first question above the fold`,
    !!first && first.y >= 0 && first.y + first.height <= fold,
    { first, fold },
  );
  await asksOnlyWhoTheyAre(page, tag);
  await card.scrollIntoViewIfNeeded();
  await answerWho(page, as === "parent" ? "Parent" : "Learner", tag);
  if (as === "parent") {
    await card.getByLabel("How many children").fill("1");
    await card.getByRole("button", { name: "3–5" }).click();
  } else await card.getByRole("radio", { name: "18+" }).click();
  await pick(
    page,
    as === "parent" ? "Where they learn math" : "Where you learn math",
    "At home (including ESA families)",
  );
  await pick(page, "State", "Arizona");
  check(
    `${tag} Continue ready once every answer is in`,
    (await continueButton(page).getAttribute("data-waiting")) === null,
  );
  await shot(page, `${tag}-2-application`);
  await shot(page, `${tag}-2-application-full`, true);
  await card.getByRole("button", { name: "Continue", exact: true }).click();
}

const continueButton = (page: Page) =>
  page
    .locator("[data-join-step=apply]")
    .getByRole("button", { name: "Continue", exact: true });

/** Before "I am" is answered it is the only question: nothing else is
 * shown, and nothing can be sent. */
async function asksOnlyWhoTheyAre(page: Page, tag: string) {
  const card = page.locator("[data-join-step=apply]");
  const shown = await card
    .locator("[role=radiogroup], [role=group], input, button[aria-haspopup]")
    .evaluateAll((nodes) =>
      nodes
        .filter((node) =>
          (node as HTMLElement).checkVisibility({ visibilityProperty: true }),
        )
        .map(
          (node) =>
            node.getAttribute("aria-label") ??
            node.getAttribute("aria-labelledby"),
        ),
    );
  check(`${tag} only I am before an answer`, shown.join() === "I am", shown);
  check(
    `${tag} no Continue before an answer`,
    !(await continueButton(page).isVisible()),
  );
}

/** Answers "I am": the questions it opens appear under it, and nothing the
 * person is touching moves. Continue, if it is asked yet, waits. */
async function answerWho(
  page: Page,
  who: "Parent" | "Educator" | "Learner",
  tag: string,
) {
  const card = page.locator("[data-join-step=apply]");
  const question = card.getByRole("radiogroup", { name: "I am" });
  const before = await question.boundingBox();
  await card.getByRole("radio", { name: who, exact: true }).click();
  await settle(page, 400);
  const after = await question.boundingBox();
  check(
    `${tag} ${who}: I am stays where it was`,
    !!before && !!after && before.y === after.y && before.x === after.x,
    { before, after },
  );
  if (await continueButton(page).isVisible())
    check(
      `${tag} ${who}: Continue waits for the answers`,
      (await continueButton(page).getAttribute("data-waiting")) !== null,
    );
}

/** The existing sign-up, with its password option, as any new account. */
async function signUp(page: Page, tag: string) {
  await page.waitForURL(
    (address) =>
      address.pathname === "/sign-up" &&
      address.searchParams.get("return") === "research",
  );
  const fallback = page.getByRole("button", { name: "Use a password instead" });
  const password = page.getByLabel("Password", { exact: true });
  await Promise.race([
    fallback.waitFor({ timeout: 20_000 }),
    password.waitFor({ timeout: 20_000 }),
  ]);
  check(
    `${tag} sign-up says joining continues`,
    await page.locator("[data-research-signup]").isVisible(),
  );
  await shot(page, `${tag}-3-sign-up`);
  if (await fallback.isVisible()) await fallback.click();
  const email = `${tag}-${randomUUID().slice(0, 8)}@join.example`;
  await page.getByLabel("Email").fill(email);
  await password.fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((address) => address.pathname === "/research/pilot");
  const session = await (
    await page.context().request.get(`${origin}/api/auth/get-session`)
  ).json();
  return `amp|${session.user.id as string}`;
}

/** The sharing step: unticked, its button waiting, then Join the study. */
async function agree(page: Page, tag: string) {
  const step = page.locator("[data-join-agree]");
  await step.waitFor();
  await page.getByRole("heading", { name: researchConsent.heading }).waitFor();
  const box = page.getByRole("checkbox", { name: researchConsent.agree });
  const join = page.getByRole("button", { name: researchConsent.action });
  check(`${tag} box starts unticked`, !(await box.isChecked()));
  check(`${tag} join waits for the box`, await join.isDisabled());
  await measured(page, `${tag} share`);
  await shot(page, `${tag}-4-share`);
  await box.check();
  await shot(page, `${tag}-5-agreed`);
  await join.click();
}

/** Research use of an account opened before it was in the terms
 * (docs/data-use.md): one card on the family's Today, a yes, no card again,
 * and the switch in Account, Privacy, beside the pilot's panel. */
async function dataUseAsk(page: Page, account: string, tag: string) {
  const own = page.viewportSize()!;
  /** At every width, light and dark. */
  const looks = async (label: string) => {
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: own.height });
      await settle(page, 400);
      const { overflow, smallTargets, overlaps } = await probe(page);
      check(
        `${tag} ${label} at ${width}`,
        overflow === 0 && !smallTargets.length && !overlaps.length,
        { overflow, smallTargets, overlaps },
      );
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await shot(page, `${tag}-${label}-${width}-${colorScheme}`);
      }
      await page.emulateMedia({ colorScheme: "light" });
    }
    await page.setViewportSize(own);
    await settle(page, 400);
  };
  // The sign-up screen's terms line was carried to the account: the terms
  // basis from the effective date on, nothing before it.
  check(
    `${tag} the terms shown were sent`,
    await page.evaluate(
      () => sessionStorage.getItem("amp.terms-shown.v1") === null,
    ),
  );
  const terms = await db.query(
    `SELECT u."createdAt">=$2 AS due,EXISTS(SELECT 1 FROM amp_research_consents c
       WHERE c.account_id=$1 AND c.study='amp' AND c.basis='terms') AS granted
     FROM amp_auth_users u WHERE 'amp|'||u.id=$1`,
    [account, effectiveAt],
  );
  check(
    `${tag} the terms basis follows the date`,
    terms.rows[0].due === terms.rows[0].granted,
    terms.rows,
  );
  // As if the account had opened a month before the terms.
  for (const table of ["participants", "consents"])
    await db.query(
      `DELETE FROM amp_research_${table} WHERE study='amp' AND account_id=$1`,
      [account],
    );
  await page.goto(origin);
  const ask = page.locator("[data-data-use-ask]");
  await ask.waitFor();
  await ask.getByRole("heading", { name: dataUse.ask.heading }).waitFor();
  await measured(page, `${tag} data use ask`);
  await ask.scrollIntoViewIfNeeded();
  await looks("13-data-use-ask");
  await ask.getByRole("button", { name: dataUse.ask.yes }).click();
  await ask.waitFor({ state: "detached" });
  const use = async () =>
    (
      await db.query(
        `SELECT basis,version,withdrawn_at IS NULL AS live FROM amp_research_consents
         WHERE study='amp' AND account_id=$1 ORDER BY consented_at`,
        [account],
      )
    ).rows;
  const yes = await use();
  check(
    `${tag} the yes is recorded with its words' version`,
    yes.length === 1 &&
      yes[0].basis === "choice" &&
      yes[0].live &&
      yes[0].version === dataUse.version,
    yes,
  );
  await page.reload();
  await page.locator("[data-family-kids]").waitFor();
  check(`${tag} not asked again`, (await ask.count()) === 0);
  await page.goto(`${origin}/account/privacy/dataUse`);
  const toggle = page.getByRole("switch", { name: "Include our practice" });
  await toggle.waitFor();
  check(
    `${tag} the switch is on`,
    (await toggle.getAttribute("aria-checked")) === "true",
  );
  await settle(page, 600);
  const before = await toggle.boundingBox();
  await toggle.click();
  await page
    .locator(
      '[role=switch][aria-label="Include our practice"][aria-checked=false]',
    )
    .waitFor();
  const after = await toggle.boundingBox();
  check(
    `${tag} turning it off moves nothing`,
    before?.y === after?.y && before?.height === after?.height,
    { before, after },
  );
  await measured(page, `${tag} data use panel`);
  await looks("14-data-use-panel");
  check(`${tag} off is recorded`, (await use())[0]?.live === false);
}

/** As if `days` had passed for the place rule: what happened moves back. */
async function pass(days: number) {
  for (const statement of [
    "UPDATE amp_research_consents SET consented_at=consented_at-$1::interval",
    "UPDATE amp_access_gifts SET activated_at=activated_at-$1::interval WHERE source='research' AND ends_at>now()+interval '1 day'",
    "UPDATE amp_attempts SET created_at=created_at-$1::interval",
    `UPDATE amp_study_place_notices SET created_at=created_at-$1::interval,quiet_since=quiet_since-$1::interval,
       noticed_at=noticed_at-$1::interval,reminded_at=reminded_at-$1::interval,lapsed_at=lapsed_at-$1::interval`,
    "UPDATE amp_parent_followup_outbox SET accepted_at=accepted_at-$1::interval,send_by=send_by-$1::interval WHERE stage LIKE 'study-place-%'",
    "UPDATE amp_acquisition_messages SET sent_at=sent_at-$1::interval",
  ])
    await db.query(statement, [`${days} days`]);
}

/** One run of the place rule's lane, as the follow-up job runs it with
 * `study_lapse` named, with a provider that accepts and sends nothing. */
const placeRun = () =>
  runStudyPlaces(
    db,
    {
      origin,
      sender: "AMP <hello@example.com>",
      postalAddress: "100 Example Street, Springfield, ST 00000",
      apiKey: "synthetic",
    },
    async () => ({ accepted: `re_${randomUUID()}` }),
    { on: true, slice: null, spacingMs: 0, log: () => {} },
  );

/**
 * Keeping a place (docs/research-join.md): the job itself tells a quiet
 * account and later lapses it, and the account's home and Account, Privacy
 * say so. Told: "held until <day>", and what keeps it. Lapsed: the day,
 * that progress is kept, and the one button; pressed, the place is back and
 * the card is gone, with nothing agreed again.
 */
async function keepingAPlace(page: Page, account: string, tag: string) {
  const home = page.locator("[data-study-place]");
  const day =
    /^Your study place (is held until|lapsed on) [A-Z][a-z]+ \d{1,2}\.$/;
  await page.goto(origin);
  await page.locator("[data-family-kids]").waitFor();
  check(
    `${tag} a practicing account's home says nothing`,
    !(await home.count()),
  );
  // The home as it is without the card: the card adds nothing that spills,
  // overlaps or is too small to press, and moves nothing once drawn.
  await settle(page, 300);
  const without = new Set((await probe(page)).overlaps);
  const withCard = async (label: string) => {
    await settle(page, 300);
    const geometry = await probe(page);
    const overlaps = geometry.overlaps.filter((pair) => !without.has(pair));
    check(`${label} overflow`, geometry.overflow === 0, geometry.overflow);
    check(
      `${label} targets`,
      geometry.smallTargets.length === 0,
      geometry.smallTargets,
    );
    check(`${label} overlaps`, overlaps.length === 0, overlaps);
    const { cls, shifts } = await shellRecord(page);
    check(`${label} CLS`, cls <= 0.01, { cls, shifts: shifts.slice(-6) });
  };

  // 17 quiet days: the job tells the account.
  await pass(17);
  const told = await placeRun();
  // (An earlier width's members are in the same database and quiet too.)
  const notice = async () =>
    (
      await db.query(
        `SELECT noticed_at IS NOT NULL AS told,lapsed_at IS NOT NULL AS lapsed
         FROM amp_study_place_notices WHERE account_id=$1 AND closed_at IS NULL`,
        [account],
      )
    ).rows[0];
  // This account's address is not confirmed, so its notice is the card in
  // the app, and counts from when the card is first on its screen: made by
  // the job, not told yet.
  check(
    `${tag} the job made the notice, which waits to be shown`,
    told.noticed >= 1 && (await notice())?.told === false,
    told,
  );
  await page.reload();
  await home.waitFor();
  // The card says so once it is itself in view for a moment (it can sit
  // below what a small screen shows first); that is when the account was
  // told.
  await home.scrollIntoViewIfNeeded();
  let shown = false;
  for (let tries = 0; tries < 50 && !shown; tries++) {
    shown = (await notice())?.told === true;
    if (!shown) await page.waitForTimeout(200);
  }
  check(`${tag} the card on the screen told the account`, shown);
  const held = await home.innerText();
  check(
    `${tag} the home says the place is held, and what keeps it`,
    (await home.getAttribute("data-study-place")) === "held" &&
      day.test(held.split("\n")[0]!.trim()) &&
      held.includes("One answered problem keeps it.") &&
      !(await home.getByRole("button").count()),
    held,
  );
  await withCard(`${tag} place held`);
  await shot(page, `${tag}-8a-place-held`, true);
  await page.goto(`${origin}/account/privacy/research`);
  const line = page.locator("[data-research-place]");
  await line.waitFor();
  check(
    `${tag} Privacy says the same`,
    (await line.innerText()).replace(/\s+/g, " ").trim() ===
      held.replace(/\s+/g, " ").trim(),
    await line.innerText(),
  );
  await shot(page, `${tag}-8b-place-held-privacy`);

  // Told in the app on day 17 of quiet, with no reminder: its place is
  // held through day 44 of quiet. 29 more days, day 46, with that day over
  // everywhere: the job lapses it. The choice to share stays in force.
  await pass(29);
  const lapsed = await placeRun();
  check(
    `${tag} the job lapsed the place`,
    lapsed.lapsed >= 1 && (await notice())?.lapsed === true,
    lapsed,
  );
  const after = await db.query(
    `SELECT (SELECT count(*)::int FROM amp_research_consents WHERE study='rr3' AND account_id=$1 AND withdrawn_at IS NULL) AS sharing,
       (SELECT count(*)::int FROM amp_access_gifts WHERE source='research' AND account_id=$1 AND ends_at>now()+interval '11 minutes') AS access`,
    [account],
  );
  check(
    `${tag} lapsed: sharing in force, study access ended`,
    after.rows[0].sharing === 1 && after.rows[0].access === 0,
    after.rows,
  );
  await page.reload();
  await line.waitFor();
  check(
    `${tag} Privacy says the place lapsed, and offers it back`,
    /^Your study place lapsed on [A-Z][a-z]+ \d{1,2}\. Progress is kept\.$/.test(
      (await line.innerText()).replace(/\s+/g, " ").trim(),
    ) && (await page.locator("[data-research-restore]").count()) === 1,
    await line.innerText(),
  );
  await shot(page, `${tag}-8c-place-lapsed-privacy`);
  await page.goto(origin);
  await home.waitFor();
  const gone = await home.innerText();
  check(
    `${tag} the home says the place lapsed and progress is kept`,
    (await home.getAttribute("data-study-place")) === "lapsed" &&
      day.test(gone.split("\n")[0]!.trim()) &&
      gone.includes("Progress is kept."),
    gone,
  );
  await withCard(`${tag} place lapsed`);
  await shot(page, `${tag}-8d-place-lapsed`, true);
  // One click takes it back.
  await home.getByRole("button", { name: "Take your place back" }).click();
  await home.waitFor({ state: "detached" });
  const back = await db.query(
    `SELECT (SELECT count(*)::int FROM amp_access_gifts WHERE source='research' AND account_id=$1 AND revoked_at IS NULL AND ends_at>now()+interval '1 day') AS access,
       (SELECT closed_reason FROM amp_study_place_notices WHERE account_id=$1 ORDER BY created_at DESC LIMIT 1) AS closed,
       (SELECT count(*)::int FROM amp_research_consents WHERE study='rr3' AND account_id=$1) AS choices`,
    [account],
  );
  check(
    `${tag} the place is back, with nothing agreed again`,
    back.rows[0].access === 1 &&
      back.rows[0].closed === "restored" &&
      back.rows[0].choices === 1,
    back.rows,
  );
  await withCard(`${tag} place taken back`);
  await shot(page, `${tag}-8e-place-back`);
  await page.reload();
  await page.locator("[data-family-kids]").waitFor();
  check(`${tag} not said again after a reload`, !(await home.count()));
}

async function recorded(account: string, tag: string) {
  const consent = await db.query(
    "SELECT version,withdrawn_at FROM amp_research_consents WHERE study='rr3' AND account_id=$1",
    [account],
  );
  check(`${tag} one choice recorded`, consent.rowCount === 1, consent.rows);
  check(
    `${tag} the choice carries the words' version`,
    consent.rows[0]?.version === researchConsent.version,
    consent.rows[0],
  );
  const gift = await db.query(
    "SELECT source,reference FROM amp_access_gifts WHERE account_id=$1",
    [account],
  );
  check(
    `${tag} study access granted`,
    gift.rows[0]?.source === "research" &&
      gift.rows[0]?.reference === `rr3:${account}`,
    gift.rows,
  );
}

async function firstProblem(page: Page, account: string, tag: string) {
  await page.waitForURL((address) =>
    /^\/practice\/[^/]+$/.test(address.pathname),
  );
  await page.locator(".problem-stage").waitFor();
  await measured(page, `${tag} first problem`);
  await shot(page, `${tag}-7-first-problem`);
  await answerOne(page, true);
  await shot(page, `${tag}-8-first-answer`);
  const answered = await db.query(
    "SELECT 1 FROM amp_activation_milestones WHERE account_id=$1 AND step='first_answer'",
    [account],
  );
  check(`${tag} first answer recorded`, answered.rowCount === 1);
  const enrolled = await db.query(
    `SELECT count(*)::int AS n FROM amp_research_participants p
     JOIN amp_learners l ON l.id=p.learner_id
     WHERE p.study='rr3' AND l.account_id=$1 AND p.withdrawn_at IS NULL`,
    [account],
  );
  check(`${tag} learner enrolled`, enrolled.rows[0].n === 1, enrolled.rows);
}

const browser = await chromium.launch({ args: ["--no-proxy-server"] });
try {
  for (const width of widths) {
    // 1. A parent.
    {
      const tag = `parent-${width}`;
      const page = await newPage(browser, width);
      trackPracticeProblems(page);
      await application(page, "parent", tag);
      const account = await signUp(page, tag);
      await agree(page, tag);
      await page.waitForURL((address) => address.pathname === "/start/parent");
      await recorded(account, tag);
      // The sign-up is recorded, with the ad's campaign and no opt-in: this
      // sign-up screen shows no email line.
      const signup = await db.query(
        "SELECT notice_version,newsletter,new_account,campaign FROM amp_parent_followups WHERE 'amp|'||user_id=$1",
        [account],
      );
      check(
        `${tag} the sign-up is recorded`,
        signup.rows[0]?.notice_version === "account-signup-v1" &&
          signup.rows[0].newsletter === false &&
          signup.rows[0].new_account === true &&
          signup.rows[0].campaign?.campaign === "research-search",
        signup.rows,
      );
      // Each step carries the ad's campaign, through the sign-up.
      await page.evaluate(async () => {
        const analytics = await import("/src/web/lib/analytics.ts" as string);
        analytics.flush();
      });
      let tagged: string[] = [];
      for (let wait = 0; wait < 40; wait++) {
        tagged = (
          await db.query<{ step: string }>(
            "SELECT DISTINCT props->>'step' AS step FROM amp_funnel_events WHERE event='research_join' AND props->>'campaign'='research-search'",
          )
        ).rows.map((row) => row.step);
        if (
          ["start", "apply", "account", "agree"].every((step) =>
            tagged.includes(step),
          )
        )
          break;
        await page.waitForTimeout(250);
      }
      check(
        `${tag} steps carry the ad's campaign`,
        ["start", "apply", "account", "agree"].every((step) =>
          tagged.includes(step),
        ),
        tagged,
      );
      await page.getByRole("heading", { name: "Add your kids" }).waitFor();
      await shot(page, `${tag}-6-kids`);
      await page.getByRole("button", { name: "Birth year, Child 1" }).click();
      await page
        .getByRole("listbox", { name: "Birth year, Child 1" })
        .getByRole("option", {
          name: String(new Date().getFullYear() - 9),
          exact: true,
        })
        .click();
      // One child on a new account: the kids step's button starts practice.
      await page
        .getByRole("button", { name: "Start practice", exact: true })
        .click();
      await firstProblem(page, account, tag);

      // The device goes back to the parent.
      await returnToParent(page);
      await keepingAPlace(page, account, tag);

      // Account, Privacy: the study's panel, and stopping.
      await page.goto(`${origin}/account/privacy/research`);
      const panel = page.locator("[data-research-panel]");
      await panel.waitFor();
      await shot(page, `${tag}-9-privacy`);
      await panel.getByRole("button", { name: "Stop sharing" }).click();
      await page.locator("[data-research-confirm]").waitFor();
      check(
        `${tag} the stop says access ends`,
        (await page.locator("[data-research-confirm]").innerText()).includes(
          "Free study access ends too.",
        ),
      );
      await shot(page, `${tag}-10-stop-confirm`);
      await page.locator("[data-research-stop-confirm]").click();
      await page
        .getByText("You stopped sharing with the AMP study on", {
          exact: false,
        })
        .waitFor();
      await shot(page, `${tag}-11-stopped`);
      const stopped = await db.query(
        "SELECT withdrawn_at FROM amp_research_consents WHERE study='rr3' AND account_id=$1",
        [account],
      );
      check(`${tag} stop recorded`, !!stopped.rows[0]?.withdrawn_at);
      await dataUseAsk(page, account, tag);
      await page.goto(`${origin}/account/privacy/research`);
      // Stopping ends the child's study access, minutes from now, so a
      // problem already open can still be answered.
      const access = await db.query(
        `SELECT count(*) FILTER (WHERE g.ends_at>now())::int AS now,
           count(*) FILTER (WHERE g.ends_at>now()+interval '11 minutes')::int AS later
         FROM amp_grants g JOIN amp_learners l ON l.id=g.learner_id
         WHERE l.account_id=$1 AND NOT l.adult AND g.status='active' AND g.id LIKE 'email-gift:%'`,
        [account],
      );
      check(
        `${tag} study access ends after stopping`,
        access.rows[0].now >= 1 && access.rows[0].later === 0,
        access.rows,
      );
      // The way back: agreeing again on the study page.
      await page.locator("[data-research-rejoin]").click();
      await page.waitForURL(
        (address) => address.pathname === "/research/pilot",
      );
      await page.getByRole("heading", { name: "Apply to join" }).waitFor();
      await shot(page, `${tag}-12-rejoin`);
      await page.context().close();
    }
    // 2. A learner of 13 to 17.
    {
      const tag = `minor-${width}`;
      const page = await newPage(browser, width);
      await page.goto(`${origin}/research/pilot`);
      const card = page.locator("[data-join-step=apply]");
      await card.waitFor();
      await asksOnlyWhoTheyAre(page, tag);
      await card.scrollIntoViewIfNeeded();
      // First as a parent, with one answer given.
      await answerWho(page, "Parent", tag);
      await card.getByLabel("How many children").fill("4");
      await answerWho(page, "Learner", tag);
      check(
        `${tag} a learner is asked their age, nothing else yet`,
        (await card
          .getByRole("radiogroup", { name: "Your age" })
          .isVisible()) &&
          !(await card.getByLabel("How many children").isVisible()) &&
          !(await continueButton(page).isVisible()),
      );
      await card.getByRole("radio", { name: "13–17" }).click();
      await page.locator("[data-join-minor]").waitFor();
      await page.locator("[data-join-minor]").scrollIntoViewIfNeeded();
      check(
        `${tag} no way on`,
        (await card.getByRole("button", { name: "Continue" }).count()) === 0,
      );
      await measured(page, `${tag} minor`);
      await shot(page, `${tag}-1-ask-a-parent`);
      // Back to a parent: the answer given as one is still there. As an
      // educator, the same answer counts students.
      await answerWho(page, "Parent", tag);
      check(
        `${tag} answers kept through a change of role`,
        (await card.getByLabel("How many children").inputValue()) === "4",
      );
      await answerWho(page, "Educator", tag);
      check(
        `${tag} an educator counts students`,
        (await card.getByLabel("How many students").inputValue()) === "4" &&
          (await card
            .getByRole("button", { name: "Where they learn math" })
            .isVisible()),
      );
      await measured(page, `${tag} educator`);
      await page.context().close();
    }
    // 3. An adult learner.
    {
      const tag = `adult-${width}`;
      const page = await newPage(browser, width);
      trackPracticeProblems(page);
      await application(page, "learner", tag);
      const account = await signUp(page, tag);
      await agree(page, tag);
      await page.waitForURL((address) => address.pathname === "/start/myself");
      await recorded(account, tag);
      await page
        .getByRole("heading", { name: "What year were you born?" })
        .waitFor();
      await shot(page, `${tag}-6-birth-year`);
      await page.getByRole("radio", { name: "Adult", exact: true }).click();
      await page.getByRole("button", { name: "Start practicing" }).click();
      await firstProblem(page, account, tag);
      await page.context().close();
    }
    // 4. Every place taken: accounts that hold one, made as rows, up to the
    // study's number; taken away again for the next width.
    {
      const tag = `full-${width}`;
      const held = await db.query(
        `SELECT count(*)::int AS n FROM amp_research_consents c WHERE c.study='rr3' AND c.withdrawn_at IS NULL
           AND EXISTS(SELECT 1 FROM amp_access_gifts g WHERE g.source='research'
             AND g.reference='rr3:'||c.account_id AND g.revoked_at IS NULL AND g.ends_at>now())`,
      );
      const fill = STUDY_PLACES - held.rows[0].n;
      await db.query(
        `INSERT INTO amp_research_consents(account_id,study,version,role)
         SELECT 'amp|place-holder-'||n,'rr3',$1,'parent' FROM generate_series(1,$2::int) n`,
        [researchConsent.version, fill],
      );
      await db.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,campaign,covers,account_id,activated_at,ends_at)
         SELECT gen_random_uuid(),NULL,NULL,'research','rr3:amp|place-holder-'||n,'rr3','family','amp|place-holder-'||n,now(),'2100-01-01T00:00:00Z'
         FROM generate_series(1,$1::int) n`,
        [fill],
      );
      const page = await newPage(browser, width);
      await application(page, "parent", tag);
      const account = await signUp(page, tag);
      await agree(page, tag);
      const card = page.locator("[data-join-full]");
      await card.waitFor();
      check(
        `${tag} the card says every place is taken, once, with one action`,
        (await card.getByRole("heading").innerText()) ===
          pilotPage.form.full.heading &&
          (await card.innerText()).includes(pilotPage.form.full.body) &&
          (await card.getByRole("button").count()) === 1 &&
          (await page.getByRole("alert").count()) === 0,
        await card.innerText(),
      );
      // The choice's card was taller: the answer is on screen, from its
      // heading to its button, not scrolled away above.
      const seen = await card.evaluate((node) => {
        const box = node.getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, height: innerHeight };
      });
      check(
        `${tag} the answer is on screen`,
        seen.top >= 0 && seen.bottom <= seen.height,
        seen,
      );
      await measured(page, `${tag} full`);
      await shot(page, `${tag}-6-every-place-taken`);
      const waits = await db.query(
        `SELECT (SELECT count(*)::int FROM amp_research_consents WHERE account_id=$1 AND study='rr3') AS choices,
           (SELECT count(*)::int FROM amp_access_gifts WHERE account_id=$1) AS gifts,
           (SELECT waiting_since IS NOT NULL FROM amp_research_applications WHERE account_id=$1) AS waiting`,
        [account],
      );
      check(
        `${tag} nothing granted or recorded as a choice; the application waits`,
        waits.rows[0].choices === 0 &&
          waits.rows[0].gifts === 0 &&
          waits.rows[0].waiting === true,
        waits.rows,
      );
      await card
        .getByRole("button", { name: pilotPage.form.full.action })
        .click();
      await page.waitForURL(
        (address) => address.pathname !== "/research/pilot",
      );
      check(
        `${tag} Open AMP leads where a new account starts`,
        new URL(page.url()).pathname.startsWith("/start"),
        page.url(),
      );
      await shot(page, `${tag}-7-open-amp`);
      await page.context().close();
      await db.query(
        "DELETE FROM amp_access_gifts WHERE account_id LIKE 'amp|place-holder-%'",
      );
      await db.query(
        "DELETE FROM amp_research_consents WHERE account_id LIKE 'amp|place-holder-%'",
      );
    }
  }
} catch (error) {
  failures.push(`walk stopped: ${String(error)}`);
  for (const context of browser.contexts())
    for (const page of context.pages()) {
      failures.push(`open at ${page.url()}`);
      await page
        .screenshot({ path: `${shots}/stuck.png` })
        .catch((cause: unknown) => console.error("no stuck screenshot", cause));
    }
} finally {
  await browser.close();
  await vite.close();
  await app.close();
  await repository.close();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.info = info;
console.log(`Research join walk passed. Screenshots in ${shots}.`);
process.exit(0);
