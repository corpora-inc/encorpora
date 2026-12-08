"""Exact public-rule checks for visibility and area-factor interpretations."""
import json
import re
import sys
from fractions import Fraction
from algebra_one_expr import require, evaluate
from exponential_period_rate_oracle import clean


def handles(public):
    return public['templateId'] == 'structure-meaning' and public['prompt'].startswith('The four rules below')


def solve(public):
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


if __name__ == '__main__':
    self_test()
    records = [json.loads(line) for line in sys.stdin if line.strip()]
    for record in records: review_problem(record)
    print(f'{len(records)} structure interpretation cases passed')
