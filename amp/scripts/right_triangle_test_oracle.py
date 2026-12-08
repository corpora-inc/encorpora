"""Public-givens review of the right-triangle and angle task extensions.

Exact radical arithmetic is independent of the TypeScript authoring helpers.
No private answer, variant, hint or explanation is used to solve an item.
"""
import json
import math
import re
import sys
from fractions import Fraction as F
from radical_public_oracle import tex_value
from radical_math_oracle import root, rational, multiply, scale, add, require
from function_behavior_math_oracle import evaluate


def clean(text):
    return text.replace('$', '').replace('−', '-').replace('{,}', '').replace(',', '')


def exact(text):
    text = clean(text).strip()
    # The shared parser bounds literal roots at 10,000. This family's larger
    # single-root distractors use the same exact arithmetic directly.
    large = re.fullmatch(r'(\d*)\\sqrt\{(\d+)\}', text)
    if large and int(large[2]) > 10000:
        require(int(large[2]) <= 126000, 'Radicand outside task range')
        return scale(root(int(large[2])), int(large[1] or 1))
    return tex_value(text)


def pi_coefficient(text):
    """Coefficient of pi in 2\\pi, \\frac{5\\pi}{6} or -\\frac{\\pi}{3}."""
    m = re.fullmatch(r'(-?)(?:\\frac\{(\d*)\\pi\}\{(\d+)\}|(\d*)\\pi)', text.strip())
    require(m, 'Unparsed multiple of pi: ' + text)
    value = F(int(m[2] or 1), int(m[3])) if m[3] else F(int(m[4] or 1))
    return -value if m[1] else value


def recognizes(public):
    p = clean(public['prompt'])
    if public['templateId'] == 'degree-radian-conversion':
        return p.startswith(('Add ', 'Angle P measures', 'The diagram shows an angle measured counterclockwise'))
    if public['templateId'] == 'complementary-trig':
        return 'Which expression is equivalent to' in p or 'Choose the exact value.' in p
    if public['templateId'] == 'special-triangle-in-figure':
        return any(s in p for s in ('center O=(h', 'vertices of square ABCD', 'An isosceles right triangle ABC', 'vertices of rectangle ABCD'))
    return public['templateId'] == 'trig-ratio' and any(s in p for s in (
        'Enter a fraction or decimal.', 'What is \\tan A?', 'scale factor from the first triangle',
        'Which expression gives hypotenuse', 'CD is perpendicular to AB'))


def choose(public, expected, reader=exact):
    options = public['response']['options']
    require(len(options) == 4, 'Expected four options')
    values = [reader(o['label']) for o in options]
    require(all(values[i] != values[j] for i in range(4) for j in range(i)), 'Equivalent distractors')
    matches = [o['id'] for o, value in zip(options, values) if value == expected]
    require(len(matches) == 1, 'Expected exactly one mathematically correct choice')
    return matches[0]


def solve(public):
    require(recognizes(public), 'Unknown right-triangle extension')
    p = clean(public['prompt'])
    if public['templateId'] == 'degree-radian-conversion':
        if p.startswith('The diagram'):
            elements = public['figure']['scene']['elements']
            ray = next(e for e in elements if e.get('id') == 'terminal-ray')
            arc = next(e for e in elements if e.get('id') == 'counterclockwise')
            x, y = ray['to']
            quadrant = 0 if x > 0 and y > 0 else 1 if x < 0 and y > 0 else 2 if x < 0 and y < 0 else 3
            require(arc.get('arrow') == 'end' and arc['from'] == 0 and 0 < arc['to'] < 360, 'Counterclockwise arrow missing')
            require(abs(math.cos(math.radians(arc['to']))-x/2) < 1e-10 and abs(math.sin(math.radians(arc['to']))-y/2) < 1e-10, 'Arrow and ray disagree')
            require(not any('°' in e.get('text', '') or '\\circ' in e.get('text', '') for e in elements), 'Angle label discloses answer')
            opts = public['response']['options']
            values = [pi_coefficient(clean(o['label'])) for o in opts]
            # 0 <= theta < 2pi is stated; a negative coterminal measure is outside it.
            inside = [i for i, v in enumerate(values) if 0 <= v < 2]
            require(len(inside) == 3 and all(-2 <= v < 0 for i, v in enumerate(values) if i not in inside), 'One-turn interval')
            quadrants = [int(values[i]*2) for i in inside]
            require(len(set(quadrants)) == 3 and quadrant in quadrants, 'Ambiguous quadrant choices')
            return opts[inside[quadrants.index(quadrant)]]['id']
        terms = re.findall(r'\\frac\{\d*\\pi\}\{\d+\}|\d*\\pi', p)
        require(len(terms) == 2, 'Expected two radian terms')
        coefficients = [pi_coefficient(t) for t in terms]
        first, second = coefficients
        require(first.denominator != second.denominator and min(first.denominator, second.denominator) > 1, 'Displayed fractions must have unlike denominators')
        total = sum(coefficients)
        require(0 < total <= 2 and (total*360).denominator == 1, 'Sum task range')
        misconception_values = {180*total, 180*first, 360*total, 180*F(first.numerator+second.numerator, first.denominator+second.denominator)}
        require({evaluate(clean(o['label']).replace('^\\circ', '')) for o in public['response']['options']} == misconception_values, 'Distractors must use the displayed fractions')
        return choose(public, rational(180*total), lambda label: rational(evaluate(clean(label).replace('^\\circ', ''))))
    if public['templateId'] == 'complementary-trig':
        if 'Which expression is equivalent to' in p:
            a, b = map(int, re.search(r'\\sin (\d+)\^\\circ\\cos (\d+)\^\\circ', p).groups())
            require(a+b == 90 and a != 45 and 10 <= a <= 80, 'Complementary angle domain')
            def trig_value(text):
                s = clean(text)
                s = re.sub(r'\\(sin|cos)(\^2)? (\d+)\^\\circ', lambda m: '('+str(getattr(math, m[1])(math.radians(int(m[3])))) + (')^2' if m[2] else ')'), s)
                return float(evaluate(s))
            # sin(a)cos(b)+cos(a)sin(b) is sin(a+b)=sin(90°)=1.
            opts = public['response']['options']; values = [trig_value(o['label']) for o in opts]
            require(all(abs(values[i]-values[j]) > 1e-8 for i in range(4) for j in range(i)), 'Equivalent product-sum choices')
            matches = [o['id'] for o, value in zip(opts, values) if abs(value-1) < 1e-10]
            require(len(matches) == 1, 'Incorrect cofunction expression')
            return matches[0]
        given = re.search(r'\\(?:sin A|cos B)=(.+?)\. What', p)[1]
        q = exact(given)
        q2 = multiply(q, q)[1]
        require(0 < q2 < 1 and q2 != F(1, 2), 'Radical cofunction domain')
        # A unit-hypotenuse triangle has one leg q and the other sqrt(1-q²).
        # Viewing it from the other acute vertex makes the same leg adjacent.
        return choose(public, q)
    if 'Enter a fraction or decimal.' in p:
        a, h = map(int, re.search(r'\\cos A=\\frac\{(\d+)\}\{(\d+)\}', p).groups())
        leg = math.isqrt(h*h-a*a)
        require(leg*leg == h*h-a*a, 'Missing leg is not rational')
        return F(leg, h)
    if 'What is \\tan A?' in p:
        vertex, degrees = re.search(r'\\angle ([AB])=(\d+)\^\\circ', p).groups()
        angle = int(degrees) if vertex == 'A' else 90-int(degrees)
        hyp = F(re.search(r'AB=(\d+(?:\.\d+)?)', p)[1])
        require(4 <= hyp <= 200 and angle in (30, 60), 'Special angle range')
        # Cut an equilateral triangle of side 2; its altitude squared is 3.
        return choose(public, root(F(3) if angle == 60 else F(1, 3)))
    if 'scale factor from the first triangle' in p:
        given = re.search(r'\\sin [A-Z]=(\\frac\{\d+\}\{\d+\})', p)
        if given:
            expected = exact(given[1])
        else:
            sides = re.search(r'[A-Z]{2}=(\d+) and [A-Z]{2}=(\d+)', p)
            expected = rational(F(int(sides[1]), int(sides[2])))
        return choose(public, expected)
    if 'Which expression gives hypotenuse' in p:
        leg = float(re.search(r'BC=(\d+(?:\.\d+)?)', p)[1])
        numeric = re.search(r'\\angle A=(\d+)\^\\circ', p)
        angle = int(numeric[1]) if numeric else 29
        # Construct a unit direction from the angle, intersect it with y=leg.
        expected = leg / math.sin(math.radians(angle))
        def trig_value(text):
            s = clean(text).replace('\\theta', str(angle)+'^\\circ')
            s = re.sub(r'\\(sin|cos) (\d+)\^\\circ', lambda m: '('+str(getattr(math, m[1])(math.radians(int(m[2]))))+')', s)
            return float(evaluate(s))
        opts = public['response']['options']; values = [trig_value(o['label']) for o in opts]
        require(all(abs(values[i]-values[j]) > 1e-7 for i in range(4) for j in range(i)), 'Coincident trig choices')
        good = [o['id'] for o, v in zip(opts, values) if abs(v-expected) < 1e-7]
        require(len(good) == 1, 'Wrong hypotenuse expression')
        return good[0]
    if 'CD is perpendicular to AB' in p:
        p0, h = map(F, re.search(r'AD=([\d.]+) and CD=([\d.]+)', p).groups())
        # Let A=(0,0), C=(p,h), B=(b,0). AC perpendicular BC gives b=p+h²/p.
        b = (p0*p0+h*h)/p0
        require(b > p0 > 0 and h*h == p0*(b-p0), 'Altitude geometry')
        # In the whole triangle, sin B=AC/AB, cos B=BC/AB, hence tan² B=AC²/BC².
        tangent = root((p0*p0+h*h)/((b-p0)**2+h*h))
        return choose(public, tangent)
    if 'center O=(h' in p:
        horizontal = re.search(r'A=\(h\+(\d+)k\+\\sqrt\{(\d+)\}\)', p)
        vertical = re.search(r'A=\(h\+\\sqrt\{(\d+)\}k\+(\d+)\)', p)
        require(horizontal or vertical, 'Missing symbolic offsets')
        a, b = map(int, horizontal.groups() if horizontal else reversed(vertical.groups()))
        # Subtract symbolic center coordinates, then take the distance between
        # perpendicular radius vectors (a,sqrt(b)) and (-sqrt(b),a).
        return choose(public, root(2*a*a+2*b))
    if 'vertices of square ABCD' in p:
        kind, given = re.search(r'circle with (radius|diameter) (.+?)\. What', p).groups()
        radius = exact(given)
        if kind == 'diameter': radius = scale(radius, F(1, 2))
        # Four vertices at (+/-x,+/-x): radius squared=2x², side=2x.
        r2 = multiply(radius, radius)[1]
        return choose(public, root(2*r2))
    if 'An isosceles right triangle ABC' in p:
        h = int(re.search(r'AB=(\d+)', p)[1])
        leg = root(F(h*h, 2))
        return choose(public, add(rational(h), scale(leg, 2)))
    if 'vertices of rectangle ABCD' in p:
        coefficient = int(re.search(r'area is (\d+)\\sqrt\{3\}', p)[1])
        # If short=x and diagonal=2x, long²=3x² and area²=3x⁴.
        short = math.isqrt(coefficient)
        require(short*short == coefficient, 'Nonintegral diameter')
        require(3*short**4 == 3*coefficient**2, 'Area check')
        return F(2*short)
    raise ValueError('Unparsed task')


def review_problem(problem):
    expected = solve(problem['public'])
    actual = problem['answer']
    require(F(actual) == expected if isinstance(expected, F) else actual == expected, 'Incorrect answer key')
    return expected


def self_test():
    require(exact(r'\frac{2\sqrt{12}}{4}') == root(3), 'Equivalent radical forms')
    require(root(F(240, 180)**2) == rational(F(4, 3)), 'Altitude fixture')
    require(root(60**2-48**2) == rational(36), 'Missing leg fixture')


if __name__ == '__main__':
    self_test()
    count = 0
    for line in sys.stdin:
        if line.strip():
            review_problem(json.loads(line)); count += 1
    print(f'{count} right-triangle task cases passed')
