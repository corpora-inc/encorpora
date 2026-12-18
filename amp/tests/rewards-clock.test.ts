/**
 * A market visit's clock (src/rewards/clock.ts): counted from the server's
 * reading, never ahead of it.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  deadlineOf,
  formatClock,
  secondsLeft,
  spokenClock,
} from "../src/rewards/clock";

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
