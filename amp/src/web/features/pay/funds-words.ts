/*
 * What an education-funds invoice gives, in the pay sheet's words. An invoice
 * starts practice at once, unless the account is at the limit of unpaid
 * access while that program pays (docs/funded-purchases.md, "Access while
 * payment is pending"; the server's `pendingAccessLimits`); then practice
 * starts when the program pays. Nothing here says more than will happen.
 */

import { fundedPrograms } from "../../lib/funded-programs";

/** A program's short name ("Arizona ESA"), else its full one. */
export const programShortName = (program: { id?: string; name: string }) =>
  Object.values(fundedPrograms).find((entry) => entry.id === program.id)
    ?.name ?? program.name;

/** The sentence after a program's name once it is waiting to be paid. */
export const waitForProgram = (program: string) =>
  `${program} can take a few days to pay. Full access starts when it does.`;

/** Under Continue at the plan: when practice starts and who pays. */
export const planStepNote = (program: string, startsNow: boolean) =>
  startsNow
    ? `Full access starts as soon as you create the invoice. ${program} pays it after.`
    : waitForProgram(program);

/** Under Create invoice: what creating it does. `who` is the learner's name,
 * or null for the adult's own practice. */
export function createInvoiceNote({
  who,
  email,
  program,
  startsNow,
}: {
  who: string | null;
  email: string;
  program: string;
  startsNow: boolean;
}) {
  return startsNow
    ? `${who ? `${who} gets` : "You get"} full access as soon as it’s created. We email the invoice to ${email}.`
    : `We email the invoice to ${email}. ${waitForProgram(program)}`;
}

/** The strip under the steps: how paying with education funds goes, three
 * parts of two short lines each, so the three read as one shape. */
export function howFundsWork(startsNow: boolean) {
  const create = { id: "create", lines: ["Create the", "invoice"] } as const;
  const pays = { id: "pays", lines: ["Your program", "pays"] } as const;
  return startsNow
    ? [create, { id: "start", lines: ["Start", "right away"] } as const, pays]
    : [
        create,
        pays,
        { id: "start", lines: ["Full access", "starts"] } as const,
      ];
}
