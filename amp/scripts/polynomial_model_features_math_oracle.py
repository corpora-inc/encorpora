"""Re-derive model features from public givens, never generator metadata."""
import copy
import math
import re
from fractions import Fraction as Q
from model_features_oracle_helpers import check_figure, close, graph_of, plain, require, review, run_cases, unique_answer, value

SUPPORTED = frozenset({'polynomial-model-features'})
CHOICE_REVIEW = SUPPORTED


def solve(public):
    prompt = plain(public['prompt'])
    options = public['response']['options']
    box = re.search(r'(\d+)-inch square sheet', prompt)
    sketch = public['response']['kind'] == 'figure-choice'
    if box:
        s = Q(box[1])
        end, peak_x = s / 2, s / 6
        volume = lambda x: x * (s - 2 * x) ** 2
        peak = volume(peak_x)
        # Differentiate the expanded cubic: 12x² - 8sx + s².
        derivative = lambda x: 12*x*x - 8*s*x + s*s
        require(derivative(peak_x) == 0 and derivative(peak_x / 2) > 0 and derivative((peak_x + end) / 2) < 0, 'Peak derivation')
        if sketch:
            truths = []
            windows = []
            for o in options:
                g = graph_of(o['scene'])
                windows.append((g['x'], g['y'], g['tick'], g['axisNames']))
                fn = g['curves'][0]['fn']
                truths.append(all(close(value(fn, x), volume(x)) for x in [0, end/4, peak_x, end/2, 3*end/4, end]))
            require(all(w == windows[0] for w in windows), 'Unequal option scales')
        else:
            check_figure(public, volume, [i*s/12 for i in range(7)])
            truths = []
            for o in options:
                label = plain(o['label'])
                if 'highest point' in prompt:
                    cut = re.fullmatch(r'A cut of ([\d.]+) inches gives (?:the greatest volume|a volume of),? ([\d.]+) cubic inches\.', label)
                    if cut:
                        x, y = map(Q, cut.groups())
                        truths.append(x == peak_x and y == peak)
                    elif 'stays at' in label:
                        truths.append(volume((peak_x + end)/2) == peak)
                    elif 'largest cut' in label:
                        truths.append(False)  # The usable interval is open and has no largest member.
                    else:
                        raise ValueError('Unknown maximum statement: ' + label)
                elif 'volume increases' in prompt:
                    interval = re.fullmatch(r'([\d.]+) < ([xV]) < ([\d.]+) (?:inches|cubic inches)', label)
                    require(interval is not None, 'Unreadable interval')
                    truths.append(interval[2] == 'x' and Q(interval[1]) == 0 and Q(interval[3]) == peak_x)
                elif 'mean for the box' in prompt:
                    if 'leaves no base width' in label:
                        x = Q(re.search(r'An? (\d+)-inch cut', label)[1])
                        truths.append(s-2*x == 0 and volume(x) == 0)
                    elif 'tall at its greatest' in label:
                        truths.append(Q(re.search(r'is (\d+) inches', label)[1]) == peak_x)
                    elif 'With no cut' in label:
                        truths.append(Q(re.search(r'is (\d+) cubic', label)[1]) == volume(0))
                    elif label.startswith('A base '):
                        # Base width w comes from the cut (s - w) / 2.
                        w = Q(re.search(r'A base (\d+) inches wide', label)[1])
                        truths.append(volume((s - w) / 2) == 0)
                    else:
                        raise ValueError('Unknown zero statement')
                else:
                    raise ValueError('Unknown box question')
    else:
        if sketch:
            p, q = map(Q, re.search(r'ground level (\d+) meters.*?tunnel until (\d+) meters', prompt).groups())
            truths, windows = [], []
            for o in options:
                g = graph_of(o['scene'])
                windows.append((g['x'], g['y'], g['tick'], g['axisNames']))
                fn = g['curves'][0]['fn']
                truths.append(all(close(value(fn, x), 0) for x in [0,p,q]) and value(fn,p/2)>0 and value(fn,(p+q)/2)<0 and value(fn,q+1)>0)
            require(all(w == windows[0] for w in windows), 'Unequal option scales')
        else:
            p, q, m = map(Q, re.search(r'\\frac\{x\(x - (\d+)\)\(x - (\d+)\)\}\{(\d+)\}', prompt).groups())
            height = lambda x: x * (x-p) * (x-q) / m
            check_figure(public, height, [Q(x) for x in range(0,int(q)+1,2)] + [q+1])
            truths = []
            for o in options:
                label = plain(o['label'])
                if 'all distances where the track' in prompt:
                    pairs = re.findall(r'([\d.]+) < x (?:<|\\le) ([\d.]+)', label)
                    intervals = [(Q(a), Q(b)) for a,b in pairs]
                    truths.append(intervals == [(0,p),(q,q+1)] and '\\le' in label)
                elif 'What do the zeros' in prompt:
                    if 'at ground level' in label:
                        xs = list(map(Q, re.findall(r'(\d+) meters', label)))
                        truths.append(xs == [p,q] and all(height(x)==0 for x in xs))
                    elif 'highest and lowest' in label:
                        truths.append(False)  # Both are simple zeros with nonzero slope.
                    elif 'above ground level there' in label:
                        truths.append(height(p)==p and height(q)==q)
                    elif 'meters deep' in label:
                        low_x = (float(p+q) + math.sqrt(float(p*p-p*q+q*q))) / 3
                        depth = Q(re.search(r'is (\d+) meters', label)[1])
                        truths.append(close(-height(low_x), depth))
                    else:
                        raise ValueError('Unknown ground statement')
                else:
                    raise ValueError('Unknown track question')
    return unique_answer(public, truths)


def review_problem(problem):
    return review(problem, solve)


def self_test():
    s = Q(30)
    require(s/6 * (s-2*s/6)**2 == 2000, 'Box maximum fixture')
    require(Q(9) * (9-4) * (9-8) / 5 == 9, 'Track endpoint fixture')
    # Distinguish a halfway peak, a reflected curve, and the swapped double zero.
    def graph(cs):
        return {'elements':[{'type':'graph','axisNames':['Cut (in)','Volume (in³)'], 'x':[0,9], 'y':[-500,500], 'tick':[3,216], 'curves':[{'fn':{'f':'poly','c':cs}}]}]}
    pub = {'templateId':next(iter(SUPPORTED)), 'prompt':'A box is made from an 18-inch square sheet.', 'response':{'kind':'figure-choice','options':[
        {'id':'a','label':'First curve','scene':graph([0,324,-72,4])},
        {'id':'b','label':'Second curve','scene':graph([0,192,-64/3])},
        {'id':'c','label':'Third curve','scene':graph([0,0,36,-4])},
        {'id':'d','label':'Fourth curve','scene':graph([0,-324,72,-4])}]}}
    require(solve(pub)=='a', 'Independent sketch fixture')
    bad = copy.deepcopy(pub)
    bad['response']['options'][1]['scene'] = copy.deepcopy(bad['response']['options'][0]['scene'])
    try:
        solve(bad)
    except ValueError:
        return {'fixtures':3, 'duplicateCorrectRejected':True}
    raise AssertionError('Duplicate correct graph accepted')


if __name__ == '__main__':
    run_cases(solve, review_problem, self_test)
