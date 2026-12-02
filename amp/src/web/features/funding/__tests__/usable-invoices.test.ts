import { expect, test } from "vitest";
import { confirmsOnBilling, usableInvoices } from "../FundingInvoices";

const later = new Date(Date.now() + 86400000).toISOString();
const earlier = new Date(Date.now() - 86400000).toISOString();
const invoice = (id: string, student: string, extra = {}) => ({
  id,
  state: "prepared",
  studentBillingName: student,
  expiresAt: later,
  offer: { programId: "az-esa" },
  ...extra,
});
const learners = [
  { id: "ana", name: "Ana Example" },
  { id: "ben", name: "Ben Example" },
];

test("a learner's education-funds tab offers its own invoice, never another learner's", () => {
  const invoices = [
    invoice("for-ana", "ana  example"),
    invoice("for-ben", "Ben Example"),
  ];
  const ids = (learnerId: string) =>
    usableInvoices(invoices, { programId: "az-esa", learnerId, learners }).map(
      (entry) => entry.id,
    );
  expect(ids("ana")).toEqual(["for-ana"]);
  expect(ids("ben")).toEqual(["for-ben"]);
});

test("an invoice named for no learner of the account (a new account's first run) is offered", () => {
  expect(
    usableInvoices([invoice("guest", "Sample Student")], {
      programId: "az-esa",
      learnerId: "new",
      learners: [{ id: "new", name: "Sam" }],
    }).map((entry) => entry.id),
  ).toEqual(["guest"]);
});

test("only prepared invoices of the program, past their date only when paid", () => {
  const invoices = [
    invoice("claimed", "Sam", { state: "claimed" }),
    invoice("other-program", "Sam", { offer: { programId: "ar-efa" } }),
    invoice("expired", "Sam", { expiresAt: earlier }),
    invoice("paid-late", "Sam", { expiresAt: earlier, paymentVerified: true }),
  ];
  expect(
    usableInvoices(invoices, {
      programId: "az-esa",
      learnerId: "sam",
      learners: [],
    }).map((entry) => entry.id),
  ).toEqual(["paid-late"]);
  // Before a program is chosen, any program's.
  expect(
    usableInvoices(invoices, { learnerId: "sam", learners: [] }).map(
      (entry) => entry.id,
    ),
  ).toEqual(["other-program", "paid-late"]);
});

test("Billing asks a new account to confirm its address, never one already set up", () => {
  expect(confirmsOnBilling(false, { signedIn: true, next: "start" })).toBe(
    true,
  );
  expect(confirmsOnBilling(false, { signedIn: true, next: "practice" })).toBe(
    false,
  );
  expect(confirmsOnBilling(true, { signedIn: true, next: "start" })).toBe(
    false,
  );
  expect(confirmsOnBilling(false, { signedIn: false })).toBe(false);
});
