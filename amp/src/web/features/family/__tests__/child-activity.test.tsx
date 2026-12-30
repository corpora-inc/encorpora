import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import { childTimeOptions } from "../api";
import { ChildActivity } from "../ChildActivity";

// The day's practice time never arrives in this test: the wait itself.
vi.mock("../../../lib/api", async (actual) => ({
  ...(await actual<typeof import("../../../lib/api")>()),
  request: vi.fn(() => new Promise(() => {})),
}));
afterEach(cleanup);

test("while a child's practice time loads, the chart's room is held, so nothing below moves", () => {
  const client = new QueryClient();
  const place = {
    session: { accountId: "amp|parent", token: "t" },
    family: "fam",
    data: { today: { date: "2026-11-17" } },
  } as unknown as Parameters<typeof ChildActivity>[0]["place"];
  render(
    <QueryClientProvider client={client}>
      <ChildActivity
        place={place}
        learner="kid"
        record={{ weeks: [{ week: "2026-11-09", minutes: 12 }] } as never}
        last="2026-11-10"
      />
    </QueryClientProvider>,
  );
  const reserve = document.querySelector("[data-activity-reserve]");
  expect(reserve).not.toBeNull();
  expect(reserve!.className).toMatch(/reserve/);
  expect(reserve!.textContent).toContain("Loading practice time");
  expect(screen.queryByRole("group")).toBeNull();
});

test("a child who has never practiced shows their line at once, in the chart's height", () => {
  const client = new QueryClient();
  const place = {
    session: { accountId: "amp|parent", token: "t" },
    family: "fam",
    data: { today: { date: "2026-11-17" } },
  } as unknown as Parameters<typeof ChildActivity>[0]["place"];
  render(
    <QueryClientProvider client={client}>
      <ChildActivity
        place={place}
        learner="kid"
        record={{ weeks: [{ week: "2026-11-09", minutes: 0 }] } as never}
        last={null}
      />
    </QueryClientProvider>,
  );
  expect(document.querySelector("[data-activity-reserve]")).toBeNull();
  // It holds the chart's height: a first practice arriving later moves
  // nothing below (the child page's Skills earned).
  expect(
    screen.getByText("No practice in the past two weeks.").className,
  ).toMatch(/reserve/);
});

// Three answers in under a minute round to 0 minutes, and a level takes more
// answers than three to find: neither says whether a child practiced.
const quick = (
  days: { day: string; minutes: number; problems: number }[],
  weeks: { week: string; minutes: number; problems?: number }[],
  last: string | null = "2026-11-17",
) => {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  const session = { accountId: "amp|parent", token: "t" };
  client.setQueryData(
    childTimeOptions(session, "fam", "kid", "month", "2026-11-04").queryKey,
    { days } as never,
  );
  return render(
    <QueryClientProvider client={client}>
      <ChildActivity
        place={
          {
            session,
            family: "fam",
            data: { today: { date: "2026-11-17" } },
          } as never
        }
        learner="kid"
        record={{ level: null, weeks } as never}
        last={last}
      />
    </QueryClientProvider>,
  ).container;
};

test("any practice today, however short, is never none: by day and by week", () => {
  const page = quick(
    [{ day: "2026-11-17", minutes: 0, problems: 3 }],
    [
      { week: "2026-11-09", minutes: 0, problems: 0 },
      { week: "2026-11-16", minutes: 0, problems: 3 },
    ],
  );
  expect(page.textContent).toContain("<1 min · 3 problems · Today");
  expect(page.textContent).not.toMatch(/no practice/i);
  fireEvent.click(screen.getByText("Weekly"));
  expect(page.textContent).toContain("<1 min · 3 problems · Week of Nov 16");
  expect(page.textContent).not.toMatch(/no practice/i);
});

test("days or weeks read before the answer came say when they last practiced", () => {
  const page = quick([], [{ week: "2026-11-16", minutes: 0 }]);
  expect(page.textContent).toContain("Last practiced today.");
  fireEvent.click(screen.getByText("Weekly"));
  expect(page.textContent).toContain("Last practiced today.");
  expect(page.textContent).not.toMatch(/no practice/i);
});

test("a fortnight with nothing in it still says so, by the last day practiced", () => {
  const page = quick(
    [],
    [
      { week: "2026-10-05", minutes: 0, problems: 2 },
      { week: "2026-11-16", minutes: 0, problems: 0 },
    ],
    "2026-10-06",
  );
  expect(page.textContent).toContain("No practice in the past two weeks.");
});
