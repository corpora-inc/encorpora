/** A check narrowed to a name it does not have says so (scripts/lib/only.ts). */
import { describe, expect, it } from "vitest";
import { onlyNamed } from "../scripts/lib/only";

const names = ["pages", "games", "game bar"];

describe("onlyNamed", () => {
  it("runs everything when nothing is asked for", () => {
    const wants = onlyNamed(undefined, names);
    expect(names.every(wants)).toBe(true);
  });
  it("runs what is named, and no more", () => {
    expect(names.filter(onlyNamed("pages, games", names))).toEqual([
      "pages",
      "games",
    ]);
    expect(names.filter(onlyNamed("game", names, { part: true }))).toEqual([
      "games",
      "game bar",
    ]);
  });
  it("refuses a name that is not there, also beside one that is", () => {
    for (const asked of ["page", "pages,gmaes", "", ","])
      expect(() => onlyNamed(asked, names), asked).toThrow(
        /One of: pages, games, game bar/,
      );
    expect(() => onlyNamed("zzz", names, { part: true })).toThrow(/zzz/);
  });
});
