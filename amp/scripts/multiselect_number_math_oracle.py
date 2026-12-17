"""Independent oracle for the select-all number families.

Every statement is evaluated from its own displayed numbers in exact
arithmetic (Fraction, Decimal); generated answers, explanations and hints
never enter `verdicts`. Rounding is half-up, the convention the prompts use.
"""
import re
from decimal import Decimal, ROUND_HALF_UP, getcontext
from fractions import Fraction

import multiselect_oracle_kit as kit
from multiselect_oracle_kit import require, strip_commas, whole_numbers, options_of

getcontext().prec = 60
SUPPORTED = frozenset({
    'place-value-forms-select', 'equivalent-fractions-select', 'fraction-line-names-select',
    'equivalent-ratios-select', 'rounds-to-select', 'compare-to-pi-select',
    'multiplication-fact-grid-select', 'equal-factor-truth-select',
})
REVIEW_RETURNS_ANSWER = True
PI = Decimal('3.14159265358979323846264338327950288419716939937510582097494')

ONES = {w: i for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split())}
TENS = {w: 10 * i for i, w in enumerate('zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split())}


def words_to_number(text):
    total = current = 0
    for token in re.split(r'[\s,-]+', text.strip().lower()):
        if token in ONES:
            current += ONES[token]
        elif token in TENS:
            current += TENS[token]
        elif token == 'hundred':
            current *= 100
        elif token in ('thousand', 'million'):
            total += current * (1000 if token == 'thousand' else 10**6)
            current = 0
        else:
            raise ValueError(f'Unknown number word: {token}')
    return total + current


def fraction_of(tex):
    m = re.fullmatch(r'\\frac\{(\d+)\}\{(\d+)\}', tex)
    require(m is not None, f'Not a fraction: {tex}')
    return int(m.group(1)), int(m.group(2))


def only_span(label):
    spans = kit.dollars(label)
    require(len(spans) == 1, f'Expected one typeset span: {label}')
    return spans[0]


def place_value(public):
    (n,) = whole_numbers(public['prompt'])[:1]
    out = []
    for o in options_of(public):
        label = o['label']
        m = re.fullmatch(r'\$([\d{},]+)\$ is (less than|greater than|equal to) (.+)', label)
        if m:
            require('true comparisons' in public['prompt'], 'Comparison under an expression prompt')
            require(int(strip_commas(m.group(1))) == n, 'Comparison names another number')
            other = words_to_number(m.group(3))
            out.append({'less than': n < other, 'greater than': n > other, 'equal to': n == other}[m.group(2)])
        else:
            require('expressions that are equal' in public['prompt'], 'Expression under a comparison prompt')
            value = kit.arith(only_span(label))
            out.append(value == n)
    return out


def equivalent_fractions(public):
    a, b = fraction_of(only_span(public['prompt']))
    out, pairs, falsy = [], [], []
    for o in options_of(public):
        c, d = fraction_of(only_span(o['label']))
        require(d > 0, 'Zero denominator')
        pairs.append((c, d))
        out.append(c * b == d * a)
        if not out[-1]:
            falsy.append(Fraction(c, d))
    require(len(set(pairs)) == len(pairs), 'Repeated fraction')
    require(len(set(falsy)) == len(falsy), 'Two non-equivalent options are the same value')
    require((a, b) not in pairs, 'The given fraction is itself an option')
    return out


def fraction_line(public):
    (line,) = [e for e in kit.elements(public) if e['type'] == 'numberLine']
    require(len(line['marks']) == 1, 'Expected one point')
    parts = line['denominator']
    mark = line['marks'][0]
    require(f"Point ${mark['label']}$" in public['prompt'], 'Point letter')
    if line['min'] == 0 and line['max'] == 2:
        require(mark['at'] in (1, 2), 'The marked whole is 1 or 2')
        require(f'cut into {parts} equal parts on each whole' in public['prompt'], 'Prompt and drawn parts disagree')
        position = Fraction(mark['at'])
    else:
        require(line['min'] == 0 and line['max'] == 1, 'Expected one point on 0 to 1')
        require(f'cut into {parts} equal parts' in public['prompt'], 'Prompt and drawn parts disagree')
        scaled = mark['at'] * parts
        require(abs(scaled - round(scaled)) < 1e-9 and 0 < round(scaled) < parts, 'Point is not on a mark')
        position = Fraction(round(scaled), parts)
    out, pairs = [], []
    for o in options_of(public):
        c, d = fraction_of(only_span(o['label']))
        pairs.append((c, d))
        out.append(Fraction(c, d) == position)
    require(len(set(pairs)) == len(pairs), 'Repeated fraction')
    return out


def equivalent_ratios(public):
    m = re.search(r'\$(\d+)\$ (.+?) for every \$(\d+)\$ (.+?)\. Select', public['prompt'])
    require(m is not None, 'Ratio givens not found')
    a, noun_a, b, noun_b = int(m.group(1)), m.group(2), int(m.group(3)), m.group(4)
    out, seen = [], []
    for o in options_of(public):
        g = re.fullmatch(r'\$(\d+)\$ (.+?) and \$(\d+)\$ (.+)', o['label'])
        require(g is not None, f"Ratio statement: {o['label']}")
        c, d = int(g.group(1)), int(g.group(3))
        require((g.group(2), g.group(4)) == (noun_a, noun_b), 'Statement swaps the quantities')
        seen.append((c, d))
        out.append(c * b == d * a)
    require(len(set(seen)) == len(seen), 'Repeated group')
    return out


def rounds_to(public):
    m = re.fullmatch(r'Select the \d+ numbers that round to \$([\d.]+)\$ at the nearest (whole number|tenth|hundredth)\.', public['prompt'])
    require(m is not None, 'Rounding prompt')
    target = Decimal(m.group(1))
    step = {'whole number': Decimal(1), 'tenth': Decimal('0.1'), 'hundredth': Decimal('0.01')}[m.group(2)]
    require(target == target.quantize(step), 'Target not written to the stated place')
    out, seen = [], []
    for o in options_of(public):
        value = Decimal(only_span(o['label']))
        seen.append(value)
        half = (value / step) % 1 == Decimal('0.5')
        require(not half, f'Value {value} sits exactly on a rounding boundary')
        out.append(value.quantize(step, rounding=ROUND_HALF_UP) == target)
    require(len(set(seen)) == len(seen), 'Repeated number')
    return out


def real_value(tex):
    """Decimal value of $3.14$, $\\frac{22}{7}$, $\\sqrt{12}$ or a whole number."""
    m = re.fullmatch(r'\\sqrt\{(\d+)\}', tex)
    if m:
        return Decimal(int(m.group(1))).sqrt()
    m = re.fullmatch(r'\\frac\{(\d+)\}\{(\d+)\}', tex)
    if m:
        return Decimal(int(m.group(1))) / Decimal(int(m.group(2)))
    require(re.fullmatch(r'\d+(\.\d+)?', tex) is not None, f'Not a number: {tex}')
    return Decimal(tex)


def compare_to_pi(public):
    m = re.fullmatch(r'Select the \d+ numbers that are (less|greater) than \$(.+)\$\.', public['prompt'])
    require(m is not None, 'Comparison prompt')
    target = PI if m.group(2) == '\\pi' else real_value(m.group(2))
    out, seen = [], []
    for o in options_of(public):
        tex = only_span(o['label'])
        v = real_value(tex)
        require(v != target, 'An option equals the comparison number')
        require(abs(v - target) > Decimal('1e-12'), 'Too close to tell apart')
        seen.append(v)
        out.append(v < target if m.group(1) == 'less' else v > target)
    require(len(set(seen)) == len(seen), 'Two options are the same number')
    return out


def multiplication_grid(public):
    m = re.fullmatch(r'Select the \d+ multiplication facts that have a product of \$(\d+)\$\.', public['prompt'])
    require(m is not None, 'Multiplication prompt')
    product, out, pairs = int(m.group(1)), [], []
    for o in options_of(public):
        g = re.fullmatch(r'\$(\d+)\\times(\d+)\$', o['label'])
        require(g is not None, 'Fact statement')
        a, b = int(g.group(1)), int(g.group(2))
        pairs.append(tuple(sorted((a, b))))
        out.append(a * b == product)
    require(len(set(pairs)) == len(pairs), 'The same fact appears twice')
    return out


def equation_holds(tex):
    left, right = tex.split('=')
    return kit.arith(left) == kit.arith(right)


def equal_factor_equations(public):
    """Select-all of true equations, or a true/false verdict for each equation."""
    out, seen = [], []
    for o in options_of(public):
        if kit.pair_count(public):
            m = re.fullmatch(r'\$(.+)\$ is (true|false)\.', o['label'])
            require(m is not None, f"Verdict statement: {o['label']}")
            seen.append((m.group(1), m.group(2)))
            out.append(equation_holds(m.group(1)) == (m.group(2) == 'true'))
        else:
            seen.append(only_span(o['label']))
            out.append(equation_holds(only_span(o['label'])))
    require(len(set(seen)) == len(seen), 'Repeated equation')
    if kit.pair_count(public):
        require(len({e for e, _ in seen}) == len(seen) // 2, 'An equation appears in two pairs')
    return out


VERDICTS = {
    'place-value-forms-select': place_value,
    'equivalent-fractions-select': equivalent_fractions,
    'fraction-line-names-select': fraction_line,
    'equivalent-ratios-select': equivalent_ratios,
    'rounds-to-select': rounds_to,
    'compare-to-pi-select': compare_to_pi,
    'multiplication-fact-grid-select': multiplication_grid,
    'equal-factor-truth-select': equal_factor_equations,
}


def verdicts(public):
    require(public['templateId'] in SUPPORTED, 'Wrong family')
    return VERDICTS[public['templateId']](public)


def coarse_pair(public):
    """One choice whose two fractions both name the marked point."""
    (line,) = [e for e in kit.elements(public) if e['type'] == 'numberLine']
    parts = line['denominator']
    mark = line['marks'][0]
    require(line['min'] == 0 and line['max'] == 1 and len(line['marks']) == 1, 'One point on 0 to 1')
    scaled = mark['at'] * parts
    count = round(scaled)
    require(abs(scaled - count) < 1e-9 and 0 < count < parts, 'Point is not on a mark')
    position = Fraction(count, parts)
    hits = []
    seen = []
    options = public['response']['options']
    require(public['response']['kind'] == 'choice' and len(options) == 4, 'Four pair choices')
    for option in options:
        fracs = re.findall(r'\\frac\{(\d+)\}\{(\d+)\}', option['label'])
        require(len(fracs) == 2, 'Each choice is a pair of fractions')
        written = [(int(a), int(b)) for a, b in fracs]
        require(len(set(written)) == 2, 'A pair repeats one fraction')
        values = [Fraction(a, b) for a, b in written]
        seen.append(tuple(sorted(values)))
        if all(value == position for value in values):
            require(set(written) == {(count, parts), (2 * count, 2 * parts)}, 'The pair is not the line name and its double')
            hits.append(option['id'])
    require(len(hits) == 1, 'Exactly one pair names the point')
    require(len(set(seen)) == len(seen), 'Two choices are the same pair')
    return hits[0]


def review_coarse_teaching(problem, expected):
    """The worked solution, in order, from the line's own spaces, and each wrong
pair's feedback naming the miscount that produces that pair."""
    public = problem['public']
    (line,) = [e for e in kit.elements(public) if e['type'] == 'numberLine']
    d = line['denominator']
    p = round(line['marks'][0]['at'] * d)
    f = lambda n, m: f'\\frac{{{n}}}{{{m}}}'
    piece = {2: 'halves', 3: 'thirds', 4: 'fourths', 5: 'fifths'}[d]
    steps = [
        f'The line from 0 to 1 is cut into {d} equal spaces, so each space is ${f(1, d)}$.',
        'Count the spaces between the ticks, not the tick marks.',
        f'Point $P$ is {p} {"space" if p == 1 else "spaces"} from 0, so one name is ${f(p, d)}$.',
        f'{d} spaces are {piece}. Cutting each space in half gives ${f(2 * p, 2 * d)}$, the same point.',
        'The other pairs count tick marks, or the spaces on the far side of point $P$.',
    ]
    require(problem['explanation'] == steps, 'Coarse explanation does not match the line')
    pair = lambda a, b: frozenset([a, b])
    tick = (p + 1, d + 1)
    causes = {
        pair(tick, (2 * p + 2, 2 * d + 2)): 'Those fractions count the tick marks, including the mark at 0',
        pair((p, d), (d - p, d)): 'One fraction names point $P$, and the other counts the spaces on the far side',
        pair(tick, (d - p + 1, d + 1)): 'Those fractions count tick marks on each side of point $P$',
    }
    feedback = problem.get('choiceFeedback') or {}
    wrong = [o for o in public['response']['options'] if o['id'] != expected]
    require(set(feedback) == {o['id'] for o in wrong}, 'Every distractor needs feedback')
    for option in wrong:
        written = pair(*[(int(a), int(b)) for a, b in re.findall(r'\\frac\{(\d+)\}\{(\d+)\}', option['label'])])
        require(written in causes, 'A wrong pair is not one of the three miscounts')
        require(feedback[option['id']].startswith(causes[written]), 'Feedback names another miscount')


def solve(public):
    if public['templateId'] == 'fraction-line-names-select' and public['response']['kind'] == 'choice':
        return coarse_pair(public)
    return kit.answer(public, verdicts(public))


def explanation_frame(public):
    """Recognize teaching prose using independently read prompt/figure givens.

The per-option verdicts are checked separately. Unknown prose, including an
extra mathematical claim before or after those verdicts, must not be ignored.
"""
    template, prompt = public['templateId'], public['prompt']
    if template == 'place-value-forms-select':
        if 'true comparisons' in prompt:
            return (["To compare numbers, write each one in digits. Then compare place by place, starting from the greatest place."],
                    ["The comparisons marked true state the correct order of the numbers."])
        target = only_span(prompt)
        return (["Each digit's value depends on its place: ones, tens, hundreds, thousands and ten-thousands.",
                 f"To test an expression, work out what it adds up to and compare that with ${target}$."],
                [f"The expressions marked true are the ones whose value is exactly ${target}$."])
    if template == 'equivalent-fractions-select':
        target = only_span(prompt)
        return (["Equivalent fractions name the same amount. To make one, multiply the top (the numerator) and the bottom (the denominator) by the same number, other than 0. Dividing both by the same number, other than 0, also works when both divide evenly.",
                 "Changing only one part changes the amount. Adding the same number to both parts also changes it, unless the fraction equals 1."],
                [f"The fractions marked true are equivalent to ${target}$."])
    if template == 'fraction-line-names-select':
        if public['response']['kind'] == 'choice':
            # Coarse pairs have no verdict block: review_coarse_teaching reads
            # their whole explanation.
            return ([], [])
        (line,) = [e for e in kit.elements(public) if e['type'] == 'numberLine']
        parts = line['denominator']
        if line['max'] == 2:
            whole = int(line['marks'][0]['at'])
            return ([f"Point $P$ is at {whole}. {whole * parts} steps of 1/{parts} land on the same point."],
                    [f"The true names are {whole} and {whole * parts}/{parts}."])
        count = round(line['marks'][0]['at'] * parts)
        unit, target = f'\\frac{{1}}{{{parts}}}', f'\\frac{{{count}}}{{{parts}}}'
        return ([f"The line from 0 to 1 is cut into {parts} equal parts, so each part is ${unit}$. Point $P$ is {count} parts from 0, at ${target}$.",
                 f"Any fraction equivalent to ${target}$ (the same amount) also names point $P$."],
                ["The fractions marked true all name point $P$."])
    if template == 'equivalent-ratios-select':
        m = re.search(r'\$(\d+)\$ .+? for every \$(\d+)\$', prompt)
        ratio = f'{m[1]}:{m[2]}'
        return ([f"A ratio such as ${ratio}$ compares two amounts. An equivalent ratio multiplies both amounts by the same number, other than 0.",
                 "Adding the same number to both amounts does not keep the ratio."],
                [f"The groups marked true keep the ratio ${ratio}$."])
    if template == 'rounds-to-select':
        m = re.fullmatch(r'Select the \d+ numbers that round to (\$[\d.]+\$) at the nearest (whole number|tenth|hundredth)\.', prompt)
        target, place = m[1], m[2]
        half = Decimal(5).scaleb(-{'whole number': 1, 'tenth': 2, 'hundredth': 3}[place])
        value = Decimal(target.strip('$'))
        low, high = (format((value + d).normalize(), 'f') for d in (-half, half))
        plural = 'whole numbers' if place == 'whole number' else place + 's'
        return ([f"Rounding to the nearest {place} means replacing a number with the closest {place} value.",
                 f"A number rounds to {target} when it is at least ${low}$ and less than ${high}$. Both of those are exactly halfway between two {plural}. A number exactly halfway rounds up, so ${low}$ rounds up to {target}, and ${high}$ rounds up to the next {place}."],
                [f"The numbers marked true round to {target}."])
    if template == 'compare-to-pi-select':
        m = re.fullmatch(r'Select the \d+ numbers that are (less|greater) than \$(.+)\$\.', prompt)
        direction, target = m[1], m[2]
        if target == '\\pi':
            lead = "$\\pi$ is the distance around any circle divided by the distance across it. It is about 3.14159."
        else:
            radicand = re.fullmatch(r'\\sqrt\{(\d+)\}', target)[1]
            approximation = format(Decimal(radicand).sqrt().quantize(Decimal('0.00001')), 'f').rstrip('0')
            lead = f"${target}$ is the positive number that times itself makes {radicand}. It is about {approximation}."
        return ([lead, "Write each choice as a decimal, then compare place by place from the left."],
                [f"The numbers marked true are {direction} than ${target}$."])
    if template == 'multiplication-fact-grid-select':
        target = only_span(prompt)
        return ([f"A multiplication fact such as $3\\times4=12$ multiplies two numbers. Find the answer of each fact and compare it with ${target}$."],
                [f"The facts marked true multiply to ${target}$."])
    return [], []


def review_problem(problem):
    public = problem['public']
    if public['templateId'] == 'fraction-line-names-select' and public['response']['kind'] == 'choice':
        expected = coarse_pair(public)
        require(problem['answer'] == expected, 'Wrong pair')
        require(problem['hint'], 'Hint missing')
        review_coarse_teaching(problem, expected)
        return expected
    return kit.review(problem, verdicts, explanation_frame)


def _public(template, prompt, labels, count, label, figure=None):
    public = {
        'templateId': template, 'prompt': prompt,
        'response': {'kind': 'multi-select', 'label': label, 'selectionCount': count,
                     'options': [{'id': f'option-{chr(97 + i)}', 'label': t} for i, t in enumerate(labels)]},
    }
    if figure:
        public['figure'] = figure
    return public


def self_test():
    fixtures = [
        ('equivalent-fractions-select', 'Look at the fraction $\\frac{1}{4}$. Select the 2 fractions that are equivalent to it.',
         ['$\\frac{1}{8}$', '$\\frac{3}{6}$', '$\\frac{7}{28}$', '$\\frac{6}{24}$'], 'Choose 2 fractions', '["option-c","option-d"]'),
        ('rounds-to-select', 'Select the 2 numbers that round to $271$ at the nearest whole number.',
         ['$270.23$', '$271.82$', '$270.97$', '$271.95$', '$270.67$'], 'Choose 2 numbers', '["option-c","option-e"]'),
        ('compare-to-pi-select', 'Select the 2 numbers that are less than $\\pi$.',
         ['$3.12$', '$\\frac{63}{20}$', '$3.16$', '$3.141$', '$\\frac{22}{7}$'], 'Choose 2 numbers', '["option-a","option-d"]'),
        ('place-value-forms-select', 'The number is $411{,}094$. Select the 3 true comparisons.',
         ['$411{,}094$ is less than four hundred nineteen thousand, ninety-four',
          '$411{,}094$ is less than four hundred eleven thousand, ninety-two',
          '$411{,}094$ is less than four hundred eleven thousand, five hundred ninety-four',
          '$411{,}094$ is greater than four hundred four thousand, ninety-four',
          '$411{,}094$ is greater than four hundred eleven thousand, five hundred ninety-four'], 'Choose 3 comparisons', '["option-a","option-c","option-d"]'),
        ('equivalent-ratios-select', 'Volunteer groups need $5$ students for every $2$ adults. Select the 3 groups that keep this ratio.',
         ['$10$ students and $4$ adults', '$13$ students and $4$ adults', '$14$ students and $4$ adults', '$30$ students and $12$ adults', '$35$ students and $14$ adults'],
         'Choose 3 groups', '["option-a","option-d","option-e"]'),
        ('equal-factor-truth-select', 'Select the 2 equations that are true.',
         ['$8\\times8=66$', '$18\\div3=5$', '$49\\div7=7$', '$3\\times6=21$', '$49\\div7=8$', '$121\\div11=11$'], 'Choose 2 equations', '["option-c","option-f"]'),
        ('multiplication-fact-grid-select', 'Select the 2 multiplication facts that have a product of $16$.',
         ['$4\\times8$', '$6\\times4$', '$8\\times2$', '$2\\times7$', '$3\\times8$', '$4\\times4$'], 'Choose 2 facts', '["option-c","option-f"]'),
    ]
    for template, prompt, labels, label, expected in fixtures:
        public = _public(template, prompt, labels, int(re.search(r'Select the (\d)', prompt).group(1)), label)
        require(solve(public) == expected, f'Handwritten fixture {template}')
        explanation = [f"{t}: {'true' if o['id'] in expected else 'false'}. Checked." for t, o in zip(labels, public['response']['options'])]
        kit.standard_mutants(public, expected, explanation, 'Compare each one with the given.', verdicts, solve)
    line = {'kind': 'scene', 'scene': {'v': 1, 'elements': [{'type': 'numberLine', 'min': 0, 'max': 1, 'denominator': 9, 'marks': [{'at': 6 / 9, 'label': 'P'}]}]}}
    public = _public('fraction-line-names-select', 'The number line from $0$ to $1$ is cut into 9 equal parts. Point $P$ is marked on it. Select the 3 fractions that name point $P$.',
                     ['$\\frac{3}{9}$', '$\\frac{12}{18}$', '$\\frac{6}{9}$', '$\\frac{6}{10}$', '$\\frac{2}{3}$'], 3, 'Choose 3 fractions', line)
    require(solve(public) == '["option-b","option-c","option-e"]', 'Handwritten number line fixture')
    kit.must_fail(solve, kit.tamper(public, lambda p: p['figure']['scene']['elements'][0]['marks'][0].__setitem__('at', 3 / 9)))
    kit.must_fail(solve, kit.tamper(public, lambda p: p['figure']['scene']['elements'][0]['marks'][0].__setitem__('at', 0.61)))
    boundary = _public('rounds-to-select', 'Select the 1 numbers that round to $363$ at the nearest whole number.', ['$362.5$', '$363.18$', '$362.36$'], 1, 'Choose 1 numbers')
    kit.must_fail(solve, boundary)
    for a, b in [('$411{,}094$ is less than', '$411{,}094$ is more than')]:
        kit.must_fail(solve, kit.tamper(_public('place-value-forms-select', 'The number is $411{,}094$. Select the 1 true comparisons.',
                                                [a + ' four hundred nineteen thousand, ninety-four', b + ' four hundred four thousand'], 1, 'Choose 1 comparisons'), lambda p: None))
    # true/false verdict format: one correct verdict per equation
    pair = _public('equal-factor-truth-select', 'Decide whether each of the 2 statements is true or false, and choose the correct statement for each statement.',
                   ['$64\\div8=8$ is true.', '$64\\div8=8$ is false.', '$180\\div12=14$ is true.', '$180\\div12=14$ is false.'], 2, 'Choose 2 correct statements')
    require(solve(pair) == '["option-a","option-d"]', 'Handwritten verdict-format fixture')
    problem = {'public': pair, 'answer': '["option-a","option-d"]', 'hint': 'Work out each side.',
               'explanation': ['$64\\div8=8$: true. $8\\times8=64$.', '$180\\div12=14$: false. $12\\times14=168$.']}
    require(review_problem(problem) == problem['answer'], 'Verdict-format review')
    for wrong in ['["option-b","option-d"]', '["option-a","option-c"]', '["option-a"]']:
        kit.must_fail(review_problem, dict(problem, answer=wrong))
    kit.must_fail(review_problem, dict(problem, explanation=['$64\\div8=8$: false. No.', problem['explanation'][1]]))
    kit.must_fail(solve, kit.tamper(pair, lambda p: p['response']['options'][3].__setitem__('label', '$180\\div12=15$ is false.')))
