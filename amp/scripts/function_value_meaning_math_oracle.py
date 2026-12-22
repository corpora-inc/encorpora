"""The sentence a statement f(a) = b makes, derived from what the prompt says
the input and the output are. A choice is right when it gives the output's
quantity the value b at the input a, and speaks of no change."""
import re

SUPPORTED = frozenset({'function-value-meaning'})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


CHANGE = re.compile(r'changes? by|grew by|grows by|greater than|greatest')


def solve(public):
    prompt = public['prompt']
    a, sign, b = re.search(r'best meaning of \$[A-Za-z]\((\d+)\) (=|\\approx) (\d+)\$\?$', prompt).groups()
    require(a != b, 'Two different numbers')
    year = re.search(r'years after (\d{4})\. Which', prompt)
    size = re.search(r'when its ([a-z ]+) is \$[a-z]\$ ([a-z]+)\. Which', prompt)
    hits = []
    for option in public['response']['options']:
        label = option['label']
        require(('about ' in label) == (sign != '='), 'About matches the sign')
        numbers = re.findall(r'\d+', label)
        if CHANGE.search(label):
            continue
        if year:
            ok = numbers == [str(int(year[1]) + int(a)), b]
        elif size:
            ok = numbers == [a, b] and label.startswith(f'If the {size[1]}') and f'{a} {size[2]}, its' in label
        elif a == '0':
            ok = numbers == [b] and label.startswith('When ')
        else:
            unit = re.search(r'\$[a-z]\$ ([a-z]+) after', prompt)[1]
            ok = numbers == [a, b] and label.startswith(f'At {a} {unit} after')
        if ok:
            hits.append(option['id'])
    if size:
        rule = re.search(r'\([a-z]\) = (.+?)\$ gives', prompt)[1]
        n = int(a)
        made = {'w(w + 5)': n * (n + 5), '2w^2': 2 * n * n, 's^3': n ** 3, '\\frac{1}{2}b(b + 4)': n * (n + 4) // 2}[rule]
        require(made == int(b), 'The rule gives the output')
    require(len(hits) == 1, f'{len(hits)} right choices')
    return hits[0]


def review_problem(problem):
    expected = solve(problem['public'])
    require(problem['answer'] == expected, f"{problem['answer']} != {expected}")


def self_test():
    require(CHANGE.search('the height changes by 4') and not CHANGE.search('the height is 4'), 'Change words')
