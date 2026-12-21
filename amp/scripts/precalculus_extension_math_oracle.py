"""Independent solutions using only the visible question, including its plot or table."""

import re
import precalculus_inference_math_oracle as inference
from fractions import Fraction


SUPPORTED = inference.SUPPORTED | frozenset("pcx-" + name for name in """
rate-table hole model-window log-scale semilog tangent reciprocal identity
polar-distance circle velocity compose transition
""".split())


def drawing(public):
    [image] = public["figure"]["scene"]["elements"]
    return image


def data(public):
    image = drawing(public)
    assert image["type"] == "table"
    return [(int(row["label"]), int(row["cells"][0])) for row in image["rows"]]


def solve(public):
    name = public["templateId"]
    assert public["response"]["kind"] == "number" and name in SUPPORTED
    text = public["prompt"].replace("$", "")
    numbers = [int(s) for s in re.findall(r"\d+", text)]
    if name in inference.SUPPORTED:
        return inference.solve(public)
    if name == "pcx-rate-table":
        (x, u), (y, v), (z, w) = data(public)
        h = numbers[0]
        assert y - x == z - y == h and numbers[-1] == z + h
        # Third differences vanish for a quadratic.
        following = 3*w - 3*v + u
        return following if "output" in text else Fraction(following - w, h)
    if name == "pcx-hole":
        root, slope, intercept, excluded, *shift = numbers
        assert root == excluded and len(shift) == int("shifts up" in text)

        def value(x):
            return Fraction((x-root)*(slope*x+intercept), x-excluded)

        # Interpolate from either side of the missing point.
        return (value(root - 1) + value(root + 1))/2 + sum(shift)
    if name == "pcx-model-window":
        [capacity] = numbers
        (start, amount), (end, later) = data(public)
        gain = Fraction(later-amount, end-start)
        assert gain > 0 and start == 0
        minute = 0
        while amount <= capacity:
            amount += gain
            minute += 1
        return minute if "first exceed" in text else amount - gain
    if name == "pcx-log-scale":
        base, low, high, *prediction = numbers
        [(x, u), (y, v)] = data(public)
        assert (x, y) == (low, high)
        powers = {base ** k: k for k in range(6)}
        coefficient = Fraction(v-u, powers[y] - powers[x])
        if prediction:
            return v + (powers[prediction[0]] - powers[y])*coefficient
        return coefficient
    if name == "pcx-semilog":
        zero, hours, base, *time = numbers
        image = drawing(public)
        assert image["type"] == "graph"
        u, v = image["points"]
        assert u["x"] == zero == 0 and v["x"] == hours
        for point in [u, v]:
            assert point["label"] == f'({point["x"]}, {point["y"]})'
        slope = Fraction(v["y"] - u["y"], hours)
        assert image["curves"][0]["fn"]["c"] == [u["y"], slope]
        ratio = Fraction(base**v["y"], base**u["y"])
        factor = next(i for i in range(1, 200) if i**hours == ratio)
        return factor if not time else base**u["y"]*factor**time[0]
    if name == "pcx-tangent":
        multiplier, shift, boundary = numbers
        assert shift == boundary
        zero = 90 if r"\tan" in text else 0
        return next(x for x in range(boundary+1, boundary+181)
                    if multiplier*(x-shift) % 180 == zero)
    if name == "pcx-reciprocal":
        scale, multiplier, target = numbers
        assert scale == target and f"=-{target}" in text
        desired = 180 if r"\sec" in text else 270
        return next(x for x in range(1, 361) if multiplier*x % 360 == desired)
    if name == "pcx-identity":
        a, power, b, square, frequency = numbers
        assert power == square == frequency == 2
        # Evaluate at plus and minus 45 degrees. Recover each coefficient
        # by adding or subtracting the values of the original expression.
        positive = a*2 + b*0
        negative = a*0 + b*2
        return Fraction(positive + (negative if "What is A" in text else -negative), 2)
    if name == "pcx-polar-distance":
        (x, u), (y, v) = data(public)
        assert [x, y] == numbers
        if "distance" in text:
            u, v = abs(u), abs(v)
        return Fraction(v-u, y-x)
    if name == "pcx-circle":
        h, _, k, _, square, x = numbers
        candidates = [y for y in range(k-square, k+square+1)
                      if (x-h)**2 + (y-k)**2 == square]
        assert len(candidates) == 2
        return min(candidates) if "lower" in text else max(candidates)
    if name == "pcx-velocity":
        power, x, y, scale, start, end = numbers
        def position(t):
            return t**power + x if "horizontal" in text else y-scale*t
        return Fraction(position(end)-position(start), end-start)
    if name == "pcx-compose":
        _, m, _, _, _, _, _, _, x, y = numbers
        for symbol in reversed(re.search(r"(RS|SR)v", text)[1]):
            if symbol == "R":
                y = -y
            else:
                x += m*y
        return x
    if name == "pcx-transition":
        town, park, p, q = numbers
        a, b = Fraction(p, 100), Fraction(q, 100)
        transition = [[1-a, b], [a, 1-b]]
        # Sum the weights of all two-step paths into one destination.
        dest = int("at the park" in text)
        return sum(count*transition[k][j]*transition[dest][k]
                   for j, count in enumerate([town, park]) for k in range(2))
    raise ValueError(name)


def review_problem(problem):
    expected = solve(problem["public"])
    if expected != Fraction(problem["answer"]):
        raise ValueError(f'{problem["public"]["prompt"]} Expected {expected}')


def self_test():
    inference.self_test()
    def check(name, prompt, answer):
        assert solve({"templateId": "pcx-" + name, "prompt": prompt,
                      "response": {"kind": "number"}}) == answer

    check("tangent", r"y=\tan(6(x-9)), x=9", 24)
    check("circle", "(x-3)^2+(y-2)^2=25 at x=6, lower", -2)
    check("transition", "80, 40, 25%, 50% at the park", 40)
    check("transition", "16, 16, 50%, 25% in town", 11)
    check("identity", r"2(\sin x+\cos x)^2+5(\sin x-\cos x)^2=A+B\sin(2x). What is B?", -3)
