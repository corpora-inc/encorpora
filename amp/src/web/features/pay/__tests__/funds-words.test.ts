import { expect, test } from "vitest";
import { invoiceStartsPractice } from "../../funding/FundingInvoices";
import {
  createInvoiceNote,
  howFundsWork,
  programShortName,
  waitForProgram,
} from "../funds-words";

const email = "parent@example.test";

test("before the account's one access while its program pays, the invoice starts practice at once", () => {
  expect(
    createInvoiceNote({
      who: "August",
      email,
      program: "Arizona ESA",
      startsNow: true,
    }),
  ).toBe(
    "August gets full access as soon as it’s created. We email the invoice to parent@example.test.",
  );
  expect(
    createInvoiceNote({
      who: null,
      email,
      program: "Arizona ESA",
      startsNow: true,
    }),
  ).toBe(
    "You get full access as soon as it’s created. We email the invoice to parent@example.test.",
  );
  expect(howFundsWork(true).map((part) => part.lines.join(" "))).toEqual([
    "Create the invoice",
    "Start right away",
    "Your program pays",
  ]);
});

test("after it, nothing promises access: the invoice is emailed and practice starts when the program pays", () => {
  for (const who of ["August", null]) {
    const note = createInvoiceNote({
      who,
      email,
      program: "Arizona ESA",
      startsNow: false,
    });
    expect(note).toBe(
      "We email the invoice to parent@example.test. Arizona ESA can take a few days to pay. Full access starts when it does.",
    );
    expect(note).not.toMatch(/as soon as|right away|today|your child/i);
  }
  expect(howFundsWork(false).map((part) => part.lines.join(" "))).toEqual([
    "Create the invoice",
    "Your program pays",
    "Full access starts",
  ]);
  // The same three parts, two short lines each: the strip keeps its shape.
  for (const parts of [howFundsWork(true), howFundsWork(false)]) {
    expect(parts).toHaveLength(3);
    expect(parts.every((part) => part.lines.length === 2)).toBe(true);
  }
  expect(waitForProgram("Arizona ESA")).toBe(
    "Arizona ESA can take a few days to pay. Full access starts when it does.",
  );
});

test("the server's limits decide it, per program and learner", () => {
  const history = {
    pendingAccessLimits: [
      { programId: "az-esa", learnerId: null },
      { programId: "nh-efa", learnerId: "pip" },
    ],
  };
  expect(invoiceStartsPractice(history, "az-esa", "pip")).toBe(false);
  expect(invoiceStartsPractice(history, "az-esa")).toBe(false);
  expect(invoiceStartsPractice(history, "nh-efa", "pip")).toBe(false);
  expect(invoiceStartsPractice(history, "nh-efa", "sam")).toBe(true);
  // No learner chosen yet: only a limit for every learner counts.
  expect(invoiceStartsPractice(history, "nh-efa")).toBe(true);
  expect(invoiceStartsPractice(history, "ar-efa", "pip")).toBe(true);
  expect(invoiceStartsPractice({ pendingAccessLimits: [] }, "az-esa")).toBe(
    true,
  );
  // Before a program is chosen there is no invoice to promise anything of.
  expect(invoiceStartsPractice(history, undefined)).toBe(true);
});

test("a program reads by its short name, else the offer's own", () => {
  expect(
    programShortName({ id: "az-esa", name: "Empowerment Scholarship" }),
  ).toBe("Arizona ESA");
  expect(programShortName({ id: "elsewhere", name: "Fixture program" })).toBe(
    "Fixture program",
  );
});
