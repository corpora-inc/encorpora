import { expect, test } from "vitest";
import type { SignedInMe } from "../../../../account/contracts";
import { payOrigin, planSheetHref } from "../paths";

/* "Choose your plan" opens over the screen it was asked for on, when that
   screen holds the overlay: the adult's levels (the pause's Continue with
   AMP), their practice (a checkpoint's See plans), Today, the account. */

const learner = (id: string, adult: boolean) => ({
  id,
  name: id,
  adult,
  deletedAt: null,
  access: [],
  stripeLinked: false,
  hasAccess: false,
});
const me = {
  signedIn: true,
  learners: [{ id: "pip" }],
  familyClass: { orgId: "fam-1" },
  family: { learners: [learner("you", true), learner("pip", false)] },
} as unknown as SignedInMe;
const adult = {
  ...me,
  learners: [],
  family: { learners: [learner("you", true)] },
} as unknown as SignedInMe;

test("over the adult's levels and their practice, the sheet opens where they are", () => {
  expect(payOrigin(adult, "/me", "you", "/account")).toBe("/me");
  expect(payOrigin(adult, "/practice/you", "you", "/account")).toBe(
    "/practice/you",
  );
  expect(payOrigin(adult, "/practice/you/skills/s1/", "you", "/account")).toBe(
    "/practice/you/skills/s1",
  );
  expect(planSheetHref(adult, "/practice/you", "/account", "you")).toBe(
    "/practice/you/pay/you",
  );
  expect(planSheetHref(adult, "/me", "/account")).toBe("/me/pay/you");
});

test("elsewhere, the learner's own place; another child's page, the child's own", () => {
  expect(payOrigin(adult, "/me/time", "you", "/account")).toBe("/account");
  expect(payOrigin(me, "/family/fam-1/kids/other", "pip", "/account")).toBe(
    "/family/fam-1/kids/pip",
  );
  expect(payOrigin(me, "/family/fam-1/kids/pip", "pip", "/account")).toBe(
    "/family/fam-1/kids/pip",
  );
});
