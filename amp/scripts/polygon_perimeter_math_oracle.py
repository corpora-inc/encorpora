"""Perimeter of any polygon. The outline and labels are read from the drawing."""
import re
from math import hypot

SUPPORTED = frozenset({"polygon-perimeter"})
SIDES = {"triangle": 3, "quadrilateral": 4, "pentagon": 5, "hexagon": 6, "7-sided figure": 7, "octagon": 8}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def drawn_lengths(points):
    return [hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip(points, points[1:] + points[:1])]


def side_labels(elements, points):
    """Label of each side, found by the side whose middle carries the text."""
    labels = [None] * len(points)
    for element in elements:
        if element["type"] != "text":
            continue
        x, y = element["at"]
        gaps = [hypot((p[0] + q[0]) / 2 - x, (p[1] + q[1]) / 2 - y) for p, q in zip(points, points[1:] + points[:1])]
        side = gaps.index(min(gaps))
        require(min(gaps) < 1e-6 and labels[side] is None, "One label at the middle of a side")
        labels[side] = element["text"]
    return labels


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    prompt = public["prompt"]
    elements = public["figure"]["scene"]["elements"]
    outline = next(e for e in elements if e["type"] == "polygon" and e.get("stroke") == "ink")
    points = outline["points"]
    drawn = drawn_lengths(points)
    if "on the grid" in prompt:
        require(re.search(r"is 1 \w+ on every side", prompt), "Unit squares")
        require(all(v == int(v) for p in points for v in p), "Corners on the grid")
        require(all(p[0] == q[0] or p[1] == q[1] for p, q in zip(points, points[1:] + points[:1])), "Sides on grid lines")
        return str(int(sum(drawn)))
    if equal := re.match(r"All (\d+) sides of this figure ", prompt):
        shape, n = "figure", int(equal[1])
    else:
        shape = next(name for name in SIDES if f"this {name}" in prompt)
        n = SIDES[shape]
    require(len(points) == n, f"{shape} drawn with {len(points)} sides")
    labels = side_labels(elements, points)
    lengths = [int(m[1]) if (m := re.fullmatch(r"(\d+) (cm|m|in|ft)", t or "")) else None for t in labels]
    stated = re.search(r"perimeter (?:of this [\w -]+? )?is (\d+)", prompt)
    if "are the same length" in prompt:
        require(int(re.search(r"All (\d+) sides", prompt)[1]) == n, "Stated side count")
        require(max(drawn) - min(drawn) < 1e-6, "Equal sides drawn equal")
        if stated:
            require(int(stated[1]) % n == 0, "Whole-number side")
            answer = int(stated[1]) // n
        else:
            one = [v for v in lengths if v is not None]
            require(len(one) == 1, "One labeled side")
            answer = one[0] * n
        return str(answer)
    if stated:
        require(labels.count("?") == 1 and lengths.count(None) == 1, "One unknown side")
        answer = int(stated[1]) - sum(v for v in lengths if v is not None)
        full = [answer if v is None else v for v in lengths]
    else:
        require(None not in lengths, "Every side labeled")
        answer, full = sum(lengths), lengths
    scale = drawn[0] / full[0]
    require(all(abs(d - scale * v) < 1e-4 * max(drawn) for d, v in zip(drawn, full)), "Drawn to scale")
    require(answer > 0, "Positive length")
    return str(answer)


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    require(any(re.search(rf"\b{expected}\b", step) for step in problem["explanation"]), "Explanation reaches the answer")


def self_test():
    square = [[0, 0], [2, 0], [2, 2], [0, 2]]
    require(sum(drawn_lengths(square)) == 8, "Square of side 2")
    text = {"type": "text", "at": [1, 0], "text": "2 cm"}
    require(side_labels([text], square) == ["2 cm", None, None, None], "Bottom label")
