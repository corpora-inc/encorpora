"""Unknown numbers in two equal expressions, found by exact evaluation and
search, never by the matching the lesson teaches."""
import re
from fractions import Fraction as F

SUPPORTED = frozenset({'match-coefficients'})
CHOICE_REVIEW = 'choice-response'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def value(tex, **at):
    s = tex.replace('^', '**')
    s = re.sub(r'(\d+)(?=[a-z(])', r'\1*', s)
    s = re.sub(r'([a-z])(?=[a-z(])', r'\1*', s)
    s = re.sub(r'(?<![\w.])(\d+)', r'F(\1)', s)
    return eval(s, {'__builtins__': {}, 'F': F}, {k: F(v) for k, v in at.items()})


def agree(left, right, x, **known):
    return all(value(left, **{x: v}, **known) == value(right, **{x: v}, **known) for v in (-3, -1, 0, 1, 2, 5))


def only(public, right):
    hits = [o['id'] for o in public['response']['options'] if right(o['label'])]
    require(len(hits) == 1, f'{len(hits)} right choices')
    return hits[0]


def solve(public):
    prompt = public['prompt']
    kind = public['response']['kind']
    square = re.search(r'\$\((.+?)\)\^2( = |\$ and \$)(.+?)\$', prompt)
    if square:
        x = re.search(r'values of \$([a-z])\$', prompt)[1]
        k = re.search(r'[+-] ([a-z])$', square[1])[1]
        fits = [n for n in range(1, 60) if agree(f'({square[1]})^2', square[3], x, **{k: n})]
        require(len(fits) == 1, 'One positive value')
        return str(fits[0]) if kind != 'choice' else only(public, lambda label: label == f'${fits[0]}$')
    given = re.search(r'^The expression \$(.+?)\$ is equivalent to \$([a-z])(.+?)\$, where', prompt)
    if given:
        x = next(c for c in given[1] if c.isalpha())
        k = value(given[1], **{x: 2}) / value(given[3].replace(x, x, 1), **{x: 2})
        require(agree(given[1], f'{given[2]}{given[3]}', x, **{given[2]: k}), 'Equal everywhere')
        return str(k)
    middle = re.search(r'^In the equation \$(.+?) = (.+?)\$', prompt)
    if middle:
        x = re.search(r'values of \$([a-z])\$', prompt)[1]
        fits = []
        for m in range(-90, 91):
            # n is settled at the input 1; the other inputs test it.
            n = value(middle[1], **{x: 1}, m=m) - value(middle[2], **{x: 1}, n=0)
            if agree(middle[1], middle[2], x, m=m, n=n):
                fits.append(n)
        require(len(fits) == 1, 'One value')
        return str(fits[0])
    whole = re.search(r'^The expression \$(\d+)([a-z])\^2 \+ b[a-z] ([+-]) (\d+)\$ can be written', prompt)
    if whole:
        lead, last = int(whole[1]), int(whole[4]) * (1 if whole[3] == '+' else -1)
        always = {}
        for k in [d for d in range(-abs(last), abs(last) + 1) if d and last % d == 0]:
            h, j = lead, last // k
            now = {'h': h, 'k': k, 'j': j, 'b': h * j + k}
            for o in public['response']['options']:
                p, q = re.fullmatch(r'\$\\frac\{(\w+)\}\{(\w)\}\$', o['label']).groups()
                top = now[p] if p in now else int(p)
                always.setdefault(o['id'], []).append(top % now[q] == 0)
        hits = [i for i, tests in always.items() if all(tests)]
        require(len(hits) == 1, 'One must be an integer')
        return hits[0]
    form = re.search(r'factor of the form \$(\d+)([a-z]) \+ k\$', prompt)
    a, x = int(form[1]), form[2]
    return only(public, lambda label: any(value(label.strip('$'), **{x: F(-k, a)}) == 0 for k in range(1, 500)))


def review_problem(problem):
    expected = solve(problem['public'])
    require(problem['answer'] == expected, f"{problem['answer']} != {expected}")


def self_test():
    require(value('3x^2 - 5x + kx', x=2, k=4) == 10, 'Evaluation')
    require(agree('(x + k)^2', 'x^2 + 10x + 25', 'x', k=5), 'Square')
