"""Exponential least squares on (x, ln y), computed from the printed table
with 40-digit decimals and raw sums."""
import json
import re
from decimal import Decimal as D, ROUND_HALF_UP, getcontext

getcontext().prec = 40
SUPPORTED = frozenset({'exponential-regression-fit', 'exponential-regression-choice'})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def rounded(v, digits):
    scaled = abs(v) * 10 ** digits
    require(abs(scaled % 1 - D('0.5')) > D('0.02'), 'Too close to a rounding tie')
    return v.quantize(D(1).scaleb(-digits), rounding=ROUND_HALF_UP)


def fit(xs, logs):
    n = len(xs)
    sx, sl = sum(xs), sum(logs)
    m = (n * sum(x * l for x, l in zip(xs, logs)) - sx * sl) / (n * sum(x * x for x in xs) - sx * sx)
    return ((sl - m * sx) / n).exp(), m.exp()


def short(v):
    text = format(v, 'f')
    return text.rstrip('0').rstrip('.') if '.' in text else text


def solve(public):
    table, = public['figure']['scene']['elements']
    rows = {row[0]: [D(v) for v in row[1:]] for row in table['rows']}
    xs, ys = rows['x'], rows['y']
    require(len(xs) == len(ys) >= 5 and all(y > 0 for y in ys), 'Positive data')
    a, b = fit(xs, [y.ln() for y in ys])
    A, B = rounded(a, 1), rounded(b, 2)
    prompt = public['prompt']
    if public['templateId'] == 'exponential-regression-fit':
        logs = rows['ln y']
        require(all(abs(l - y.ln()) <= D('0.00005') for l, y in zip(logs, ys)), 'The logarithms are right')
        a4, b4 = fit(xs, logs)
        require((rounded(a4, 1), rounded(b4, 2)) == (A, B), 'The printed logarithms give the same numbers')
        require('nearest tenth' in prompt and 'nearest hundredth' in prompt and 'rounded equation' in prompt, 'Rounding is stated')
        at = int(re.search(r'for \$x = (\d+)\$', prompt)[1])
        return json.dumps([[short(A)], [short(B)], [short(rounded(A * B ** at, 0))]], separators=(',', ':'))
    options = public['response']['options']
    if 'Which equation' in prompt:
        def miss(label):
            p, q = map(D, re.fullmatch(r'\$y = ([\d.]+)\(([\d.]+)\)\^x\$', label).groups())
            return sum((y.ln() - (p * q ** x).ln()) ** 2 for x, y in zip(xs, ys))
        found = sorted((miss(o['label']), o['id']) for o in options)
        require(found[0][0] * 9 < found[1][0], 'One equation is clearly best')
        return found[0][1]
    at = int(re.search(r'for \$x = (\d+)\$\?$', prompt)[1])
    target = a * b ** at
    found = sorted((abs(D(o['label'].removeprefix('About ')).ln() - target.ln()), o['id']) for o in options)
    require(found[0][0] < D('0.08') and found[0][0] * 2 < found[1][0], 'One value is clearly closest')
    return found[0][1]


def review_problem(problem):
    expected = solve(problem['public'])
    require(problem['answer'] == expected, f"{problem['answer']} != {expected}")


def self_test():
    a, b = fit([D(0), D(1), D(2), D(3)], [D(v).ln() for v in ('4.0', '5.9', '9.1', '13.4')])
    require(rounded(a, 1) == D('4.0') and rounded(b, 2) == D('1.50'), 'Lesson example')
