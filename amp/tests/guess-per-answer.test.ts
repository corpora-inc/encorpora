import assert from "node:assert/strict";
import test from "node:test";
import { generateProblem, templates } from "../src/math/engine";
import { guessChanceOf, problemGuessChance } from "../src/math/guess-chance";
import {
  advanceFrontierState,
  createFrontierState,
  readFrontierState,
  type FrontierObservation,
} from "../src/learning/frontier";
import { frontierCatalog } from "../src/server/learner-frontier";
import { observations } from "../src/server/visit/transaction";
import type { Outcome } from "../src/server/repository";

/*
 * The level reads the guessing chance of the problem answered, not of its
 * type (issue #2820): a type can ask with typed answers and with choices.
 */

/** A type with both, and one problem of each kind. */
const mixed = (() => {
  for (const template of templates) {
    if (guessChanceOf(template.id) !== 1 / 4) continue;
    let typed, choice;
    for (let i = 0; i < 60 && !(typed && choice); i++) {
      const problem = generateProblem(template.id, `guess-per-answer:${i}`);
      const chance = problemGuessChance(problem);
      if (chance === 0) typed ??= problem;
      if (chance === 1 / 4) choice ??= problem;
    }
    if (typed && choice) return { id: template.id, typed, choice };
  }
  throw new Error("no type asks both ways");
})();

/** The overall level after right answers at this type, each with `chance`. */
function levelAfter(guessChance: number | undefined, guessOf = frontierCatalog.guessOf) {
  const state = createFrontierState(frontierCatalog.gradeOf(mixed.id)! - 1);
  const answer: FrontierObservation = {
    templateId: mixed.id,
    correct: true,
    assisted: false,
    createdAt: "2026-12-17T00:00:00.000Z",
    ...(guessChance === undefined ? {} : { guessChance }),
  };
  for (let i = 0; i < 3; i++)
    advanceFrontierState(state, answer, { ...frontierCatalog, guessOf });
  return readFrontierState(state, Date.parse(answer.createdAt!)).overall.level;
}

test("a typed answer on a type that also has choices counts as one nobody could guess", () => {
  const typed = levelAfter(problemGuessChance(mixed.typed));
  assert.equal(typed, levelAfter(undefined, () => 0));
  assert.ok(typed > levelAfter(undefined), "more than its type's chance allows");
});

test("a choice on the same type counts with its own chance", () => {
  assert.equal(levelAfter(problemGuessChance(mixed.choice)), levelAfter(undefined, () => 1 / 4));
});

test("an answer stored before the chance was keeps its type's, so its level holds", () => {
  assert.equal(levelAfter(undefined), levelAfter(guessChanceOf(mixed.id)));
});

test("a stored answer's chance reaches the level", () => {
  const outcome = {
    templateId: mixed.id,
    correct: true,
    assisted: false,
    createdAt: "2026-12-17T00:00:00.000Z",
  } as Outcome;
  const [with0, without] = observations([{ ...outcome, guessChance: 0 }, outcome]);
  assert.equal(with0!.guessChance, 0);
  assert.ok(!("guessChance" in without!));
});
