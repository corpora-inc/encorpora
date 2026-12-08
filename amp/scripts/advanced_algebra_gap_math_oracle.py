"""Independent exact checks from the displayed algebra, before legacy dispatch."""
import json
import re
import sys
from fractions import Fraction as F
from clause_variants_math_oracle import value, require, spans


def clean(text):
    return text.replace('{,}', '').replace('$', '').replace('−', '-')


def handles(public):
    if public['templateId'] == 'negative-integer-power':
        return public['prompt'].startswith('Which expression has the same value')
    if public['templateId'] == 'solve-square-cube-equation':
        return public['prompt'].startswith(('Which set contains all real solutions', 'Which listed value of $x$', 'Let $f(x)='))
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
    if public['templateId'] == 'negative-integer-power':
        expected = value(clean(pieces[0]))
        values = [value(clean(o['label'])) for o in public['response']['options']]
        return choose(public, values, lambda v: v == expected)
    if public['templateId'] == 'solve-square-cube-equation':
        if prompt.startswith('Let '):
            rule = clean(pieces[0]).split('=', 1)[1]
            target = value(clean(pieces[-1]).split('=', 1)[1])
        else:
            rule, rhs = clean(pieces[-1]).split('=')
            target = value(rhs)
        k = value(rule, {'x': F(0)})
        a = value(rule, {'x': F(1)}) - k
        square = (target - k) / a
        require(a != 0 and square > 0, 'Nondegenerate positive isolated square')
        all_roots = 'Which set' in prompt
        def roots(label):
            text = clean(label).replace(r'\{', '').replace(r'\}', '')
            return tuple(sorted(value(s) for s in text.split(',')))
        values = [roots(o['label']) for o in public['response']['options']]
        return choose(public, values, lambda xs: (len(xs) == 2 and xs[0] == -xs[1] if all_roots else len(xs) == 1)
                      and all(value(rule, {'x': x}) == target for x in xs))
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
    p.update(templateId='negative-integer-power', prompt=r'Which expression has the same value as $7^{-3}$?')
    p['response']['options'] = [{'id': str(i), 'label': s} for i, s in enumerate([r'$(\frac{1}{7})^3$', '$-7^3$', '$7^3$', r'$(-\frac{1}{7})^3$'])]
    require(solve(p) == '0', 'Negative-power acceptance')
    for prompt, labels in [
        (r'Which set contains all real solutions of $\frac{x^2}{6}=24$?', [r'$\{-12,12\}$', r'$\{-4,4\}$', r'$\{-2,2\}$', r'$\{12\}$']),
        (r'Let $f(x)=2x^2-11$. Which listed input satisfies $f(x)=39$?', ['$5$', '$25$', '$10$', '$-25$']),
    ]:
        p.update(templateId='solve-square-cube-equation', prompt=prompt)
        p['response']['options'] = [{'id': str(i), 'label': s} for i, s in enumerate(labels)]
        require(solve(p) == '0', 'Cleared square acceptance')


if __name__ == '__main__':
    self_test()
    count = 0
    for line in sys.stdin:
        if line.strip():
            review_problem(json.loads(line)); count += 1
    print(f'{count} problems passed')
