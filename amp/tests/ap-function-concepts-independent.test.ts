import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { generateProblem } from "../src/math/engine.js";

/** An independent Python oracle answers every function-concepts problem
 * again from the public prompt, response and figure, and must agree with
 * every generated key; corrupted cases must be rejected. */
const ids = ["invertible-from-graph"];

test("the independent oracle agrees with every function-concepts key and rejects corrupted cases", () => {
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
import ap_function_concepts_math_oracle as oracle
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
    first.setdefault(template, problem)
rejected = 0
def reject(template, change):
    global rejected
    problem = copy.deepcopy(first[template])
    change(problem)
    try:
        result = oracle.review_problem(problem)
    except (ValueError, TypeError, KeyError, AttributeError, StopIteration):
        rejected += 1
        return
    if result != problem['answer']:
        rejected += 1
        return
    raise AssertionError('Corrupted case accepted: ' + template + ' ' + change.__name__)
def graph(p):
    return p['public']['figure']['scene']['elements'][0]
def wrong_answer(p):
    key = json.loads(p['answer'])
    blank = p['public']['response']['blanks'][0]
    key[blank['id']] = next(o['id'] for o in blank['options'] if o['id'] != key[blank['id']])
    p['answer'] = json.dumps(key, separators=(',', ':'))
def two_keys(p):
    key = json.loads(p['answer'])
    blank = p['public']['response']['blanks'][-1]
    good = next(o for o in blank['options'] if o['id'] == key[blank['id']])
    other = next(o for o in blank['options'] if o['id'] != key[blank['id']])
    other['label'] = good['label']
def lift_point(p):
    graph(p)['points'][2]['y'] += 1
def bend_curve(p):
    # The second piece now dips below its left end and comes back.
    piece = graph(p)['curves'][1]
    lo, hi = piece['domain']
    c = piece['fn']['c']
    bump = [lo * hi * 3, -(lo + hi) * 3, 3]
    piece['fn']['c'] = [(c[i] if i < len(c) else 0) + (bump[i] if i < 3 else 0) for i in range(max(len(c), 3))]
def other_domain(p):
    p['public']['prompt'] = p['public']['prompt'].replace('\\le x\\le ', '\\le x\\le 1')
for template in sorted(first):
    for change in (wrong_answer, two_keys, lift_point, bend_curve, other_domain):
        reject(template, change)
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
  assert.match(result.stdout, new RegExp(`'cases': ${ids.length * 256}`));
  assert.match(result.stdout, new RegExp(`'rejected': ${ids.length * 5}`));
});
