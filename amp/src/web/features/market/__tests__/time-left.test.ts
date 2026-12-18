import { expect, test } from "vitest";
import type { RewardsOn } from "../api";
import { timeLeftOf } from "../session";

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

test("held by the page while the server opens the problem: still", () => {
  const left = timeLeftOf(playing(null), at, at + 3_000, { held: true });
  expect(left.seconds).toBe(600);
  expect(left.counting).toBe(false);
});
