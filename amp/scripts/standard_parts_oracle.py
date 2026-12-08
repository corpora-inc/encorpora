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
    return public['templateId'] == 'point-on-signed-grid' and public['prompt'].startswith(('Which horizontal number line', 'Which vertical number line', 'Which graph shows $P'))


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
    return location(public)


def review_problem(problem):
    answer = solve(problem['public'])
    require(answer == problem['answer'], 'Incorrect answer')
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
