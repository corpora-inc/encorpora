"""Independent review of the forms growth-model-rewrite gained at version 2.

new-unit           A model given per large time unit (days, hours, weeks,
                   years) is rewritten per small unit. The amount after t small
                   units is computed here from the sentence and the given model:
                   start * exp(ln(b) * t / (unit number * period)). Each choice
                   is read by the Regents Algebra II LaTeX reader and compared
                   at four times; exactly one may agree.
half-life-decimal  The hourly factor of a decimal half-life h. The right base
                   is exp(-ln 2 / h) to four places; the bases must be read
                   apart (a hundredth or more).

The template belongs to regents_algebra_two_math_oracle, which reads the two
stored prompts. This module adds the new prompts in front of that solver, so
the central review, which imports every *_math_oracle.py, checks all four.
It claims no template of its own. To fold it in: call `solve_added` first in
that module's `solve_growth_rewrite`.
"""
import copy
import math
import re
from fractions import Fraction

import regents_algebra_two_math_oracle as base
from regents_algebra_two_math_oracle import require

SUPPORTED = frozenset()
TEMPLATE = 'growth-model-rewrite'

# Small units in one large unit.
UNITS = {('day', 'hour'): 24, ('hour', 'minute'): 60, ('week', 'day'): 7, ('year', 'month'): 12}
VERBS = {'halves': Fraction(1, 2), 'doubles': Fraction(2), 'triples': Fraction(3)}

NEW_UNIT = re.compile(
    r'(?P<lead>.+?) After \$(?P<v>[a-z])\$ (?P<large>[a-z]+)s, (?P<what>.+?) is '
    r'\$f\((?P=v)\)=(?P<start>\d+)\((?P<factor>\d+(?:\.\d+)?)\)\^\{(?P=v)/(?P<period>\d+)\}\$\. '
    r'One (?P=large) is (?P<per>\d+) (?P<small>[a-z]+)s\. '
    r'Which function gives (?P=what) after \$t\$ (?P=small)s\?')
DECIMAL = re.compile(
    r'A sample of (\d+) grams of a substance has a half-life of (\d+\.\d) hours\. '
    r'Which function best models the number of grams \$A\(t\)\$ remaining after \$t\$ hours\? '
    r'Each base is rounded to four decimal places\.')
DECIMAL_CHOICE = re.compile(r'A\(t\)=(\d+)\((\d+\.\d{4})\)\^\{t\}')


def solve_new_unit(public, m):
    options = base.options_of(public)
    per, period = int(m['per']), int(m['period'])
    require(UNITS.get((m['large'], m['small'])) == per, f'One {m["large"]} is not {per} {m["small"]}s')
    factor = Fraction(m['factor'])
    said = re.search(r'\b(halves|doubles|triples)\b.* every (\d+) ([a-z]+)s\.$', m['lead'])
    require(said, 'The first sentence must say how the amount changes and how often')
    require(VERBS[said[1]] == factor, 'The sentence and the model disagree on the factor')
    require(int(said[2]) == period and said[3] == m['large'], 'The sentence and the model disagree on the period')
    start = int(m['start'])
    require(3 <= period <= 12 and period != per, 'Period outside the practiced range')

    def truth(t):
        # t small units are t / per large units, which is t / (per * period) periods.
        return start * math.exp(math.log(float(factor)) * float(t) / (per * period))
    times = [Fraction(1), Fraction(2), Fraction(5), Fraction(12)]
    target = tuple(truth(t) for t in times)
    keys = []
    for option in options:
        label = base.plain(option['label'])
        require(label.startswith('g(t)='), f'Unreadable choice {option["label"]!r}')
        keys.append(tuple(base.attempt(base.ev, label[len('g(t)='):], t=t) for t in times))

    def same(a, b):
        try:
            return all(x is not None and y is not None and abs(float(x) - float(y)) <= 1e-9 * max(1.0, abs(float(y)))
                       for x, y in zip(a, b))
        except OverflowError:
            return False
    answer = base.one_correct(options, keys, target, same)
    # At one whole period the right function has multiplied the start by the factor once.
    whole = base.ev(base.plain(next(o for o in options if o['id'] == answer)['label'])[len('g(t)='):], t=Fraction(per * period))
    require(abs(float(whole) - start * float(factor)) <= 1e-9 * start * float(factor), 'The key misses one whole period')
    return answer


def solve_decimal(public, m):
    options = base.options_of(public)
    start, life = int(m[1]), float(m[2])
    require(2.5 <= life < 18 and m[2][-1] != '0', 'Half-life outside the practiced range')
    right = math.exp(-math.log(2) / life)
    bases = []
    for option in options:
        read = DECIMAL_CHOICE.fullmatch(base.plain(option['label']))
        require(read, f'Unreadable choice {option["label"]!r}')
        require(int(read[1]) == start, 'A choice changes the starting amount')
        bases.append(float(read[2]))
    for i in range(4):
        for j in range(i + 1, 4):
            require(abs(bases[i] - bases[j]) >= 0.01 - 5e-5, f'Bases {bases[i]} and {bases[j]} are too close to tell apart')
    hits = [option['id'] for option, b in zip(options, bases) if abs(b - right) <= 5e-5 + 1e-12]
    require(len(hits) == 1, f'{len(hits)} choices give the hourly factor {right:.6f}')
    # The right base, used for one half-life, leaves about half.
    kept = bases[[o['id'] for o in options].index(hits[0])] ** life
    require(abs(kept - 0.5) < 0.002, 'The key does not halve the sample in one half-life')
    return hits[0]


def solve_added(public, prompt):
    """The option id for a version-2 prompt, or None for a stored prompt."""
    m = NEW_UNIT.fullmatch(prompt)
    if m:
        return solve_new_unit(public, m)
    m = DECIMAL.fullmatch(prompt)
    if m:
        return solve_decimal(public, m)
    return None


_stored = base.DISPATCH[TEMPLATE]
if getattr(_stored, '__module__', None) != __name__:
    def solve_growth_rewrite(public, prompt, _stored=_stored):
        added = solve_added(public, prompt)
        return added if added is not None else _stored(public, prompt)
    base.DISPATCH[TEMPLATE] = solve_growth_rewrite


def solve(public):
    require(False, f'{public.get("templateId")}: reviewed through regents_algebra_two_math_oracle')


def review_problem(problem):
    return solve(problem['public'])


def _make(prompt, labels, answer):
    return base.make(TEMPLATE, prompt, labels, answer)


def self_test():
    unit = _make(
        'A weed killer breaks down in soil. The amount left halves every 5 days. After $d$ days, the amount of weed killer left, '
        'in grams, is $f(d)=80(0.5)^{d/5}$. One day is 24 hours. Which function gives the amount of weed killer left, in grams, '
        'after $t$ hours?',
        ['$g(t)=80(0.5)^{t/24}$', '$g(t)=80\\left(0.5^{1/120}\\right)^{t}$', '$g(t)=80\\left(0.5^{24/5}\\right)^{t}$',
         '$g(t)=80\\left(0.5^{1/24}\\right)^{5t}$'], 'option-b')
    grows = _make(
        'A patch of algae on a pond triples in area every 4 weeks. After $w$ weeks, the area of the patch, in square meters, '
        'is $f(w)=5(3)^{w/4}$. One week is 7 days. Which function gives the area of the patch, in square meters, after $t$ days?',
        ['$g(t)=5\\left(3^{1/4}\\right)^{t}$', '$g(t)=5\\left(3^{7}\\right)^{t/4}$', '$g(t)=5(3)^{t/7}$',
         '$g(t)=5\\left(3^{1/28}\\right)^{t}$'], 'option-d')
    decimal = _make(
        'A sample of 200 grams of a substance has a half-life of 8.5 hours. Which function best models the number of grams '
        '$A(t)$ remaining after $t$ hours? Each base is rounded to four decimal places.',
        ['$A(t)=200(0.9412)^{t}$', '$A(t)=200(1.0850)^{t}$', '$A(t)=200(0.9217)^{t}$', '$A(t)=200(0.1176)^{t}$'], 'option-c')
    stored = _make(
        'A sample of 80 grams of a substance has a half-life of 6 hours. Which function gives the number of grams $A(t)$ '
        'remaining after $t$ hours?',
        ['$A(t)=80\\left(\\dfrac12\\right)^{6t}$', '$A(t)=80\\left(\\dfrac12\\right)^{t/6}$',
         '$A(t)=80\\left(\\dfrac1{6}\\right)^{t}$', '$A(t)=80\\left(1-\\dfrac12\\right)^{t}$'], 'option-b')
    good = [unit, grows, decimal, stored]
    for problem in good:
        require(base.solve(problem['public']) == problem['answer'], f'Fixture: {problem["public"]["prompt"][:60]}')
        base.review_problem(problem)

    def broken(problem, edit):
        changed = copy.deepcopy(problem)
        edit(changed['public'])
        try:
            base.solve(changed['public'])
        except (ValueError, KeyError, ZeroDivisionError):
            return
        raise ValueError(f'A broken problem passed: {changed["public"]["prompt"][:60]}')

    def label(index, text):
        def edit(public):
            public['response']['options'][index]['label'] = text
        return edit

    def prompt(old, new):
        def edit(public):
            require(old in public['prompt'], f'Mutation text {old!r} not in the fixture')
            public['prompt'] = public['prompt'].replace(old, new)
        return edit
    # No choice is right; two choices are one function; a false unit fact;
    # the sentence and the model disagree; a second right base; bases too close.
    broken(unit, label(1, '$g(t)=80\\left(0.5^{1/29}\\right)^{t}$'))
    broken(unit, label(0, '$g(t)=80\\left(0.5^{1/60}\\right)^{t/2}$'))
    broken(unit, prompt('One day is 24 hours', 'One day is 12 hours'))
    broken(unit, prompt('halves every 5 days', 'halves every 6 days'))
    broken(grows, prompt('triples in area', 'doubles in area'))
    broken(grows, label(0, '$g(t)=5\\left(3^{7/4}\\right)^{t}$'))
    broken(decimal, label(2, '$A(t)=200(0.9271)^{t}$'))
    broken(decimal, label(0, '$A(t)=200(0.9290)^{t}$'))
    broken(decimal, label(1, '$A(t)=250(1.0850)^{t}$'))
    require(solve_added(stored['public'], stored['public']['prompt']) is None, 'A stored prompt is left to the stored solver')
    return len(good) + 10


if __name__ == '__main__':
    print(f'growth model units oracle: {self_test()} checks passed')
