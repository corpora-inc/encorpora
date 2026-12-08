"""Independent exact checks from the displayed algebra, before legacy dispatch."""
import json
import re
import sys
from fractions import Fraction as F
from clause_variants_math_oracle import value, require, spans


def clean(text):
    return text.replace('{,}', '').replace('$', '').replace('−', '-')


def handles(public):
    return public['templateId'] == 'absolute-value-transformed-equation' and 'Which listed value of $u$' in public['prompt']


def choose(public, values, predicate):
    options = public['response']['options']
    require(len(options) == len(set(values)) == 4, 'Four distinct mathematical choices')
    hits = [o['id'] for o, v in zip(options, values) if predicate(v)]
    require(len(hits) == 1, f'Exactly one correct choice: {hits}')
    return hits[0]


def solve(public):
    prompt = public['prompt']
    pieces = spans(prompt)
    rule = clean(pieces[0]).split('=', 1)[1]
    condition = re.fullmatch(r'f\((.*?)\)-f\(u\)=(.*)', clean(pieces[-1]))
    require(condition is not None, 'Function-output difference given')
    known, difference = value(condition[1]), value(condition[2])
    output = value(rule, {'x': known})
    values = [value(clean(o['label'])) for o in public['response']['options']]
    return choose(public, values, lambda x: output - value(rule, {'x': x}) == difference)


def review_problem(problem):
    expected = solve(problem['public'])
    require(problem['answer'] == expected, 'Independent key agrees')
    return expected


def self_test():
    p = {'templateId': 'absolute-value-transformed-equation',
         'prompt': r'Let $f(x)=|2x-(7x)|$. Which listed value of $u$ satisfies $f(3)-f(u)=-20$?',
         'response': {'kind': 'choice', 'options': [{'id': str(i), 'label': s} for i, s in enumerate(['$7$', '$35$', '$-4$', '$3$'])]}}
    require(solve(p) == '0', 'Output-difference acceptance')


if __name__ == '__main__':
    self_test()
    count = 0
    for line in sys.stdin:
        if line.strip():
            review_problem(json.loads(line)); count += 1
    print(f'{count} problems passed')
