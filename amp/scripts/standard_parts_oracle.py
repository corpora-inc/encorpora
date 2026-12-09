"""Independent task checks from public prompts and scenes, using exact rationals."""
import json
import re
import sys
from fractions import Fraction as F


def require(condition, message):
    if not condition:
        raise ValueError(message)


def number(text):
    text = text.replace('−', '-').strip()
    match = re.fullmatch(r'(-?)\\frac\{(\d+)\}\{(\d+)\}', text)
    return F((-1 if match[1] else 1) * int(match[2]), int(match[3])) if match else F(text)


def handles(public):
    return (public['templateId'] == 'point-on-signed-grid' and public['prompt'].startswith(('Which horizontal number line', 'Which vertical number line', 'Which graph shows $P'))
            or public['templateId'] in ('count-objects', 'statistical-question-distribution-answer') and public['response']['kind'] == 'choice'
            or public['templateId'] == 'fraction-equivalence-choice' and public['prompt'].startswith(('These bars', 'These number lines')))


def equivalence(public):
    prompt = public['prompt']
    pairs = [tuple(map(int, pair)) for pair in re.findall(r'\\frac\{(\d+)\}\{(\d+)\}', prompt)]
    require(len(pairs) == 2, 'Two fraction names')
    (a, b), (c, d) = pairs
    require(0 < a < b and 0 < c < d and a*d == c*b, 'Fractions not equivalent and proper')
    elements = public['figure']['scene']['elements']
    line = 'number lines' in prompt
    if line:
        for row, (n, den) in enumerate(pairs):
            axis = next(e for e in elements if e.get('id') == f'line-{row}')
            point = next(e for e in elements if e.get('id') == f'point-{row}')
            x0, y = axis['from']; x1, _ = axis['to']
            ticks = [e for e in elements if e.get('id', '').startswith(f'tick-{row}-')]
            require(len(ticks) == den+1, 'Tick count')
            require(all(abs(t['at'][0] - (x0+(x1-x0)*i/den)) < 1e-9 and t['at'][1] == y for i,t in enumerate(ticks)), 'Unequal intervals')
            require(abs((point['at'][0]-x0)/(x1-x0) - n/den) < 1e-9 and point['at'][1] == y, 'Wrong endpoint')
            require(x0 == 0 and x1 == 8, 'Different unit lengths')
        truths = {
            'The unit lengths match, and the points are at the same place.': a*d == c*b,
            'The written fractions match, and their total tick counts also match.': a == c and b == d,
            'The points have equal tick counts, and each small step has equal length.': a == c and b == d,
            'The unit lengths differ, and the finer line\'s point is farther from zero.': a*d != c*b and F(max(a,c), max(b,d)) > F(min(a,c), min(b,d)),
        }
    else:
        bar, = elements
        require(bar['type'] == 'fractionBar', 'Expected fraction bars')
        require([(r['shaded'], r['parts']) for r in bar['bars']] == pairs, 'Wrong shaded model')
        require(all(r.get('wholes', 1) == 1 for r in bar['bars']), 'Unequal wholes')
        truths = {
            'The wholes have equal lengths, and the shaded lengths also match.': a*d == c*b,
            'The shaded counts are the same, and the small pieces have equal sizes.': a == c and b == d,
            'The whole piece counts match, and the shaded piece counts also match.': a == c and b == d,
            'The finer bar has more pieces, and its shaded length is also greater.': F(max(a,c), max(b,d)) > F(min(a,c), min(b,d)),
        }
    require(all(o['label'] in truths for o in public['response']['options']), 'Unknown reason')
    matches = [o['id'] for o in public['response']['options'] if truths[o['label']]]
    require(len(matches) == 1, 'Reasons are ambiguous')
    return matches[0]


def measurement(public):
    prompt = public['prompt']
    n = int(re.search(r'each of (\d+)', prompt)[1])
    raw = re.search(r'The recorded values are (.+?)\. Which', prompt)[1]
    values = [F(v) for v in raw.split(', ')]
    require(6 <= n == len(values) <= 12, 'Dataset size')
    if 'timer starts' in prompt:
        bounds, divisor = (1, 15), 1
        fields = ['Waiting time', 'time from joining to receiving lunch', 'nearest minute.']
        require('joins the lunch line' in prompt and 'receives lunch' in prompt, 'Missing timer endpoints')
    elif 'soil surface' in prompt:
        bounds, divisor = (5, 30), 1
        fields = ['Plant height', 'use a ruler from soil to the plant top', 'nearest centimeter.']
        require('top of the plant' in prompt, 'Missing height reference')
    elif 'scale measures' in prompt:
        bounds, divisor = (1, 8), 10
        fields = ['Bag mass', 'weigh each packed bag on a scale', 'nearest 0.1 kilogram.']
        require('with everything inside' in prompt, 'Missing packed condition')
    else:
        require('ten shots' in prompt and 'each successful shot' in prompt, 'Unknown measurement procedure')
        bounds, divisor = (0, 10), 1
        fields = ['Successful shots', "tally successes in each player's ten tries", 'whole shots.']
    require(all(bounds[0] <= v <= bounds[1] and v * divisor % 1 == 0 for v in values), 'Measurement range or precision')
    options = public['response']['options']
    triples = [o['label'].split('; ') for o in options]
    require(all(len(t) == 3 for t in triples), 'Different option form')
    matches = [o['id'] for o, t in zip(options, triples) if t == fields]
    require(len(matches) == 1, 'No unique full measurement plan')
    require(any(t[0] == fields[0] and t[1] != fields[1] and t[2] != fields[2] for t in triples), 'Attribute-only shortcut')
    require(any(t[2] == fields[2] and t[0] != fields[0] and t[1] != fields[1] for t in triples), 'Unit-only shortcut')
    return matches[0]


def count_set(public):
    elements = public['figure']['scene']['elements']
    groups = [[e for e in elements if e.get('id', '').startswith(prefix)] for prefix in ('before-', 'after-')]
    before, after = groups
    require(3 <= len(before) == len(after) <= 20, 'Object conservation')
    for first, second in zip(before, after):
        require(first['type'] == second['type'] == 'point', 'Objects must be drawn')
        require(first['shape'] == second['shape'] and first['color'] == second['color'], 'Object identity changed')
    for group in groups:
        require(len({tuple(e['at']) for e in group}) == len(group), 'Overlapping objects')
        for i, e in enumerate(group):
            for other in group[i+1:]:
                require(sum((a-b)**2 for a,b in zip(e['at'],other['at'])) >= .35, 'Objects too close')
    labels = [e for e in elements if e.get('id', '').startswith('count-')]
    if public['prompt'].startswith('Count this way'):
        require([int(e['text']) for e in labels] == list(range(1, len(before)+1)), 'Invalid first traversal')
        require(len([e for e in elements if e['type'] == 'segment' and e.get('arrow') == 'end']) == 2, 'Missing direction arrows')
    else:
        require(int(re.match(r'\d+', public['prompt'])[0]) == len(before), 'Prompt count differs from figure')
        # A rearrangement, not the same picture shifted down: some object must
        # move at least one object-width relative to the others.
        moves = [(b['at'][0]-a['at'][0], b['at'][1]-a['at'][1]) for a, b in zip(before, after)]
        require(max(max(abs(m[0]-moves[0][0]), abs(m[1]-moves[0][1])) for m in moves) >= 1, 'Objects not rearranged')
    options = public['response']['options']
    counts = [int(re.match(r'\d+', o['label'])[0]) for o in options]
    n = len(before)
    require(set(counts) == {n, n-1, n+1, 2*n}, 'Wrong count distractors')
    return options[counts.index(n)]['id']


def location(public):
    prompt = public['prompt']
    content = re.findall(r'\$([^$]+)\$', prompt)[0]
    pair = content.startswith('P(')
    target = tuple(number(s) for s in content[2:-1].split(',')) if pair else (number(content),)
    candidates = []
    frames = []
    for option in public['response']['options']:
        e, = option['scene']['elements']
        if pair:
            require(e['type'] == 'graph', 'Pair must use a graph')
            p, = e['points']
            value = (F(str(p['x'])), F(str(p['y'])))
            for v, limits in zip(value, [e['x'], e['y']]):
                require(limits[0] <= 0 <= limits[1], 'Missing origin')
                require(limits[0] <= v <= limits[1], 'Point outside grid')
                require(F(str(limits[1] - limits[0])) / F(str(e['grid'])) <= 16, 'Crowded grid')
            require(p['label'] == 'P', 'Point reveals value')
            frames.append([e['x'], e['y'], e['grid'], e['tick']])
        else:
            require(e['type'] == 'numberLine', 'Expected number line')
            p, = e['marks']
            value = (F(str(p['at'])),)
            require(e['min'] <= value[0] <= e['max'], 'Point outside line')
            require(F(str(e['max'] - e['min'])) / F(str(e['step'])) <= 16, 'Crowded number line')
            require((value[0] - F(str(e['min']))) / F(str(e['step'])) % 1 == 0, 'Point off tick')
            require(p['label'] == 'P', 'Point reveals value')
            require(e['orientation'] == ('vertical' if 'vertical' in prompt else 'horizontal'), 'Orientation')
            if F(str(e['step'])) == F(1, 10):
                require(F(str(e['max'] - e['min'])) <= F(8, 5), 'Tenths window too wide')
            require(len(e['labels']) >= 2 and all(int(v) == v for v in e['labels']), 'Whole-unit anchors')
            frames.append([e['min'], e['max'], e['step'], e['labels']])
        candidates.append((option['id'], value))
    require(all(frame == frames[0] for frame in frames), 'Different scales among choices')
    require(len({value for _, value in candidates}) == 4, 'Duplicate points')
    matches = [key for key, value in candidates if value == target]
    require(len(matches) == 1, 'Expected one exact point')
    return matches[0]


def solve(public):
    require(handles(public), 'Unrecognized standard-part task')
    if public['response']['kind'] == 'choice':
        labels = [o['label'] for o in public['response']['options']]
        require(len(set(labels)) == len(labels), 'Duplicate choice labels')
    if public['templateId'] == 'count-objects':
        return count_set(public)
    if public['templateId'] == 'statistical-question-distribution-answer':
        return measurement(public)
    if public['templateId'] == 'fraction-equivalence-choice':
        return equivalence(public)
    return location(public)


def review_problem(problem):
    public = problem['public']
    answer = solve(public)
    require(answer == problem['answer'], f"Mismatch {public['templateId']}/{public['seed']}: got {problem['answer']}, expected {answer}")
    require(set(problem['choiceFeedback']) == {o['id'] for o in problem['public']['response']['options']} - {answer}, 'Feedback coverage')
    return answer


def self_test():
    require(number('-\\frac{3}{4}') == F(-3, 4), 'Fraction reader')
    require(number('−2.5') == F(-5, 2), 'Decimal reader')
    return 'standard parts oracle self-test passed'


if __name__ == '__main__':
    print(self_test())
    for problem in json.load(sys.stdin):
        review_problem(problem)
