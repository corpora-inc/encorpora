import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { generateProblem, generateProblemFor, gradeAnswer, templates } from "../src/math/engine";
import { generatedProblemSchema, figureCapabilities, responseCapabilities } from "../src/math/contracts";
import { clauseProblem } from "../src/math/clause-extensions";
import { composeCoordinates, parameterCoordinateAngles, transformationGapExtensions } from "../src/math/transformation-gap-clauses";
import { problemLesson } from "../src/content/problem-lessons";

// Captured before extending these templates; every previously released version.
const replay: [string, number, string][] = [
  ["dilation-measure", 1, "2520431cdbe6fb576084eeacc38b8f91bd90c1744600f62da3e11f5cdc4dc2b2"],
  ["dilation-measure", 2, "8a7446796b2ef152ad0cae9458457392bdfdd5753e02266e65a371b2a128536d"],
  ["transformation-image", 1, "8225ef5895ad22f57e4edbd01bba5859c027342b02f719c18473cc929bb76f01"],
  ["transformation-image", 2, "f8b96b97be42f650ed3ea2dbac56f17b9f4f7235a3734d67f6bb2d677891ad5a"],
  ["mcas-rotational-symmetry", 1, "b7b0c4b1cdd77279e01166c8dd25a33036a1f26d5b308bd6046dc4b761516a1c"],
  ["transformation-sequence-mapping", 1, "c9f43c934ce8afb9f364432a4a9ec606c7b9c0a10298124a21c398d6d7fb8857"],
  ["dilation-scale-factor", 1, "10df31f616a30f0cd4444e518fac28ead95930611acc696da300e38368c76a3f"],
];
test("transformation additions preserve every older version byte for byte", () => {
  for (const [id, version, digest] of replay) {
    const problems = Array.from({ length: 40 }, (_, i) => generateProblem(id, `transform-replay:${i}`, version));
    assert.equal(createHash("sha256").update(JSON.stringify(problems)).digest("hex"), digest, `${id} v${version}`);
  }
});

for (const [id, extension] of Object.entries(transformationGapExtensions)) {
  for (const task of extension.variants) test(`${id}/${task}: 240 independently solved seeds, grading and fallback`, () => {
    const meta = templates.find(t => t.id === id)!;
    const cases = Array.from({ length: 240 }, (_, i) => clauseProblem(meta, `gap:${i}`, task)!);
    for (const p of cases) {
      const parsed = generatedProblemSchema.safeParse(p);
      assert.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues));
      assert.ok(gradeAnswer(p, p.answer));
      const response = p.public.response;
      if (response.kind === "choice" || response.kind === "figure-choice") {
        assert.equal(response.options.length, 4);
        assert.equal(new Set(response.options.map(o => o.label)).size, 4);
        for (const o of response.options) assert.equal(gradeAnswer(p, o.id), o.id === p.answer);
      }
    }
    const result = spawnSync("python3", ["-c", String.raw`
import copy, json, sys
sys.path.insert(0, 'scripts')
import transformation_gap_math_oracle as oracle
import importlib.util
spec = importlib.util.spec_from_file_location('review', 'scripts/independent-math-review.py')
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)
print(oracle.self_test())
cases = json.load(sys.stdin)
for p in cases:
    oracle.review_problem(p)
    assert review.solve(p['public']) == oracle.solve(p['public'])
    wrong = copy.deepcopy(p)
    if p['public']['response']['kind'] in ('choice', 'figure-choice'):
        wrong['answer'] = next(o['id'] for o in p['public']['response']['options'] if o['id'] != p['answer'])
    elif p['public']['response']['kind'] == 'structured-work':
        a = json.loads(p['answer']); a[-1][0] = str(int(a[-1][0]) + 1); wrong['answer'] = json.dumps(a)
    else:
        wrong['answer'] = str(oracle.F(p['answer']) + 1)
    try: oracle.review_problem(wrong)
    except ValueError: pass
    else: raise AssertionError('Wrong answer escaped')
print(len(cases), 'independent answers and rejected mutations')
`], { input: JSON.stringify(cases), encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    assert.equal(result.status, 0, result.stderr);
    let seen = false;
    for (let i = 0; i < 120; i++) {
      const p = generateProblem(id, `reachable:${i}`);
      if (p.variant?.id !== task) continue;
      seen = true;
      assert.deepEqual(generateProblem(id, p.public.seed, p.public.templateVersion), p);
      const fallback = generateProblemFor(id, p.public.seed, figureCapabilities, undefined, ["single-choice-v1"]);
      assert.ok(["number", "fraction", "choice"].includes(fallback.public.response.kind));
      const full = generateProblemFor(id, p.public.seed, figureCapabilities, undefined, responseCapabilities);
      assert.equal(full.variant?.id, task);
      const lesson = problemLesson(id, "gap-lesson", p.public.prompt, p.public.response, p);
      assert.ok(lesson.method.length >= 2);
      break;
    }
    assert.ok(seen, `${task} must be reachable through the engine`);
  });
}

test("parameter coordinates give equal perpendicular legs before and after growth", () => {
  const draws = [-2, 1, 5, 0];
  const p = parameterCoordinateAngles((lo, hi) => draws.length ? draws.shift()! : lo);
  assert.match(p.prompt, /A\(-2,1\)/);
  assert.match(p.prompt, /D\(-2,6\+u\)/);
  assert.match(p.prompt, /E\(3\+u,1\)/);
  assert.equal(p.response.kind, "choice");
  if (p.response.kind === "choice") assert.equal(p.response.options.find(o => o.id === p.answer)!.label, "$(90-t)^\\circ$");
});

test("composed coordinates include the intermediate work and retain vertex labels", () => {
  const draws = [-4, 2, 1, 5, 3, -1, 1, -2, 3, 1];
  const s = composeCoordinates((lo) => draws.length ? draws.shift()! : lo);
  assert.deepEqual(JSON.parse(s.answer), [["4", "2"], ["-1", "5"], ["-3", "-1"], ["2", "5"], ["-3", "8"], ["-5", "2"]]);
  const meta = templates.find(t => t.id === "transformation-image")!;
  const p = clauseProblem(meta, "gap:4", "compose-all-vertices")!;
  const rows = JSON.parse(p.answer);
  [rows[rows.length - 3], rows[rows.length - 2]] = [rows[rows.length - 2], rows[rows.length - 3]];
  assert.equal(gradeAnswer(p, JSON.stringify(rows)), false);
});
