import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import katex from "katex";
import {
  generatedProblemSchema,
  figureCapabilities,
  responseCapabilities,
} from "../src/math/contracts";
import {
  generateProblem,
  generateProblemFor,
  gradeAnswer,
  templates,
} from "../src/math/engine";
import { standardPartsProblem } from "../src/math/standard-parts-variants";

export function checkTask(id: string, task: string) {
  const meta = templates.find((t) => t.id === id)!;
  const cases = Array.from({ length: 240 }, (_, i) =>
    standardPartsProblem(meta, `standard-part:${i}`, task)!,
  );
  const positions = new Set<string>();
  for (const p of cases) {
    const parsed = generatedProblemSchema.safeParse(p);
    assert.ok(
      parsed.success,
      parsed.success ? "" : JSON.stringify(parsed.error.issues),
    );
    positions.add(p.answer);
    const response = p.public.response;
    assert.ok(response.kind === "choice" || response.kind === "figure-choice");
    assert.equal(response.options.length, 4);
    assert.equal(new Set(response.options.map((o) => o.label)).size, 4);
    if (response.kind === "choice") {
      const key = response.options.find((o) => o.id === p.answer)!;
      assert.ok(
        response.options.some(
          (o) => o.id !== p.answer && o.label.length >= key.label.length,
        ),
        `${task}: keyed reason is uniquely longest`,
      );
    }
    for (const o of response.options)
      assert.equal(gradeAnswer(p, o.id), o.id === p.answer);
    const walk = (o: unknown): void => {
      if (typeof o === "string")
        for (const m of o.matchAll(/\$([^$]+)\$/g))
          katex.renderToString(m[1]!, { throwOnError: true, strict: "error" });
      else if (Array.isArray(o)) o.forEach(walk);
      else if (o && typeof o === "object") Object.values(o).forEach(walk);
    };
    walk(p);
  }
  assert.equal(positions.size, 4);
  const result = spawnSync(
    "python3",
    [
      "-c",
      String.raw`
import copy, importlib.util, json, sys
sys.path.insert(0, 'scripts')
import standard_parts_oracle as oracle
spec = importlib.util.spec_from_file_location('review', 'scripts/independent-math-review.py')
review = importlib.util.module_from_spec(spec); spec.loader.exec_module(review)
print(oracle.self_test())
cases = json.load(sys.stdin)
for p in cases:
    expected = oracle.review_problem(p)
    assert review.solve(p['public']) == expected
    wrong = copy.deepcopy(p)
    wrong['answer'] = next(o['id'] for o in p['public']['response']['options'] if o['id'] != expected)
    try: oracle.review_problem(wrong)
    except ValueError: pass
    else: raise AssertionError('Wrong key accepted')
print(len(cases), 'independently checked problems and rejected wrong keys')
`,
    ],
    {
      input: JSON.stringify(cases),
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
  let reached = 0;
  for (let i = 0; i < 200; i++) {
    const p = generateProblem(id, `public-part:${i}`);
    if (p.variant?.axes?.task !== task) continue;
    reached++;
    assert.deepEqual(
      generateProblem(id, p.public.seed, p.public.templateVersion),
      p,
    );
    assert.deepEqual(
      generateProblemFor(
        id,
        p.public.seed,
        figureCapabilities,
        undefined,
        responseCapabilities,
      ),
      p,
    );
  }
  assert.ok(reached > 0, `Unreachable task ${task}`);
  return cases;
}
