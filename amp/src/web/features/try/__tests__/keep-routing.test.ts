// @vitest-environment jsdom
import { afterEach, expect, test } from "vitest";
import type { SignedInMe } from "../../../../account/contracts";
import { keepsVisit, routeFor } from "../../onboarding/guard";
import { holdVisit } from "../visit-store";

function me(overrides: Partial<SignedInMe> = {}): SignedInMe {
  return {
    signedIn: true,
    account: { id: "new", email: "new@example.test", emailVerified: true },
    consent: { status: "none", method: null },
    learners: [],
    family: {
      consent: {
        status: "not-recorded",
        policyVersion: null,
        recordedAt: null,
        withdrawnAt: null,
      },
      learners: [],
      retained: {
        identity: "",
        financial: "",
        backups: "",
        privacyAuditDays: 30,
      },
    },
    next: "start",
    ...overrides,
  };
}
const nonce = `${"a".repeat(22)}.${Math.floor(Date.now() / 1000).toString(36)}`;
const entry = { problem: "p", digest: "d", record: "{}", mac: "m" };
const hold = (answers: number) =>
  holdVisit({
    start: "6-8",
    nonce,
    entries: Array.from({ length: answers }, () => entry),
    open: null,
  });
const at = (pathname: string, search: Record<string, unknown> = {}) => ({
  pathname,
  search,
});
afterEach(() => localStorage.clear());

test("a new account holding answers is asked who answered them, once", () => {
  hold(8);
  expect(keepsVisit(me())).toBe(true);
  // A provider's sign-up returns to /start: one hop to the answers.
  expect(routeFor(me(), at("/start"))).toEqual({ to: "/start/keep" });
  expect(routeFor(me(), at("/start/keep"))).toBeNull();
  // Own practice open to a new adult is not a place yet.
  const open = me({
    adultPractice: { eligible: true, learner: null },
  } as Partial<SignedInMe>);
  expect(keepsVisit(open)).toBe(true);
});

test("with no answers held, or a place already, /start/keep is /start", () => {
  expect(keepsVisit(me())).toBe(false);
  expect(routeFor(me(), at("/start/keep"))).toEqual({ to: "/start" });
  expect(routeFor(me(), at("/start"))).toBeNull();
  // A visit started but not answered is nothing to keep.
  hold(0);
  expect(routeFor(me(), at("/start/keep"))).toEqual({ to: "/start" });
  // An account with a place keeps none, and adds a place at /start as ever.
  hold(3);
  const established = me({
    next: "practice",
    setup: { persona: "parent", done: true },
    familyClass: { orgId: "o", classId: "c" } as SignedInMe["familyClass"],
  });
  expect(keepsVisit(established)).toBe(false);
  expect(routeFor(established, at("/start/keep"))).toEqual({ to: "/start" });
  expect(routeFor(established, at("/start"))).toBeNull();
});
