/**
 * What the education-funds tab of "Choose your plan" promises, and the
 * invoice page after it, for the two accounts it can be (docs/funded-
 * purchases.md, "Access while payment is pending"):
 *
 * - fresh: an invoice starts access while Arizona ESA pays, so the line
 *   under the plan's Continue, the strip at the Program step and the note
 *   under Create invoice say practice starts at once, and the invoice page
 *   says the learner has full access now;
 * - limit: three earlier invoices started that access and were cancelled
 *   unpaid (the limit, pending-access.ts), so nothing promises access: the
 *   note says the invoice is emailed and practice starts when the program
 *   pays, and the invoice page says so without a Start learning button.
 *
 * And the public invoice form, signed out: it may promise a start today,
 * and names no one.
 *
 * The server answers which with the account's invoices
 * (`pendingAccessLimits`), held back here so it arrives late: the sheet shows
 * its placeholder, then the right words, with no layout shift and no
 * sideways scroll, at each width and theme. Synthetic accounts on the local
 * purchase preview only; every browser is marked driven and sealed from
 * production (scripts/lib/driven-browser.ts). Every invoice is made in the
 * preview's own database.
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npx tsx scripts/verify-funds-pay-sheet-ui.ts \
 *     [--widths 320,390,768,1280] [--themes light,dark] [--out dir] [--port 5126]
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium as rawChromium, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { markDriven, sealedFromProduction } from "./lib/driven-browser";
import { purchasePreview } from "./purchase-preview-fixture";
import { FUNDED_PENDING_LIMIT } from "../src/funding-purchase/pending-access";

const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const WIDTHS = (argument("widths") ?? "320,390,768,1280")
  .split(",")
  .map(Number);
const THEMES = (argument("themes") ?? "light,dark").split(",");
const OUT = argument("out") ?? "artifacts/funds-pay-sheet-ui";
await mkdir(OUT, { recursive: true });
const heightFor = (width: number) =>
  width <= 430 ? 844 : width < 1024 ? 1024 : 900;

const fixture = await purchasePreview(Number(argument("port") ?? 5126));
const { db, origin, app } = fixture;
const browser = await secureChromium(rawChromium).launch();
const failures: string[] = [];
let passed = 0;
const check = (label: string, ok: boolean, detail: unknown = "") => {
  if (ok) passed++;
  else failures.push(`${label}: ${JSON.stringify(detail).slice(0, 400)}`);
};

type State = "fresh" | "limit";
const personas: Record<State, (typeof fixture.personas)[number]> = {
  fresh: fixture.personas.find((entry) => entry.key === "invoice")!,
  limit: fixture.personas.find((entry) => entry.key === "returning")!,
};
const NAMES: Record<State, string> = { fresh: "Casey", limit: "Jordan" };
for (const persona of Object.values(personas))
  await db.query(
    `INSERT INTO amp_account_programs(account_id,program,source) VALUES($1,'az-esa','account')
     ON CONFLICT (account_id) DO UPDATE SET program='az-esa',source='account'`,
    [persona.accountId],
  );

/** The limit account's history, through the real routes: an invoice that
 * started its access, then was cancelled unpaid. */
async function startAndCancel(persona: (typeof fixture.personas)[number]) {
  const headers = { origin, authorization: `Bearer ${persona.token}` };
  const offers = await app.inject(
    "/api/v1/funding/invoice-offers?program=az-esa",
  );
  const offer = (
    offers.json() as { offers: { id: string; revision: string }[] }
  ).offers[0]!;
  const made = await app.inject({
    method: "POST",
    url: "/api/v1/funding/invoices",
    headers: { origin },
    payload: {
      offerId: offer.id,
      offerRevision: offer.revision,
      parentEmail: persona.email,
      studentBillingName: "Jordan Fixture",
      idempotencyKey: crypto.randomUUID(),
    },
  });
  assert.equal(made.statusCode, 200, made.body);
  const invoiceId = (made.json() as { invoiceId: string }).invoiceId;
  const claim = await app.inject({
    method: "POST",
    url: `/api/v1/funding/invoices/${invoiceId}/claim`,
    headers,
    payload: { learnerId: persona.learnerId },
  });
  assert.equal(claim.statusCode, 200, claim.body);
  assert.equal(
    (claim.json() as { fundedPending?: { status: string } }).fundedPending
      ?.status,
    "funded-pending",
    "the earlier invoice started the access",
  );
  const cancel = await app.inject({
    method: "POST",
    url: `/api/v1/funding/requests/${invoiceId}/status`,
    headers,
    payload: { status: "cancelled" },
  });
  assert.equal(cancel.statusCode, 200, cancel.body);
}
for (let i = 0; i < FUNDED_PENDING_LIMIT; i++)
  await startAndCancel(personas.limit);
for (const [state, persona] of Object.entries(personas) as [
  State,
  (typeof personas)[State],
][]) {
  const listed = await app.inject({
    url: "/api/v1/funding/invoices",
    headers: { origin, authorization: `Bearer ${persona.token}` },
  });
  check(
    `${state}: the server says what the invoice gives`,
    JSON.stringify(
      (listed.json() as { pendingAccessLimits: unknown[] }).pendingAccessLimits,
    ) ===
      JSON.stringify(
        state === "limit" ? [{ programId: "az-esa", learnerId: null }] : [],
      ),
    listed.body,
  );
}

async function open(state: State, width: number, theme: string) {
  const context = await browser.newContext({
    viewport: { width, height: heightFor(width) },
    colorScheme: theme as "light" | "dark",
    ...sealedFromProduction(),
  });
  await markDriven(context);
  const login = await context.request.post(`${origin}/api/auth/sign-in/email`, {
    headers: { origin },
    data: { email: personas[state].email, password: fixture.password },
  });
  assert.equal(login.status(), 200);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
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
const funds = (page: Page) => page.locator('[data-method="esa"]');
/** The Education funds tab, shown. */
async function onFunds(page: Page) {
  const tab = page
    .getByRole("radiogroup", { name: "How to pay" })
    .getByRole("radio", { name: "Education funds", exact: true });
  await tab.waitFor();
  if ((await tab.getAttribute("aria-checked")) !== "true") await tab.click();
  await funds(page).getByText("Step 2 of 3", { exact: true }).waitFor();
}
const shift = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __shift: number };
    const value = w.__shift;
    w.__shift = 0;
    return value;
  });
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
async function settled(page: Page) {
  await page.waitForFunction(
    () =>
      ![...document.querySelectorAll(".amp-skeleton,[aria-busy=true]")].some(
        (el) => (el as HTMLElement).offsetParent !== null,
      ),
    undefined,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(400);
}
async function shot(page: Page, name: string) {
  await page.mouse.move(1, 1);
  await settled(page);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}
const words = (text: string) => text.replace(/\s+/g, " ").trim();

const STRIP: Record<State, string[]> = {
  fresh: ["Create the invoice", "Start right away", "Your program pays"],
  limit: ["Create the invoice", "Your program pays", "Full access starts"],
};
/** Under the plan's Continue, where an account whose program is known starts. */
const PLAN: Record<State, string> = {
  fresh:
    "Full access starts as soon as you create the invoice. Arizona ESA pays it after.",
  limit:
    "Arizona ESA can take a few days to pay. Full access starts when it does.",
};
const note = (state: State, email: string) =>
  state === "fresh"
    ? `${NAMES.fresh} gets full access as soon as it’s created. We email the invoice to ${email}.`
    : `We email the invoice to ${email}. Arizona ESA can take a few days to pay. Full access starts when it does.`;

/** The sheet at Plan, then Name, its state arriving late. */
async function sheet(state: State, width: number, theme: string) {
  const at = `${state} ${width} ${theme}`;
  const { context, page, errors } = await open(state, width, theme);
  // The account's invoices (and with them, what an invoice gives) answer
  // late: until they do, nothing of the promise shows.
  let held = 0;
  await page.route("**/api/v1/funding/invoices", async (route) => {
    if (route.request().method() === "GET") {
      held++;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    await route.continue();
  });
  // The pay route asks for them before the sheet paints (pay/prefetch.ts):
  // while they are held, no word of what the invoice gives is on screen.
  await page.goto(`${origin}/continue/${personas[state].learnerId}`);
  for (let waited = 0; !held && waited < 60_000; waited += 100)
    await page.waitForTimeout(100);
  check(
    `${at}: while the answer is held, no promise shows`,
    held > 0 &&
      (await page
        .locator("[data-pay-instant], [data-pay-plan-starts]")
        .count()) === 0,
    held,
  );
  await page.locator('[data-pay="choose"]').waitFor();
  await themed(page, theme);
  await onFunds(page);
  await settled(page);
  check(`${at}: the account's invoices were held back`, held > 0, held);
  const promised = words(
    await funds(page).locator("[data-pay-plan-starts]").innerText(),
  );
  check(`${at}: the line under the plan`, promised === PLAN[state], promised);
  check(`${at}: Plan arrives without a shift`, (await shift(page)) < 0.01);
  check(`${at}: Plan has no sideways scroll`, (await sideways(page)) <= 1);
  await shot(page, `${state}-1-plan-${width}-${theme}`);
  // Back at Program, how it goes, in three parts; the same program again
  // goes on to the plan.
  await funds(page)
    .getByRole("button", { name: "Program", exact: true })
    .click();
  await funds(page).getByText("Step 1 of 3", { exact: true }).waitFor();
  const strip = (
    await funds(page).locator("[data-pay-instant] li").allInnerTexts()
  ).map(words);
  check(
    `${at}: the strip`,
    JSON.stringify(strip) === JSON.stringify(STRIP[state]),
    strip,
  );
  // Each part whole: at most two lines, nothing cut, inside its column.
  check(
    `${at}: the strip's parts are whole, two lines at most`,
    await funds(page)
      .locator("[data-pay-instant]")
      .evaluate((strip) =>
        [...strip.querySelectorAll("li")].every((part) => {
          const text = part.querySelector("span:not([class])") ?? part;
          const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
          const box = part.getBoundingClientRect();
          const edge = strip.getBoundingClientRect();
          return (
            part.scrollWidth <= part.clientWidth + 1 &&
            text.getBoundingClientRect().height <= lineHeight * 2 + 2 &&
            box.left >= edge.left - 1 &&
            box.right <= edge.right + 1
          );
        }),
      ),
  );
  check(`${at}: Program has no sideways scroll`, (await sideways(page)) <= 1);
  await shot(page, `${state}-1-program-${width}-${theme}`);
  await funds(page)
    .getByRole("radio", { name: /Arizona/ })
    .click();
  await funds(page).getByText("Step 2 of 3", { exact: true }).waitFor();
  await shift(page);
  await funds(page).getByRole("button", { name: "Continue" }).click();
  await funds(page).getByText("Step 3 of 3", { exact: true }).waitFor();
  await settled(page);
  const said = words(
    await funds(page).locator("[data-pay-starts]").innerText(),
  );
  check(
    `${at}: the note under Create invoice`,
    said === note(state, personas[state].email),
    said,
  );
  check(
    `${at}: the note is whole, inside the sheet`,
    await funds(page)
      .locator("[data-pay-starts]")
      .evaluate((el) => {
        const box = el.getBoundingClientRect();
        const sheet = el.closest("[data-pay]")!.getBoundingClientRect();
        return (
          el.scrollWidth <= el.clientWidth + 1 &&
          box.left >= sheet.left - 1 &&
          box.right <= sheet.right + 1
        );
      }),
  );
  check(`${at}: Name moves nothing below`, (await shift(page)) < 0.01);
  check(`${at}: Name has no sideways scroll`, (await sideways(page)) <= 1);
  await funds(page).locator("[data-pay-starts]").scrollIntoViewIfNeeded();
  await shot(page, `${state}-2-name-${width}-${theme}`);
  check(`${at}: no page errors`, errors.length === 0, errors);
  await context.close();
}

/** Create invoice, once per account: the invoice page says what was said. */
async function create(state: State) {
  const { context, page, errors } = await open(state, 390, "light");
  await page.goto(`${origin}/continue/${personas[state].learnerId}`);
  await onFunds(page);
  await funds(page).getByRole("button", { name: "Continue" }).click();
  await funds(page).getByRole("button", { name: "Create invoice" }).click();
  await page.locator('[data-pay="invoice"]').waitFor();
  await page.waitForURL(/\/invoice\/[0-9a-f-]{36}/);
  const path = new URL(page.url()).pathname;
  check(
    `${state}: creating the invoice raised no error`,
    errors.length === 0,
    errors,
  );
  await context.close();
  return path;
}

async function invoicePage(
  state: State,
  path: string,
  width: number,
  theme: string,
) {
  const at = `${state} ${width} ${theme} invoice`;
  const { context, page, errors } = await open(state, width, theme);
  await page.goto(`${origin}${path}`);
  const body = page.locator('[data-pay="invoice"]');
  await body.getByRole("button", { name: "Download invoice" }).waitFor();
  await themed(page, theme);
  await settled(page);
  const title = words(
    await page.getByRole("dialog").getByRole("heading").first().innerText(),
  );
  const text = words(await body.innerText());
  const start = await body.getByText("Start learning", { exact: true }).count();
  if (state === "fresh")
    check(
      `${at}: full access now, and Start learning`,
      title === `${NAMES.fresh} has full access now` && start === 1,
      { title, start },
    );
  else
    check(
      `${at}: the invoice is ready, practice once Arizona ESA pays, no Start learning`,
      title === "Your invoice is ready" &&
        text.includes(
          "Arizona ESA can take a few days to pay. Full access starts when it does.",
        ) &&
        !/full access now|as soon as|keep access/i.test(title + " " + text) &&
        start === 0,
      { title, text, start },
    );
  check(`${at}: opens without a shift`, (await shift(page)) < 0.01);
  check(`${at}: no sideways scroll`, (await sideways(page)) <= 1);
  check(`${at}: no page errors`, errors.length === 0, errors);
  await shot(page, `${state}-3-invoice-${width}-${theme}`);
  await context.close();
}

/** The public invoice form (`/invoice/arizona-esa`), signed out: it may
 * promise a start today, and names no one ("your child"). */
async function guestForm(width: number, theme: string) {
  const at = `guest form ${width} ${theme}`;
  const context = await browser.newContext({
    viewport: { width, height: heightFor(width) },
    colorScheme: theme as "light" | "dark",
    ...sealedFromProduction(),
  });
  await markDriven(context);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/invoice/arizona-esa`);
  await page.getByRole("heading", { name: "Get your AMP invoice" }).waitFor();
  await themed(page, theme);
  await settled(page);
  const text = words(await page.locator("body").innerText());
  check(
    `${at}: starts today, names no one`,
    text.includes("Start today. No card needed.") && !/your child/i.test(text),
    text,
  );
  check(`${at}: no sideways scroll`, (await sideways(page)) <= 1);
  check(`${at}: no page errors`, errors.length === 0, errors);
  await shot(page, `guest-form-${width}-${theme}`);
  await context.close();
}

try {
  for (const width of WIDTHS)
    for (const theme of THEMES) await guestForm(width, theme);
  const paths: Partial<Record<State, string>> = {};
  for (const state of ["fresh", "limit"] as const) {
    for (const width of WIDTHS)
      for (const theme of THEMES) await sheet(state, width, theme);
    paths[state] = await create(state);
    for (const width of WIDTHS)
      for (const theme of THEMES)
        await invoicePage(state, paths[state]!, width, theme);
  }
} finally {
  await browser.close();
  await fixture.close();
}
console.log(`${passed} checks passed; screenshots in ${OUT}`);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
