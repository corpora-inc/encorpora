import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { queryClient } from "../../../lib/query";
import { useCardOutcome } from "../CardDone";
import { usePayStore } from "../store";

/* Back from Stripe, a paid enrollment is claimed for its learner. When that
   claim fails, "Check again" sends it again: one new claim per press, never
   two at once, and the confirmation follows it to "Payment received". */

const SESSION = { accountId: "amp|parent", token: "t" };
const PURCHASE = "11111111-1111-4111-8111-111111111111";
const LEARNER = { id: "kid", name: "Ada", hasAccess: false } as never;
const ME = {
  account: { id: SESSION.accountId },
  consent: { status: "pending" },
  family: { metaPurchaseMeasurement: undefined, learners: [LEARNER] },
} as never;

const server = vi.hoisted(() => ({
  claims: 0,
  fail: true,
  phase: "paid" as string,
  pending: null as null | (() => void),
  hold: false,
}));
vi.mock("../../../lib/api", async (original) => ({
  ...(await original<typeof import("../../../lib/api")>()),
  request: async (path: string) => {
    if (path === "/billing/enrollment")
      return {
        available: true,
        notice: null,
        noticeDigest: null,
        purchase: {
          id: PURCHASE,
          interval: "year",
          phase: server.phase,
          learnerId: null,
          url: null,
        },
      };
    if (path === "/billing/enrollment/claim") {
      server.claims += 1;
      if (server.hold)
        await new Promise<void>((resolve) => (server.pending = resolve));
      if (server.fail) throw new Error("claim failed");
      server.phase = "assigned";
      return { assigned: true };
    }
    throw new Error(`unexpected request ${path}`);
  },
}));
vi.mock("../../privacy/useMetaPurchaseContext", () => ({
  useMetaPurchaseContext: () => undefined,
}));

beforeEach(() => {
  Object.assign(server, {
    claims: 0,
    fail: true,
    phase: "paid",
    pending: null,
    hold: false,
  });
  // This tab opened that checkout for this learner.
  usePayStore.setState({ accounts: {} });
  usePayStore.getState().checkoutReturned(SESSION.accountId, {
    learnerId: "kid",
    kind: "enrollment",
    checkoutId: PURCHASE,
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.restoreAllMocks();
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

test("Check again sends the failed claim again, once per press, and the payment is received", async () => {
  const { result } = renderHook(
    () => useCardOutcome(SESSION, ME, LEARNER),
    { wrapper },
  );
  await waitFor(() => expect(result.current.outcome.state).toBe("failed"));
  expect(server.claims).toBe(1);

  // Pressed twice before the first answer: one claim in flight.
  server.fail = false;
  server.hold = true;
  act(() => {
    result.current.retry();
    result.current.retry();
  });
  await waitFor(() => expect(server.claims).toBe(2));
  expect(result.current.outcome.state).toBe("confirming");
  act(() => result.current.retry());
  expect(server.claims).toBe(2);

  await act(async () => server.pending?.());
  await waitFor(() => expect(server.phase).toBe("assigned"));
  expect(server.claims).toBe(2);
});
