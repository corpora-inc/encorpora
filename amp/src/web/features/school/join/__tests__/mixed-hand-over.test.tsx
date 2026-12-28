import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { StudentGrant } from "../../../../../schools/contracts";
import { AppError } from "../../../../lib/AppError";
import { queryClient } from "../../../../lib/query";
import {
  openProblem,
  rememberAreaProblem,
  rememberOpenProblem,
} from "../../../practice/open-problem";
import { useHandOver } from "../../classes/today/use-hand-over";
import { useFinishSignIn } from "../api";

/** The child's saved practice, and everything asked, in order. */
const server = vi.hoisted(() => ({
  revision: 3,
  focusSkillId: null as string | null,
  /** Changes another device saves between a read here and its write. */
  elsewhere: 0,
  failure: null as null | (() => unknown),
  log: [] as string[],
}));
const CHILD = "11111111-1111-4111-8111-111111111111";
const grant = { accountId: "school:wren", token: "st_wren", mode: "device" };
vi.mock("../../../../lib/api", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/api")>()),
  request: vi.fn(
    async (
      path: string,
      _schema: unknown,
      options: { body?: { skillId?: string | null; revision?: number } } = {},
    ) => {
      if (path.endsWith("/practice-here")) {
        server.log.push("grant");
        return grant;
      }
      if (!path.endsWith("/practice-state")) throw new Error(path);
      if (server.failure) throw server.failure();
      if (options.body) {
        server.log.push(`hold ${options.body.skillId}`);
        if (server.elsewhere) {
          server.elsewhere--;
          server.revision++;
        }
        if (options.body.revision !== server.revision)
          throw new AppError("validation", "", false, null, null, 409);
        server.revision++;
        server.focusSkillId = options.body.skillId ?? null;
      }
      return { revision: server.revision, focusSkillId: server.focusSkillId };
    },
  ),
}));
vi.mock("@tanstack/react-router", async (actual) => ({
  ...(await actual<typeof import("@tanstack/react-router")>()),
  useLocation: () => ({ href: "/family/f" }),
  useNavigate: () => async (to: { params: { _splat: string } }) =>
    void server.log.push(`open ${to.params._splat}`),
}));
vi.mock("../../../live/RaiseHandSlot", () => ({
  preloadStudentHand: async () => undefined,
}));
vi.mock("../../../../auth", async (actual) => ({
  ...(await actual<typeof import("../../../../auth")>()),
  notifyDeviceSessionChanged: () => undefined,
}));

beforeEach(() => {
  queryClient.clear();
  sessionStorage.clear();
  Object.assign(server, {
    revision: 3,
    focusSkillId: null,
    elsewhere: 0,
    failure: null,
    log: [],
  });
  // `/me` is read on the way, and may fail: practice reads it itself.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 503 })),
  );
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const family = () =>
  renderHook(() => useHandOver({ accountId: "amp|parent", token: "t" })).result;

test("the child's Practice after a held skill opens mixed: the hold is off before practice opens", async () => {
  server.focusSkillId = "scatterplots";
  await family().current.handOver(CHILD);
  expect(server.focusSkillId).toBeNull();
  expect(server.log).toEqual(["grant", "hold null", `open practice/${CHILD}`]);
});

test("nothing held: nothing is saved, so a problem left open is still theirs", async () => {
  rememberOpenProblem(CHILD, "p-1");
  await family().current.handOver(CHILD);
  expect(server.log).toEqual(["grant", `open practice/${CHILD}`]);
  expect(openProblem(CHILD)).toBe("p-1");
});

test("a problem left open in an area is not the first of mixed practice", async () => {
  rememberOpenProblem(CHILD, "p-2");
  rememberAreaProblem(CHILD, "p-2");
  await family().current.handOver(CHILD);
  expect(openProblem(CHILD)).toBeNull();
});

test("a tap on a skill opens practice at that skill; its hold is practice's own to save", async () => {
  server.focusSkillId = "scatterplots";
  await family().current.handOver(CHILD, { skill: "add-within-10" });
  expect(server.log).toEqual([
    "grant",
    `open practice/${CHILD}/skills/add-within-10`,
  ]);
  expect(server.focusSkillId).toBe("scatterplots");
});

test("something saved elsewhere meanwhile is read again, and mixed made over it", async () => {
  server.focusSkillId = "scatterplots";
  server.elsewhere = 1;
  await family().current.handOver(CHILD);
  expect(server.focusSkillId).toBeNull();
  expect(server.log.at(-1)).toBe(`open practice/${CHILD}`);
});

test("a hold that could not be taken off never opens practice still held", async () => {
  server.focusSkillId = "scatterplots";
  server.failure = () => new AppError("validation", "", false, null, null, 400);
  const hook = family();
  await hook.current.handOver(CHILD);
  await vi.waitFor(() =>
    expect(hook.current.error).toBe(
      "Practice didn’t start. Try again in a moment.",
    ),
  );
  expect(server.log).toEqual(["grant"]);
});

test("a class student's own sign-in keeps what they had chosen", async () => {
  server.focusSkillId = "scatterplots";
  const finish = renderHook(() => useFinishSignIn()).result.current;
  await finish(grant as StudentGrant);
  expect(server.focusSkillId).toBe("scatterplots");
  expect(server.log).toEqual(["open practice"]);
});
