import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import type { SignedInMe } from "../../../../account/contracts";
import type { AuthSession } from "../../../auth";
import { queryClient, sessionOptions } from "../../../lib/query";
import { ResearchPanel } from "../../privacy/ResearchPanel";
import { StudyPlaceCard, placeDay } from "../StudyPlaceCard";

/* The place rule's two banners (docs/research-join.md, "Keeping a place"):
   held after the notice, lapsed with the one button that takes the place
   back, on an adult's home and in Account, Privacy. */
const server = vi.hoisted(() => ({
  calls: [] as string[],
  student: false,
  answer: {} as unknown,
}));
vi.mock("../../../lib/api", async (actual) => ({
  ...(await actual<typeof import("../../../lib/api")>()),
  request: vi.fn(async (path: string) => {
    server.calls.push(path);
    return server.answer;
  }),
}));
vi.mock("../../../lib/query", async (actual) => ({
  ...(await actual<typeof import("../../../lib/query")>()),
  refreshMe: vi.fn(async () => {
    server.calls.push("refresh /me");
  }),
}));
vi.mock("../../../lib/student-device", async (actual) => ({
  ...(await actual<typeof import("../../../lib/student-device")>()),
  isStudentDevice: () => server.student,
}));
vi.mock("@tanstack/react-router", async (actual) => ({
  ...(await actual<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));

type Research = NonNullable<SignedInMe["research"]>;
const research = (over: Partial<Research> = {}): Research => ({
  study: "rr3",
  sharing: true,
  since: "2026-12-13T15:00:00Z",
  stoppedAt: null,
  access: true,
  ...over,
});
const me = (value?: Research) =>
  ({ signedIn: true, research: value }) as SignedInMe;
const wrap = (node: React.ReactNode) => {
  const session: AuthSession = { accountId: "amp|parent", token: "t" };
  queryClient.setQueryData(sessionOptions.queryKey, session);
  render(
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>,
  );
};
const card = () => document.querySelector("[data-study-place]");
const held = research({ place: { held: "2027-01-28" } });
const lapsed = research({ access: false, place: { lapsed: "2027-01-29" } });
const joined = {
  study: "rr3",
  sharing: true,
  since: "2026-12-13T15:00:00Z",
  stoppedAt: null,
  access: true,
};

afterEach(() => {
  cleanup();
  queryClient.clear();
  server.calls = [];
  server.student = false;
  server.answer = {};
});

test("a calendar day reads the same in any zone", () => {
  expect(placeDay("2027-01-28")).toBe("January 28");
  expect(placeDay("2027-03-01")).toBe("March 1");
});

test("no card without a word from the rule, after sharing stopped, or on a student's device", () => {
  for (const [value, student] of [
    [me(), false],
    [me(research()), false],
    [me(research({ sharing: false, place: { lapsed: "2027-01-29" } })), false],
    [me(held), true],
    [me(lapsed), true],
  ] as const) {
    server.student = student;
    wrap(<StudyPlaceCard me={value} />);
    expect(card()).toBeNull();
    cleanup();
  }
});

test("after the notice: held until the day, and what keeps it; nothing to press", () => {
  wrap(<StudyPlaceCard me={me(held)} />);
  expect(card()?.getAttribute("data-study-place")).toBe("held");
  expect(screen.getByRole("heading").textContent).toBe(
    "Your study place is held until January 28.",
  );
  expect(card()?.textContent).toBe(
    "Your study place is held until January 28.One answered problem keeps it.",
  );
  expect(screen.queryByRole("button")).toBeNull();
});

const unseen = research({ place: { held: "2027-01-28", unseen: true } });
const visibility = (state: "visible" | "hidden") => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
};

test("a notice no screen has shown: the card on the screen says so, once, and /me is read again; no other card asks", async () => {
  server.answer = joined;
  wrap(<StudyPlaceCard me={me(unseen)} />);
  expect(screen.getByRole("heading").textContent).toBe(
    "Your study place is held until January 28.",
  );
  await waitFor(() =>
    expect(server.calls).toEqual(["/research/place/shown", "refresh /me"]),
  );
  cleanup();
  server.calls = [];
  // Shown before, lapsed, or on a student's device: nothing is said.
  for (const [value, student] of [
    [me(held), false],
    [me(lapsed), false],
    [me(unseen), true],
  ] as const) {
    server.student = student;
    wrap(<StudyPlaceCard me={value} />);
    await Promise.resolve();
    expect(server.calls).toEqual([]);
    cleanup();
  }
});

test("a card in a tab nobody is looking at has not been shown: it says so when the tab is", async () => {
  server.answer = joined;
  visibility("hidden");
  try {
    wrap(<StudyPlaceCard me={me(unseen)} />);
    await Promise.resolve();
    expect(server.calls).toEqual([]);
    visibility("visible");
    await waitFor(() =>
      expect(server.calls).toEqual(["/research/place/shown", "refresh /me"]),
    );
  } finally {
    visibility("visible");
  }
});

test("Account, Privacy shows the same notice, and says so too", async () => {
  server.answer = joined;
  wrap(<ResearchPanel research={unseen} />);
  expect(document.body.textContent).toContain(
    "Your study place is held until January 28.",
  );
  await waitFor(() =>
    expect(server.calls).toEqual(["/research/place/shown", "refresh /me"]),
  );
});

test("after a lapse: the day, that progress is kept, and one button that takes the place back", async () => {
  server.answer = joined;
  wrap(<StudyPlaceCard me={me(lapsed)} />);
  expect(card()?.getAttribute("data-study-place")).toBe("lapsed");
  expect(screen.getByRole("heading").textContent).toBe(
    "Your study place lapsed on January 29.",
  );
  expect(card()?.querySelector("p")?.textContent).toBe("Progress is kept.");
  const button = screen.getByRole("button", { name: "Take your place back" });
  expect(screen.getAllByRole("button")).toHaveLength(1);
  fireEvent.click(button);
  // One request, then `/me` again: the card that asked goes with it.
  await waitFor(() =>
    expect(server.calls).toEqual(["/research/place/restore", "refresh /me"]),
  );
  expect(screen.queryByRole("alert")).toBeNull();
});

test("with every place taken the card says what the study page says, and offers nothing more", async () => {
  server.answer = { study: "rr3", full: true, places: 1000 };
  wrap(<StudyPlaceCard me={me(lapsed)} />);
  fireEvent.click(screen.getByRole("button", { name: "Take your place back" }));
  await waitFor(() =>
    expect(card()?.getAttribute("data-study-place")).toBe("full"),
  );
  expect(screen.getByRole("heading").textContent).toBe(
    "All 1,000 places are taken.",
  );
  expect(card()?.querySelector("p")?.textContent).toBe(
    "We’ll write when a place opens.",
  );
  expect(screen.queryByRole("button")).toBeNull();
  // Nothing about the account changed: `/me` is not read again.
  expect(server.calls).toEqual(["/research/place/restore"]);
});

test("Account, Privacy says the same: held, or lapsed with the button; a lapse is not a stop", async () => {
  wrap(<ResearchPanel research={held} />);
  const line = () =>
    document.querySelector("[data-research-place]")?.textContent;
  expect(line()).toBe(
    "Your study place is held until January 28. One answered problem keeps it.",
  );
  expect(document.querySelector("[data-research-restore]")).toBeNull();
  cleanup();

  server.answer = joined;
  wrap(<ResearchPanel research={lapsed} />);
  expect(line()).toBe(
    "Your study place lapsed on January 29. Progress is kept.",
  );
  // Still sharing: the panel says so, and Stop sharing is still there.
  expect(document.querySelector("[data-research-state]")?.textContent).toMatch(
    /^You share practice records with the AMP study/,
  );
  expect(document.querySelector("[data-research-stop]")).not.toBeNull();
  expect(document.querySelector("[data-research-rejoin]")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Take your place back" }));
  await waitFor(() =>
    expect(server.calls).toEqual(["/research/place/restore", "refresh /me"]),
  );
  cleanup();

  // No word from the rule: the panel is as it was.
  wrap(<ResearchPanel research={research()} />);
  expect(line()).toBeUndefined();
});
