import { expect, test } from "vitest";
import { areaGap } from "../area-gap";

const area = (label: string, level: number, low: number, high: number) => ({
  label,
  estimate: { level, sd: 1, low, high },
});

test("two areas whose likely grades don't meet are said, by name", () => {
  expect(
    areaGap([
      area("Fractions", 2.49, 1.5, 3.4),
      area("Geometry", 3.73, 2.6, 4.4),
      area("Operations", 6.91, 5.7, 8.2),
    ]),
  ).toBe("Further along in operations than in fractions.");
});

test("nothing where the answers don't settle it", () => {
  expect(areaGap([])).toBeNull();
  expect(
    areaGap([area("Numbers", -0.26, -0.9, 0.5), area("Data", 0.64, -0.4, 1.7)]),
    "ranges that meet",
  ).toBeNull();
  expect(
    areaGap([
      area("Probability", 1.9, -0.2, 4),
      area("Operations", 6.9, 5.7, 8.2),
    ]),
    "one still wide",
  ).toBeNull();
});
