/**
 * The arcade's clocks (src/games/clock.ts): counted from the server's reading,
 * never ahead of it, and the minutes a learner is offered are ones the server
 * would accept.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  deadlineOf,
  formatClock,
  gameClock,
  playableMinutes,
  PURCHASE_MARGIN_SECONDS,
  secondsLeft,
  spokenClock,
} from "../src/games/clock";

test("a reading counts down from when it arrived, and stops at zero", () => {
  const readAt = 1_000_000;
  const deadline = deadlineOf(90, readAt);
  assert.equal(secondsLeft(deadline, readAt), 90);
  assert.equal(secondsLeft(deadline, readAt + 400), 90);
  assert.equal(secondsLeft(deadline, readAt + 1000), 89);
  assert.equal(secondsLeft(deadline, readAt + 89_001), 1);
  assert.equal(secondsLeft(deadline, readAt + 90_000), 0);
  assert.equal(secondsLeft(deadline, readAt + 500_000), 0);
  assert.equal(secondsLeft(deadlineOf(-5, readAt), readAt), 0);
});

test("the count is never early: a late reading only ends later", () => {
  // The server said 60 s at T; the answer took 300 ms to arrive. The screen
  // reaches zero 300 ms after the server did, never before.
  const serverEnd = 60_000;
  const arrived = 300;
  const deadline = deadlineOf(60, arrived);
  assert.ok(deadline >= serverEnd);
  assert.equal(secondsLeft(deadline, serverEnd - 1), 1);
});

test("a countdown keeps its shape", () => {
  assert.equal(formatClock(0), "0:00");
  assert.equal(formatClock(9), "0:09");
  assert.equal(formatClock(65), "1:05");
  assert.equal(formatClock(600), "10:00");
  assert.equal(formatClock(3600), "1:00:00");
  assert.equal(formatClock(3725), "1:02:05");
  assert.equal(formatClock(-3), "0:00");
  assert.equal(spokenClock(0), "No time left");
  assert.equal(spokenClock(1), "1 second left");
  assert.equal(spokenClock(42), "42 seconds left");
  assert.equal(spokenClock(60), "1 minute left");
  assert.equal(spokenClock(61), "2 minutes left");
  assert.equal(spokenClock(600), "10 minutes left");
});

test("a game runs while the server says this game has time", () => {
  const readAt = 5000;
  const reading = { game: { gameId: "colossus", remainingSeconds: 120 }, readAt };
  const running = gameClock(reading, "colossus", readAt + 1000);
  assert.equal(running.state, "running");
  assert.equal(
    running.state === "running" && running.deadline,
    readAt + 120_000,
  );
  assert.equal(gameClock(reading, "colossus", readAt + 120_000).state, "over");
  // Another game is the one running, or none is.
  assert.equal(gameClock(reading, "math-ninja", readAt).state, "over");
  assert.equal(gameClock({ game: null, readAt }, "colossus", readAt).state, "over");
  assert.equal(
    gameClock({ game: { gameId: "colossus", remainingSeconds: 0 }, readAt }, "colossus", readAt).state,
    "over",
  );
});

const base = {
  balance: 40,
  pointsPerMinute: 1,
  visitSeconds: 600,
  minutesToday: 0,
  capMinutes: 20,
};

test("the minutes offered fit the points, the visit and the day", () => {
  assert.deepEqual(playableMinutes(base), { max: 9, limit: null });
  assert.deepEqual(playableMinutes({ ...base, balance: 3 }), { max: 3, limit: null });
  assert.deepEqual(playableMinutes({ ...base, minutesToday: 18 }), { max: 2, limit: null });
  assert.deepEqual(playableMinutes({ ...base, pointsPerMinute: 3, balance: 10 }), {
    max: 3,
    limit: null,
  });
  assert.deepEqual(playableMinutes({ ...base, pointsPerMinute: 0, balance: 0 }), {
    max: 9,
    limit: null,
  });
});

test("a choice still fits the visit when the purchase lands", () => {
  // 3:04 left: three whole minutes would leave 4 s, inside the margin.
  const tight = playableMinutes({ ...base, visitSeconds: 180 + PURCHASE_MARGIN_SECONDS - 1 });
  assert.equal(tight.max, 2);
  // Whatever is offered, the server's own rule holds: minutes × 60 fits
  // in the visit's seconds after the margin.
  for (let seconds = 0; seconds <= 900; seconds += 7) {
    const { max } = playableMinutes({ ...base, balance: 1000, capMinutes: 1000, visitSeconds: seconds });
    assert.ok(max * 60 <= seconds - PURCHASE_MARGIN_SECONDS || max === 0, `${seconds}`);
  }
});

test("when nothing fits, the limit is named", () => {
  assert.deepEqual(playableMinutes({ ...base, balance: 0 }), { max: 0, limit: "points" });
  assert.deepEqual(playableMinutes({ ...base, visitSeconds: 50 }), { max: 0, limit: "visit" });
  assert.deepEqual(playableMinutes({ ...base, minutesToday: 20 }), { max: 0, limit: "today" });
  // The day's cap is said before points: it ends on its own.
  assert.deepEqual(
    playableMinutes({ ...base, balance: 0, minutesToday: 25 }),
    { max: 0, limit: "today" },
  );
});
