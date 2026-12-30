import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Me } from "../../../../account/contracts";
import type { FamilyChild } from "../api";
import type { FamilyGamesState } from "../TodayGames";

/*
 * Games start on. A new family opens on where its child starts, with the
 * family's own notice under everything, so the child's Games line says it:
 * on, the most play in a day, the way to set it. Once an account.
 */
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({
    children,
    to: _to,
    params: _params,
    ref: _ref,
    ...rest
  }: {
    children: ReactNode;
    to: string;
    params: unknown;
    ref?: unknown;
  }) => (
    <a href="#" {...rest}>
      {children}
    </a>
  ),
}));
const { queryClient, sessionOptions, meOptions } =
  await import("../../../lib/query");
const { ChildGames } = await import("../TodayGames");

const session = { accountId: "family:parent", token: "fixture-token" };
const child = {
  id: "learner",
  name: "Bea",
  classes: [{ id: "class", personId: "person" }],
  capabilities: { practiceHere: true },
  access: { canPractice: true },
} as unknown as FamilyChild;
const state = {
  rewards: {
    settings: { enabled: true, dials: {} },
    dialDefaults: { "limit.dailySeconds": null, "bank.entrySeconds": 600 },
  },
  games: [],
  report: {
    students: [
      {
        personId: "person",
        leftOff: false,
        balanceSeconds: 60,
        gameMinutes: 0,
      },
    ],
  },
} as unknown as FamilyGamesState;

const line = (first: boolean, gamesTold: boolean) => {
  queryClient.setQueryData(meOptions(session).queryKey, {
    signedIn: true,
    gamesTold,
  } as unknown as Me);
  render(
    <QueryClientProvider client={queryClient}>
      <ChildGames
        state={state}
        child={child}
        classId="class"
        family="family"
        starting={null}
        onPlay={() => undefined}
        first={first}
      />
    </QueryClientProvider>,
  );
  return screen.getByRole("link", { name: "Bea’s games" }).textContent;
};
beforeEach(() =>
  queryClient.setQueryData(sessionOptions.queryKey, session as never),
);
afterEach(() => {
  cleanup();
  queryClient.clear();
});

test("a new family reads that games are on under its child", () => {
  expect(line(true, false)).toBe(
    "GamesOn. 1 of 10 min earnedNo daily limit. Set limits",
  );
});
test("told already, or a family whose own notice leads: the time alone", () => {
  expect(line(true, true)).toBe("Games1 of 10 min earned");
  cleanup();
  expect(line(false, false)).toBe("Games1 of 10 min earned");
});
