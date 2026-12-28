import { describe, expect, it } from "vitest";
import { weeksToShow } from "../term-weeks";

const weeks = (count: number, ...practiced: number[]) =>
  Array.from({ length: count }, (_, index) => practiced.includes(index));

describe("the weeks a term's charts draw", () => {
  it("a term from its first practice to its end", () => {
    expect(weeksToShow(weeks(22, 0, 1, 2), 12)).toEqual([0, 22]);
    expect(weeksToShow(weeks(22, 3, 5), 12)).toEqual([3, 22]);
  });
  it("a whole year only a little past this week", () => {
    expect(weeksToShow(weeks(52, 19, 20), 26)).toEqual([19, 30]);
    expect(weeksToShow(weeks(52, 19), 51)).toEqual([19, 52]);
  });
  it("everything when nobody has practiced", () => {
    expect(weeksToShow(weeks(22), 4)).toEqual([0, 22]);
  });
});
