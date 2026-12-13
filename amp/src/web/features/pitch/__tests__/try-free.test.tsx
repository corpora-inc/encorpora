// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FreeNote, TryFreeButton } from "../TryFree";
import { forgetVisitAvailable } from "../visit-available";
import { holdVisit } from "../../try/visit-store";

const tracked = vi.hoisted(() => [] as unknown[][]);
vi.mock("../../../lib/analytics", () => ({
  track: (...args: unknown[]) => tracked.push(args),
}));
/** The sign-in configuration as the page has it (auth-config.ts): none
 * until a test says what the server sent. */
const config = vi.hoisted(() => ({ visits: undefined as boolean | undefined }));
vi.mock("../../../auth-config", () => ({
  knownAuthConfig: () =>
    config.visits === undefined
      ? undefined
      : {
          mode: "accounts",
          passwords: true,
          providers: [],
          visits: config.visits,
        },
}));
const learnVisits = (visits: boolean) => (config.visits = visits);

const nonce = `${"a".repeat(22)}.${Math.floor(Date.now() / 1000).toString(36)}`;
const entry = { problem: "p", digest: "d", record: "{}", mac: "m" };
const respond = (response: Response | Promise<never>) =>
  vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(() =>
      response instanceof Response
        ? Promise.resolve(response.clone())
        : response,
    );
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

beforeEach(() => {
  config.visits = undefined;
  forgetVisitAvailable();
  tracked.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

async function press(go: ReturnType<typeof vi.fn>) {
  fireEvent.click(screen.getByRole("button"));
  await vi.waitFor(() => expect(go).toHaveBeenCalledTimes(1));
}

test("Try it free opens the problems where this server takes them", async () => {
  respond(json(200, { available: true, answers: 8 }));
  const go = vi.fn();
  render(<TryFreeButton variant="primary" go={go} />);
  expect(screen.getByRole("button").textContent).toBe("Try it free");
  await press(go);
  expect(go).toHaveBeenCalledWith({ to: "/try-it" });
  expect(tracked.map(([event]) => event)).toEqual(["try_click"]);
});

test("with visits unavailable, Try it free is today's sign-up, and nothing shows", async () => {
  for (const [unavailable, reason] of [
    [() => respond(json(503, { error: "visit_unavailable" })), "off"],
    [() => respond(Promise.reject(new TypeError("offline"))), "network"],
    [() => respond(json(404, { error: "Not Found" })), "off"],
    [() => respond(json(200, { available: false })), "off"],
    // Answered, but not readably: not the server's word, so not kept.
    [() => respond(new Response(null, { status: 204 })), "network"],
  ] as const) {
    forgetVisitAvailable();
    tracked.length = 0;
    unavailable();
    const go = vi.fn();
    const { container, unmount } = render(
      <TryFreeButton variant="primary" go={go} />,
    );
    await press(go);
    expect(go).toHaveBeenCalledWith({ to: "/sign-up", search: {} });
    expect(tracked).toEqual([["try_click"], ["visit_unavailable", { reason }]]);
    // No message, no change on the page: the button and nothing else.
    expect(container.textContent).toBe("Try it free");
    unmount();
    vi.mocked(fetch).mockRestore();
  }
});

/** A server that never answers: each request waits until it is aborted. */
const silent = () =>
  vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(
      (_input, init) =>
        new Promise<never>((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          ),
        ),
    );

test("a question that timed out as the page loaded is asked again when Try it free is pressed", async () => {
  vi.useFakeTimers();
  try {
    const fetched = silent();
    const go = vi.fn();
    render(<TryFreeButton variant="primary" go={go} />);
    expect(fetched).toHaveBeenCalledTimes(1);
    // The page-load question runs out of time; nothing is pressed yet.
    await vi.advanceTimersByTimeAsync(2500);
    expect(go).not.toHaveBeenCalled();
    // Much later the server answers, and the visitor presses.
    fetched.mockImplementation(() =>
      Promise.resolve(json(200, { available: true, answers: 8 })),
    );
    await vi.advanceTimersByTimeAsync(60_000);
    fireEvent.click(screen.getByRole("button"));
    await vi.waitFor(() => expect(go).toHaveBeenCalledTimes(1));
    expect(fetched).toHaveBeenCalledTimes(2);
    expect(go).toHaveBeenCalledWith({ to: "/try-it" });
    expect(tracked).toEqual([["try_click"]]);
  } finally {
    vi.useRealTimers();
  }
});

test("a question that failed on the network as the page loaded is asked again on the press", async () => {
  const fetched = respond(Promise.reject(new TypeError("offline")));
  const go = vi.fn();
  render(<TryFreeButton variant="primary" go={go} />);
  await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
  fetched.mockImplementation(() =>
    Promise.resolve(json(200, { available: true })),
  );
  await press(go);
  expect(fetched).toHaveBeenCalledTimes(2);
  expect(go).toHaveBeenCalledWith({ to: "/try-it" });
});

test("a press that still gets no answer in time goes to sign-up, bounded, and says why", async () => {
  vi.useFakeTimers();
  try {
    const fetched = silent();
    const go = vi.fn();
    render(<TryFreeButton variant="primary" go={go} />);
    await vi.advanceTimersByTimeAsync(2500);
    fireEvent.click(screen.getByRole("button"));
    expect(fetched).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2499);
    expect(go).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(go).toHaveBeenCalledWith({ to: "/sign-up", search: {} });
    expect(tracked).toEqual([
      ["try_click"],
      ["visit_unavailable", { reason: "timeout" }],
    ]);
  } finally {
    vi.useRealTimers();
  }
});

test("a press while the page-load question is out waits for that one", async () => {
  let answer!: (response: Response) => void;
  const fetched = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(
      () => new Promise<Response>((resolve) => (answer = resolve)),
    );
  const go = vi.fn();
  render(<TryFreeButton variant="primary" go={go} />);
  fireEvent.click(screen.getByRole("button"));
  answer(json(200, { available: true }));
  await vi.waitFor(() => expect(go).toHaveBeenCalledTimes(1));
  expect(fetched).toHaveBeenCalledTimes(1);
  expect(go).toHaveBeenCalledWith({ to: "/try-it" });
});

test("the server's own answer is kept for the page: an off server is not asked again", async () => {
  const fetched = respond(json(503, { error: "visit_unavailable" }));
  const go = vi.fn();
  render(<TryFreeButton variant="primary" go={go} />);
  await press(go);
  fireEvent.click(screen.getByRole("button"));
  await vi.waitFor(() => expect(go).toHaveBeenCalledTimes(2));
  expect(fetched).toHaveBeenCalledTimes(1);
  expect(tracked.filter(([event]) => event === "visit_unavailable")).toEqual([
    ["visit_unavailable", { reason: "off" }],
    ["visit_unavailable", { reason: "off" }],
  ]);
});

test("a visitor who answered some picks up where they left off, or starts over", async () => {
  respond(json(200, { available: true }));
  holdVisit({
    start: "3-5",
    nonce,
    entries: [entry, entry, entry],
    open: null,
  });
  const go = vi.fn();
  render(
    <>
      <TryFreeButton variant="primary" go={go} />
      <FreeNote go={go} />
    </>,
  );
  expect(
    screen.getByRole("button", { name: "Pick up where you left off" }),
  ).toBeTruthy();
  expect(
    screen.getByText(/Your 3 answers are saved in this browser/),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Start over" }));
  expect(go).toHaveBeenCalledWith({ to: "/try-it" });
  expect(localStorage.getItem("amp.visit.v1")).toBeNull();
});

test("a visitor with all eight answered sees their result again", () => {
  respond(json(200, { available: true }));
  holdVisit({
    start: "3-5",
    nonce,
    entries: Array.from({ length: 8 }, () => entry),
    open: null,
  });
  render(<TryFreeButton variant="secondary" go={vi.fn()} />);
  expect(screen.getByRole("button").textContent).toBe("See your result");
});

/* Since 2026-12-12 Try it free asks for the free account first: the server
   says whether visits are on in its sign-in configuration, which the pitch
   has before it paints (`visits` in `/api/v1/auth-config`). */

test("with visits off in the sign-in configuration, Try it free is sign-up at the press, with no request", () => {
  const fetched = vi.spyOn(globalThis, "fetch");
  learnVisits(false);
  const go = vi.fn();
  const { container } = render(<TryFreeButton variant="primary" go={go} />);
  fireEvent.click(screen.getByRole("button"));
  // Within the press itself: nothing to wait for.
  expect(go).toHaveBeenCalledWith({ to: "/sign-up", search: {} });
  expect(fetched).not.toHaveBeenCalled();
  expect(tracked).toEqual([
    ["try_click"],
    ["visit_unavailable", { reason: "off" }],
  ]);
  expect(sessionStorage.getItem("amp.sign-up-entry")).toContain("pitch-try");
  expect(container.textContent).toBe("Try it free");
});

test("with visits on in the sign-in configuration, Try it free opens the problems at the press", () => {
  const fetched = vi.spyOn(globalThis, "fetch");
  learnVisits(true);
  const go = vi.fn();
  render(<TryFreeButton variant="primary" go={go} />);
  fireEvent.click(screen.getByRole("button"));
  expect(go).toHaveBeenCalledWith({ to: "/try-it" });
  expect(fetched).not.toHaveBeenCalled();
});

test("with visits off, a visitor holding a finished visit still sees their result, to keep it", () => {
  learnVisits(false);
  holdVisit({
    start: "3-5",
    nonce,
    entries: Array.from({ length: 8 }, () => entry),
    open: null,
  });
  const go = vi.fn();
  render(<TryFreeButton variant="primary" go={go} />);
  fireEvent.click(screen.getByRole("button", { name: "See your result" }));
  expect(go).toHaveBeenCalledWith({ to: "/try-it" });
});

test("with visits off, a visitor part-way goes to sign-up, where the account keeps their answers", () => {
  learnVisits(false);
  holdVisit({ start: "3-5", nonce, entries: [entry, entry], open: null });
  const go = vi.fn();
  render(<TryFreeButton variant="primary" go={go} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Pick up where you left off" }),
  );
  expect(go).toHaveBeenCalledWith({ to: "/sign-up", search: {} });
  // The answers stay in this browser for "Who answered these?".
  expect(localStorage.getItem("amp.visit.v1")).not.toBeNull();
});

test("with visits off, held answers are not offered a start over: nothing starts over, and the account keeps them", () => {
  learnVisits(false);
  holdVisit({
    start: "3-5",
    nonce,
    entries: [entry, entry, entry],
    open: null,
  });
  render(<FreeNote go={vi.fn()} />);
  expect(
    screen.getByText(/Your 3 answers are saved in this browser/),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Start over" })).toBeNull();
});
