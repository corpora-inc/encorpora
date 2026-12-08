"""Exact public-rule checks for visibility and area-factor interpretations."""
import json
import re
import sys
from fractions import Fraction
from algebra_one_expr import require, evaluate
from exponential_period_rate_oracle import clean


def handles(public):
    return public['templateId'] == 'structure-meaning' and public['prompt'].startswith(('The four rules below', 'A rectangle has area $A(t)='))


def solve_area(public):
    from number_measurement_gaps_math_oracle import polynomial, pmul
    p = public['prompt'].replace('{,}', '')
    area = re.search(r'A\(t\)=(.+?)\$', p)[1]
    known = re.search(r'Its (width|length) is \$(.+?)\$', p)
    start = Fraction(re.search(r't\\ge (\d+)', p)[1])
    area_poly = polynomial(area.replace('t', 'x'))
    known_poly = polynomial(known[2].replace('t', 'x'))
    options = public['response']['options']
    polys = [polynomial(o['label'].replace('t', 'x')) for o in options]
    require(len(polys) == 4 and len({tuple(sorted(v.items())) for v in polys}) == 4, 'Four different polynomial choices')
    flags = [pmul(v, known_poly) == area_poly for v in polys]
    require(sum(flags) == 1, 'Exactly one side must reproduce the area')
    other = polys[flags.index(True)]
    for side in [known_poly, other]:
        require(set(side) <= {0, 1} and side[1] > 0, 'Positive linear dimension slope')
        require(side.get(0, 0) + side[1] * start > 0, 'Dimension positive on domain')
    length, width = (other, known_poly) if known[1] == 'width' else (known_poly, other)
    require(length[1] >= width[1], 'Dimension ordering fails for large inputs')
    require((length[1] - width[1]) * start + length.get(0, 0) - width.get(0, 0) >= 0, 'Length is shorter than width')
    return options[flags.index(True)]['id']


def solve(public):
    if public['prompt'].startswith('A rectangle has area'):
        return solve_area(public)
    options = public['response']['options']
    require(len(options) == 4 and len({o['label'] for o in options}) == 4, 'Four distinct rules required')
    constants, bases, flags = [], [], []
    for option in options:
        match = re.fullmatch(r'\$f\(x\)=([\d.]+)\((.+)\)\^\{(.+)\}\$', option['label'].replace('{,}', ''))
        require(match is not None, 'Malformed exponential rule')
        coefficient = Fraction(match[1])
        base = evaluate(clean(match[2]), {})
        exponent = clean(match[3])
        at0, at1 = [evaluate(exponent, {'x': x}) for x in (0, 1)]
        require(at1 - at0 == 1 and at0.denominator == 1, 'Shifted exponent must have slope 1')
        require(base > 0 and base != 1, 'Nontrivial positive base')
        constants.append(coefficient * base ** int(at0))
        bases.append(base)
        flags.append(at0 == 0)
    require(len(set(constants)) == len(set(bases)) == 1, 'All four rules must be exactly equivalent')
    require(sum(flags) == 1, 'Exactly one rule must display the initial value')
    coefficients = [Fraction(re.search(r'=([\d.]+)\(', o['label'].replace('{,}', ''))[1]) for o in options]
    require(min(coefficients) < constants[0] < max(coefficients), 'Initial value must not be an extreme coefficient')
    return options[flags.index(True)]['id']


def review_problem(problem):
    expected = solve(problem['public'])
    require(expected == problem['answer'], 'Incorrect structure key')
    return expected


def self_test():
    labels = ['20(2)^{x+1}', '40(2)^{x}', '80(2)^{x-1}', '160(2)^{x-2}']
    public = {'templateId': 'structure-meaning', 'prompt': 'The four rules below', 'response': {'kind': 'choice', 'options': [{'id': str(i), 'label': '$f(x)=' + s + '$'} for i, s in enumerate(labels)]}}
    assert solve(public) == '1'
    area = {'templateId': 'structure-meaning', 'prompt': 'A rectangle has area $A(t)=(3t+4)(t+6)$ square meters for $t\\ge 2$. Its width is $t+6$ meters.', 'response': {'kind': 'choice', 'options': [{'id': str(i), 'label': '$' + s + '$'} for i, s in enumerate(['3t+4', '(3t+4)(t+6)', 't+6', '4t+10'])]}}
    assert solve(area) == '0'


if __name__ == '__main__':
    self_test()
    records = [json.loads(line) for line in sys.stdin if line.strip()]
    for record in records: review_problem(record)
    print(f'{len(records)} structure interpretation cases passed')
