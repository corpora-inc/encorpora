"""Independent oracle for the function-concepts family.

Only the public payload is read: the prompt, the response and the figure.

invertible-from-graph: the curve is rebuilt from the figure's pieces and
scanned at thousands of inputs. It is one-to-one when the scan only rises or
only falls. Each choice is judged by what it claims about that curve: a pair
of marked points shares an output when the curve has one height at their two
inputs; "no two points have the same output" holds when the curve is
one-to-one. Exactly one choice of each gap may be right.
"""
import json
import re
from fractions import Fraction

SUPPORTED = frozenset({
    'invertible-from-graph',
})
REVIEW_RETURNS_ANSWER = True


def require(cond, message):
    if not cond:
        raise ValueError(message)


def only(found, what):
    require(len(found) == 1, f'Expected exactly one valid {what}, found {len(found)}')
    return found[0]


def key_text(key):
    return json.dumps(key, separators=(',', ':'))


def graph_of(public):
    figure = public.get('figure')
    require(figure and figure.get('kind') == 'scene', 'Expected a graph')
    graphs = [e for e in figure['scene']['elements'] if e.get('type') == 'graph']
    require(len(graphs) == 1, 'Expected one graph')
    return graphs[0]


# ------------------------------------------ invertible from a graph

INT = r'-?\d+'
NO_OUTPUT = 'no two points of the graph have the same output'
NO_INPUT = 'no two points of the graph have the same input'
CURVED = 'the graph is curved'
RULES = {
    'each output must come from only one input': True,
    'each input must have only one output': False,
    'the domain must be all real numbers': False,
    'the outputs must always increase': False,
}


class Pieces:
    """A curve drawn as polynomial pieces on touching intervals."""

    def __init__(self, graph):
        curves = graph.get('curves') or []
        require(curves, 'The graph has no curve')
        self.parts = []
        for curve in curves:
            fn = curve['fn']
            require(fn['f'] == 'poly' and 'domain' in curve, 'Each piece is a polynomial on an interval')
            lo, hi = curve['domain']
            require(lo < hi, 'A piece needs an interval')
            self.parts.append((lo, hi, list(fn['c'])))
        self.parts.sort(key=lambda part: part[0])
        for before, after in zip(self.parts, self.parts[1:]):
            require(before[1] == after[0], 'The pieces must touch')
            x = before[1]
            require(abs(self._at(before, x) - self._at(after, x)) < 1e-7, 'The curve jumps between pieces')
        self.lo, self.hi = self.parts[0][0], self.parts[-1][1]

    @staticmethod
    def _at(part, x):
        value = 0.0
        for c in reversed(part[2]):
            value = value * x + c
        return value

    def y(self, x):
        require(self.lo <= x <= self.hi, 'Input outside the graph')
        for part in self.parts:
            if x <= part[1]:
                return self._at(part, x)
        return self._at(self.parts[-1], x)

    def one_to_one(self, n=6000):
        """True when a fine scan only rises or only falls."""
        xs = sorted({self.lo + (self.hi - self.lo) * i / n for i in range(n + 1)}
                    | {p[0] for p in self.parts} | {self.hi})
        ys = [self.y(x) for x in xs]
        steps = [b - a for a, b in zip(ys, ys[1:])]
        return all(s > 1e-12 for s in steps) or all(s < -1e-12 for s in steps)


def solve_invertible(public):
    graph = graph_of(public)
    curve = Pieces(graph)
    points = graph.get('points') or []
    require([p.get('label') for p in points] == list('ABCDE'), 'Expected marked points A to E')
    marks = {}
    for p in points:
        require(float(p['x']).is_integer() and float(p['y']).is_integer(), 'Marked points sit on grid crossings')
        require(abs(curve.y(p['x']) - p['y']) < 1e-7, f'Point {p["label"]} is off the curve')
        marks[p['label']] = p['x']
    xs = [marks[name] for name in 'ABCDE']
    require(xs == sorted(set(xs)), 'Marked points run left to right')
    require(xs[0] == curve.lo and xs[-1] == curve.hi, 'The curve ends at A and E')
    m = re.search(r'for \$(' + INT + r')\\le x\\le (' + INT + r')\$', public['prompt'])
    require(m is not None, 'Missing the domain')
    require(int(m[1]) == curve.lo and int(m[2]) == curve.hi, 'The stated domain differs from the graph')
    # The window shows the whole curve.
    for x, y in ((p['x'], p['y']) for p in points):
        require(graph['x'][0] <= x <= graph['x'][1] and graph['y'][0] <= y <= graph['y'][1], 'A point is outside the window')

    injective = curve.one_to_one()
    response = public['response']
    require(response['kind'] == 'multi-part-choice' and response['layout'] == 'inline', 'Expected an inline sentence')
    blanks = {b['id']: b for b in response['blanks']}
    require(list(blanks) == ['does', 'evidence', 'rule'], 'Expected three gaps')
    text = ''.join(part.get('text', '□') for part in response['sentence'])
    require(text == '$f$ □ have an inverse function, because □. For a function to have an inverse function, □.',
            'Unexpected sentence')
    key = {}
    labels = [o['label'] for o in blanks['does']['options']]
    require(labels == ['does', 'does not'], 'Expected does and does not')
    key['does'] = blanks['does']['options'][0 if injective else 1]['id']

    good = []
    for o in blanks['evidence']['options']:
        label = o['label']
        pair = re.fullmatch(r'\$([A-E])\$ and \$([A-E])\$ have the same output', label)
        if pair:
            require(pair[1] != pair[2], 'A pair names two points')
            if abs(curve.y(marks[pair[1]]) - curve.y(marks[pair[2]])) < 1e-7:
                good.append(o['id'])
        elif label == NO_OUTPUT:
            if injective:
                good.append(o['id'])
        else:
            # True of every function, or beside the point: never the evidence.
            require(label in (NO_INPUT, CURVED), f'Unknown evidence {label!r}')
    key['evidence'] = only(good, 'piece of evidence')
    # A curve that is not one-to-one must show it at two marked points.
    require(injective or len(good) == 1, 'No marked pair shows the repeat')

    good = []
    for o in blanks['rule']['options']:
        require(o['label'] in RULES, f'Unknown rule {o["label"]!r}')
        if RULES[o['label']]:
            good.append(o['id'])
    key['rule'] = only(good, 'rule')
    return key_text(key)


# --------------------------------------------- rules read from the prompt

NUM = r'-?\d+(?:\.\d+)?'


def parse_poly(tex, var):
    """'0.02t^3-0.3t^2+1.8t+25' as {power: exact coefficient}."""
    require(bool(tex) and re.fullmatch(r'[0-9.^+\-' + var + r']+', tex) is not None, f'Unreadable polynomial {tex!r}')
    terms = re.findall(r'[+-]?[^+-]+', tex)
    require(''.join(terms) == tex, f'Unreadable polynomial {tex!r}')
    out = {}
    for term in terms:
        m = re.fullmatch(r'([+-]?)(\d+(?:\.\d+)?)?(?:(' + var + r')(?:\^(\d))?)?', term)
        require(m is not None and bool(m[2] or m[3]), f'Unreadable term {term!r}')
        coef = Fraction(m[2]) if m[2] else Fraction(1)
        power = int(m[4] or 1) if m[3] else 0
        require(power not in out, 'A power appears twice')
        out[power] = -coef if m[1] == '-' else coef
    return out


def parse_rule(tex, var):
    """A polynomial or one fraction of two: (numerator, denominator)."""
    m = re.fullmatch(r'\\frac\{([^{}]+)\}\{([^{}]+)\}', tex)
    if m:
        return parse_poly(m[1], var), parse_poly(m[2], var)
    return parse_poly(tex, var), {0: Fraction(1)}


def poly_at(poly, x):
    return sum((c * x ** p for p, c in poly.items()), Fraction(0))


def ascending(poly):
    return [float(poly.get(p, 0)) for p in range(max(poly) + 1)]


def same_numbers(a, b):
    return len(a) == len(b) and all(abs(x - y) < 1e-9 for x, y in zip(a, b))


def drawn_rule_matches(fn, num, den):
    """The figure's curve is the rule the prompt states."""
    if fn['f'] == 'poly':
        return den == {0: Fraction(1)} and same_numbers(fn['c'], ascending(num))
    return fn['f'] == 'rational' and same_numbers(fn['num'], ascending(num)) and same_numbers(fn['den'], ascending(den))


def grid(lo, hi, n):
    return [lo + (hi - lo) * Fraction(k, n) for k in range(n + 1)]


def roots_between(poly, lo, hi, n=2000):
    """Brackets (a, b) narrower than 1e-10 around each sign change of the
    polynomial on [lo, hi]. A zero exactly on a scan point is refused: its
    decimals would end in zeros, which the type never draws."""
    xs = grid(lo, hi, n)
    values = [poly_at(poly, x) for x in xs]
    require(all(v != 0 for v in values), 'A solution sits exactly on a scan point')
    found = []
    for a, b, va, vb in zip(xs, xs[1:], values, values[1:]):
        if (va > 0) == (vb > 0):
            continue
        while b - a > Fraction(1, 10 ** 10):
            mid = (a + b) / 2
            vm = poly_at(poly, mid)
            if vm == 0:
                a = b = mid
            elif (vm > 0) == (va > 0):
                a = mid
            else:
                b = mid
        found.append((a, b))
    return found


def thousandth(bracket):
    """The value to three decimals as typed, after checking that rounding
    and cutting off agree (fourth decimal 0 to 4) and that the third decimal
    is not 0."""
    lo, hi = bracket
    require(lo > 0 or hi < 0, 'A value too close to 0')
    sign = '-' if hi < 0 else ''
    lo, hi = sorted((abs(lo), abs(hi)))
    cut = int(lo * 1000)
    require(cut == int(hi * 1000), 'A value too close to a thousandth')
    require(int(lo * 10000) % 10 <= 4 and int(hi * 10000) % 10 <= 4, 'A fourth decimal of 5 or more')
    require(cut % 10 != 0, 'A third decimal of 0')
    return f'{sign}{cut // 1000}.{cut % 1000:03d}'


# --------------------------------------- how long between two outputs

def solve_duration(public):
    prompt = public['prompt']
    m = re.search(r'is modeled by \$([A-Za-z])\(t\)=(.+?)\$ for \$(' + NUM + r')\\le t\\le (' + NUM + r')\$', prompt)
    require(m is not None, 'Missing the model')
    num, den = parse_rule(m[2], 't')
    lo, hi = Fraction(m[3]), Fraction(m[4])
    require(lo < hi, 'An empty interval')
    ask = re.search(r'On this interval the (\w+) only (rises|falls)\. How many (\w+) does the \1 take to (rise|fall) '
                    r'from (' + NUM + r') ([^?]+?) to (' + NUM + r') ([^?]+)\?', prompt)
    require(ask is not None, 'Missing the question')
    require(ask[2] == ask[4] + 's' and ask[6] == ask[8], 'The question disagrees with itself')
    require('nearest thousandth' in prompt, 'Missing the rounding instruction')
    start, end = Fraction(ask[5]), Fraction(ask[7])

    # The model has one trend on the whole interval and no break in it.
    xs = grid(lo, hi, 2000)
    below = [poly_at(den, x) for x in xs]
    require(all(v > 0 for v in below) or all(v < 0 for v in below), 'The denominator reaches 0')
    values = [poly_at(num, x) / d for x, d in zip(xs, below)]
    steps = [b - a for a, b in zip(values, values[1:])]
    rising = all(s > 0 for s in steps)
    require(rising or all(s < 0 for s in steps), 'The model turns on the interval')
    require((ask[2] == 'rises') == rising, 'The stated trend is wrong')
    require((end > start) == rising and end != start, 'The two values are in the wrong order')

    times = []
    for level in (start, end):
        # num/den = level exactly where num − level·den = 0.
        equation = {p: num.get(p, 0) - level * den.get(p, 0) for p in set(num) | set(den)}
        times.append(only(roots_between(equation, lo, hi), f'time with the value {level}'))
    first, second = times
    thousandth(first)
    thousandth(second)
    answer = thousandth((second[0] - first[1], second[1] - first[0]))

    graph = graph_of(public)
    curves = graph.get('curves') or []
    require(len(curves) == 1 and drawn_rule_matches(curves[0]['fn'], num, den), 'The graph is not the stated model')
    require(same_numbers(curves[0].get('domain', []), [float(lo), float(hi)]), 'The graph is not on the stated interval')
    require(graph['x'][0] <= lo and hi <= graph['x'][1], 'The window cuts the interval')
    require(all(graph['y'][0] <= v <= graph['y'][1] for v in values[::40]), 'The window cuts the curve')
    require(public['response']['kind'] == 'number', 'Expected a number')
    return answer


SOLVERS = {
    'invertible-from-graph': solve_invertible,
    'model-output-duration': solve_duration,
}


def solve(public):
    template = public['templateId']
    require(template in SUPPORTED, 'Unexpected template')
    return SOLVERS[template](public)


def review_problem(problem):
    return solve(problem['public'])


# -------------------------------------------------------------- tests

def _must_fail(public):
    try:
        solve(public)
    except ValueError:
        return
    raise AssertionError('Accepted a corrupted fixture')


def _invertible_fixture(ys, evidence):
    """Straight pieces through (-4, ys[0]) … (4, ys[4])."""
    xs = [-4, -2, 0, 2, 4]
    curves = []
    for i in range(4):
        slope = (ys[i + 1] - ys[i]) / 2
        curves.append({'fn': {'f': 'poly', 'c': [ys[i] - slope * xs[i], slope]}, 'domain': [xs[i], xs[i + 1]]})
    letters = 'abcdef'
    return {
        'templateId': 'invertible-from-graph',
        'prompt': 'The graph shows $y=f(x)$ for $-4\\le x\\le 4$. Five points of the graph are marked, $A$ to $E$. '
                  'Does $f$ have an inverse function? Complete the sentence.',
        'figure': {'kind': 'scene', 'scene': {'v': 1, 'elements': [{
            'type': 'graph', 'x': [-5, 5], 'y': [-6, 7], 'curves': curves,
            'points': [{'x': x, 'y': y, 'label': name} for x, y, name in zip(xs, ys, 'ABCDE')]}]}},
        'response': {'kind': 'multi-part-choice', 'layout': 'inline', 'sentence': [
            {'text': '$f$ '}, {'blank': 'does'}, {'text': ' have an inverse function, because '}, {'blank': 'evidence'},
            {'text': '. For a function to have an inverse function, '}, {'blank': 'rule'}, {'text': '.'}],
            'blanks': [
                {'id': 'does', 'label': 'does or does not', 'options': [{'id': 'a', 'label': 'does'}, {'id': 'b', 'label': 'does not'}]},
                {'id': 'evidence', 'label': 'the evidence from the graph',
                 'options': [{'id': letters[i], 'label': label} for i, label in enumerate(evidence)]},
                {'id': 'rule', 'label': 'the rule for an inverse function', 'options': [
                    {'id': 'a', 'label': 'each input must have only one output'},
                    {'id': 'b', 'label': 'each output must come from only one input'},
                    {'id': 'c', 'label': 'the domain must be all real numbers'}]}]},
    }


def self_test():
    import copy
    pair = lambda a, b: f'${a}$ and ${b}$ have the same output'
    wave = _invertible_fixture([1, 4, 2, 1, 5], [pair('B', 'E'), NO_OUTPUT, pair('A', 'D'), NO_INPUT, pair('C', 'D'), CURVED])
    require(solve(wave) == '{"does":"b","evidence":"c","rule":"b"}', 'A and D share an output')
    rising = _invertible_fixture([-3, -2, 1, 2, 6], [pair('A', 'B'), NO_INPUT, pair('C', 'D'), NO_OUTPUT, pair('B', 'C'), CURVED])
    require(solve(rising) == '{"does":"a","evidence":"d","rule":"b"}', 'A rising graph has an inverse')
    step = _invertible_fixture([6, 3, 3, 1, 0], [pair('B', 'C'), NO_INPUT, pair('C', 'D'), NO_OUTPUT, pair('A', 'B'), CURVED])
    require(solve(step) == '{"does":"b","evidence":"a","rule":"b"}', 'A level part repeats an output')
    two_pairs = _invertible_fixture([1, 4, 1, 4, 5], [pair('A', 'C'), NO_OUTPUT, pair('B', 'D'), NO_INPUT, pair('C', 'D'), CURVED])
    _must_fail(two_pairs)  # two listed pairs are both right
    unmarked = _invertible_fixture([1, 4, 2, 0, 5], [pair('A', 'C'), NO_OUTPUT, pair('B', 'D'), NO_INPUT, pair('C', 'D'), CURVED])
    _must_fail(unmarked)  # the curve repeats heights, but no listed pair shows it
    off = copy.deepcopy(rising)
    off['figure']['scene']['elements'][0]['points'][2]['y'] = 2
    _must_fail(off)  # a marked point off the curve
    domain = copy.deepcopy(rising)
    domain['prompt'] = domain['prompt'].replace('-4\\le x\\le 4', '-4\\le x\\le 5')
    _must_fail(domain)
    two_rules = copy.deepcopy(rising)
    two_rules['response']['blanks'][2]['options'][0]['label'] = 'each output must come from only one input'
    _must_fail(two_rules)
    return 8 + _duration_self_test()


def _duration_fixture(name, rule, fn, lo, hi, window, noun, verb, start, end, unit):
    return {
        'templateId': 'model-output-duration',
        'prompt': f'A quantity, $t$ hours after a start is modeled by ${name}(t)={rule}$ for ${lo}\\le t\\le {hi}$. '
                  f'On this interval the {noun} only {verb}s. How many hours does the {noun} take to {verb} '
                  f'from {start} {unit} to {end} {unit}? Use a graphing calculator and keep its full values until '
                  'the last step. Round your answer to the nearest thousandth.',
        'figure': {'kind': 'scene', 'scene': {'v': 1, 'elements': [{
            'type': 'graph', 'x': [lo, hi], 'y': window, 'curves': [{'fn': fn, 'domain': [lo, hi]}]}]}},
        'response': {'kind': 'number', 'label': 'Time in hours, to the nearest thousandth'},
    }


def _duration_self_test():
    import copy

    def fails(public):
        try:
            solve_duration(public)
        except ValueError:
            return
        raise AssertionError('Accepted a corrupted fixture')

    # t² + 1 = 3 at √2 = 1.41421…, = 9 at √8 = 2.82842…; apart 1.41421….
    square = _duration_fixture('T', 't^2+1', {'f': 'poly', 'c': [1, 0, 1]}, 0, 5, [0, 30],
                               'temperature', 'rise', '3', '9', '°C')
    require(solve_duration(square) == '1.414', 'From √2 to √8')
    # 20t/(t² + 4) = 3.2 at 5.52617…, = 2.2 at 8.62726…; apart 3.10109….
    dose = _duration_fixture('C', '\\frac{20t}{t^2+4}', {'f': 'rational', 'num': [0, 20], 'den': [4, 0, 1]}, 2, 10, [0, 6],
                             'concentration', 'fall', '3.2', '2.2', 'milligrams per liter')
    require(solve_duration(dose) == '3.101', 'A falling quotient')
    backwards = copy.deepcopy(dose)
    backwards['prompt'] = backwards['prompt'].replace('from 3.2 milligrams per liter to 2.2', 'from 2.2 milligrams per liter to 3.2')
    fails(backwards)  # a falling model cannot go from 2.2 up to 3.2
    exact = copy.deepcopy(dose)
    exact['prompt'] = exact['prompt'].replace('from 3.2 ', 'from 4 ')
    fails(exact)  # the model is 4 exactly at t = 4: a third decimal of 0
    turning = copy.deepcopy(dose)
    turning['prompt'] = turning['prompt'].replace('2\\le t\\le 10', '1\\le t\\le 10')
    turning['figure']['scene']['elements'][0]['x'] = [1, 10]
    turning['figure']['scene']['elements'][0]['curves'][0]['domain'] = [1, 10]
    fails(turning)  # the quotient rises until t = 2
    other = copy.deepcopy(square)
    other['figure']['scene']['elements'][0]['curves'][0]['fn']['c'] = [2, 0, 1]
    fails(other)  # the graph shows another rule
    high = copy.deepcopy(square)
    high['prompt'] = high['prompt'].replace('to 9 °C', 'to 8 °C')
    fails(high)  # √7 = 2.6457…: a fourth decimal of 5 or more
    return 7


if __name__ == '__main__':
    print(self_test())
