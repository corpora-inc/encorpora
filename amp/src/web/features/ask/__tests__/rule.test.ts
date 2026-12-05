import { afterEach, expect, test } from "vitest";
import type { SignedInMe } from "../../../../account/contracts";
import {
  checkpointAt,
  checkpointSince,
} from "../../../../learning/checkpoints";
import {
  checkpointOf,
  grownUpOffer,
  planAskPersona,
  schoolAskShown,
  trialAccount,
} from "../rule";
import { stillSetAside, useAskStore } from "../store";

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
  expect(planAskPersona(me([learner({ adult: true })]), { child: false })).toBe(
    "adult",
  );
  expect(
    planAskPersona(me([learner()], { setup: { persona: "tutor" } } as never), {
      child: false,
    }),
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

test("the grown-up view of a family's child's sheet shows the plan, and only there", () => {
  const child = (over: Parameters<typeof me>[1] = {}) =>
    me([learner()], {
      ...over,
      account: { id: "school:p1", kind: "student", ...over.account },
      school: { orgName: "Family", family: true, levels: "shown" },
    } as Parameters<typeof me>[1]);
  // A child's session is never asked on its own screens…
  expect(planAskPersona(child(), { child: true })).toBeNull();
  // …but an adult asked to see the grown-up view: the plan, and its way here.
  expect(grownUpOffer(child(), learner(), { handed: true })).toBe("take-back");
  expect(grownUpOffer(child(), learner(), { handed: false })).toBe("link");
  // Not for a covered learner, nor a family the operator left out.
  expect(
    grownUpOffer(child(), learner({ hasAccess: true }), { handed: true }),
  ).toBeNull();
  expect(
    grownUpOffer(child({ account: { asks: "none" } }), learner(), {
      handed: true,
    }),
  ).toBeNull();
  // A school class's student has no result sheet, and no plan here either.
  const classStudent = me([learner()], {
    account: { id: "school:p2", kind: "student" },
    school: { orgName: "Fixture School", levels: "shown" },
  } as Parameters<typeof me>[1]);
  expect(grownUpOffer(classStudent, learner(), { handed: false })).toBeNull();
  // An adult's own session has its own asks (planAskPersona), not this one.
  expect(
    grownUpOffer(me([learner()]), learner(), { handed: false }),
  ).toBeNull();
});

test("Plans is in the menu of a trial account only", () => {
  expect(trialAccount(me([learner()]))).toBe(true);
  expect(trialAccount(me([learner({ hasAccess: true })]))).toBe(false);
  expect(trialAccount(me([]))).toBe(false);
  // A tutor's students are their families' own, outside `/me`.
  expect(trialAccount(me([], { setup: { persona: "tutor" } } as never))).toBe(
    true,
  );
});

test("a checkpoint every ten free problems after the first result, until the pause at 100", () => {
  const at = (used: number, over: Partial<Learner> = {}) =>
    checkpointOf(
      learner({
        freeAllowance: {
          problems: { total: 100, used, remaining: 100 - used },
          workbooks: {
            total: 5,
            earned: 0,
            made: 0,
            available: 0,
            nextAt: null,
          },
        },
        ...over,
      }),
    );
  expect(at(7)).toBeNull();
  // The first result's card from it until the first checkpoint.
  expect(at(8)).toBe("first-result");
  expect(at(19)).toBe("first-result");
  expect(at(20)).toBe("20");
  expect(at(29)).toBe("20");
  expect([30, 40, 50, 60, 70, 80, 90, 99].map((n) => at(n))).toEqual([
    "30",
    "40",
    "50",
    "60",
    "70",
    "80",
    "90",
    "90",
  ]);
  expect(at(100)).toBeNull();
  // A paying learner sees none.
  expect(at(30, { hasAccess: true })).toBeNull();
  // On the meter (answers and skips), since the checkpoint before.
  expect(checkpointAt(25)).toBe(20);
  expect(checkpointSince(20)).toBe(8);
  expect(checkpointSince(30)).toBe(20);
});

test("Not now sets a checkpoint aside until the next, the workbook's for the day", () => {
  const { dismiss } = useAskStore.getState();
  dismiss("amp|dana", "30", "2026-12-02");
  const set = useAskStore.getState().dismissed["amp|dana"]!;
  expect(set["30"]).toBe("2026-12-02");
  expect(set["40"]).toBeUndefined();
  expect(useAskStore.getState().dismissed["amp|other"]).toBeUndefined();
  // Still aside days later: the next checkpoint is another ask.
  expect(stillSetAside("30", "2026-12-02")).toBe(true);
  expect(stillSetAside("40", undefined)).toBe(false);
  // The workbook's ask and the school's come back the next day.
  expect(stillSetAside("workbook", "2020-01-01")).toBe(false);
  expect(stillSetAside("school", "2020-01-01")).toBe(false);
});
