/**
 * The invoice mails say what their invoice gives this address: practice now,
 * or (at the limit of unpaid access while its program pays) once the program
 * pays; and, when access ends unpaid, what is true then
 * (docs/funded-purchases.md, "Access while payment is pending").
 */
import test from "node:test";
import assert from "node:assert/strict";
import { fundingInvoiceMail } from "../src/funding-purchase/invoice-mail.js";
import type { InvoiceAccessWords } from "../src/funding-purchase/pending-access.js";
import {
  invoiceAccessEndedMail,
  invoiceReminderMail,
} from "../src/funding-purchase/reminder-mail.js";

const mail = (access: InvoiceAccessWords) =>
  fundingInvoiceMail({
    invoiceId: "6f1d1a54-6a7b-4e44-9d55-2a3c5a2f0e11",
    recipient: "parent@example.test",
    instructions: "Sign in to ClassWallet, choose DirectPay, and upload it.",
    destinationUrl: "https://example.com/classwallet",
    submitBy: "2026-12-21",
    billingUrl: "https://amp.example/account/billing",
    pdfBase64: "",
    access,
  });

test("under the limit: full access can start today", () => {
  const { text } = mail("now");
  assert.match(
    text,
    /Your AMP invoice is attached\. Full access can start today, while you arrange payment through your program\./,
  );
  assert.match(
    text,
    /Submit by 2026-12-21 to keep learning while your program processes payment\./,
  );
});

test("at the limit: no access now, practice starts when the program pays; the invoice and how to submit it stay", () => {
  const { text, html } = mail("on-payment");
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

test("not yet connected beside a learner at the limit, or connected beside other access: nothing said about access", () => {
  const { text, html } = mail("unstated");
  assert.match(text, /Your AMP invoice is attached\./);
  assert.match(text, /Submit it by 2026-12-21\./);
  for (const body of [text, html])
    assert.doesNotMatch(
      body,
      /full access|start today|keep learning|when it does|your child/i,
    );
});

test("the three are different mails, so a retry can tell which one it sent", () => {
  assert.notEqual(mail("now").text, mail("on-payment").text);
  assert.notEqual(mail("unstated").text, mail("on-payment").text);
  assert.equal(
    mail("now").idempotencyKey,
    mail("on-payment").idempotencyKey,
    "one invoice, one email",
  );
});

const shared = {
  invoiceId: "6f1d1a54-6a7b-4e44-9d55-2a3c5a2f0e11",
  recipient: "parent@example.test",
  instructions: "Sign in to ClassWallet, choose DirectPay, and upload it.",
  programName: "Arizona Empowerment Scholarship Account",
  programId: "az-esa",
  destinationUrl: "https://example.com/classwallet",
  billingUrl: "https://amp.example/account/billing",
  pdfBase64: "JVBERi0=",
};

test("reminders keep their words for an invoice with access, and say when practice starts without it", () => {
  const submit = invoiceReminderMail({
    ...shared,
    kind: "submission",
    stage: "submission-day-3",
    deadline: "2026-12-21",
  });
  assert.match(
    submit.text,
    /Please submit your AMP invoice by 2026-12-21 \(UTC\)\. Your invoice PDF is attached\./,
  );
  assert.match(submit.text, /to keep practicing while your program/);
  assert.equal(
    submit.idempotencyKey,
    `amp-invoice-reminder:${shared.invoiceId}:submission-day-3`,
  );
  const waiting = invoiceReminderMail({
    ...shared,
    kind: "submission",
    stage: "submission-day-7",
    access: "on-payment",
    deadline: "2026-12-21",
  });
  assert.match(
    waiting.text,
    /After submitting, choose “I’ve submitted it” in Billing\. Full access starts when Arizona ESA pays\./,
  );
  const unpaid = invoiceReminderMail({
    ...shared,
    kind: "processing",
    stage: "processing-day-21",
    access: "on-payment",
    deadline: "2027-01-30",
  });
  assert.match(
    unpaid.text,
    /We haven’t received payment for your AMP invoice yet\. Full access starts when Arizona ESA pays\./,
  );
  for (const mail of [waiting, unpaid])
    for (const body of [mail.text, mail.html])
      assert.doesNotMatch(body, /keep practicing|access ends|your child/i);
  for (const kind of ["submission", "processing"] as const) {
    const silent = invoiceReminderMail({
      ...shared,
      kind,
      access: "unstated",
      deadline: "2026-12-21",
    });
    for (const body of [silent.text, silent.html])
      assert.doesNotMatch(
        body,
        /full access|keep practicing|access ends|your child/i,
      );
  }
  // The two existing stages keep their provider keys.
  assert.equal(
    invoiceReminderMail({ ...shared, kind: "processing", deadline: "x" })
      .idempotencyKey,
    `amp-invoice-reminder:${shared.invoiceId}:processing`,
  );
});

test("the note when access ends: what ended, the work kept, how to finish paying while it still can, and a new invoice", () => {
  const note = (over: Partial<Parameters<typeof invoiceAccessEndedMail>[0]>) =>
    invoiceAccessEndedMail({
      ...shared,
      endedOn: "2026-12-21",
      payBy: "2027-01-06",
      reported: false,
      atLimit: false,
      ...over,
    });
  const first = note({});
  assert.equal(first.subject, "Your AMP invoice access has ended");
  for (const line of [
    "Full access from your AMP invoice ended on 2026-12-21 (UTC). We haven’t received payment from Arizona ESA.",
    "All work and levels are kept.",
    "If Arizona ESA pays this invoice by 2027-01-06 (UTC), full access starts again where it stopped.",
    shared.instructions,
    "After submitting, choose “I’ve submitted it” in Billing: full access starts again while Arizona ESA pays.",
    "You can make a new invoice in Billing. Its full access starts as soon as it’s created.",
  ])
    assert.ok(first.text.includes(line), line);
  assert.equal(first.attachments![0]!.content, shared.pdfBase64);
  assert.equal(
    first.idempotencyKey,
    `amp-invoice-reminder:${shared.invoiceId}:access-ended`,
  );
  const late = note({ payBy: null, reported: true, atLimit: true });
  assert.ok(
    late.text.includes(
      "You can make a new invoice in Billing. Its full access starts when Arizona ESA pays it.",
    ),
  );
  assert.doesNotMatch(late.text, /pays this invoice by|I’ve submitted it/);
  const reported = note({ reported: true });
  assert.match(reported.text, /Check your existing payment request/);
  for (const mail of [first, late, reported])
    for (const body of [mail.text, mail.html])
      assert.doesNotMatch(body, /your child|sorry|unfortunately/i);
});
