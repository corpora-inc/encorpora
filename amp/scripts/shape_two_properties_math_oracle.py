"""Sort shapes by two properties, measured from the drawn corners."""
import re
from math import atan2, degrees, hypot

SUPPORTED = frozenset({"shape-two-properties"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def edges(points):
    return list(zip(points, points[1:] + points[:1]))


def measure(points):
    n = len(points)
    sides = [(q[0] - p[0], q[1] - p[1]) for p, q in edges(points)]

    def gap(u, v):
        """Angle between the lines of two sides, 0 to 90 degrees."""
        turn = abs(degrees(atan2(u[1], u[0]) - atan2(v[1], v[0]))) % 180
        return min(turn, 180 - turn)

    parallel = [gap(sides[i], sides[j]) for i in range(n) for j in range(i + 1, n)]
    corners = [gap(sides[i - 1], sides[i]) for i in range(n)]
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
        # The corners that are right angles, for the marks.
        "square corners": [i for i, g in enumerate(corners) if g > 89.99],
    }


def near(p, q):
    return hypot(p[0] - q[0], p[1] - q[1]) < 1e-4


def marks_agree(elements, points, facts):
    """A learner reads right angles and equal sides from the marks, so every
    right angle carries its small square and no other corner does, and each
    side carries a tick exactly when all the sides are equal."""
    squares = [e["points"] for e in elements if e["type"] == "polyline"]
    require(all(len(s) == 3 for s in squares), "A right angle mark has two strokes")
    marked = []
    for a, b, c in squares:
        corner = (a[0] + c[0] - b[0], a[1] + c[1] - b[1])
        at = [i for i, p in enumerate(points) if near(p, corner)]
        require(len(at) == 1, "A right angle mark sits at a corner")
        marked.append(at[0])
    require(sorted(marked) == facts["square corners"], "Right angles and their marks agree")
    ticks = [e for e in elements if e["type"] == "segment"]
    middles = [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p, q in edges(points)]
    ticked = []
    for tick in ticks:
        middle = ((tick["from"][0] + tick["to"][0]) / 2, (tick["from"][1] + tick["to"][1]) / 2)
        at = [i for i, m in enumerate(middles) if near(m, middle)]
        require(len(at) == 1, "An equal-side tick sits at the middle of a side")
        ticked.append(at[0])
    wanted = list(range(len(points))) if facts["equal"] else []
    require(sorted(ticked) == wanted, "Equal sides and their ticks agree")
    require(len(elements) == 1 + len(squares) + len(ticks), "Nothing else is drawn")


# What a sentence says of a shape: the property, and whether the shape has it.
TESTS = [
    (r"at least one pair of parallel sides", "parallel", True),
    (r"no parallel sides", "parallel", False),
    (r"at least one right angle", "right", True),
    (r"no right angle", "right", False),
    (r"all sides the same length", "equal", True),
    (r"sides of different lengths", "equal", False),
    (r"exactly 4 sides", "four", True),
    (r"does not have 4 sides", "four", False),
]
HAS = {
    "parallel": lambda f: f["parallel"] > 0,
    "right": lambda f: f["right"] > 0,
    "equal": lambda f: f["equal"],
    "four": lambda f: f["sides"] == 4,
}
CIRCLES = {"Parallel sides": "parallel", "Right angle": "right", "All sides equal": "equal", "4 sides": "four"}


def conditions(text):
    """The two properties a sentence names, in order, each wanted or not."""
    found = sorted((m.start(), name, wanted) for pattern, name, wanted in TESTS for m in [re.search(pattern, text)] if m)
    require(len(found) == 2 and found[0][1] != found[1][1], "Two properties")
    return [(name, wanted) for _, name, wanted in found]


def holds(facts, wanted):
    return all(HAS[name](facts) == yes for name, yes in wanted)


def shape(option):
    polygons = [e for e in option["scene"]["elements"] if e["type"] == "polygon"]
    require(len(polygons) == 1, "One shape in a picture")
    return polygons[0]["points"]


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    prompt = public["prompt"]
    wanted = conditions(prompt)
    if prompt.startswith("The Venn diagram"):
        require(all(yes for _, yes in wanted), "Each circle is named for a property")
        diagram = public["figure"]["scene"]["elements"][0]
        require(diagram["type"] == "venn", "A Venn diagram")
        require([CIRCLES[name] for name in diagram["sets"]] == [name for name, _ in wanted], "Circles in the order stated")
        regions = diagram["regions"]
        require(list(regions.values()) == ["?"], "One marked part")
        inside = {"ab": (True, True), "a": (True, False), "b": (False, True)}[next(iter(regions))]
        wanted = [(name, yes) for (name, _), yes in zip(wanted, inside)]
    else:
        require(not public.get("figure"), "Words only")
    first, second = wanted[0][0], wanted[1][0]
    hits, regions_shown = [], set()
    for option in public["response"]["options"]:
        points = shape(option)
        facts = measure(points)
        marks_agree(option["scene"]["elements"], points, facts)
        regions_shown.add((HAS[first](facts), HAS[second](facts)))
        if holds(facts, wanted):
            hits.append(option["id"])
    require(len(regions_shown) == 4, "One shape for each part of the diagram")
    require(len(hits) == 1, "One shape fits")
    return hits[0]


def described(facts):
    """What a picture's text must say of the shape it draws."""
    def some(n, word):
        return f"{n} {word}{'' if n == 1 else 's'}"
    pairs = f"{some(facts['parallel'], 'pair')} of parallel sides" if facts["parallel"] else "no parallel sides"
    angles = some(facts["right"], "right angle") if facts["right"] else "no right angles"
    lengths = "All its sides are the same length." if facts["equal"] else "Its sides are not all the same length."
    return f"A shape with {facts['sides']} sides, {pairs} and {angles}. {lengths}"


def review_problem(problem):
    public = problem["public"]
    expected = solve(public)
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    feedback = problem["choiceFeedback"]
    for option in public["response"]["options"]:
        facts = measure(shape(option))
        require(option["label"] == described(facts), f"Description of picture {option['id']}")
        if option["id"] == expected:
            require(option["id"] not in feedback, "No feedback on the right picture")
        else:
            # Feedback says what is true of the shape that was chosen.
            require(holds(facts, conditions(feedback[option["id"]])), f"Feedback on picture {option['id']}")
    # The last step says why the right picture fits, in the question's terms.
    right = next(o for o in public["response"]["options"] if o["id"] == expected)
    require(holds(measure(shape(right)), conditions(problem["explanation"][-1])), "Explanation of the right picture")


def self_test():
    square = measure([[0, 0], [2, 0], [2, 2], [0, 2]])
    require({k: square[k] for k in ("parallel", "right", "equal", "sides")}
            == {"parallel": 2, "right": 4, "equal": True, "sides": 4}, "Square")
    triangle = measure([[0, 0], [3, 0], [0, 4]])
    require(triangle["right"] == 1 and triangle["parallel"] == 0 and triangle["square corners"] == [0], "Right triangle")
    require(described(triangle) == "A shape with 3 sides, no parallel sides and 1 right angle. Its sides are not all the same length.", "Description")
    require(conditions("Which shape has exactly 4 sides but has no right angle?") == [("four", True), ("right", False)], "Two conditions")
    # A regular pentagon whose corners were rounded to six places is still equal-sided,
    # and without its ticks it fails.
    from math import cos, pi, sin
    pentagon = [[round(2.4 * cos(pi / 2 + pi / 6 + 2 * pi * i / 5), 6), round(2.4 * sin(pi / 2 + pi / 6 + 2 * pi * i / 5), 6)] for i in range(5)]
    facts = measure(pentagon)
    require(facts["equal"], "Rounded regular pentagon")
    try:
        marks_agree([{"type": "polygon", "points": pentagon}], pentagon, facts)
    except ValueError:
        pass
    else:
        raise ValueError("A regular pentagon without ticks must fail")
