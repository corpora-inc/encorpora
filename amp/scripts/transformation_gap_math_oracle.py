"""Solve transformation extensions using only displayed coordinates and outlines."""
import json
import re
from fractions import Fraction as F


def require(condition, message):
    if not condition:
        raise ValueError(message)


def plain(text):
    return text.replace('$', '').replace('−', '-').replace('′', "'")


def handles(public):
    return ((public['templateId'] == 'transformation-image' and public['response']['kind'] in ('structured-work', 'figure-choice'))
            or (public['templateId'] == 'dilation-measure'
            and plain(public['prompt']).startswith('Triangles ABC and ADE have coordinates')))


def affine(text, u):
    match = re.fullmatch(r'(-?\d+)([+-]u)?', text)
    require(match, 'Coordinate must be affine in u')
    return F(match[1]) + (u if match[2] == '+u' else -u if match[2] else 0)


def solve(public):
    text = plain(public['prompt'])
    if public['response']['kind'] == 'figure-choice':
        correct, signatures = [], []
        for option in public['response']['options']:
            elements = option['scene']['elements']
            original = next(e['points'] for e in elements if e.get('id') == 'original')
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
        dx, dy = map(int, re.search(r'\\langle (-?\d+),(-?\d+)\\rangle', text).groups())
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
        expr = plain(option['label']).replace('^\\circ', '').strip('()')
        # These expressions are affine. Compare both coefficients exactly.
        match = re.fullmatch(r'90(?:-t)?([+-]u)?', expr)
        require(match, 'Recognized angle expression')
        constant = 45 if '-t' in expr else 90
        coefficient = 1 if match[1] == '+u' else -1 if match[1] else 0
        values.append((option['id'], (constant, coefficient)))
    require(len(values) == 4 and len({v for _, v in values}) == 4, 'Distinct angle choices')
    correct = [ident for ident, value in values if value == (45, 0)]
    require(len(correct) == 1, 'Exactly one angle identity')
    return correct[0]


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
    return 'Transformation gap fixtures passed'
