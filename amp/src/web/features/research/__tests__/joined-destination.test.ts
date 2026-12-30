// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import type { SignedInMe } from "../../../../account/contracts";
import type { AuthSession } from "../../../auth";
import { holdVisit } from "../../try/visit-store";
import { joinedDestination } from "../destination";

vi.mock("../../home/destination", () => ({
  homeDestination: async () => "/home-place",
}));

const session = { accountId: "a", token: "t" } as unknown as AuthSession;
function me(overrides: Partial<SignedInMe> = {}): SignedInMe {
  return {
    signedIn: true,
    account: { id: "a", email: "a@example.test", emailVerified: true },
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
  } as SignedInMe;
}
const nonce = `${"a".repeat(22)}.${Math.floor(Date.now() / 1000).toString(36)}`;
const holdAnswers = (count: number) =>
  holdVisit({
    start: "3-5",
    nonce,
    entries: Array.from({ length: count }, () => ({
      problem: "p",
      digest: "d",
      record: "{}",
      mac: "m",
    })),
    open: null,
  });
afterEach(() => localStorage.clear());

test("joined from a visit's result, a new account keeps its answers first", async () => {
  holdAnswers(8);
  for (const role of ["parent", "learner", "educator"] as const)
    expect(await joinedDestination(session, me(), role)).toBe("/start/keep");
});

test("with no answers held, a new account starts as who they said they are", async () => {
  expect(await joinedDestination(session, me(), "parent")).toBe(
    "/start/parent",
  );
  expect(await joinedDestination(session, me(), "learner")).toBe(
    "/start/myself",
  );
  expect(await joinedDestination(session, me(), "educator")).toBe("/start");
});

test("an account with a place goes to it, answers held or not", async () => {
  holdAnswers(8);
  const placed = me({
    next: "practice",
    setup: { persona: "parent", done: true },
  } as Partial<SignedInMe>);
  expect(await joinedDestination(session, placed, "parent")).toBe(
    "/home-place",
  );
});

/* The first-run record decides, not what exists (`me.setup`, owned by the
   server). A class start closes it, and migration 0201 closed the ones left
   open before that: an educator whose class is saved goes to the class. */
test("an educator with a class goes to it once their first run is closed", async () => {
  const teacher = (done: boolean) =>
    me({
      next: "practice",
      setup: { persona: "teacher", done },
      staffOf: [{ orgId: "o", orgName: "Birchwood Elementary", role: "admin" }],
    } as Partial<SignedInMe>);
  expect(await joinedDestination(session, teacher(true), "educator")).toBe(
    "/home-place",
  );
  // Left open (a class made before a class start closed it): the first
  // question again, which is why those records were closed.
  expect(await joinedDestination(session, teacher(false), "educator")).toBe(
    "/start",
  );
});
