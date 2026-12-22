"""Equation or slope of a drawn trend line, read from the line in the scene."""
import re
from fractions import Fraction

SUPPORTED = frozenset({"trend-line-equation"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def number(text):
    return Fraction(text.replace("−", "-").replace(" ", ""))


def equation(label):
    match = re.fullmatch(r"\$y = (-?[\d.]*)x(?: ([+-]) ([\d.]+))?\$", label)
    require(match, f"Unread equation {label}")
    slope = {"": Fraction(1), "-": Fraction(-1)}.get(match[1])
    slope = number(match[1]) if slope is None else slope
    return slope, number((match[2] or "+") + (match[3] or "0"))


def fair_fit(points, m, b):
    """The drawn line runs through the cloud, near its least-squares line."""
    n = len(points)
    mx, my = sum(p[0] for p in points) / n, sum(p[1] for p in points) / n
    slope = sum((x - mx) * (y - my) for x, y in points) / sum((x - mx) ** 2 for x, _ in points)
    above = sum(1 for x, y in points if y > m * x + b)
    return above == n - above and slope * m > 0 and abs(slope - m) <= abs(m) / 8


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    graph = public["figure"]["scene"]["elements"][0]
    require(not graph.get("points") and not graph.get("lines"), "No point of the line is marked")
    scatter = graph["scatter"]
    m, b = Fraction(str(scatter["fit"]["m"])), Fraction(str(scatter["fit"]["b"]))
    prompt = public["prompt"]
    require(f"shows {len(scatter['points'])} data points" in prompt, "Point count")
    require(fair_fit(scatter["points"], float(m), float(b)), "Line of best fit")
    require(all(graph["y"][0] <= v <= graph["y"][1] for v in (b, 10 * m + b)), "Line crosses the whole graph")
    options = public["response"]["options"]
    if "Which equation" in prompt:
        hits = [o["id"] for o in options if equation(o["label"]) == (m, b)]
        require(len(hits) == 1, "One equation is the line's")
        return hits[0]
    require("closest to the slope" in prompt, "Known question")
    values = sorted((abs(number(o["label"].strip("$")) - m), o["id"]) for o in options)
    require(values[0][0] == 0 and values[1][0] >= abs(m) / 4, "One choice is clearly closest")
    return values[0][1]


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")


def self_test():
    require(equation("$y = -0.5x + 3$") == (Fraction(-1, 2), 3), "Decimal slope")
    require(equation("$y = x - 2$") == (1, -2), "Slope of 1")
