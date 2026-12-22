import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { dataUse } from "../../../policy/data-use";
import type { AuthSession } from "../../auth";
import { noteTermsShown, postTermsShown } from "../terms-shown";

/* What the sign-up screen showed, carried to the account it made, once. */
const sent = vi.hoisted(() => ({ bodies: [] as string[], ok: true }));
vi.mock("../request-transport", () => ({
  requestFetch: vi.fn(async (_path: string, init: { body: string }) => {
    sent.bodies.push(init.body);
    return new Response(JSON.stringify({ granted: true }), {
      status: sent.ok ? 200 : 503,
    });
  }),
}));
const session: AuthSession = { accountId: "amp|parent", token: "t" };
beforeEach(() => {
  localStorage.clear();
  sent.bodies = [];
  sent.ok = true;
});
afterEach(() => vi.useRealTimers());

test("sent once with its version, after a failure too", async () => {
  expect(await postTermsShown(session)).toBe(false);
  noteTermsShown();
  sent.ok = false;
  expect(await postTermsShown(session)).toBe(false);
  sent.ok = true;
  expect(await postTermsShown(session)).toBe(true);
  expect(await postTermsShown(session)).toBe(false);
  expect(sent.bodies).toHaveLength(2);
  expect(JSON.parse(sent.bodies[1]!)).toEqual({
    version: dataUse.version,
    shownAt: expect.any(Number),
  });
});

test("the first showing stands, other words and old ones don't, and no student sends it", async () => {
  vi.useFakeTimers({ now: 1_000_000 });
  noteTermsShown();
  vi.setSystemTime(2_000_000);
  noteTermsShown();
  expect(await postTermsShown({ ...session, accountId: "school:1" })).toBe(
    false,
  );
  await postTermsShown(session);
  expect(JSON.parse(sent.bodies[0]!).shownAt).toBe(1_000_000);
  noteTermsShown();
  vi.setSystemTime(2_000_000 + 15 * 86_400_000);
  expect(await postTermsShown(session)).toBe(false);
  localStorage.setItem(
    "amp.terms-shown.v1",
    JSON.stringify({ version: "older", shownAt: Date.now() }),
  );
  expect(await postTermsShown(session)).toBe(false);
  expect(sent.bodies).toHaveLength(1);
});
