"""Exact fraction-practice oracle derived only from the public question and diagram."""
import copy
import re
from oracle_wording import tolerant
from fractions import Fraction

FRACTION_CHOICE = frozenset({'fraction-division-expression'})
FRACTION_PRACTICE = FRACTION_CHOICE | frozenset({
    'unit-piece-size', 'fraction-unit-count', 'fraction-line-position',
    'fraction-whole-as-parts', 'equivalent-numerator', 'equivalent-denominator',
    'like-fraction-missing-part', 'like-fraction-difference',
    'mixed-to-improper-numerator', 'improper-whole-part', 'improper-fractional-part',
    'mixed-fraction-difference', 'unlike-fraction-difference', 'fraction-distance-gap',
    'whole-times-fraction', 'whole-sharing-fraction', 'unit-fraction-share',
    'whole-unit-groups', 'fraction-group-count', 'fraction-share-amount', 'fraction-of-quantity',
})

def require(ok, message):
    if not ok:
        raise ValueError(message)

def match(pattern, prompt):
    found = re.fullmatch(tolerant(pattern), prompt)
    require(found is not None, 'Unrecognized fraction prompt: ' + prompt)
    return tuple(map(int, found.groups()))

def expression_value(label):
    """Evaluate the displayed operations, independently of generator metadata."""
    m = re.fullmatch(r'\$\s*(\d+)\s*(\\div|\\times)\s*(\d+)\s*\$', label)
    require(m is not None, 'Unreadable fraction expression: ' + label)
    left, right = int(m[1]), int(m[3])
    if m[2] == r'\div':
        require(right != 0, 'Division by zero in a fraction choice')
        return Fraction(left, right)
    return Fraction(left * right)

def solve_fraction_expression(public):
    m = re.fullmatch(r'Which expression has the same value as \$\\frac\{(\d+)\}\{(\d+)\}\$\?', public['prompt'])
    require(m is not None, 'Unrecognized fraction expression prompt')
    numerator, denominator = map(int, m.groups())
    require(denominator > 0, 'The stated fraction needs a positive denominator')
    target = Fraction(numerator, denominator)
    response = public['response']
    options = response.get('options', [])
    require(response.get('kind') == 'choice' and len(options) == 4, 'Expected four expression choices')
    ids = [option['id'] for option in options]
    require(all(isinstance(value, str) and value for value in ids) and len(set(ids)) == 4,
            'Fraction choices need distinct nonempty identifiers')
    values = [expression_value(option['label']) for option in options]
    require(len(set(values)) == 4, 'Fraction choices have duplicate mathematical values')
    matches = [option['id'] for option, value in zip(options, values) if value == target]
    require(len(matches) == 1, 'Exactly one expression must equal the fraction')
    return matches[0]

def review_fraction_expression_fixtures():
    # Literal public questions cover unit, proper, improper, reducible, and an
    # equivalent quotient with different operands. No generator is imported.
    fixtures = [
        (2, 7, [r'$7 \div 2$', r'$2 \times 7$', r'$2 \div 7$', r'$2 \div 8$'], 2),
        (1, 8, [r'$8 \div 1$', r'$1 \div 8$', r'$1 \div 9$', r'$2 \div 8$'], 1),
        (12, 9, [r'$9 \div 12$', r'$12 \div 10$', r'$12 \div 9$', r'$12 \times 9$'], 2),
        (2, 4, [r'$4 \div 2$', r'$2 \times 4$', r'$2 \div 4$', r'$2 \div 5$'], 2),
        (6, 8, [r'$3 \div 4$', r'$8 \div 6$', r'$6 \times 8$', r'$6 \div 9$'], 0),
    ]
    def check(record):
        require(solve_fraction_expression(record['public']) == record['answer'], 'Wrong fraction-expression key')

    mutants = 0
    for numerator, denominator, labels, correct in fixtures:
        source = {'public': {
            'templateId': 'fraction-division-expression',
            'prompt': f'Which expression has the same value as $\\frac{{{numerator}}}{{{denominator}}}$?',
            'response': {'kind': 'choice', 'options': [
                {'id': f'option-{i}', 'label': label} for i, label in enumerate(labels)
            ]},
        }, 'answer': f'option-{correct}'}
        check(source)
        wrong_key = copy.deepcopy(source)
        wrong_key['answer'] = f'option-{(correct + 1) % 4}'
        missing_answer = copy.deepcopy(source)
        missing_answer['public']['response']['options'][correct]['label'] = r'$999 \div 1$'
        duplicate = copy.deepcopy(source)
        value = expression_value(labels[0])
        duplicate['public']['response']['options'][3]['label'] = f'${2 * value.numerator} \\div {2 * value.denominator}$'
        zero_denominator = copy.deepcopy(source)
        zero_denominator['public']['prompt'] = f'Which expression has the same value as $\\frac{{{numerator}}}{{0}}$?'
        for bad in [wrong_key, missing_answer, duplicate, zero_denominator]:
            require(bad != source, 'Fraction-expression corruption did not apply')
            try:
                check(bad)
            except ValueError:
                mutants += 1
            else:
                raise ValueError('A malformed fraction-expression case was accepted')
    return {'fixtures': len(fixtures), 'mutants': mutants}

def solve_fraction_practice(public):
    from fraction_clause_math_oracle import solve_clause
    clause = solve_clause(public)
    if clause is not None:
        return clause
    name, prompt = public['templateId'], public['prompt']
    require(name in FRACTION_PRACTICE, 'Unknown fraction family')
    if name in FRACTION_CHOICE:
        return solve_fraction_expression(public)
    diagram = public.get('figure')
    if diagram:
        if diagram['kind'] == 'rational-line':
            d, w = diagram['denominator'], diagram['maxWhole']
            require(type(d) is int and 2 <= d <= 12 and type(w) is int and 1 <= w <= 3, 'Invalid line unit grid')
            require(1 <= len(diagram['points']) <= 2, 'Invalid marker count')
            require(all(type(p['numerator']) is int and 0 <= p['numerator'] <= d*w for p in diagram['points']), 'Marker off grid')
            require(len({p['label'] for p in diagram['points']}) == len(diagram['points']), 'Duplicate point labels')
        elif diagram['kind'] == 'fraction-strips':
            d, w = diagram['parts'], diagram['wholes']
            require(type(d) is int and 2 <= d <= 12 and type(w) is int and 1 <= w <= 3, 'Invalid strip units')
            require(all(type(row['selected']) is int and 0 <= row['selected'] <= d*w for row in diagram['rows']), 'Shading outside strip')
        elif diagram['kind'] == 'scene' and name == 'like-fraction-difference' and prompt.startswith('How much more is shaded'):
            pass
        elif diagram['kind'] == 'scene':
            require(name in {'unlike-fraction-difference', 'fraction-distance-gap'}, 'Unexpected fraction representation')
        else:
            raise ValueError('Unexpected fraction representation')
    def strip(n, d, unit):
        require(diagram is not None and diagram['kind'] == 'fraction-strips', 'Expected strip')
        require(diagram['parts'] == d and diagram['rows'][0]['selected'] == n and diagram['unit'] == unit, 'Strip contradicts question')
    def maybe_strip(n, d, unit):
        if diagram is None:
            require(int(d) > 12, 'A strip is required when the denominator fits the figure')
            return
        strip(n, d, unit)
    if name == 'unit-piece-size':
        d, = match(r'One whole strip is divided into (\d+) equal pieces\. What fraction of the whole is one piece\?', prompt)
        strip(1, d, 'one whole')
        return Fraction(1, d)
    if name == 'fraction-unit-count':
        d, = match(r'Each whole is cut into (\d+) equal pieces\. How many pieces are shaded\?', prompt)
        require(diagram is not None, 'Missing count diagram')
        count = diagram['rows'][0]['selected']
        strip(count, d, 'one whole')
        return count
    if name == 'fraction-line-position':
        if re.fullmatch(tolerant(r'What number is at P\?'), prompt):
            # Fifths, tenths and twelfths: the learner counts the steps.
            d = diagram['denominator']
            require(d in (5, 10, 12), 'Unstated steps are fifths, tenths or twelfths')
            require(diagram['points'][0]['numerator'] % d != 0, 'Point sits on a whole number')
        else:
            d, = match(r'What number is at P\? Each whole interval has (\d+) equal steps\.', prompt)
        require(diagram['kind'] == 'rational-line' and diagram['denominator'] == d and diagram['unit'] == 'one whole', 'Line contradicts unit')
        require([p['label'] for p in diagram['points']] == ['P'], 'Missing P')
        return Fraction(diagram['points'][0]['numerator'], d)
    if name == 'fraction-whole-as-parts':
        whole, d = match(r'Write (\d+) wholes? as \?/(\d+)\. What is the missing numerator\?', prompt)
        strip(whole*d, d, 'one whole')
        return whole*d
    if name == 'equivalent-numerator':
        multiplied = re.search(r'(\d+)/(\d+) × □/□ = (\d+)/(\d+)\. What number goes in both boxes\?$', prompt)
        if multiplied:
            a, b, ak, bk = map(int, multiplied.groups())
            require(a and b and ak % a == 0 and bk % b == 0 and ak // a == bk // b, 'The multiplier is not the same on both parts')
            if diagram is None:
                require(bk > 12, 'A strip is required when the denominator fits the figure')
            else:
                strip(ak, bk, 'one whole')
            return ak // a
        renamed = re.search(r'Rename (\d+)/(\d+) as \?/(\d+)\. What is the missing numerator\?$', prompt)
        require(renamed is not None, 'Unrecognized fraction prompt: ' + prompt)
        n, d, target = map(int, renamed.groups())
        result = Fraction(n, d)*target
        require(result.denominator == 1, 'Nonintegral target numerator')
        maybe_strip(result.numerator, target, 'one whole')
        return result
    if name == 'equivalent-denominator':
        n, d, target = match(r'Rename (\d+)/(\d+) as (\d+)/\?\. What is the missing denominator\?', prompt)
        return Fraction(target*d, n)
    if name == 'like-fraction-missing-part':
        n, d, total, target_d = match(r'(\d+)/(\d+) \+ [?□] = (\d+)/(\d+)\. What fraction is missing\?', prompt)
        require(d == target_d, 'Unlike units in like-unit task')
        return Fraction(total, d)-Fraction(n, d)
    if name == 'like-fraction-difference' and prompt.startswith('How much more is shaded'):
        scene = public.get('figure', {}).get('scene', {})
        rects = [e for e in scene.get('elements', []) if e.get('type') == 'rect']
        rows = {}
        for element in rects:
            y = round(element['at'][1])
            rows.setdefault(y, []).append(element)
        require(len(rows) == 2, 'Two models')
        def shaded(group):
            return sum(1 for e in group if e.get('fill') == 'accent-fill')
        ys = sorted(rows)
        first, second = shaded(rows[ys[-1]]), shaded(rows[ys[0]])
        parts = len(rows[ys[-1]])
        require(len(rows[ys[0]]) == parts and first > second >= 1, 'Shaded counts')
        require(public['response']['kind'] == 'fraction', 'Fraction entry')
        return Fraction(first - second, parts)
    if name == 'like-fraction-difference':
        legacy = re.fullmatch(r'A cord is (\d+)/(\d+) meter long\. You remove (\d+)/(\d+) meter\. How many meters remain\?', prompt)
        if legacy:
            a, d, b, other_d = map(int, legacy.groups())
        else:
            found = re.findall(r'(\d+)/(\d+)', prompt)
            require(len(found) >= 2, 'Unrecognized fraction prompt: ' + prompt)
            a, d = map(int, found[0])
            b, other_d = map(int, found[1])
        require(d == other_d and a >= b, 'Invalid like-unit subtraction')
        return Fraction(a-b, d)
    if name == 'mixed-to-improper-numerator':
        whole, n, d, target_d = match(r'Write (\d+) (\d+)/(\d+) as \?/(\d+)\. What is the numerator\?', prompt)
        require(d == target_d and 0 < n < d, 'Invalid mixed notation')
        maybe_strip(whole*d+n, d, 'one whole')
        return whole*d+n
    if name in {'improper-whole-part', 'improper-fractional-part'}:
        pattern = (r'How many complete wholes are in (\d+)/(\d+)\?' if name == 'improper-whole-part' else r'Remove all complete wholes from (\d+)/(\d+)\. What fraction of one whole remains\?')
        n, d = match(pattern, prompt)
        maybe_strip(n, d, 'one whole')
        return n//d if name == 'improper-whole-part' else Fraction(n % d, d)
    if name == 'mixed-fraction-difference':
        legacy = re.fullmatch(r'Find (\d+) (\d+)/(\d+) − (\d+) (\d+)/(\d+)\. Give a fraction or whole number\.', prompt)
        if legacy:
            w, n, d, v, a, b = map(int, legacy.groups())
        else:
            found = re.findall(r'(\d+) (\d+)/(\d+)', prompt)
            require(len(found) == 2, 'Unrecognized fraction prompt: ' + prompt)
            w, n, d = map(int, found[0])
            v, a, b = map(int, found[1])
        require(d == b and 0 < n < a < d and w > v, 'Expected canonical mixed numbers requiring regrouping')
        return w + Fraction(n, d) - v - Fraction(a, b)
    if name == 'unlike-fraction-difference':
        if prompt.startswith('The two bars are the same length'):
            require(diagram is not None and diagram['kind'] == 'scene', 'Two bars')
            rects = [e for e in diagram['scene']['elements'] if e['type'] == 'rect']
            require(rects and all(e.get('stroke') == 'ink' for e in rects), 'Every part has an edge')
            rows = {}
            for rect in rects:
                rows.setdefault(rect['at'][1], []).append(rect)
            require(len(rows) == 2, 'Two bars')
            spans = set()
            for parts in rows.values():
                widths = {round(p['size'][0], 9) for p in parts}
                require(len(widths) == 1, 'Equal parts in a bar')
                left = min(p['at'][0] for p in parts)
                spans.add((round(left, 9), round(left + sum(p['size'][0] for p in parts), 9)))
            require(len(spans) == 1, 'Both bars start and end at the same place')
            amounts = []
            for parts in rows.values():
                shaded = sum(1 for part in parts if part['fill'] != 'paper')
                require(1 <= shaded < len(parts) <= 12, 'A proper shaded bar')
                amounts.append(Fraction(shaded, len(parts)))
            require(amounts[0] != amounts[1], 'The shaded amounts differ')
            return abs(amounts[0] - amounts[1])
        a, b, c, d = match(r'Find (\d+)/(\d+) − (\d+)/(\d+)\.', prompt)
        require(b != d, 'Expected unlike denominators')
        return Fraction(a, b)-Fraction(c, d)
    if name == 'fraction-distance-gap':
        placed = re.fullmatch(r'On a line marked in meters, \$?A\$? is at \$\\frac\{(\d+)\}\{(\d+)\}\$ meter and \$?B\$? is at \$\\frac\{(\d+)\}\{(\d+)\}\$ meter\. How many meters apart are \$?A\$? and \$?B\$?\?', prompt)
        if placed:
            a, b, c, d = map(int, placed.groups())
            first, second = Fraction(a, b), Fraction(c, d)
            require(b != d and first < second, 'Unlike denominators, A before B')
            lines = [e for e in diagram['scene']['elements'] if e['type'] == 'numberLine']
            require(len(lines) == 1 and lines[0].get('denominator') is None, 'One line, with no steps to count')
            marks = [(m['label'], m['at']) for m in lines[0]['marks']]
            require([m[0] for m in marks] == ['A', 'B'] and all(
                abs(at - float(value)) < 1e-9 for (_, at), value in zip(marks, (first, second))), 'Marks at the stated positions')
            return second - first
        d, = match(r'How many meters separate A and B\? Each meter has (\d+) equal steps\.', prompt)
        require(diagram['kind'] == 'rational-line' and diagram['unit'] == 'meters' and diagram['denominator'] == d, 'Distance unit mismatch')
        require([p['label'] for p in diagram['points']] == ['A', 'B'], 'Missing distance markers')
        return abs(Fraction(diagram['points'][1]['numerator']-diagram['points'][0]['numerator'], d))
    if name == 'whole-times-fraction':
        legacy = re.fullmatch(r'Each of (\d+) container(?:s)? holds (\d+)/(\d+) liter\. How many liters do they hold altogether\?', prompt)
        if legacy:
            count, n, d = map(int, legacy.groups())
            maybe_strip(n, d, 'one liter')
            return count*Fraction(n, d)
        frac = re.search(r'(\d+)/(\d+)', prompt)
        groups = re.search(r'(\d+) (bottles|jars|cans|cups|batches|laps|blocks|sessions|drills|pieces|scoops|stickers|beads|beds|strips)\b', prompt)
        require(frac is not None and groups is not None, 'Unrecognized fraction prompt: ' + prompt)
        n, d = int(frac[1]), int(frac[2])
        count = int(groups[1])
        if diagram is None:
            require(d > 12, 'A strip is required when the denominator fits the figure')
        else:
            require(diagram['kind'] == 'fraction-strips' and diagram['parts'] == d and diagram['rows'][0]['selected'] == n and diagram['wholes'] == 1, 'Strip contradicts question')
        return count*Fraction(n, d)
    if name == 'whole-sharing-fraction':
        total, count = match(r'Share (\d+) liter(?:s)? equally among (\d+) people\. How many liters does each person receive\?', prompt)
        return Fraction(total, count)
    if name in {'unit-fraction-share', 'fraction-share-amount'}:
        n, d, count = match(r'Share (\d+)/(\d+) liter equally among (\d+) people\. How many liters does each person receive\?', prompt)
        strip(n, d, 'one liter')
        require((n == 1) if name == 'unit-fraction-share' else (n >= 2), 'Wrong sharing family numerator')
        return Fraction(n, d)/count
    if name == 'whole-unit-groups':
        d, total = match(r'How many 1/(\d+)-liter containers can be filled from (\d+) liter(?:s)?\?', prompt)
        strip(total*d, d, 'one liter')
        return Fraction(total, 1)/Fraction(1, d)
    if name == 'fraction-group-count':
        n, d, total, total_d = match(r'A container holds (\d+)/(\d+) liter\. How many containerfuls are in (\d+)/(\d+) liter(?:s)?\? Count a partial containerful as a fraction\.', prompt)
        require(d == total_d, 'Unexpected common-unit model')
        strip(total, d, 'one liter')
        require(len(diagram['rows']) == 2 and diagram['rows'][1]['selected'] == n, 'Container model disagrees with group size')
        return Fraction(total, total_d)/Fraction(n, d)
    if name == 'fraction-of-quantity':
        total, n, d = match(r'A jug holds (\d+) liter(?:s)?\. You use (\d+)/(\d+) of its water\. How many liters do you use\?', prompt)
        return Fraction(n, d)*total
    raise ValueError('Unimplemented fraction solver: '+name)
