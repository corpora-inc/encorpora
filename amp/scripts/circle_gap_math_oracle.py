"""Exact public-givens checks for circle task extensions, before legacy dispatch.

Circle equations are normalized by evaluating their polynomials, independently
of the generator's center/radius model. Radicals are compared by exact squares.
No private key, variant, hint or explanation supplies a mathematical given.
"""
import json
import re
import sys
from fractions import Fraction as F
from clause_variants_math_oracle import value, require


def clean(text):
    return text.replace('$', '').replace('−', '-').replace('{,}', '').replace(',', '')


def spans(text):
    return re.findall(r'\$([^$]+)\$', text)


def equation(text, parameter=F(0)):
    left, right = clean(text).split('=')
    def f(x, y):
        env = {'x': F(x), 'y': F(y), 't': parameter}
        return value(left, env) - value(right, env)
    constant = f(0, 0)
    ax = (f(1, 0) + f(-1, 0) - 2 * constant) / 2
    ay = (f(0, 1) + f(0, -1) - 2 * constant) / 2
    require(ax == ay and ax > 0, 'Circle has equal positive quadratic coefficients')
    bx, by = (f(1, 0) - f(-1, 0)) / 2, (f(0, 1) - f(0, -1)) / 2
    h, k = -bx / (2 * ax), -by / (2 * ax)
    R = h*h + k*k - constant/ax
    require(R > 0, 'Nondegenerate circle')
    for x, y in [(-2, 3), (2, -3), (4, 5)]:
        require(f(x, y) == ax*((x-h)**2 + (y-k)**2 - R), 'Equation is a circle polynomial')
    return h, k, R


def root_square(text):
    text = clean(text)
    if re.fullmatch(r'\d+(?:\.\d+)?', text):
        return F(text)**2
    denominator = F(1)
    if text.startswith('\\frac{'):
        match = re.fullmatch(r'\\frac\{(.*)\}\{(\d+)\}', text)
        require(match is not None, 'Exact positive radical quotient')
        text, denominator = match[1], F(match[2])
    match = re.fullmatch(r'(\d*)\\sqrt\{(\d+(?:\.\d+)?)\}', text)
    require(match is not None, f'Exact radical: {text}')
    return F(match[1] or 1)**2 * F(match[2]) / denominator**2


def handles(public):
    if public['templateId'] == 'mcas-circle-radius-distance' and 'Which drawn segment is a radius' in public['prompt']:
        return True
    if public['templateId'] == 'circle-angles' and 'marked' in public['prompt'] and 'nonreflex central angle' in public['prompt']:
        return True
    if public['templateId'] == 'circle-angles' and 'has all three vertices on a circle' in public['prompt']:
        return True
    if public['templateId'] == 'circle-segment-lengths' and 'Which other point' in public['prompt']:
        return True
    if public['templateId'] == 'coordinate-distance-exact' and 'correctly locates' in public['prompt']:
        return True
    return public['templateId'] == 'circle-equation' and any(s in public['prompt'] for s in (
        'Translate it', 'could be the $x$-coordinate', 'every real value',
        'What is its exact radius?', '-axis at exactly one point',
        'A second circle has the same center', 'Which equation describes the circle?',
    ))


def right_angle_chord(public):
    """The chord across from a right inscribed angle, from the prompt; the
    figure's three points must say the same. Reasons are judged by their arcs."""
    prompt = clean(public['prompt'])
    names = re.search(r'Triangle ([A-Z]{3}) has all three vertices on a circle', prompt)[1]
    angles = {k: F(v) for k, v in re.findall(r'\\angle ([A-Z])=(\d+)\^\\circ', prompt)}
    if len(angles) == 2:
        angles[(set(names) - set(angles)).pop()] = 180 - sum(angles.values())
    right = [k for k, v in angles.items() if v == 90]
    require(len(right) == 1 and set(angles) <= set(names), 'One right angle of the triangle')
    corner = right[0]
    across = frozenset(set(names) - {corner})
    diagram, = public['figure']['scene']['elements']
    require(diagram['type'] == 'circleDiagram' and not diagram.get('center'), 'The figure does not mark the center')
    at = {p['name']: F(str(p['at'])) % 360 for p in diagram['points']}
    require(set(at) == set(names), 'Three named vertices on the circle')
    def drawn(k):
        u, v = (at[x] for x in names if x != k)
        arc = (v - u) % 360
        return ((360 - arc) if (at[k] - u) % 360 < arc else arc) / 2
    require(sum(drawn(k) for k in names) == 180, 'Drawn angles fill a triangle')
    require(all(drawn(k) == v for k, v in angles.items()), 'Drawn angles match the given angles')
    hits = []
    for o in public['response']['options']:
        label = clean(o['label'])
        m = re.fullmatch(r'\\overline\{([A-Z])([A-Z])\} is (not )?a diameter because (.+)\.', label)
        require(m is not None, f'Unreviewed statement: {label}')
        is_diameter = frozenset(m.groups()[:2]) == across
        half = re.fullmatch(r'\\angle ([A-Z]) is half of an arc of (\d+)\^\\circ', m[4])
        opens = re.fullmatch(r'\\angle ([A-Z]) opens onto an arc of (\d+)\^\\circ', m[4])
        side = re.fullmatch(r'it is a side of \\angle [A-Z]', m[4])
        longest = m[4] == 'the longest side of a triangle inscribed in a circle is always a diameter'
        require(half or opens or side or longest, f'Unreviewed reason: {m[4]}')
        # An inscribed angle is half its arc. The other two reasons are false in general.
        arc = half or opens
        reason = bool(arc) and arc[1] == corner and F(arc[2]) == 2 * angles[corner]
        if reason and is_diameter != bool(m[3]):
            hits.append(o['id'])
    require(len(hits) == 1, f'Exactly one true statement with a true reason: {hits}')
    return hits[0]


def choose(public, values, predicate):
    options = public['response']['options']
    require(len(options) == 4 and len(set(values)) == 4, 'Four mathematically distinct choices')
    hits = [o['id'] for o, v in zip(options, values) if predicate(v)]
    require(len(hits) == 1, f'Exactly one true answer: {hits}')
    return hits[0]


def solve(public):
    prompt = public['prompt']
    if 'Which drawn segment is a radius' in prompt:
        elements = public['figure']['scene']['elements']
        diagram = next(e for e in elements if e['type'] == 'circleDiagram')
        require(diagram['center'], 'Center marked')
        boundary = {p['name']: p['at'] for p in diagram['points']}
        interior = next(e for e in elements if e.get('id') == 'interior-point')
        label = next(e for e in elements if e.get('id') == 'interior-name')
        segment = next(e for e in elements if e.get('id') == 'interior-segment')
        require(label['at'] == interior['at'] == segment['to'] and segment['from'] == [0, 0], 'Interior label and segment agree')
        require(0 < sum(n*n for n in interior['at']) < 1, 'Interior point strictly inside unit circle')
        names = {'O', label['text'], *boundary}
        require(len(names) == 6, 'Distinct center, interior and boundary labels')
        drawn = {frozenset([s['from'], s['to']]) for s in diagram['segments']}
        drawn.add(frozenset(['O', label['text']]))
        endpoints = []
        for o in public['response']['options']:
            match = re.fullmatch(r'\$\\overline\{([A-Z])([A-Z])\}\$', o['label'])
            require(match is not None, 'Segment name option')
            endpoints.append(frozenset(match.groups()))
        require(set(endpoints) == drawn, 'Every offered segment is drawn')
        chords = [s for s in diagram['segments'] if s['from'] != 'O' and s['to'] != 'O']
        angles = [(boundary[s['to']]-boundary[s['from']]) % 360 for s in chords]
        require(sum(abs(a-180) < 1e-9 for a in angles) == 1 and len(angles) == 2, 'One diameter and one proper chord')
        return choose(public, endpoints, lambda ps: 'O' in ps and bool(ps & boundary.keys()))
    if 'nonreflex central angle' in prompt:
        match = re.search(r'marked (minor|major) arc \$([A-Z]+)\$ measures (\d+(?:\.\d+)?)°', prompt)
        require(match is not None, 'Marked arc given')
        kind, names, text = match.groups()
        measure = F(text)
        theta = 360-measure if kind == 'major' else measure
        require(10 <= theta <= 175, 'Nonreflex angle range')
        diagram, = public['figure']['scene']['elements']
        require(diagram['type'] == 'circleDiagram' and diagram['center'], 'Circle and center drawn')
        positions = {p['name']: F(str(p['at'])) for p in diagram['points']}
        arc, = diagram['arcs']
        sweep = (positions[arc['to']] - positions[arc['from']]) % 360
        require(sweep == measure and F(arc['label'].rstrip('°')) == measure, 'Marked sweep matches stated arc')
        require(set([names[0], names[-1]]) == {arc['from'], arc['to']}, 'Named arc endpoints match')
        if kind == 'major':
            require(0 < (positions[names[1]]-positions[arc['from']]) % 360 < sweep, 'Third point is on major arc')
        angle, = diagram['angles']
        require(angle['at'] == 'O' and angle['label'] is None and angle['color'] == 'gold', 'Requested angle remains unknown')
        delta = (positions[angle['from']] - positions[angle['to']]) % 360
        require(min(delta, 360-delta) == theta, 'Drawn requested angle matches derived answer')
        if public['response']['kind'] == 'number':
            return theta
        return choose(public, [F(o['label'].rstrip('°')) for o in public['response']['options']], lambda n: n == theta)
    if 'has all three vertices on a circle' in prompt:
        return right_angle_chord(public)
    if 'Which equation describes the circle?' in prompt:
        C, P = [tuple(map(F, p)) for p in re.findall(r'\((-?\d+),(-?\d+)\)', prompt)]
        # The circle is centered at C and its equation holds at P.
        return choose(public, [equation(o['label']) for o in public['response']['options']],
                      lambda c: c[:2] == C and (P[0]-c[0])**2 + (P[1]-c[1])**2 == c[2])
    if 'Which other point' in prompt:
        C, T = [tuple(map(F, p)) for p in re.findall(r'\((-?\d+),(-?\d+)\)', prompt)]
        u, v = (T[i]-C[i] for i in range(2))
        require(u or v, 'Positive radius')
        points = []
        for o in public['response']['options']:
            match = re.fullmatch(r'\$\((-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\)\$', o['label'])
            require(match is not None, 'Coordinate pair option')
            points.append(tuple(map(F, match.groups())))
        require(T not in points, 'Every candidate is another point')
        return choose(public, points, lambda Q: u*(Q[0]-T[0])+v*(Q[1]-T[1]) == 0)
    if 'correctly locates' in prompt:
        pts = re.findall(r'\((-?\d+),(-?\d+)\)', prompt)
        require(len(pts) == 3, 'Three coordinate pairs, without a revealed radius')
        C, R, P = [tuple(map(F, p)) for p in pts]
        radius2 = sum((x-y)**2 for x, y in zip(C, R))
        distance2 = sum((x-y)**2 for x, y in zip(C, P))
        location = 'inside' if distance2 < radius2 else 'on' if distance2 == radius2 else 'outside'
        parsed = []
        for o in public['response']['options']:
            match = re.fullmatch(r'\$P\$ lies (inside|on|outside) the circle because \$CP([<=>])CR\$\.', o['label'])
            require(match is not None, 'Location plus comparison')
            parsed.append((match[1], match[2]))
        def true(v):
            where, sign = v
            rhs = radius2
            comparison = distance2 < rhs if sign == '<' else distance2 == rhs if sign == '=' else distance2 > rhs
            return where == location and comparison
        require('figure' not in public, 'Text coordinates do not reveal the point location')
        return choose(public, parsed, true)
    eqs = [s for s in spans(prompt) if '=' in s]
    options = public['response'].get('options', [])
    if 'every real value' in prompt:
        samples = (F(-2), F(0), F(3))
        target = tuple(equation(eqs[0], t) for t in samples)
        parsed = []
        for o in options:
            match = re.fullmatch(r'Center \$\(([^,]+),([^)]*)\)\$ and radius (\d+)', o['label'])
            require(match is not None, 'Center/radius statement')
            parsed.append(tuple((value(match[1], {'t': t}), value(match[2], {'t': t}), F(match[3])**2) for t in samples))
        return choose(public, parsed, lambda v: v == target)
    if '-axis at exactly one point' in prompt:
        coord = 0 if '$y$-axis' in prompt else 1
        return choose(public, [equation(o['label']) for o in options], lambda c: c[coord]**2 == c[2])
    h, k, R = equation(eqs[0])
    if 'Translate it' in prompt:
        u = v = F(0)
        for amount, direction in re.findall(r'(\d+(?:\.\d+)?) units? (left|right|up|down)', prompt):
            a = F(amount)
            if direction in ('left', 'right'):
                u += a * (-1 if direction == 'left' else 1)
            else:
                v += a * (-1 if direction == 'down' else 1)
        scale = re.search(r'multiply its radius by (\d+(?:\.\d+)?)', prompt)
        s = F(scale[1]) if scale else F(1)
        figure = public.get('figure')
        if scale:
            require(figure is not None and figure['kind'] == 'scene', 'Resized task shows original circle')
            graph = next(e for e in figure['scene']['elements'] if e['type'] == 'graph')
            c, = graph['circles']
            require(tuple(map(F, c['center'])) == (h, k), 'Graph center matches equation')
            require(abs(c['r']**2-float(R)) < 1e-9, 'Graph radius matches equation')
            require(graph['x'][0] <= float(h)-c['r'] and graph['x'][1] >= float(h)+c['r'], 'Horizontal circle fits graph')
            require(graph['y'][0] <= float(k)-c['r'] and graph['y'][1] >= float(k)+c['r'], 'Vertical circle fits graph')
        return choose(public, [equation(o['label']) for o in options], lambda c: c == (h+u, k+v, R*s*s))
    if 'could be the $x$-coordinate' in prompt:
        return choose(public, [F(clean(o['label'])) for o in options], lambda x: (x-h)**2 <= R)
    if 'exact radius' in prompt:
        return choose(public, [root_square(o['label']) for o in options], lambda square: square == R)
    scale = F(re.search(r'same center and (\d+(?:\.\d+)?) times', prompt)[1])
    # The second equation must retain both center coordinates.
    require(equation(eqs[1].replace('=b', '=1'))[:2] == (h, k), 'Concentric centers agree')
    return R*scale**2


def review_problem(problem):
    expected = solve(problem['public'])
    actual = problem['answer'] if isinstance(expected, str) else F(problem['answer'])
    require(actual == expected, f'Wrong circle answer: {actual}, expected {expected}')
    if problem['public']['response']['kind'] == 'choice':
        wrong = {o['id'] for o in problem['public']['response']['options']} - {expected}
        require(wrong == set(problem.get('choiceFeedback', {})), 'Each wrong choice has feedback')
    return expected


def self_test():
    require(equation('(x-4)^2+(y+3)^2=38') == (4, -3, 38), 'Standard equation')
    require(equation('x^2-8x+y^2=13-6y') == (4, -3, 38), 'Moved terms')
    require(root_square('\\frac{3\\sqrt{14}}{2}') == F(63, 2), 'Exact radical quotient')
    require(root_square('5.25') == F(441, 16), 'Exact rational radius')


if __name__ == '__main__':
    self_test()
    count = 0
    for line in sys.stdin:
        if line.strip():
            review_problem(json.loads(line)); count += 1
    print(f'Circle task oracle: {count} problems passed')
