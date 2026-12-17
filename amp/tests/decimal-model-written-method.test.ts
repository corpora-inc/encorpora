import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";
import { problemLesson } from "../src/content/problem-lessons";
import { gridGroupChoices } from "../src/math/clause-place-value-practice";

test("36 hundredths in 3 groups complete 0.36 ÷ 3 = 0.12", () => {
  const choices = gridGroupChoices(36, 3);
  assert.deepEqual(choices.dividend, ["0.36", "36", "3.6", "0.12"]);
  assert.deepEqual(choices.quotient, ["0.12", "1.2", "0.012", "1.08"]);
  assert.deepEqual(choices.divisor, ["3", "12", "0.3"]);
});

test("stored written-method versions stay on the written equation", () => {
  for (let i = 0; i < 40; i++) {
    const problem = generateProblem(
      "decimal-model-written-method",
      `decimal-method:${i}`,
      1,
    );
    assert.equal(problem.public.templateVersion, 1);
    assert.match(problem.public.prompt, /^Which written method matches the model/);
    assert.equal(problem.variant?.id, "model-to-written-method");
  }
});

test("decimal model methods have independent answers and retain the single-choice area exercise", () => {
  const cases = [];
  let groups = 0;
  for (let index = 0; cases.length < 160 || groups < 200; index++) {
    const seed = `decimal-method:${index}`;
    const original = generateProblem("decimal-area-model", seed);
    assert.equal(original.public.response.kind, "choice");
    assert.equal(original.public.templateVersion, 1);
    const problem = generateProblem("decimal-model-written-method", seed);
    generatedProblemSchema.parse(problem);
    assert.equal(problem.public.response.kind, "multi-part-choice");
    assert.equal(problem.public.skillId, original.public.skillId);
    assert.ok(gradeAnswer(problem, problem.answer));
    assert.doesNotThrow(() =>
      problemLesson(
        problem.public.templateId,
        seed,
        undefined,
        undefined,
        problem,
      ),
    );
    if (problem.public.prompt.startsWith("Complete the equation")) {
      groups++;
      if (problem.public.response.kind === "multi-part-choice") {
        const labels = Object.fromEntries(
          problem.public.response.blanks.map((blank) => [
            blank.id,
            blank.options.map((option) => Number(option.label)),
          ]),
        );
        const dividend = labels.dividend ?? [];
        const divisor = labels.divisor ?? [];
        const quotient = labels.quotient ?? [];
        assert.equal(new Set(dividend).size, dividend.length);
        assert.equal(new Set(divisor).size, divisor.length);
        assert.equal(new Set(quotient).size, quotient.length);
        const answer = JSON.parse(problem.answer) as Record<string, string>;
        const chosen = (id: string) =>
          Number(
            problem.public.response.kind === "multi-part-choice"
              ? problem.public.response.blanks
                  .find((blank) => blank.id === id)!
                  .options.find((option) => option.id === answer[id])!.label
              : 0,
          );
        const d = chosen("dividend");
        const k = chosen("divisor");
        const q = chosen("quotient");
        assert.ok(Math.abs(d / k - q) < 1e-9);
        assert.ok(d > 0 && k >= 2 && q > 0);
      }
    }
    if (cases.length < 160 || problem.public.prompt.startsWith("Complete"))
      cases.push(problem);
    if (index > 2000) break;
  }
  assert.ok(groups >= 200, `saw ${groups} grid divisions`);
  const result = spawnSync(
    "python3",
    [
      "-c",
      String.raw`
import copy, json, sys
sys.path.insert(0, 'scripts')
import clause_place_value_math_oracle as oracle
operations = set()
for case in json.load(sys.stdin):
    oracle.review_problem(case)
    prompt = oracle.plain(case['public']['prompt'])
    if prompt.startswith('Complete the equation'):
        continue
    expression = oracle.re.search(r'model for (.+?)\? Choose', prompt)[1]
    operations.add(next(symbol for symbol in '+-*/' if symbol in expression))
    changed = copy.deepcopy(case)
    blank = changed['public']['response']['blanks'][0]
    answer = json.loads(changed['answer'])
    answer[blank['id']] = next(option['id'] for option in blank['options'] if option['id'] != answer[blank['id']])
    changed['answer'] = json.dumps(answer)
    try:
        oracle.review_problem(changed)
    except ValueError:
        pass
    else:
        raise AssertionError('Incorrect written equation accepted')
assert operations == set('+-*/'), operations
print('All four operations independently checked; incorrect equations rejected')
`,
    ],
    {
      input: JSON.stringify(cases),
      encoding: "utf8",
      timeout: 120_000,
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stderr || String(result.error));
});
