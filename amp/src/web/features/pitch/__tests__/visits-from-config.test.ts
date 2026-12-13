// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";

/* The sign-in configuration carries the server's visits switch
   (`AMP_VISITS`, server/visit/switch.ts), so Try it free knows before it is
   pressed and never asks `/api/v1/visit` (visit-available.ts). */

const config = (extra: object) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    Response.json({
      mode: "accounts",
      passwords: true,
      providers: [],
      ...extra,
    }),
  );
/** Each test its own page: the configuration is asked once per page. */
const page = async () => ({
  auth: await import("../../../auth-config"),
  visits: await import("../visit-available"),
});

beforeEach(() => vi.resetModules());
afterEach(() => vi.restoreAllMocks());

test("visits off in the configuration: Try it free's answer is off, with no question", async () => {
  const fetched = config({ visits: false });
  const { auth, visits } = await page();
  await auth.fetchAuthConfig();
  expect(visits.knownVisitAnswer()).toEqual({
    available: false,
    reason: "off",
  });
  expect(await visits.visitAvailable()).toEqual({
    available: false,
    reason: "off",
  });
  expect(fetched.mock.calls.map(([url]) => String(url))).toEqual([
    "/api/v1/auth-config",
  ]);
});

test("visits on in the configuration: the problems, with no question", async () => {
  const fetched = config({ visits: true });
  const { auth, visits } = await page();
  await auth.fetchAuthConfig();
  expect(await visits.visitAvailable()).toEqual({ available: true });
  expect(fetched).toHaveBeenCalledTimes(1);
});

test("a server that doesn't say (older than the switch): Try it free asks it", async () => {
  config({});
  const { auth, visits } = await page();
  await auth.fetchAuthConfig();
  expect(visits.knownVisitAnswer()).toBeUndefined();
});
