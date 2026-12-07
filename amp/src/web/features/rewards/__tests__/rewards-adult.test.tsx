import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import type {
  RewardClass,
  RewardReport,
} from "../../../../rewards/class-contracts";
import { DEFAULT_REWARD_SETTINGS } from "../../../../rewards/settings";
import { queryClient, sessionOptions } from "../../../lib/query";
import { useViewStore } from "../../school/view-store";
import { rewardRange, periodOf } from "../period";
import { RewardsReport } from "../RewardsReport";
import { ClassRewardsSection } from "../RewardsSections";

/* The adult's side of rewards (docs/rewards.md): nothing where they aren't
   open to the class, one switch, controls that save themselves, a child left
   off, and the report's share of time. Every name is made up. */
const O = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";
const ANA = "33333333-3333-4333-8333-333333333333";
const BEN = "44444444-4444-4444-8444-444444444444";
const auth = { accountId: "amp|teacher", token: "synthetic" };
const open = (over: Partial<Extract<RewardClass, { available: true }>> = {}) =>
  ({
    available: true,
    canEdit: true,
    settings: { ...DEFAULT_REWARD_SETTINGS },
    students: [
      { id: ANA, name: "Ana R.", leftOff: false },
      { id: BEN, name: "Ben T.", leftOff: false },
    ],
    ...over,
  }) satisfies RewardClass;
const report: RewardReport = {
  range: { from: "2026-11-30", to: "2026-12-06" },
  settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true },
  students: [
    {
      personId: ANA,
      name: "Ana R.",
      leftOff: false,
      earned: 40,
      spent: 25,
      balance: 15,
      marketMinutes: 10,
      gameMinutes: 6,
      practiceMinutes: 30,
      rewardShare: 0.25,
    },
    {
      personId: BEN,
      name: "Ben T.",
      leftOff: true,
      earned: 0,
      spent: 0,
      balance: 0,
      marketMinutes: 0,
      gameMinutes: 0,
      practiceMinutes: 0,
      rewardShare: null,
    },
  ],
};

afterEach(() => {
  cleanup();
  queryClient.clear();
  useViewStore.setState({ views: {} });
  vi.restoreAllMocks();
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

async function mount(
  settings: RewardClass,
  view: ReactNode,
  answer?: (url: string, body: unknown) => Response,
) {
  const posts: { url: string; body: Record<string, unknown> }[] = [];
  const gets: string[] = [];
  // The server's side: what it holds after each accepted change.
  let held = structuredClone(settings);
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      posts.push({ url, body });
      const refused = answer?.(url, body);
      if (refused) return refused;
      if (!held.available) return json({ error: "not_found" }, 404);
      if (url.includes("/students/")) {
        const id = url.split("/").pop()!;
        held = {
          ...held,
          students: held.students.map((student) =>
            student.id === id
              ? { ...student, leftOff: body.leftOff as boolean }
              : student,
          ),
        };
        return json({ id, leftOff: body.leftOff });
      }
      held = { ...held, settings: { ...held.settings, ...body } };
      return json({ settings: held.settings });
    }
    gets.push(url);
    return json(url.includes("/rewards/students") ? report : held);
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  window.scrollTo = () => {};
  queryClient.setQueryData(sessionOptions.queryKey, auth);
  const root = createRootRoute();
  const leaf = createRoute({
    getParentRoute: () => root,
    path: "/school/$org/classes/$class/settings",
    component: () => <>{view}</>,
  });
  const router = createRouter({
    routeTree: root.addChildren([leaf]),
    history: createMemoryHistory({
      initialEntries: [`/school/${O}/classes/${C}/settings`],
    }),
  });
  await act(async () => {
    await router.load();
  });
  const rendered = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { posts, gets, rendered };
}

test("where rewards aren't open to the class, its settings show nothing of them", async () => {
  const { gets, rendered } = await mount(
    { available: false },
    <div data-testid="page">
      <ClassRewardsSection orgId={O} classId={C} family={false} />
    </div>,
  );
  await waitFor(() => expect(gets.length).toBe(1));
  expect(gets[0]).toContain(`/school/classes/${C}/rewards`);
  expect(rendered.getByTestId("page").innerHTML).toBe("");
});

test("one switch turns rewards on, saved at once, the rest folded until then", async () => {
  const { posts } = await mount(
    open(),
    <ClassRewardsSection orgId={O} classId={C} family={false} />,
  );
  const toggle = await screen.findByRole("switch", {
    name: "Points and market",
  });
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  // One plain sentence says what turning it on does.
  expect(
    screen.getAllByText(
      "Correct answers earn points to spend on avatar items and game time.",
    ).length,
  ).toBeGreaterThan(0);
  // Off: the dials are folded away (inert), their values kept.
  const market = screen.getByRole("radiogroup", {
    name: "When the market opens",
    hidden: true,
  });
  expect(market.closest("[inert]")).not.toBeNull();
  fireEvent.click(toggle);
  await waitFor(() => expect(posts).toHaveLength(1));
  expect(posts[0]!.url).toContain(`/school/classes/${C}/rewards`);
  expect(posts[0]!.body).toEqual({ enabled: true });
  // On screen at once, before the server answers.
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  await waitFor(() => expect(market.closest("[inert]")).toBeNull());
  // The report is one row away.
  const link = screen.getByRole("link", { name: /Time in rewards/ });
  expect(link.getAttribute("href")).toBe(`/school/${O}/classes/${C}/rewards`);
});

test("the market's rule, the day's game time and a child left off each save alone", async () => {
  const { posts } = await mount(
    open({ settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true } }),
    <ClassRewardsSection orgId={O} classId={C} family />,
  );
  fireEvent.click(await screen.findByRole("radio", { name: "Set days" }));
  await waitFor(() => expect(posts).toHaveLength(1));
  // Set days with none yet starts from the school week, so it can open.
  expect(posts[0]!.body).toEqual({
    marketOpens: "days",
    marketDays: [1, 2, 3, 4, 5],
  });
  const days = await screen.findByRole("group", { name: "Market days" });
  expect(
    within(days)
      .getByRole("button", { name: "Mon" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  fireEvent.click(within(days).getByRole("button", { name: "Sat" }));
  await waitFor(() => expect(posts).toHaveLength(2));
  expect(posts[1]!.body).toEqual({ marketDays: [1, 2, 3, 4, 5, 6] });

  const cap = screen.getByRole("group", { name: "Game time a day" });
  expect(within(cap).getByRole("spinbutton").textContent).toBe("20 min");
  fireEvent.click(
    within(cap).getByRole("button", { name: "Increase game time a day" }),
  );
  await waitFor(() => expect(posts).toHaveLength(3));
  expect(posts[2]!.body).toEqual({ dailyPlayMinutes: 25 });

  // A family's words: children.
  expect(
    screen.getByText(/Children left off earn no points and see no market/),
  ).toBeTruthy();
  const left = screen.getByRole("group", { name: "Left off rewards" });
  fireEvent.click(within(left).getByRole("button", { name: "Ben T." }));
  await waitFor(() => expect(posts).toHaveLength(4));
  expect(posts[3]!.url).toContain(`/rewards/students/${BEN}`);
  expect(posts[3]!.body).toEqual({ leftOff: true });
  expect(
    within(left)
      .getByRole("button", { name: "Ben T." })
      .getAttribute("aria-pressed"),
  ).toBe("true");
});

test("a refused change goes back and says why, in a toast, logged", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  await mount(
    open(),
    <ClassRewardsSection orgId={O} classId={C} family={false} />,
    () => json({ error: "not_found" }, 404),
  );
  const toggle = await screen.findByRole("switch", {
    name: "Points and market",
  });
  fireEvent.click(toggle);
  expect(
    await screen.findByText(/Turning rewards on didn’t save/),
  ).toBeTruthy();
  await waitFor(() =>
    expect(toggle.getAttribute("aria-checked")).toBe("false"),
  );
  expect(logged).toHaveBeenCalled();
});

test("a reader who can't change them sees the values, not controls that would fail", async () => {
  await mount(
    open({
      canEdit: false,
      settings: {
        ...DEFAULT_REWARD_SETTINGS,
        enabled: true,
        dailyPlayMinutes: 30,
      },
    }),
    <ClassRewardsSection orgId={O} classId={C} family />,
  );
  const toggle = await screen.findByRole("switch", {
    name: "Points and market",
  });
  expect((toggle as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole("group", { name: "Game time a day" })).toBeNull();
  expect(screen.getByText("30 min")).toBeTruthy();
});

test("the report: each student's share of time, a dash before any, never a verdict", async () => {
  await mount(
    open({ settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true } }),
    <RewardsReport
      classId={C}
      words={{ one: "student", many: "students", place: "class" }}
      expected={2}
    />,
  );
  // The whole class first: 10 of 40 minutes.
  await screen.findByText("Market and games");
  const whole = document.querySelector<HTMLElement>(
    'dl[aria-label="The whole class"]',
  )!;
  expect(within(whole).getByText("Time in rewards")).toBeTruthy();
  expect(within(whole).getByText("25%")).toBeTruthy();
  expect(within(whole).getByText("30 min")).toBeTruthy();
  expect(screen.getAllByText("25%").length).toBeGreaterThan(0);
  expect(
    screen.getByRole("meter", { name: "Ana R.: share of time in rewards" }),
  ).toBeTruthy();
  expect(screen.getAllByText("Left off").length).toBeGreaterThan(0);
  const text = document.body.textContent ?? "";
  for (const verdict of [/too much/i, /lazy/i, /addict/i, /warning/i, /bad/i])
    expect(text).not.toMatch(verdict);
});

test("the period is a remembered choice, and a nonsense one recovers", () => {
  expect(periodOf("month")).toBe("month");
  expect(periodOf("forever")).toBe("week");
  expect(rewardRange("today", "2026-12-06")).toEqual({
    from: "2026-12-06",
    to: "2026-12-06",
  });
  expect(rewardRange("week", "2026-12-06")).toEqual({
    from: "2026-11-30",
    to: "2026-12-06",
  });
  expect(rewardRange("month", "2026-03-01").from).toBe("2026-02-02");
});
