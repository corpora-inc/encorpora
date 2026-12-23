import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { generateProblem } from "../src/math/engine.js";

/** An independent Python checker differentiates each drawn curve, or takes
 * differences of each wave model, from the public prompt, options and figure
 * only. It must agree with every generated key and reject corrupted cases. */
const ids = ["rate-trend-intervals"];

test("the independent checker agrees with every rate-trend key and rejects corrupted cases", () => {
  const cases = ids.flatMap((id) =>
    Array.from({ length: 256 }, (_, i) =>
      generateProblem(id, `independent-${i}`),
    ),
  );
  const result = spawnSync(
    "python3",
    [
      "-c",
      String.raw`
import copy, json, runpy, sys
sys.path.insert(0, 'scripts')
import rate_trend_math_oracle as oracle
central = runpy.run_path('scripts/independent-math-review.py')
oracle.self_test()
cases = json.load(sys.stdin)
first = {}
for problem in cases:
    public = problem['public']
    template = public['templateId']
    family = central['FAMILY_ORACLE_FOR'][template]
    assert family.review_problem(problem) == problem['answer'], (template, public['seed'])
    assert central['solve'](public) == problem['answer'], (template, public['seed'])
    first.setdefault(problem['variant']['id'], problem)
assert sorted(first) == ['inflection', 'intervals', 'wave'], sorted(first)
rejected = 0
def reject(task, change):
    global rejected
    problem = copy.deepcopy(first[task])
    change(problem)
    try:
        result = oracle.review_problem(problem)
    except (ValueError, TypeError, KeyError, AttributeError, StopIteration):
        rejected += 1
        return
    if result != problem['answer']:
        rejected += 1
        return
    raise AssertionError('Corrupted case accepted: ' + task + ' ' + change.__name__)
def wrong_answer(p):
    p['answer'] = next(o['id'] for o in p['public']['response']['options'] if o['id'] != p['answer'])
def two_keys(p):
    options = p['public']['response']['options']
    good = next(o for o in options if o['id'] == p['answer'])
    other = next(o for o in options if o['id'] != p['answer'])
    other['label'] = good['label']
def other_form(p):
    # The same wave a quarter cycle later, or the same graph upside down:
    # either way the key no longer fits.
    public = p['public']
    if 'figure' not in public:
        public['prompt'] = public['prompt'].replace('\\cos', '\\SIN').replace('\\sin', '\\cos').replace('\\SIN', '\\sin')
        return
    graph = public['figure']['scene']['elements'][0]
    lo, hi = graph['y']
    for curve in graph['curves']:
        c = curve['fn']['c']
        curve['fn']['c'] = [lo + hi - c[0]] + [-v for v in c[1:]]
def break_curve(p):
    public = p['public']
    if 'figure' not in public:
        public['prompt'] = public['prompt'].replace('with the angle in radians', 'with the angle in degrees')
        return
    public['figure']['scene']['elements'][0]['curves'][1]['fn']['c'][0] += 0.5
def drop_definition(p):
    p['public']['prompt'] = p['public']['prompt'].replace('signed rate of change', 'rate of change')
for task in sorted(first):
    for change in (wrong_answer, two_keys, other_form, break_curve, drop_definition):
        reject(task, change)
print({'cases': len(cases), 'rejected': rejected})
`,
    ],
    {
      input: JSON.stringify(cases),
      encoding: "utf8",
      timeout: 300_000,
      maxBuffer: 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stderr || String(result.error));
  assert.match(result.stdout, /'cases': 256/);
  assert.match(result.stdout, /'rejected': 15/);
});
