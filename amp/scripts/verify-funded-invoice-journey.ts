/** Synthetic end-to-end funded purchase: real API/database and browser; no
 * external mail, payments or production state.
 *
 * A signed-out parent makes an invoice on the public form, then reaches
 * practice for the learner it pays for without finding anything:
 *
 * - at 390 and 1280 px, from the finished invoice's "Set up learner and
 *   start" (account creation with the invoice's email filled in, the
 *   program's first run, the program's tab, Use this invoice);
 * - at 320 and 768 px, from the invoice email's Billing link, opened in a
 *   new tab (sign-in, Create an account, Billing, Set up learner, the same
 *   first run and tab).
 *
 *     npx tsx scripts/verify-funded-invoice-journey.ts [--widths 390,1280]
 *       [--themes light,dark]
 */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { Pool } from "pg";
import { chromium as rawChromium, type Page } from "playwright";
import { createServer } from "vite";
import { secureChromium } from "../browser-security.mjs";
import { buildApp } from "../src/server/app";
import { PostgresRepository } from "../src/server/repository";
import {
  accountsAuth,
  accountsConfiguration,
  createAccounts,
  registerAccountRoutes,
} from "../src/server/accounts";
import { refuseStudentTokens } from "../src/server/auth";
import { registerFamilyRoutes } from "../src/family/routes";
import { registerParentFollowupRoutes } from "../src/parent-followup/routes";
import { registerFundingPurchaseRoutes } from "../src/funding-purchase/routes";
import { registerConsentRoutes } from "../src/parent-consent/routes";
import { ConsentRepository } from "../src/parent-consent/repository";
import { ConsentSecrets } from "../src/parent-consent/crypto";
import { installConsentPolicy } from "../src/parent-consent/policy";
import { consentFixture } from "../tests/parent-consent.fixture";
import { testFundingOffer } from "../tests/funding-purchase.fixture";
import { deliverFundingInvoiceMail } from "../src/funding-purchase/invoice-mail";
import { migrate } from "./migrate";
import { assertTestDatabaseTarget } from "./test-database-preflight";
import { settleArrival } from "./ui-settle";

const argument = (name: string) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};
const widths = (argument("--widths") ?? "320,390,768,1280")
  .split(",")
  .map(Number);
const themes = (argument("--themes") ?? "light,dark").split(",") as (
  "light" | "dark"
)[];
const port = Number(process.env.AMP_INVOICE_JOURNEY_PORT ?? 4860);
const origin = `http://127.0.0.1:${port}`;
const shots =
  process.env.AMP_UI_ARTIFACTS ?? "artifacts/funded-invoice-journey";
await mkdir(shots, { recursive: true });
const url = process.env.AMP_TEST_DATABASE_URL;
assert.ok(url, "AMP_TEST_DATABASE_URL required");
assertTestDatabaseTarget(url);
const schema = `amp_invoice_ui_${randomUUID().replaceAll("-", "")}`;
const admin = new Pool({ connectionString: url, max: 1 });
await admin.query(`CREATE SCHEMA ${schema}`);
const scoped = new URL(url);
scoped.searchParams.set("options", `-c search_path=${schema}`);
await migrate(scoped.href);
const repository = new PostgresRepository(scoped.href);
const db = repository.pool;
const accounts = await createAccounts(
  db,
  accountsConfiguration({
    AMP_ACCOUNTS_URL: origin,
    AMP_ACCOUNTS_SECRET: randomBytes(32).toString("hex"),
    NODE_ENV: "development",
    AMP_PARENT_FOLLOWUP: "enabled",
  } as NodeJS.ProcessEnv),
);
const authenticate = refuseStudentTokens(accountsAuth(accounts));
const policy = {
  ...consentFixture,
  review: { ...consentFixture.review, paymentNotificationsReviewed: true },
  notice: {
    ...consentFixture.notice,
    processors: [
      ...consentFixture.notice.processors,
      {
        name: "Resend",
        service: "Email",
        data: "Invoice",
        purpose: "Requested delivery",
        retention: "Limited",
      },
    ],
  },
};
await installConsentPolicy(db, policy);
const offer = {
  ...testFundingOffer,
  programName: "Arizona ESA",
  productTitle: "AMP Mathematics",
  documentPolicy: "named-student-invoice" as const,
  route: "direct-pay" as const,
  activationPolicy: "after-settlement" as const,
  instructions:
    "In ClassWallet choose Pay Vendor, select Corpora Inc and upload your invoice.",
  merchant: { ...testFundingOffer.merchant, legalName: "Corpora Inc" },
};
const app = buildApp({ repository, authenticate, publicUrl: origin });
app.addHook("onError", async (_request, _reply, error) => {
  console.error("Synthetic journey API error:", error);
});
await registerAccountRoutes(app, accounts, authenticate);
await registerFamilyRoutes(app, { pool: db, authenticate });
await registerParentFollowupRoutes(app, {
  pool: db,
  authenticate,
  origin,
  enabled: true,
});
await registerFundingPurchaseRoutes(app, {
  pool: db,
  authenticate,
  offers: [
    offer,
    {
      ...offer,
      id: "fixture-monthly",
      termMonths: 1,
      termPolicy: "one-month-from-verified-provisioning",
    },
  ],
});
await registerConsentRoutes(app, {
  authenticate,
  repository: new ConsentRepository(
    db,
    policy,
    new ConsentSecrets(randomBytes(32)),
    true,
  ),
});
await app.listen({ host: "127.0.0.1", port: port + 1 });
const vite = await createServer({
  cacheDir: "node_modules/.vite-invoice-journey",
  server: {
    host: "127.0.0.1",
    port,
    strictPort: true,
    proxy: { "/api": `http://127.0.0.1:${port + 1}` },
  },
});
await vite.listen();
const browser = await secureChromium(rawChromium).launch({
  args: ["--no-proxy-server"],
});
let last: Page | undefined;
async function shot(page: Page, label: string) {
  await settleArrival(page);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    `${label}: no overflow`,
  );
  await page.screenshot({ path: `${shots}/${label}.png`, fullPage: true });
}
const results: string[] = [];
try {
  for (const theme of themes)
    for (const width of widths) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        colorScheme: theme,
      });
      const page = await context.newPage();
      last = page;
      page.setDefaultTimeout(30000);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      // Public pitch media/catalog are incidental to this journey. All invoice,
      // auth, learner and practice endpoints use the real local services.
      await page.goto(`${origin}/?program=az-esa`);
      const buy = page.locator('a[href*="/invoice/arizona-esa"]').first();
      await buy.waitFor();
      await buy.click();
      await page.getByRole("button", { name: "Create invoice PDF" }).waitFor();
      const steps = page.getByRole("list", { name: "How it works" });
      assert.ok(
        (await steps.boundingBox())!.y <
          (await page.getByLabel(/Email for/).boundingBox())!.y,
      );
      for (const target of [
        page.getByRole("link", { name: "AMP home" }),
        page.getByRole("button", { name: "Create invoice PDF" }),
      ]) {
        const bounds = await target.boundingBox();
        assert.ok(
          bounds && bounds.height >= 44 && bounds.width >= 44,
          "invoice actions have 44px targets",
        );
      }
      const back = page.getByRole("link", { name: "AMP home" });
      assert.equal(
        await back.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects().length;
        }),
        1,
        "back label stays on one line",
      );
      assert.equal(
        await page
          .getByRole("button", { name: "Share parent feedback" })
          .count(),
        0,
      );
      assert.equal(
        await page
          .getByText(
            "Start learning today. Submit your invoice within 14 days.",
            { exact: true },
          )
          .count(),
        1,
      );
      const email = `parent-${width}-${theme}@example.test`;
      await page.getByLabel(/Email for/).fill(email);
      await page
        .getByLabel("Student name for the invoice")
        .fill("Sample Learner");
      await shot(page, `invoice-${width}-${theme}`);
      // Force one transient failure: the error stays in the reserved feedback
      // slot and the retry reuses its invoice key.
      let failed = false;
      await page.route("**/api/v1/funding/invoices", async (route) => {
        if (route.request().method() === "POST" && !failed) {
          failed = true;
          await route.fulfill({
            status: 503,
            json: { error: "funding_service_unavailable" },
          });
        } else await route.continue();
      });
      const submit = page.getByRole("button", { name: "Create invoice PDF" });
      const before = await submit.evaluate(
        (el) => el.getBoundingClientRect().top + scrollY,
      );
      await submit.click();
      await page.getByRole("alert").filter({ hasText: /.+/ }).first().waitFor();
      assert.ok(
        Math.abs(
          (await submit.evaluate(
            (el) => el.getBoundingClientRect().top + scrollY,
          )) - before,
        ) <= 1,
        "error does not move submit",
      );
      await shot(page, `error-${width}-${theme}`);
      await submit.click();
      await page
        .getByRole("heading", { name: "Your invoice is ready" })
        .waitFor();
      const start = page.getByRole("link", {
        name: "Set up learner and start",
      });
      assert.ok(
        await start.evaluate((el) => {
          const box = el.getBoundingClientRect();
          return box.top >= 0 && box.bottom <= innerHeight;
        }),
        "start action visible after submit",
      );
      await shot(page, `ready-${width}-${theme}`);
      const invoice = (
        await db.query(
          "SELECT id FROM amp_funding_invoice_intents WHERE parent_email=$1",
          [email],
        )
      ).rows[0];
      assert.ok(invoice);
      let mailed = 0;
      let billingLink = "";
      await deliverFundingInvoiceMail(
        db,
        {
          binding: {
            provider: "fixture",
            sender: "sender@example.test",
            credentialFingerprint: "fixture",
          },
          async send(mail) {
            assert.equal(mail.recipient, email);
            assert.ok(mail.attachments?.[0]?.content);
            billingLink =
              /https:\/\/[^\s"<>]+\/account\/billing/.exec(mail.text)?.[0] ??
              "";
            mailed++;
            return { kind: "accepted", receipt: randomUUID() };
          },
        },
        policy,
      );
      assert.equal(mailed, 1);
      assert.ok(billingLink, "the invoice email links to Billing");
      const year = String(new Date().getFullYear() - 9);
      /** The account the browser just made, by its session. */
      const signedInUser = async (on: Page) => {
        const current = await (
          await on.context().request.get(`${origin}/api/auth/get-session`)
        ).json();
        assert.ok(current.user?.id, "signed in");
        return current.user.id as string;
      };
      /** Account creation, by password (the passkey form's fallback). The
       * finished invoice's way in has the email filled in already. */
      const createAccount = async (on: Page, filled: boolean) => {
        const fallback = on.getByRole("button", {
          name: "Use a password instead",
        });
        const password = on.getByLabel("Password", { exact: true });
        const address = on.getByLabel("Email", { exact: true });
        await Promise.race([fallback.waitFor(), password.waitFor()]);
        if (await fallback.isVisible()) await fallback.click();
        await password.waitFor();
        if (filled)
          assert.equal(
            await address.inputValue(),
            email,
            "account creation starts with the invoice's email",
          );
        else await address.fill(email);
        await password.fill("synthetic invoice journey passphrase");
        await on.getByRole("button", { name: "Create account" }).click();
        await on.waitForURL(
          (url) => !["/sign-up", "/sign-in"].includes(url.pathname),
        );
      };
      /** Only the external email confirmation is simulated; the parent then
       * says so where they are. */
      const confirmAddress = async (on: Page, userId: string) => {
        const confirmed = on.getByRole("button", { name: "I’ve confirmed it" });
        await confirmed.waitFor();
        await db.query(
          'UPDATE amp_auth_users SET "emailVerified"=true WHERE id=$1',
          [userId],
        );
        await confirmed.click();
      };
      /** The program's first run (who's learning, their birth year) to its
       * tab of the new learner's pay overlay, where the invoice is used,
       * then practice. No consent or learner record is seeded. */
      const firstRunToPractice = async (
        on: Page,
        userId: string,
        label: string,
      ) => {
        await on.waitForURL((url) => url.pathname === "/start/name");
        await on.getByLabel("Learner name").fill("Sample Learner");
        await on.getByRole("button", { name: "Continue", exact: true }).click();
        await shot(on, `birth-year-${label}`);
        await on.getByRole("option", { name: year, exact: true }).click();
        const use = on.getByRole("button", { name: "Use this invoice" });
        const confirm = on.getByRole("button", { name: "I’ve confirmed it" });
        await Promise.race([use.waitFor(), confirm.waitFor()]);
        if (await confirm.isVisible()) {
          await shot(on, `confirm-email-${label}`);
          await confirmAddress(on, userId);
        }
        await use.waitFor();
        await shot(on, `use-invoice-${label}`);
        // Prove the bridge grants practice even without the free allowance.
        await db.query(
          "UPDATE amp_learners SET free_online_used=100 WHERE account_id=$1",
          [`amp|${userId}`],
        );
        const [claimResponse] = await Promise.all([
          on.waitForResponse(
            (response) =>
              response
                .url()
                .includes(`/funding/invoices/${invoice.id}/claim`) &&
              response.request().method() === "POST",
          ),
          use.click(),
        ]);
        assert.equal(claimResponse.status(), 200, await claimResponse.text());
        await on.getByRole("button", { name: "Start learning" }).click();
        await on.waitForURL(/\/practice/);
        await on.locator("[data-problem-id]").first().waitFor();
        await shot(on, `practice-${label}`);
        await on
          .getByRole("button", { name: "Skip this problem and see its answer" })
          .click();
        await on
          .getByText("Skipped. Your progress is unchanged.", { exact: true })
          .waitFor();
        await on.locator(".next-action").click();
        await on.locator("[data-problem-id]").first().waitFor();
        const grant = (
          await db.query(
            "SELECT g.* FROM amp_access_gifts a JOIN amp_grants g ON g.id=a.grant_id WHERE a.funding_invoice_id=$1",
            [invoice.id],
          )
        ).rows[0];
        assert.equal(grant?.status, "active");
        assert.ok(grant.id.startsWith("funded-pending:"));
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int n FROM amp_funding_invoice_intents WHERE parent_email=$1",
              [email],
            )
          ).rows[0].n,
          1,
          "the invoice is used, never made again",
        );
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int n FROM amp_parent_consents WHERE account_id=$1",
              [`amp|${userId}`],
            )
          ).rows[0].n,
          0,
        );
        await on.reload();
        await on.locator("[data-problem-id]").first().waitFor();
      };
      if (width === 390 || width === 1280) {
        // The finished invoice: account creation in one move.
        await start.click();
        await Promise.race([
          page.getByRole("heading", { name: "Create your account" }).waitFor(),
          page.getByRole("heading", { name: "Get your AMP invoice" }).waitFor(),
        ]);
        assert.equal(
          new URL(page.url()).pathname,
          "/sign-up",
          "the finished invoice opens account creation, not a blank invoice form",
        );
        await createAccount(page, true);
        // The email was carried in memory only: never an address or storage.
        assert.ok(!page.url().includes(email.split("@")[0]!));
        assert.ok(
          await page.evaluate(
            (address) =>
              ![localStorage, sessionStorage].some((store) =>
                Object.values({ ...store }).some((value) =>
                  String(value).includes(address),
                ),
              ),
            email,
          ),
          "the invoice's email is in no storage",
        );
        const userId = await signedInUser(page);
        await firstRunToPractice(page, userId, `${width}-${theme}`);
      } else {
        // The invoice email's Billing link, in a new tab of this browser.
        const mail = await context.newPage();
        last = mail;
        mail.on("pageerror", (error) => errors.push(error.message));
        await mail.goto(`${origin}${new URL(billingLink).pathname}`);
        const create = mail.getByRole("button", { name: "Create an account" });
        await create.waitFor();
        assert.equal(new URL(mail.url()).pathname, "/sign-in");
        assert.ok(
          await mail.getByText("New to AMP?").isVisible(),
          "creating an account is offered plainly",
        );
        await shot(mail, `mail-sign-in-${width}-${theme}`);
        await create.click();
        await createAccount(mail, false);
        // Back to Billing, where the invoice is, once its address is
        // confirmed in place.
        await mail.waitForURL((url) => url.pathname === "/account/billing");
        const userId = await signedInUser(mail);
        await mail.getByRole("button", { name: "I’ve confirmed it" }).waitFor();
        await shot(mail, `mail-billing-${width}-${theme}`);
        await confirmAddress(mail, userId);
        const setUp = mail.getByRole("link", { name: "Set up learner" });
        await setUp.waitFor();
        await shot(mail, `mail-billing-invoice-${width}-${theme}`);
        await setUp.click();
        await firstRunToPractice(mail, userId, `mail-${width}-${theme}`);
      }
      assert.deepEqual(errors, []);
      results.push(`${width} ${theme}: passed`);
      await context.close();
    }
  await writeFile(`${shots}/results.json`, JSON.stringify(results, null, 2));
  console.log(results.join("\n"));
} catch (error) {
  console.error(`Journey stopped at ${last?.url()}`);
  await last
    ?.screenshot({ path: `${shots}/failure.png`, fullPage: true })
    .catch((failure: unknown) =>
      console.error("The failure screenshot wasn’t saved", failure),
    );
  throw error;
} finally {
  await browser.close();
  await vite.close();
  await app.close();
  await db.end();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
}
