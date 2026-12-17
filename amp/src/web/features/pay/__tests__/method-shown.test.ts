import { expect, test } from "vitest";
import { methodShown } from "../PlanPicker";

/* The pay sheet opens on Education funds for an account that pays with a
   program taking invoices (account/program.ts). */

test("an account's program opens Education funds, from the first frame", () => {
  const base = { funds: true, program: "az-esa", selling: ["az-esa"] };
  expect(methodShown({ ...base, pending: false })).toBe("esa");
  // Still loading the programs: already the program's tab, so nothing
  // switches under the reader.
  expect(methodShown({ ...base, pending: true, selling: [] })).toBe("esa");
});

test("card without a program, or when the program isn't taking invoices", () => {
  expect(
    methodShown({ funds: true, program: null, pending: false, selling: [] }),
  ).toBe("card");
  expect(
    methodShown({
      funds: true,
      program: "nh-efa",
      pending: false,
      selling: ["az-esa"],
    }),
  ).toBe("card");
  expect(
    methodShown({
      funds: false,
      program: "az-esa",
      pending: false,
      selling: ["az-esa"],
    }),
  ).toBe("card");
});

test("the reader's own choice stands", () => {
  expect(
    methodShown({
      funds: true,
      chosen: "card",
      program: "az-esa",
      pending: false,
      selling: ["az-esa"],
    }),
  ).toBe("card");
});
