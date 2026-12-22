"""Answers of the tasks added from the released tests, derived from what the
learner is shown: the prompt, the figure and the choices. Nothing here reads
the generator. Each task is known by its own wording."""
import json
import math
import re
from fractions import Fraction as F

TASKS = []


def require(condition, message):
    if not condition:
        raise ValueError(message)


def task(template, pattern):
    def add(solver):
        TASKS.append((template, re.compile(pattern, re.S), solver))
        return solver
    return add


def find(public):
    for template, pattern, solver in TASKS:
        if public['templateId'] == template:
            match = pattern.search(public['prompt'])
            if match:
                return solver, match
    return None


def handles(public):
    return find(public) is not None


def solve(public):
    solver, match = find(public)
    return solver(public, match)


def review_problem(problem):
    expected = solve(problem['public'])
    if problem['answer'] != expected and F(problem['answer']) != F(expected):
        raise ValueError(f"{problem['answer']} != {expected}")
    kind = problem['public']['response']['kind']
    if kind == 'choice':
        ids = {o['id'] for o in problem['public']['response']['options']} - {expected}
        require(set(problem['choiceFeedback']) == ids, 'Each wrong choice has feedback')


def numbers(text):
    return [F(n) for n in re.findall(r'\d+(?:\.\d+)?', text)]


def only(public, right):
    """The one choice whose label passes the check."""
    options = public['response']['options']
    hits = [o['id'] for o in options if right(o.get('label', ''))]
    require(len(hits) == 1, f'{len(hits)} right choices: {[o.get("label") for o in options]}')
    return hits[0]


def scene(public):
    require(public['figure']['kind'] == 'scene', 'A drawn figure')
    return public['figure']['scene']['elements']


# ---------- linear expressions with one letter, read by evaluation ----------
def plain(tex):
    s = tex.strip().strip('$').replace('−', '-').replace('\\left', '').replace('\\right', '')
    s = re.sub(r'\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}', r'((\1)/(\2))', s)
    s = s.replace('\\cdot', '*').replace('\\times', '*').replace('^', '**').replace('{', '(').replace('}', ')')
    s = re.sub(r'(?<![\w.])(\d+(?:\.\d+)?)', r"F('\1')", s)
    s = re.sub(r"(F\('[\d.]+'\)|\)|(?<![A-Za-z'])[a-z])\s*(?=[a-zF(])", r'\1*', s)
    return s


def value(tex, **letters):
    return eval(plain(tex), {'__builtins__': {}, 'F': F}, {k: F(v) for k, v in letters.items()})


def same(a, b, letters):
    """Two expressions agree at several points in general position."""
    tested = 0
    for i in range(1, 9):
        at = {name: F(2 * i + 3 * j + 5, 1 + (i + j) % 3) * (-1) ** (i * (j + 1)) for j, name in enumerate(letters)}
        try:
            want = value(b, **at)
        except ZeroDivisionError:
            continue  # the given expression is not defined here
        tested += 1
        try:
            if value(a, **at) != want:
                return False
        except ZeroDivisionError:
            return False
    require(tested >= 4, 'Enough points')
    return True


# ---------- surface area ----------
@task('cylinder-prism-surface-area', r'perimeter of (\d+) \w+ and an area of (\d+) .* is (\d+) \w+ tall')
def _(public, m):
    P, B, h = map(int, m.groups())
    return str(P * h + 2 * B)


@task('cylinder-prism-surface-area', r'^The figure shows a rectangular prism\.')
def _(public, m):
    f = public['figure']
    a, b, c = (f[k]['n'] // f[k]['d'] for k in ('length', 'width', 'height'))
    return str(2 * (a * b + b * c + a * c))


@task('cylinder-prism-surface-area', r'triangular prism that is (\d+) \w+ long')
def _(public, m):
    f = public['figure']
    require(f['depth'] == int(m[1]), 'Drawn length')
    pts = f['face']
    sides = [math.dist(pts[i], pts[(i + 1) % 3]) for i in range(3)]
    require(all(abs(a - b) < 1e-9 for a, b in zip(sides, f['sides'])), 'Labels are true')
    twice = abs((pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[2][0] - pts[0][0]) * (pts[1][1] - pts[0][1]))
    height = re.search(r'side, is (\d+) ', public['prompt'])
    require(height is None or int(height[1]) == pts[2][1], 'Stated height')
    return str(sum(f['sides']) * f['depth'] + twice)


@task('cylinder-prism-surface-area', r'lateral surface area of (\d+) .* base are (\d+) \w+, (\d+) \w+ and (\d+) ')
def _(public, m):
    L, a, b, c = map(int, m.groups())
    require(a + b > c and b + c > a and a + c > b, 'A triangle')
    return str(F(L, a + b + c))


@task('cylinder-prism-surface-area', r'is a cube with no top\. Each edge is (\d+) ')
def _(public, m):
    return str(5 * int(m[1]) ** 2)


@task('cylinder-prism-surface-area', r'with no top\. Its base is (\d+) \w+ by (\d+) \w+, and it is (\d+) ')
def _(public, m):
    a, b, c = map(int, m.groups())
    return str(a * b + 2 * a * c + 2 * b * c)


@task('cylinder-prism-surface-area', r'height of (\d+) \w+ and a square base.*\\frac\{(\d+)\}\{(\d+)\}K')
def _(public, m):
    h, ratio = int(m[1]), F(int(m[2]), int(m[3]))
    hits = [s for s in range(1, 200) if 2 * s * s + 8 * s * h == ratio * (2 * s * s + 4 * s * h)]
    require(len(hits) == 1, 'One side length')
    return str(hits[0])


@task('cylinder-prism-surface-area', r'height of (\d+) \w+\. Its base is (\d+) \w+ long and has an area of \$(\d+)([a-z])\$')
def _(public, m):
    h, l, area, v = int(m[1]), int(m[2]), int(m[3]), m[4]
    total = f'{2 * area}{v} + {2 * l * h} + 2*({area}/{l}){v}*{h}'
    return only(public, lambda label: same(label, total, v))


@task('net-surface-area', r'net of a pyramid with a rectangular base')
def _(public, m):
    parts = {e.get('id'): e for e in scene(public)}
    l, w = parts['base']['size']
    total, apex = l * w, []
    for i in range(4):
        (ax, ay), (bx, by), (cx, cy) = parts[f'face{i}']['points']
        total += abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2
        side = math.dist((ax, ay), (bx, by))
        slant = math.dist(((ax + bx) / 2, (ay + by) / 2), (cx, cy))
        # The height of the pyramid, from this face.
        apex.append(slant ** 2 - ((w if side == l and i < 2 else l) / 2) ** 2)
        label = 'on-long' if i < 2 else 'on-short'
        require(parts[label]['text'].startswith(f'{slant:g} '), 'Labelled height')
    require(len(set(apex)) == 1 and apex[0] > 0, 'The faces meet at one point')
    require(parts['length']['text'].startswith(f'{l:g} ') and parts['width']['text'].startswith(f'{w:g} '), 'Labelled base')
    return f'{total:g}'


# ---------- inequalities in two letters ----------
def inequality(tex):
    left, op, right = re.fullmatch(r'(.+?) (<|>|\\le|\\ge) (.+)', tex.strip('$')).groups()
    test = {'<': lambda a, b: a < b, '>': lambda a, b: a > b, '\\le': lambda a, b: a <= b, '\\ge': lambda a, b: a >= b}[op]
    return lambda x, y: test(value(left, x=x, y=y), value(right, x=x, y=y))


def table_pairs(option):
    element, = option['scene']['elements']
    require(element['type'] == 'table', 'A table')
    pairs = [(int(row['label']), row['cells'][0]) for row in element['rows']]
    require(option['label'] == 'x and y pairs: ' + ', '.join(f'({x}, {y})' for x, y in pairs), 'Said as drawn')
    return pairs


@task('inequality-solution-point', r'^Each table gives three pairs')
def _(public, m):
    rules = [inequality(t) for t in re.findall(r'\$([^$]*(?:<|>|\\le|\\ge)[^$]*)\$', public['prompt'])]
    require(len(rules) in (1, 2), 'One or two inequalities')
    hits = [o['id'] for o in public['response']['options'] if all(rule(*p) for rule in rules for p in table_pairs(o))]
    require(len(hits) == 1, 'One table')
    return hits[0]


@task('inequality-solution-point', r'^Which point \$\(x, y\)\$ is a solution of the system \$(.+?)\$ and \$(.+?)\$\?')
def _(public, m):
    rules = [inequality(m[1]), inequality(m[2])]
    return only(public, lambda label: all(rule(*map(int, re.findall(r'-?\d+', label))) for rule in rules))


@task('inequality-solution-point', r'^The point \$\((-?\d+), (-?\d+)\)\$ is a solution of which system')
def _(public, m):
    x, y = int(m[1]), int(m[2])
    return only(public, lambda label: all(inequality(t)(x, y) for t in re.findall(r'\$([^$]+)\$', label)))


# ---------- increasing or decreasing, linear or exponential ----------
def four_ways(public, way, shape):
    require({o['label'] for o in public['response']['options']} == {f'{w} {s}' for w in ('Increasing', 'Decreasing') for s in ('linear', 'exponential')}, 'All four pairs')
    return only(public, lambda label: label == f'{way} {shape}')


def kind_of(values):
    way = 'Increasing' if values[0] < values[-1] else 'Decreasing'
    require(all((b - a) * (values[-1] - values[0]) > 0 for a, b in zip(values, values[1:])), 'One direction')
    steps = {b - a for a, b in zip(values, values[1:])}
    ratios = {F(b) / F(a) for a, b in zip(values, values[1:]) if a}
    require((len(steps) == 1) != (len(ratios) == 1), 'Linear or exponential, not both')
    return way, 'linear' if len(steps) == 1 else 'exponential'


@task('linear-or-exponential', r'^The table shows some values of the function')
def _(public, m):
    element, = scene(public)
    xs = [int(row['label']) for row in element['rows']]
    require(len({b - a for a, b in zip(xs, xs[1:])}) == 1, 'Equal steps')
    return four_ways(public, *kind_of([row['cells'][0] for row in element['rows']]))


def curve_values(fn, xs):
    if fn['f'] == 'poly':
        return [sum(F(str(c)) * F(x) ** i for i, c in enumerate(fn['c'])) for x in xs]
    if fn['f'] == 'exp':
        return [fn['a'] * fn['b'] ** x for x in xs]
    return [fn['a'] * math.sqrt(x - fn.get('h', 0)) + fn.get('k', 0) for x in xs]


@task('linear-or-exponential', r'^The graph of \$y = f\(x\)\$ is shown')
def _(public, m):
    graph, = scene(public)
    fn = graph['curves'][0]['fn']
    values = curve_values(fn, range(-4, 5))
    require((fn['f'] == 'poly' and len(fn['c']) == 2) or fn['f'] == 'exp', 'A line or an exponential')
    return four_ways(public, 'Increasing' if values[0] < values[-1] else 'Decreasing', 'linear' if fn['f'] == 'poly' else 'exponential')


@task('linear-or-exponential', r'at first\. Each \w+ it (increases|decreases) by (.+?)\. Which kind')
def _(public, m):
    return four_ways(public, m[1].capitalize()[:-1].removesuffix('e') + 'ing', 'exponential' if '%' in m[2] else 'linear')


@task('linear-or-exponential', r'^For each value of \$x\$, the value of \$f\(x\)\$ is (?:(\d+) minus )?(\d+)% of \$x\$')
def _(public, m):
    top, rate = int(m[1] or 0), F(int(m[2]), 100) * (-1 if m[1] else 1)
    return four_ways(public, *kind_of([top + rate * x for x in range(1, 6)]))


@task('linear-or-exponential', r'value of \$f\(0\)\$ is (\d+)\. Each time .* is (\d+)% of the value before it')
def _(public, m):
    values = [F(int(m[1]))]
    for _i in range(4):
        values.append(values[-1] * F(int(m[2]), 100))
    return four_ways(public, *kind_of(values))


@task('linear-or-exponential', r'^The graph shows a function from')
def _(public, m):
    graph, = scene(public)
    values = curve_values(graph['curves'][0]['fn'], [i / 4 for i in range(33)])
    require(all(graph['y'][0] - 1e-9 <= v <= graph['y'][1] for v in values), 'The whole graph shows')
    steps = [float(b - a) for a, b in zip(values, values[1:])]
    require(all(s > 0 for s in steps) or all(s < 0 for s in steps), 'One direction')
    linear = max(steps) - min(steps) < 1e-9
    require(linear or max(map(abs, steps)) > 1.5 * min(map(abs, steps)), 'The bend can be seen')
    return only(public, lambda label: label == f"The function is {'linear' if linear else 'nonlinear'} and {'increasing' if steps[0] > 0 else 'decreasing'}.")


# ---------- the rule of a motion ----------
def rule_image(label, x, y):
    left, right = re.fullmatch(r'\$\(x, y\) \\to \((.+), (.+)\)\$', label).groups()
    return value(left, x=x, y=y), value(right, x=x, y=y)


def drawn_motion(public):
    graph = next(e for e in scene(public) if e['type'] == 'graph')
    at = {p['label']: (p['x'], p['y']) for p in graph['points']}
    return [(at[name], at[name + '′']) for name in at if '′' not in name]


def rule_of(public, pairs):
    return only(public, lambda label: all(rule_image(label, *p) == q for p, q in pairs))


@task('transformation-rule-slots', r'is translated to make')
def _(public, m):
    return rule_of(public, drawn_motion(public))


@task('transformation-rule-slots', r'is translated (.+?) to make')
def _(public, m):
    dx = dy = 0
    for n, way in re.findall(r'(\d+) units? (right|left|up|down)', m[1]):
        dx += {'right': int(n), 'left': -int(n)}.get(way, 0)
        dy += {'up': int(n), 'down': -int(n)}.get(way, 0)
    return rule_of(public, [((x, y), (x + dx, y + dy)) for x, y in ((1, 2), (-3, 5))])


@task('transformation-rule-slots', r'is rotated \$(\d+)\^\\circ\$ (clockwise|counterclockwise) about the origin')
def _(public, m):
    turns = int(m[1]) // 90 * (1 if m[2] == 'counterclockwise' else -1) % 4
    def turn(p):
        z = complex(*p) * 1j ** turns
        return round(z.real), round(z.imag)
    return rule_of(public, [(p, turn(p)) for p in ((1, 2), (-3, 5))])


@task('dilation-rule-slots', r'is dilated with the origin as the center to make triangle .* as shown on the grid')
def _(public, m):
    return rule_of(public, drawn_motion(public))


@task('dilation-rule-slots', r'is dilated with the origin as the center to make (.*)Which rule')
def _(public, m):
    side = re.search(r'first figure is (\d+) units long\. .* image is (\d+) units', m[1])
    k = F(int(side[2]), int(side[1])) if side else value(re.search(r'scale factor is \$(.+?)\$', m[1])[1])
    return rule_of(public, [((x, y), (k * x, k * y)) for x, y in ((1, 2), (-3, 5))])


# ---------- two letters ----------
def equal_expression(public):
    given = re.search(r'equivalent to \$(.+)\$\?$', public['prompt'])[1]
    letters = ''.join(sorted(set(re.findall('[a-z]', given))))
    # Simplified: no two terms of the choice have the same letters.
    def simplified(label):
        terms = re.findall(r'(?:[a-z](?:\^\d)?)+', label)
        return len(terms) == len(set(terms)) and '(' not in label
    require(all(simplified(o['label']) for o in public['response']['options']), 'Choices are simplified')
    return only(public, lambda label: same(label, given, letters))


for _template in ('polynomial-addition', 'polynomial-subtraction', 'polynomial-multiplication'):
    TASKS.append((_template, re.compile(r'^Which expression is equivalent to \$'), lambda public, m: equal_expression(public)))


# ---------- scatterplots with no line ----------
def least_squares(points):
    n = len(points)
    mx, my = sum(p[0] for p in points) / n, sum(p[1] for p in points) / n
    m = sum((x - mx) * (y - my) for x, y in points) / sum((x - mx) ** 2 for x, _ in points)
    return m, my - m * mx


def bare_scatter(public):
    graph, = scene(public)
    require('fit' not in graph['scatter'] and not graph.get('lines') and not graph.get('curves'), 'No line is drawn')
    return graph, graph['scatter']['points']


@task('trend-line-equation', r'^The scatterplot shows (\d+) data points\. Which equation is the best linear model')
def _(public, m):
    graph, points = bare_scatter(public)
    require(len(points) == int(m[1]), 'Point count')
    slope, start = least_squares(points)
    found = []
    for o in public['response']['options']:
        rule = o['label'].strip('$').removeprefix('y = ')
        b = value(rule, x=0)
        found.append((abs(float(value(rule, x=1) - b) - slope) * 5 + abs(float(b) - start), o['id']))
    found.sort()
    require(found[0][0] < 0.35 * found[1][0], 'One model is clearly closest')
    return found[0][1]


@task('trend-line-read', r'^Each point in the scatterplot is one of (\d+) .*best prediction of (.+)\?$')
def _(public, m):
    graph, points = bare_scatter(public)
    require(len(points) == int(m[1]), 'Point count')
    slope, start = least_squares(points)
    target = slope * int(re.search(r'\d+', m[2])[0]) + start
    found = sorted((abs(int(o['label'].removeprefix('About ')) - target), o['id']) for o in public['response']['options'])
    require(found[0][0] < 0.4 * found[1][0], 'One prediction is clearly closest')
    return found[0][1]


# ---------- statements about displays ----------
def judged(public, true):
    """The supported statement, or the one that is not, as the prompt asks."""
    prompt = public['prompt']
    want = not re.search(r'not support\?$|not true\?$', prompt)
    return only(public, lambda label: true(label) == want)


def shares(text):
    f = re.search(r'\\frac\{(\d+)\}\{(\d+)\}', text)
    return F(int(f[1]), int(f[2]))


def more_than(word, a, b):
    return a > b if word in ('More', 'greater') else a < b


def dot_groups(public):
    element, = scene(public)
    require(element['type'] == 'dotPlot', 'A dot plot')
    return element['groups']


@task('dot-plot-statement-select', r'^The dot plot shows how many .* each of (\d+) .*\. Each dot is one')
def _(public, m):
    values = dot_groups(public)[0]['values']
    n = len(values)
    require(n == int(m[1]), 'Dots')

    def true(text):
        ints = [int(v) for v in re.findall(r'\d+', re.sub(r'\$.*?\$', '', text))]
        if 'than half' in text:
            return more_than(text.split()[0], 2 * sum(v >= ints[0] for v in values), n)
        if 'frac' in text:
            return shares(text) == F(sum(v <= ints[0] for v in values), n)
        if text.startswith('More'):
            return values.count(ints[0]) > values.count(ints[1])
        if text.startswith('Exactly'):
            return ints[0] == values.count(ints[1]) + values.count(ints[2])
        require(text.startswith('The most common'), text)
        return all(values.count(ints[0]) > values.count(v) for v in set(values) - {ints[0]})
    return judged(public, true)


@task('dot-plot-statement-select', r'random sample of (\d+) .* will fill (\d+) more')
def _(public, m):
    values = dot_groups(public)[0]['values']
    n, future = int(m[1]), int(m[2])
    require(n == len(values), 'Dots')

    def true(text):
        ints = [int(v) for v in re.findall(r'\d+', text)]
        if text.startswith('More'):
            return sum(v in ints[:2] for v in values) > sum(v in ints[2:] for v in values)
        return ints[0] == F(values.count(ints[1]) * future, n)
    return judged(public, true)


@task('histogram-read', r'^The histogram shows .*(?:Which statement|Three of the statements)')
def _(public, m):
    element, = scene(public)
    bins = element['bins']
    total = sum(bins['counts'])

    def between(a, b):
        w, s = bins['width'], bins['start']
        require((a - s) % w == 0 and (b - s) % w == 0, 'Whole bars')
        return sum(c for i, c in enumerate(bins['counts']) if a <= s + i * w and s + (i + 1) * w <= b)
    end = bins['start'] + bins['width'] * len(bins['counts'])

    def true(text):
        ints = [int(v) for v in re.findall(r'\d+', text)]
        if 'than half' in text:
            return more_than(text.split()[0], 2 * between(ints[0], end), total)
        if text.startswith('More'):
            return between(*ints[:2]) > between(*ints[2:])
        return ints[0] == (between(ints[1], end) if 'or more' in text else between(bins['start'], ints[1]))
    return judged(public, true)


def two_groups(public, groups, facts, extra):
    named = {g['label']: g for g in groups}

    def true(text):
        order = sorted((text.index(name), name) for name in named if name in text)
        first = named[order[0][1]]
        second = named[order[1][1]] if len(order) > 1 else None
        if 'symmetric' in text:
            return facts['symmetric'](first) != ('not symmetric' in text)
        found = re.fullmatch(r'The (.+?) is (greater|less) for .+ than for .+\.', text)
        if found:
            return more_than(found[2], facts[found[1]](first), facts[found[1]](second))
        return extra(text, first, second)
    return judged(public, true)


@task('compare-distributions-choice', r'^The box plots show')
def _(public, m):
    element, = scene(public)
    s = lambda g: g['summary']
    facts = {
        'symmetric': lambda g: s(g)[2] - s(g)[1] == s(g)[3] - s(g)[2] and s(g)[1] - s(g)[0] == s(g)[4] - s(g)[3],
        'interquartile range': lambda g: s(g)[3] - s(g)[1],
        'range': lambda g: s(g)[4] - s(g)[0],
        'median': lambda g: s(g)[2],
    }

    def quarter(text, a, b):
        require(text.startswith('At least three fourths'), text)
        return s(a)[1] >= s(b)[2] if 'at or above' in text else s(a)[3] <= s(b)[2]
    return two_groups(public, element['groups'], facts, quarter)


@task('compare-distributions-choice', r'^The dot plots show .*, (\d+) for each\.')
def _(public, m):
    groups = dot_groups(public)
    v = lambda g: sorted(g['values'])
    require(all(len(v(g)) == int(m[1]) for g in groups), 'Dots')
    facts = {
        'symmetric': lambda g: v(g) == sorted(v(g)[0] + v(g)[-1] - x for x in v(g)),
        'range': lambda g: v(g)[-1] - v(g)[0],
        'median': lambda g: v(g)[len(v(g)) // 2],
    }

    def count(text, a, b):
        line = int(re.search(r'at (\d+) or more', text)[1])
        return more_than(text.split()[0], sum(x >= line for x in v(a)), sum(x >= line for x in v(b)))
    return two_groups(public, groups, facts, count)


# ---------- a line and a curve ----------
def pairs_in(label):
    text = label.replace('\\left', '').replace('\\right', '')
    out = []
    for a, b in re.findall(r'\(([^(),]+), ([^(),]+)\)', text):
        out.append((value(a), value(b)))
    require(out, f'No pair in {label}')
    return out


def on_all(public, equations):
    def right(label):
        return all(value(left, x=x, y=y) == value(side, x=x, y=y) for x, y in pairs_in(label) for left, side in equations)
    return only(public, right)


@task('nonlinear-system-solve', r'solution of the system \$(.+?) = (.+?)\$ and \$(.+?) = (.+?)\$\?')
def _(public, m):
    return on_all(public, [(m[1], m[2]), (m[3], m[4])])


@task('nonlinear-system-solve', r'^The graphs of \$f\(x\) = (.+?)\$ and \$g\(x\) = (.+?)\$ meet at two points')
def _(public, m):
    return on_all(public, [('y', m[1]), ('y', m[2])])


@task('nonlinear-system-solve', r'graphs of \$x = (-?\d+)\$ and \$y = (.+?)\$ meet at the point')
def _(public, m):
    return on_all(public, [('x', m[1]), ('y', m[2])])


@task('circle-line-system', r'^Which two points are the solutions of the system \$(.+?) = (.+?)\$ and \$(.+?) = (.+?)\$\?')
def _(public, m):
    require(all(len(set(pairs_in(o['label']))) == 2 for o in public['response']['options']), 'Two points in each choice')
    return on_all(public, [(m[1], m[2]), (m[3], m[4])])


# ---------- scales ----------
def mixed_value(tex):
    whole = re.fullmatch(r'(\d+)?(?:\\frac\{(\d+)\}\{(\d+)\})?', tex)
    return F(int(whole[1] or 0)) + (F(int(whole[2]), int(whole[3])) if whole[2] else 0)


@task('scale-drawing', r'^On .+?, \$(.+?)\$ \w+ represents? \$(.+?)\$ \w+\. .* is \$(.+?)\$ \w+ long\. What is its actual')
def _(public, m):
    small, big, drawn = map(mixed_value, m.groups())
    return only(public, lambda label: mixed_value(re.match(r'\$(.+?)\$', label)[1]) == drawn * big / small)


@task('scale-drawing', r'^The area of .+ is (\d+) square \w+\. Each length .* is \$(.+?)\$ of the actual length')
def _(public, m):
    return str(int(m[1]) * mixed_value(m[2]) ** 2)


@task('dilation-scale-factor', r'is an? (enlargement|reduction) of triangle .* Which could be the scale factor')
def _(public, m):
    return only(public, lambda label: value(label) > 1 if m[1] == 'enlargement' else value(label) < 1)


def rooted(tex):
    """a√k as (a, k); a plain number has k = 1."""
    found = re.fullmatch(r'(\d*)(?:\\sqrt\{(\d+)\})?', tex.strip('$'))
    return int(found[1] or 1), int(found[2] or 1)


@task('similar-triangle-side', r'is \$(\d+\\sqrt.+?)\$ square centimeters\. Every side is multiplied by (\d+) ')
def _(public, m):
    a, k = rooted(m[1])
    want = (a * int(m[2]) ** 2) ** 2 * k
    return only(public, lambda label: rooted(label)[0] ** 2 * rooted(label)[1] == want)


@task('similar-triangle-side', r'is (\d+) square centimeters\. Every side is multiplied by \$(.+?)\$')
def _(public, m):
    c, k = rooted(m[2])
    return only(public, lambda label: rooted(label) == (int(m[1]) * c * c * k, 1))


@task('similar-triangle-side', r'larger \w+ is \$(.+?)\$ times as long .* take (\d+) .* does the (larger|smaller)')
def _(public, m):
    k, total = mixed_value(m[1]), int(m[2])
    small = total / (1 + k * k)
    return str(small if m[3] == 'smaller' else total - small)


@task('circle-dilation-scaling', r'radius of \$(\d+)([a-z])\$ .* radius of \$(\d+)([a-z])\$, .*area of circle \$(.)\$ is how many times the area of circle \$(.)\$')
def _(public, m):
    radii = dict(zip(re.findall(r'[Cc]ircle \$(.)\$ has a radius', public['prompt']), (int(m[1]), int(m[3]))))
    require(m[2] == m[4], 'One letter')
    return only(public, lambda label: value(label) == F(radii[m[5]], radii[m[6]]) ** 2)


# ---------- quadratics ----------
def coefficients(side):
    """a, b, c of a rule in x, from its values at three points."""
    v = [value(side, x=x) for x in (0, 1, -1)]
    a, b = (v[1] + v[2]) / 2 - v[0], (v[1] - v[2]) / 2
    require(value(side, x=5) == a * 25 + b * 5 + v[0], 'A quadratic')
    return a, b, v[0]


@task('quadratic-real-solution-count', r'^Which equation has (no real solutions|exactly one real solution|exactly two distinct real solutions)\?$')
def _(public, m):
    want = {'n': 0, 'o': 1, 't': 2}[m[1].removeprefix('exactly ')[0]]

    def count(label):
        left, right = label.strip('$').split(' = ')
        a, b, c = coefficients(left)
        d = b * b - 4 * a * (c - F(right))
        return 0 if d < 0 else 1 if d == 0 else 2
    return only(public, lambda label: count(label) == want)


@task('quadratic-real-solution-count', r'has integer coefficients and (.+?)\. Which could be the value of \$b\^2 - 4ac\$')
def _(public, m):
    def kind(d):
        if d <= 0:
            return 'no real solutions' if d < 0 else 'one real solution'
        return 'two different real solutions, both ' + ('rational' if math.isqrt(d) ** 2 == d else 'irrational')
    return only(public, lambda label: kind(int(label.strip('$'))) == m[1])


@task('quadratic-parameter-root', r'^In the equation \$(.+?) = 0\$, \$([abc])\$ is an integer.* the (least|greatest) possible value')
def _(public, m):
    k = m[2]

    def none(n):
        a, b, c = coefficients(plain_with(m[1], k, n))
        return a != 0 and b * b - 4 * a * c < 0
    fits = [n for n in range(-400, 401) if (n or k != 'a') and none(n)]
    # It is a limit: past it there are solutions, and before it there are none.
    answer = min(fits) if m[3] == 'least' else max(fits)
    require(-400 < answer < 400, 'There is a limit')
    return str(answer)


def plain_with(tex, letter, n):
    return re.sub(rf'(?<![a-z\\]){letter}(?=x|$| )', f'({n})', tex)


@task('quadratic-from-data', r'zeros at \$x = (-?\d+)\$ and \$x = (-?\d+)\$, where \$a\$ is an integer greater than 1')
def _(public, m):
    p, q = int(m[1]), int(m[2])
    sums = {a - a * (p + q) for a in range(2, 200)}
    return only(public, lambda label: int(label.strip('$')) in sums)


@task('quadratic-from-data', r'vertex at \$\((-?\d+), (-?\d+)\)\$ and crosses the \$x\$-axis at two points')
def _(public, m):
    h, k = int(m[1]), int(m[2])

    def possible(total):
        a = F(total - k, (1 - h) ** 2)  # a(1 - h)² + k is the sum
        return a * k < 0
    return only(public, lambda label: possible(int(label.strip('$'))))


@task('quadratic-from-data', r'parabola \$y = (.*?)x\^2 \+ bx \+ c\$.*\$P\((-?\d+), (-?\d+)\)\$ and \$Q\((-?\d+), (-?\d+)\)\$')
def _(public, m):
    a = {'': 1, '-': -1}.get(m[1]) or int(m[1])
    x1, y1, x2, y2 = map(int, m.groups()[1:])
    b = F((y2 - a * x2 ** 2) - (y1 - a * x1 ** 2), x2 - x1)
    c = y1 - a * x1 ** 2 - b * x1
    graph, = scene(public)
    require([F(str(v)) for v in graph['curves'][0]['fn']['c']] == [c, b, a], 'Drawn as told')
    return str(b * c)


@task('quadratic-from-data', r'vertex at \$\((-?\d+), (-?\d+)\)\$ and passes through \$\((-?\d+), (-?\d+)\)\$')
def _(public, m):
    h, k, x, y = map(int, m.groups())
    return only(public, lambda label: [value(label.strip('$').split(' = ')[1], x=t) for t in (h, x, 2 * h - x)] == [k, y, y])


@task('quadratic-from-data', r'^The table shows three values .*c\|ccc\}x&(.+?)\\\\\\hline f\(x\)&(.+?)\\end')
def _(public, m):
    xs, ys = ([int(v) for v in part.split('&')] for part in m.groups())
    return only(public, lambda label: [value(label.strip('$').split(' = ')[1], x=x) for x in xs] == ys)


# ---------- summaries of data ----------
def summary(values):
    s = sorted(values)
    n = len(s)
    top = max(s.count(v) for v in s)
    common = sorted({v for v in s if s.count(v) == top})
    return {'mean': F(sum(s), n), 'median': F(s[(n - 1) // 2] + s[n // 2], 2), 'mode': common[0] if len(common) == 1 else None, 'range': s[-1] - s[0],
            'least value': s[0], 'greatest value': s[-1]}


def summed_up(public, facts):
    def true(label):
        parts = re.findall(r'the ([a-z ]+?) is ([\d.]+?)(?=,|\.$)', label.lower())
        require(len(parts) == 2, label)
        return all(facts[name] == F(v) for name, v in parts)
    return only(public, true)


@task('measure-meaning-choice', r'^The list shows .* for (\d+) \w+: ([\d, ]+)\.')
def _(public, m):
    values = [int(v) for v in m[2].split(', ')]
    require(len(values) == int(m[1]), 'Counted')
    return summed_up(public, summary(values))


@task('stem-leaf-read', r'Key: \$(\d+) \\mid (\d)\$ means (\d+) .*Which statement')
def _(public, m):
    require(int(m[1]) * 10 + int(m[2]) == int(m[3]), 'Key')
    element, = scene(public)
    return summed_up(public, summary([int(row['label']) * 10 + int(leaf) for row in element['rows'] for leaf in row['cells'][0].split()]))


def variance(v):
    mean = F(sum(v), len(v))
    return sum((x - mean) ** 2 for x in v) / len(v)


@task('standard-deviation-compare', r'^The dot plots show Set A and Set B, with (\d+) values each')
def _(public, m):
    a, b = (sorted(g['values']) for g in dot_groups(public))
    require(len(a) == len(b) == int(m[1]), 'Counted')

    def true(label):
        middle, name, spread = re.fullmatch(r'The medians are (\w+), and the (range|standard deviation)s are (\w+)\.', label).groups()
        size = variance if name == 'standard deviation' else (lambda v: v[-1] - v[0])
        return (a[len(a) // 2] == b[len(b) // 2]) == (middle == 'equal') and (size(a) == size(b)) == (spread == 'equal')
    return only(public, true)


@task('standard-deviation-compare', r'^Which data set has the (greatest|least) standard deviation\?')
def _(public, m):
    found = {o['id']: variance([int(v) for v in o['label'].split(', ')]) for o in public['response']['options']}
    edge = (max if m[1] == 'greatest' else min)(found.values())
    hits = [i for i, v in found.items() if v == edge]
    require(len(hits) == 1, 'One set')
    return hits[0]


@task('simple-probability', r'^The table shows the .* is chosen at random\. What is the probability that it (.+)\?$')
def _(public, m):
    element, = scene(public)
    columns = [c for c in element['columns'] if c != 'Total']
    rows = {row['label']: row['cells'][:len(columns)] for row in element['rows'] if row['label'] != 'Total'}
    if 'Total' in element['columns']:
        require(all(row['cells'][-1] == sum(row['cells'][:-1]) for row in element['rows']), 'Row totals')
        require(element['rows'][-1]['cells'][:-1] == [sum(c) for c in zip(*rows.values())], 'Column totals')
    asked = m[1].lower()
    names = [n for n in [*rows, *columns] if re.search(rf'\b{n.lower()}', asked)]
    # "Grade 1" never stands inside "Grade 10".
    name = max(names, key=len)
    part = sum(rows[name]) if name in rows else sum(row[columns.index(name)] for row in rows.values())
    chance = F(part, sum(map(sum, rows.values())))
    if public['response']['kind'] == 'fraction':
        return str(chance)
    return only(public, lambda label: value(label) == chance)


# ---------- proportional, rules and lines ----------
@task('proportional-rule-choice', r'^Which situation (describes|does not describe) a proportional')
def _(public, m):
    none = r'no entry fee|is empty|starts at home|no money in it|No other rolls|no fee for the visit'
    some = r'an entry fee of \d+|holds \d+ liters at first|starts \d+ miles|with \d+ dollars in it|Another \d+ rolls|a fee of \d+'

    def proportional(label):
        require(bool(re.search(none, label)) != bool(re.search(some, label)), label)
        return bool(re.search(none, label))
    return only(public, lambda label: proportional(label) == (m[1] == 'describes'))


@task('proportional-rule-choice', r'^Each table gives a number of')
def _(public, m):
    hits = [o['id'] for o in public['response']['options'] if len({F(y, x) for x, y in table_pairs(o)}) == 1]
    require(len(hits) == 1, 'One table')
    return hits[0]


@task('proportional-rule-choice', r'^Which statement about the relationship \$y = (.+?)\$ is true')
def _(public, m):
    start = value(m[1], x=0)

    def true(label):
        said = re.fullmatch(r'Its graph crosses the \$y\$-axis at \$\(0, (-?\d+)\)\$, and it is (not )?proportional\.', label)
        return (said[2] is None) == (start == 0) and int(said[1]) == start
    return only(public, true)


@task('proportional-rule-choice', r'^Which graph shows the proportional relationship \$y = (.+?)\$')
def _(public, m):
    k = value(m[1], x=1)
    hits = []
    for o in public['response']['options']:
        c = o['scene']['elements'][0]['curves'][0]['fn']['c']
        if abs(c[0]) < 1e-9 and abs(c[1] - k) < 1e-9:
            hits.append(o['id'])
        for x, y in re.findall(r'\((-?[\d.]+), (-?[\d.]+)\)', o['label']):
            require(abs(c[1] * float(x) + c[0] - float(y)) < 1e-9, 'Said as drawn')
    require(len(hits) == 1, 'One graph')
    return hits[0]


def table_rows(public):
    element, = scene(public)
    return [(int(row['label']), row['cells'][0]) for row in element['rows']]


@task('table-rule-sentence', r'^The table shows pairs of numbers that follow one rule\. Which rule')
def _(public, m):
    rows = table_rows(public)

    def fits(label):
        k = int(re.search(r'\d+', label)[0])
        step = {'A': lambda x: x + k, 'S': lambda x: x - k, 'M': lambda x: x * k, 'D': lambda x: F(x, k)}[label[0]]
        return all(step(x) == y for x, y in rows)
    return only(public, fits)


@task('table-rule-sentence', r'^The table shows a pattern\. .* for (\d+) ')
def _(public, m):
    rows = table_rows(public)
    each = {F(y, x) for x, y in rows}
    require(len(each) == 1, 'One amount for each')
    return only(public, lambda label: value(label) == each.copy().pop() * int(m[1]))


@task('graph-equation-choice', r'^The graph shows a line that passes through points')
def _(public, m):
    graph, = scene(public)
    points = [(p['x'], F(str(p['y']))) for p in graph['points']]
    c = graph['curves'][0]['fn']['c']
    require(all(abs(c[1] * x + c[0] - y) < 1e-9 for x, y in points), 'The points are on the line')
    return only(public, lambda label: all(value(label.strip('$').split(' = ')[1], x=x) == y for x, y in points))


@task('graph-equation-choice', r'crosses the axes at \$\((-?\d+), 0\)\$ and \$\(0, (-?\d+)\)\$.* meet the line \$y = (-?\d+)\$')
def _(public, m):
    a, b, k = map(int, m.groups())
    c = scene(public)[0]['curves'][0]['fn']['c']
    require(abs(c[0] - b) < 1e-9 and abs(c[1] * a + c[0]) < 1e-9, 'Drawn as told')
    return only(public, lambda label: pairs_in(label) == [(F(a) - F(a * k, b), k)])


# ---------- fractions with letters, roots ----------
@task('rational-expression-operation', r'^Which expression is equivalent to \$(.+?)\$(?:, where| for all)')
def _(public, m):
    return equal_fraction(public, m[1])


@task('rational-expression-simplify', r'^Which expression is equivalent to \$(.+?)\$, where')
def _(public, m):
    return equal_fraction(public, m[1])


def equal_fraction(public, given):
    letters = ''.join(sorted(set(re.findall('[a-z]', re.sub(r'\\[a-z]+', '', given)))))
    return only(public, lambda label: same(label, given, letters))


def as_power(tex):
    """A root or power of one letter and a number: (value of the number, exponent)."""
    found = re.fullmatch(r'\\sqrt(?:\[(\d)\])?\{(\d*)([a-z])(?:\^\{(\d+)\})?\}', tex)
    n = int(found[1] or 2)
    number = int(found[2] or 1)
    base = next(b for b in range(1, number + 1) if b ** n == number)
    return base, F(int(found[4] or 1), n)


@task('rational-exponent-product', r'the expression \$(.+?) \\cdot (.+?)\$ is equivalent to \$ax\^b\$.* value of \$([ab])\$')
def _(public, m):
    (a1, b1), (a2, b2) = as_power(m[1]), as_power(m[2])
    return str(a1 * a2 if m[3] == 'a' else b1 + b2)


@task('rational-exponent-product', r'^For all .*\$(\\sqrt.+?) = \([a-z]\^\{(\d+)\}\)\^\{[a-z]\}\$')
def _(public, m):
    return str(as_power(m[1])[1] / int(m[2]))


@task('rational-exponent-product', r'are not 1, and \$(\\sqrt.+?) = (\\sqrt.+?)\$\. If')
def _(public, m):
    return str(as_power(m[2])[1] / as_power(m[1])[1])


@task('rational-exponent-product', r'^What is the value of \$(\\sqrt.+?) \\cdot (\\sqrt.+?)\$')
def _(public, m):
    parts = [re.fullmatch(r'\\sqrt(?:\[(\d)\])?\{(\d+)(?:\^\{(\d+)\})?\}', t) for t in m.groups()]
    n = int(parts[0][1] or 2)
    inside = math.prod(int(p[2]) ** int(p[3] or 1) for p in parts)
    require(int(parts[1][1] or 2) == n, 'Roots of one kind')
    return only(public, lambda label: int(label.strip('$')) ** n == inside)


@task('rational-exponent-product', r'^Which expression is equivalent to \$(\d+)\^\{(.+?)\} \\cdot (\d+)\^\{(.+?)\}\$')
def _(public, m):
    # Compare squares, which are whole numbers.
    square = int(m[1]) ** int(2 * value(m[2])) * int(m[3]) ** int(2 * value(m[4]))

    def equal(label):
        base, exponent = re.fullmatch(r'\$(\d+)\^\{(.+)\}\$', label).groups()
        e = 2 * value(exponent)
        return int(base) ** e.numerator == square ** e.denominator
    return only(public, equal)


# ---------- the coordinate plane ----------
def marked(public):
    return {p['label']: (p['x'], p['y']) for p in scene(public)[0]['points']}


@task('coordinate-point-reading', r'^Point \$P\$ .*exactly (\d+) units (?:(to the right of|to the left of|above|below) \$P\$|from \$P\$)\?')
def _(public, m):
    told = re.search(r'at \$\((-?\d+), (-?\d+)\)\$', public['prompt'])
    px, py = map(int, told.groups()) if told else marked(public)['P']
    n = int(m[1])
    moves = {'to the right of': (n, 0), 'to the left of': (-n, 0), 'above': (0, n), 'below': (0, -n)}
    if m[2]:
        dx, dy = moves[m[2]]
        return only(public, lambda label: pairs_in(label) == [(px + dx, py + dy)])
    return only(public, lambda label: (lambda q: (q[0] - px) ** 2 + (q[1] - py) ** 2 == n * n)(pairs_in(label)[0]))


@task('coordinate-point-reading', r'^Points \$M\$ and \$N\$ are shown .* right triangle')
def _(public, m):
    at = marked(public)

    def right(label):
        p = [at['M'], at['N'], pairs_in(label)[0]]
        dots = [sum((p[(i + 1) % 3][k] - p[i][k]) * (p[(i + 2) % 3][k] - p[i][k]) for k in (0, 1)) for i in range(3)]
        return len(set(p)) == 3 and 0 in dots
    return only(public, right)


@task('coordinate-point-reading', r'^Three corners of rectangle \$(\w{4})\$ .* length of side \$(\w\w)\$')
def _(public, m):
    at = marked(public)
    gone, = set(m[1]) - set(at)
    i = m[1].index(gone)
    a, b, c = (at[m[1][(i + k) % 4]] for k in (1, 2, 3))
    at[gone] = (a[0] + c[0] - b[0], a[1] + c[1] - b[1])
    p, q = (at[name] for name in m[2])
    require(p[0] == q[0] or p[1] == q[1], 'A side of the grid')
    require((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]) == 0, 'Square corners')
    return str(abs(p[0] - q[0]) + abs(p[1] - q[1]))


@task('circle-line-system', r'^Which ordered pair .* of the system \$(x\^2 - y\^2) = (.+?)\$ and \$(.+?) = (.+?)\$\?')
def _(public, m):
    return on_all(public, [(m[1], m[2]), (m[3], m[4])])


@task('standard-deviation-compare', r'^The four test scores of (.+?) are ([\d, ]+)\. The four test scores of (.+?) are ([\d, ]+)\. ')
def _(public, m):
    a, b = ([int(v) for v in m[i].split(', ')] for i in (2, 4))
    require(len(a) == len(b) == 4, 'Four scores')

    def true(label):
        same_mean = 'means are equal' in label
        found = re.search(r'the scores of (.+?) have (the greater|equal) standard', label)
        va, vb = variance(a), variance(b)
        spread = va == vb if found[2] == 'equal' else va > vb if found[1] == m[1] else vb > va
        return spread and (sum(a) == sum(b)) == same_mean
    return only(public, true)


@task('proportional-rule-choice', r'^Which statement describes how')
def _(public, m):
    def true(label):
        parts = re.findall(r'In \$([a-z]) = (.+?)\$, \$[a-z]\$ is (\d+) (times|more than) \$([a-z])\$', label)
        require(len(parts) == 2, label)
        return all(value(rule, **{x: v}) == (int(k) * v if how == 'times' else int(k) + v)
                   for _y, rule, k, how, x in parts for v in (3, 7, 10))
    return only(public, true)
