import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { generateProblem } from "../src/math/engine.js";

/** An independent Python oracle finds every trigonometric inequality's
 * solution set by scanning and bisecting, from the public prompt and
 * options only, and must agree with every generated key; corrupted cases
 * must be rejected. */
test("the independent oracle agrees with every trig-inequality key and rejects corrupted cases", () => {
  const cases = Array.from({ length: 256 }, (_, i) =>
    generateProblem("trig-inequality-intervals", `independent-${i}`),
  );
  const result = spawnSync(
    "python3",
    [
      "-c",
      String.raw`
import copy, json, re, runpy, sys
sys.path.insert(0, 'scripts')
import trig_inequality_math_oracle as oracle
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
assert sorted(first) == ['in-context', 'one-condition', 'two-conditions'], sorted(first)
rejected = 0
def reject(variant, change):
    global rejected
    problem = copy.deepcopy(first[variant])
    change(problem)
    try:
        result = oracle.review_problem(problem)
    except (ValueError, TypeError, KeyError, AttributeError, StopIteration):
        rejected += 1
        return
    if result != problem['answer']:
        rejected += 1
        return
    raise AssertionError('Corrupted case accepted: ' + variant + ' ' + change.__name__)
def wrong_answer(p):
    options = p['public']['response']['options']
    p['answer'] = next(o['id'] for o in options if o['id'] != p['answer'])
def two_keys(p):
    options = p['public']['response']['options']
    good = next(o for o in options if o['id'] == p['answer'])
    other = next(o for o in options if o['id'] != p['answer'])
    other['label'] = good['label']
SWAP = {'>': '<', '<': '>', '\\ge ': '\\le ', '\\le ': '\\ge ',
        'greater than': 'less than', 'less than': 'greater than', 'at least': 'at most', 'at most': 'at least'}
def reverse_sign(p):
    prompt = p['public']['prompt']
    pattern = r'(\\theta)(>|<|\\ge |\\le )(?=[^$]*\$)' if 'for which' in prompt else r'()(greater than|less than|at least|at most)'
    cut = prompt.index('for which') if 'for which' in prompt else 0
    head, tail = prompt[:cut], prompt[cut:]
    changed = re.sub(pattern, lambda m: m[1] + SWAP[m[2]], tail, count=1)
    assert changed != tail
    p['public']['prompt'] = head + changed
def shade(p):
    p['public']['figure'] = {'kind': 'scene', 'scene': {'v': 1, 'elements': [
        {'type': 'circle', 'center': [0, 0], 'r': 1},
        {'type': 'arc', 'center': [0, 0], 'r': 1, 'from': 30, 'to': 150}]}}
for variant in sorted(first):
    for change in (wrong_answer, two_keys, reverse_sign, shade):
        reject(variant, change)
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
  assert.match(result.stdout, /'rejected': 12/);
});
