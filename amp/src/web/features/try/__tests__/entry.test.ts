// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";

/* `/try-it` signed out: the problems where visits are on, else sign-up,
   before the screen loads (entry.ts). The open library's Try it free and
   older links arrive here. */

const tracked = vi.hoisted(() => [] as unknown[][]);
vi.mock("../../../lib/analytics", () => ({
  // The visit's events; the sign-in configuration's own are elsewhere.
  track: (...args: unknown[]) =>
    String(args[0]).startsWith("visit_") && tracked.push(args),
}));

const nonce = `${"a".repeat(22)}.${Math.floor(Date.now() / 1000).toString(36)}`;
const entry = { problem: "p", digest: "d", record: "{}", mac: "m" };
const server = (visits: boolean | undefined, probe = 503) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url === "/api/v1/auth-config")
      return Response.json({
        mode: "accounts",
        passwords: true,
        providers: [],
        ...(visits === undefined ? {} : { visits }),
      });
    if (url === "/api/v1/visit")
      return probe === 200
        ? Response.json({ available: true })
        : Response.json({ error: "visit_unavailable" }, { status: probe });
    throw new Error(`unexpected request ${url}`);
  });
/** Each test its own page: the configuration is asked once per page. */
const entryOf = async () => (await import("../entry")).tryItEntry;
const hold = (answered: number) =>
  localStorage.setItem(
    "amp.visit.v1",
    JSON.stringify({
      start: "3-5",
      nonce,
      entries: Array.from({ length: answered }, () => entry),
      open: null,
    }),
  );

beforeEach(() => {
  vi.resetModules();
  tracked.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

test("visits off: sign-up, told why, with no visit request", async () => {
  const fetched = server(false);
  expect(await (await entryOf())()).toBe("sign-up");
  expect(fetched.mock.calls.map(([url]) => String(url))).toEqual([
    "/api/v1/auth-config",
  ]);
  expect(tracked).toEqual([["visit_unavailable", { reason: "off" }]]);
  expect(sessionStorage.getItem("amp.sign-up-entry")).toContain("pitch-try");
});

test("visits on: the problems", async () => {
  server(true);
  expect(await (await entryOf())()).toBe("try");
  expect(tracked).toEqual([]);
});

test("a server that doesn't say is asked", async () => {
  server(undefined, 200);
  expect(await (await entryOf())()).toBe("try");
  server(undefined, 503);
  vi.resetModules();
  expect(await (await entryOf())()).toBe("sign-up");
});

test("visits off: a finished visit's result still shows, to keep it", async () => {
  const fetched = server(false);
  hold(8);
  expect(await (await entryOf())()).toBe("try");
  expect(fetched).not.toHaveBeenCalled();
});

test("visits off: a visit part-way goes to sign-up, its answers kept in this browser", async () => {
  server(false);
  hold(3);
  expect(await (await entryOf())()).toBe("sign-up");
  expect(localStorage.getItem("amp.visit.v1")).not.toBeNull();
});

test("a preload (the pitch loads `/try-it` ahead) decides the same and records nothing", async () => {
  server(false);
  expect(await (await entryOf())({ preload: true })).toBe("sign-up");
  expect(tracked).toEqual([]);
  expect(sessionStorage.getItem("amp.sign-up-entry")).toBeNull();
});
