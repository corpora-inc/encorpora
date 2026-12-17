"""Solve the added geometry tasks from public givens, independently of private models."""
import json
import re
import sys
import math
from fractions import Fraction as F
from clause_variants_math_oracle import value as expression_value


def value(text, env=None):
    return expression_value(text.replace('{,}', ''), env)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def handles(public):
    return ((public['templateId'] == 'triangle-congruence-criteria'
             and 'Which measurements would decide' in public['prompt'])
            or (public['templateId'] == 'similar-triangles-side'
                and 'Which set of lengths' in public['prompt'])
            or (public['templateId'] == 'parallelogram-property-consequences'
                and 'Answer both parts' in public['prompt'])
            or (public['templateId'] == 'compass-straightedge-reasoning'
                and 'What single outline' in public['prompt'])
            or (public['templateId'] == 'arc-length-coefficient'
                and 'adjacent minor arc lengths' in public['prompt'])
            or (public['templateId'] == 'sector-area-coefficient'
                and 'Which expression gives the shaded area' in public['prompt']))


def unique(options, predicate):
    require(len(options) == 4, 'Four options required')
    require(len({o['id'] for o in options}) == 4, 'Duplicate option ids')
    require(len({o['label'] for o in options}) == 4, 'Duplicate labels')
    matches = [o['id'] for o in options if predicate(o['label'])]
    require(len(matches) == 1, 'Exactly one mathematically correct option required')
    return matches[0]


def solve(public):
    p = public['prompt']
    if public['templateId'] == 'sector-area-coefficient':
        dimension = re.search(r'(radius|diameter) ([\d.]+) centimeters',p)
        radius = F(dimension[2]) / (2 if dimension[1] == 'diameter' else 1)
        alpha = F(re.search(r'central angle (\d+)°',p)[1])
        expected = radius**2 * (1-alpha/360)
        elements = public['figure']['scene']['elements']
        shade = next(e for e in elements if e.get('id') == 'shaded-sector')
        angle = next(e for e in elements if e.get('id') == 'unshaded-angle')
        require(shade['to']-shade['from'] == 360-alpha, 'Shading is complementary sweep')
        require(angle['to']-angle['from'] == alpha and shade['from'] == angle['to'], 'Unshaded angle and shaded edge agree')
        require(shade['fill'] != 'none' and shade['r'] == 1, 'Whole sector is shaded')
        coefficients = [value(o['label'].replace('$','').replace('\\pi','(1)')) for o in public['response']['options']]
        require(len(set(coefficients)) == 4, 'Inequivalent area expressions')
        return unique(public['response']['options'],lambda s: value(s.replace('$','').replace('\\pi','(1)')) == expected)
    if public['templateId'] == 'arc-length-coefficient':
        radius = re.search(r'radius ([\d.]+) units',p)
        circumference = re.search(r'circumference \$([^$]+)\$ units',p)
        r = F(radius[1]) if radius else value(circumference[1].replace('\\pi','(1)'))/2
        match = re.search(r'\$([A-Z]{2}):([A-Z]{2})=(\d+):(\d+)\$',p)
        A,B = match[1]; B2,C = match[2]; a,b = int(match[3]),int(match[4])
        require(B == B2 and a != b, 'Adjacent distinct ratio parts')
        target = re.search(r'of minor arc \$([A-Z]{2})\$',p)[1]
        circle = next(e for e in public['figure']['scene']['elements'] if e['type']=='circleDiagram')
        degrees = {v['name']: v['at'] % 360 for v in circle['points']}
        for diameter in circle['segments']:
            require(math.isclose((degrees[diameter['to']]-degrees[diameter['from']])%360,180), 'Diameter endpoints opposite')
        ab = (degrees[B]-degrees[A])%360; bc = (degrees[C]-degrees[B])%360
        require(math.isclose(ab+bc,180) and math.isclose(ab/bc,a/b), 'Arc ratio matches drawing')
        target_angle = (degrees[target[1]]-degrees[target[0]])%360
        share = F(a,a+b) if math.isclose(target_angle,ab) else F(b,a+b)
        require(math.isclose(target_angle,ab) or math.isclose(target_angle,bc), 'Opposite arc match')
        expected = r*share
        vals = [value(o['label'].replace('$','').replace('\\pi','(1)')) for o in public['response']['options']]
        require(len(set(vals)) == 4, 'Inequivalent pi multiples')
        return unique(public['response']['options'], lambda s: value(s.replace('$','').replace('\\pi','(1)')) == expected)
    if public['templateId'] == 'compass-straightedge-reasoning':
        elements = public['figure']['scene']['elements']
        circle = next(e for e in elements if e['type'] == 'circleDiagram')
        arcs = [e for e in elements if e['type'] == 'arc']
        require(not circle.get('segments') and len(arcs) == 6, 'Six construction arcs, no completed polygon')
        points = circle['points']
        require(len(points) == 6, 'Six boundary marks')
        order = re.search(r'this order: \$([A-Z, ]+)\$', p)[1].split(', ')
        by_name = {v['name']: (math.cos(math.radians(v['at'])), math.sin(math.radians(v['at']))) for v in points}
        at = {v['name']: v['at'] % 360 for v in points}
        # The stepping sequence comes from the stated start and turning direction.
        start = re.search(r'start at \$([A-Z])\$', p)[1]
        turn = 1 if 'Moving counterclockwise' in p else -1
        require(turn == 1 or 'Moving clockwise' in p, 'Stated turning direction')
        steps = sorted(at, key=lambda n: (turn * (at[n] - at[start])) % 360)
        for i in range(6):
            u,v = by_name[steps[i]],by_name[steps[(i+1) % 6]]
            require(math.isclose(math.dist(u,v),1), 'Each compass step equals one circle radius')
            arc = arcs[i]
            require(math.dist(arc['center'],u) < 1e-8 and arc['r'] == 1, 'Arc uses preceding boundary point and radius opening')
            bearing = math.degrees(math.atan2(v[1]-u[1],v[0]-u[0]))
            require(arc['from'] < bearing < arc['to'], 'Arc crosses next boundary mark')
        require(order[0] == start and order[-1] == start and len(set(order)) == len(order) - 1, 'Closed outline from the start')
        if 'connects neighboring marks' in p:
            require(order == steps + [start], 'Neighbors in stepping order')
            chord = math.dist(by_name[order[0]], by_name[order[1]])
            sides = round(360 / math.degrees(2*math.asin(chord/2)))
            require(sides == 6, 'Six equal central steps')
            key = 'A regular hexagon inscribed in the circle.'
        else:
            require('connects every second mark' in p and order == steps[0:6:2] + [start], 'Every second mark in stepping order')
            chords = [math.dist(by_name[order[i]], by_name[order[i+1]]) for i in range(3)]
            require(all(math.isclose(c, math.sqrt(3)) for c in chords), 'Three equal 120-degree chords')
            key = 'An equilateral triangle inscribed in the circle.'
        labels = [o['label'] for o in public['response']['options']]
        require({'A regular hexagon inscribed in the circle.', 'An equilateral triangle inscribed in the circle.'} <= set(labels), 'Both outlines offered')
        return unique(public['response']['options'], lambda s: s == key)
    if public['templateId'] == 'parallelogram-property-consequences':
        expressions = re.findall(r'm\\angle ([A-Z]{3})=\(([^)]+)\)\^\\circ', p)
        require(len(expressions) == 2, 'Two angle expressions')
        elements = public['figure']['scene']['elements']
        pts = {e['text']: e['at'] for e in elements if e['type'] == 'text' and len(e['text']) == 1}
        def angle(vertices):
            u, v, w = [pts[n] for n in vertices]
            a = [u[i]-v[i] for i in range(2)]; b = [w[i]-v[i] for i in range(2)]
            return math.degrees(math.acos(sum(x*y for x,y in zip(a,b)) / math.hypot(*a) / math.hypot(*b)))
        e1, e2 = [s for _,s in expressions]
        diff = lambda x: value(e1, {'x':F(x)}) - value(e2, {'x':F(x)})
        x = -diff(0)/(diff(1)-diff(0))
        require(diff(x) == 0, 'Exact linear solution')
        for vertices, expr in expressions:
            require(math.isclose(angle(vertices), float(value(expr, {'x':x})), abs_tol=1e-7), 'Angle label matches drawn geometry')
        slots = public['response']['blanks']
        def false_segment(label):
            m = re.fullmatch(r'\$\\overline\{([A-Z]{2})\}\\cong\\overline\{([A-Z]{2})\}\$', label)
            require(m, 'Segment claim')
            lengths = [math.dist(pts[u],pts[v]) for u,v in m.groups()]
            return not math.isclose(*lengths, abs_tol=1e-7)
        answers = {
            slots[0]['id']: unique(slots[0]['options'], false_segment),
            slots[1]['id']: unique(slots[1]['options'], lambda s: value(s.replace('$','').split('=')[1]) == x),
        }
        return json.dumps(answers, separators=(',', ':'))
    if public['templateId'] == 'similar-triangles-side':
        pairs = dict(re.findall(r'\$([A-Z]) \\leftrightarrow ([A-Z])\$', p))
        require(len(pairs) == 2, 'Two nonshared vertex matches')
        A, B = pairs
        C, D = pairs.values()
        def consistent(label):
            lengths = {name: F(n) for name, n in re.findall(r'\$(O[A-Z])=([\d.]+)\$', label)}
            require(len(lengths) == 4, 'Four named side lengths')
            a, b, c, d = [lengths['O'+v] for v in (A,B,C,D)]
            return c > a and d > b and a*d == b*c
        elements = public['figure']['scene']['elements']
        pts = {e['text']: e['at'] for e in elements if e['type'] == 'text'}
        dist = lambda v: math.dist(pts['O'], pts[v])
        require(math.isclose(dist(C)/dist(A), dist(D)/dist(B)), 'Drawn triangles have the same multiplier')
        for inner, outer in pairs.items():
            u = [pts[inner][i] - pts['O'][i] for i in range(2)]
            v = [pts[outer][i] - pts['O'][i] for i in range(2)]
            require(abs(u[0]*v[1]-u[1]*v[0]) < 1e-7 and sum(x*y for x,y in zip(u,v)) > 0, 'Nested collinear rays')
        return unique(public['response']['options'], consistent)
    pairs = dict(re.findall(r'\$([A-Z]) \\leftrightarrow ([A-Z])\$', p))
    require(len(pairs) == 3, 'Three vertex correspondences')
    givens = re.findall(r'Angles \$([A-Z])\$ and \$([A-Z])\$ each measure (\d+)°', p)
    require(len(givens) == 2 and givens[0][2] != givens[1][2], 'Two distinct acute angle pairs')
    require(all(pairs[a] == b and 20 <= int(n) <= 75 for a, b, n in givens), 'Matching acute angles')
    def sufficient(label):
        sides = re.fullmatch(r'Measure both \$([A-Z]{2})\$ and \$([A-Z]{2})\$\.', label)
        return bool(sides and len(set(sides[1])) == 2
                    and {pairs[x] for x in sides[1]} == set(sides[2]))
    return unique(public['response']['options'], sufficient)


def review_problem(problem):
    expected = solve(problem['public'])
    require(expected == problem['answer'], 'Geometry task key differs from public-givens solution')
    return expected


if __name__ == '__main__':
    rows = [json.loads(line) for line in sys.stdin if line.strip()]
    for row in rows:
        review_problem(row)
    print(f'{len(rows)} problems passed')
