"""The shaded graph of a linear inequality or a system of two.

The prompt alone gives the solution set. Each option's scene (never its
description) is read back: the shaded pieces are tested at many points and
every line's style is read. Exactly one graph may agree with the prompt.
"""
import re
from fractions import Fraction as F

SUPPORTED = frozenset({"inequality-graph-choice"})
CHOICE_REVIEW = SUPPORTED
OPS = {"<": lambda a, b: a < b, ">": lambda a, b: a > b,
       "<=": lambda a, b: a <= b, ">=": lambda a, b: a >= b}
TEX = {"<": "<", ">": ">", "\\le": "<=", "\\ge": ">="}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def linear(text):
    """Coefficients (x, y, constant) of a sum of single terms."""
    text = re.sub(r"\\frac\{(\d+)\}\{(\d+)\}", r"\1/\2", text).replace(" ", "").replace("\u2212", "-")
    out = {"x": F(0), "y": F(0), "": F(0)}
    parts = re.findall(r"[+-]?[^+-]+", text)
    require("".join(parts) == text and parts, f"Unread expression {text!r}")
    for part in parts:
        match = re.fullmatch(r"([+-]?)(\d+(?:/\d+)?)?([xy]?)", part)
        require(match is not None and (match[2] or match[3]), f"Unread term {part!r}")
        out[match[3]] += F(match[2] or 1) * (-1 if match[1] == "-" else 1)
    return out


def half(tex):
    match = re.fullmatch(r"(.+?) (<|>|\\le|\\ge) (.+)", tex)
    require(match is not None, f"Unread inequality {tex!r}")
    left, right = linear(match[1]), linear(match[3])
    return left["x"] - right["x"], left["y"] - right["y"], right[""] - left[""], TEX[match[2]]


def line_key(a, b, c):
    lead = a if a else b
    return a / lead, b / lead, c / lead


# Off the grid's half steps, so a point is rarely on a boundary; exact floats.
POINTS = [(i / 2 + 0.25, j / 2 + 0.125) for i in range(-12, 12) for j in range(-12, 12)]


def passes(h, x, y):
    return OPS[h[3]](h[0] * x + h[1] * y, h[2])


def reads_as(scene, halves):
    (g,) = scene["elements"]
    require(g["type"] == "graph" and g["x"] == g["y"] == [-6, 6], "One plain grid")
    drawn = {}
    for item in g["lines"]:
        line = item["line"]
        drawn[line_key(F(line["a"]), F(line["b"]), F(line["c"]))] = item["dash"]
    require(len(drawn) == len(halves) == len(g["lines"]), "Each boundary is drawn once")
    for h in halves:
        want = "dash" if h[3] in "<>" else "solid"
        if drawn.get(line_key(*h[:3])) != want:
            return False
    halves = [(*(float(v) for v in h[:3]), h[3]) for h in halves]
    pieces = [[(p["a"], p["b"], p["c"], p["op"]) for p in region["halfPlanes"]]
              for region in g["regions"]]
    for x, y in POINTS:
        # Boundary points are shown by the line style, not by the shading.
        if any(h[0] * x + h[1] * y == h[2] for h in halves):
            continue
        shaded = any(all(passes(p, x, y) for p in piece) for piece in pieces)
        if shaded != all(passes(h, x, y) for h in halves):
            return False
    return True


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    halves = [half(tex) for tex in re.findall(r"\$([^$]+)\$", public["prompt"])]
    require(len(halves) == (2 if "system" in public["prompt"] else 1), "One inequality, or a system of two")
    hits = [o["id"] for o in public["response"]["options"] if reads_as(o["scene"], halves)]
    require(len(hits) == 1, f"{len(hits)} graphs show the solutions")
    return hits[0]


def check_description(option):
    """The words name the drawn line styles and points on the drawn lines."""
    (g,) = option["scene"]["elements"]
    styles = re.findall(r"\b(dashed|solid)\b", option["label"])
    require(styles == ["dashed" if i["dash"] == "dash" else "solid" for i in g["lines"]], "Described line styles")
    points = re.findall(r"line through \((\S+), (\S+)\) and \((\S+), (\S+)\)", option["label"])
    slanted = [i["line"] for i in g["lines"] if i["line"]["a"] and i["line"]["b"]]
    require(len(points) == len(slanted), "A slanted line is named by two points")
    for found, line in zip(points, slanted):
        x1, y1, x2, y2 = (int(v.replace("\u2212", "-")) for v in found)
        require((x1, y1) != (x2, y2), "Two different points name a line")
        for x, y in ((x1, y1), (x2, y2)):
            require(line["a"] * x + line["b"] * y == line["c"], "Described point is on the line")
            require(abs(x) <= 6 and abs(y) <= 6, "Described point is in the window")
    flat = re.findall(r"(vertical|horizontal) line at ([xy]) = (\S+?)[,. ]", option["label"])
    straight = [i["line"] for i in g["lines"] if not (i["line"]["a"] and i["line"]["b"])]
    require(len(flat) == len(straight), "A vertical or horizontal line is named by its place")
    for (kind, letter, place), line in zip(flat, straight):
        require((kind, letter) == (("vertical", "x") if line["b"] == 0 else ("horizontal", "y")), "Vertical or horizontal")
        require(F(int(place.replace("\u2212", "-"))) == F(line["c"]) / (line["a"] or line["b"]), "Where the line is")
    # The words say where the shading is, from the drawn lines alone.
    sides = re.findall(r"(above|below|right of|left of) the (?:(first|second) )?line", option["label"])
    require(len(sides) == len(g["lines"]), "A side is named for each line")

    def on_side(word, line, x, y):
        a, b, c = line["a"], line["b"], line["c"]
        if word in ("right of", "left of"):
            require(b == 0, "Left and right are for a vertical line")
            return (x > c / a) == (word == "right of")
        require(b != 0, "Above and below are for a line that is not vertical")
        return (y > (c - a * x) / b) == (word == "above")

    order = {"": 0, "first": 0, "second": 1}
    union = "Everything " in option["label"]
    require(union or len(sides) == 1 or "Only the part both " in option["label"], "The overlap or both sides")
    pieces = [[(p["a"], p["b"], p["c"], p["op"]) for p in region["halfPlanes"]] for region in g["regions"]]
    for x, y in POINTS:
        if any(i["line"]["a"] * x + i["line"]["b"] * y == i["line"]["c"] for i in g["lines"]):
            continue
        said = [on_side(word, g["lines"][order[which]]["line"], x, y) for word, which in sides]
        shaded = any(all(passes(p, x, y) for p in piece) for piece in pieces)
        require(shaded == (any(said) if union else all(said)), "The described shading is the drawn shading")


def review_problem(problem):
    public = problem["public"]
    expected = solve(public)
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    for option in public["response"]["options"]:
        check_description(option)
        if option["id"] != expected:
            require(len(problem["choiceFeedback"][option["id"]]) > 20, "Feedback for a wrong graph")
    letter = "ABCD"[int("abcd".index(expected[-1]))]
    require(f"Graph {letter}" in problem["explanation"][-1], "The explanation names the graph")


def self_test():
    require(half("2x - 3y < 6") == (2, -3, 6, "<"), "Standard form")
    require(half("y \\ge -\\frac{3}{2}x + 1") == (F(3, 2), 1, 1, ">="), "Slope form")
    g = {"type": "graph", "x": [-6, 6], "y": [-6, 6],
         "lines": [{"line": {"a": 1, "b": 0, "c": 2}, "dash": "dash"}],
         "regions": [{"halfPlanes": [{"a": 1, "b": 0, "c": 2, "op": "<"}]}]}
    require(reads_as({"elements": [g]}, [half("x < 2")]), "Left of a dashed line")
    require(not reads_as({"elements": [g]}, [half("x \\le 2")]), "The style matters")
    require(not reads_as({"elements": [g]}, [half("x > 2")]), "The side matters")
