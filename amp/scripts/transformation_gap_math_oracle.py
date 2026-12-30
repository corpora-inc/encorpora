"""Solve transformation extensions using only displayed coordinates and outlines."""
import json
import re
import math
from fractions import Fraction as F


def require(condition, message):
    if not condition:
        raise ValueError(message)


def plain(text):
    return text.replace('$', '').replace('−', '-').replace('′', "'")


def handles(public):
    return ((public['templateId'] == 'transformation-image' and public['response']['kind'] in ('structured-work', 'figure-choice'))
            or (public['templateId'] == 'mcas-rotational-symmetry' and public['response']['kind'] == 'figure-choice')
            or (public['templateId'] == 'transformation-sequence-mapping' and 'pentagon' in public['prompt'])
            or (public['templateId'] == 'dilation-scale-factor' and 'Rectangle' in public['prompt'])
            or (public['templateId'] == 'dilation-measure'
            and plain(public['prompt']).startswith('Triangles ABC and ADE have coordinates')))


def affine(text, u):
    match = re.fullmatch(r'(-?\d+(?=[+-]|$))?(?:([+-]?)(\d*)u)?', text)
    require(match and text, 'Coordinate must be affine in u')
    base = F(match[1]) if match[1] else F(0)
    if 'u' not in text:
        return base
    size = int(match[3] or 1) * u
    return base + (-size if match[2] == '-' else size)


def shift_words(text):
    """Read a translation written as 'N units right and M units down'."""
    dx = dy = 0
    for n, direction in re.findall(r'(\d+) units? (right|left|up|down)', text):
        n = int(n)
        if direction in ('right', 'left'):
            dx = n if direction == 'right' else -n
        else:
            dy = n if direction == 'up' else -n
    require(dx or dy, 'Translation in words')
    return dx, dy


def angle_value(label, t, u):
    expr = plain(label).replace('^\\circ', '')
    require(re.fullmatch(r'[0-9tu+\-() ]+', expr), 'Recognized angle expression')
    return eval(expr.replace('t', f'({t})').replace('u', f'({u})'), {'__builtins__': {}})


def rotation_shifts(points):
    """Enumerate every orientation-preserving vertex correspondence.

    Rational outlines are checked exactly. For a rounded regular projection,
    reconstruct equal-radius/equal-angle vertices from roots of unity first;
    cyclic permutation of those symbolic roots proves the symmetry.
    """
    n = len(points)
    exact = all(float(x).is_integer() for p in points for x in p)
    center = [sum(F(str(p[j])) for p in points) / n for j in (0, 1)]
    vectors = [[F(str(p[j])) - center[j] for j in (0, 1)] for p in points]
    if not exact:
        radius = math.hypot(*vectors[0])
        phase = math.atan2(float(vectors[0][1]), float(vectors[0][0]))
        require(all(abs(float(v[j]) - radius * (math.cos if j == 0 else math.sin)(phase + 2*math.pi*i/n)) < 1e-10
                    for i, v in enumerate(vectors) for j in (0, 1)), 'Rounded regular model matches symbolic roots of unity')
        return list(range(1, n))
    u, norm = vectors[0], sum(x*x for x in vectors[0])
    require(norm > 0, 'Noncentral boundary vertex')
    shifts = []
    for k in range(1, n):
        v = vectors[k]
        cosine = sum(a*b for a, b in zip(u, v)) / norm
        sine = (u[0]*v[1] - u[1]*v[0]) / norm
        if cosine*cosine + sine*sine != 1:
            continue
        if all([cosine*x - sine*y, sine*x + cosine*y] == vectors[(i+k) % n] for i, (x,y) in enumerate(vectors)):
            shifts.append(k)
    return shifts


def reflection_shifts(points):
    n = len(points)
    center = [sum(F(p[j]) for p in points) / n for j in (0, 1)]
    vectors = [[F(p[j]) - center[j] for j in (0, 1)] for p in points]
    u, norm = vectors[0], sum(x*x for x in vectors[0])
    result = []
    for k, v in enumerate(vectors):
        a, b = (u[0]*v[0] - u[1]*v[1])/norm, (u[1]*v[0] + u[0]*v[1])/norm
        if a*a+b*b == 1 and all([a*x+b*y, b*x-a*y] == vectors[(k-i) % n] for i, (x,y) in enumerate(vectors)):
            result.append(k)
    return result


def solve(public):
    text = plain(public['prompt'])
    if public['templateId'] == 'dilation-scale-factor':
        g = next(e for e in public['figure']['scene']['elements'] if e['type'] == 'graph')
        pts = {plain(p['label']): (F(str(p['x'])), F(str(p['y']))) for p in g['points']}
        center = pts['Z']
        require(center != (0, 0), 'Nonorigin center')
        ratios = []
        for name in 'ABCD':
            for j in (0, 1):
                a, b = pts[name][j] - center[j], pts[name+"'"][j] - center[j]
                if a: ratios.append(b/a)
                else: require(b == 0, 'Zero offset preserved')
        require(len(set(ratios)) == 1 and ratios[0] > 0, 'All vertex-center ratios agree')
        for a,b in ('AB', 'BC', 'CD', 'DA'):
            ds = [pts[b][j] - pts[a][j] for j in (0, 1)]
            image_ds = [pts[b+"'"][j] - pts[a+"'"][j] for j in (0, 1)]
            require(sum(x*x for x in image_ds) == ratios[0]**2 * sum(x*x for x in ds), 'Matching side ratios')
        return str(ratios[0])
    if public['templateId'] == 'transformation-sequence-mapping':
        g = next(e for e in public['figure']['scene']['elements'] if e['type'] == 'graph')
        pts = {plain(p['label']): (p['x'], p['y']) for p in g['points']}
        original = [pts[n] for n in 'ABCDE']
        target = [pts[n+"'"] for n in 'ABCDE']
        maps, correct = [], []
        for option in public['response']['options']:
            label = plain(option['label']).lower()
            axis = re.search(r'over the ([xy])-axis', label)[1]
            reverse = label.startswith('translate')
            dx, dy = shift_words(label.split(', then')[0 if reverse else 1])
            sx, sy = (-1, 1) if axis == 'y' else (1, -1)
            tx, ty = (sx*dx, sy*dy) if reverse else (dx, dy)
            maps.append((sx, sy, tx, ty))
            if [(sx*x+tx, sy*y+ty) for x, y in original] == target:
                correct.append(option['id'])
        require(len(set(maps)) == 4 and len(correct) == 1, 'Four distinct affine maps; exactly one matches all vertices')
        require(not rotation_shifts(original), 'Pentagon has no rotational symmetry')
        require(not reflection_shifts(original), 'Pentagon has no reflection symmetry')
        return correct[0]
    if public['response']['kind'] == 'figure-choice':
        if public['templateId'] == 'mcas-rotational-symmetry':
            correct = [o['id'] for o in public['response']['options']
                       if rotation_shifts(next(e['points'] for e in o['scene']['elements'] if e.get('id') == 'original'))]
            require(len(correct) == 1, 'Exactly one boundary has nontrivial rotational symmetry')
            return correct[0]
        correct, signatures = [], []
        for option in public['response']['options']:
            elements = option['scene']['elements']
            original = next(e['points'] for e in elements if e.get('id') == 'original')
            require(not rotation_shifts(original) and not reflection_shifts(original), 'Reflection original is asymmetric')
            image = next(e['points'] for e in elements if e.get('id') == 'image')
            mirror = next(e for e in elements if e.get('id') == 'mirror')
            a, b = mirror['from'], mirror['to']
            direction = [b[j] - a[j] for j in (0, 1)]
            norm = sum(v*v for v in direction)
            expected = []
            for p in original:
                t = F(sum((p[j] - a[j]) * direction[j] for j in (0, 1)), norm)
                foot = [a[j] + t * direction[j] for j in (0, 1)]
                expected.append(tuple(2*foot[j] - p[j] for j in (0, 1)))
            signature = tuple(sorted(map(tuple, image)))
            signatures.append(signature)
            if signature == tuple(sorted(expected)):
                correct.append(option['id'])
        require(len(set(signatures)) == 4, 'Four distinct outlines')
        require(len(correct) == 1, 'Exactly one reflected outline')
        return correct[0]
    if public['response']['kind'] == 'structured-work':
        vertices = re.findall(r'([ABC])\((-?\d+),(-?\d+)\)', text)
        require([v[0] for v in vertices] == list('ABC'), 'Three labeled vertices')
        axis = re.search(r'over the ([xy])-axis', text)[1]
        dx, dy = shift_words(text.split('then translate it')[1].split('.')[0])
        intermediate = [[int(x) * (-1 if axis == 'y' else 1), int(y) * (-1 if axis == 'x' else 1)] for _, x, y in vertices]
        final = [[x+dx, y+dy] for x, y in intermediate]
        graph = next(e for e in public['figure']['scene']['elements'] if e['type'] == 'graph')
        points = {p['label']: (p['x'], p['y']) for p in graph['points']}
        require(points == {n: (int(x), int(y)) for n, x, y in vertices}, 'Diagram matches coordinate givens')
        rows = public['response']['rows']
        values = intermediate + final if len(rows) == 6 else final
        require(len(rows) in (3, 6), 'Complete coordinate rows')
        require([plain(row['label']) for row in rows[-3:]] == ["A'", "B'", "C'"], 'Ordered vertex labels')
        return json.dumps([[str(v) for v in p] for p in values], separators=(',', ':'))
    coordinates = re.findall(r'([ABCDE])\(([^,]+),([^\)]+)\)', text)
    require(len(coordinates) == 5 and 'u>0' in text, 'Five vertices and positive parameter')
    # Version 3 drew equal legs, so its key was always 90 - t = 45.
    if public.get('templateVersion', 1) >= 4:
        return dilated_angle(public, coordinates)
    # Squared lengths and dot products are degree two in u; three exact values
    # establish each identity for every u, not just a sampled drawing.
    for u in (F(1), F(3), F(8)):
        pts = {name: (affine(x, u), affine(y, u)) for name, x, y in coordinates}
        for names in ('BC', 'DE'):
            vectors = [tuple(pts[name][j] - pts['A'][j] for j in (0, 1)) for name in names]
            lengths = [sum(x*x for x in v) for v in vectors]
            require(lengths[0] == lengths[1] > 0, 'Equal nonzero legs')
            require(sum(a*b for a, b in zip(*vectors)) == 0, 'Perpendicular legs')
    values = []
    for option in public['response']['options']:
        # The expressions are affine in u: two values of u fix each one exactly.
        values.append((option['id'], tuple(angle_value(option['label'], 45, u) for u in (1, 3))))
    require(len(values) == 4 and len({v for _, v in values}) == 4, 'Distinct angle choices')
    correct = [ident for ident, value in values if value == (45, 45)]
    require(len(correct) == 1, 'Exactly one angle identity')
    return correct[0]


def dilated_angle(public, coordinates):
    """Measure the asked angle from the coordinates for several u, and find the
    one expression in t and u that equals it every time."""
    text = plain(public['prompt'])
    asked = re.search(r'which expression gives \\angle (A[DE][DE])\?', text)
    require(asked is not None and asked[1] in ('ADE', 'AED'), 'Asked angle of the second triangle')
    require('If \\angle ABC=t^\\circ' in text, 'Given angle of the first triangle')

    def angle(pts, name):
        end, corner, other = (pts[c] for c in name)
        a, b = ([float(p[j] - corner[j]) for j in (0, 1)] for p in (end, other))
        return math.degrees(math.atan2(abs(a[0]*b[1] - a[1]*b[0]), a[0]*b[0] + a[1]*b[1]))
    alive = {o['id'] for o in public['response']['options']}
    for u in (F(1), F(5, 2), F(7)):
        pts = {name: (affine(x, u), affine(y, u)) for name, x, y in coordinates}
        require(abs(angle(pts, 'BAC') - 90) < 1e-9 and abs(angle(pts, 'DAE') - 90) < 1e-9, 'Right angles at A')
        t, target = angle(pts, 'ABC'), angle(pts, asked[1])
        require(abs(t - 45) > 1, 'The two acute angles differ')
        values = {o['id']: angle_value(o['label'], t, float(u)) for o in public['response']['options']}
        require(len(values) == 4, 'Four expressions')
        alive &= {ident for ident, value in values.items() if abs(value - target) < 1e-9}
    require(len(alive) == 1, 'Exactly one expression gives the angle for every u')
    return alive.pop()


def review_problem(problem):
    expected = solve(problem['public'])
    if problem['public']['response']['kind'] == 'structured-work':
        values = json.loads(expected)
        require(json.loads(problem['answer']) == values, 'Independent coordinate answer')
        require([[field['value'] for field in row] for row in problem['workGrading']['fields']] == values, 'Private numeric rules agree with independent coordinates')
    else:
        require(problem['answer'] == expected, 'Independent transformation answer')


def self_test():
    require(affine('-7+u', F(4)) == -3, 'Positive parameter offset')
    require(affine('8-u', F(4)) == 4, 'Negative parameter offset')
    require(affine('u', F(4)) == 4 and affine('-u', F(4)) == -4, 'Bare parameter coordinate')
    require(affine('3u', F(4)) == 12 and affine('-2-3u', F(4)) == -14, 'Multiple of the parameter')
    require(shift_words('3 units right and 1 unit down') == (3, -1), 'Translation words')
    require(angle_value('$(90-(t-u))^\\circ$', 45, 2) == 47, 'Nested angle expression')
    concave = [(-3,-1),(-1,-1),(-1,-2),(3,-2),(3,1),(1,1),(1,2),(-3,2)]
    require(rotation_shifts(concave) == [4], 'Concave boundary has a half-turn')
    for shape in [[(-3,0),(3,0),(0,4)], [(0,0),(4,0),(1,3)], [(0,0),(3,0),(3,1),(1,1),(1,3),(0,3)]]:
        require(not rotation_shifts(shape), 'Negative boundary has no nontrivial rotation')
    vertices = [(1,1),(4,1),(5,3),(3,5),(1,4)]
    target = [(1,-5),(-2,-5),(-3,-3),(-1,-1),(1,-2)]
    maps = [(-1,1,2,-6), (1,-1,2,-6), (-1,1,2,6), (-1,1,-2,-6)]
    require(len(set(maps)) == 4, 'Repaired distractors are distinct maps')
    require([[(a*x+dx,b*y+dy) for x,y in vertices] == target for a,b,dx,dy in maps] == [True,False,False,False], 'All five labeled images decide the sequence')
    return 'Transformation gap fixtures passed'
