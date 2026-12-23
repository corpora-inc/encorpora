"""Independent oracle for trig-inequality-intervals.

Only the public payload is read. The inequalities (or the model and its
level) are parsed from the prompt and every interval sentence from the
options. The solution set is found numerically: each condition's boundary
points are located by scanning its two sides over the stated window and
bisecting every sign change, the window is cut at those points, and the
conditions are tested at every cut and in the middle of every piece. This
is not the generator's route, which places arcs from the special angle of
each boundary and never evaluates a sine or cosine.

An option is right when all its ends are boundary points and it agrees
with the conditions at every cut and in every piece. Exactly one option
may be right. For two conditions the answer must be one unbroken interval
and neither condition alone may give it.
"""
import math
import re
from fractions import Fraction

SUPPORTED = frozenset({'trig-inequality-intervals'})
REVIEW_RETURNS_ANSWER = True
TOL = 1e-9


def require(cond, message):
    if not cond:
        raise ValueError(message)


# ------------------------------------------------------------ reading

VALUES = {
    '0': 0.0,
    '1': 1.0,
    '\\sqrt{2}': math.sqrt(2),
    '\\sqrt{3}': math.sqrt(3),
    '\\frac{1}{2}': 0.5,
    '\\frac{\\sqrt{2}}{2}': math.sqrt(2) / 2,
    '\\frac{\\sqrt{3}}{2}': math.sqrt(3) / 2,
}
OPS = {'>': '>', '<': '<', '\\ge': '>=', '\\le': '<='}


def value(text):
    text = text.strip()
    sign = -1.0 if text.startswith('-') else 1.0
    body = text[1:] if text.startswith('-') else text
    require(body in VALUES, f'Unreadable value {text!r}')
    return sign * VALUES[body]


def pi_multiple(text):
    """0, \\pi, 2\\pi, -\\pi, \\frac{5\\pi}{6}, -\\frac{\\pi}{4} as a Fraction of pi."""
    text = text.strip()
    if text == '0':
        return Fraction(0)
    m = re.fullmatch(r'(-?)(\d*)\\pi', text)
    if m:
        v = Fraction(int(m[2]) if m[2] else 1)
        return -v if m[1] else v
    m = re.fullmatch(r'(-?)\\frac\{(\d*)\\pi\}\{(\d+)\}', text)
    require(m is not None, f'Not a multiple of pi: {text!r}')
    v = Fraction(int(m[2]) if m[2] else 1, int(m[3]))
    return -v if m[1] else v


def holds(difference, op):
    """A condition from the difference of its two sides."""
    if abs(difference) < TOL:
        return op in ('>=', '<=')
    return difference > 0 if op in ('>', '>=') else difference < 0


def roots(g, lo, hi):
    """Every x in [lo, hi] with g(x) = 0: scan and bisect."""
    n = 9973  # prime, so no scan point lands on a special angle
    out = []
    prev_x, prev_v = lo, g(lo)
    for i in range(1, n + 1):
        x = lo + (hi - lo) * i / n
        v = g(x)
        if abs(prev_v) < 1e-13:
            out.append(prev_x)
        elif abs(v) >= 1e-13 and prev_v * v < 0:
            a, b, fa = prev_x, x, prev_v
            for _ in range(200):
                mid = (a + b) / 2
                fm = g(mid)
                if fa * fm <= 0:
                    b = mid
                else:
                    a, fa = mid, fm
            out.append((a + b) / 2)
        prev_x, prev_v = x, v
    if abs(prev_v) < 1e-13:
        out.append(prev_x)
    return out


class Task:
    """Conditions g(x) op 0 on a window [lo, hi] with stated ends."""

    def __init__(self, conditions, lo, hi, lo_in, hi_in, name):
        self.conditions = conditions
        self.lo, self.hi, self.lo_in, self.hi_in = lo, hi, lo_in, hi_in
        self.name = name
        cuts = [lo, hi]
        for g, _ in conditions:
            cuts += roots(g, lo, hi)
        cuts.sort()
        self.cuts = []
        for x in cuts:
            if not self.cuts or x - self.cuts[-1] > TOL:
                self.cuts.append(x)
        self.probes = list(self.cuts) + [(a + b) / 2 for a, b in zip(self.cuts, self.cuts[1:])]

    def in_window(self, x):
        if abs(x - self.lo) < TOL:
            return self.lo_in
        if abs(x - self.hi) < TOL:
            return self.hi_in
        return self.lo < x < self.hi

    def truth(self, x, only=None):
        if not self.in_window(x):
            return False
        chosen = self.conditions if only is None else [self.conditions[only]]
        return all(holds(g(x), op) for g, op in chosen)

    def pattern(self, only=None):
        return [self.truth(x, only) for x in self.probes]


def pieces(label, name, end):
    """An option's intervals: (lo, lo_closed, hi, hi_closed) in order."""
    out = []
    for part in label.split(' or '):
        m = re.fullmatch(r'\$(.+?)(<|\\le )' + re.escape(name) + r'(<|\\le )(.+?)\$', part)
        require(m is not None, f'Unreadable interval {part!r}')
        lo, hi = end(m[1]), end(m[4])
        require(lo < hi, f'Interval ends out of order in {part!r}')
        out.append((lo, m[2] != '<', hi, m[3] != '<'))
    require(all(a[2] <= b[0] for a, b in zip(out, out[1:])), 'Intervals overlap or are out of order')
    return out


def member(parts, x):
    for lo, lo_closed, hi, hi_closed in parts:
        if abs(x - lo) < TOL:
            if lo_closed:
                return True
        elif abs(x - hi) < TOL:
            if hi_closed:
                return True
        elif lo < x < hi:
            return True
    return False


def options(public):
    response = public['response']
    require(response['kind'] == 'choice', 'Expected a single choice')
    opts = response['options']
    require(len(opts) == 4 and len({o['id'] for o in opts}) == 4 and len({o['label'] for o in opts}) == 4,
            'Expected four distinct options')
    return opts


def check_figure(public):
    """A figure, when present, is the bare unit circle: nothing is shaded."""
    figure = public.get('figure')
    if figure is None:
        return
    require(figure['kind'] == 'scene', 'Expected a scene')
    elements = figure['scene']['elements']
    circles = [e for e in elements if e.get('type') == 'circle']
    require(len(circles) == 1 and circles[0]['center'] == [0, 0] and circles[0]['r'] == 1, 'Expected one unit circle')
    require(not [e for e in elements if e.get('type') in ('arc', 'polyline', 'polygon', 'path')],
            'The circle must carry no arc or shading')
    points = [e for e in elements if e.get('type') == 'point']
    require(all(p['at'] == [1, 0] for p in points), 'Only the point (1, 0) may be marked')


# ------------------------------------------------------------ the tasks

CONDITION = re.compile(r'\$(2?)\\(sin|cos)\\theta(>|<|\\ge |\\le )(.+?)\$')
WINDOWS = {
    '0\\le\\theta<2\\pi': (0.0, 2 * math.pi, True, False),
    '-\\pi<\\theta\\le\\pi': (-math.pi, math.pi, False, True),
}
COMPARE = {'greater than': '>', 'less than': '<', 'at least': '>=', 'at most': '<='}


def angle_condition(match):
    scale = 2.0 if match[1] else 1.0
    fn = math.sin if match[2] == 'sin' else math.cos
    v = value(match[4])
    require(abs(v / scale) < 1, 'The boundary value must be strictly between -1 and 1')
    return (lambda x: scale * fn(x) - v), OPS[match[3].strip()]


def read_task(public):
    prompt = public['prompt']
    m = re.fullmatch(r'Find all values of \$\\theta\$, with \$(.+?)\$, for which (.+)\.', prompt)
    if m:
        require(m[1] in WINDOWS, f'Unknown window {m[1]!r}')
        lo, hi, lo_in, hi_in = WINDOWS[m[1]]
        texts = m[2].split(' and ')
        require(len(texts) in (1, 2), 'One or two conditions')
        found = [CONDITION.fullmatch(t) for t in texts]
        require(all(found), f'Unreadable condition in {m[2]!r}')
        if len(found) == 2:
            require({f[2] for f in found} == {'sin', 'cos'}, 'Two conditions: one cosine, one sine')
        task = Task([angle_condition(f) for f in found], lo, hi, lo_in, hi_in, '\\theta')
        task.end = lambda text: float(pi_multiple(text)) * math.pi
        return task
    m = re.search(r'is modeled by \$(\w)\(t\)=(?:(\d+)([+-]))?(\d+)\\(sin|cos)\\left\(\\frac\{\\pi\}\{(\d+)\}t\\right\)\$'
                  r' for \$0\\le t\\le (\d+)\$', prompt)
    require(m is not None, 'Unreadable prompt')
    D = int(m[2]) if m[2] else 0
    A = int(m[4]) * (-1 if m[3] == '-' else 1)
    fn = math.sin if m[5] == 'sin' else math.cos
    half, P = int(m[6]), int(m[7])
    require(P == 2 * half, 'The domain must be exactly one period')
    q = re.search(r'For which times \$t\$ is (.+?) (greater than|less than|at least|at most) (−?\d+) (feet|meters|centimeters|°C)\?$', prompt)
    require(q is not None, 'Missing the question')
    k = int(q[3].replace('−', '-'))
    require(abs(k - D) < abs(A), 'The level must be strictly inside the range')
    task = Task([(lambda t: D + A * fn(math.pi * t / half) - k, COMPARE[q[2]])], 0.0, float(P), True, True, 't')

    def whole(text):
        require(re.fullmatch(r'\d+', text.strip()) is not None, f'Not a whole time: {text!r}')
        return float(text)
    task.end = whole
    return task


def solve(public):
    require(public['templateId'] in SUPPORTED, 'Unexpected template')
    task = read_task(public)
    check_figure(public)
    want = task.pattern()
    require(any(want) and not all(want), 'The answer must be a proper part of the window')
    good = []
    for option in options(public):
        parts = pieces(option['label'], task.name, task.end)
        ends = [x for p in parts for x in (p[0], p[2])]
        require(all(task.lo - TOL <= x <= task.hi + TOL for x in ends), 'An option leaves the window')
        on_cuts = all(any(abs(x - c) < TOL for c in task.cuts) for x in ends)
        if on_cuts and [member(parts, x) for x in task.probes] == want:
            good.append((option['id'], parts))
    require(len(good) == 1, f'Expected exactly one right option, found {len(good)}')
    answer, parts = good[0]
    if len(task.conditions) == 2:
        require(len(parts) == 1, 'Two conditions: the answer must be one unbroken interval')
        # Compare inside the pieces only: a set that differs from the answer
        # at single boundary points is still that condition's own arc.
        inner = slice(len(task.cuts), None)
        for i in (0, 1):
            require(task.pattern(i)[inner] != want[inner], 'One condition alone already gives the answer')
    return answer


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
    # cos < 0 on (pi/2, 3pi/2); 2 sin >= 1 on [pi/6, 5pi/6]; both on (pi/2, 5pi/6].
    two = {'templateId': 'trig-inequality-intervals',
           'prompt': 'Find all values of $\\theta$, with $0\\le\\theta<2\\pi$, for which $\\cos\\theta<0$ and $2\\sin\\theta\\ge 1$.',
           'response': _choice(['$\\frac{\\pi}{2}<\\theta<\\frac{3\\pi}{2}$',
                                '$\\frac{\\pi}{6}\\le \\theta\\le \\frac{5\\pi}{6}$',
                                '$\\frac{\\pi}{2}<\\theta\\le \\frac{5\\pi}{6}$',
                                '$\\frac{\\pi}{6}\\le \\theta<\\frac{3\\pi}{2}$'])}
    require(solve(two) == 'option-c', 'Overlap of two arcs')
    closed_end = copy.deepcopy(two)
    closed_end['response']['options'][2]['label'] = '$\\frac{\\pi}{2}\\le \\theta\\le \\frac{5\\pi}{6}$'
    _must_fail(closed_end)  # cos(pi/2) = 0 is not less than 0
    twice = copy.deepcopy(two)
    twice['response']['options'][0]['label'] = '$\\frac{\\pi}{2}<\\theta\\le \\frac{5\\pi}{6}$'
    _must_fail(twice)
    contained = copy.deepcopy(two)
    contained['prompt'] = contained['prompt'].replace('\\cos\\theta<0', '\\cos\\theta<\\frac{\\sqrt{3}}{2}')
    contained['response']['options'][2]['label'] = '$\\frac{\\pi}{6}<\\theta\\le \\frac{5\\pi}{6}$'
    _must_fail(contained)  # the overlap is the sine condition's arc less one end point
    shaded = copy.deepcopy(two)
    shaded['figure'] = {'kind': 'scene', 'scene': {'elements': [
        {'type': 'circle', 'center': [0, 0], 'r': 1}, {'type': 'arc', 'center': [0, 0], 'r': 1, 'from': 90, 'to': 150}]}}
    _must_fail(shaded)
    bare = copy.deepcopy(two)
    bare['figure'] = {'kind': 'scene', 'scene': {'elements': [
        {'type': 'circle', 'center': [0, 0], 'r': 1}, {'type': 'point', 'at': [1, 0]}]}}
    require(solve(bare) == 'option-c', 'A bare circle is allowed')
    # One condition on the centered window: cos >= -1/2 on [-2pi/3, 2pi/3].
    one = {'templateId': 'trig-inequality-intervals',
           'prompt': 'Find all values of $\\theta$, with $-\\pi<\\theta\\le\\pi$, for which $2\\cos\\theta\\ge -1$.',
           'response': _choice(['$-\\frac{2\\pi}{3}<\\theta<\\frac{2\\pi}{3}$',
                                '$-\\frac{2\\pi}{3}\\le \\theta\\le \\frac{2\\pi}{3}$',
                                '$-\\pi<\\theta\\le -\\frac{2\\pi}{3}$ or $\\frac{2\\pi}{3}\\le \\theta\\le \\pi$',
                                '$-\\frac{\\pi}{3}\\le \\theta\\le \\frac{\\pi}{3}$'])}
    require(solve(one) == 'option-b', 'One cosine condition')
    # sin < -1/2 passes through the end of neither window; cos > 1/2 breaks on 0..2pi.
    broken = {'templateId': 'trig-inequality-intervals',
              'prompt': 'Find all values of $\\theta$, with $0\\le\\theta<2\\pi$, for which $\\cos\\theta>\\frac{1}{2}$.',
              'response': _choice(['$\\frac{\\pi}{3}<\\theta<\\frac{5\\pi}{3}$',
                                   '$0\\le \\theta<\\frac{\\pi}{3}$ or $\\frac{5\\pi}{3}<\\theta<2\\pi$',
                                   '$0\\le \\theta<\\frac{\\pi}{6}$ or $\\frac{11\\pi}{6}<\\theta<2\\pi$',
                                   '$\\frac{\\pi}{6}<\\theta<\\frac{5\\pi}{6}$'])}
    require(solve(broken) == 'option-b', 'Two pieces at the ends of the window')
    past_end = copy.deepcopy(broken)
    past_end['response']['options'][1]['label'] = '$0\\le \\theta<\\frac{\\pi}{3}$ or $\\frac{5\\pi}{3}<\\theta\\le 2\\pi$'
    _must_fail(past_end)  # 2pi is not in the window
    # A model: 9 + 4cos(pi t/6) > 11 when cos > 1/2: 0 <= t < 2 or 10 < t <= 12.
    tide = {'templateId': 'trig-inequality-intervals',
            'prompt': 'The depth of the water at a pier, in feet, $t$ hours after a high tide is modeled by '
                      '$d(t)=9+4\\cos\\left(\\frac{\\pi}{6}t\\right)$ for $0\\le t\\le 12$. '
                      'For which times $t$ is the depth greater than 11 feet?',
            'response': _choice(['$2<t<10$', '$0\\le t<1$ or $11<t\\le 12$', '$0\\le t\\le 2$ or $10\\le t\\le 12$',
                                 '$0\\le t<2$ or $10<t\\le 12$'])}
    require(solve(tide) == 'option-d', 'Model above a level')
    wheel = copy.deepcopy(tide)
    wheel['prompt'] = ('A rider gets on a Ferris wheel at its lowest point. The rider\'s height above the ground, in meters, '
                       '$t$ seconds later is modeled by $h(t)=14-12\\cos\\left(\\frac{\\pi}{18}t\\right)$ for $0\\le t\\le 36$, '
                       'which is one full turn. For which times $t$ is the rider\'s height at most 8 meters?')
    wheel['response'] = _choice(['$0\\le t\\le 6$ or $30\\le t\\le 36$', '$6\\le t\\le 30$', '$0\\le t<6$ or $30<t\\le 36$',
                                 '$0\\le t\\le 12$ or $24\\le t\\le 36$'])
    require(solve(wheel) == 'option-a', 'Negative cosine model')
    half_period = copy.deepcopy(tide)
    half_period['prompt'] = half_period['prompt'].replace('0\\le t\\le 12', '0\\le t\\le 6')
    _must_fail(half_period)
    return 12


if __name__ == '__main__':
    print(self_test())
