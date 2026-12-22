"""Independent checks on the publicly displayed points, coefficients and domains."""

import math
import re
from fractions import Fraction

SUPPORTED = frozenset(
    "pcx-" + name
    for name in """
composition preimages quotient-line canceled-zero secant exp-fit log-fit constraint
drift cycle wave-rates angle-set exp-roots focus-rule polar-circle polynomial-signs rational-signs
""".split()
)


def diagram(public):
    [image] = public["figure"]["scene"]["elements"]
    return image


def rows(public):
    image = diagram(public)
    assert image["type"] == "table"
    return [(int(row["label"]), *row["cells"]) for row in image["rows"]]


def solve(public):
    key = public["templateId"]
    text = public["prompt"].replace("$", "")
    values = [int(n) for n in re.findall(r"\d+", text)]
    if key == "pcx-composition":
        scale, exponent, offset, x = values
        source = diagram(public)
        if source["type"] == "table":
            y = dict(rows(public))[x]
        else:
            [curve] = source["curves"]
            y = sum(c * x**i for i, c in enumerate(curve["fn"]["c"]))
            [p] = source["points"]
            assert p["x"] == x and p["y"] == y and p["label"] == f"({x}, {y})"
        return scale * y**exponent - offset
    if key in {"pcx-polynomial-signs", "pcx-rational-signs"}:
        start, end, a, b, factor, c, zero = values
        assert start == zero == 0 and 0 < a < b < c < end
        count = 0
        for x in range(start, end + 1):
            if key == "pcx-rational-signs":
                assert factor == b
                if x in (b, c):
                    continue
                y = Fraction((x - a) * (x - b), (x - factor) * (x - c))
            else:
                y = (x - a) * (x - b) ** factor * (x - c)
            if (
                (r"\ge" in text and y >= 0)
                or (r"\le" in text and y <= 0)
                or ("<" in text and y < 0)
                or (">" in text and y > 0)
            ):
                count += 1
        return count
    if key == "pcx-focus-rule":
        pair = [row["cells"] for row in diagram(public)["rows"]]
        v, w, f, g = pair
        assert all(x + y == u + z for x, y, u, z in zip(v, w, f, g))
        axis = 0 if v[0] != w[0] else 1
        assert ("(y-" if axis == 0 else "(x-") in text
        # At a vertex, the product of the two focal distances is b squared.
        return round(math.dist(v, f) * math.dist(v, g))
    if key == "pcx-polar-circle":
        a, b = map(int, re.findall(r"[-+]?\d+", text))
        # The graph includes the pole and its two axis intercepts.
        return b / 2 if "vertical" in text else math.hypot(a, b) / 2
    if key == "pcx-preimages":
        [height] = values
        image = diagram(public)
        hits = []
        for segment in image["segments"]:
            x0, y0 = segment["from"]
            x1, y1 = segment["to"]
            assert min(y0, y1) < height < max(y0, y1)
            assert abs(x1 - x0) == abs(y1 - y0)
            hits.append(x0 + Fraction(height - y0, y1 - y0) * (x1 - x0))
        assert len(set(hits)) == 2
        return max(hits) - min(hits) if "distance" in text else sum(hits)
    if key == "pcx-quotient-line":
        m, power, coefficient, minus, pole, *point = values

        def numerator(x):
            return m * x**power + coefficient * x - minus

        # Subtract the remainder P(pole) before evaluating the quotient at zero.
        intercept = Fraction(numerator(0) - numerator(pole), -pole)
        if not point:
            return intercept
        x, duplicate = point
        assert duplicate == x
        return Fraction(numerator(x), x - pole) - (m * x + intercept)
    if key == "pcx-canceled-zero":
        p, b, c, q, d, e = values
        top = {x for x in range(b + 1) if x**p - b * x + c == 0}
        bottom = {x for x in range(d + 1) if x**q - d * x + e == 0}
        assert len(top & bottom) == 1
        [answer] = bottom - top if "vertical" in text else top - bottom
        return answer
    if key == "pcx-secant":
        a, b, x = values
        readings = dict(rows(public))
        assert a == min(readings) < x < b == max(readings)
        # Weighted endpoints, with no copied slope/intercept calculation.
        estimate = Fraction((b - x) * readings[a] + (x - a) * readings[b], b - a)
        return estimate - readings[x] if "minus" in text else estimate
    if key == "pcx-exp-fit":
        (_, u, v) = values
        [(a, first), (b, last)] = rows(public)
        assert (a, b) == (u, v)
        # Search signed whole percent changes using exact rational growth.
        matches = [
            i
            for i in range(-99, 101)
            if first * (100 + i) ** (b - a) == last * 100 ** (b - a)
        ]
        [percent] = matches
        return (
            percent if "percent" in text else first / Fraction(100 + percent, 100) ** u
        )
    if key == "pcx-log-fit":
        (_, u, v, *zero) = values
        [(a, first), (b, last)] = rows(public)
        assert (a, b) == (u, v)
        slope = (last - first) / (math.log1p(b) - math.log1p(a))
        intercept = last - slope * math.log1p(b)
        if zero:
            assert zero == [0] and math.isclose(intercept, round(intercept))
            return round(intercept)
        assert abs(slope - round(slope)) < 0.49999
        return round(slope)
    if key == "pcx-constraint":
        a, power, b, c, _ = values

        def total(t):
            return -a * t**power + b * t + c

        peak = max(range(b + 1), key=total)
        assert total(peak - 1) == total(peak + 1) < total(peak)
        return total(peak) if "largest" in text else peak
    if key == "pcx-drift":
        (a, prediction, observed), (b, final, count) = rows(public)
        assert values[:2] == [a, b] and prediction == observed
        widening = (final - prediction) + (observed - count)
        return Fraction(widening, b - a) if "per day" in text else widening
    if key == "pcx-cycle":
        period, start = values
        phase = 0 if "top" in text else math.pi

        def height(t):
            return math.cos(phase + 2 * math.pi * (t - start) / period)

        for t in range(start + 1, start + period + 1):
            if abs(height(t)) < 1e-9 and (height(t + 1) < height(t - 1)) == (
                "down" in text
            ):
                return t
        raise AssertionError(text)
    if key == "pcx-wave-rates":
        _, x, y, repeated, z = values
        image = diagram(public)
        [curve] = image["curves"]
        rule = curve["fn"]
        assert repeated == y and rule["f"] == "sin"
        heights = {}
        for p in image["points"]:
            t = p["x"]
            assert p["label"] == f"({t}, {p['y']})"
            assert math.isclose(
                p["y"], rule["a"] * math.sin(rule["b"] * (t - rule["h"])), abs_tol=1e-9
            )
            heights[t] = p["y"]
        first = Fraction(heights[y] - heights[x], y - x)
        second = Fraction(heights[z] - heights[y], z - y)
        return second - first if "minus" in text else second
    if key == "pcx-angle-set":
        power, multiplier, rhs, start, limit = values
        # Enumerate on the inner degree lattice and discard vertical breaks.
        roots = [
            Fraction(t, multiplier)
            for t in range(start, multiplier * limit)
            if t % 180 != 90 and math.isclose(math.tan(math.radians(t)) ** power, rhs)
        ]
        return max(roots) if "greatest" in text else len(roots)
    if key == "pcx-exp-roots":
        base, power, *rest, zero = values
        assert zero == 0
        if len(rest) == 5:
            h, coefficient, repeated, duplicate, constant = rest
            assert h == duplicate
        else:
            coefficient, repeated, constant = rest
            h = 0
        assert repeated == base
        [root] = [
            x
            for x in range(-16, 17)
            if Fraction(base) ** (power * (x + h))
            - coefficient * Fraction(base) ** (x + h)
            == constant
        ]
        return root
    raise ValueError(key)


def self_test():
    assert (
        solve({"templateId": "pcx-cycle", "prompt": "20 seconds, 4 seconds, top, down"})
        == 9
    )
    assert (
        solve({"templateId": "pcx-exp-roots", "prompt": "2^{2(x+5)}-4(2^{x+5})-32=0"})
        == -2
    )
    assert (
        solve(
            {
                "templateId": "pcx-angle-set",
                "prompt": "tan^2(3x)=1 on 0 to 90, greatest",
            }
        )
        == 75
    )
