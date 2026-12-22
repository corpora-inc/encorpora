"""Least-squares line and correlation coefficient, computed from the table.

The sums use the raw-score formulas in exact fractions, not deviations from
the means, and r is rounded with 40-digit decimals.
"""
import json
import re
from decimal import Decimal, ROUND_HALF_UP, getcontext
from fractions import Fraction as F

getcontext().prec = 40
SUPPORTED = frozenset({"regression-fit-compute"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def rounded(value, digits):
    """Half-up rounding of an exact or 40-digit value, refusing near ties."""
    if isinstance(value, F):
        value = Decimal(value.numerator) / Decimal(value.denominator)
    scaled = abs(value) * 10 ** digits
    require(abs(scaled % 1 - Decimal("0.5")) > Decimal("0.01"), "Too close to a rounding tie")
    out = value.quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP)
    text = format(out, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return "0" if text == "-0" else text


def fit(xs, ys):
    n = len(xs)
    sx, sy = sum(xs), sum(ys)
    pxy = n * sum(x * y for x, y in zip(xs, ys)) - sx * sy
    pxx = n * sum(x * x for x in xs) - sx * sx
    pyy = n * sum(y * y for y in ys) - sy * sy
    require(pxx > 0 and pyy > 0, "The data vary")
    a = F(pxy, pxx)
    return a, (sy - a * sx) / n, Decimal(pxy) / (Decimal(pxx) * Decimal(pyy)).sqrt()


def meaning(label, r):
    if label.startswith("Proof that"):
        return False
    strong = {"A strong": True, "A weak": False}[" ".join(label.split()[:2])]
    require("as $x$ increases, $y$ tends to " in label, f"Unread meaning {label!r}")
    rises = label.endswith("increase")
    return rises == (r > 0) and strong == (abs(r) > Decimal("0.7"))


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    (table,) = public["figure"]["scene"]["elements"]
    (hx, *xs), (hy, *ys) = table["rows"]
    require((hx, hy) == ("x", "y") and 5 <= len(xs) <= 7, "Five to seven pairs")
    xs, ys = [int(v) for v in xs], [int(v) for v in ys]
    words = {5: "five", 6: "six", 7: "seven"}
    require(f"for {words[len(xs)]} " in public["prompt"], "The prompt counts the pairs")
    places = {"Round $a$ and $b$ to the nearest tenth and $r$ to the nearest hundredth.": 1,
              "Round all three to the nearest hundredth.": 2}
    stated = [digits for text, digits in places.items() if text in public["prompt"]]
    require(len(stated) == 1, "The rounding is stated")
    (digits,) = stated
    a, b, r = fit(xs, ys)
    require(abs(r) >= Decimal("0.85") or abs(r) <= Decimal("0.5"), "The strength is beyond argument")
    (bank,) = public["response"]["banks"]
    hits = [o["id"] for o in bank["options"] if meaning(o["label"], r)]
    require(len(hits) == 1, "One true meaning")
    return json.dumps([[rounded(a, digits)], [rounded(b, digits)], [rounded(r, 2)], hits], separators=(",", ":"))


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    rules = problem["workGrading"]["fields"]
    values = json.loads(expected)
    require([rules[i][0]["value"] for i in range(3)] == [v[0] for v in values[:3]], "The rule holds the values")
    require(rules[3][0]["accept"] == values[3], "The rule holds the meaning")


def self_test():
    a, b, r = fit([1, 2, 4, 5], [60, 70, 75, 95])
    require((a, b) == (F(15, 2), F(105, 2)) and rounded(r, 2) == "0.93", "Lesson example")
    require(rounded(F(-1, 3), 2) == "-0.33" and rounded(F(9, 10), 2) == "0.9", "Rounding")
    label = "A strong linear association: as $x$ increases, $y$ tends to decrease"
    require(meaning(label, Decimal("-0.95")) and not meaning(label, Decimal("0.95")), "Direction")
    require(not meaning(label, Decimal("-0.3")), "Strength")
