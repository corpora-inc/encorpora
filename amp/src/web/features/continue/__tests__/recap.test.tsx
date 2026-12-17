import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { learnerFrontierOptions } from "../../../lib/learning-view";
import { meKey, queryClient, sessionOptions } from "../../../lib/query";
import { ownPracticeOptions } from "../../me/api";
import { RecapLine } from "../Recap";

/* The pause's recap sits over the adult's own levels (`/me`): it names the
   same best guess the page shows ("Best guess Grade 7", 6.83), from the
   same estimate, never the stored snapshot's older one. */

const SESSION = { accountId: "amp|ada", token: "t" };
const estimate = (level: number) => ({
  level,
  sd: 0.6,
  low: level - 1,
  high: level + 1,
  answered: 100,
  independent: 80,
});

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => {})),
  );
  queryClient.setQueryData(sessionOptions.queryKey, () => SESSION);
  queryClient.setQueryData(meKey(SESSION.accountId), {
    signedIn: true,
    account: { id: SESSION.accountId, kind: "provider" },
    learners: [],
    family: {
      learners: [
        {
          id: "you",
          name: "Ada",
          adult: true,
          simulation: false,
          deletedAt: null,
          hasAccess: false,
          freeAllowance: {
            problems: { total: 100, used: 100, remaining: 0 },
            workbooks: { total: 5, earned: 5, made: 5, available: 0, nextAt: null },
          },
        },
      ],
    },
  });
  // The stored snapshot, a step behind the live estimate.
  queryClient.setQueryData(ownPracticeOptions(SESSION).queryKey, {
    learner: { id: "you", name: "Ada" },
    record: {
      level: {
        overall: estimate(6.2),
        strands: { decimals: estimate(6.9) },
      },
      strands: [{ id: "decimals", label: "Decimals" }],
    },
  } as never);
  // What `/me`'s Levels draw: Best guess Grade 7 (6.83).
  queryClient.setQueryData(learnerFrontierOptions(SESSION, "you").queryKey, {
    expected: 12,
    overall: estimate(6.83),
    strands: { decimals: estimate(7.4), geometry: estimate(6.5) },
  });
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

test("the pause names the best guess the adult's Levels page shows", () => {
  render(
    <QueryClientProvider client={queryClient}>
      <RecapLine learnerId="you" withAnswered={false} />
    </QueryClientProvider>,
  );
  expect(
    screen.getByText("Working at Grade 7 · strongest in Decimals"),
  ).toBeTruthy();
});
