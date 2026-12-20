import { expect, test } from "vitest";
import type { RewardsOn } from "../api";
import {
  hereMs,
  pageWordAfter,
  timeLeftOf,
  zeroAtOf,
  type PageWord,
} from "../session";

/* The bar's count between check-ins (features/market/session.tsx): this
   device counts down only while the server's meter runs. While a problem
   is open over a game, the server's view says how long it holds the meter
   stopped (`problemHoldSeconds`), and the count holds still for that long. */

const at = 1_000_000;
function playing(problemHoldSeconds: number | null): RewardsOn {
  return {
    enabled: true,
    balance: 600,
    session: {
      id: "visit-1",
      activity: "game:deepswarm",
      active: true,
      standing: "running",
      rate: 1,
      limitLeftSeconds: null,
      ranOut: null,
      graceSeconds: null,
      checkInSeconds: 15,
      problemHoldSeconds,
    },
  } as unknown as RewardsOn;
}

test("in play the count falls with the rate", () => {
  const left = timeLeftOf(playing(null), at, at + 10_000);
  expect(left.seconds).toBe(590);
  expect(left.counting).toBe(true);
});

test("while a problem is open the count holds still, and says it is paused", () => {
  for (const after of [0, 5_000, 12_000, 29_000]) {
    const left = timeLeftOf(playing(30), at, at + after);
    expect(left.seconds).toBe(600);
    expect(left.counting).toBe(false);
  }
});

test("a problem left open past its hold counts again from there", () => {
  const left = timeLeftOf(playing(30), at, at + 40_000);
  expect(left.seconds).toBe(590);
  expect(left.counting).toBe(true);
});

test("the page says away (the bar's pause, a hidden page, a problem asked for): still, from the moment it said so", () => {
  const away = { here: false, away: [{ from: at + 3_000, to: null }] };
  for (const after of [3_000, 8_000, 60_000]) {
    const left = timeLeftOf(playing(null), at, at + after, away);
    expect(left.seconds).toBe(597);
    expect(left.counting).toBe(false);
  }
});

test("back from away: it goes on from the held number, the away time never charged", () => {
  const word = { here: true, away: [{ from: at + 3_000, to: at + 63_000 }] };
  const left = timeLeftOf(playing(null), at, at + 65_000, word);
  expect(left.seconds).toBe(595);
  expect(left.counting).toBe(true);
});

test("the server last heard away and the page has said here since: the count goes on from that moment", () => {
  const away = {
    ...playing(null),
    session: { ...playing(null).session!, active: false },
  } as RewardsOn;
  const word = { here: true, away: [{ from: at - 5_000, to: at + 2_000 }] };
  const left = timeLeftOf(away, at, at + 5_000, word);
  expect(left.seconds).toBe(597);
  expect(left.counting).toBe(true);
  // Still away: nothing falls.
  const still = timeLeftOf(away, at, at + 5_000, {
    here: false,
    away: [{ from: at - 5_000, to: null }],
  });
  expect(still.seconds).toBe(600);
  expect(still.counting).toBe(false);
});

test("the page's word as it changes: a span opens and closes, and one the server has counted is dropped", () => {
  let word: PageWord = { here: true, away: [] };
  word = pageWordAfter(word, false, at + 1_000, at);
  expect(word).toEqual({ here: false, away: [{ from: at + 1_000, to: null }] });
  word = pageWordAfter(word, true, at + 4_000, at);
  expect(word.away).toEqual([{ from: at + 1_000, to: at + 4_000 }]);
  // The server answered after it: that answer counts it already.
  word = pageWordAfter(word, false, at + 9_000, at + 5_000);
  expect(word.away).toEqual([{ from: at + 9_000, to: null }]);
  expect(hereMs(at, at + 10_000, [{ from: at + 2_000, to: at + 5_000 }])).toBe(
    7_000,
  );
});

test("the count's zero moves on by the time the page was away, and is not looked for while away", () => {
  const on = playing(null);
  expect(zeroAtOf(on, at, { here: true, away: [] })).toBe(at + 600_000);
  expect(
    zeroAtOf(on, at, {
      here: true,
      away: [{ from: at + 1_000, to: at + 11_000 }],
    }),
  ).toBe(at + 610_000);
  expect(
    zeroAtOf(on, at, { here: false, away: [{ from: at + 1_000, to: null }] }),
  ).toBe(null);
});
