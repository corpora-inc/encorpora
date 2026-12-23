"""Domain and range from a rule, decided by substituting exact numbers.

The rule is evaluated in fractions at many inputs. A domain choice must accept
exactly the inputs with a real output. A range choice must hold for every
output found and be reached at its boundary.
"""
import re
from fractions import Fraction as F

SUPPORTED = frozenset({"rule-domain-range"})
CHOICE_REVIEW = SUPPORTED
INPUTS = [F(i, 4) for i in range(-80, 81)]
COMPARE = {"\\ge": lambda a, b: a >= b, "\\le": lambda a, b: a <= b,
           ">": lambda a, b: a > b, "<": lambda a, b: a < b, "\\ne": lambda a, b: a != b}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def number(text):
    match = re.fullmatch(r"(-?)(?:(\d+)|\\frac\{(\d+)\}\{(\d+)\})", text)
    require(match is not None, f"Unread number {text!r}")
    value = F(match[2]) if match[2] else F(int(match[3]), int(match[4]))
    return -value if match[1] else value


def linear(text):
    match = re.fullmatch(r"(-?\d*)x(?: ([+-]) (\d+))?", text)
    require(match is not None, f"Unread linear expression {text!r}")
    a = F({"": 1, "-": -1}.get(match[1], match[1] or 1))
    b = F(match[3] or 0) * (-1 if match[2] == "-" else 1)
    return lambda x: a * x + b


def rule(text):
    """A function giving the output, or None where it is not real."""
    match = re.fullmatch(r"\\sqrt(?:\[4\])?\{(.+)\}", text)
    if match:
        body = linear(match[1])
        return lambda x: body(x) if body(x) >= 0 else None
    match = re.fullmatch(r"(-?\d*)(?:\((.+)\)\^2|\|(.+)\|)(?: ([+-]) (\d+))?", text)
    require(match is not None, f"Unread rule {text!r}")
    a = F({"": 1, "-": -1}.get(match[1], match[1] or 1))
    body = linear(match[2] or match[3])
    k = F(match[5] or 0) * (-1 if match[4] == "-" else 1)
    if match[2]:
        return lambda x: a * body(x) ** 2 + k
    return lambda x: a * abs(body(x)) + k


def bound(label, letter):
    """A test for the numbers a choice names."""
    if label == "All real numbers":
        return lambda v: True
    match = re.fullmatch(r"All real numbers except \$(-?\d+)\$", label)
    if match:
        return lambda v: v != F(match[1])
    match = re.fullmatch(rf"\${letter} (\\ge|\\le|>|<) (.+)\$", label)
    require(match is not None, f"Unread choice {label!r}")
    edge = number(match[2])
    return lambda v: COMPARE[match[1]](v, edge)


def has_range(f, label):
    """Every output is allowed, and allowed numbers near and far are reached:
    solve a|u| + k = t or a u^2 + k = t by sign alone."""
    allowed = bound(label, "y")
    outputs = [f(x) for x in INPUTS]
    require(None not in outputs, "The rule is real everywhere")
    if not all(allowed(y) for y in outputs):
        return False
    low, high = min(outputs), max(outputs)
    opens_up = f(F(10 ** 6)) > high
    # The turning output is attained; nothing past it is.
    edge = low if opens_up else high
    past = edge - F(1, 8) if opens_up else edge + F(1, 8)
    return not allowed(past)


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    prompt, options = public["prompt"], public["response"]["options"]
    spans = re.findall(r"\$([^$]+)\$", prompt)
    if prompt.startswith("The value of"):
        root, body = spans
        require(re.fullmatch(r"\\sqrt(?:\[4\])?\{(.+)\}", root)[1] == body, "The radicand is the one asked about")

        def fits(label):
            if label == f"${body}$ can be any real number.":
                return False
            sign = re.fullmatch(re.escape(f"${body} ") + r"(\\ge|\\le|\\ne|>|<) 0\$", label)
            require(sign is not None, f"Unread condition {label!r}")
            return all(COMPARE[sign[1]](v, 0) == (v >= 0) for v in (-16, -1, 0, 1, 16))
    elif "The range of a function is" in prompt:
        target = f"${spans[0]}$"

        def fits(label):
            return has_range(rule(label.strip("$").removeprefix("f(x) = ")), target)
    else:
        f = rule(spans[0].removeprefix("f(x) = "))
        if "the domain" in prompt:
            def fits(label):
                allowed = bound(label, "x")
                return all(allowed(x) == (f(x) is not None) for x in INPUTS)
        else:
            require("the range" in prompt, "A domain or a range is asked for")

            def fits(label):
                return has_range(f, label)
    hits = [o["id"] for o in options if fits(o["label"])]
    require(len(hits) == 1, f"{len(hits)} choices fit")
    return hits[0]


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    for option in problem["public"]["response"]["options"]:
        if option["id"] != expected:
            require(len(problem["choiceFeedback"][option["id"]]) > 20, "Feedback for a wrong choice")
    # The worked steps end at the key.
    label = next(o["label"] for o in problem["public"]["response"]["options"] if o["id"] == expected)
    last = problem["explanation"][-1]
    if label == "All real numbers":
        require("is all real numbers." in last, "The explanation ends with the answer")
    else:
        require(label in last, "The explanation ends with the answer")
    review_work(problem["public"]["prompt"], problem["explanation"])


def review_work(prompt, steps):
    """Each inequality in the solving of a root's domain has the same solutions
    as the one before it, and the turning input of a range gives its end."""
    spans = re.findall(r"\$([^$]+)\$", prompt)
    work = " ".join(steps)
    if "the domain of" in prompt and "\\sqrt" in prompt:
        body = linear(re.fullmatch(r"f\(x\) = \\sqrt(?:\[4\])?\{(.+)\}", spans[0])[1])
        chain = re.findall(r"\$(-?\d*x(?: [+-] \d+)?|x) (\\ge|\\le) (-?\d+|-?\\frac\{\d+\}\{\d+\})\$", work)
        require(len(chain) >= 2, "The inequality is solved in steps")
        for left, sign, right in chain:
            side, edge = linear(left), number(right)
            require(all(COMPARE[sign](side(x), edge) == (body(x) >= 0) for x in INPUTS),
                    f"A step changes the solutions: {left} {sign} {right}")
    elif "the range of" in prompt:
        f = rule(spans[0].removeprefix("f(x) = "))
        reached = re.search(r"The output \$(-?\d+)\$ is reached at \$x = (-?\d+)\$", work)
        require(reached is not None and f(F(reached[2])) == F(reached[1]), "The turning input gives the end of the range")
        outputs = [f(x) for x in INPUTS]
        require(F(reached[1]) in (min(outputs), max(outputs)), "The end of the range is the least or greatest output")


def self_test():
    f = rule("-3(x + 1)^2 + 4")
    require(f(F(-1)) == 4 and f(F(0)) == 1, "Vertex form")
    require(has_range(f, "$y \\le 4$") and not has_range(f, "$y \\ge 4$"), "Range")
    require(not has_range(f, "All real numbers"), "Not every number is an output")
    require(rule("\\sqrt{-2x + 6}")(F(4)) is None and rule("\\sqrt{-2x + 6}")(F(3)) == 0, "Root")
    require(rule("2|x - 5| - 1")(F(3)) == 3, "Absolute value")
