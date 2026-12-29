import test from "node:test";
import assert from "node:assert/strict";
import {
  generateProblem,
  gradeAnswer,
  isValidResponse,
  templates,
} from "../src/math/engine.js";
import { plausibleWrong } from "../src/schools/demo/simulate.js";

/* A made-up learner's miss is a real miss: an answer the problem accepts and
   the grader marks wrong, never the right answer marked Missed. */
test("every problem type's made-up miss is an answer that is wrong", () => {
  const faults: string[] = [];
  for (const { id } of templates) {
    const problem = generateProblem(id, "miss");
    const wrong = plausibleWrong(problem);
    if (gradeAnswer(problem, wrong)) faults.push(`${id}: ${wrong} is right`);
    else if (!isValidResponse(problem.public, wrong))
      faults.push(`${id}: ${wrong} could not be given`);
  }
  assert.deepEqual(faults, []);
});
