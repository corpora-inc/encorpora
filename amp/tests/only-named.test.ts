/** A check narrowed to a name it does not have says so (scripts/lib/only.ts). */
import assert from "node:assert/strict";
import test from "node:test";
import { onlyNamed } from "../scripts/lib/only";

const names = ["pages", "games", "game bar"];

test("everything runs when nothing is asked for", () => {
  assert.ok(names.every(onlyNamed(undefined, names)));
});

test("what is named runs, and no more", () => {
  assert.deepEqual(names.filter(onlyNamed("pages, games", names)), [
    "pages",
    "games",
  ]);
  assert.deepEqual(names.filter(onlyNamed("game", names, { part: true })), [
    "games",
    "game bar",
  ]);
});

test("a name that is not there is refused, also beside one that is", () => {
  for (const asked of ["page", "pages,gmaes", "", ","])
    assert.throws(
      () => onlyNamed(asked, names),
      /One of: pages, games, game bar/,
      asked,
    );
  assert.throws(() => onlyNamed("zzz", names, { part: true }), /zzz/);
});
