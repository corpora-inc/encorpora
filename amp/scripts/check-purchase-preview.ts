import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium as rawChromium, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { purchasePreview } from "./purchase-preview-fixture";
const fixture = process.env.AMP_PURCHASE_PREVIEW_ORIGIN
  ? null
  : await purchasePreview(4984);
const origin = process.env.AMP_PURCHASE_PREVIEW_ORIGIN ?? fixture!.origin;
const output =
  process.env.AMP_UI_ARTIFACTS ?? "/tmp/rebuild-funded-purchase/screens";
await mkdir(output, { recursive: true });
const browser = await secureChromium(rawChromium).launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
});
const page = await context.newPage();
page.setDefaultTimeout(20000);
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
async function login(key: string) {
  await context.request.post(`${origin}/api/auth/sign-out`, {
    headers: { origin },
    data: {},
  });
  const r = await context.request.post(`${origin}/api/auth/sign-in/email`, {
    headers: { origin },
    data: {
      email: `${key}@purchase-preview.example`,
      password: "synthetic purchase preview passphrase",
    },
  });
  assert.equal(r.status(), 200);
  await page.goto(`${origin}/account/billing`);
  await page.getByRole("heading", { name: "Billing", exact: true }).waitFor();
}
async function shots(name: string) {
  for (const theme of ["light", "dark"] as const)
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme });
      await page.evaluate((theme) => {
        localStorage.setItem("amp-theme", theme);
        document.documentElement.setAttribute("data-theme", theme);
      }, theme);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(120);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `${name} ${width} overflow`,
      );
      if (
        [
          "invoice-form",
          "invoice-ready",
          "card-monthly",
          "billing-free",
          "billing-paid",
        ].includes(name)
      ) {
        assert.deepEqual(
          await page.evaluate(() =>
            [...document.querySelectorAll("main,section,article")]
              .filter(
                (e) =>
                  /auto|scroll/.test(getComputedStyle(e).overflowY) &&
                  e.scrollHeight > e.clientHeight + 2,
              )
              .map((e) => e.className),
          ),
          [],
          `${name} should scroll with the page`,
        );
      }
      await page.screenshot({
        path: `${output}/${name}-${width}-${theme}.png`,
        fullPage: true,
      });
    }
}
try {
  await login("returning");
  await shots("billing-free");
  // Billing's Choose a plan opens "Choose your plan" over the same hub.
  await page
    .getByRole("button", { name: "Choose a plan", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Continue to payment" }).waitFor();
  assert.equal(await page.getByRole("checkbox").count(), 0);
  await page.getByRole("radio", { name: /Monthly/ }).click();
  assert.equal(
    await page
      .getByRole("radio", { name: /Monthly/ })
      .getAttribute("aria-checked"),
    "true",
  );
  await shots("card-monthly");
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await page.getByRole("heading", { name: "Test checkout" }).waitFor();
  let failedClaim = false;
  let claims = 0;
  await page.route("**/api/v1/billing/enrollment/claim", async (route) => {
    claims += 1;
    if (!failedClaim) {
      failedClaim = true;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "billing_unavailable" }),
      });
    } else await route.continue();
  });
  await page.getByRole("button", { name: "Complete test payment" }).click();
  // Back in the sheet, the claim failed once: Check again sends it once
  // more, and the payment is received in the same document (no reload),
  // and Done closes the sheet.
  const again = page.getByRole("button", { name: "Check again", exact: true });
  await again.waitFor();
  assert.equal(claims, 1, "one claim on the way back from checkout");
  await page.evaluate(() => {
    (window as { __sameDocument?: boolean }).__sameDocument = true;
  });
  await again.click();
  await page.getByText(/^Payment received\./).waitFor();
  assert.equal(claims, 2, "Check again sends exactly one new claim");
  assert.ok(
    await page.evaluate(
      () => (window as { __sameDocument?: boolean }).__sameDocument === true,
    ),
    "Payment received follows Check again without a reload",
  );
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.goto(`${origin}/account/billing`);
  await page.getByRole("button", { name: "Manage subscriptions" }).waitFor();
  await shots("billing-paid");
  // The receipts are folded: open them (if Billing didn't), then one.
  const fold = page.locator("details", {
    has: page.locator("summary", { hasText: "Receipts" }),
  });
  if (!(await fold.evaluate((el) => (el as HTMLDetailsElement).open)))
    await fold.locator("summary").click();
  await page
    .locator('section[aria-labelledby="receipts-title"] li button')
    .first()
    .click();
  await page
    .getByRole("button", { name: "Download receipt", exact: true })
    .waitFor();
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download receipt", exact: true })
    .click();
  const receipt = await downloaded;
  await receipt.saveAs(`${output}/receipt.pdf`);
  assert.equal(await receipt.failure(), null);
  await shots("receipt");
  await page.goto(`${origin}/account/privacy`);
  // The Privacy overlay's Policies & documents panel (a disclosure).
  await page.getByText("Policies & documents", { exact: true }).click();
  const policyDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download terms of use" }).click();
  const policy = await policyDownload;
  await policy.saveAs(`${output}/terms.html`);
  assert.equal(await policy.failure(), null);
  await shots("privacy");
  await page.goto(`${origin}/account/security`);
  await page.getByText("Sample Parent", { exact: true }).waitFor();
  await shots("profile");
  await login("invoice");
  // An older address: "Choose your plan" on Education funds, from its
  // Program step (this account has none yet), then Plan.
  await page.goto(`${origin}/purchase/funded`);
  const funds = page.locator('[data-method="esa"]');
  await funds.getByText("Step 1 of 3", { exact: true }).waitFor();
  await funds.getByRole("radio", { name: /Arizona/ }).click();
  await funds.getByText("Step 2 of 3", { exact: true }).waitFor();
  await funds.getByRole("radio", { name: /^Monthly/ }).click();
  await funds.getByRole("button", { name: "Continue", exact: true }).click();
  await funds.getByText("Step 3 of 3", { exact: true }).waitFor();
  await funds.getByLabel("Student’s name on the invoice").fill("Casey Example");
  await shots("invoice-form");
  let failedInvoiceClaim = false;
  await page.route("**/api/v1/funding/invoices/*/claim", async (route) => {
    if (!failedInvoiceClaim) {
      failedInvoiceClaim = true;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "funding_service_unavailable" }),
      });
    } else await route.continue();
  });
  const create = funds.getByRole("button", {
    name: "Create invoice",
    exact: true,
  });
  await create.click();
  // The claim failed: said under the action; pressing it again claims the
  // same invoice, never a second.
  await funds.getByRole("alert").filter({ hasText: /\S/ }).waitFor();
  await create.click();
  const download = page.getByRole("button", {
    name: "Download invoice",
    exact: true,
  });
  await download.waitFor();
  const invoiceDownload = page.waitForEvent("download");
  await download.click();
  const invoice = await invoiceDownload;
  await invoice.saveAs(`${output}/invoice.pdf`);
  assert.equal(await invoice.failure(), null);
  await shots("invoice-ready");
  await page.goto(`${origin}/account/billing`);
  await page.getByRole("button", { name: "I’ve submitted it" }).first().click();
  await page
    .getByText(/Submitted · waiting for your program/)
    .first()
    .waitFor();
  await shots("invoice-submitted");
  assert.deepEqual(errors, []);
  console.log(
    "PASS: monthly payment to same learner, receipt PDF, policy download, invoice PDF with instant access, submission, 8 viewport/theme combinations.",
  );
} finally {
  await browser.close();
  await fixture?.close();
}
