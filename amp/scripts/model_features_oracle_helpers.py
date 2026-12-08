"""Public-payload readers shared by the two contextual model oracles."""
import json
import math
from fractions import Fraction as Q


def require(ok, message):
    if not ok:
        raise ValueError(message)


def plain(text):
    return text.replace('\\text{mg/L}', 'mg/L').replace('{,}', '').replace('$', '').replace(',', '').replace('−', '-')


def value(fn, x):
    x = Q(str(x))
    def poly(cs):
        return sum(Q(str(c)) * x ** i for i, c in enumerate(cs))
    return poly(fn['c']) if fn['f'] == 'poly' else poly(fn['num']) / poly(fn['den'])


def close(a, b):
    return math.isclose(float(a), float(b), rel_tol=1e-9, abs_tol=1e-8)


def graph_of(scene):
    require(len(scene['elements']) == 1, 'Expected one graph')
    g = scene['elements'][0]
    require(g['type'] == 'graph' and len(g['curves']) == 1, 'Expected one curve')
    require(len(g.get('axisNames', [])) == 2, 'Name both quantities')
    require(not scene.get('note') and not scene.get('title'), 'Do not name the answer in the scene')
    return g


def check_figure(public, expected, expected_xs):
    e = public['figure']['scene']['elements'][0]
    if e['type'] == 'graph':
        g = graph_of(public['figure']['scene'])
        fn = g['curves'][0]['fn']
        for x in expected_xs:
            require(close(value(fn, x), expected(x)), f'Graph disagrees with the rule at {x}')
        return
    if e['type'] == 'table':
        rows = [(r['label'], r['cells'][0]) for r in e['rows']]
    else:
        require(e['type'] == 'lineTable', 'Expected a table')
        rows = e['rows'][1:]
    require([Q(plain(str(x))) for x, _ in rows] == expected_xs, 'Wrong table inputs')
    for x, y in rows:
        exact = expected(Q(plain(str(x))))
        # Quantize independently, half away from zero, to the stated hundredth.
        rounded = (1 if exact >= 0 else -1) * ((abs(exact) * 100 + Q(1, 2)).numerator // (abs(exact) * 100 + Q(1, 2)).denominator)
        require(Q(plain(str(y))) == Q(rounded, 100), f'Wrong table value at {x}: {y}')
    require('rounded to the nearest hundredth' in public['prompt'], 'State table rounding')


def unique_answer(public, truths):
    options = public['response']['options']
    require(len(options) == 4 and len({o['id'] for o in options}) == 4, 'Four option ids required')
    require(len({o['label'] for o in options}) == 4, 'Distinct choice descriptions required')
    matches = [o['id'] for o, truth in zip(options, truths) if truth]
    require(len(matches) == 1, f'Expected one true option, got {matches}')
    return matches[0]


def review(problem, solve):
    answer = solve(problem['public'])
    require(answer == problem['answer'], 'Wrong keyed option')
    options = problem['public']['response']['options']
    require(set(problem['choiceFeedback']) == {o['id'] for o in options if o['id'] != answer}, 'Every distractor needs feedback')
    require(problem['hint'] and len(problem['explanation']) >= 2, 'Teaching support required')
    return answer


def run_cases(solve, review_problem, self_test):
    import sys
    if sys.argv[1:] == ['--cases']:
        cases = json.loads(sys.stdin.readline())
        for problem in cases:
            review_problem(problem)
        print(json.dumps({'checked': len(cases)}))
    else:
        print(self_test())
