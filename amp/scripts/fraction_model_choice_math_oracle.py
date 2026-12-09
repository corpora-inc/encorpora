"""Choose the picture of a fraction. The share is read from the drawing."""
import re
from fractions import Fraction
from math import gcd

SUPPORTED = frozenset({"fraction-model-choice"})
CHOICE_REVIEW = SUPPORTED
REVIEW_RETURNS_ANSWER = True


def require(condition, message):
    if not condition:
        raise ValueError(message)


def share_of(scene):
    elements = scene["elements"]
    rects = [e for e in elements if e.get("type") == "rect" and re.match(r"[peu]", e.get("id", ""))]
    if rects:
        def width(e):
            return round(e["size"][0] * 1000)
        shaded = sum(width(e) for e in rects if e.get("fill") == "accent-fill")
        total = sum(width(e) for e in rects)
        return Fraction(shaded, total)
    arcs = [e for e in elements if e.get("type") == "arc"]
    if arcs:
        shaded = sum(1 for e in arcs if e.get("fill") == "accent-fill")
        return Fraction(shaded, len(arcs))
    stars = sum(1 for e in elements if str(e.get("id", "")).startswith("star"))
    disks = sum(1 for e in elements if str(e.get("id", "")).startswith("disk"))
    if stars or disks:
        return Fraction(stars, stars + disks)
    marks = sum(1 for e in elements if str(e.get("id", "")).startswith("mark"))
    heads = sum(1 for e in elements if str(e.get("id", "")).startswith("head"))
    require(marks + heads > 0, "No countable picture")
    return Fraction(marks, marks + heads)


def stated(prompt):
    found = re.search(r"\\frac\{(\d+)\}\{(\d+)\}", prompt)
    if not found:
        return None
    return Fraction(int(found[1]), int(found[2]))


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    options = public["response"]["options"]
    require(len(options) == 4, "Four pictures")
    require(len({o["label"] for o in options}) == 4, "Distinct labels")
    shares = [share_of(o["scene"]) for o in options]
    prompt = public["prompt"]
    if prompt.startswith("The triangles show"):
        target = share_of(public["figure"]["scene"])
    else:
        target = stated(prompt)
        require(target is not None, "Stated fraction")
    hits = [o["id"] for o, s in zip(options, shares) if s == target]
    require(len(hits) == 1, f"One picture equals {target}, got {shares}")
    return hits[0]


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    return expected


def self_test():
    scene = {
        "elements": [
            {"type": "rect", "id": "p0", "size": [1, 1], "fill": "accent-fill"},
            {"type": "rect", "id": "p1", "size": [1, 1], "fill": "accent-fill"},
            {"type": "rect", "id": "p2", "size": [1, 1], "fill": "paper"},
        ]
    }
    require(share_of(scene) == Fraction(2, 3), "Two of three")
    require(gcd(2, 4) == 2, "gcd")
