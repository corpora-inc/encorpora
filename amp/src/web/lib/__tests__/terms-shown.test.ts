import { beforeEach, expect, test, vi } from "vitest";
import { dataUse } from "../../../policy/data-use";
import type { AuthSession } from "../../auth";
import { noteTermsShown, postTermsShown } from "../terms-shown";

/* What this tab's sign-up screen showed, carried to the account it made, once. */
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
  sessionStorage.clear();
  sent.bodies = [];
  sent.ok = true;
});

test("sent once with its version, after a failure too", async () => {
  expect(await postTermsShown(session)).toBe(false);
  noteTermsShown();
  sent.ok = false;
  expect(await postTermsShown(session)).toBe(false);
  sent.ok = true;
  expect(await postTermsShown(session)).toBe(true);
  expect(await postTermsShown(session)).toBe(false);
  expect(sent.bodies).toHaveLength(2);
  expect(JSON.parse(sent.bodies[1]!)).toEqual({ version: dataUse.version });
});

test("this tab's alone, and no student sends it", async () => {
  noteTermsShown();
  expect(localStorage.length).toBe(0);
  expect(await postTermsShown({ ...session, accountId: "school:1" })).toBe(
    false,
  );
  // Another tab has its own session storage.
  sessionStorage.clear();
  expect(await postTermsShown(session)).toBe(false);
  expect(sent.bodies).toHaveLength(0);
});
