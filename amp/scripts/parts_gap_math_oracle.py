"""Derive standards-part answers from public givens, independently of generators."""
import json
import re
import sys
from fractions import Fraction as F


def require(ok, message):
    if not ok:
        raise AssertionError(message)


def handles(public):
    return public['templateId'] == 'multiply-fractions' and public['response']['kind'] == 'structured-work'


def fractions(text):
    return [F(int(a), int(b)) for a, b in re.findall(r'\\frac\{(\d+)\}\{(\d+)\}', text)]


def measure(text):
    fs = fractions(text)
    whole = re.match(r'^(\d+)\\frac', text)
    return (F(int(whole[1])) if whole else F(0)) + fs[0] if fs else F(text)


def solve(public):
    spans = re.findall(r'\$([^$]+)\$', public['prompt'])
    length, width, tile = map(measure, spans[:3])
    across, down = length / tile, width / tile
    require(across.denominator == down.denominator == 1, 'Whole tiles on each side')
    require(2 <= across <= 12 and 2 <= down <= 12 and across * down <= 96, 'Countable grid')
    scene = public['figure']['scene']
    grid = next(e for e in scene['elements'] if e.get('id') == 'tiles')['d']
    edges = list(zip(grid[::2], grid[1::2]))
    expected = {((x, 0), (x, int(down))) for x in range(int(across)+1)} | {((0, y), (int(across), y)) for y in range(int(down)+1)}
    require({(tuple(a[1:]), tuple(b[1:])) for a, b in edges} == expected, 'Every square boundary drawn')
    options = public['response']['banks'][0]['options']
    values = [fractions(o['label'])[0] * fractions(o['label'])[1] for o in options]
    require(len(set(values)) == 4, 'Four distinct product values')
    hits = [o['id'] for o, v in zip(options, values) if v == length * width]
    require(len(hits) == 1, 'Exactly one correct side product')
    return json.dumps([[str(across * down)], [str(tile * tile)], [str(length * width)], hits], separators=(',', ':'))


def review_problem(problem):
    require(problem['answer'] == solve(problem['public']), 'Private answer agrees with public mathematics')


def self_test():
    require(measure(r'1\frac{3}{5}') == F(8, 5), 'Mixed number')
    require(measure(r'\frac{3}{7}') == F(3, 7), 'Proper fraction')


if __name__ == '__main__':
    self_test()
    count = 0
    for line in sys.stdin:
        if line.strip():
            review_problem(json.loads(line))
            count += 1
    print(f'{count} problems passed')
