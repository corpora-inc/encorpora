"""What each part of a total equation stands for, derived from the story by
its units: the number in front of a letter goes with one of what the letter
counts, and the product goes with all of them."""
import re
from fractions import Fraction as F

SUPPORTED = frozenset({'total-equation-meaning'})
CHOICE_REVIEW = 'choice-response'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def only(public, right):
    hits = [o['id'] for o in public['response']['options'] if right(o['label'])]
    require(len(hits) == 1, f"{len(hits)} right choices")
    return hits[0]


def equation(text):
    m = re.search(r'\$([\d.]+)x \+ ([\d.]+)y = ([\d.]+)\$', text)
    require(m, 'A total equation')
    return tuple(map(F, m.groups()))


def kinds(prompt):
    """The plural names of what x and y count."""
    m = re.search(r'\$x\$ ([a-z ]+?) and \$y\$ ([a-z ]+?)\.', prompt)
    return m[1], m[2]


def solve(public):
    prompt = public['prompt']
    part = re.search(r'\$([^$]+)\$ stand for\?$', prompt)
    if '$y$' in prompt and 'describes the story' in prompt:
        m, c = map(int, re.search(r'\$y - (\d+)x = (\d+)\$', prompt).groups())
        words = {
            'all': r'^The number of (?:liters used on all|rolls put in all|pencils given to all|dollars paid in all)',
            'one': r'^The number of .* one (?:day|bag|student|week)$',
            'rest': r'and not |dollars left',
        }
        kind = {str(c): 'rest', f'{m}x': 'all', str(m): 'one'}[part[1]]
        require(m != c, 'Two different numbers')
        return only(public, lambda label: bool(re.search(words[kind], label)))
    if part and 'for both. What does' in prompt:
        sizes = re.findall(r'The ([a-z ]+?) has (\d+) \w+, and the ([a-z ]+?) has (\d+) ', prompt)[0]
        a, b, _ = equation(prompt)
        require((a, b) == (int(sizes[1]), int(sizes[3])), 'The numbers are the sizes')
        place = sizes[0] if part[1].endswith('x') else sizes[2]
        whole = part[1] not in ('x', 'y')
        return only(public, lambda label: label.endswith(place) and ('for the whole' in label) == whole)
    first, second = kinds(prompt)
    if part:
        a, b, _ = equation(prompt)
        tex = part[1]
        product = tex[-1] in 'xy'
        name = (first if tex[-1] == 'x' else second) if product else (first if F(tex) == a else second)
        one = singular(name)
        return only(public, lambda label: label.endswith(f'all the {name}') if product else label.endswith(f'one {one}'))
    if 'By how many' in prompt:
        a, b, _ = equation(prompt)
        more, less = re.search(r'one ([a-z ]+?) greater than the .* one ([a-z ]+?)\?$', prompt).groups()
        worth = {singular(first): a, singular(second): b}
        return text(worth[more] - worth[less])
    asked = re.search(r'one ([a-z ]+?)\?$', prompt)[1]
    if 'The graph shows' in prompt:
        total = int(re.search(r'make a total of (\d+) ', prompt)[1])
        graph, = public['figure']['scene']['elements']
        at = {(p['x'] > 0): max(p['x'], p['y']) for p in graph['points']}
        c = graph['curves'][0]['fn']['c']
        require(abs(c[0] - at[False]) < 1e-9 and abs(c[0] + c[1] * at[True]) < 1e-9, 'The line meets the axes there')
        return text(F(total, at[asked == singular(first)]))
    a, b, _ = equation(prompt)
    return text(a if asked == singular(first) else b)


def singular(name):
    return re.sub(r'loaves$', 'loaf', name) if name.endswith('loaves') else name[:-1]


def text(v):
    v = F(v)
    return str(v.numerator) if v.denominator == 1 else format(float(v), 'g')


def review_problem(problem):
    expected = solve(problem['public'])
    require(problem['answer'] == expected, f"{problem['answer']} != {expected}")


def self_test():
    require(singular('round loaves') == 'round loaf' and singular('small crates') == 'small crate', 'Names')
    require(equation('$4x + 2.5y = 90$') == (4, F(5, 2), 90), 'Equation')
    require(text(F(5, 2)) == '2.5' and text(F(8)) == '8', 'Numbers')
