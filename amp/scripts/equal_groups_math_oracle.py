"""Independent exact answers for equal-group stories, derived only from public givens."""
import json
import re
from oracle_wording import tolerant
from fractions import Fraction

EQUAL_GROUPS = frozenset({
    'full-kits', 'seats-needed', 'kit-leftovers', 'share-whole-items',
    'measure-whole-pieces', 'small-array-total', 'pairing-leftover',
    'equal-tray-total', 'unknown-group-size', 'unknown-dividend',
    'split-array-part', 'nested-bag-total', 'zero-one-groups',
    'comparison-amount', 'comparison-factor', 'delivery-then-use',
    'purchase-change', 'factor-partner', 'tens-contribution',
    'neighbor-product-change',
})


def require(condition, message):
    if not condition:
        raise ValueError(message)


NUMBER = r'(\d{1,3}(?:,\d{3})*)'


def whole(text):
    require(re.fullmatch(r'\d{1,3}(,\d{3})*', text) is not None, f'Badly written number {text!r}')
    require(len(text) < 4 or ',' in text, f'Missing thousands separator in {text!r}')
    return int(text.replace(',', ''))


def counts(pattern, prompt):
    match = re.fullmatch(tolerant(pattern), prompt)
    require(match is not None, 'Ambiguous or unsupported equal-groups wording')
    return tuple(int(value) for value in match.groups())


def numbers(pattern, prompt):
    match = re.fullmatch(tolerant(pattern), prompt)
    require(match is not None, 'Ambiguous or unsupported equal-groups wording')
    return tuple(whole(value) for value in match.groups())


def grouped(figure, total, size, unit):
    require(figure == {'kind': 'grouped-counters', 'total': total,
                       'groupSize': size, 'unit': unit},
            'Visible counter groups contradict the story or its unit')
    require(0 < total <= 64 and 2 <= size <= 8 and (total + size - 1) // size <= 8,
            'Grouped counters exceed visible renderer capacity')


def array(figure):
    require(figure is not None and figure['kind'] == 'unit-array', 'Unit-square array required')
    rows, columns = figure['rows'], figure['columns']
    require(type(rows) is int and type(columns) is int and 1 <= rows <= 10 and 1 <= columns <= 10,
            'Array dimensions must be visible positive integer counts')
    split = figure.get('splitAfterRow')
    require(split is None or type(split) is int and 0 < split < rows,
            'Array split must create two disjoint nonempty row regions')
    require(set(figure) <= {'kind', 'rows', 'columns', 'splitAfterRow'}, 'Unexpected array semantics')
    return rows, columns, split


def scene_area_model(figure, across, down):
    # A scene figure: one area model whose sides are the stated parts, with
    # every region product left for the learner (masked, not printed).
    require(figure is not None and figure.get('kind') == 'scene', 'Area-model scene required')
    elements = figure['scene']['elements']
    require(len(elements) == 1 and elements[0]['type'] == 'areaModel', 'One area model expected')
    model = elements[0]
    require(model['across'] == across and model['down'] == down, 'Area model sides must match the stated parts')
    require(model.get('products', 'derived') != 'shown', 'Region products must stay unknown')


def whole_division(total, divisor):
    require(total >= 0 and divisor > 0, 'Invalid whole-item division domain')
    result = Fraction(total, divisor)
    require(result.denominator == 1, 'A supposedly exact whole-item share is fractional')
    return result


def solve_parity(public):
    """Odd and even by name: one number, or every such number in a list."""
    prompt, response, figure = public['prompt'], public['response'], public.get('figure')
    one = re.fullmatch(r'Is (\d+) odd or even\?', prompt)
    if one:
        total = int(one[1])
        require(1 <= total <= 20, 'Pairing scope is one through twenty')
        if figure is not None:
            grouped(figure, total, 2, 'counters')
        want = 'Odd' if total % 2 else 'Even'
        require(sorted(o['label'] for o in response['options']) == ['Even', 'Odd'], 'Two names')
        return next(o['id'] for o in response['options'] if o['label'] == want)
    many = re.fullmatch(r'Which of these numbers are (odd|even)\? Select every \1 number\.', prompt)
    require(many is not None and response['kind'] == 'multi-select', 'Unreadable odd or even question')
    values = {o['id']: int(o['label']) for o in response['options']}
    require(all(1 <= v <= 20 for v in values.values()) and len(set(values.values())) == len(values), 'Different numbers up to twenty')
    keys = sorted(i for i, v in values.items() if (v % 2 == 1) == (many[1] == 'odd'))
    require(len(keys) == response['selectionCount'], 'The stated number of choices')
    return json.dumps(keys, separators=(',', ':'))


def solve_equal_groups(public):
    """No private answer, explanation, seed reconstruction or generator import is used."""
    template, prompt = public['templateId'], public['prompt']
    if template == 'pairing-leftover' and public['response']['kind'] != 'number':
        return solve_parity(public)
    require(template in EQUAL_GROUPS and public['response']['kind'] == 'number',
            'Unsupported family or response kind')
    figure = public.get('figure')
    diagram_families = {'full-kits', 'seats-needed', 'kit-leftovers', 'small-array-total',
                        'pairing-leftover', 'equal-tray-total', 'split-array-part',
                        'comparison-factor', 'neighbor-product-change'}
    require(template in diagram_families or template == 'tens-contribution' or figure is None,
            'Unexpected diagram for a text-only story')
    if template in {'full-kits', 'kit-leftovers'}:
        classic = (r'How many full kits can you make\?' if template == 'full-kits' else
                   r'After making as many full kits as possible, how many beads are left\?')
        bead = re.fullmatch(tolerant(
            r'You have ' + NUMBER + r' beads\. Each full kit needs exactly ' + NUMBER + r' beads\. ' + classic), prompt)
        if bead:
            total, size = (whole(value) for value in bead.groups())
            unit = 'beads'
        else:
            found = re.findall(NUMBER, prompt)
            require(len(found) == 2, 'A kit story states the total and the group size')
            total, size = (whole(value) for value in found)
            unit = figure['unit'] if figure else None
        require(total > 0 and size > 1 and total <= 9999, 'Invalid kit counts')
        if figure is None:
            require(total > 64, 'A small kit story shows its groups')
        else:
            grouped(figure, total, size, unit)
        quotient, remainder = divmod(total, size)
        return quotient if template == 'full-kits' else remainder
    if template == 'seats-needed':
        van = re.fullmatch(tolerant(
            NUMBER + r' visitors need rides\. Each van seats ' + NUMBER + r' visitors\. What is the fewest vans needed\?'), prompt)
        if van:
            total, seats = (whole(value) for value in van.groups())
            unit = 'visitors'
        else:
            found = re.findall(NUMBER, prompt)
            require(len(found) == 2, 'A seating story states the total and the group size')
            total, seats = (whole(value) for value in found)
            unit = figure['unit'] if figure else None
        require(total > 0 and seats > 1 and total <= 9999, 'Visitors and van capacity must be positive')
        if figure is None:
            require(total > 64, 'A small van story shows its groups')
        else:
            grouped(figure, total, seats, unit)
        # Count capacity until everyone is seated; validate minimality independently.
        vans = 0
        while vans * seats < total:
            vans += 1
        require((vans - 1) * seats < total <= vans * seats, 'Vehicle count is not minimal')
        return vans
    if template == 'share-whole-items':
        total, trays = counts(r'Share ([0-9]+) counters equally among ([0-9]+) trays\. How many counters belong on each tray\?', prompt)
        require(total > 0 and trays >= 2, 'Sharing needs positive stock and nonzero trays')
        return whole_division(total, trays)
    if template == 'measure-whole-pieces':
        shelves = re.fullmatch(tolerant(r'(\d+) shirts are put on shelves, (\d+) on each shelf\. How many shelves are filled\?'), prompt)
        if shelves:
            total, size = (int(value) for value in shelves.groups())
            require(11 <= size <= 25 and total <= 100, 'Shelf groups are 11 to 25 and the total is at most 100')
            pieces = whole_division(total, size)
            require(2 <= pieces <= 9, 'The number of shelves is from 2 to 9')
            return pieces
        length, size = counts(r'A ribbon is ([0-9]+) cm long\. Cut it into pieces exactly ([0-9]+) cm long\. How many pieces will you have\?', prompt)
        require(length > 0 and size > 0, 'Ribbon lengths must be positive')
        pieces = whole_division(length, size)
        if size >= 11:
            require(size <= 25 and length <= 100 and 2 <= pieces <= 9, 'Two-digit pieces stay within 100')
        return pieces
    if template == 'small-array-total':
        require(prompt == 'How many unit squares are in the whole array?', 'Wrong array question')
        rows, columns, split = array(figure)
        require(rows <= 5 and columns <= 5 and split is None, 'Small-array scope or partition mismatch')
        return sum(columns for _ in range(rows))
    if template == 'pairing-leftover':
        if prompt == 'Count the cups by 2s. How many cups are there?':
            require(figure and figure['kind'] == 'grouped-counters', 'The cups are shown in pairs')
            grouped(figure, figure['total'], 2, 'cups')
            require(5 <= figure['total'] <= 16, 'Counting by twos shows 5 to 16 cups')
            return figure['total']
        named = re.fullmatch(r'Put the (\d+) cups? into pairs\. How many are left without a partner\?', prompt)
        if named:
            total = int(named.group(1))
            require(1 <= total <= 20, 'Pairing scope is one through twenty')
            if figure is not None:
                grouped(figure, total, 2, 'cups')
            else:
                require(total > 16, 'A small group of cups is shown')
            return total % 2
        total, = counts(r'Put ([0-9]+) counters into pairs\. How many counters will be left without a partner\?', prompt)
        require(1 <= total <= 20, 'Pairing scope is one through twenty')
        if figure is not None:
            grouped(figure, total, 2, 'counters')
        while total >= 2:
            total -= 2
        return total
    if template in {'equal-tray-total', 'zero-one-groups'}:
        trays, each = counts(r'There are ([0-9]+) trays with ([0-9]+) counters on each tray\. How many counters are there altogether\?', prompt)
        require(trays >= 0 and each >= 0, 'Negative groups or items are impossible')
        if template == 'equal-tray-total':
            require(trays >= 2 and each >= 2, 'Visible equal trays need nonempty groups')
            grouped(figure, trays * each, each, 'counters')
        else:
            require(0 in (trays, each) or 1 in (trays, each), 'Zero/one family needs a special factor')
        return sum(each for _ in range(trays))
    if template == 'unknown-group-size':
        groups, total = counts(r'([0-9]+) equal bags hold ([0-9]+) marbles altogether\. How many marbles are in each bag\?', prompt)
        require(groups >= 2 and total > 0, 'Invalid marble sharing counts')
        return whole_division(total, groups)
    if template == 'unknown-dividend':
        divisor, quotient = counts(r'[?□] ÷ ([0-9]+) = ([0-9]+)\. What number belongs in the blank\?', prompt)
        require(divisor > 0 and quotient >= 0, 'Division by zero or negative count')
        return sum(divisor for _ in range(quotient))
    if template == 'split-array-part':
        match = re.fullmatch(r'The array is split into regions A and B\. How many unit squares are in region ([AB])\?', prompt)
        require(match is not None, 'Missing named array region')
        rows, columns, split = array(figure)
        require(split is not None, 'Partial-product question needs a visible split')
        # Public unit-array convention labels the top region A and bottom region B.
        selected_rows = range(0, split) if match[1] == 'A' else range(split, rows)
        return sum(columns for _ in selected_rows)
    if template == 'nested-bag-total':
        crates, bags, balls = counts(r'There are ([0-9]+) crates\. Each crate has ([0-9]+) bags, and each bag holds ([0-9]+) balls\. How many balls are there\?', prompt)
        require(min(crates, bags, balls) > 0, 'Nested groups must be nonempty')
        return sum(sum(balls for _ in range(bags)) for _ in range(crates))
    if template == 'comparison-amount':
        smaller_unknown = re.fullmatch(tolerant(
            r'Sam has ([0-9]+) tokens\. Sam has ([0-9]+) times as many tokens as Mia\. How many tokens does Mia have\?'), prompt)
        if smaller_unknown:
            larger, multiplier = (int(value) for value in smaller_unknown.groups())
            require(2 <= multiplier <= 9 and 2 <= larger <= 1000 and larger % multiplier == 0,
                    'Smaller-amount comparison stays within 1,000')
            answer = whole_division(larger, multiplier)
            require(2 <= answer <= 100, 'The unknown smaller amount is from 2 to 100')
            return answer
        larger_known = re.fullmatch(tolerant(
            r'Mia has ([0-9]+) tokens\. Sam has ([0-9]+) times as many tokens as Mia\. How many tokens does Sam have\?'), prompt)
        if larger_known:
            smaller, multiplier = (int(value) for value in larger_known.groups())
            require(smaller > 0 and multiplier >= 2, 'Multiplicative comparison scope')
            return sum(smaller for _ in range(multiplier))
        found = [int(value.replace(',', '')) for value in re.findall(NUMBER, prompt)]
        require(len(found) == 2 and 'times as many' in prompt, 'A times-as-many story states two numbers')
        amount, multiplier = found
        require(2 <= multiplier <= 9, 'The multiplier is a counting number from 2 to 9')
        same_holder = re.search(
            r'(\w+) has [\d,]+\b.+\1 has \d+ times as many', prompt)
        if (
            prompt.startswith('A collection has')
            or same_holder
            or re.search(r'That is \d+ times as many', prompt)
        ):
            require(amount % multiplier == 0, 'The larger amount is a whole number of copies')
            answer = whole_division(amount, multiplier)
            require(2 <= answer <= 100, 'The unknown smaller amount is from 2 to 100')
            return answer
        require(amount > 0, 'Multiplicative comparison scope')
        return sum(amount for _ in range(multiplier))
    if template == 'comparison-factor':
        smaller, larger = counts(r'Mia has ([0-9]+) tokens\. Sam has ([0-9]+) tokens\. Sam has how many times as many tokens as Mia\?', prompt)
        require(0 < smaller < larger, 'Comparison requires a positive reference quantity')
        require(figure == {'kind': 'bar-chart', 'categories': ['Mia', 'Sam'],
                           'values': [smaller, larger], 'valueLabel': 'Tokens'},
                'Comparison chart contradicts named amounts')
        return whole_division(larger, smaller)
    if template == 'delivery-then-use':
        boxes, each, used = counts(r'A class gets ([0-9]+) boxes with ([0-9]+) pencils in each\. It uses ([0-9]+) pencils\. How many pencils remain\?', prompt)
        stock = sum(each for _ in range(boxes))
        require(boxes > 0 and each > 0 and 0 <= used <= stock, 'Cannot use more pencils than delivered')
        return stock - used
    if template == 'purchase-change':
        items, price, payment = counts(r'Buy ([0-9]+) notebooks at ([0-9]+) dollars each\. Pay ([0-9]+) dollars\. How many dollars of change should you receive\?', prompt)
        cost = sum(price for _ in range(items))
        require(items > 0 and price > 0 and payment >= cost, 'Payment must cover the complete purchase')
        return payment - cost
    if template == 'factor-partner':
        product, factor, repeated_product = counts(r'One factor of ([0-9]+) is ([0-9]+)\. What is its partner in a factor pair with product ([0-9]+)\?', prompt)
        require(product == repeated_product and 1 <= product <= 100 and factor >= 1, 'Inconsistent factor-pair product')
        return whole_division(product, factor)
    if template == 'tens-contribution':
        number, multiplier, repeated_number, tens, ones = counts(r'To find ([0-9]+) × ([0-9]+), split ([0-9]+) into ([0-9]+) \+ ([0-9]+)\. What is the tens partial product\?', prompt)
        require(number == repeated_number and 10 <= number <= 99 and 1 <= multiplier <= 9 and
                tens == number // 10 * 10 and ones == number % 10,
                'Expanded form must preserve the original two-digit number and place values')
        scene_area_model(figure, [tens, ones], [multiplier])
        return sum(tens for _ in range(multiplier))
    if template == 'neighbor-product-change':
        before, after, columns = counts(r'An array grows from ([0-9]+) rows to ([0-9]+) rows, with ([0-9]+) squares per row\. How many squares were added\?', prompt)
        rows, visible_columns, split = array(figure)
        require(after == before + 1 and before > 0 and columns > 0 and
                rows == after and visible_columns == columns and split == before,
                'New array must isolate exactly the added final row')
        return sum(columns for _ in range(after)) - sum(columns for _ in range(before))
    raise ValueError('Missing independent equal-groups solver')
