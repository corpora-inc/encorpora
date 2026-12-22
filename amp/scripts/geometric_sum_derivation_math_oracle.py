"""The derivation of a finite geometric sum, checked line by line.

S is found by adding the stated terms one at a time. A line is true when both
of its sides have the same exact value for that S. Reasons are judged by the
facts they claim about the two printed lines.
"""
import re
from fractions import Fraction as F

from tex_value_kit import parse, require, sides, value

SUPPORTED = frozenset({"geometric-sum-derivation"})
CHOICE_REVIEW = SUPPORTED
COUNTS = {"four": 4, "five": 5, "six": 6}


def holds(tex, total):
    left, right = sides(tex)
    return value(left, {"S": total}) == value(right, {"S": total})


def terms(tex):
    """The values of the terms on the right side of a printed sum."""
    right = tex.split(" = ", 1)[1]
    return [value(parse(part)) for part in right.split(" + ")]


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    prompt, options = public["prompt"], public["response"]["options"]
    given = re.search(r"first term \$(\d+)\$, common ratio \$(.+?)\$ and (\w+) terms\.", prompt)
    require(given is not None, "The series is stated")
    a, r, n = F(given[1]), value(parse(given[2])), COUNTS[given[3]]
    require(r != 1 and a != 0, "A true geometric series")
    series, term = [], a
    for _ in range(n):
        series.append(term)
        term *= r
    total = sum(series)
    lines = dict(re.findall(r"Line (\d): \$(.+?)\$(?=\.)", prompt))
    require(set(lines) == set("1234"), "Four lines")
    blank = [k for k, tex in lines.items() if tex == "\\square"]
    for k, tex in lines.items():
        if k not in blank:
            require(holds(tex, total), f"Line {k} is false")
    if blank:
        (k,) = blank
        require(k != "1" and f"belongs in line {k}?" in prompt, "The blank line is asked for")

        def true(label):
            return holds(label.strip("$"), total)
    else:
        one, two = terms(lines["1"]), terms(lines["2"])
        require(one == series and two == [r * t for t in series], "Lines 1 and 2 list the terms")
        shared = [t for t in one if t in two]
        if "only two terms on the right" in prompt:
            claims = {
                "Every term of line 1 except": len(shared) == n - 1 and a not in two,
                "Lines 1 and 2 have the same number": one == two,
                "The middle terms are too small": False,
                "The middle terms of line 1 add to 0": sum(one[1:-1]) == 0,
            }
        else:
            require("Why must $r$ not be 1?" in prompt, "A reason is asked for")
            equal = [a] * n
            claims = {
                "Line 4 would divide by $1 - r = 0$": 1 - F(1) == 0,
                "Every term would be 0": set(equal) == {0},
                "The terms would keep growing": equal[-1] > equal[0],
                "Line 2 would be false": sum(equal) * 1 != sum(equal),
            }

        def true(label):
            (key,) = [c for c in claims if label.startswith(c)]
            return claims[key]
    hits = [o["id"] for o in options if true(o["label"])]
    require(len(hits) == 1, f"{len(hits)} true choices")
    return hits[0]


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")


def self_test():
    require(holds("3S = 5 \\cdot 3 + 5 \\cdot 3^2 + 5 \\cdot 3^3 + 5 \\cdot 3^4", F(200)), "Lesson example")
    require(holds("S - 3S = 5 - 5 \\cdot 3^4", F(200)), "Difference")
    require(not holds("S - 3S = 5 \\cdot 3^4 - 5", F(200)), "The order matters")
    half = "S = \\frac{4\\left(1 - \\left(\\frac{1}{2}\\right)^4\\right)}{1 - \\frac{1}{2}}"
    require(holds(half, F(15, 2)), "Fraction ratio")
