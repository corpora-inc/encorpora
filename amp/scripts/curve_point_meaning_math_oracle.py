"""What a point of a context graph means, read from the drawn curve and the
names of its axes."""
import re

SUPPORTED = frozenset({'curve-point-meaning'})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def height(fn, x):
    if fn['f'] == 'poly':
        return sum(c * x ** i for i, c in enumerate(fn['c']))
    return fn['a'] * fn['b'] ** x


def solve(public):
    prompt = public['prompt']
    graph, = public['figure']['scene']['elements']
    curve = graph['curves'][0]
    time = re.search(r'for \$x\$ ([a-z]+) after ', prompt)[1]
    require(graph['axisNames'][0].lower() == time, 'The time axis is named')
    options = public['response']['options']
    if 'Based on the graph' in prompt:
        hits = [o['id'] for o in options if abs(float(o['label'].split()[0]) - height(curve['fn'], 0)) < 1e-6]
        require(len(hits) == 1, 'One value at the start')
        return hits[0]
    x, y = re.search(r'\$\((-?[\d.]+), (-?[\d.]+)\)\$', prompt).groups()
    require(abs(height(curve['fn'], float(x)) - float(y)) <= 0.0501, 'The point is on the curve')
    require(curve['domain'][0] <= float(x) <= curve['domain'][1], 'On the drawn part')
    samples = [height(curve['fn'], curve['domain'][1] * i / 200) for i in range(201)]
    require(min(samples) < float(y) + 1e-6 < max(samples) + 2e-6, 'Inside the graph')
    hits = []
    for option in options:
        label = option['label']
        numbers = re.findall(r'\d+(?:\.\d+)?', label)
        if 'changes by' in label or 'starts to fall' in label:
            continue
        if 'greatest' in label or 'least' in label.lower():
            edge = max(samples) if 'greatest' in label else min(samples)
            require(abs(edge - float(y)) > 0.02 * max(samples), 'The point is no extreme')
            continue
        if x == '0':
            ok = numbers == [y] and label.startswith('When ')
        elif y == '0':
            ok = numbers == [x] and bool(re.search(r'reaches the ground|becomes empty|runs out', label))
        else:
            ok = numbers == [x, y] and f'{x} {time} after' in label
        if ok:
            hits.append(option['id'])
    require(len(hits) == 1, f'{len(hits)} right choices')
    return hits[0]


def review_problem(problem):
    expected = solve(problem['public'])
    require(problem['answer'] == expected, f"{problem['answer']} != {expected}")


def self_test():
    require(height({'f': 'poly', 'c': [3, 0, 2]}, 2) == 11, 'Polynomial')
    require(height({'f': 'exp', 'a': 8, 'b': 0.5}, 2) == 2, 'Exponential')
