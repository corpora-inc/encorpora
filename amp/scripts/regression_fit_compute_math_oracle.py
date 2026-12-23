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
    prompt = public["prompt"]
    (table,) = public["figure"]["scene"]["elements"]
    (hx, *xs), (hy, *ys), (hdx, *dx), (hdy, *dy) = table["rows"]
    require((hx, hy) == ("x", "y") and 5 <= len(xs) <= 6, "Five or six pairs")
    xs, ys, dx, dy = ([int(v) for v in row] for row in (xs, ys, dx, dy))
    words = {5: "five", 6: "six"}
    require(f"for {words[len(xs)]} " in prompt, "The prompt counts the pairs")
    require("the distance of each value from its mean" in prompt, "The distances are named")
    means = re.search(r"The means are \$(\d+)\$ for \$x\$ and \$(\d+)\$ for \$y\$", prompt)
    mx, my = int(means[1]), int(means[2])
    require(sum(xs) == mx * len(xs) and sum(ys) == my * len(ys), "The stated means are the means")
    require((hdx, hdy) == (f"x - {mx}", f"y - {my}"), "The distance rows are named")
    require(dx == [x - mx for x in xs] and dy == [y - my for y in ys], "The distances are right")
    require("as exact decimals" in prompt, "No rounding is asked for")
    a, b, r = fit(xs, ys)
    require((a * 100).denominator == 1 and (b * 100).denominator == 1, "Short decimals")
    require(r == r.quantize(Decimal("0.01")), "r is a short decimal")
    require(abs(r) >= Decimal("0.85") or abs(r) <= Decimal("0.5"), "The strength is beyond argument")
    (bank,) = public["response"]["banks"]
    hits = [o["id"] for o in bank["options"] if meaning(o["label"], r)]
    require(len(hits) == 1, "One true meaning")
    return json.dumps([[rounded(a, 2)], [rounded(b, 2)], [rounded(r, 2)], hits], separators=(",", ":"))


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    rules = problem["workGrading"]["fields"]
    values = json.loads(expected)
    require([rules[i][0]["value"] for i in range(3)] == [v[0] for v in values[:3]], "The rule holds the values")
    require(rules[3][0]["accept"] == values[3], "The rule holds the meaning")
    review_work(problem, *values[:3])


def review_work(problem, a, b, r):
    """The sums and quotients in the worked steps, from the x and y rows alone."""
    public, steps = problem["public"], problem["explanation"]
    (table,) = public["figure"]["scene"]["elements"]
    xs, ys = ([int(v) for v in row[1:]] for row in table["rows"][:2])
    n = len(xs)
    mx, my = F(sum(xs), n), F(sum(ys), n)
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    sxx = sum((x - mx) ** 2 for x in xs)
    syy = sum((y - my) ** 2 for y in ys)
    require(sxy.denominator == sxx.denominator == syy.denominator == 1, "Whole-number sums")
    sxy, sxx, syy = int(sxy), int(sxx), int(syy)
    root = int((Decimal(sxx) * Decimal(syy)).sqrt())
    require(root * root == sxx * syy, "The square root is a whole number")
    work = " ".join(steps)
    require(f"The products add to ${sxy}$." in work, "The sum of products in the work")
    require(f"The squares of the $x$ distances add to ${sxx}$." in work, "The sum of squared x distances")
    require(f"The squares of the $y$ distances add to ${syy}$." in work, "The sum of squared y distances")
    require(f"$a = \\frac{{{sxy}}}{{{sxx}}} = {a[0]}$" in work, "The slope in the work")
    require(f"passes through the means, $({mx}, {my})$" in work, "The means in the work")
    require(re.search(rf"\$b = {my} - \(?{re.escape(a[0])}\)? \\times {mx} = {re.escape(b[0])}\$", work) is not None,
            "The intercept in the work")
    line = f"y = {a[0]}x {'-' if b[0].startswith('-') else '+'} {b[0].lstrip('-')}"
    require(f"the line is ${line}$" in work, "The line in the work")
    require(f"$r = \\frac{{{sxy}}}{{\\sqrt{{{sxx} \\times {syy}}}}} = \\frac{{{sxy}}}{{{root}}} = {r[0]}$" in work,
            "The coefficient in the work")
    rises, strong = not r[0].startswith("-"), abs(Decimal(r[0])) > Decimal("0.7")
    last = steps[-1]
    require((f"The sign of $r$ is {'positive' if rises else 'negative'}" in last)
            and (f"tends to {'increase' if rises else 'decrease'} as $x$ increases" in last), "The direction in the work")
    require(("association is strong" in last, "association is weak" in last) == (strong, not strong),
            "The strength in the work")
    # The hint's first pair of distances is the first column of the table.
    dx, dy = xs[0] - mx, ys[0] - my
    require(f"such as ${dx}$ and ${dy}$ for the first" in problem["hint"], "The hint's pair of distances")


def self_test():
    a, b, r = fit([1, 2, 4, 5], [60, 70, 75, 95])
    require((a, b) == (F(15, 2), F(105, 2)) and rounded(r, 2) == "0.93", "Lesson example")
    require(rounded(F(-1, 3), 2) == "-0.33" and rounded(F(9, 10), 2) == "0.9", "Rounding")
    label = "A strong linear association: as $x$ increases, $y$ tends to decrease"
    require(meaning(label, Decimal("-0.95")) and not meaning(label, Decimal("0.95")), "Direction")
    require(not meaning(label, Decimal("-0.3")), "Strength")
