"""Sort shapes by two properties, measured from the drawn corners."""
import re
from math import atan2, degrees, hypot

SUPPORTED = frozenset({"shape-two-properties"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def measure(points):
    n = len(points)
    sides = [(points[(i + 1) % n][0] - p[0], points[(i + 1) % n][1] - p[1]) for i, p in enumerate(points)]

    def gap(u, v):
        """Angle between the lines of two sides, 0 to 90 degrees."""
        turn = abs(degrees(atan2(u[1], u[0]) - atan2(v[1], v[0]))) % 180
        return min(turn, 180 - turn)

    parallel = [gap(sides[i], sides[j]) for i in range(n) for j in range(i + 1, n)]
    corners = [gap(sides[i], sides[(i + 1) % n]) for i in range(n)]
    # The drawing is never a near miss.
    require(all(g < 0.01 or g > 10 for g in parallel), "Parallel sides are clear")
    require(all(g > 89.99 or g < 80 for g in corners), "Right angles are clear")
    lengths = [hypot(*s) for s in sides]
    ratio = max(lengths) / min(lengths)
    require(ratio < 1.00001 or ratio > 1.1, "Equal sides are clear")
    return {
        "parallel": sum(g < 0.01 for g in parallel),
        "right": sum(g > 89.99 for g in corners),
        "equal": ratio < 1.00001,
        "sides": n,
    }


TESTS = [
    (r"at least one pair of parallel sides", lambda f: f["parallel"] > 0),
    (r"no parallel sides", lambda f: f["parallel"] == 0),
    (r"at least one right angle", lambda f: f["right"] > 0),
    (r"no right angle", lambda f: f["right"] == 0),
    (r"all sides the same length", lambda f: f["equal"]),
    (r"sides of different lengths", lambda f: not f["equal"]),
    (r"exactly 4 sides", lambda f: f["sides"] == 4),
    (r"does not have 4 sides", lambda f: f["sides"] != 4),
]


def conditions(text):
    found = sorted((m.start(), test) for pattern, test in TESTS for m in [re.search(pattern, text)] if m)
    require(len(found) == 2, "Two properties")
    return found[0][1], found[1][1]


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    prompt = public["prompt"]
    first, second = conditions(prompt)
    if prompt.startswith("The Venn diagram"):
        regions = public["figure"]["scene"]["elements"][0]["regions"]
        require(list(regions.values()) == ["?"], "One marked part")
        where = next(iter(regions))
        inside = {"ab": (True, True), "a": (True, False), "b": (False, True)}[where]
    else:
        inside = (True, True)
    hits, regions_shown = [], set()
    for option in public["response"]["options"]:
        shape = next(e for e in option["scene"]["elements"] if e["type"] == "polygon")
        facts = measure(shape["points"])
        marks = sum(1 for e in option["scene"]["elements"] if e["type"] == "polyline")
        require(marks == facts["right"], "Every right angle is marked")
        place = (first(facts), second(facts))
        regions_shown.add(place)
        if place == inside:
            hits.append(option["id"])
    require(len(regions_shown) == 4, "One shape for each part of the diagram")
    require(len(hits) == 1, "One shape fits")
    return hits[0]


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")


def self_test():
    square = measure([[0, 0], [2, 0], [2, 2], [0, 2]])
    require(square == {"parallel": 2, "right": 4, "equal": True, "sides": 4}, "Square")
    triangle = measure([[0, 0], [3, 0], [0, 4]])
    require(triangle["right"] == 1 and triangle["parallel"] == 0, "Right triangle")
