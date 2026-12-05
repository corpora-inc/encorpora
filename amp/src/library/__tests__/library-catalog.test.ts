// @vitest-environment node
import { describe, expect, it } from "vitest";
import { skills } from "../../curriculum/catalog";
import {
  DESCRIPTION_MAX,
  TITLE_MAX,
  TITLE_SUFFIX,
  filmPath,
  fitTitle,
  hasPage,
  libraryDocumentPaths,
  libraryFilms,
  libraryPages,
  pageAt,
  skillPath,
  type SkillPage,
} from "../catalog";

const all = libraryPages();
const pages = all.filter((page) => page.kind === "skill");

describe("the library catalog", () => {
  it("has one page per skill, at its plain address", () => {
    expect(pages).toHaveLength(skills.length);
    expect(new Set(pages.map((page) => page.skillId))).toEqual(
      new Set(skills.map((skill) => skill.id)),
    );
    for (const page of pages) {
      expect(page.path).toBe(skillPath(page.skillId!));
      expect(page.path).toMatch(/^\/pathways\/[a-z0-9-]+$/);
      expect(pageAt(page.path)).toBe(page);
      expect(hasPage(page.path)).toBe(true);
    }
    expect(libraryDocumentPaths()).toEqual(all.map((page) => page.path));
    expect(hasPage("/pathways/not-a-skill")).toBe(false);
    expect(hasPage("/pathways")).toBe(false);
  });

  it("titles and describes each page once, within what search shows", () => {
    const titles = new Set(all.map((page) => page.title));
    const descriptions = new Set(all.map((page) => page.description));
    expect(titles.size).toBe(all.length);
    expect(descriptions.size).toBe(all.length);
    for (const page of pages) {
      expect(page.title.endsWith(TITLE_SUFFIX)).toBe(true);
      expect(page.title.length).toBeLessThanOrEqual(
        TITLE_MAX + TITLE_SUFFIX.length,
      );
      expect(page.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
      // What slice 1 holds: no worksheet, no price, no reader assumed.
      for (const text of [page.title, page.description]) {
        expect(text).not.toMatch(/worksheet|your child|\$\d|price/i);
      }
      expect(page.description).not.toContain("$");
    }
  });

  it("names the skill and its grade in the title", () => {
    const page = pageAt("/pathways/fraction-addition") as SkillPage;
    expect(page.title).toContain(page.skill.title);
    expect(page.title).toContain(page.gradeLabel);
    expect(page.breadcrumbs).toEqual([
      { label: "Pathways", path: "/pathways" },
      { label: page.skill.title },
    ]);
  });

  it("orders pages by grade", () => {
    const first = pages[0]!.band;
    expect(["K", "Pre-K", "PK"]).toContain(first);
  });

  it("fits a long title at a word, never mid-word", () => {
    const long = "A very long skill name that goes on and on past the limit of sixty";
    const fitted = fitTitle([long]);
    expect(fitted.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(fitted.endsWith("…")).toBe(true);
    expect(long.startsWith(fitted.slice(0, -1))).toBe(true);
    expect(fitTitle(["too long ".repeat(10), "Short"])).toBe("Short");
  });

  it("shows only films that exist as files, on their skills' pages and their own", () => {
    const films = libraryFilms();
    expect(films.length).toBeGreaterThan(0);
    for (const film of films) {
      expect(film.videoUrl).toMatch(/^https:\/\/.+\.mp4$/);
      expect(film.posterUrl).toMatch(/^https:\/\//);
      expect(film.captionsUrl).toMatch(/\.vtt$/);
      expect(hasPage(filmPath(film.slug))).toBe(true);
    }
    const fractions = pageAt("/pathways/fraction-addition")!;
    if (fractions.kind !== "skill") throw new Error("not a skill page");
    expect(fractions.films.map((f) => f.slug)).toContain(
      "fraction-addition",
    );
    const complex = pageAt("/pathways/complex-numbers")!;
    expect(complex.kind === "skill" && complex.films).toEqual([]);
  });
});
