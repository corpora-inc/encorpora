import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { queryClient, sessionOptions } from "../../../lib/query";
import { deferIdentity } from "../../school/join/deferred-identity";
import type { HandOver } from "../../../lib/hand-over";

/** The arcade as a child is handed the device straight into it
 * (school/join/api.ts, "games"), and as Forward finds it afterwards. */
const PIP = "22222222-2222-4222-8222-222222222222";
const PARENT = { accountId: "amp|parent", token: "parent" };
const CHILD = { accountId: `school:${PIP}`, token: "st_pip" };
const FAMILY = "/family/f";
const server = vi.hoisted(() => ({
  asked: [] as string[],
  session: null as null | { id: string },
  refuses: false,
  reading: null as null | (() => void),
}));
vi.mock("../../market/api", () => ({
  rewardsStateOptions: (session: { token: string }) => ({
    queryKey: ["state", session.token],
    queryFn: async () => {
      server.asked.push(`state ${session.token}`);
      server.reading?.();
      return { enabled: true, session: server.session };
    },
    staleTime: 0,
  }),
  rewardsCatalogOptions: () => ({ queryKey: ["catalog"] }),
  startSession: async (session: { token: string }) => {
    server.asked.push(`start ${session.token}`);
    if (server.refuses) throw new Error("daily-limit");
    return {};
  },
  putSession: () => server.asked.push("put"),
}));
vi.mock("../api", () => ({
  arcadeShelfOptions: (session: { token: string }) => ({
    queryKey: ["shelf", session.token],
    queryFn: async () => {
      server.asked.push(`shelf ${session.token}`);
      return { games: [] };
    },
  }),
  shelvedGameOptions: () => ({ queryKey: ["game"] }),
}));
vi.mock("../game-screen", () => ({ loadGameScreen: async () => undefined }));
const { arcadeRouteLoader } = await import("../loaders");

let ended: AbortController;
const handOver = () => {
  ended = new AbortController();
  deferIdentity(CHILD, { signal: ended.signal } as HandOver);
};
const mark = { ampFamilyPractice: { learnerId: PIP, returnTo: FAMILY } };
const open = (state: object = mark) =>
  arcadeRouteLoader({ params: { learnerId: PIP }, location: { state } });

beforeEach(() => {
  queryClient.clear();
  queryClient.setQueryData(sessionOptions.queryKey, PARENT);
  Object.assign(server, {
    asked: [],
    session: null,
    refuses: false,
    reading: null,
  });
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  ended?.abort();
  vi.restoreAllMocks();
});

test("handed the device into the games: read as the child, the visit begun, whole before it shows", async () => {
  handOver();
  await open();
  expect(server.asked).toEqual([
    "state st_pip",
    "start st_pip",
    "put",
    "shelf st_pip",
  ]);
});

test("a visit still open goes on; a bank or a day that says no still opens the games, which say why", async () => {
  handOver();
  server.session = { id: "s" };
  await open();
  expect(server.asked).toEqual(["state st_pip", "shelf st_pip"]);
  server.session = null;
  server.refuses = true;
  await open();
  expect(server.asked.at(-1)).toBe("start st_pip");
});

test("a parent who has moved on begins no visit", async () => {
  handOver();
  server.reading = () => ended.abort();
  await open();
  expect(server.asked).not.toContain("start st_pip");
});

test("Forward to it once the device is the parent's: they stay where they handed it over", async () => {
  await expect(open()).rejects.toMatchObject({
    options: { href: FAMILY, replace: true },
  });
  // The parent's own way to their child's games is unchanged.
  await expect(open({})).resolves.toBeUndefined();
  // And the child's is the child's.
  queryClient.setQueryData(sessionOptions.queryKey, CHILD);
  await expect(open()).resolves.toBeUndefined();
});
