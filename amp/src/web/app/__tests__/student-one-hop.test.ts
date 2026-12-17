import { isRedirect } from "@tanstack/react-router";
import { afterEach, expect, test, vi } from "vitest";
import { meOptions, queryClient } from "../../lib/query";
import { admit, knowStudentFirst, toOwnPlace } from "../sign-in-gate";

const STUDENT = { accountId: "school:student-1", token: "st_test" };
const LEARNER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const state = vi.hoisted(() => ({
  student: null as null | object,
  me: null as null | object,
}));
vi.mock("../../lib/student-device", async (original) => ({
  ...(await original<typeof import("../../lib/student-device")>()),
  studentSession: () => state.student,
}));
// The account as the server answers `/me` (features/home/destination.ts).
vi.mock("../../lib/api", async (original) => ({
  ...(await original<typeof import("../../lib/api")>()),
  request: async (path: string) => {
    if (path === "/me" && state.me) return state.me;
    throw new Error(`unexpected request ${path}`);
  },
}));

afterEach(() => {
  state.student = null;
  state.me = null;
  queryClient.clear();
  vi.restoreAllMocks();
});

const hrefOf = (attempt: () => void) => {
  try {
    attempt();
  } catch (thrown) {
    if (isRedirect(thrown)) return thrown.options.href;
    throw thrown;
  }
  return undefined;
};

test("a school student sent home lands on their practice in one hop, /me not cached before", async () => {
  state.student = STUDENT;
  const ME = {
    signedIn: true,
    account: { id: STUDENT.accountId, kind: "student", email: null },
    learners: [{ id: LEARNER, name: "Ada" }],
  };
  const ensure = vi
    .spyOn(queryClient, "ensureQueryData")
    .mockImplementation(async (options) => {
      queryClient.setQueryData(options.queryKey, ME as never);
      return ME as never;
    });
  // Before: only bare /practice is known (a second hop).
  expect(hrefOf(() => admit({ adults: true }))).toBe("/practice");
  await knowStudentFirst();
  expect(ensure).toHaveBeenCalledWith(
    expect.objectContaining({ queryKey: meOptions(STUDENT).queryKey }),
  );
  expect(hrefOf(() => admit({ adults: true }))).toBe(`/practice/${LEARNER}`);
});

test("a signed-in student on a public page (/try-it) goes to their own practice in one hop", async () => {
  state.student = STUDENT;
  const ME = {
    signedIn: true,
    next: "practice",
    account: { id: STUDENT.accountId, kind: "student", email: null },
    learners: [{ id: LEARNER, name: "Ada" }],
  };
  vi.spyOn(queryClient, "ensureQueryData").mockResolvedValue(STUDENT as never);
  state.me = ME;
  let thrown: unknown;
  await toOwnPlace().catch((error: unknown) => (thrown = error));
  expect(isRedirect(thrown)).toBe(true);
  expect((thrown as { options: { href: string } }).options.href).toBe(
    `/practice/${LEARNER}`,
  );
});

test("anyone else's navigation loads nothing ahead", async () => {
  const ensure = vi.spyOn(queryClient, "ensureQueryData");
  await knowStudentFirst();
  expect(ensure).not.toHaveBeenCalled();
});

test("a /me that fails to load is logged and the navigation goes on", async () => {
  state.student = STUDENT;
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(queryClient, "ensureQueryData").mockRejectedValue(new Error("down"));
  await expect(knowStudentFirst()).resolves.toBeUndefined();
  expect(warn).toHaveBeenCalled();
});
