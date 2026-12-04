/**
 * Plans and the asks to buy (docs/commerce-experience.md, "Asking"), on the
 * real routes with synthetic accounts: a card parent, a parent who pays with
 * an Arizona ESA, an adult learning for herself, a tutor and a teacher in a
 * pilot. At each width and theme: no sideways scroll, the asks where they
 * belong (and nowhere else), Plans' prices from the offers, the pay sheet
 * opening on Education funds for the ESA parent, the allowance pause with
 * its recap and offer, and the teacher's school card.
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npx tsx scripts/verify-plans-ui.ts \
 *     [--widths 320,390,768,1280] [--themes light,dark] [--out dir] [--port 5096]
 *
 * Screenshots contain synthetic accounts only.
 */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import {
  chromium as rawChromium,
  type Browser,
  type BrowserContext,
  type Page,
} from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { SchoolRepository } from "../src/schools/repository";
import { purchasePreview } from "./purchase-preview-fixture";

const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const WIDTHS = (argument("widths") ?? "320,390,768,1280")
  .split(",")
  .map(Number);
const THEMES = (argument("themes") ?? "light,dark").split(",");
const OUT = argument("out") ?? "artifacts/plans-ui";
await mkdir(OUT, { recursive: true });

const fixture = await purchasePreview(Number(argument("port") ?? 5096));
const { db, origin, app, password } = fixture;
const browser: Browser = await secureChromium(rawChromium).launch();
const failures: string[] = [];
const passed = new Set<string>();
const check = (label: string, ok: boolean, detail: unknown = "") => {
  if (ok) passed.add(label);
  else failures.push(`${label}: ${JSON.stringify(detail).slice(0, 300)}`);
};

/** A new synthetic account, its email confirmed, and its token. */
async function account(key: string) {
  const email = `${key}-${Date.now()}@plans-ui.example`;
  const up = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    headers: { origin },
    payload: { email, password, name: "Sample Adult" },
  });
  assert.equal(up.statusCode, 200, up.body);
  const { token, user } = up.json() as { token: string; user: { id: string } };
  await db.query('UPDATE amp_auth_users SET "emailVerified"=true WHERE id=$1', [
    user.id,
  ]);
  return { email, token, accountId: `amp|${user.id}` };
}
const start = async (token: string, payload: object) => {
  const res = await app.inject({
    method: "POST",
    url: "/api/v1/start",
    headers: { origin, authorization: `Bearer ${token}` },
    payload,
  });
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as { home: string; learnerId?: string };
};
const used = async (accountId: string, problems: number, workbooks = 0) => {
  await db.query(
    "UPDATE amp_learners SET free_online_used=$2,free_workbooks_used=$3 WHERE account_id=$1",
    [accountId, problems, workbooks],
  );
  // Their practice today, as a screen that summarises the week reads it.
  await db.query(
    `INSERT INTO amp_active_days(learner_id,day,surface,active_ms)
     SELECT id,current_date,'practice',600000 FROM amp_learners WHERE account_id=$1
     ON CONFLICT DO NOTHING`,
    [accountId],
  );
};

// The card parent and the ESA parent are the preview's own parents.
const card = fixture.personas.find((entry) => entry.key === "returning")!;
const esa = fixture.personas.find((entry) => entry.key === "invoice")!;
await used(card.accountId, 30, 1);
await used(esa.accountId, 30);
await db.query(
  "INSERT INTO amp_account_programs(account_id,program,source) VALUES($1,'az-esa','arrival') ON CONFLICT(account_id) DO UPDATE SET program='az-esa'",
  [esa.accountId],
);
const adult = await account("adult");
await start(adult.token, {
  as: "myself",
  timezone: "America/New_York",
  start: "algebra-1",
});
await used(adult.accountId, 30);
const tutor = await account("tutor");
// "What brings you to AMP?": a tutor, as the first run records it.
const chose = await app.inject({
  method: "POST",
  url: "/api/v1/start/choice",
  headers: { origin, authorization: `Bearer ${tutor.token}` },
  payload: { answer: "tutor" },
});
assert.equal(chose.statusCode, 204, chose.body);
await start(tutor.token, {
  as: "tutor",
  students: [{ birthYear: 2014, nickname: "JB" }],
});
await used(tutor.accountId, 30);
const teacher = await account("teacher");
const schools = new SchoolRepository(db);
const school = await schools.createOrg({
  name: "Fixture School",
  kind: "school",
  timezone: "America/New_York",
});
const klass = await schools.createClass(school.id, { name: "Math Class" });
await schools.addStaff({
  orgId: school.id,
  role: "teacher",
  givenName: "Casey",
  familyName: "Fixture",
  accountId: teacher.accountId,
  classId: klass.id,
});
await schools.provisionStudent(school.id, {
  birthYear: 2016,
  classId: klass.id,
});
const pilot = await app.inject({
  method: "POST",
  url: `/api/v1/school/classes/${klass.id}/pilot/activate`,
  headers: { origin, authorization: `Bearer ${teacher.token}` },
  payload: {},
});
assert.ok(pilot.statusCode < 300, pilot.body);

// Whether this server sells an additional child's plan (its Stripe prices).
const prices = await app.inject({ method: "GET", url: "/api/v1/billing/prices" });
const extraSold = !!prices.json().extraOffers?.length;

async function signedIn(email: string, width: number, theme: string) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    colorScheme: theme as "light" | "dark",
  });
  const login = await context.request.post(`${origin}/api/auth/sign-in/email`, {
    headers: { origin },
    data: { email, password },
  });
  assert.equal(login.status(), 200);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return { context, page, errors };
}
async function themed(page: Page, theme: string) {
  await page.evaluate(
    (theme) => document.documentElement.setAttribute("data-theme", theme),
    theme,
  );
  await page.evaluate(() => document.fonts.ready);
}
async function fits(page: Page, label: string) {
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  check(`${label} has no sideways scroll`, over <= 1, over);
}
/** Nothing still loading on screen: no skeleton, nothing busy. */
async function settled(page: Page) {
  await page
    .waitForFunction(
      () =>
        ![...document.querySelectorAll(".amp-skeleton,[aria-busy=true]")].some(
          (el) => (el as HTMLElement).offsetParent !== null,
        ),
      undefined,
      { timeout: 15_000 },
    )
    .catch(() => console.warn(`${page.url()}: something still loading`));
  await page.waitForTimeout(250);
}
async function shot(page: Page, name: string, width: number, theme: string) {
  await settled(page);
  await page.screenshot({
    path: `${OUT}/${name}-${width}-${theme}.png`,
    fullPage: true,
  });
}
/** A sheet whole: the window as tall as its content, for the picture. */
async function sheetShot(
  page: Page,
  name: string,
  width: number,
  theme: string,
) {
  await settled(page);
  const extra = await page.evaluate(() => {
    let most = 0;
    for (const el of document.querySelectorAll<HTMLElement>(
      "[role=dialog] *",
    ))
      if (getComputedStyle(el).overflowY !== "visible")
        most = Math.max(most, el.scrollHeight - el.clientHeight);
    return most;
  });
  await page.setViewportSize({ width, height: 900 + extra });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-${width}-${theme}.png` });
  await page.setViewportSize({ width, height: 900 });
}
async function openPlansFromMenu(page: Page) {
  await page.getByRole("button", { name: "Open AMP menu" }).first().click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Plans", exact: true })
    .click();
  await page.locator("[data-plans]").waitFor();
}
/** The address's settled layout: what moves after the first paint. */
async function shifts(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let total = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as unknown as {
            value: number;
            hadRecentInput: boolean;
          }[])
            if (!entry.hadRecentInput) total += entry.value;
        }).observe({ type: "layout-shift", buffered: true });
        setTimeout(() => resolve(total), 600);
      }),
  );
}

let context: BrowserContext | null = null;
try {
  for (const theme of THEMES)
    for (const width of WIDTHS) {
      const at = `${width} ${theme}`;
      // The card parent: checkpoint 30's card on Today, Plans from it, the pay
      // sheet on Card; the workbook ask; the pause at 100.
      {
        const s = await signedIn(card.email, width, theme);
        context = s.context;
        const { page } = s;
        await page.goto(`${origin}/`);
        const ask = page.locator('[data-ask="30"]');
        await ask.waitFor();
        await themed(page, theme);
        check(
          `${at} card parent: Today's checkpoint names the child`,
          (await ask.innerText()).includes(
            "Skills Jordan learns come back for review, so they stay learned.",
          ),
          await ask.innerText(),
        );
        check(
          `${at} card parent: its price is the offers'`,
          /\$599\sa\syear or \$59\sa\smonth/.test(await ask.innerText()),
          await ask.innerText(),
        );
        await fits(page, `${at} Today`);
        check(`${at} Today settles without a shift`, (await shifts(page)) < 0.01);
        await shot(page, "today-checkpoint-card-parent", width, theme);
        const todayPath = new URL(page.url()).pathname;
        await ask.getByRole("link", { name: "See plans" }).click();
        await page.locator("[data-plans]").waitFor();
        check(
          `${at} Plans opens over Today`,
          new URL(page.url()).pathname === `${todayPath}/plans`,
          page.url(),
        );
        check(
          `${at} card parent: Plans has the scholarship line`,
          (await page.locator("[data-plans-scholarship]").count()) === 1,
        );
        check(
          `${at} card parent: the additional child's price, when one is sold`,
          ((await page.locator("[data-additional-child]").count()) === 1) ===
            extraSold,
        );
        await fits(page, `${at} Plans (card parent)`);
        await sheetShot(page, "plans-card-parent", width, theme);
        await page.getByRole("button", { name: "Choose a plan" }).click();
        await page.waitForURL(/\/pay\//);
        const how = page.getByRole("radiogroup", { name: "How to pay" });
        await how.waitFor();
        check(
          `${at} card parent: the pay sheet opens on Card`,
          (await how
            .getByRole("radio", { name: "Card" })
            .getAttribute("aria-checked")) === "true",
        );
        await page.keyboard.press("Escape");
        // After their first workbook: the workbook ask under today's day.
        // The browser runs on this machine's clock and zone.
        const d = new Date();
        const today = [
          d.getFullYear(),
          String(d.getMonth() + 1).padStart(2, "0"),
          String(d.getDate()).padStart(2, "0"),
        ].join("-");
        await page.goto(
          `${origin}/learners/${card.learnerId}/workbooks/${today}`,
        );
        const workbook = page.getByRole("dialog").locator('[data-ask="workbook"]');
        await workbook.waitFor();
        await themed(page, theme);
        await fits(page, `${at} workbook day`);
        await sheetShot(page, "workbook-ask-card", width, theme);
        // The pause at 100, as the parent sees it: recap, offer, guarantee.
        await used(card.accountId, 100, 1);
        await page.goto(`${origin}/practice/${card.learnerId}`);
        const pause = page
          .locator('[data-allowance-pause="problems"]')
          .filter({ visible: true });
        await pause.first().waitFor();
        await page.locator("[data-pause-offer] p:not(.amp-skeleton)").first().waitFor();
        await themed(page, theme);
        const words = await pause.first().innerText();
        check(
          `${at} parent pause: offer, guarantee, plans and the scholarship line`,
          /\$599/.test(words) &&
            /money.back guarantee/.test(words) &&
            /See plans/.test(words) &&
            /Cost in the way\?/.test(words),
          words,
        );
        await fits(page, `${at} parent pause`);
        await shot(page, "pause-parent", width, theme);
        await used(card.accountId, 30, 1);
        check(`${at} card parent: no page errors`, !s.errors.length, s.errors);
        await context.close();
      }
      // The ESA parent: the program named on Today's card, Plans from the
      // menu, and the pay sheet opening on Education funds.
      {
        const s = await signedIn(esa.email, width, theme);
        context = s.context;
        const { page } = s;
        await page.goto(`${origin}/`);
        const ask = page.locator('[data-ask="30"]');
        await ask.waitFor();
        await page.locator("[data-ask-offer]:not(.amp-skeleton)").waitFor();
        check(
          `${at} ESA parent: the card names the program, by invoice`,
          /paid from your Arizona ESA by invoice/.test(await ask.innerText()),
          await ask.innerText(),
        );
        await openPlansFromMenu(page);
        await themed(page, theme);
        check(
          `${at} ESA parent: the invoice leads Plans`,
          (await page.locator('[data-plans-program="az-esa"]').count()) === 1,
        );
        check(
          `${at} ESA parent: no scholarship line`,
          (await page.locator("[data-plans-scholarship]").count()) === 0,
        );
        await fits(page, `${at} Plans (ESA parent)`);
        await sheetShot(page, "plans-esa-parent", width, theme);
        await page
          .getByRole("button", { name: "Pay with your Arizona ESA" })
          .click();
        await page.waitForURL(/\/pay\//);
        const how = page.getByRole("radiogroup", { name: "How to pay" });
        await how.waitFor();
        check(
          `${at} ESA parent: the pay sheet opens on Education funds`,
          (await how
            .getByRole("radio", { name: "Education funds" })
            .getAttribute("aria-checked")) === "true",
        );
        await themed(page, theme);
        await fits(page, `${at} pay sheet (ESA)`);
        await sheetShot(page, "pay-opens-on-funds", width, theme);
        // A cold load of the pay sheet: Education funds from its first frame.
        await page.reload();
        await how.waitFor();
        check(
          `${at} ESA parent: a cold pay sheet opens on Education funds`,
          (await how
            .getByRole("radio", { name: "Education funds" })
            .getAttribute("aria-checked")) === "true",
        );
        check(`${at} ESA parent: no page errors`, !s.errors.length, s.errors);
        await context.close();
      }
      // The adult: checkpoint 30's card on her record, Plans monthly first, the
      // pause at 100 with her recap.
      {
        await used(adult.accountId, 30);
        const s = await signedIn(adult.email, width, theme);
        context = s.context;
        const { page } = s;
        await page.goto(`${origin}/me`);
        const ask = page.locator('[data-ask="30"]');
        await ask.waitFor();
        await page.locator("[data-ask-offer]:not(.amp-skeleton)").waitFor();
        await themed(page, theme);
        check(
          `${at} adult: her own checkpoint, monthly first`,
          (await ask.innerText()).includes(
            "Skills you learn come back for review, so they stay learned.",
          ) &&
            /\$59\sa\smonth, or \$599\sa\syear/.test(await ask.innerText()),
          await ask.innerText(),
        );
        await fits(page, `${at} /me`);
        await shot(page, "me-checkpoint-card-adult", width, theme);
        await openPlansFromMenu(page);
        await themed(page, theme);
        check(
          `${at} adult: no additional child's price`,
          (await page.locator("[data-additional-child]").count()) === 0,
        );
        await fits(page, `${at} Plans (adult)`);
        await sheetShot(page, "plans-adult", width, theme);
        await used(adult.accountId, 100);
        await page.goto(`${origin}/me`);
        const pause = page.locator('[data-allowance-pause="problems"]');
        await pause.first().waitFor();
        await page.locator("[data-pause-offer] p:not(.amp-skeleton)").first().waitFor();
        await themed(page, theme);
        check(
          `${at} adult pause: the offer and the guarantee`,
          /\$59/.test(await pause.first().innerText()) &&
            /money.back guarantee/.test(await pause.first().innerText()),
          await pause.first().innerText(),
        );
        await fits(page, `${at} adult pause`);
        await shot(page, "pause-adult", width, theme);
        check(`${at} adult: no page errors`, !s.errors.length, s.errors);
        await context.close();
      }
      // The tutor: Plans says each student's parent continues; no seat.
      {
        const s = await signedIn(tutor.email, width, theme);
        context = s.context;
        const { page } = s;
        await page.goto(`${origin}/`);
        await page.locator("main").waitFor();
        await openPlansFromMenu(page);
        await themed(page, theme);
        const words = await page.locator("[data-plans]").innerText();
        check(
          `${at} tutor: the parent route, and no seat to buy`,
          /Each student’s parent continues AMP/.test(words) &&
            !/seat/i.test(words),
          words,
        );
        await fits(page, `${at} Plans (tutor)`);
        await sheetShot(page, "plans-tutor", width, theme);
        check(`${at} tutor: no page errors`, !s.errors.length, s.errors);
        await context.close();
      }
      // The teacher in a pilot: the school card, and no plan ask.
      {
        const s = await signedIn(teacher.email, width, theme);
        context = s.context;
        const { page } = s;
        await page.goto(
          `${origin}/school/${school.id}/classes/${klass.id}/today`,
        );
        const card = page.locator('[data-ask="school"]');
        await card.waitFor();
        await themed(page, theme);
        check(
          `${at} teacher: the school card, to the two doors on /schools`,
          (await card
            .getByRole("link", { name: "For schools" })
            .getAttribute("href")) === "/schools#ways",
        );
        await fits(page, `${at} class Today`);
        await shot(page, "teacher-school-card", width, theme);
        check(`${at} teacher: no page errors`, !s.errors.length, s.errors);
        await context.close();
      }
      context = null;
    }
} finally {
  await context?.close().catch(() => {});
  await browser.close();
  await fixture.close();
}
await writeFile(
  `${OUT}/evidence.json`,
  JSON.stringify({ passed: [...passed], failures }, null, 2),
);
console.log(
  JSON.stringify({ passed: passed.size, failures, screenshots: OUT }, null, 2),
);
if (failures.length) process.exit(1);
