"""Solve the added geometry tasks from public givens, independently of private models."""
import json
import re
import sys


def require(ok, message):
    if not ok:
        raise ValueError(message)


def handles(public):
    return (public['templateId'] == 'triangle-congruence-criteria'
            and 'Which measurements would decide' in public['prompt'])


def unique(options, predicate):
    require(len(options) == 4, 'Four options required')
    require(len({o['id'] for o in options}) == 4, 'Duplicate option ids')
    require(len({o['label'] for o in options}) == 4, 'Duplicate labels')
    matches = [o['id'] for o in options if predicate(o['label'])]
    require(len(matches) == 1, 'Exactly one mathematically correct option required')
    return matches[0]


def solve(public):
    p = public['prompt']
    pairs = dict(re.findall(r'\$([A-Z]) \\leftrightarrow ([A-Z])\$', p))
    require(len(pairs) == 3, 'Three vertex correspondences')
    givens = re.findall(r'Angles \$([A-Z])\$ and \$([A-Z])\$ each measure (\d+)°', p)
    require(len(givens) == 2 and givens[0][2] != givens[1][2], 'Two distinct acute angle pairs')
    require(all(pairs[a] == b and 20 <= int(n) <= 75 for a, b, n in givens), 'Matching acute angles')
    def sufficient(label):
        sides = re.fullmatch(r'Measure both \$([A-Z]{2})\$ and \$([A-Z]{2})\$\.', label)
        return bool(sides and len(set(sides[1])) == 2
                    and {pairs[x] for x in sides[1]} == set(sides[2]))
    return unique(public['response']['options'], sufficient)


def review_problem(problem):
    expected = solve(problem['public'])
    require(expected == problem['answer'], 'Geometry task key differs from public-givens solution')
    return expected


if __name__ == '__main__':
    rows = [json.loads(line) for line in sys.stdin if line.strip()]
    for row in rows:
        review_problem(row)
    print(f'{len(rows)} problems passed')
