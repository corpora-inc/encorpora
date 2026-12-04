import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import type { WorkbookSummary } from "../../../../workbook/contracts";
import type { AuthSession } from "../../../auth";
import { startingPractice } from "../../../lib/practice-starting";
import { sessionOptions } from "../../../lib/query";
import { workbookHistoryOptions, workbookPreviewOptions } from "../api";
import { FirstWorkbookUntilMade } from "../FirstWorkbook";
import { defaultPaper, defaultWorkbookChoices } from "../model";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const session = { accountId: "parent-1", token: "token-1" } as AuthSession;
const preview: WorkbookSummary = {
  id: "draft",
  date: "2026-12-03",
  number: 1,
  minutes: 45,
  paper: "letter",
  code: "ABCD-EFGH",
  createdAt: "2026-12-03T12:00:00.000Z",
  estimatedMinutes: 44,
  choices: { areas: [], lean: "level", lesson: true },
  problems: 24,
  sections: [],
};
const HISTORY = "/api/v1/learners/child-1/workbooks";
const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 50)));

/** A deferred: a start, or a screen's load, the test finishes. */
function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** The card on a parent's screen (`/`), past the child's first result, with
 * a practice screen to leave for (`/practice`, its load held by the test),
 * over a server the test answers: each request waits for the test. */
function renderCard(
  start: { answered?: number; cached?: boolean; learners?: string[] } = {},
) {
  const learners = start.learners ?? ["child-1"];
  const asked: { method: string; path: string }[] = [];
  const waiting = new Map<string, (status: number) => void>();
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://amp.test");
      asked.push({
        method: init?.method ?? "GET",
        path: url.pathname + url.search,
      });
      const body = url.pathname.endsWith("/preview")
        ? preview
        : { workbooks: [], pdf: true };
      return new Promise<Response>((resolve) =>
        waiting.set(url.pathname + (url.search ? "?date" : ""), (status) =>
          resolve(
            new Response(JSON.stringify(status === 200 ? body : {}), {
              status,
            }),
          ),
        ),
      );
    }),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData(sessionOptions.queryKey, session);
  // Whether any workbook exists, as an earlier visit left it.
  if (start.cached)
    client.setQueryData(workbookHistoryOptions(session, "child-1").queryKey, {
      workbooks: [],
      pdf: true,
    });
  const practiceLoad = deferred();
  let setAnswered!: (answered: number) => void;
  function Screen() {
    const [answered, set] = useState(start.answered ?? 8);
    setAnswered = set;
    return learners.map((learner) => (
      <FirstWorkbookUntilMade
        key={learner}
        learnerId={learner}
        answered={answered}
        canMake
      />
    ));
  }
  const root = createRootRoute({ component: Outlet });
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "/",
        component: Screen,
      }),
      createRoute({
        getParentRoute: () => root,
        path: "/practice",
        loader: () => practiceLoad.promise,
        component: () => <p>Practice</p>,
      }),
    ]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  /** Answers the request waiting at `key`, once it has been asked. */
  const answer = async (key: string, status = 200) => {
    await vi.waitFor(() => expect(waiting.has(key)).toBe(true));
    await act(async () => {
      waiting.get(key)!(status);
      waiting.delete(key);
    });
  };
  /** Today's history is on its way: a preview is the card's next ask. */
  const previewIsNext = async () => {
    await answer(HISTORY);
    await vi.waitFor(() =>
      expect(asked.map((entry) => entry.path)).toContainEqual(
        expect.stringMatching(/\/workbooks\?date=/),
      ),
    );
  };
  return {
    asked,
    answer,
    previewIsNext,
    router,
    practiceLoad,
    /** The child's answers as the screen's record has them now. */
    answered: (answered: number) => act(() => setAnswered(answered)),
    previews: () => asked.filter((entry) => entry.path.endsWith("/preview")),
  };
}

test("while a hand-over starts from the screen, the card asks for no preview; a failed one lets it go", async () => {
  const card = renderCard();
  await card.previewIsNext();
  // The parent presses "Practice with Theo": the hand-over is on its way.
  const handOver = deferred();
  let started!: Promise<void>;
  act(() => {
    started = startingPractice(() => handOver.promise);
  });
  await card.answer(`${HISTORY}?date`);
  await settle();
  expect(card.previews()).toEqual([]);
  // It failed: the card takes up where it was.
  await act(async () => {
    handOver.reject(new Error("Practice didn’t start"));
    await started.catch(() => undefined);
  });
  await vi.waitFor(() => expect(card.previews()).toHaveLength(1));
});

test("while the screen is being left for practice, the card asks nothing more", async () => {
  const card = renderCard();
  await card.previewIsNext();
  // "Practice as yourself" is a link: practice's screen is loading.
  act(() => {
    card.router.history.push("/practice");
  });
  await vi.waitFor(() => expect(card.router.state.status).toBe("pending"));
  await card.answer(`${HISTORY}?date`);
  await settle();
  expect(card.previews()).toEqual([]);
  await act(async () => card.practiceLoad.resolve());
});

test("held before the card first shows, it asks nothing more and doesn't show", async () => {
  const card = renderCard();
  // Whether any workbook exists is on its way when the parent presses.
  await vi.waitFor(() =>
    expect(card.asked.map((entry) => entry.path)).toEqual([HISTORY]),
  );
  const handOver = deferred();
  act(() => {
    void startingPractice(() => handOver.promise);
  });
  await card.answer(HISTORY);
  await settle();
  expect(card.asked.map((entry) => entry.path)).toEqual([HISTORY]);
  expect(document.querySelector("[data-first-workbook]")).toBeNull();
  await act(async () => handOver.resolve());
});

test("between screens, a card the cache already decides shows at once: the screen lays out as the parent left it", async () => {
  // Back from practice, Today arrives while the router finishes the move;
  // the child's record reaches their first result in the same moment.
  const card = renderCard({ answered: 7, cached: true });
  await settle();
  act(() => card.router.history.push("/practice"));
  await vi.waitFor(() => expect(card.router.state.status).toBe("pending"));
  await card.answered(8);
  expect(document.querySelector("[data-first-workbook]")).not.toBeNull();
  // It asks nothing until the move is over.
  expect(card.asked).toEqual([]);
  await act(async () => card.practiceLoad.resolve());
});

test("a screen's cards preview one workbook at a time", async () => {
  // A parent's Today with two children past their first result.
  const card = renderCard({ learners: ["child-1", "child-2"] });
  const other = "/api/v1/learners/child-2/workbooks";
  for (const history of [HISTORY, other]) await card.answer(history);
  for (const history of [HISTORY, other]) await card.answer(`${history}?date`);
  await vi.waitFor(() => expect(card.previews()).toHaveLength(1));
  await settle();
  expect(card.previews()).toHaveLength(1);
  // The first one in, the next goes.
  await card.answer(card.previews()[0]!.path);
  await vi.waitFor(() => expect(card.previews()).toHaveLength(2));
  expect(new Set(card.previews().map((entry) => entry.path)).size).toBe(2);
});

test("a preview that fails leaves the line: the next card's goes", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const card = renderCard({ learners: ["child-1", "child-2"] });
  const other = "/api/v1/learners/child-2/workbooks";
  for (const history of [HISTORY, other]) await card.answer(history);
  for (const history of [HISTORY, other]) await card.answer(`${history}?date`);
  await vi.waitFor(() => expect(card.previews()).toHaveLength(1));
  await card.answer(card.previews()[0]!.path, 503);
  await vi.waitFor(() => expect(card.previews()).toHaveLength(2));
});

test("with patience, a preview not answered in time is said to be slow, so its card leaves the line", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () =>
            reject(init.signal!.reason),
          ),
        ),
    ),
  );
  const options = workbookPreviewOptions(
    session,
    "child-1",
    {
      date: "2026-12-03",
      minutes: 45,
      paper: defaultPaper(),
      choices: defaultWorkbookChoices,
      requestId: "request-1",
    },
    20,
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  await expect(client.fetchQuery(options)).rejects.toMatchObject({
    code: "history_slow",
  });
});
