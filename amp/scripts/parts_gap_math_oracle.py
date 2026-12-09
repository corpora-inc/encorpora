"""Derive standards-part answers from public givens, independently of generators."""
import json
import re
import sys
from fractions import Fraction as F
from clause_variants_math_oracle import value


def require(ok, message):
    if not ok:
        raise AssertionError(message)


def handles(public):
    return (public['templateId'] == 'multiply-fractions' and public['response']['kind'] == 'structured-work') or (public['templateId'] == 'fraction-line-position' and public['response']['kind'] == 'figure-choice') or (public['templateId'] == 'linear-or-exponential' and 'Write $D=' in public['prompt'])


def fractions(text):
    return [F(int(a), int(b)) for a, b in re.findall(r'\\frac\{(\d+)\}\{(\d+)\}', text)]


def measure(text):
    fs = fractions(text)
    whole = re.match(r'^(\d+)\\frac', text)
    return (F(int(whole[1])) if whole else F(0)) + fs[0] if fs else F(text)


def solve(public):
    if public['templateId'] == 'linear-or-exponential':
        return solve_proof(public)
    if public['templateId'] == 'fraction-line-position':
        return solve_line(public)
    spans = re.findall(r'\$([^$]+)\$', public['prompt'])
    length, width, tile = map(measure, spans[:3])
    require(length * width not in (length, width, tile), 'Area is not a value already supplied by the prompt')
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


def p_add(a, b):
    out = dict(a)
    for monomial, coefficient in b.items():
        out[monomial] = out.get(monomial, F(0)) + coefficient
    return {m: c for m, c in out.items() if c}


def p_mul(a, b):
    out = {}
    for ma, ca in a.items():
        for mb, cb in b.items():
            m = ''.join(sorted(ma + mb))
            out[m] = out.get(m, F(0)) + ca * cb
    return {m: c for m, c in out.items() if c}


class Formal:
    """Exact rational functions of independent symbols; equality is cross multiplication."""
    def __init__(self, number=0, numerator=None, denominator=None):
        self.n = ({'': F(number)} if number else {}) if numerator is None else numerator
        self.d = {'': F(1)} if denominator is None else denominator

    @staticmethod
    def symbol(name):
        return Formal(numerator={name: F(1)})

    def __add__(self, other):
        return Formal(numerator=p_add(p_mul(self.n, other.d), p_mul(other.n, self.d)), denominator=p_mul(self.d, other.d))

    def __neg__(self):
        return Formal(numerator={m: -c for m, c in self.n.items()}, denominator=self.d)

    def __sub__(self, other):
        return self + (-other)

    def __mul__(self, other):
        return Formal(numerator=p_mul(self.n, other.n), denominator=p_mul(self.d, other.d))

    def __truediv__(self, other):
        require(bool(other.n), 'Nonzero formal divisor')
        return Formal(numerator=p_mul(self.n, other.d), denominator=p_mul(self.d, other.n))

    def __eq__(self, other):
        return p_mul(self.n, other.d) == p_mul(other.n, self.d)


def formal(text):
    text = text.replace(' ', '')
    tokens = re.findall(r'\\frac|\\cdot|\\times|\d+|[a-z]|[-+(){}]', text)
    require(''.join(tokens) == text, f'Formal arithmetic tokenization: {text}')
    at = 0
    def peek():
        return tokens[at] if at < len(tokens) else None
    def take():
        nonlocal at
        t = tokens[at]; at += 1
        return t
    def atom():
        t = take()
        if t in ('(', '{'):
            result = expression()
            require(take() == (')' if t == '(' else '}'), 'Matching algebra group')
            return result
        if t == '\\frac':
            return atom() / atom()
        if t == '-':
            return -atom()
        return Formal(int(t)) if t.isdigit() else Formal.symbol(t)
    def term():
        result = atom()
        while peek() and peek() not in ('+', '-', ')', '}'):
            if peek() in ('\\cdot', '\\times'):
                take()
            result = result * atom()
        return result
    def expression():
        result = term()
        while peek() in ('+', '-'):
            op = take(); rhs = term()
            result = result + rhs if op == '+' else result - rhs
        return result
    out = expression()
    require(at == len(tokens), 'All algebra consumed')
    return out


def solve_proof(public):
    prompt = public['prompt']
    general = '$f(x)=mx+c$' in prompt
    h = None if general else int(re.search(r'interval of length (\d+)', prompt)[1])
    base = 'b' if general else re.search(r'\$g\(x\)=(\d+)\\cdot(.+)\^x\$', prompt)[2]
    base_value = None if general else value(base)
    # u=b^x, v=b^h, w=b^(xh). Treating these as formal symbols allows
    # exact cancellation without testing a finite table of starting inputs.
    exponent_pattern = re.compile(re.escape(base) + r'\^(?:\{([^}]+)\}|(x|h))')
    def powers(text):
        text = text.replace(' ', '')
        def replace(match):
            exponent = (match[1] or match[2]).replace('\\cdot', '')
            if exponent == 'x': return 'u'
            if exponent == ('x+h' if general else f'x+{h}'): return '(uv)' if general else f'(u{as_tex(base_value ** h)})'
            if exponent == ('h' if general else str(h)): return 'v' if general else as_tex(base_value ** h)
            if exponent == ('xh' if general else (f'{h}x' if h != 1 else 'x')): return 'w' if general or h != 1 else 'u'
            if exponent == ('x+xh' if general else (f'x+{h}x' if h != 1 else 'x+x')): return '(uw)' if general or h != 1 else '(uu)'
            raise AssertionError(f'Unexpected exponent: {exponent}')
        return exponent_pattern.sub(replace, text)
    if general:
        expected_d, expected_r = formal('mh'), formal('v')
        require('$a\\ne0$' in prompt and '$b>0$' in prompt, 'Nonzero exponential divisor')
    else:
        f = re.search(r'\$f\(x\)=(.*?)\$', prompt)[1]
        c = value(f, {'x': F(0)})
        slope = value(f, {'x': F(1)}) - c
        require(1 <= h <= 3 and base_value > 0 and base_value != 1, 'Allowed interval and base')
        expected_d, expected_r = Formal(slope * h), Formal(base_value ** h)
    arguments = re.split(r'\n\nArgument \d\n', prompt)[1:]
    require(len(arguments) == 4 and len(set(arguments)) == 4, 'Four distinct full arguments')
    # The shared closing claim cannot single out the key; only algebra can.
    require(len({a.rstrip().split('\n')[-1] for a in arguments}) == 1, 'Every argument ends with the same claim')
    hits = []
    for i, argument in enumerate(arguments):
        require(public['response']['options'][i]['label'] == f'Argument {i + 1}', 'Choice names its full argument')
        blocks = re.findall(r'\\begin\{aligned\}([DR])&=(.*?)\\end\{aligned\}', argument, flags=re.S)
        require([name for name, _ in blocks] == ['D', 'R'], 'Difference and factor derivations')
        truths = []
        for (name, chain), expected in zip(blocks, [expected_d, expected_r]):
            parts = chain.split('\\\\&=')
            require(len(parts) == 3, 'Every derivation includes its intermediate expansion')
            values = [formal(powers(p)) for p in parts]
            require(values[0] == expected, f'{name} starts from the given difference or ratio')
            truths.append(all(v == expected for v in values))
        conclusion = 'neither result depends on the starting input' in argument
        if all(truths) and conclusion:
            hits.append(public['response']['options'][i]['id'])
    require(len(hits) == 1, 'Exactly one complete algebraic identity and valid conclusion')
    return hits[0]


def as_tex(q):
    return str(q.numerator) if q.denominator == 1 else f'\\frac{{{q.numerator}}}{{{q.denominator}}}'


def review_problem(problem):
    require(problem['answer'] == solve(problem['public']), 'Private answer agrees with public mathematics')
    public = problem['public']
    if public['templateId'] == 'linear-or-exponential':
        # The worked explanation shows the keyed argument's own derivations.
        index = [o['id'] for o in public['response']['options']].index(problem['answer'])
        keyed = re.split(r'\n\nArgument \d\n', public['prompt'])[index + 1]
        chains = re.findall(r'\$\\begin\{aligned\}.*?\\end\{aligned\}\$', keyed, flags=re.S)
        explanation = '\n'.join(problem['explanation'])
        require(len(chains) == 2 and all(c in explanation for c in chains), 'Explanation shows the keyed derivations')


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
