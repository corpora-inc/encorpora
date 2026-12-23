import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { resetHelpForTests } from "../help-events";
import { noteActiveProblem, startActivity } from "../student-activity";

/* Practice time (learning/practice-time.ts) as the page counts it: every
   stretch is labelled with what was on screen, a slow thinker counts, and a
   child who walks away, or sits in a game, does not. */
const fetchMock = vi.fn((_url: string, _init: RequestInit) =>
  Promise.resolve(new Response(null, { status: 204 })),
);
type Delta = { surface: string; activeMs: number };
const deltas = () =>
  fetchMock.mock.calls.flatMap(
    ([, init]) => JSON.parse(init.body as string).deltas as Delta[],
  );
const counted = (surface: string) =>
  deltas()
    .filter((delta) => delta.surface === surface)
    .reduce((sum, delta) => sum + delta.activeMs, 0);
const touch = () => window.dispatchEvent(new Event("pointerdown"));
const start = () => startActivity(() => ({ url: "/beat", token: "t" }));
const MINUTE = 60_000;
/** The learner is busy: a touch every ten seconds. */
async function busy(ms: number) {
  for (let passed = 0; passed < ms; passed += 10_000) {
    touch();
    await vi.advanceTimersByTimeAsync(10_000);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  resetHelpForTests();
  fetchMock.mockReset();
  fetchMock.mockImplementation(() =>
    Promise.resolve(new Response(null, { status: 204 })),
  );
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("a few problems with long game and market time around them: each minute carries its own label", async () => {
  const activity = start();
  await busy(2 * MINUTE);
  activity.navigate("/learners/abc/market");
  await busy(5 * MINUTE);
  activity.navigate("/learners/abc/arcade/a-game");
  await busy(15 * MINUTE);
  activity.navigate("/learners/abc/studio");
  await busy(5 * MINUTE);
  activity.navigate("/");
  await busy(3 * MINUTE);
  activity.stop();
  await vi.runOnlyPendingTimersAsync();
  expect(counted("practice")).toBe(5 * MINUTE);
  expect(counted("other")).toBe(25 * MINUTE);
});

test("a slow thinker counts: four quiet minutes on a problem, then the answer", async () => {
  const activity = start();
  noteActiveProblem("problem-1");
  touch();
  await vi.advanceTimersByTimeAsync(4 * MINUTE);
  // Not yet: a child who never comes back gets the minute after the touch.
  expect(counted("practice")).toBe(MINUTE);
  touch();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(counted("practice")).toBe(4 * MINUTE + 30_000);
  // A long stretch goes as deltas the server takes, none over 90 s.
  expect(Math.max(...deltas().map((delta) => delta.activeMs))).toBe(90_000);
  activity.stop();
});

test("a child who walks away from a problem counts one minute, however long it stays open", async () => {
  const activity = start();
  noteActiveProblem("problem-1");
  touch();
  await vi.advanceTimersByTimeAsync(20 * MINUTE);
  touch();
  await vi.advanceTimersByTimeAsync(30_000);
  activity.stop();
  await vi.runOnlyPendingTimersAsync();
  expect(counted("practice")).toBe(MINUTE + 30_000);
});

test("quiet minutes in a game are not thought; a minute on the problem after it is", async () => {
  const activity = start();
  activity.navigate("/learners/abc/arcade/a-game");
  touch();
  await vi.advanceTimersByTimeAsync(4 * MINUTE);
  touch();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(counted("other")).toBe(MINUTE + 30_000);
  // Two more quiet minutes in the game, then practice comes back with no
  // touch in between. A minute on its problem, then a touch: the game's
  // quiet time stays the game's, uncounted; the problem's minute counts.
  await vi.advanceTimersByTimeAsync(2 * MINUTE);
  activity.navigate("/");
  noteActiveProblem("problem-2");
  await vi.advanceTimersByTimeAsync(MINUTE);
  touch();
  await vi.advanceTimersByTimeAsync(30_000);
  activity.stop();
  await vi.runOnlyPendingTimersAsync();
  expect(counted("other")).toBe(2 * MINUTE);
  expect(counted("practice")).toBe(MINUTE + 30_000);
});

test("one learner's quiet minutes are never the next learner's thought", async () => {
  type Sent = { url: string; deltas: Delta[] };
  const sentTo = (url: string) =>
    fetchMock.mock.calls
      .map(([to, init]) => ({
        url: to,
        deltas: JSON.parse(init.body as string).deltas,
      }))
      .filter((sent: Sent) => sent.url === url)
      .flatMap((sent: Sent) => sent.deltas)
      .reduce((sum, delta) => sum + delta.activeMs, 0);
  let chosen = { url: "/first", token: "t" };
  const activity = startActivity(() => chosen);
  noteActiveProblem("problem-1");
  touch();
  await vi.advanceTimersByTimeAsync(4 * MINUTE);
  // Another learner is chosen with no touch on the page (the browser's
  // Back): the first one's four minutes stay as counted, one minute.
  activity.flush(chosen);
  chosen = { url: "/second", token: "t" };
  noteActiveProblem("problem-2");
  await vi.advanceTimersByTimeAsync(30_000);
  touch();
  await vi.advanceTimersByTimeAsync(30_000);
  activity.stop();
  await vi.runOnlyPendingTimersAsync();
  expect(sentTo("/first")).toBe(MINUTE);
  expect(sentTo("/second")).toBe(MINUTE);
});

test("practice's screen with no problem on it is not thought about one", async () => {
  const activity = start();
  touch();
  await vi.advanceTimersByTimeAsync(4 * MINUTE);
  touch();
  await vi.advanceTimersByTimeAsync(30_000);
  activity.stop();
  await vi.runOnlyPendingTimersAsync();
  expect(counted("practice")).toBe(MINUTE + 30_000);
});
