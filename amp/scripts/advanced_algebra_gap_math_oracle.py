"""Independent exact checks from the displayed algebra, before legacy dispatch."""
import json
import re
import sys
from fractions import Fraction as F
from clause_variants_math_oracle import value, require, spans


def clean(text):
    return text.replace('{,}', '').replace('$', '').replace('−', '-')


def handles(public):
    if public['templateId'] == 'exponential-model-value':
        return public['prompt'].startswith('The function is $f(x)=')
    if public['templateId'] == 'rg-exponent-monomial-power':
        return public['prompt'].startswith('For nonzero real ')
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
    if public['templateId'] == 'exponential-model-value':
        rule = clean(pieces[0]).split('=', 1)[1]
        expected = F(0), value(rule.replace('^x', '^{0}'), {'x': F(0)})
        values = [tuple(value(s) for s in clean(o['label']).strip('()').split(',')) for o in public['response']['options']]
        return choose(public, values, lambda v: v == expected)
    if public['templateId'] == 'rg-exponent-monomial-power':
        expected = monomial(pieces[-1])
        values = [monomial(o['label']) for o in public['response']['options']]
        if 'positive exponents' in prompt:
            require(all(not re.search(r'\^\{-', o['label']) for o in public['response']['options']), 'Positive final exponents')
        return choose(public, values, lambda v: v == expected)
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


def monomial(text):
    """Extract Laurent exponents via exact prime valuations, not generator rules.

    The restricted grammar has products, quotients and integer powers only.
    At all ones the value is the coefficient; doubling one variable isolates
    its exponent, including negative exponents. No approximate probes are used.
    """
    text = clean(text)
    stripped = re.sub(r'\^\{-?\d+\}', '', text)
    require('+' not in stripped and not re.search(r'[xyz0-9}]\s*-', stripped), 'Multiplicative monomial grammar')
    env = dict(x=F(1), y=F(1), z=F(1))
    c = value(text, env)
    require(c != 0, 'Nonzero monomial coefficient')
    exponents = []
    for variable in env:
        ratio = value(text, {**env, variable: F(2)}) / c
        e = ratio.numerator.bit_length() - ratio.denominator.bit_length()
        require(ratio == F(2) ** e, 'Exact integer Laurent exponent')
        exponents.append(e)
    for point in [(3, -2, 5), (-2, 5, 3)]:
        result = c
        for x, e in zip(point, exponents): result *= F(x) ** e
        require(value(text, dict(zip(env, map(F, point)))) == result, 'Signed-domain check')
    return c, tuple(exponents)


def self_test():
    require(monomial(r'\frac{12x^{3}y^{-2}}{4x^{5}y}') == (F(3), (-2, -3, 0)), 'Monomial quotient acceptance')
    require(monomial(r'(2x^{-1}y^{2}z)(-3x^{4}y^{-3}z^{2})') == (F(-6), (3, -1, 3)), 'Monomial product acceptance')
    require(monomial(r'(2x^{-2})^{-2}(3x^{-1})') == (F(3, 4), (3, 0, 0)), 'Monomial combined acceptance')
    require(monomial(r'\frac{(4x^2)^{-3}}{x}') == monomial(r'\frac{1}{(4x^2)^3\cdot x}'), 'Trailing denominator factor stays outside the power')
    p = {'templateId': 'absolute-value-transformed-equation',
         'prompt': r'Let $f(x)=|2x-7x|$. Which listed value of $u$ satisfies $f(3)-f(u)=-20$?',
         'response': {'kind': 'choice', 'options': [{'id': str(i), 'label': s} for i, s in enumerate(['$7$', '$35$', '$-4$', '$3$'])]}}
    require(solve(p) == '0', 'Output-difference acceptance')
    p.update(templateId='negative-integer-power', prompt=r'Which expression has the same value as $7^{-3}$?')
    p['response']['options'] = [{'id': str(i), 'label': s} for i, s in enumerate([r'$(\frac{1}{7})^3$', '$-7^3$', '$7^3$', r'$(-\frac{1}{7})^3$'])]
    require(solve(p) == '0', 'Negative-power acceptance')
    p.update(templateId='exponential-model-value', prompt=r'The function is $f(x)=(-12)(3)^x+31$. Which ordered pair is the $y$-intercept of its graph?')
    p['response']['options'] = [{'id': str(i), 'label': s} for i, s in enumerate(['$(0,19)$', '$(0,31)$', '$(0,-12)$', '$(0,43)$'])]
    require(solve(p) == '0', 'Shifted exponential acceptance')
    try:
        review_problem({'public': p, 'answer': '1'})
    except ValueError:
        pass
    else:
        raise ValueError('Corrupted key accepted')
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
