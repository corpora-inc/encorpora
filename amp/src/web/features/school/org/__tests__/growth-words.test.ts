import { expect, test } from "vitest";
import { growthRangeWords, growthShort, growthWords } from "../growth-words";

const row = (growth: number | null, low = growth, high = growth) => ({
  growth,
  growthLow: low,
  growthHigh: high,
});

test("a school's growth is said in half grades, never in tenths", () => {
  expect(growthWords(row(0.7, 0.55, 0.9))).toBe("Half a grade");
  expect(growthWords(row(1, 0.8, 1.3))).toBe("A grade");
  expect(growthWords(row(1.4, 1.2, 1.6))).toBe("A grade and a half");
  expect(growthWords(row(0.1, -0.1, 0.2))).toBe("Under half a grade");
  expect(growthWords(row(-0.6, -0.9, -0.3))).toBe("Half a grade lower");
  expect(growthShort(row(0.7, 0.55, 0.9))).toBe("½ grade");
  expect(growthShort(row(-1.6, -2, -1.2))).toBe("−1½ grades");
  expect(growthRangeWords(row(0.7, 0.3, 1.1))).toBe("Half a grade to a grade");
  expect(growthRangeWords(row(0.5, 0.4, 0.6))).toBe("Half a grade");
});

test("it is too early to know with no reading, a wide range, or no sure direction", () => {
  expect(growthWords(row(null))).toBe("Too early to know");
  expect(growthWords(row(1.2, -0.2, 2.4))).toBe("Too early to know");
  expect(growthWords(row(0.6, -0.1, 1.2))).toBe("Too early to know");
  expect(growthShort(row(2, 0.5, 3.5))).toBe("Too early");
});
