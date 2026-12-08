"""Derive standards-part answers from public givens, independently of generators."""
import json
import re
import sys
from fractions import Fraction as F


def require(ok, message):
    if not ok:
        raise AssertionError(message)


def handles(public):
    return (public['templateId'] == 'multiply-fractions' and public['response']['kind'] == 'structured-work') or (public['templateId'] == 'fraction-line-position' and public['response']['kind'] == 'figure-choice')


def fractions(text):
    return [F(int(a), int(b)) for a, b in re.findall(r'\\frac\{(\d+)\}\{(\d+)\}', text)]


def measure(text):
    fs = fractions(text)
    whole = re.match(r'^(\d+)\\frac', text)
    return (F(int(whole[1])) if whole else F(0)) + fs[0] if fs else F(text)


def solve(public):
    if public['templateId'] == 'fraction-line-position':
        return solve_line(public)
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


def solve_line(public):
    prompt = public['prompt']
    unit = 'splits it' in prompt
    b = fractions(prompt)[0].denominator
    a = 1 if unit else int(re.search(r'shows (\d+) steps', prompt)[1])
    require(b in (2, 3, 4, 6, 8), 'Grade-three fractional unit')
    hits, signatures = [], []
    for i, option in enumerate(public['response']['options']):
        require(option['id'] == f'option-{"abcd"[i]}', 'Ordered neutral picture letters')
        elements = option['scene']['elements']
        if unit:
            axis = next(e for e in elements if e['type'] == 'segment')
            require(axis['from'] == [-0.07, 0] and axis['to'] == [1.07, 0], 'Identical whole scale bounds')
            point = next(e for e in elements if e['type'] == 'point')['at'][0]
            positions = sorted(e['at'][0] for e in elements if e['type'] == 'tick')
            require(positions[0] == 0 and positions[-1] == 1, 'Unit endpoints')
            lengths = [y - x for x, y in zip(positions, positions[1:])]
            valid = len(lengths) == b and all(abs(v - 1/b) < 1e-9 for v in lengths) and abs(point - 1/b) < 1e-9
            signatures.append((tuple(positions), point))
        else:
            line = next(e for e in elements if e['type'] == 'numberLine')
            require(line['min'] == 0 and line['max'] == (1 if a <= b else 2), 'Common whole scale')
            point = line['marks'][0]['at']
            require(0 <= point <= line['max'] and line['marks'][0]['label'] == 'P', 'Point on line without numeric answer label')
            jumps = line['hops']
            valid = len(jumps) == a and all(abs(h['from'] - j/b) < 1e-9 and abs(h['by'] - 1/b) < 1e-9 for j, h in enumerate(jumps)) and abs(point - a/b) < 1e-9
            require(all(0 <= h['from'] < h['from'] + h['by'] <= line['max'] + 1e-9 for h in jumps), 'Every jump stays on the line')
            require(abs(jumps[-1]['from'] + jumps[-1]['by'] - point) < 1e-9, 'P marks last landing')
            signatures.append((tuple((h['from'], h['by']) for h in jumps), point))
        if valid:
            hits.append(option['id'])
    require(len(set(signatures)) == 4, 'Four distinct drawable constructions')
    require(len(hits) == 1, 'Exactly one valid construction')
    return hits[0]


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
