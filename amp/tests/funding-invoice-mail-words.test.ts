/**
 * The invoice email says what its invoice gives this address: practice now,
 * before the address's one access while its program pays, and once the
 * program pays after it (docs/funded-purchases.md, "Access while payment is
 * pending").
 */
import test from "node:test";
import assert from "node:assert/strict";
import { fundingInvoiceMail } from "../src/funding-purchase/invoice-mail.js";

const mail = (bridge: boolean) =>
  fundingInvoiceMail({
    invoiceId: "6f1d1a54-6a7b-4e44-9d55-2a3c5a2f0e11",
    recipient: "parent@example.test",
    instructions: "Sign in to ClassWallet, choose DirectPay, and upload it.",
    destinationUrl: "https://example.com/classwallet",
    submitBy: "2026-12-21",
    billingUrl: "https://amp.example/account/billing",
    pdfBase64: "",
    bridge,
  });

test("before the address's one access while the program pays: practice today", () => {
  const { text } = mail(true);
  assert.match(
    text,
    /Your AMP invoice is attached\. Your child can start today while you arrange payment through your program\./,
  );
  assert.match(
    text,
    /Submit by 2026-12-21 to keep learning while your program processes payment\./,
  );
});

test("after it: no access now, practice starts when the program pays; the invoice and how to submit it stay", () => {
  const { text, html } = mail(false);
  assert.match(
    text,
    /Your AMP invoice is attached\. Your program can take a few days to pay\. Full access starts when it does\./,
  );
  assert.match(text, /Submit it by 2026-12-21\./);
  assert.match(
    text,
    /Sign in to ClassWallet, choose DirectPay, and upload it\./,
  );
  assert.match(text, /\/account\/billing/);
  for (const body of [text, html])
    assert.doesNotMatch(body, /start today|keep learning|your child/i);
});

test("the two are different mails, so a retry can tell which one it sent", () => {
  assert.notEqual(mail(true).text, mail(false).text);
  assert.equal(
    mail(true).idempotencyKey,
    mail(false).idempotencyKey,
    "one invoice, one email",
  );
});
