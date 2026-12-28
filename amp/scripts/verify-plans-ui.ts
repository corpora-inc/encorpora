/**
 * "Choose your plan", the one sheet every way in opens (docs/commerce-
 * experience.md, "Asking"), on the real routes with synthetic accounts: a
 * parent with no program, a parent who pays with an Arizona ESA, an adult
 * learning for herself, and a teacher in a pilot. At each width and theme:
 *
 * - every way in (the menu's Plans, an ask card's See plans, Settings'
 *   Choose a plan, the pause's Continue with AMP, an older Plans address)
 *   opens the same sheet, for the same learner;
 * - the sheet opens on Card without a program and on Education funds, past
 *   its Program step, with one; nothing of the other tab shows;
 * - the education-funds wizard, Program → Plan → Name, with and without a
 *   remembered program; changing the program mid-flow saves it to the
 *   account; a refresh at each step restores the tab and the step;
 * - no layout shift as it opens or as tabs and steps change, no sideways
 *   scroll, and at 390 × 844 the first state's primary action is on screen
 *   without scrolling, on both tabs;
 * - loading and a failed save, as they look;
 * - the teacher is asked to bring AMP to the school once the class has
 *   practiced, never before;
 * - once, the card path's handoff to (the preview's) Stripe checkout.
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
  type Locator,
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
/** A phone held upright is 844 tall (the founder's rule is at 390 × 844). */
const heightFor = (width: number) =>
  width <= 430 ? 844 : width < 1024 ? 1024 : 900;

const fixture = await purchasePreview(Number(argument("port") ?? 5096));
const { db, origin, app, password } = fixture;
const browser: Browser = await secureChromium(rawChromium).launch();
const failures: string[] = [];
const passed = new Set<string>();
const shots: string[] = [];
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
  await db.query(
    `INSERT INTO amp_active_days(learner_id,day,surface,active_ms)
     SELECT id,current_date,'practice',600000 FROM amp_learners WHERE account_id=$1
     ON CONFLICT DO NOTHING`,
    [accountId],
  );
};
/** The account's program, as the server keeps it (account/program.ts). */
const programOf = async (accountId: string) =>
  (
    await db.query(
      "SELECT program FROM amp_account_programs WHERE account_id=$1",
      [accountId],
    )
  ).rows[0]?.program ?? null;
const setProgram = async (accountId: string, program: string | null) => {
  await db.query("DELETE FROM amp_account_programs WHERE account_id=$1", [
    accountId,
  ]);
  if (program)
    await db.query(
      "INSERT INTO amp_account_programs(account_id,program,source) VALUES($1,$2,'arrival')",
      [accountId, program],
    );
};

// The parent without a program and the ESA parent are the preview's own.
const card = fixture.personas.find((entry) => entry.key === "returning")!;
const esa = fixture.personas.find((entry) => entry.key === "invoice")!;
await used(card.accountId, 30, 1);
await used(esa.accountId, 30);
const adult = await account("adult");
await start(adult.token, {
  as: "myself",
  timezone: "America/New_York",
  start: "algebra-1",
});
await used(adult.accountId, 30);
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
/** The class's one student has practiced today, or never. */
const practiced = async (yes: boolean) => {
  const learners = `SELECT p.learner_id FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id
    WHERE e.class_id=$1 AND e.role='student'`;
  await db.query(
    yes
      ? `INSERT INTO amp_active_days(learner_id,day,surface,active_ms)
         SELECT learner_id,current_date,'practice',600000 FROM (${learners}) s ON CONFLICT DO NOTHING`
      : `DELETE FROM amp_active_days WHERE learner_id IN (${learners})`,
    [klass.id],
  );
};
const pilot = await app.inject({
  method: "POST",
  url: `/api/v1/school/classes/${klass.id}/pilot/activate`,
  headers: { origin, authorization: `Bearer ${teacher.token}` },
  payload: {},
});
assert.ok(pilot.statusCode < 300, pilot.body);

async function signedIn(email: string, width: number, theme: string) {
  const context = await browser.newContext({
    viewport: { width, height: heightFor(width) },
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
  // Layout shift, from the first paint of every document.
  await page.addInitScript(() => {
    const w = window as unknown as { __shift: number };
    w.__shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number;
        hadRecentInput: boolean;
      }[])
        if (!entry.hadRecentInput) w.__shift += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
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
  await page.waitForTimeout(300);
}
async function shot(page: Page, name: string, width: number, theme: string) {
  // No pointer resting on a control: its hover is not the state.
  await page.mouse.move(1, 1);
  await settled(page);
  const path = `${OUT}/${name}-${width}-${theme}.png`;
  await page.screenshot({ path });
  shots.push(path);
}
/** The shift since the last reset (an action's own, without its input). */
async function shiftSince(page: Page) {
  await page.waitForTimeout(700);
  return page.evaluate(() => {
    const w = window as unknown as { __shift: number };
    const value = w.__shift;
    w.__shift = 0;
    return value;
  });
}
const resetShift = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { __shift: number }).__shift = 0;
  });

const sheet = (page: Page) => page.locator('[data-pay="choose"]');
const how = (page: Page) =>
  page.getByRole("radiogroup", { name: "How to pay" });
const tabOn = async (page: Page) =>
  (await how(page)
    .getByRole("radio", { name: "Education funds" })
    .getAttribute("aria-checked")) === "true"
    ? "esa"
    : "card";
const funds = (page: Page) => page.locator('[data-method="esa"]');
const stepNow = async (page: Page) =>
  (
    await funds(page)
      .getByText(/^Step \d of 3$/)
      .textContent()
  )?.trim();
/** "Choose your plan" open and settled, its title and tabs in place. */
async function opened(page: Page, label: string) {
  await sheet(page).waitFor();
  await how(page).waitFor();
  await settled(page);
  check(
    `${label}: "Choose your plan"`,
    (await page
      .getByRole("dialog")
      .getByRole("heading", { name: "Choose your plan" })
      .count()) === 1,
  );
  return new URL(page.url()).pathname;
}
/** On screen whole, at its place, nothing over it: the window's own view,
 * the sheet not scrolled. */
async function onScreen(page: Page, target: Locator) {
  return target.evaluate((el) => {
    const box = el.getBoundingClientRect();
    if (box.height === 0 || box.top < 0 || box.bottom > innerHeight)
      return false;
    for (let up = el.parentElement; up; up = up.parentElement)
      if (up.scrollTop > 0) return false;
    const hit = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    );
    return !!hit && (el === hit || el.contains(hit));
  });
}
async function openFromMenu(page: Page) {
  await page.getByRole("button", { name: "Open AMP menu" }).first().click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Plans", exact: true })
    .click();
}
/** The education-funds step's primary action (Plan's, Name's). */
const fundsPrimary = (page: Page) =>
  funds(page).getByRole("button", { name: /^(Continue|Create invoice)$/ });

/** The education-funds steps: the stepper, a step of it, its strip. */
const stepper = (page: Page) =>
  funds(page).getByRole("navigation", { name: "Education funds" });
const doneStep = (page: Page, name: "Program" | "Plan") =>
  stepper(page).getByRole("button", { name, exact: true });
const change = (page: Page, step: "program" | "plan") =>
  funds(page).locator(`[data-pay-change="${step}"]`);
/** Seen, whole, and a 44 px target at least. */
async function target(control: Locator) {
  const box = await control.boundingBox();
  return (
    !!box &&
    box.height >= 44 &&
    box.width >= 44 &&
    (await control.isVisible()) &&
    (await control.isEnabled())
  );
}
/** The stepper and its strip: each step's name shown (whole, one line),
 * no band over the wizard's gap between them, and the strip's three parts
 * one shape (equal columns, tops aligned, at most two lines each, nothing
 * cut). */
async function stepsRead(page: Page) {
  return stepper(page).evaluate((nav) => {
    const strip = nav.parentElement!.querySelector("[data-pay-instant]")!;
    const names = [...nav.querySelectorAll("li > *")].map((step) => {
      const name = step.lastElementChild as HTMLElement;
      const box = name.getBoundingClientRect();
      return {
        text: name.textContent,
        shown: box.width > 1 && box.height > 1,
        whole: name.scrollWidth <= name.clientWidth,
      };
    });
    const gap =
      strip.getBoundingClientRect().top - nav.getBoundingClientRect().bottom;
    const token = parseFloat(getComputedStyle(nav.parentElement!).rowGap);
    const parts = [...strip.children].map((part) => {
      const box = part.getBoundingClientRect();
      const words = part.lastElementChild as HTMLElement;
      const lines = Math.round(
        words.getBoundingClientRect().height /
          parseFloat(getComputedStyle(words).lineHeight),
      );
      return {
        top: box.top,
        width: box.width,
        lines,
        whole: part.scrollWidth <= part.clientWidth,
      };
    });
    const phone = innerWidth < 560;
    return {
      named: names.every((n) => n.shown && n.whole),
      gap,
      token,
      tops:
        Math.max(...parts.map((p) => p.top)) -
        Math.min(...parts.map((p) => p.top)),
      widths:
        Math.max(...parts.map((p) => p.width)) -
        Math.min(...parts.map((p) => p.width)),
      lines: parts.map((p) => p.lines),
      whole: parts.every((p) => p.whole),
      phone,
      names,
    };
  });
}
/** Change's words end at the tabs' right edge, and the row keeps its
 * height (the target reaches into its padding). */
async function changeAligned(page: Page, step: "program" | "plan") {
  const tabs = await how(page).boundingBox();
  return change(page, step).evaluate((button, right) => {
    const range = document.createRange();
    range.selectNodeContents(button);
    const words = range.getBoundingClientRect();
    // The row as tall as its value needs: Change adds nothing, and the
    // value keeps one line.
    const row = button.closest("div")!;
    const value = row.querySelector("dd")!;
    const line = parseFloat(getComputedStyle(value).lineHeight);
    const pad = parseFloat(getComputedStyle(row).paddingTop) * 2 + 1;
    const tall = value.getBoundingClientRect().height;
    return (
      Math.abs(words.right - right) <= 1.5 &&
      row.getBoundingClientRect().height <= tall + pad + 0.5 &&
      tall < 2 * line
    );
  }, tabs!.x + tabs!.width);
}

/** Every frame from now until `stop`: the tab selected, the funds step,
 * the program the Plan step shows, and which program tiles are checked. */
async function watchFrames(page: Page) {
  // A string, so the bundler's name helpers never reach the page.
  await page.evaluate(`(() => {
    window.__frames = [];
    window.__watching = true;
    function sample() {
      const panel = document.querySelector('[data-method="esa"]');
      const tab =
        [...document.querySelectorAll('[role="radio"][aria-checked="true"]')]
          .map((radio) => (radio.textContent || "").trim())
          .find((text) => text === "Card" || text === "Education funds") ||
        null;
      const count = panel && panel.querySelector("nav p");
      const shown = panel && panel.querySelector("[data-pay-program]");
      window.__frames.push({
        tab,
        step: count ? (count.textContent.match(/Step \\d of 3/) || [null])[0] : null,
        program: shown ? shown.getAttribute("data-pay-program") : null,
        checked: panel
          ? [...panel.querySelectorAll('[role="radio"][aria-checked="true"]')].map(
              (tile) => (tile.textContent || "").trim(),
            )
          : [],
      });
      if (window.__watching) requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  })()`);
}
async function stopFrames(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as {
      __frames: {
        tab: string | null;
        step: string | null;
        program: string | null;
        checked: string[];
      }[];
      __watching: boolean;
    };
    w.__watching = false;
    return w.__frames;
  });
}

let context: BrowserContext | null = null;
try {
  for (const theme of THEMES)
    for (const width of WIDTHS) {
      const at = `${width} ${theme}`;
      const phone = width === 390;

      // The parent without a program: in from the checkpoint card, Card
      // first, then the whole education-funds wizard, the program chosen
      // and changed, a refresh at each step.
      {
        await setProgram(card.accountId, null);
        await used(card.accountId, 30, 1);
        const s = await signedIn(card.email, width, theme);
        context = s.context;
        const { page } = s;
        await page.goto(`${origin}/`);
        const ask = page.locator('[data-ask="30"]');
        await ask.waitFor();
        await themed(page, theme);
        const today = new URL(page.url()).pathname;
        await ask.getByRole("link", { name: "See plans" }).click();
        const sheetAt = await opened(page, `${at} parent, from the card`);
        check(
          `${at} the card's See plans opens the sheet over Today, for Jordan`,
          sheetAt === `${today}/pay/${card.learnerId}`,
          sheetAt,
        );
        await themed(page, theme);
        check(
          `${at} no program: the sheet opens on Card`,
          (await tabOn(page)) === "card",
        );
        const pitch = await sheet(page).locator("[data-pay-pitch]").innerText();
        check(
          `${at} for Jordan, his free problems left, then three lines, no price`,
          (await page
            .getByRole("dialog")
            .getByText("For Jordan · 70 free problems left")
            .count()) === 1 &&
            (await sheet(page).locator("[data-pay-pitch] li").count()) === 3 &&
            !/\$/.test(pitch),
          pitch,
        );
        check(
          `${at} the Card tab shows nothing of education funds`,
          !(
            await sheet(page).locator('[data-method="card"]').innerText()
          ).match(/invoice|ESA|EFA/i),
        );
        await fits(page, `${at} sheet (card)`);
        check(
          `${at} the sheet opens without a shift`,
          (await shiftSince(page)) < 0.01,
        );
        const toStripe = sheet(page).getByRole("button", {
          name: /Continue to payment|Resume checkout/,
        });
        if (phone)
          check(
            `${at} Card's Continue to payment is on screen without scrolling`,
            await onScreen(page, toStripe),
          );
        await shot(page, "card-tab-from-ask-card", width, theme);
        // Education funds: Program first (no program to show).
        await resetShift(page);
        await how(page).getByRole("radio", { name: "Education funds" }).click();
        await settled(page);
        check(
          `${at} no program: Education funds starts at Program`,
          (await stepNow(page)) === "Step 1 of 3",
        );
        check(
          `${at} no program is shown as chosen`,
          (await funds(page)
            .locator('[role=radio][aria-checked="true"]')
            .count()) === 0,
        );
        check(
          `${at} the funds tab shows nothing of the card plans`,
          !/Stripe|Renews/.test(await funds(page).innerText()),
        );
        if (phone)
          check(
            `${at} Education funds' first choice is on screen without scrolling`,
            await onScreen(page, funds(page).getByRole("radio").last()),
          );
        check(
          `${at} switching tabs moves nothing`,
          (await shiftSince(page)) < 0.01,
        );
        {
          const read = await stepsRead(page);
          check(
            `${at} every step's name shows under its bar, whole`,
            read.named,
            read.names,
          );
          check(
            `${at} no band between the steps and the strip over the wizard's gap`,
            read.gap <= read.token + 0.5,
            read,
          );
          check(
            // A phone: equal columns, two lines each; wider: one line each.
            `${at} the strip's three parts are one shape`,
            read.tops <= 0.5 &&
              read.whole &&
              (read.phone
                ? read.widths <= 1 && read.lines.every((n) => n === 2)
                : read.lines.every((n) => n === 1)),
            read,
          );
        }
        await fits(page, `${at} funds step 1`);
        await shot(page, "funds-1-no-program", width, theme);
        await page.reload();
        await opened(page, `${at} refresh at Program`);
        await themed(page, theme);
        check(
          `${at} a refresh at Program keeps the tab and step`,
          (await tabOn(page)) === "esa" &&
            (await stepNow(page)) === "Step 1 of 3",
        );
        check(
          `${at} a cold sheet says the free problems left too`,
          (await page
            .getByRole("dialog")
            .getByText("For Jordan · 70 free problems left")
            .count()) === 1,
        );
        // Choose Arkansas: saved to the account, on to Plan.
        await resetShift(page);
        await funds(page)
          .getByRole("radio", { name: /Arkansas/ })
          .click();
        await funds(page).getByText("Step 2 of 3").waitFor();
        await settled(page);
        check(
          `${at} the Program step's choice is the account's`,
          (await programOf(card.accountId)) === "ar-efa",
        );
        check(
          `${at} Program to Plan moves nothing below`,
          (await shiftSince(page)) < 0.01,
        );
        check(
          `${at} Plan: the done Program step is a 44 px target, named`,
          await target(doneStep(page, "Program")),
        );
        check(
          `${at} Plan: Change on the program's row, a 44 px target at the tabs' edge`,
          (await target(change(page, "program"))) &&
            (await changeAligned(page, "program")),
        );
        await shot(page, "funds-2-chose-program", width, theme);
        await page.reload();
        await opened(page, `${at} refresh at Plan`);
        await themed(page, theme);
        check(
          `${at} a refresh at Plan keeps the tab, step and program`,
          (await tabOn(page)) === "esa" &&
            (await stepNow(page)) === "Step 2 of 3" &&
            (
              await funds(page).locator("[data-pay-program]").innerText()
            ).includes("Arkansas EFA"),
        );
        await funds(page).getByRole("button", { name: "Continue" }).click();
        await funds(page).getByText("Step 3 of 3").waitFor();
        const name = await funds(page).innerText();
        check(
          `${at} Name: the program chosen, and access starts as the invoice is made`,
          /Arkansas EFA/.test(name) &&
            /full access\s+as soon as it’s created/.test(name),
          name,
        );
        await fits(page, `${at} funds step 3`);
        await shot(page, "funds-3-chose-program", width, theme);
        await page.reload();
        await opened(page, `${at} refresh at Name`);
        await themed(page, theme);
        check(
          `${at} a refresh at Name keeps the step`,
          (await stepNow(page)) === "Step 3 of 3",
        );
        check(
          `${at} Name: Program and Plan are done steps, 44 px targets`,
          (await target(doneStep(page, "Program"))) &&
            (await target(doneStep(page, "Plan"))),
        );
        check(
          `${at} Name: Change on each row, 44 px targets at the tabs' edge`,
          (await target(change(page, "program"))) &&
            (await target(change(page, "plan"))) &&
            (await changeAligned(page, "program")) &&
            (await changeAligned(page, "plan")),
        );
        // Change the plan: back to Plan with Annual still chosen; Monthly,
        // and the name typed stays.
        const nameField = funds(page).getByLabel(
          "Student’s name on the invoice",
        );
        await nameField.fill("Jordan Lee");
        await change(page, "plan").click();
        check(
          `${at} Change on Plan goes to Plan, the plan still chosen`,
          (await stepNow(page)) === "Step 2 of 3" &&
            (await funds(page)
              .getByRole("radio", { name: /Annual/ })
              .getAttribute("aria-checked")) === "true",
        );
        await funds(page)
          .getByRole("radio", { name: /Monthly/ })
          .click();
        await funds(page).getByRole("button", { name: "Continue" }).click();
        await funds(page).getByText("Step 3 of 3").waitFor();
        check(
          `${at} the new plan is on Name, the name typed kept`,
          /Monthly/.test(await funds(page).locator("dl").innerText()) &&
            (await nameField.inputValue()) === "Jordan Lee",
        );
        // Change the program: back to Program, Arkansas still chosen; the
        // same program again goes on to Plan with Monthly kept.
        await change(page, "program").click();
        check(
          `${at} Change on Program goes to Program, its choice shown`,
          (await stepNow(page)) === "Step 1 of 3" &&
            (await funds(page)
              .getByRole("radio", { name: /Arkansas/ })
              .getAttribute("aria-checked")) === "true",
        );
        await funds(page)
          .getByRole("radio", { name: /Arkansas/ })
          .click();
        await funds(page).getByText("Step 2 of 3").waitFor();
        check(
          `${at} the same program again goes on to Plan, Monthly kept`,
          (await funds(page)
            .getByRole("radio", { name: /Monthly/ })
            .getAttribute("aria-checked")) === "true" &&
            (await programOf(card.accountId)) === "ar-efa",
        );
        // From Name, the done Plan step goes to Plan too.
        await funds(page).getByRole("button", { name: "Continue" }).click();
        await funds(page).getByText("Step 3 of 3").waitFor();
        await doneStep(page, "Plan").click();
        check(
          `${at} the done Plan step goes to Plan, Monthly kept`,
          (await stepNow(page)) === "Step 2 of 3" &&
            (await funds(page)
              .getByRole("radio", { name: /Monthly/ })
              .getAttribute("aria-checked")) === "true",
        );
        await funds(page)
          .getByRole("radio", { name: /Annual/ })
          .click();
        await funds(page).getByRole("button", { name: "Continue" }).click();
        await funds(page).getByText("Step 3 of 3").waitFor();
        check(
          `${at} back at Name, the name typed is still there`,
          (await nameField.inputValue()) === "Jordan Lee",
        );
        // Change the program mid-flow: the Program step, New Hampshire.
        await funds(page)
          .getByRole("button", { name: "Program", exact: true })
          .click();
        check(
          `${at} the done Program step goes back, its choice shown`,
          (await stepNow(page)) === "Step 1 of 3" &&
            (await funds(page)
              .getByRole("radio", { name: /Arkansas/ })
              .getAttribute("aria-checked")) === "true",
        );
        await funds(page)
          .getByRole("radio", { name: /New Hampshire/ })
          .click();
        await funds(page).getByText("Step 2 of 3").waitFor();
        await funds(page).getByRole("button", { name: "Continue" }).click();
        await funds(page).getByText("Step 3 of 3").waitFor();
        check(
          `${at} the program changed mid-flow is the one on the invoice and the account's`,
          /New Hampshire EFA/.test(await funds(page).innerText()) &&
            (await programOf(card.accountId)) === "nh-efa",
        );
        // Card never erases it.
        await how(page).getByRole("radio", { name: "Card" }).click();
        await how(page).getByRole("radio", { name: "Education funds" }).click();
        check(
          `${at} Card and back keeps the program`,
          /New Hampshire EFA/.test(await funds(page).innerText()) &&
            (await programOf(card.accountId)) === "nh-efa",
        );
        // A failed save: back to Program, said in its reserved line.
        await funds(page)
          .getByRole("button", { name: "Program", exact: true })
          .click();
        await page.route("**/api/v1/me/funded-program", (route) =>
          route.fulfill({ status: 503, body: "{}" }),
        );
        await resetShift(page);
        await funds(page)
          .getByRole("radio", { name: /Arizona/ })
          .click();
        await funds(page)
          .getByText(/That didn’t save/)
          .waitFor();
        check(
          `${at} a failed save stays on Program and moves nothing`,
          (await stepNow(page)) === "Step 1 of 3" &&
            (await shiftSince(page)) < 0.01 &&
            (await programOf(card.accountId)) === "nh-efa",
        );
        await shot(page, "error-program-not-saved", width, theme);
        await page.unroute("**/api/v1/me/funded-program");
        check(`${at} parent: no page errors`, !s.errors.length, s.errors);
        await context.close();
      }

      // The other ways in for the same parent, each to the same sheet.
      {
        await setProgram(card.accountId, null);
        const s = await signedIn(card.email, width, theme);
        context = s.context;
        const { page } = s;
        await page.goto(`${origin}/`);
        await page.locator("main").waitFor();
        await themed(page, theme);
        const today = new URL(page.url()).pathname;
        const family = today.split("/")[2]!;
        const ways: [string, string, () => Promise<void>][] = [
          ["menu", `${today}/pay/${card.learnerId}`, () => openFromMenu(page)],
          [
            "settings",
            `/family/${family}/settings/pay/${card.learnerId}`,
            async () => {
              await page.goto(`${origin}/family/${family}/settings`);
              await page.locator("[data-choose-plan]").click();
            },
          ],
          [
            "an older Plans address",
            `${today}/pay/${card.learnerId}`,
            () => page.goto(`${origin}${today}/plans`).then(() => undefined),
          ],
        ];
        for (const [way, lands, go] of ways) {
          if (way !== "menu") await page.goto(`${origin}${today}`);
          await page.locator("main").waitFor();
          await go();
          const sheetAt = await opened(page, `${at} from ${way}`);
          await themed(page, theme);
          check(`${at} ${way} opens the one sheet`, sheetAt === lands, sheetAt);
          await shot(page, `in-${way.replace(/\W+/g, "-")}`, width, theme);
        }
        // The workbook day's ask.
        const d = new Date();
        const day = [
          d.getFullYear(),
          String(d.getMonth() + 1).padStart(2, "0"),
          String(d.getDate()).padStart(2, "0"),
        ].join("-");
        await page.goto(
          `${origin}/learners/${card.learnerId}/workbooks/${day}`,
        );
        const workbook = page
          .getByRole("dialog")
          .locator('[data-ask="workbook"]');
        await workbook.waitFor();
        await themed(page, theme);
        await workbook.getByRole("link", { name: "See plans" }).click();
        await opened(page, `${at} from the workbook ask`);
        await shot(page, "in-workbook-ask", width, theme);
        // The pause at 100: Continue with AMP is the way in.
        await used(card.accountId, 100, 1);
        await page.goto(`${origin}/practice/${card.learnerId}`);
        const pause = page
          .locator('[data-allowance-pause="problems"]')
          .filter({ visible: true });
        await pause.first().waitFor();
        await page
          .locator("[data-pause-offer] p:not(.amp-skeleton)")
          .first()
          .waitFor();
        await themed(page, theme);
        const words = await pause.first().innerText();
        check(
          `${at} the pause: offer, guarantee, one way on, the scholarship line`,
          /\$599/.test(words) &&
            /money.back guarantee/.test(words) &&
            !/See plans/.test(words) &&
            /Cost in the way\?/.test(words),
          words,
        );
        await shot(page, "pause-parent", width, theme);
        await pause
          .first()
          .getByRole("button", { name: "Continue with AMP" })
          .click();
        await opened(page, `${at} from the pause`);
        await themed(page, theme);
        check(
          `${at} the pause's sheet says no free problems are left`,
          (await page
            .getByRole("dialog")
            .getByText("For Jordan · No free problems left")
            .count()) === 1,
        );
        await shot(page, "in-pause", width, theme);
        await used(card.accountId, 30, 1);
        // Loading: the sheet's reads held back on a cold open.
        await page.route("**/api/v1/funding/**", async (route) => {
          await new Promise((resolve) => setTimeout(resolve, 6_000));
          await route.continue().catch(() => undefined);
        });
        await page.goto(`${origin}${today}/pay/${card.learnerId}`);
        await page.waitForTimeout(2_500);
        await themed(page, theme);
        const path = `${OUT}/loading-${width}-${theme}.png`;
        await page.screenshot({ path });
        shots.push(path);
        await resetShift(page);
        await opened(page, `${at} after loading`);
        check(
          `${at} the loaded sheet replaces its wait without a shift`,
          (await shiftSince(page)) < 0.01,
        );
        await page.unroute("**/api/v1/funding/**");
        // Once, last (a started checkout says "Resume checkout" after):
        // the card path to the Stripe handoff.
        if (theme === THEMES.at(-1) && width === WIDTHS.at(-1)) {
          await sheet(page)
            .getByRole("button", {
              name: /Continue to payment|Resume checkout/,
            })
            .click();
          await page.waitForURL(/\/__checkout\?id=/);
          check(
            `${at} Continue to payment hands off to checkout`,
            (await page.title()) === "Test checkout",
          );
        }
        check(`${at} ways in: no page errors`, !s.errors.length, s.errors);
        await context.close();
      }

      // The ESA parent: the sheet opens on Education funds past Program.
      {
        await setProgram(esa.accountId, "az-esa");
        const s = await signedIn(esa.email, width, theme);
        context = s.context;
        const { page } = s;
        await page.goto(`${origin}/`);
        await page
          .locator('[data-ask="30"] [data-ask-offer]:not(.amp-skeleton)')
          .waitFor();
        check(
          `${at} ESA parent: the card names the program, by invoice`,
          /paid from your Arizona ESA by invoice/.test(
            await page.locator('[data-ask="30"]').innerText(),
          ),
        );
        await openFromMenu(page);
        await opened(page, `${at} ESA parent`);
        await themed(page, theme);
        check(
          `${at} ESA parent: the sheet opens on Education funds`,
          (await tabOn(page)) === "esa",
        );
        check(
          `${at} ESA parent: past Program, at Plan`,
          (await stepNow(page)) === "Step 2 of 3",
        );
        check(
          `${at} ESA parent: Program is done and a tap back, and Change on its row`,
          (await target(doneStep(page, "Program"))) &&
            (await target(change(page, "program"))),
        );
        check(
          `${at} ESA parent: at Plan, one line says access starts with the invoice`,
          /Full access starts as soon as you create the invoice\. Arizona ESA pays it after\./.test(
            await funds(page).locator("[data-pay-plan-starts]").innerText(),
          ) && (await funds(page).locator("[data-pay-instant]").count()) === 0,
        );
        if (phone)
          check(
            `${at} ESA parent: Plan's Continue is on screen without scrolling`,
            await onScreen(page, fundsPrimary(page)),
          );
        check(
          `${at} ESA parent: opens without a shift`,
          (await shiftSince(page)) < 0.01,
        );
        await fits(page, `${at} funds step 2 (known)`);
        await shot(page, "funds-2-known-program", width, theme);
        await page.reload();
        await opened(page, `${at} ESA parent: a cold sheet`);
        await themed(page, theme);
        check(
          `${at} ESA parent: a cold sheet opens on Education funds, at Plan`,
          (await tabOn(page)) === "esa" &&
            (await stepNow(page)) === "Step 2 of 3",
        );
        await funds(page).getByRole("button", { name: "Continue" }).click();
        await funds(page).getByText("Step 3 of 3").waitFor();
        check(
          `${at} ESA parent: Name says Arizona ESA`,
          /Arizona ESA/.test(await funds(page).innerText()),
        );
        await shot(page, "funds-3-known-program", width, theme);
        await page.reload();
        await opened(page, `${at} ESA parent: refresh at Name`);
        await themed(page, theme);
        check(
          `${at} ESA parent: a refresh at Name keeps it`,
          (await stepNow(page)) === "Step 3 of 3",
        );
        await funds(page)
          .getByRole("button", { name: "Program", exact: true })
          .click();
        check(
          `${at} ESA parent: Program shows Arizona chosen`,
          (await funds(page)
            .getByRole("radio", { name: /Arizona/ })
            .getAttribute("aria-checked")) === "true",
        );
        await shot(page, "funds-1-known-program", width, theme);
        // A known program changed to another, its save held 2 s: every
        // frame from the press keeps Education funds; Program shows the
        // tile pressed while it saves; Plan then shows the new program,
        // never the old one.
        await page.route("**/api/v1/me/funded-program", async (route) => {
          await new Promise((done) => setTimeout(done, 2_000));
          await route.continue();
        });
        await watchFrames(page);
        await funds(page)
          .getByRole("radio", { name: /Arkansas/ })
          .click();
        await funds(page)
          .locator('[data-pay-program="ar-efa"]')
          .waitFor({ timeout: 10_000 });
        await page.waitForTimeout(300);
        {
          const frames = await stopFrames(page);
          const saving = frames.filter((f) => f.step === "Step 1 of 3");
          const plan = frames.filter((f) => f.step === "Step 2 of 3");
          check(
            `${at} known → another, slow save: Education funds in every frame`,
            frames.length > 60 &&
              frames.every((f) => f.tab === "Education funds"),
            {
              frames: frames.length,
              tabs: [...new Set(frames.map((f) => f.tab))],
            },
          );
          check(
            `${at} known → another, slow save: Program, the pressed tile chosen, then Plan with it`,
            frames.every(
              (f) => f.step === "Step 1 of 3" || f.step === "Step 2 of 3",
            ) &&
              saving.length > 30 &&
              // Before the press, Arizona; from it, only the tile pressed.
              saving
                .slice(
                  saving.findIndex((f) =>
                    f.checked.some((t) => t.startsWith("Arkansas")),
                  ),
                )
                .every(
                  (f) =>
                    f.checked.length === 1 &&
                    f.checked[0]!.startsWith("Arkansas"),
                ) &&
              saving.some((f) =>
                f.checked.some((t) => t.startsWith("Arkansas")),
              ) &&
              plan.length > 0 &&
              plan.every((f) => f.program === "ar-efa") &&
              // Once Plan shows, it stays: no frame goes back to Program.
              frames
                .slice(frames.findIndex((f) => f.step === "Step 2 of 3"))
                .every((f) => f.step === "Step 2 of 3"),
            {
              steps: [...new Set(frames.map((f) => f.step))],
              programs: [...new Set(plan.map((f) => f.program))],
              saving: saving.length,
              // The checked tiles, run by run.
              checked: saving
                .map((f) => f.checked.join("+"))
                .filter((v, i, all) => i === 0 || v !== all[i - 1]),
            },
          );
          check(
            `${at} known → another: the account pays with Arkansas`,
            (await programOf(esa.accountId)) === "ar-efa",
          );
        }
        await page.unroute("**/api/v1/me/funded-program");
        // The same program again: on to Plan, Education funds throughout.
        await change(page, "program").click();
        await watchFrames(page);
        await funds(page)
          .getByRole("radio", { name: /Arkansas/ })
          .click();
        await funds(page).getByText("Step 2 of 3").waitFor();
        await page.waitForTimeout(300);
        {
          const frames = await stopFrames(page);
          check(
            `${at} the same program again: Education funds in every frame, Plan with it`,
            frames.every((f) => f.tab === "Education funds") &&
              frames
                .filter((f) => f.step === "Step 2 of 3")
                .every((f) => f.program === "ar-efa"),
            frames.slice(0, 5),
          );
        }
        // A save that fails: Program stays, the error said, the tab kept.
        await change(page, "program").click();
        await page.route("**/api/v1/me/funded-program", (route) =>
          route.fulfill({ status: 503, body: "{}" }),
        );
        await watchFrames(page);
        await funds(page)
          .getByRole("radio", { name: /New Hampshire/ })
          .click();
        await funds(page)
          .getByText(/That didn’t save/)
          .waitFor();
        await page.waitForTimeout(300);
        {
          const frames = await stopFrames(page);
          check(
            `${at} known → another, failed save: Education funds and Program in every frame`,
            frames.every(
              (f) => f.tab === "Education funds" && f.step === "Step 1 of 3",
            ) && (await programOf(esa.accountId)) === "ar-efa",
            {
              tabs: [...new Set(frames.map((f) => f.tab))],
              steps: [...new Set(frames.map((f) => f.step))],
            },
          );
        }
        await page.unroute("**/api/v1/me/funded-program");
        check(`${at} ESA parent: no page errors`, !s.errors.length, s.errors);
        await context.close();
      }

      // The adult: her own checkpoint, the menu's Plans, monthly first.
      {
        await used(adult.accountId, 30);
        const s = await signedIn(adult.email, width, theme);
        context = s.context;
        const { page } = s;
        await page.goto(`${origin}/me`);
        await page
          .locator('[data-ask="30"] [data-ask-offer]:not(.amp-skeleton)')
          .waitFor();
        await themed(page, theme);
        await openFromMenu(page);
        const at_ = await opened(page, `${at} adult`);
        await themed(page, theme);
        check(
          `${at} adult: over her own page, where she was`,
          /^\/me\/pay\//.test(at_),
          at_,
        );
        check(
          `${at} adult: for her own practice`,
          (await page
            .getByRole("dialog")
            .getByText("For your own practice")
            .count()) > 0,
        );
        if (phone)
          check(
            `${at} adult: Continue to payment on screen without scrolling`,
            await onScreen(
              page,
              sheet(page).getByRole("button", {
                name: /Continue to payment|Resume checkout/,
              }),
            ),
          );
        await shot(page, "card-tab-adult", width, theme);
        check(`${at} adult: no page errors`, !s.errors.length, s.errors);
        await context.close();
      }

      // The teacher in a pilot: the school card, and no plan ask.
      {
        const s = await signedIn(teacher.email, width, theme);
        context = s.context;
        const { page } = s;
        await practiced(false);
        await page.goto(
          `${origin}/school/${school.id}/classes/${klass.id}/today`,
        );
        const schoolCard = page.locator('[data-ask="school"]');
        // Nothing to show a school before the class has practiced.
        await page.locator("main h1").first().waitFor();
        await settled(page);
        check(
          `${at} teacher: no school card before the class has practiced`,
          (await schoolCard.count()) === 0,
        );
        await practiced(true);
        await page.reload();
        await schoolCard.waitFor();
        check(
          `${at} teacher: the school card, to the two doors on /schools`,
          (await schoolCard
            .getByRole("link", { name: "For schools" })
            .getAttribute("href")) === "/schools#ways",
        );
        check(
          `${at} teacher: no plan ask`,
          (await page.locator("[data-ask-plans]").count()) === 0,
        );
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
  JSON.stringify({ passed: [...passed], failures, shots }, null, 2),
);
console.log(
  JSON.stringify(
    { passed: passed.size, failures, screenshots: shots.length, out: OUT },
    null,
    2,
  ),
);
if (failures.length) process.exit(1);
