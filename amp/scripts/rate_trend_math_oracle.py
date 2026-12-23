"""Independent checker for rate-trend-intervals.

Only the public payload is read. For a graph, the drawn cubic pieces are
taken from the figure, checked to join into one smooth curve over the stated
window, and differentiated: the signs of the first and second derivatives are
sampled at thousands of inputs, and each option is judged by whether its
intervals are exactly the inputs where the asked behavior holds. A time where
the rate's trend changes is found by bisecting a sign change of the second
derivative. For a wave model, the formula is parsed from the prompt and its
first and second differences at the input give the behavior. The generator
builds its curves from chosen high, low and bend points and reads a wave by
its quarter cycle, so no formula is shared. Exactly one option may be right.
"""
import math
import re
from fractions import Fraction

SUPPORTED = frozenset({'rate-trend-intervals'})
REVIEW_RETURNS_ANSWER = True

SIGNED = ('Rate means the signed rate of change, so a rate that goes from '
          '$-2$ to $-5$ is decreasing.')
NUM = r'\d+(?:\.\d+)?'
SAMPLES = 4800


def require(cond, message):
    if not cond:
        raise ValueError(message)


def only(found, what):
    require(len(found) == 1, f'Expected exactly one right {what}, found {len(found)}')
    return found[0]


def options(public):
    response = public['response']
    require(response['kind'] == 'choice', 'Expected a single choice')
    opts = response['options']
    require(len(opts) == 4 and len({o['id'] for o in opts}) == 4
            and len({o['label'] for o in opts}) == 4, 'Expected four distinct options')
    return opts


# ------------------------------------------------------------ the graph

class Curve:
    """The figure's cubic pieces as one function on [0, T]."""

    def __init__(self, public, T):
        figure = public.get('figure')
        require(figure and figure['kind'] == 'scene', 'Expected a graph')
        graphs = [e for e in figure['scene']['elements'] if e.get('type') == 'graph']
        require(len(graphs) == 1, 'Expected one coordinate plane')
        graph = graphs[0]
        require([float(v) for v in graph['x']] == [0.0, float(T)], 'The window differs from the stated times')
        pieces = []
        for curve in graph.get('curves', []):
            fn = curve['fn']
            require(fn['f'] == 'poly' and 1 <= len(fn['c']) <= 4, 'Expected cubic pieces')
            require('domain' in curve, 'Every piece needs its interval')
            lo, hi = (float(v) for v in curve['domain'])
            require(lo < hi, 'A piece runs left to right')
            pieces.append((lo, hi, [float(c) for c in fn['c']] + [0.0] * (4 - len(fn['c']))))
        require(len(pieces) >= 2, 'Expected a curve in pieces')
        pieces.sort()
        require(pieces[0][0] == 0.0 and pieces[-1][1] == float(T), 'The curve does not span the window')
        self.T = float(T)
        self.pieces = pieces
        self.y = [float(v) for v in graph['y']]
        height = self.y[1] - self.y[0]
        for (a_lo, a_hi, a), (b_lo, b_hi, b) in zip(pieces, pieces[1:]):
            require(a_hi == b_lo, 'Pieces leave a gap or overlap')
            require(abs(self.poly(a, a_hi) - self.poly(b, a_hi)) < 1e-6 * height, 'The curve jumps')
            require(abs(self.poly(a, a_hi, 1) - self.poly(b, a_hi, 1)) < 1e-6 * height / self.T * 100,
                    'The curve has a corner')
        for i in range(SAMPLES + 1):
            t = self.T * i / SAMPLES
            v = self.value(t)
            require(self.y[0] - 1e-9 <= v <= self.y[1] + 1e-9, 'The curve leaves the window')

    @staticmethod
    def poly(c, t, order=0):
        if order == 0:
            return c[0] + t * (c[1] + t * (c[2] + t * c[3]))
        if order == 1:
            return c[1] + t * (2 * c[2] + t * 3 * c[3])
        return 2 * c[2] + 6 * c[3] * t

    def piece(self, t):
        for lo, hi, c in self.pieces:
            if lo <= t <= hi:
                return c
        raise ValueError(f'{t} is outside the curve')

    def value(self, t, order=0):
        return self.poly(self.piece(t), t, order)

    def samples(self):
        """Inputs clear of every grid line, with the signs of slope and bend."""
        out = []
        for i in range(SAMPLES):
            t = self.T * (i + 0.37) / SAMPLES
            slope, bend = self.value(t, 1), self.value(t, 2)
            require(slope != 0 and bend != 0, 'A derivative vanishes at a sample')
            out.append((t, slope > 0, bend > 0))
        return out

    def trend_changes(self):
        """(time, trend before) at each sign change of the second derivative."""
        found = []
        points = self.samples()
        for (a, _, up_a), (b, _, up_b) in zip(points, points[1:]):
            if up_a == up_b:
                continue
            lo, hi = a, b
            for _ in range(80):
                mid = (lo + hi) / 2
                if (self.value(mid, 2) > 0) == up_a:
                    lo = mid
                else:
                    hi = mid
            root = (lo + hi) / 2
            require(abs(self.value(root, 2)) < 1e-6 * (self.y[1] - self.y[0]),
                    'The bending changes by a jump, not through zero')
            found.append((root, 'increasing' if up_a else 'decreasing'))
        return found


def read_spans(label, T):
    require(re.fullmatch(r'\$\d+<t<\d+\$(?:(?:, | and )\$\d+<t<\d+\$)*', label) is not None,
            f'Unreadable intervals {label!r}')
    spans = [(int(a), int(b)) for a, b in re.findall(r'\$(\d+)<t<(\d+)\$', label)]
    last = 0
    for a, b in spans:
        require(last <= a < b <= T, 'Intervals must be in order inside the window')
        last = b
    return spans


def solve_graph(public, m):
    T = int(m['T'])
    curve = Curve(public, T)
    opts = options(public)
    if m['value'] is not None:
        rising = m['value'] == 'increasing'
        rate_up = m['rate'] == 'increasing'
        points = curve.samples()
        truth = [(up == rising and bend == rate_up) for _, up, bend in points]
        require(any(truth), 'The asked behavior never happens on the graph')
        good = []
        for o in opts:
            spans = read_spans(o['label'], T)
            inside = [any(a < t < b for a, b in spans) for t, _, _ in points]
            if inside == truth:
                good.append(o['id'])
        return only(good, 'set of intervals')
    require(m['before'] != m['after'], 'A change needs two different trends')
    changes = curve.trend_changes()
    asked = [t for t, before in changes if before == m['before']]
    require(len(asked) == 1, 'The asked change must happen exactly once')
    good = []
    for o in opts:
        time = re.fullmatch(r'\$t=(\d+)\$', o['label'])
        require(time is not None, f'Unreadable time {o["label"]!r}')
        require(0 < int(time[1]) < T, 'A time outside the window')
        if abs(int(time[1]) - asked[0]) < 1e-6 * T:
            good.append(o['id'])
    return only(good, 'time')


# ------------------------------------------------------------- the wave

BEHAVIORS = {
    'Increasing at an increasing rate': (True, True),
    'Increasing at a decreasing rate': (True, False),
    'Decreasing at an increasing rate': (False, True),
    'Decreasing at a decreasing rate': (False, False),
}


def solve_wave(public, m):
    require('figure' not in public, 'A wave item shows no graph')
    require(m['name'] == m['asked'], 'The question names another function')
    A, D = float(Fraction(m['A'])), float(Fraction(m['D']))
    B = Fraction(int(m['n']) if m['n'] else 1, int(m['d']))
    period = 2 / B
    require(A > 0 and period in (12, 24, 60, 365), 'Unexpected wave')
    h, t = int(m['h']), int(m['t'])
    trig = math.cos if m['f'] == 'cos' else math.sin
    f = lambda x: A * trig(float(B) * math.pi * (x - h)) + D
    e = float(period) * 1e-4
    slope = (f(t + e) - f(t - e)) / (2 * e)
    bend = (f(t + e) - 2 * f(t) + f(t - e)) / (e * e)
    w = float(B) * math.pi
    # At least a twelfth of a period from every maximum, minimum and
    # midline crossing: the sine and cosine of the angle are at least 1/2.
    require(abs(slope) >= 0.49 * A * w, 'The input is too near a maximum or minimum')
    require(abs(bend) >= 0.49 * A * w * w, 'The input is too near a midline crossing')
    opts = options(public)
    require({o['label'] for o in opts} == set(BEHAVIORS), 'Expected the four descriptions')
    return only([o['id'] for o in opts if BEHAVIORS[o['label']] == (slope > 0, bend > 0)], 'description')


GRAPH = re.compile(
    r'The graph shows .+ for \$0\\le t\\le (?P<T>\d+)\$, where \$t\$ is the time in [^.$]+\. '
    + re.escape(SIGNED)
    + r' (?:On which intervals is .+ (?P<value>increasing|decreasing) at an? (?P<rate>increasing|decreasing) rate\?'
    r'|At what time does the rate of change of .+ change from (?P<before>increasing|decreasing) to (?P<after>increasing|decreasing)\?)')
WAVE = re.compile(
    r'.+ \$t\$ \w+ [^$]+ is modeled by \$(?P<name>[A-Za-z])\(t\)=(?P<A>' + NUM + r')\\(?P<f>cos|sin)'
    r'\\left\(\\frac\{(?P<n>\d*)\\pi\}\{(?P<d>\d+)\}\(t-(?P<h>\d+)\)\\right\)\+(?P<D>' + NUM + r')\$, '
    r'with the angle in radians\. ' + re.escape(SIGNED)
    + r' Which describes \$(?P<asked>[A-Za-z])\$ at \$t=(?P<t>\d+)\$\?')


def solve(public):
    require(public['templateId'] in SUPPORTED, 'Unexpected template')
    prompt = public['prompt']
    graph = GRAPH.fullmatch(prompt)
    if graph:
        return solve_graph(public, graph.groupdict())
    wave = WAVE.fullmatch(prompt)
    require(wave is not None, 'Unreadable prompt')
    return solve_wave(public, wave.groupdict())


def review_problem(problem):
    return solve(problem['public'])


# -------------------------------------------------------------- tests

def _choice(labels):
    return {'kind': 'choice', 'options': [{'id': f'option-{"abcd"[i]}', 'label': x} for i, x in enumerate(labels)]}


def _must_fail(public):
    try:
        solve(public)
    except ValueError:
        return
    raise AssertionError('Accepted a corrupted fixture')


def self_test():
    import copy
    # Flat at 0, a high point at 8, a low point at 16, bends at 4, 12, 20.
    figure = {'kind': 'scene', 'scene': {'v': 1, 'elements': [{
        'type': 'graph', 'x': [0, 24], 'y': [0, 10], 'curves': [
            {'fn': {'f': 'poly', 'c': [2, 0, 0.28125, -0.0234375]}, 'domain': [0, 8]},
            {'fn': {'f': 'poly', 'c': [-22, 9, -0.84375, 0.0234375]}, 'domain': [8, 16]},
            {'fn': {'f': 'poly', 'c': [170, -27, 1.40625, -0.0234375]}, 'domain': [16, 24]}]}]}}
    setting = ('The graph shows the depth of water in a reservoir, in meters, for $0\\le t\\le 24$, '
               'where $t$ is the time in months after a study began. ' + SIGNED)
    intervals = {'templateId': 'rate-trend-intervals', 'figure': figure,
                 'prompt': setting + ' On which intervals is the depth increasing at a decreasing rate?',
                 'response': _choice(['$0<t<8$ and $16<t<24$', '$4<t<8$ and $20<t<24$',
                                      '$4<t<12$ and $20<t<24$', '$0<t<4$ and $16<t<20$'])}
    require(solve(intervals) == 'option-b', 'Rising and bending downward')
    falling = copy.deepcopy(intervals)
    falling['prompt'] = setting + ' On which intervals is the depth decreasing at a decreasing rate?'
    falling['response'] = _choice(['$8<t<16$', '$12<t<16$', '$4<t<12$ and $20<t<24$', '$8<t<12$'])
    require(solve(falling) == 'option-d', 'A fall that steepens has a decreasing rate')
    two_right = copy.deepcopy(intervals)
    two_right['response']['options'][0]['label'] = '$4<t<8$, $20<t<24$'
    _must_fail(two_right)
    none_right = copy.deepcopy(intervals)
    none_right['response']['options'][1]['label'] = '$4<t<8$'
    _must_fail(none_right)
    corner = copy.deepcopy(intervals)
    corner['figure']['scene']['elements'][0]['curves'][1]['fn']['c'][1] = 9.5
    _must_fail(corner)
    window = copy.deepcopy(intervals)
    window['figure']['scene']['elements'][0]['x'] = [0, 30]
    _must_fail(window)
    change = copy.deepcopy(intervals)
    change['prompt'] = setting + ' At what time does the rate of change of the depth change from decreasing to increasing?'
    change['response'] = _choice(['$t=4$', '$t=8$', '$t=12$', '$t=16$'])
    require(solve(change) == 'option-c', 'The bending changes from downward to upward once')
    twice = copy.deepcopy(change)
    twice['prompt'] = setting + ' At what time does the rate of change of the depth change from increasing to decreasing?'
    _must_fail(twice)  # that change happens at 4 and at 20
    # A wave: the angle is -pi/3, before the maximum and above the midline.
    wave = {'templateId': 'rate-trend-intervals',
            'prompt': ('The temperature in a greenhouse, in degrees Celsius, $t$ hours after midnight is modeled by '
                       '$T(t)=8\\cos\\left(\\frac{\\pi}{12}(t-15)\\right)+21$, with the angle in radians. '
                       + SIGNED + ' Which describes $T$ at $t=11$?'),
            'response': _choice(list(BEHAVIORS))}
    require(solve(wave) == 'option-b', 'Before the maximum, above the midline')
    later = copy.deepcopy(wave)
    later['prompt'] = later['prompt'].replace('$t=11$', '$t=19$')
    require(solve(later) == 'option-d', 'After the maximum, above the midline')
    sine = copy.deepcopy(wave)
    sine['prompt'] = sine['prompt'].replace('\\cos', '\\sin')
    require(solve(sine) == 'option-a', 'A sine below its midline and rising')
    near = copy.deepcopy(wave)
    near['prompt'] = near['prompt'].replace('$t=11$', '$t=14$')
    _must_fail(near)
    repeated = copy.deepcopy(wave)
    repeated['response']['options'][0]['label'] = 'Increasing at a decreasing rate'
    _must_fail(repeated)
    return 13


if __name__ == '__main__':
    print(self_test())
