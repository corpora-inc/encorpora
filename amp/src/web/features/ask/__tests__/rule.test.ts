import { afterEach, expect, test } from "vitest";
import type { SignedInMe } from "../../../../account/contracts";
import {
  milestoneOf,
  planAskPersona,
  schoolAskShown,
  trialAccount,
} from "../rule";
import { useAskStore } from "../store";

/* Who is asked to buy (docs/commerce-experience.md, "Asking"). */

type Learner = SignedInMe["family"]["learners"][number];
const learner = (over: Partial<Learner> = {}): Learner => ({
  id: "pip",
  name: "Pip",
  deletedAt: null,
  access: [],
  stripeLinked: false,
  hasAccess: false,
  freeAllowance: {
    problems: { total: 100, used: 8, remaining: 92 },
    workbooks: { total: 5, earned: 1, made: 0, available: 1, nextAt: null },
  },
  ...over,
});
const me = (
  learners: Learner[],
  over: Omit<Partial<SignedInMe>, "account"> & {
    account?: Partial<SignedInMe["account"]>;
  } = {},
): SignedInMe =>
  ({
    signedIn: true,
    learners: [],
    ...over,
    account: { id: "amp|dana", kind: "provider", ...over.account },
    family: { consent: { status: "active" }, learners },
  }) as unknown as SignedInMe;

afterEach(() => useAskStore.setState({ dismissed: {} }));

test("a trial parent is asked from their child's eighth answer, never before", () => {
  const used = (n: number) =>
    learner({
      freeAllowance: {
        problems: { total: 100, used: n, remaining: 100 - n },
        workbooks: { total: 5, earned: 0, made: 0, available: 0, nextAt: null },
      },
    });
  expect(planAskPersona(me([used(7)]), { child: false })).toBeNull();
  expect(planAskPersona(me([used(8)]), { child: false })).toBe("parent");
});

test("an adult learning for themselves, and a tutor, are asked in their own words", () => {
  expect(
    planAskPersona(me([learner({ adult: true })]), { child: false }),
  ).toBe("adult");
  expect(
    planAskPersona(
      me([learner()], { setup: { persona: "tutor" } } as never),
      { child: false },
    ),
  ).toBe("tutor");
});

test("never a child, a paying family, a second parent, or an account left out", () => {
  expect(planAskPersona(me([learner()]), { child: true })).toBeNull();
  expect(
    planAskPersona(me([learner({ hasAccess: true })]), { child: false }),
  ).toBeNull();
  expect(
    planAskPersona(me([learner()], { secondParentOf: [{}] } as never), {
      child: false,
    }),
  ).toBeNull();
  // Internal and friends-and-family accounts are never asked; school staff
  // see the school ask only.
  expect(
    planAskPersona(me([learner()], { account: { asks: "none" } }), {
      child: false,
    }),
  ).toBeNull();
  const staff = me([learner()], { account: { asks: "school" } });
  expect(planAskPersona(staff, { child: false })).toBeNull();
  expect(schoolAskShown(staff, { child: false, demo: false })).toBe(true);
  expect(schoolAskShown(staff, { child: false, demo: true })).toBe(false);
  expect(
    schoolAskShown(me([], { account: { asks: "none" } }), {
      child: false,
      demo: false,
    }),
  ).toBe(false);
});

test("Plans is in the menu of a trial account only", () => {
  expect(trialAccount(me([learner()]))).toBe(true);
  expect(trialAccount(me([learner({ hasAccess: true })]))).toBe(false);
  expect(trialAccount(me([]))).toBe(false);
  // A tutor's students are their families' own, outside `/me`.
  expect(
    trialAccount(me([], { setup: { persona: "tutor" } } as never)),
  ).toBe(true);
});

test("milestones at 25 and 50, until the pause at 100 says it", () => {
  const at = (used: number) =>
    milestoneOf(
      learner({
        freeAllowance: {
          problems: { total: 100, used, remaining: 100 - used },
          workbooks: { total: 5, earned: 0, made: 0, available: 0, nextAt: null },
        },
      }),
    );
  expect(at(24)).toBeNull();
  expect(at(25)).toBe("25");
  expect(at(49)).toBe("25");
  expect(at(50)).toBe("50");
  expect(at(100)).toBeNull();
});

test("Not now lasts the rest of the day on this device, for that ask only", () => {
  const { dismiss } = useAskStore.getState();
  dismiss("amp|dana", "25", "2026-12-02");
  const set = useAskStore.getState().dismissed["amp|dana"]!;
  expect(set["25"]).toBe("2026-12-02");
  expect(set["50"]).toBeUndefined();
  expect(useAskStore.getState().dismissed["amp|other"]).toBeUndefined();
});
