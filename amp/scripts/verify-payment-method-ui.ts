/**
 * One plan choice across both ways to pay, in "Choose your plan" (the pay
 * sheet, features/pay), with synthetic accounts: a returning parent and a
 * paying parent's new child. Opened from an older address
 * (`/continue/<learner>`), the sheet is for that learner; the plan chosen on
 * Card is the plan on Education funds' Plan step and back again, through a
 * reload at each; the invoice's name is the learner's. Both tabs fit every
 * width and theme. A checkout in flight holds its plan, and a payment being
 * confirmed offers no second purchase.
 *
 * The sheet's every way in, its steps and their geometry are
 * verify-plans-ui's; this check is the choice carried between the methods.
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npx tsx scripts/verify-payment-method-ui.ts
 *     (AMP_PAYMENT_METHOD_PORT, default 5086; AMP_PAYMENT_METHOD_OUTPUT)
 */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium as rawChromium, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { purchasePreview } from "./purchase-preview-fixture";
const fixture = await purchasePreview(
  Number(process.env.AMP_PAYMENT_METHOD_PORT ?? 5086),
);
const browser = await secureChromium(rawChromium).launch();
const output =
  process.env.AMP_PAYMENT_METHOD_OUTPUT ?? "/tmp/amp-payment-method-ui";
await mkdir(output, { recursive: true });
const evidence: string[] = [];

const sheet = (page: Page) => page.locator('[data-pay="choose"]');
const how = (page: Page) =>
  sheet(page).getByRole("radiogroup", { name: "How to pay" });
const funds = (page: Page) => page.locator('[data-method="esa"]');
const card = (page: Page) => page.locator('[data-method="card"]');
const step = (page: Page, n: 1 | 2 | 3) =>
  funds(page).getByText(`Step ${n} of 3`, { exact: true }).waitFor();
/** The plan chosen on the tab shown. */
async function chosen(page: Page, scope: "card" | "esa", name: string) {
  const choice = (scope === "card" ? card(page) : funds(page))
    .getByRole("radiogroup", { name: "Plan", exact: true })
    .getByRole("radio", { name: new RegExp(`^${name}`) });
  await choice.waitFor();
  assert.equal(
    await choice.getAttribute("aria-checked"),
    "true",
    `${scope}: ${name} is the plan chosen`,
  );
}
async function method(page: Page, name: "Card" | "Education funds") {
  await how(page).waitFor();
  await how(page).getByRole("radio", { name, exact: true }).click();
  assert.equal(
    await how(page)
      .getByRole("radio", { name, exact: true })
      .getAttribute("aria-checked"),
    "true",
  );
}
const noSideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

try {
  for (const key of ["returning", "paid"]) {
    const parent = fixture.personas.find((entry) => entry.key === key)!;
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const login = await context.request.post(
      fixture.origin + "/api/auth/sign-in/email",
      {
        headers: { origin: fixture.origin },
        data: { email: parent.email, password: fixture.password },
      },
    );
    assert.equal(login.status(), 200);
    let learner = parent.learnerId;
    let name = "Jordan";
    if (key === "paid") {
      const add = await context.request.post(
        fixture.origin + "/api/v1/learners",
        {
          headers: { origin: fixture.origin },
          data: { name: "Maya", birthYear: 2016 },
        },
      );
      assert.equal(add.status(), 201, await add.text());
      learner = (await add.json()).id;
      name = "Maya";
      assert.ok(learner);
    }
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    // An older address: the sheet, for that learner, on Card.
    await page.goto(`${fixture.origin}/continue/${learner}`);
    await how(page).waitFor();
    // Over the learner's own page (or naming the learner): never another's.
    const at = new URL(page.url()).pathname;
    assert.ok(
      at.includes(learner) && /\/pay(?:\/|$)/.test(at),
      `the sheet is for the learner the address named: ${at}`,
    );
    await method(page, "Card");
    await card(page)
      .getByRole("radio", { name: /^Monthly/ })
      .click();
    await chosen(page, "card", "Monthly");
    // Education funds: the program, then the same plan on its Plan step.
    await method(page, "Education funds");
    await step(page, 1);
    await funds(page)
      .getByRole("radio", { name: /Arizona/ })
      .click();
    await step(page, 2);
    await chosen(page, "esa", "Monthly");
    await page.reload();
    await step(page, 2);
    await chosen(page, "esa", "Monthly");
    await funds(page).getByRole("button", { name: "Continue" }).click();
    await step(page, 3);
    assert.equal(
      await funds(page)
        .getByLabel("Student’s name on the invoice")
        .inputValue(),
      name,
      "the invoice's name is the learner's",
    );
    assert.match(
      await funds(page).locator("dl").innerText(),
      /Monthly/,
      "the funds summary names the plan chosen on Card",
    );
    // Annual on Education funds is Annual on Card, through a reload.
    await funds(page).locator('[data-pay-change="plan"]').click();
    await step(page, 2);
    await funds(page)
      .getByRole("radio", { name: /^Annual/ })
      .click();
    await method(page, "Card");
    await chosen(page, "card", "Annual");
    await page.reload();
    await how(page).waitFor();
    await chosen(page, "card", "Annual");
    await card(page)
      .getByRole("radio", { name: /^Monthly/ })
      .click();
    await page.reload();
    await how(page).waitFor();
    await chosen(page, "card", "Monthly");
    evidence.push(
      `${key}: the learner and the plan survive both methods and each reload`,
    );
    if (key === "returning") {
      for (const theme of ["light", "dark"])
        for (const width of [320, 390, 768, 1280]) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate(
            (theme) =>
              document.documentElement.setAttribute("data-theme", theme),
            theme,
          );
          await page.evaluate(() => document.fonts.ready);
          await method(page, "Card");
          await chosen(page, "card", "Monthly");
          assert.ok(await noSideways(page), `card ${width} ${theme}`);
          await page.screenshot({
            path: `${output}/card-${width}-${theme}.png`,
          });
          await method(page, "Education funds");
          await funds(page)
            .getByText(/^Step \d of 3$/)
            .waitFor();
          assert.ok(await noSideways(page), `funds ${width} ${theme}`);
          await page.screenshot({
            path: `${output}/funds-${width}-${theme}.png`,
          });
        }
      await page.setViewportSize({ width: 1280, height: 900 });
      await method(page, "Card");
      // A checkout in flight holds its plan: the plans and the action wait
      // for it.
      let release!: () => void;
      const blocked = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(
        /\/api\/v1\/billing\/(?:enrollment\/)?checkout$/,
        async (route) => {
          await blocked;
          await route.fulfill({
            status: 503,
            json: { error: "synthetic_unavailable" },
          });
        },
      );
      const started = page.waitForRequest((request) =>
        /\/billing\/(?:enrollment\/)?checkout$/.test(
          new URL(request.url()).pathname,
        ),
      );
      await card(page)
        .getByRole("button", { name: "Continue to Stripe", exact: true })
        .click();
      await started;
      await card(page)
        .getByRole("button", { name: "Opening secure checkout…" })
        .waitFor();
      assert.equal(
        await card(page)
          .getByRole("radio", { name: /^Annual/ })
          .isDisabled(),
        true,
        "no other plan while checkout opens",
      );
      release();
      await card(page)
        .getByRole("button", { name: "Continue to Stripe", exact: true })
        .waitFor();
      await chosen(page, "card", "Monthly");
      evidence.push("a checkout in flight holds its plan until it answers");
    } else {
      // A payment being confirmed: no second purchase, only the way to it.
      await page.route(`**/api/v1/billing/status/${learner}`, (route) =>
        route.fulfill({
          json: {
            learnerId: learner,
            phase: "payment-processing",
            interval: "month",
            tier: "extra",
          },
        }),
      );
      await page.reload();
      await page
        .getByRole("link", { name: "See your payment", exact: true })
        .waitFor();
      // Neither a plan by card nor education funds for the same learner.
      assert.equal(
        await page
          .locator("[data-pay]")
          .getByRole("radiogroup")
          .count(),
        0,
      );
      assert.equal(
        await card(page)
          .getByRole("button", { name: /Stripe/ })
          .count(),
        0,
      );
      evidence.push("a card payment being confirmed offers no second purchase");
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  await writeFile(`${output}/evidence.json`, JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify({ passed: evidence, screenshots: output }));
} finally {
  await browser.close();
  await fixture.close();
}
