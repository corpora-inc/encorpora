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
  RewardGame,
  RewardReport,
} from "../../../../rewards/class-contracts";
import { DEFAULT_REWARD_SETTINGS } from "../../../../rewards/settings";
import { DEFAULT_VALUES, dialIds } from "../../../../rewards/variables";
import { qk } from "../../../lib/keys";
import { queryClient, sessionOptions } from "../../../lib/query";
import { useViewStore } from "../../school/view-store";
import { rewardRange, periodOf } from "../period";
import { FamilyGamesReport, RewardsReport } from "../RewardsReport";
import { rewardWords } from "../RewardsControls";
import { ClassRewardsSection, OwnRewardsSection } from "../RewardsSections";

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
    dialDefaults: Object.fromEntries(
      dialIds.map((id) => [id, DEFAULT_VALUES[id]]),
    ),
    students: [
      { id: ANA, name: "Ana R.", leftOff: false },
      { id: BEN, name: "Ben T.", leftOff: false },
    ],
    ...over,
  }) satisfies RewardClass;
const arcade: RewardGame[] = ["canyon-run", "sum-garden"].map((id) => ({
  id,
  title: `Game ${id}`,
  line: `What ${id} is.`,
  image: `/api/arcade/${id}/abc/media/card.webp`,
  on: true,
  leftOff: [],
}));
const report: RewardReport = {
  range: { from: "2026-11-30", to: "2026-12-06" },
  settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true },
  students: [
    {
      personId: ANA,
      name: "Ana R.",
      leftOff: false,
      earnedSeconds: 2400,
      spentSeconds: 1500,
      balanceSeconds: 900,
      marketMinutes: 10,
      gameMinutes: 6,
      practiceMinutes: 30,
      rewardShare: 0.25,
    },
    {
      personId: BEN,
      name: "Ben T.",
      leftOff: true,
      earnedSeconds: 0,
      spentSeconds: 0,
      balanceSeconds: 0,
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
  answer?: (url: string, body: unknown) => Response | undefined,
  games: RewardGame[] = [],
  read?: (url: string) => Response | Promise<Response> | undefined,
) {
  const posts: { url: string; body: Record<string, unknown> }[] = [];
  const gets: string[] = [];
  // The server's side: what it holds after each accepted change.
  let held = structuredClone(settings);
  let shelf = structuredClone(games);
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      posts.push({ url, body });
      const refused = answer?.(url, body);
      if (refused) return refused;
      if (!held.available) return json({ error: "not_found" }, 404);
      const [, gameId, , student] =
        url.match(/\/games\/([^/]+)(\/students\/(.+))?$/) ?? [];
      if (gameId) {
        shelf = shelf.map((game) =>
          game.id !== gameId
            ? game
            : student
              ? { ...game, leftOff: body.leftOff ? [student] : [] }
              : { ...game, on: body.on as boolean },
        );
        return json({ id: gameId, ...body });
      }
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
      held = {
        ...held,
        settings: {
          ...held.settings,
          ...body,
          dials: {
            ...held.settings.dials,
            ...(body.dials as Record<string, unknown> | undefined),
          },
        },
      };
      return json({ settings: held.settings });
    }
    gets.push(url);
    const answered = read?.(url);
    if (answered) return answered;
    if (url.endsWith("/rewards/games")) return json({ games: shelf });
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
  // It asks to be told what the school says (class-contracts.ts).
  expect(gets[0]).toContain(`/school/classes/${C}/rewards?school=1`);
  expect(rendered.getByTestId("page").innerHTML).toBe("");
});

test("one switch turns rewards on, saved at once, the rest folded until then", async () => {
  const { posts } = await mount(
    open(),
    <ClassRewardsSection orgId={O} classId={C} family={false} />,
  );
  const toggle = await screen.findByRole("switch", {
    name: "On for the class",
  });
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  // One plain sentence says what turning it on does.
  expect(
    screen.getAllByText(
      "Practice earns time for games and avatar items. Help never costs any.",
    ).length,
  ).toBeGreaterThan(0);
  // Off: the dials are folded away (inert), their values kept.
  const market = screen.getByRole("radiogroup", {
    name: "When they can play",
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
  const link = screen.getByRole("link", { name: /Who played/ });
  expect(link.getAttribute("href")).toBe(`/school/${O}/classes/${C}/rewards`);
});

test("the market's rule, each dial and a child left off each save alone, in plain words", async () => {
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
  const days = await screen.findByRole("group", { name: "Days to play" });
  expect(
    within(days)
      .getByRole("button", { name: "Mon" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  fireEvent.click(within(days).getByRole("button", { name: "Sat" }));
  await waitFor(() => expect(posts).toHaveLength(2));
  expect(posts[1]!.body).toEqual({ marketDays: [1, 2, 3, 4, 5, 6] });

  // What one right answer earns: the policy's minute until an adult
  // chooses, said by its control alone.
  const earn = screen.getByRole("group", { name: "One right answer earns" });
  expect(within(earn).getByRole("spinbutton").textContent).toBe("1 min");
  fireEvent.click(
    within(earn).getByRole("button", {
      name: "Decrease one right answer earns",
    }),
  );
  await waitFor(() => expect(posts).toHaveLength(3));
  expect(posts[2]!.body).toEqual({
    dials: { "earn.secondsPerRightAnswer": 45 },
  });
  await waitFor(() =>
    expect(within(earn).getByRole("spinbutton").textContent).toBe("0:45"),
  );

  // The entry minimum and the daily limit, each its own dial.
  const entry = screen.getByRole("group", { name: "Needed before playing" });
  expect(within(entry).getByRole("spinbutton").textContent).toBe("10 min");
  fireEvent.click(
    within(entry).getByRole("button", {
      name: "Increase needed before playing",
    }),
  );
  await waitFor(() => expect(posts).toHaveLength(4));
  expect(posts[3]!.body).toEqual({ dials: { "bank.entrySeconds": 660 } });
  const limit = screen.getByRole("group", { name: "Daily limit" });
  expect(within(limit).getByRole("spinbutton").textContent).toBe("No limit");
  fireEvent.click(
    within(limit).getByRole("button", { name: "Increase daily limit" }),
  );
  await waitFor(() => expect(posts).toHaveLength(5));
  expect(posts[4]!.body).toEqual({ dials: { "limit.dailySeconds": 300 } });
  await waitFor(() =>
    expect(within(limit).getByRole("spinbutton").textContent).toBe("5 min"),
  );
  // Both dials kept: a change names only its own.
  expect(within(entry).getByRole("spinbutton").textContent).toBe("11 min");

  // What earns time: practice minutes instead of right answers.
  fireEvent.click(screen.getByRole("radio", { name: "Practice time" }));
  await waitFor(() => expect(posts).toHaveLength(6));
  expect(posts[5]!.body).toEqual({ dials: { "earn.basis": "active-time" } });
  expect(
    await screen.findByRole("group", { name: /practice earns/i }),
  ).toBeTruthy();

  // A family's words: children.
  expect(
    screen.getByText(/Children left off earn no time and see no games/),
  ).toBeTruthy();
  const left = screen.getByRole("group", { name: "Left off games" });
  fireEvent.click(within(left).getByRole("button", { name: "Ben T." }));
  await waitFor(() => expect(posts).toHaveLength(7));
  expect(posts[6]!.url).toContain(`/rewards/students/${BEN}`);
  expect(posts[6]!.body).toEqual({ leftOff: true });
  expect(
    within(left)
      .getByRole("button", { name: "Ben T." })
      .getAttribute("aria-pressed"),
  ).toBe("true");
});

test("the arcade's games: each on until turned off, one child left off one, a refusal put back", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  let refuse = false;
  const { posts } = await mount(
    open({ settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true } }),
    <ClassRewardsSection orgId={O} classId={C} family />,
    () => (refuse ? json({ error: "not_found" }, 404) : undefined),
    arcade,
  );
  const list = await screen.findByRole("list", { name: "Games" });
  expect(screen.getByText("All on.")).toBeTruthy();
  const canyon = within(list).getByRole("switch", { name: "Game canyon-run" });
  fireEvent.click(canyon);
  await waitFor(() => expect(posts).toHaveLength(1));
  expect(canyon.getAttribute("aria-checked")).toBe("false");
  expect(posts[0]!.url).toMatch(/\/rewards\/games\/canyon-run$/);
  expect(posts[0]!.body).toEqual({ on: false });
  expect(await screen.findByText("1 of 2 on.")).toBeTruthy();

  // What a game is, and one child left off it.
  fireEvent.click(within(list).getByRole("button", { name: /sum-garden/ }));
  const sheet = await screen.findByRole("dialog", { name: "Game sum-garden" });
  expect(within(sheet).getByText("What sum-garden is.")).toBeTruthy();
  expect(within(sheet).getByRole("button", { name: "Try it" })).toBeTruthy();
  const ben = within(
    within(sheet).getByRole("group", { name: "Left off Game sum-garden" }),
  ).getByRole("button", { name: "Ben T." });
  fireEvent.click(ben);
  await waitFor(() => expect(posts).toHaveLength(2));
  expect(ben.getAttribute("aria-pressed")).toBe("true");
  expect(posts[1]!.url).toMatch(
    new RegExp(`/rewards/games/sum-garden/students/${BEN}$`),
  );
  expect(posts[1]!.body).toEqual({ leftOff: true });
  await waitFor(() => expect(screen.getByText("Off for Ben T.")).toBeTruthy());

  // Refused: back to what the server has, said and logged.
  refuse = true;
  const all = within(sheet).getByRole("switch", { name: "On for the family" });
  fireEvent.click(all);
  expect(await screen.findByText(/That change didn’t save/)).toBeTruthy();
  await waitFor(() => expect(all.getAttribute("aria-checked")).toBe("true"));
  expect(logged).toHaveBeenCalled();
});

/** The account's `/me`, with a practice of its own. */
const learningForMyself = (rewards: boolean) =>
  queryClient.setQueryData(qk.account(auth.accountId, "me"), {
    signedIn: true,
    adultPractice: {
      eligible: true,
      learner: { id: ANA, name: "Ana R.", active: true },
      ...(rewards ? { rewards: true } : {}),
    },
  });

test("your own rewards: the same controls at your own address, said to you, with no one to leave off", async () => {
  learningForMyself(true);
  const { posts, gets } = await mount(
    open({ students: [] }),
    <OwnRewardsSection />,
    undefined,
    arcade,
  );
  const toggle = await screen.findByRole("switch", { name: "On for you" });
  expect(gets[0]).toMatch(/\/api\/v1\/me\/rewards$/);
  // What practice and the market read while they were off, on this same tab.
  const practice = qk.practiceSettings(auth.accountId, ANA);
  const market = qk.account(auth.accountId, "rewards", ANA);
  queryClient.setQueryData(practice, { revision: 1 });
  queryClient.setQueryData(market, { enabled: false });
  fireEvent.click(toggle);
  await waitFor(() => expect(posts).toHaveLength(1));
  expect(posts[0]!.url).toMatch(/\/api\/v1\/me\/rewards$/);
  expect(posts[0]!.body).toEqual({ enabled: true });
  // Read afresh, so the next problem has the badge from its first frame.
  await waitFor(() =>
    expect(queryClient.getQueryData(practice)).toBeUndefined(),
  );
  expect(queryClient.getQueryData(market)).toBeUndefined();

  // Earning, limits, when, and each game: every control a family has.
  for (const name of [
    "What earns time",
    "Needed before playing",
    "Daily limit",
    "When you can play",
    "Games",
  ])
    expect(await screen.findByRole("heading", { name })).toBeTruthy();
  const words = [document.body.textContent];
  expect(screen.getByText("Whenever you have enough time saved.")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "After practice" }));
  expect(
    await screen.findByText(
      "Once you’ve answered this many problems that day.",
    ),
  ).toBeTruthy();
  words.push(document.body.textContent);
  const list = screen.getByRole("list", { name: "Games" });
  fireEvent.click(within(list).getByRole("button", { name: /sum-garden/ }));
  const sheet = await screen.findByRole("dialog", { name: "Game sum-garden" });
  fireEvent.click(within(sheet).getByRole("switch", { name: "On for you" }));
  await waitFor(() => expect(posts).toHaveLength(3));
  expect(posts[2]!.url).toMatch(/\/api\/v1\/me\/rewards\/games\/sum-garden$/);
  expect(posts[2]!.body).toEqual({ on: false });
  words.push(document.body.textContent);
  // No one to leave off, no report on anyone, and no one but you.
  expect(screen.queryByRole("group", { name: /left off/i })).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
  for (const text of words)
    expect(text).not.toMatch(/child|learner|student|famil|class/i);
});

test("your own rewards refused: put back, and said in your words", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  learningForMyself(true);
  await mount(open({ students: [] }), <OwnRewardsSection />, () =>
    json({ error: "not_found" }, 404),
  );
  const toggle = await screen.findByRole("switch", { name: "On for you" });
  fireEvent.click(toggle);
  expect(
    await screen.findByText(
      "Turning games on didn’t save: your games aren’t open to your account. Reload the page.",
    ),
  ).toBeTruthy();
  await waitFor(() =>
    expect(toggle.getAttribute("aria-checked")).toBe("false"),
  );
});

test("no practice of your own, or rewards not open to it: nothing, and nothing asked", async () => {
  learningForMyself(false);
  const { gets, rendered } = await mount(
    open({ students: [] }),
    <div data-testid="page">
      <OwnRewardsSection />
    </div>,
  );
  expect(rendered.getByTestId("page").innerHTML).toBe("");
  expect(gets.filter((url) => url.includes("rewards"))).toEqual([]);
});

test("two switches tapped in a row: the first one refused still says so", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { posts } = await mount(
    open({ settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true } }),
    <ClassRewardsSection orgId={O} classId={C} family />,
    (url) =>
      url.endsWith("/canyon-run")
        ? json({ error: "not_found" }, 404)
        : undefined,
    arcade,
  );
  const list = await screen.findByRole("list", { name: "Games" });
  const [canyon, garden] = ["canyon-run", "sum-garden"].map((id) =>
    within(list).getByRole("switch", { name: `Game ${id}` }),
  );
  fireEvent.click(canyon!);
  fireEvent.click(garden!);
  expect(await screen.findByText(/That change didn’t save/)).toBeTruthy();
  await waitFor(() => expect(posts).toHaveLength(2));
  await waitFor(() =>
    expect(canyon!.getAttribute("aria-checked")).toBe("true"),
  );
  expect(garden!.getAttribute("aria-checked")).toBe("false");
});

test("the games couldn't be read: the row says so and reads them again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  let down = true;
  await mount(
    open({ settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true } }),
    <ClassRewardsSection orgId={O} classId={C} family />,
    undefined,
    arcade,
    (url) =>
      down && url.endsWith("/rewards/games")
        ? json({ error: "not_found" }, 404)
        : undefined,
  );
  expect(await screen.findByText("The games didn’t load.")).toBeTruthy();
  down = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("list", { name: "Games" })).toBeTruthy();
});

test("a game's sheet closed while the game is on its way: it doesn't open", async () => {
  let arrive: (reply: Response) => void = () => {};
  const { gets } = await mount(
    open({ settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true } }),
    <ClassRewardsSection orgId={O} classId={C} family />,
    undefined,
    arcade,
    (url) =>
      url.endsWith("/games/sum-garden")
        ? new Promise((resolve) => (arrive = resolve))
        : undefined,
  );
  const list = await screen.findByRole("list", { name: "Games" });
  fireEvent.click(within(list).getByRole("button", { name: /sum-garden/ }));
  const sheet = await screen.findByRole("dialog", { name: "Game sum-garden" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Try it" }));
  await waitFor(() =>
    expect(gets.some((url) => url.endsWith("/games/sum-garden"))).toBe(true),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: /close/i }));
  await act(async () => {
    arrive(
      json({
        manifest: { id: "sum-garden", title: "S", orientation: "any" },
        entry: "/api/arcade/x/y/index.html",
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(document.querySelector("[data-game-try]")).toBeNull();
  expect(document.querySelector("iframe")).toBeNull();
});

test("no games to choose from: no games row", async () => {
  await mount(
    open({ settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true } }),
    <ClassRewardsSection orgId={O} classId={C} family />,
  );
  await screen.findByRole("switch", { name: "On for the family" });
  expect(document.querySelector('[data-setting="games"]')).toBeNull();
});

test("a refused change goes back and says why, in a toast, logged", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  await mount(
    open(),
    <ClassRewardsSection orgId={O} classId={C} family={false} />,
    () => json({ error: "not_found" }, 404),
  );
  const toggle = await screen.findByRole("switch", {
    name: "On for the class",
  });
  fireEvent.click(toggle);
  expect(await screen.findByText(/Turning games on didn’t save/)).toBeTruthy();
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
        dials: { "limit.dailySeconds": 1800 },
      },
    }),
    <ClassRewardsSection orgId={O} classId={C} family />,
  );
  const toggle = await screen.findByRole("switch", {
    name: "On for the family",
  });
  expect((toggle as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole("group", { name: "Daily limit" })).toBeNull();
  expect(screen.getByText("30 min")).toBeTruthy();
});

test("the report: each student's share of time, a dash before any, never a verdict", async () => {
  await mount(
    open({ settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true } }),
    <RewardsReport classId={C} words={rewardWords("class")} expected={2} />,
  );
  // The whole class first: 10 of 40 minutes.
  await screen.findByText("Practiced");
  const whole = document.querySelector<HTMLElement>(
    'dl[aria-label="The whole class"]',
  )!;
  expect(within(whole).getByText("Share playing")).toBeTruthy();
  expect(within(whole).getByText("25%")).toBeTruthy();
  expect(within(whole).getByText("30 min")).toBeTruthy();
  expect(screen.getAllByText("25%").length).toBeGreaterThan(0);
  expect(
    screen.getByRole("meter", { name: "Ana R.: share of time spent playing" }),
  ).toBeTruthy();
  expect(screen.getAllByText("Left off").length).toBeGreaterThan(0);
  const text = document.body.textContent ?? "";
  for (const verdict of [/too much/i, /lazy/i, /addict/i, /warning/i, /bad/i])
    expect(text).not.toMatch(verdict);
});

test("the report never reads games as a third part beside the market: games are inside it", async () => {
  // Market minutes are the whole visit, games included (rewards/class-routes.ts).
  await mount(
    open({ settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true } }),
    <RewardsReport classId={C} words={rewardWords("class")} expected={2} />,
  );
  const card = (await screen.findByText(/Practiced 30 min/)).textContent;
  expect(card).toBe("Practiced 30 min · played 10 min (6 min in games)");
});

test("a family's row with no practice minutes says nothing about practice where something was earned, and no practice where nothing was", async () => {
  // While a release rolls out a new page can read an older server, which
  // sends no minutes for a few quick answers; and time is also earned in a
  // game. Earned time is not proof of practice, and not proof of none.
  const row = {
    ...report.students[0]!,
    practiceMinutes: 0,
    spentSeconds: 0,
    marketMinutes: 0,
    gameMinutes: 0,
    rewardShare: null,
  };
  const rows = {
    ...report,
    students: [
      { ...row, earnedSeconds: 60, balanceSeconds: 60 },
      {
        ...row,
        personId: BEN,
        name: "Ben T.",
        earnedSeconds: 0,
        balanceSeconds: 0,
      },
    ],
  };
  await mount(
    open({ settings: { ...DEFAULT_REWARD_SETTINGS, enabled: true } }),
    <FamilyGamesReport classId={C} on entry={600} order={[ANA, BEN]} />,
    undefined,
    [],
    (url) => (url.includes("/rewards/students") ? json(rows) : undefined),
  );
  const earned = await screen.findByText("earned 1 min");
  expect(earned.textContent).toBe("earned 1 min");
  expect(screen.getByText("No practice").textContent).toBe("No practice");
  expect(document.body.textContent).not.toMatch(/Practiced/);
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
