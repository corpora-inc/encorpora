"""Independently solve displayed period/rate tasks with exact fractions and Decimal roots."""
import json
import re
import sys
from decimal import Decimal, localcontext, ROUND_HALF_UP
from fractions import Fraction
from algebra_one_expr import evaluate, untex, require


def handles(public):
    return public['templateId'] == 'exponential-time-scale' and (
        'F(t)=' in public['prompt'] and 'where $t$ is measured in' in public['prompt'])


def clean(text):
    text = text.replace('{,}', '').replace(',', '').replace('$', '').replace('\\%', '%')
    while re.search(r'\\(?:t)?frac\{([^{}]+)\}\{([^{}]+)\}', text):
        text = re.sub(r'\\(?:t)?frac\{([^{}]+)\}\{([^{}]+)\}', r'((\1)/(\2))', text)
    return text.replace('{', '(').replace('}', ')')


def number(text, env=None):
    return evaluate(clean(text), env or {})


def power(base, exponent):
    with localcontext() as ctx:
        ctx.prec = 50
        return (Decimal(base.numerator) / Decimal(base.denominator)) ** (
            Decimal(exponent.numerator) / Decimal(exponent.denominator))


def solve(public):
    require(handles(public), 'Unknown period/rate prompt')
    p = public['prompt'].replace('{,}', '').replace(',', '')
    m = re.search(r'F\(t\)=(\d+)\(([\d.]+)\)\^((?:\{[^$]+?\})|t)\$', p)
    require(m is not None, 'Missing exponential rule')
    start, base = Fraction(m[1]), Fraction(m[2])
    e = m[3]
    if e.startswith('{'): e = e[1:-1]
    slope = number(e, {'t': 1})
    require(start > 0 and base > 0 and base != 1 and slope > 0, 'Invalid model')
    if 'take to double' in p:
        require(base == 2, 'Doubling model needs base 2')
        return str(1 / slope)
    if 'every $n$ months' in p and public['response']['kind'] == 'fraction':
        expected = 12 / slope
        require(expected not in (1 / slope, 12 * slope, 1 / slope / 12, slope.numerator * slope.denominator), 'Wrong-method collision')
        return str(expected)
    options = public['response']['options']
    require(len(options) == 4 and len({o['label'] for o in options}) == 4, 'Distinct choices required')
    if 'monthly growth factor' in p:
        expected = power(base, Fraction(1, 12)).quantize(Decimal('0.000001'), rounding=ROUND_HALF_UP)
        truths = []
        for o in options:
            c = re.fullmatch(r'\$F\(t\)=(\d+)\(([\d.]+)\)\^\{(.+)\}\$', o['label'].replace('{,}', ''))
            require(c is not None and Fraction(c[1]) == start, 'Monthly model format')
            truths.append(Decimal(c[2]) == expected and number(c[3], {'t': 1}) == 12)
    elif 'every $n$ months' in p:
        expected = 12 / slope
        truths = [number(o['label']) == expected for o in options]
    elif 'closest to $p$' in p:
        expected = 100 * (power(base, slope) - 1)
        values = [Decimal(clean(o['label']).replace('%', '')) for o in options]
        require(len(set(values)) == 4 and all(v == int(v) for v in values), 'Distinct whole percent options')
        distances = [abs(v - expected) for v in values]
        truths = [d == min(distances) for d in distances]
        require(min(distances) <= Decimal('0.5'), 'Must include nearest whole percent')
    else:
        if 'over one year' in p:
            duration = Fraction(12 if 'measured in months' in p else 1)
        else:
            d = re.search(r'over \$(.+?)\$ years?\?', p)
            require(d is not None, 'Missing interval')
            duration = number(d[1])
        factor = power(base, slope * duration)
        expected = 100 * abs(factor - 1)
        require(('decrease' in p) == (factor < 1), 'Wrong change direction')
        values = [Decimal(clean(o['label']).replace('%', '')) for o in options]
        require(len(set(values)) == 4, 'Duplicate rates')
        truths = [abs(v - expected) < Decimal('1e-9') for v in values]
    require(sum(truths) == 1, f'Expected exactly one correct choice: {truths}')
    return options[truths.index(True)]['id']


def review_problem(problem):
    answer = solve(problem['public'])
    if problem['public']['response']['kind'] in ('number', 'fraction'):
        require(Fraction(problem['answer']) == Fraction(answer), 'Incorrect exact period')
    else:
        require(problem['answer'] == answer, 'Incorrect choice key')
    return answer


def self_test():
    # Independently authored boundary and transfer calculations.
    assert power(Fraction('1.44'), Fraction(1, 2)) == Decimal('1.2')
    assert abs(power(Fraction('1.7'), Fraction(1, 3)) - Decimal('1.193483191927337')) < Decimal('1e-14')
    assert power(Fraction('1.06'), Fraction(1, 12)).quantize(Decimal('0.000001')) == Decimal('1.004868')


if __name__ == '__main__':
    self_test()
    records = [json.loads(line) for line in sys.stdin if line.strip()]
    for record in records:
        review_problem(record)
    print(f'{len(records)} exponential period/rate cases passed')
