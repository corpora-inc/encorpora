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
  for (const unavailable of [
    () => respond(json(503, { error: "visit_unavailable" })),
    () => respond(Promise.reject(new TypeError("offline"))),
    () => respond(json(404, { error: "Not Found" })),
  ]) {
    forgetVisitAvailable();
    tracked.length = 0;
    unavailable();
    const go = vi.fn();
    const { container, unmount } = render(
      <TryFreeButton variant="primary" go={go} />,
    );
    await press(go);
    expect(go).toHaveBeenCalledWith({ to: "/sign-up", search: {} });
    expect(tracked.map(([event]) => event)).toEqual([
      "try_click",
      "visit_unavailable",
    ]);
    // No message, no change on the page: the button and nothing else.
    expect(container.textContent).toBe("Try it free");
    unmount();
    vi.mocked(fetch).mockRestore();
  }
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
