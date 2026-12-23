import test from "node:test";
import assert from "node:assert/strict";
import { ZodError } from "zod";
import { estimateFrontier } from "../src/learning/frontier";
import {
  figureCapabilities,
  responseCapabilities,
  type GeneratedProblem,
} from "../src/math/contracts";
import { generateProblem, generateProblemFor } from "../src/math/engine";
import { batchInputSchema, serveBatch } from "../src/server/practice-serve";
import type { LearnerTransaction } from "../src/server/repository";
import {
  servableChoice,
  servableProblem,
} from "../src/server/servable-problem";

/** The server never serves a choice with nothing to choose: a draw that
 * breaks the problem contract is logged loudly and drawn again. */

const good = generateProblem("prism-volume-select", "servable:0");
const withOptions = (
  options: { id: string; label: string }[],
): GeneratedProblem => {
  const response = good.public.response;
  assert.equal(response.kind, "multi-select");
  return {
    ...good,
    public: { ...good.public, response: { ...response, options } },
  } as GeneratedProblem;
};
const broken = [
  withOptions([]),
  withOptions([
    { id: "option-a", label: " " },
    { id: "option-b", label: "Prism $B$" },
    { id: "option-c", label: "Prism $C$" },
  ]),
  withOptions([
    { id: "option-a", label: "Prism $A$" },
    { id: "option-b", label: "Prism $B$" },
  ]),
];

function logged<T>(run: () => T) {
  const lines: unknown[][] = [];
  const error = console.error;
  console.error = (...args: unknown[]) => void lines.push(args);
  try {
    return { result: run(), lines };
  } catch (failure) {
    return { failure, lines };
  } finally {
    console.error = error;
  }
}

test("a draw with no, blank or too few options is logged and drawn again", () => {
  for (const bad of broken) {
    const draws = [bad, good];
    let seeds = 0;
    const { result, lines } = logged(() =>
      servableProblem(
        "prism-volume-select",
        () => draws.shift()!,
        () => `seed-${seeds++}`,
      ),
    );
    assert.equal(result?.public.id, good.public.id);
    assert.equal(lines.length, 1);
    assert.match(String(lines[0]![0]), /prism-volume-select seed seed-0/);
  }
});

test("a template that never keeps the contract is a logged server error", () => {
  const { failure, lines } = logged(() =>
    servableProblem("prism-volume-select", () => broken[0]!),
  );
  assert.ok(failure instanceof Error);
  assert.ok(!(failure instanceof ZodError), "not read as a bad request");
  assert.match(failure.message, /prism-volume-select/);
  assert.equal(lines.length, 3);
});

test("a good draw is served as drawn", () => {
  const { result, lines } = logged(() =>
    servableProblem("prism-volume-select", () => good),
  );
  assert.deepEqual(result, good);
  assert.equal(lines.length, 0);
});

/* A generator can throw on one seed in thousands (on 2026-12-22 a percent
   story could not find three distinct wrong options for one draw). Before,
   the throw left the server as an error and the learner lost the batch. */
const thrown = () => {
  throw new Error("Fewer than three distinct wrong options");
};

test("a draw whose generator throws is logged with its type and seed and drawn again", () => {
  const draws = [thrown, () => good];
  let seeds = 0;
  const { result, lines } = logged(() =>
    servableProblem(
      "prism-volume-select",
      () => draws.shift()!(),
      () => `seed-${seeds++}`,
    ),
  );
  assert.equal(result?.public.id, good.public.id);
  assert.equal(lines.length, 1);
  assert.match(
    String(lines[0]![0]),
    /generator threw.*prism-volume-select seed seed-0/,
  );
  assert.match(String(lines[0]![1]), /three distinct wrong options/);
});

test("a type that never serves gives way to another, and the swap is logged", () => {
  const choice = (id: string) => ({ template: { id }, reason: "frontier" });
  const asked: string[][] = [];
  const { result, lines } = logged(() =>
    servableChoice(
      choice("broken-a"),
      (chosen) => (chosen.template.id === "sound" ? good : thrown()),
      (broken) => {
        asked.push([...broken]);
        return choice(broken.has("broken-b") ? "sound" : "broken-b");
      },
    ),
  );
  assert.equal(result?.choice.template.id, "sound");
  assert.deepEqual(result?.problem, good);
  assert.deepEqual(asked, [["broken-a"], ["broken-a", "broken-b"]]);
  // Three draws of each broken type, and each swap.
  const text = lines.map((line) => String(line[0]));
  assert.equal(text.filter((line) => /generator threw/.test(line)).length, 6);
  assert.deepEqual(
    text.filter((line) => /in place of/.test(line)),
    [
      "AMP serves broken-b in place of broken-a, which gave no servable problem",
      "AMP serves sound in place of broken-b, which gave no servable problem",
    ],
  );
});

test("with no other type to serve, or after three others, the request fails as a logged server error", () => {
  const choice = (id: string) => ({ template: { id } });
  const none = logged(() =>
    servableChoice(choice("only"), thrown, () => undefined),
  );
  assert.ok(none.failure instanceof Error);
  assert.match(none.failure.message, /only/);
  let next = 0;
  const endless = logged(() =>
    servableChoice(choice("type-0"), thrown, () => choice(`type-${++next}`)),
  );
  assert.ok(endless.failure instanceof Error);
  // The planner's choice and three others, three draws each.
  assert.equal(next, 3);
  assert.equal(
    endless.lines.filter((line) => /generator threw/.test(String(line[0])))
      .length,
    12,
  );
  // A substitute that is itself one of the broken types ends it too.
  const same = logged(() =>
    servableChoice(choice("again"), thrown, () => choice("again")),
  );
  assert.ok(same.failure instanceof Error);
});

/* Through the service: the next problems arrive whole, without the type
   that throws. */
const frontier = estimateFrontier({
  start: 6,
  observations: [],
  gradeOf: () => 6,
  strandOf: () => "algebra",
  guessOf: () => 0,
});
const tx = {
  satMathFocus: async () => false,
  trialRemaining: async () => null,
  recentAttempts: async () => [],
  skillEvidence: async () => [],
  frontier: async () => frontier,
  practiceSettings: async () => ({
    revision: 0,
    epoch: 0,
    workingTogether: false,
    focusSkillId: null,
    startingLevel: null,
  }),
  recentSkips: async () => [],
  recentWorkbooks: async () => [],
  saveLevelDay: async () => {},
  saveProblems: async () => {},
} as unknown as LearnerTransaction;
const everything = {
  responseCapabilities: [...responseCapabilities],
  figureCapabilities: [...figureCapabilities],
};
async function loggedAsync<T>(run: () => Promise<T>) {
  const lines: unknown[][] = [];
  const error = console.error;
  console.error = (...args: unknown[]) => void lines.push(args);
  try {
    return { result: await run(), lines };
  } finally {
    console.error = error;
  }
}

test("a planned type whose generator throws costs the learner nothing: the planner chooses again without it", async () => {
  // Whatever type is planned first is the one that throws, on every seed.
  let broken = "";
  const { result, lines } = await loggedAsync(() =>
    serveBatch(
      tx,
      "00000000-0000-4000-8000-000000000001",
      batchInputSchema.parse({ count: 5, ...everything }),
      {
        development: true,
        generate: (templateId, ...rest) => {
          broken ||= templateId;
          if (templateId === broken) return thrown();
          return generateProblemFor(templateId, ...rest);
        },
      },
    ),
  );
  assert.equal(result.problems.length, 5);
  assert.ok(result.problems.every((problem) => problem.templateId !== broken));
  assert.equal(result.selection.length, 5);
  assert.equal(result.selection[0]!.problemId, result.problems[0]!.id);
  const text = lines.map((line) => String(line[0]));
  assert.equal(
    text.filter((line) => line.includes(`generator threw`)).length,
    3,
  );
  assert.ok(text.every((line) => line.includes(broken)));
  assert.match(text.at(-1)!, /^AMP serves .+ in place of /);
});

test("a type someone chose gives way to another type of its skill", async () => {
  const { result } = await loggedAsync(() =>
    serveBatch(
      tx,
      "00000000-0000-4000-8000-000000000001",
      batchInputSchema.parse({
        count: 2,
        templateId: "integer-power",
        ...everything,
      }),
      {
        development: true,
        generate: (templateId, ...rest) =>
          templateId === "integer-power"
            ? thrown()
            : generateProblemFor(templateId, ...rest),
      },
    ),
  );
  assert.equal(result.problems.length, 2);
  for (const problem of result.problems) {
    assert.notEqual(problem.templateId, "integer-power");
    assert.equal(problem.skillId, "integer-powers");
  }
});
