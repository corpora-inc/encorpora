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
COUNTS = {"four": 4, "five": 5}


def holds(tex, total):
    left, right = sides(tex)
    return value(left, {"S": total}) == value(right, {"S": total})


def terms(tex):
    """The values of the terms on the right side of a printed sum."""
    right = tex.split(" = ", 1)[1]
    return [value(parse(part)) for part in right.split(" + ")]


def printed_lines(prompt):
    """The four displayed lines by number, as plain equations."""
    shown = re.search(r"\\begin\{aligned\}(.+)\\end\{aligned\}\$$", prompt)
    require(shown is not None, "The lines are on display")
    lines = {}
    for row in shown[1].split(" \\\\ "):
        label, *cells = [cell.strip() for cell in row.lstrip("&").split("&")]
        lines[re.fullmatch(r"\\text\{Line (\d)\}", label)[1]] = " ".join(cells).replace("\\tfrac", "\\frac")
    return lines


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
    lines = printed_lines(prompt)
    require(set(lines) == set("1234"), "Four lines")
    blank = [k for k, tex in lines.items() if tex == "\\square"]
    for k, tex in lines.items():
        if k not in blank:
            require(holds(tex, total), f"Line {k} is false")
    if blank:
        (k,) = blank
        require(k != "1" and f"Line {k} is missing. Which equation belongs there?" in prompt, "The blank line is asked for")

        def true(label):
            return holds(label.strip("$"), total)
    else:
        one, two = terms(lines["1"]), terms(lines["2"])
        require(one == series and two == [r * t for t in series], "Lines 1 and 2 list the terms")
        shared = [t for t in one if t in two]
        last = two[-1]
        equal = [a] * n
        if "only two terms on the right" in prompt:
            claims = {
                "Every term of line 1 except": len(shared) == n - 1 and a not in two,
                "Lines 1 and 2 have the same number": one == two,
                "The middle terms are too small": False,
                "The middle terms of line 1 add to 0": sum(one[1:-1]) == 0,
            }
        elif "Which terms cancel" in prompt:
            claims = None

            def true(label):
                return [value(parse(part)) for part in label.strip("$").split(",\\; ")] == shared
        elif "still there in line 3?" in prompt:
            asked = re.search(r"Why is \$(.+?)\$ still there", prompt)
            require(value(parse(asked[1])) == last, "The term asked about is the last of line 2")
            claims = {
                "It is only in line 2": last in two and last not in one,
                "It is the last term of line 1": one[-1] == last,
                "It is in both lines": last in one and last in two,
                "It is the sum of all the terms that cancel": sum(shared) == last,
            }
        elif "Why must $r$ not be 1?" in prompt:
            claims = {
                "Line 4 would divide by $1 - r = 0$": 1 - F(1) == 0,
                "Every term would be 0": set(equal) == {0},
                "The terms would keep growing": equal[-1] > equal[0],
                "Line 2 would be false": sum(equal) * 1 != sum(equal),
            }
        else:
            require("let the common ratio be 1" in prompt and f"keep the first term ${a}$" in prompt, "A ratio of 1")
            if "What does line 3 say then?" in prompt:
                # S - 1S is 0 for every S, and the right side is a - a.
                require(equal[0] - equal[-1] == 0, "Both sides are 0")
                claims = {"$0 = 0$": True, f"$S = {a}$": False, f"$0 = {a}$": a == 0, "$S = 0$": False}
            else:
                require("What is $S$ then?" in prompt, "The sum is asked for")
                claims = {f"$S = {v}$": sum(equal) == v for v in (n * a, F(0), a)}
                claims["There is no sum"] = False
        if claims is not None:
            def true(label):
                (key,) = [c for c in claims if label.startswith(c)]
                return claims[key]
    hits = [o["id"] for o in options if true(o["label"])]
    require(len(hits) == 1, f"{len(hits)} true choices")
    return hits[0]


def review_work(problem, expected):
    """What the worked steps and the feedback state, against the stated series."""
    public, steps = problem["public"], problem["explanation"]
    prompt = public["prompt"]
    given = re.search(r"first term \$(\d+)\$, common ratio \$(.+?)\$ and (\w+) terms\.", prompt)
    a, r, n = F(given[1]), value(parse(given[2])), COUNTS[given[3]]
    series = [a * r ** k for k in range(n)]
    total = sum(series)
    label = next(o["label"] for o in public["response"]["options"] if o["id"] == expected)
    # The terms said to cancel are the second term of line 1 to its last.
    span = re.search(r"The terms from \$(.+?)\$ to \$(.+?)\$ are in both lines", steps[2])
    require(span is not None and [value(parse(span[1])), value(parse(span[2]))] == [series[1], series[-1]],
            "The terms that cancel")
    factored = re.search(r"writes the left side as \$(.+?)\$ and the right side as \$(.+?)\$", steps[3])
    require(factored is not None, "Line 4 is explained")
    left = value(parse(factored[1].replace("\\left", "").replace("\\right", "")), {"S": total})
    right = value(parse(factored[2].replace("\\left", "").replace("\\right", "")))
    require(left == total - r * total == right, "The factored sides of line 3")
    missing = re.search(r"Line (\d) is missing", prompt)
    if missing:
        require(steps[-1] == f"The missing line {missing[1]} is {label}.", "The explanation ends with the missing line")
    if "common ratio" in prompt and (" be 1" in prompt or "not be 1" in prompt):
        equal = re.search(r"\$S = (\d+) \\cdot (\d+) = (\d+)\$", steps[-1])
        require(equal is not None and (int(equal[1]), int(equal[2]), int(equal[3])) == (n, a, n * a),
                "The sum when the ratio is 1")
    # A term named in feedback as the last of a line is that term.
    for option in public["response"]["options"]:
        if option["id"] == expected:
            continue
        said = problem["choiceFeedback"][option["id"]]
        require(len(said) > 20, "Feedback for a wrong choice")
        for wording, want in (
            (r"The last term of line 1(?: is|,) \$(.+?)\$", series[-1]),
            (r"Line 1 stops at \$(.+?)\$", series[-1]),
            (r"The term left over in line 2 is \$(.+?)\$", series[-1] * r),
            (r"It becomes \$(.+?)\$", series[-1] * r),
        ):
            for found in re.findall(wording, said):
                require(value(parse(found)) == want, f"Feedback names the wrong term: {said!r}")


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    review_work(problem, expected)


def self_test():
    require(holds("3S = 5 \\cdot 3 + 5 \\cdot 3^2 + 5 \\cdot 3^3 + 5 \\cdot 3^4", F(200)), "Lesson example")
    require(holds("S - 3S = 5 - 5 \\cdot 3^4", F(200)), "Difference")
    require(not holds("S - 3S = 5 \\cdot 3^4 - 5", F(200)), "The order matters")
    half = "S = \\frac{4\\left(1 - \\left(\\frac{1}{2}\\right)^4\\right)}{1 - \\frac{1}{2}}"
    require(holds(half, F(15, 2)), "Fraction ratio")
