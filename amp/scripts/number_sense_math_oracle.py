"""Independent counting, number-line, rounding and powers-of-ten checks from public givens; no generator imports."""
import re
from fractions import Fraction

NUMBER_SENSE = frozenset({
    'count-sequence-missing', 'hundred-chart-missing', 'numeral-for-quantity',
    'number-line-hops', 'number-line-missing-hop', 'round-to-ten',
    'round-to-hundred', 'round-large', 'multiply-power-of-ten',
    'divide-power-of-ten', 'digit-value-ratio',
})
PLACE_UNITS = {
    'ten': 10, 'hundred': 100, 'thousand': 1000,
    'ten thousand': 10000, 'hundred thousand': 100000,
}
POWERS = {'10': 10, '100': 100, '1,000': 1000, '10¹': 10, '10²': 100, '10³': 1000}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def whole(text):
    require(re.fullmatch(r'\d{1,3}(,\d{3})*', text) is not None, f'Badly written number {text!r}')
    require(len(text) < 4 or ',' in text, f'Missing thousands separator in {text!r}')
    return int(text.replace(',', ''))


def decimal(text):
    m = re.fullmatch(r'([\d,]+)(?:\.(\d+))?', text)
    require(m is not None, f'Badly written decimal {text!r}')
    require(m[2] is None or not m[2].endswith('0'), f'Trailing zero in {text!r}')
    return Fraction(whole(m[1])) + (Fraction(int(m[2]), 10 ** len(m[2])) if m[2] else 0)


def round_half_up(n, unit):
    """Compare the remainder with half the unit: halfway goes up."""
    below = n - n % unit
    return below + unit if 2 * (n % unit) >= unit else below


_PLACE = (
    'hundred thousands|ten thousands|hundred thousand|ten thousand|'
    'thousands|thousand|hundreds|hundred|tens|ten'
)
_PLACE_SINGULAR = {
    'tens': 'ten', 'hundreds': 'hundred', 'thousands': 'thousand',
    'ten thousands': 'ten thousand', 'hundred thousands': 'hundred thousand',
}


def parse_round_prompt(prompt):
    """(number, unit) from any round-large sentence frame."""
    m = re.search(rf'Round ([\d,]+) to the nearest ({_PLACE})\.', prompt)
    if m and m[2] in PLACE_UNITS:
        return whole(m[1]), PLACE_UNITS[m[2]]
    m = re.search(rf'([\d,]+) rounded to the nearest ({_PLACE})\b', prompt)
    if m and m[2] in PLACE_UNITS:
        return whole(m[1]), PLACE_UNITS[m[2]]
    m = re.search(rf'to the nearest ({_PLACE})\?', prompt)
    n = re.search(r'\d{1,3}(?:,\d{3})+', prompt)
    if m and n:
        name = m[1] if m[1] in PLACE_UNITS else _PLACE_SINGULAR.get(m[1])
        if name:
            return whole(n[0]), PLACE_UNITS[name]
    m = re.search(rf'to the nearest ({_PLACE})\.', prompt)
    n = re.search(r'\d{1,3}(?:,\d{3})+', prompt)
    if m and n:
        name = m[1] if m[1] in PLACE_UNITS else _PLACE_SINGULAR.get(m[1])
        if name:
            return whole(n[0]), PLACE_UNITS[name]
    return None


def parse_ratio_prompt(prompt):
    """(grouped number, digit) for a ten-times comparison of one digit."""
    m = re.search(
        r'In ([\d,]+), the first (\d) is worth how many times as much as the second (\d)\?',
        prompt,
    )
    if m:
        return m[1], m[2], m[3]
    m = re.search(
        r'two (\d)s in ([\d,]+)\. How many times as much is the first (\d) worth\?',
        prompt,
    )
    if m:
        return m[2], m[1], m[3]
    m = re.search(
        r'In ([\d,]+), the (\d) in the [a-z ]+? place is worth how many times as much as the (\d) in the [a-z ]+? place\?',
        prompt,
    )
    if m:
        return m[1], m[2], m[3]
    m = re.search(
        r'Look at ([\d,]+)\. The first (\d) is worth how many times the second (\d)\?',
        prompt,
    )
    if m:
        return m[1], m[2], m[3]
    m = re.search(
        r'The first (\d) is worth how many times as much as the second (\d)\?',
        prompt,
    )
    n = re.search(r'\d{1,3}(?:,\d{3})+', prompt)
    if m and n:
        return n[0], m[1], m[2]
    m = re.search(
        r'two digits that are (\d) in ([\d,]+)\. How many times as much is the first (\d) worth\?',
        prompt,
    )
    if m:
        return m[2], m[1], m[3]
    m = re.search(
        r'How many times as much is the first (\d) worth, compared with the second\?',
        prompt,
    )
    if m and n:
        return n[0], m[1], m[1]
    m = re.search(
        r'two digits that are (\d)\. How many times as much is the left-hand (\d) worth\?',
        prompt,
    )
    if m and n:
        return n[0], m[1], m[2]
    return None


def number_line(figure):
    require(figure and figure['kind'] == 'scene', 'Missing number line')
    lines = [e for e in figure['scene']['elements'] if e['type'] == 'numberLine']
    require(len(lines) == 1, 'One number line')
    return lines[0]


def solve_length_or_zero(prompt):
    if prompt.startswith('Start at 0. Hop forward'):
        found = re.fullmatch(r'Start at 0\. Hop forward (\d+), then forward (\d+)\. Where do you land\?', prompt)
        require(found is not None, 'Forward hops from 0')
        return int(found[1]) + int(found[2])
    if prompt.startswith('Start at 0, hop to'):
        found = re.fullmatch(r'Start at 0, hop to (\d+), then hop back (\d+)\. Where are you\?', prompt)
        require(found is not None, 'Back hop from 0')
        return int(found[1]) - int(found[2])
    nums = [int(n) for n in re.findall(r'\d+', prompt)]
    require(len(nums) >= 2, 'Two lengths')
    if 'ties' in prompt or ('now' in prompt and 'cuts' not in prompt and 'longer' not in prompt and 'shorter' not in prompt):
        return nums[0] + nums[1]
    return abs(nums[0] - nums[1])


def _factor(text):
    text = text.replace('$', '').replace('{,}', '').replace(',', '')
    frac = re.fullmatch(r'\\frac\{(\d+)\}\{(\d+)\}', text.strip())
    if frac:
        return Fraction(int(frac[1]), int(frac[2]))
    return Fraction(text.strip())


def solve_ratio_statement(public):
    prompt = public['prompt'].replace('{,}', ',').replace('$', '')
    whole = re.search(
        r'In ([\d,]+), compare the (\d) in the ([a-z ]+?) place with the \2 in the ([a-z ]+?) place',
        prompt,
    )
    decimal = re.search(
        r'Compare the (\d) in (0?\.\d+) with the \1 in (0?\.\d+)',
        prompt,
    )
    ones = re.search(
        r'In (\d\.\d), compare the (\d) in the (ones|tenths) place with the \2 in the (ones|tenths) place',
        prompt,
    )
    if ones:
        require(ones[3] != ones[4], 'Two places')
        digit = ones[2]
        gap = 1 if ones[3] == 'ones' else -1
        shown = ones[1]
    elif whole:
        number, digit, left, right = whole[1], whole[2], whole[3], whole[4]
        places = {
            'ones': 0, 'tens': 1, 'hundreds': 2, 'thousands': 3,
            'ten thousands': 4, 'hundred thousands': 5,
        }
        gap = places[left] - places[right]
        shown = number.replace(',', '')
    elif decimal:
        digit, left, right = decimal[1], decimal[2], decimal[3]
        def place(token):
            if '.' not in token:
                return 0
            return -len(token.split('.')[1])
        gap = place(left) - place(right)
        shown = left
    else:
        raise ValueError(f'Unexpected ratio statement {prompt!r}')
    require(gap in (1, 2, -1, -2), 'Place gap')
    require(digit != '0', 'Nonzero digit')
    options = public['response']['options']
    flags = []
    for option in options:
        label = option['label'].replace('{,}', ',').replace('$', '')
        found = re.search(
            r'is (\\frac\{\d+\}\{\d+\} of|\d+ times) the value',
            label,
        )
        if found is None and whole:
            # From version 4 the sentence naming the two longest places is the
            # shorter one. It must name the prompt's digit and places in order.
            short = re.fullmatch(
                r'The (\d) in the ([a-z ]+?) place has (\\frac\{\d+\}\{\d+\} of|\d+ times) '
                r'the value of the (\d) in the ([a-z ]+?) place\.',
                label,
            )
            require(short is not None, 'Statement factor')
            require((short[1], short[2], short[4], short[5]) == (digit, left, digit, right),
                    'Statement names the wrong digit or place')
            require({left, right} == {'hundred thousands', 'ten thousands'},
                    'Short statement outside the two longest places')
            found = (short[0], short[3])
        require(found is not None, 'Statement factor')
        flags.append(_factor(found[1].rsplit(' ', 1)[0]) == Fraction(10) ** gap)
    hits = [o['id'] for o, ok in zip(options, flags) if ok]
    require(len(hits) == 1, 'One true statement')
    return hits[0]


def solve_ratio_select(public):
    import json
    response = public['response']
    require(response['kind'] == 'multi-select', 'Multi-select')
    flags = []
    for option in response['options']:
        label = option['label'].replace('$', '').replace('{,}', '')
        boxed = re.search(r'\\boxed\{(\d)\}', label)
        lined = re.search(r'\\underline\{(\d)\}', label)
        require(boxed is not None and lined is not None, 'Marked digits')
        plain = label.replace('\\boxed{', '').replace('\\underline{', '').replace('}', '').replace(',', '')
        require(plain.isdigit(), 'Whole number')
        digits = list(plain)
        # Reconstruct places from the marked source, left to right, skipping commands.
        body = option['label'].replace('$', '').replace('{,}', '')
        tokens = re.findall(r'\\boxed\{(\d)\}|\\underline\{(\d)\}|(\d)', body)
        values = []
        box_at = line_at = None
        for boxed_d, lined_d, plain_d in tokens:
            if boxed_d:
                box_at = len(values)
                values.append(int(boxed_d))
            elif lined_d:
                line_at = len(values)
                values.append(int(lined_d))
            else:
                values.append(int(plain_d))
        require(box_at is not None and line_at is not None, 'Both marks')
        n = len(values)
        box_place = n - 1 - box_at
        line_place = n - 1 - line_at
        ratio = Fraction(values[box_at] * 10 ** box_place, values[line_at] * 10 ** line_place)
        flags.append(ratio == 10)
    ids = [o['id'] for o, ok in zip(response['options'], flags) if ok]
    require(len(ids) == response['selectionCount'], 'True set')
    return json.dumps(sorted(ids), separators=(',', ':'))


def solve_number_sense(public):
    name, prompt, figure = public['templateId'], public['prompt'], public.get('figure')
    kind = public['response']['kind']
    if name == 'digit-value-ratio' and kind == 'choice':
        return solve_ratio_statement(public)
    if name == 'digit-value-ratio' and kind == 'multi-select':
        return solve_ratio_select(public)
    require(kind == 'number' or (name == 'number-line-hops' and kind == 'point-plot'), 'Numeric response expected')
    if name == 'count-sequence-missing':
        m = re.fullmatch(r'Count by (ones|tens): (.+)\. What number is missing\?', prompt)
        require(m is not None, f'Unexpected count prompt {prompt!r}')
        items = m[2].split(', ')
        require(len(items) == 4 and items.count('□') == 1 and items[0] != '□', 'One missing count after the first')
        step = 1 if m[1] == 'ones' else 10
        first = int(items[0])
        sequence = [first + step * i for i in range(4)]
        require(all(item == '□' or int(item) == value for item, value in zip(items, sequence)), 'Not a counting sequence')
        require(1 <= first and sequence[-1] <= 100, 'Count leaves 1 to 100')
        if step == 10:
            require(first % 10 == 0, 'Counting by tens starts at a ten')
        return sequence[items.index('□')]
    if name == 'hundred-chart-missing':
        require(figure and figure['kind'] == 'scene', 'Missing chart')
        elements = figure['scene']['elements']
        squares = [e for e in elements if e['type'] == 'rect']
        numbers = {(e['at'][0] - 0.5, e['at'][1] - 0.5): int(e['text']) for e in elements if e['type'] == 'text'}
        blanks = [e for e in squares if e.get('id') == 'blank']
        require(len(blanks) == 1 and len(numbers) == len(squares) - 1, 'One empty square, every other numbered')
        require(all(tuple(e['size']) == (1, 1) for e in squares), 'Unit squares')
        # The visible numbers must be a window of the hundred chart: right is +1, down (y − 1) is +10.
        (x0, y0), v0 = next(iter(numbers.items()))
        def chart(x, y):
            return v0 + int(x - x0) - 10 * int(y - y0)
        require(all(v == chart(x, y) for (x, y), v in numbers.items()), 'Not a hundred-chart window')
        require(all(1 <= v <= 100 for v in numbers.values()), 'Inside 1 to 100')
        xs = [x for x, _ in numbers] + [blanks[0]['at'][0]]
        decade = lambda v: (v - 1) // 10
        require(all(decade(chart(min(xs), y)) == decade(chart(max(xs), y)) for _, y in numbers), 'A row stays in one decade')
        bx, by = blanks[0]['at']
        require((bx - 1, by) in numbers or (bx, by + 1) in numbers, 'Blank needs a visible neighbor')
        return chart(bx, by)
    if name == 'numeral-for-quantity':
        require(figure and figure['kind'] == 'ten-frame' and figure['second'] == 0, 'Missing frames')
        if prompt == 'How many counters are in the frame? Write the number.':
            require(figure['first'] == 0 and figure['capacity'] == 10, 'An empty frame is the zero count')
            return 0
        require(prompt == 'How many counters are in the frames? Write the number.', 'Unexpected prompt')
        require((figure['capacity'] == 20) == (figure['first'] > 10), 'Second frame only past ten')
        return figure['first']
    if name == 'number-line-hops' and public['response']['kind'] != 'number':
        import json
        shown = re.search(r'Show (\d+) as a length from 0', prompt)
        require(shown is not None, 'Point-plot length wording')
        return json.dumps([[int(shown[1]), 0]], separators=(',', ':'))
    if name == 'number-line-hops' and not re.match(r'Start at [1-9]', prompt):
        return solve_length_or_zero(prompt)
    if name == 'number-line-hops':
        m = re.fullmatch(r'Start at (\d+)\. Hop (forward|back) (\d+), then (forward|back) (\d+)\. Where do you land\?', prompt)
        require(m is not None and m[2] == m[4], f'Unexpected hop prompt {prompt!r}')
        start, tens, ones = int(m[1]), int(m[3]), int(m[5])
        require(tens % 10 == 0 and 1 <= ones <= 9, 'A tens hop then an ones hop')
        sign = 1 if m[2] == 'forward' else -1
        line = number_line(figure)
        hops = [(h['from'], h['by'], h.get('landing')) for h in line['hops']]
        require(hops == [(start, sign * tens, 'none'), (start + sign * tens, sign * ones, 'derived')], 'Figure disagrees with the hops')
        end = start + sign * (tens + ones)
        require(all(m['at'] != end for m in line.get('marks', [])), 'The landing is not marked')
        require(all(v % 10 == 0 for v in line['labels']), 'Only tens are labeled')
        require(line['min'] <= min(start, end) and max(start, end) <= line['max'] <= 100 and line['min'] >= 0, 'Off the line')
        return end
    if name == 'number-line-missing-hop':
        m = re.fullmatch(r'A hop goes from (\d+) to (\d+)\. How long is the hop\?', prompt)
        require(m is not None, f'Unexpected missing-hop prompt {prompt!r}')
        a, b = int(m[1]), int(m[2])
        line = number_line(figure)
        require([(h['from'], h['by'], h.get('label')) for h in line['hops']] == [(a, b - a, '?')], 'Figure disagrees with the hop')
        require(sorted(m['at'] for m in line['marks']) == sorted([a, b]), 'Both ends are marked')
        return abs(b - a)
    if name in ('round-to-ten', 'round-to-hundred', 'round-large'):
        parsed = parse_round_prompt(prompt)
        require(parsed is not None, f'Unexpected rounding prompt {prompt!r}')
        n, unit = parsed
        expected_unit = {
            'round-to-ten': (10,),
            'round-to-hundred': (100,),
            'round-large': (10, 100, 1000, 10000, 100000),
        }[name]
        require(unit in expected_unit, 'Wrong rounding place for the family')
        if name == 'round-large':
            if n >= 1000000:
                require(n <= 9999999 and unit in (10000, 100000), 'Seven-digit rounding')
            else:
                require(1000 <= n <= 999999 or n == 10000, 'Large rounding stays within 1,000,000')
                if unit == 100000:
                    require(100000 <= n <= 999999, 'Hundred-thousand rounding uses six digits')
                if n < 10000:
                    require(unit in (10, 100, 1000), 'Numbers through 10,000 round to ten, hundred or thousand')
        else:
            require(10 <= n <= 999, 'Grade 3 rounding stays below 1,000')
        return round_half_up(n, unit)
    if name in ('multiply-power-of-ten', 'divide-power-of-ten'):
        op = '×' if name == 'multiply-power-of-ten' else '÷'
        m = re.fullmatch(rf'What is ([\d,.]+) {op} (10[¹²³]|1,000|100|10)\?', prompt)
        require(m is not None, f'Unexpected power-of-ten prompt {prompt!r}')
        value, power = decimal(m[1]), POWERS[m[2]]
        result = value * power if op == '×' else value / power
        require((result * 1000).denominator == 1, 'Result beyond thousandths')
        return result
    if name == 'digit-value-ratio':
        parsed = parse_ratio_prompt(prompt)
        require(parsed is not None and parsed[1] == parsed[2], f'Unexpected ratio prompt {prompt!r}')
        digits = str(whole(parsed[0]))
        positions = [i for i, d in enumerate(digits) if d == parsed[1]]
        require(len(positions) == 2 and parsed[1] != '0', 'The digit appears exactly twice')
        return 10 ** (positions[1] - positions[0])
    raise ValueError(f'No number-sense solver for {name}')


def review_number_sense_fixtures():
    require(round_half_up(345, 10) == 350 and round_half_up(344, 10) == 340, 'Halfway rounds up')
    require(round_half_up(396, 10) == 400 and round_half_up(449, 100) == 400, 'Across a hundred, no double rounding')
    require(round_half_up(999700, 1000) == 1000000, 'Carry past the last place')
    require(decimal('0.547') == Fraction(547, 1000) and decimal('7,100') == 7100, 'Decimal parser')
    for bad in ('0.50', '7100', '1,00'):
        try:
            decimal(bad)
        except ValueError:
            continue
        raise ValueError(f'Accepted {bad!r}')
    # 8 9 10 / [ ] 19 20 / 28 29 30: the blank is 18.
    cells = [(c, 2 - r, 8 + 10 * r + c) for r in range(3) for c in range(3)]
    elements = [{'type': 'rect', 'id': 'blank' if (x, y) == (0, 1) else 'c', 'at': [x, y], 'size': [1, 1]} for x, y, _ in cells]
    elements += [{'type': 'text', 'at': [x + 0.5, y + 0.5], 'text': str(v)} for x, y, v in cells if (x, y) != (0, 1)]
    chart = {'templateId': 'hundred-chart-missing', 'prompt': '', 'response': {'kind': 'number'},
             'figure': {'kind': 'scene', 'scene': {'v': 1, 'elements': elements}}}
    require(solve_number_sense(chart) == 18, 'Chart fixture')
    # A window that wraps a decade (9 10 / 11 12 drawn side by side) is not the chart.
    wrapped = [dict(e) for e in elements]
    for e in wrapped:
        if e['type'] == 'text' and e['text'] == '10':
            e['text'] = '11'
    try:
        solve_number_sense({**chart, 'figure': {'kind': 'scene', 'scene': {'v': 1, 'elements': wrapped}}})
    except ValueError:
        pass
    else:
        raise ValueError('Accepted a window that is not the hundred chart')


class NumberSenseCorpus:
    """Hard cases must occur: halfway, across a hundred, zeros, decimals."""

    def __init__(self):
        self.seen = {}

    def record(self, public, solved):
        name, prompt = public['templateId'], public['prompt']
        tags = self.seen.setdefault(name, set())
        if name.startswith('round'):
            n, unit = parse_round_prompt(prompt)
            if 2 * (n % unit) == unit:
                tags.add('halfway')
            if n % unit == 0:
                tags.add('already-round')
            if solved % (10 * unit) == 0 and n // (10 * unit) != solved // (10 * unit):
                tags.add('carries')
            if name != 'round-to-ten' and n % unit < unit // 2 and (n % unit) % (unit // 10) >= unit // 20 and (n % unit) // (unit // 10) == 4:
                tags.add('no-double-rounding')
            tags.add(f'unit-{unit}')
        elif name == 'count-sequence-missing':
            tags.add('tens' if 'tens' in prompt else 'ones')
            numbers = [int(x) for x in re.findall(r'\d+', prompt)]
            if 'ones' in prompt and len({n // 10 for n in numbers + [solved]}) > 1:
                tags.add('crosses-ten')
        elif name in ('multiply-power-of-ten', 'divide-power-of-ten'):
            tags.add('decimal' if Fraction(solved).denominator != 1 or '.' in prompt else 'whole')
            tags.add('exponent' if re.search('[¹²³]', prompt) else 'plain')
        elif name == 'digit-value-ratio':
            tags.add(f'ratio-{solved}')
        elif name == 'numeral-for-quantity':
            n = public['figure']['first']
            tags.add('zero' if n == 0 else 'teen' if n > 10 else 'small')
        elif name in ('number-line-hops', 'number-line-missing-hop'):
            if name == 'number-line-hops' and not re.match(r'Start at [1-9]', prompt):
                tags.add('clause')
                return
            hops = number_line(public['figure'])['hops']
            tags.add('forward' if hops[0]['by'] > 0 else 'back')
        else:
            tags.add('seen')

    def finish(self):
        required = {
            'round-to-ten': {'halfway', 'already-round', 'carries'},
            'round-to-hundred': {'halfway', 'already-round', 'carries', 'no-double-rounding'},
            'round-large': {'halfway', 'carries', 'no-double-rounding', 'unit-10', 'unit-100', 'unit-1000', 'unit-10000', 'unit-100000'},
            'count-sequence-missing': {'tens', 'ones', 'crosses-ten'},
            'multiply-power-of-ten': {'decimal', 'whole', 'exponent', 'plain'},
            'divide-power-of-ten': {'decimal', 'whole', 'exponent', 'plain'},
            'digit-value-ratio': {'ratio-10', 'ratio-100', 'ratio-1000'},
            'numeral-for-quantity': {'zero', 'teen', 'small'},
            'number-line-hops': {'forward', 'back'},
            'number-line-missing-hop': {'forward', 'back'},
        }
        for name, tags in required.items():
            missing = tags - self.seen.get(name, set())
            require(not missing, f'{name} never reaches {sorted(missing)}')
        return {name: sorted(tags) for name, tags in sorted(self.seen.items())}
