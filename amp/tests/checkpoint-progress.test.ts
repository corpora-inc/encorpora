import test from "node:test";
import assert from "node:assert/strict";
import type { Frontier } from "../src/learning/frontier.js";
import {
  CHECKPOINTS,
  checkpointAt,
  checkpointSince,
} from "../src/learning/checkpoints.js";
import { checkpointProgressSchema } from "../src/learning/checkpoint-progress.js";
import {
  checkpointProgress,
  RISE_ANSWERS,
  type PlacedAttempt,
} from "../src/server/checkpoint.js";

/* What a checkpoint says moved (learning/checkpoints.ts, server/checkpoint.ts):
   only rises on levels with enough answers, skills that became strong in the
   window, and what was practiced. */

const estimate = (level: number, answered: number) => ({
  level,
  sd: 0.4,
  answered,
  independent: answered,
  low: level - 0.5,
  high: level + 0.5,
});
const frontier = (strands: Frontier["strands"]): Frontier =>
  ({ expected: 4, overall: estimate(4, 20), strands }) as Frontier;
const attempt = (
  skillId: string,
  window: PlacedAttempt["window"],
  correct = true,
  over: Partial<PlacedAttempt["outcome"]> = {},
): PlacedAttempt => ({
  outcome: {
    skillId,
    correct,
    assisted: false,
    createdAt: "2026-12-03T00:00:00.000Z",
    ...over,
  },
  window,
});

test("checkpoints every ten on the free meter after the first result, none at 100", () => {
  assert.deepEqual([...CHECKPOINTS], [20, 30, 40, 50, 60, 70, 80, 90]);
  assert.equal(checkpointAt(19), null);
  assert.equal(checkpointAt(20), 20);
  assert.equal(checkpointAt(99), 90);
  assert.equal(checkpointAt(100), null);
  assert.equal(checkpointSince(20), 8);
  assert.equal(checkpointSince(90), 80);
});

test("a rise is said only on a level with enough answers, and a fall never", () => {
  const progress = checkpointProgress({
    at: 30,
    since: 20,
    before: frontier({
      geometry: estimate(4.0, 6),
      algebra: estimate(4.0, 12),
      measurement: estimate(5.0, 12),
      data: estimate(3.0, 12),
    }),
    after: frontier({
      // Rose, but on too few answers: drawn dashed, not said.
      geometry: estimate(4.8, RISE_ANSWERS - 1),
      // Rose on enough answers.
      algebra: estimate(4.5, 14),
      // Fell: the estimate learning, not news.
      measurement: estimate(4.2, 14),
      // Rose by less than the margin.
      data: estimate(3.2, 14),
    }),
    attempts: [],
  });
  assert.deepEqual(progress.rises, [
    { area: "algebra", title: "Algebra", from: 4.0, to: 4.5 },
  ]);
  assert.ok(checkpointProgressSchema.safeParse(progress).success);
});

test("an area's level is its strands' together", () => {
  // Fractions rose and operations fell: Number & operations held.
  const progress = checkpointProgress({
    at: 30,
    since: 20,
    before: frontier({
      fractions: estimate(4.0, 12),
      operations: estimate(5.0, 12),
    }),
    after: frontier({
      fractions: estimate(4.6, 14),
      operations: estimate(4.4, 14),
    }),
    attempts: [],
  });
  assert.deepEqual(progress.rises, []);
});

test("a rise in one area, named with the area's title", () => {
  const progress = checkpointProgress({
    at: 30,
    since: 20,
    before: frontier({ geometry: estimate(4.0, 8) }),
    after: frontier({ geometry: estimate(4.6, 12) }),
    attempts: [],
  });
  assert.deepEqual(progress.rises, [
    { area: "geometry", title: "Geometry", from: 4.0, to: 4.6 },
  ]);
});

test("learned: strong in the window and not before; practiced: the window's skills, most first", () => {
  const attempts = [
    // Strong before the window: not news.
    ...Array.from({ length: 5 }, () => attempt("old-skill", "before")),
    attempt("old-skill", "in"),
    // Missed before, strong by the end of the window.
    attempt("new-skill", "before", false),
    ...Array.from({ length: 5 }, () => attempt("new-skill", "in")),
    // Practiced, not yet strong.
    attempt("third-skill", "in", false),
    attempt("third-skill", "in"),
    // A workbook's result counts toward strength, not the answers given.
    attempt("third-skill", "in", true, { evidenceSource: "paper" }),
    // After this checkpoint: not this one's.
    ...Array.from({ length: 5 }, () => attempt("later-skill", "after")),
  ];
  const progress = checkpointProgress({
    at: 30,
    since: 20,
    before: frontier({}),
    after: frontier({}),
    attempts,
  });
  assert.deepEqual(
    progress.learned.map((s) => s.id),
    ["new-skill"],
  );
  assert.deepEqual(
    progress.practiced.map((s) => s.id),
    ["new-skill", "third-skill", "old-skill"],
  );
  assert.equal(progress.answered, 8);
  assert.equal(progress.independent, 7);
  assert.ok(progress.learned[0]!.title.length > 0);
});
