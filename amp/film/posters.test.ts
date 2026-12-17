import { expect, test } from "vitest";
import { filmPosterAddress, filmPosterName } from "../src/content/film-posters";
import posters from "../src/content/films/posters.json";
import { lessonFilms } from "../src/content/lesson-films";
import { filmsWithoutPoster } from "./posters";
import { settledTime } from "./settled-time";

test("a poster keeps the player's moment when nothing moves at it", () => {
  expect(settledTime(10, 12, [[2, 3]])).toBe(10);
});

test("a moment in motion moves on to the next still one in the first shot", () => {
  const at = settledTime(10, 12, [
    [9.8, 10.4],
    [10.3, 10.9],
  ]);
  expect(at).toBeGreaterThanOrEqual(10.9);
  expect(at).toBeLessThan(11);
});

test("with no still moment left in the shot, it goes back to the last one", () => {
  const at = settledTime(10, 10.5, [[9, 20]]);
  expect(at).toBeLessThanOrEqual(9);
  expect(at).toBeGreaterThan(8.9);
});

test("a film in motion throughout keeps the player's moment", () => {
  expect(settledTime(10, 12, [[0, 20]])).toBe(10);
});

test("a film needs a poster when it has none, or one of another version", () => {
  const film = (id: string, version: string) => ({ id, version, dataUrl: "" });
  const name = filmPosterName("a".repeat(64), "b".repeat(64));
  expect(name).toBe("aaaaaaaa-bbbbbbbbbbbb");
  expect(
    filmsWithoutPoster(
      [
        film("kept", "a".repeat(64)),
        film("remade", "c".repeat(64)),
        film("new", "a".repeat(64)),
      ],
      { kept: name, remade: name },
    ).map(({ id }) => id),
  ).toEqual(["remade", "new"]);
});

// A published film may have no poster yet (its card shows the board), but a
// poster always names a published film, at an address the CDN can hold.
test("every poster is a published film's", () => {
  const films = new Set(Object.values(lessonFilms).map(({ id }) => id));
  for (const [id, name] of Object.entries(posters as Record<string, string>)) {
    expect(films.has(id), id).toBe(true);
    expect(filmPosterAddress(id, name)).toMatch(
      /\/amp\/films\/[a-z0-9-]+\/posters\/[a-f0-9]{8}-[a-f0-9]{12}\.webp$/,
    );
  }
});
