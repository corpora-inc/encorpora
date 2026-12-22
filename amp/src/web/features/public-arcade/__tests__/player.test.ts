import { expect, test } from "vitest";
import { DEFAULT_GRACE_SECONDS } from "../../../../arcade-kit/contract";
import { graceFor, minutesLeft } from "../GamePlayer";

test("an open round always finishes; an idle game, one round as long as it is open, gets the kit's own grace", () => {
  for (const play of ["levels", "rounds", "endless"] as const)
    expect(graceFor(play)).toBe(Number.POSITIVE_INFINITY);
  expect(graceFor("idle")).toBe(DEFAULT_GRACE_SECONDS);
});

test("the time left is said in whole minutes", () => {
  expect(minutesLeft(300)).toBe("5 minutes of free play left today");
  expect(minutesLeft(89)).toBe("1 minute of free play left today");
  expect(minutesLeft(5)).toBe("1 minute of free play left today");
});
