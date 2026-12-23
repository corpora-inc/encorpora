"""Order a triangle's sides from its angles, or its angles from its sides.

No theorem about order is assumed. Sides come from the angles by the law of
sines and angles from the sides by the law of cosines, then are compared.
"""
import math
import re

SUPPORTED = frozenset({"triangle-side-angle-order"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def measures(prompt):
    """The asked-for measures by name: a side as a set of two letters, an
    angle as its vertex."""
    name = re.search(r"In triangle \$([A-Z]{3})\$", prompt)[1]
    if "lists the sides" in prompt:
        angles = {v: int(d) for v, d in re.findall(r"\$\\angle ([A-Z]) = (\d+)\^\\circ\$", prompt)}
        require(len(angles) == 2 and set(angles) < set(name), "Two angles are given")
        (missing,) = set(name) - set(angles)
        angles[missing] = 180 - sum(angles.values())
        require(min(angles.values()) > 0, "The angles make a triangle")
        return {frozenset(set(name) - {v}): math.sin(math.radians(d)) for v, d in angles.items()}
    require("lists the angles" in prompt, "Sides or angles are asked for")
    sides = {frozenset(s): int(d) for s, d in re.findall(r"\$([A-Z]{2}) = (\d+)\$", prompt)}
    require(len(sides) == 3 and frozenset().union(*sides) == set(name), "Three sides are given")
    out = {}
    for vertex in name:
        across = sides[frozenset(set(name) - {vertex})]
        u, v = (length for ends, length in sides.items() if vertex in ends)
        require(across < u + v, "The sides make a triangle")
        out[vertex] = math.acos((u * u + v * v - across * across) / (2 * u * v))
    return out


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    prompt = public["prompt"]
    found = measures(prompt)
    asked = re.search(r"from (shortest|longest|smallest|largest) to (\w+)\?", prompt)
    require(asked is not None, "The direction is stated")
    values = sorted(found.values())
    require(all(b - a > 1e-6 for a, b in zip(values, values[1:])), "No two measures are equal")
    want = sorted(found, key=found.get, reverse=asked[1] in ("longest", "largest"))

    def named(label):
        parts = [p.removeprefix("\\angle ") for p in re.findall(r"\$([^$]+)\$", label)]
        return [frozenset(p) if len(p) == 2 else p for p in parts]

    hits = [o["id"] for o in public["response"]["options"] if named(o["label"]) == want]
    require(len(hits) == 1, f"{len(hits)} right orders")
    return hits[0]


def review_problem(problem):
    public = problem["public"]
    expected = solve(public)
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    prompt, steps = public["prompt"], problem["explanation"]
    options = public["response"]["options"]
    label = next(o["label"] for o in options if o["id"] == expected)
    asked = re.search(r"from (shortest|longest|smallest|largest) to (\w+)\?", prompt)
    require((asked[1], asked[2]) in (("shortest", "longest"), ("longest", "shortest"),
                                     ("smallest", "largest"), ("largest", "smallest")), "The two ends are opposites")
    require(f"from {asked[1]} to {asked[2]} are {label}." in steps[-1], "The explanation ends with the order")
    name = re.search(r"In triangle \$([A-Z]{3})\$", prompt)[1]
    # Every pair the work calls opposite is a side and the vertex it leaves out.
    pairs = re.findall(r"\$([A-Z]{2})\$ is opposite \$\\angle ([A-Z])\$", " ".join(steps))
    require({(frozenset(side), vertex) for side, vertex in pairs}
            == {(frozenset(set(name) - {vertex}), vertex) for vertex in name}, "The opposite pairs")
    if "lists the sides" in prompt:
        given = {v: int(d) for v, d in re.findall(r"\$\\angle ([A-Z]) = (\d+)\^\\circ\$", prompt)}
        (missing,) = set(name) - set(given)
        third = 180 - sum(given.values())
        require(f"$\\angle {missing} = 180^\\circ" in steps[0] and steps[0].endswith(f"= {third}^\\circ$."),
                "The third angle in the work")
        require(f"\\angle {missing}" in problem["hint"] and str(third) not in re.findall(r"\d+", problem["hint"]),
                "The hint leaves the third angle to find")
    # Every choice is an order of the three names, and each wrong one is told why.
    for option in options:
        parts = re.findall(r"\$([^$]+)\$", option["label"])
        require(len(parts) == 3 and len(set(parts)) == 3, "A choice orders three names")
        if option["id"] != expected:
            require(len(problem["choiceFeedback"][option["id"]]) > 20, "Feedback for a wrong order")


def self_test():
    prompt = ("In triangle $ABC$, $\\angle A = 50^\\circ$ and $\\angle B = 72^\\circ$. "
              "Which lists the sides from shortest to longest?")
    found = measures(prompt)
    require(sorted(found, key=found.get) == [frozenset("BC"), frozenset("AB"), frozenset("AC")], "Lesson example")
