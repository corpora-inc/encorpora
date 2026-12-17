"""Prove each displayed pair equal or unequal as exact polynomials."""
import json
import sys
from algebra_one_expr import require


def handles(public):
    return public['templateId'] == 'equivalent-expressions-check' and public['prompt'].startswith('Which pair contains expressions')


def solve(public):
    # Import lazily: the original family also delegates its added pair surface here.
    from number_measurement_gaps_math_oracle import polynomial
    options = public['response']['options']
    require(len(options) == 4 and len({o['label'] for o in options}) == 4, 'Four distinct pairs required')
    truths = []
    for option in options:
        sides = option['label'].strip('$').split(r'\quad\text{and}\quad')
        require(len(sides) == 2, 'Two expressions per choice')
        truths.append(polynomial(sides[0]) == polynomial(sides[1]))
    require(sum(truths) == 1, f'Expected one equal pair, found {truths}')
    return options[truths.index(True)]['id']


def review_problem(problem):
    expected = solve(problem['public'])
    require(problem['answer'] == expected, 'Incorrect equivalent-pair key')
    return expected


def self_test():
    from number_measurement_gaps_math_oracle import polynomial
    original = r'\frac{3}{4}(8x + 12) + x'
    assert polynomial(original) == polynomial('7x + 9')
    for wrong in ['7x + 12', '6x + 9', '9x + 9']:
        assert polynomial(original) != polynomial(wrong)
    # A single matching input is not polynomial equality.
    assert polynomial('4x + 7') != polynomial('7x + 7')


if __name__ == '__main__':
    self_test()
    records = [json.loads(line) for line in sys.stdin if line.strip()]
    for record in records: review_problem(record)
    print(f'{len(records)} fractional expression pair cases passed')
