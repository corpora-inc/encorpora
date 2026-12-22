"""Whether a point is on a circle given by its center and one of its points.

Coordinates are a whole number or a signed square root; each is kept as
(rational, radicand), so every squared distance is an exact integer.
"""
import re

SUPPORTED = frozenset({"circle-point-check"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def square_of_difference(a, b):
    """(a - b)^2 where at most one of the two texts is a root, against 0."""
    root = re.fullmatch(r"-?\\sqrt\{(\d+)\}", a)
    if root:
        require(int(b) == 0, "A root is measured from 0")
        return int(root[1])
    return (int(a) - int(b)) ** 2


def points(prompt):
    found = re.findall(r"\$([A-Z])\(([^,]+), ([^$]+)\)\$", prompt)
    require(len(found) == 3, "A center and two points")
    return [(name, x, y) for name, x, y in found]


def squared(length):
    root = re.fullmatch(r"\\sqrt\{(\d+)\}", length)
    return int(root[1]) if root else int(length) ** 2


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    (c, cx, cy), (p, px, py), (q, qx, qy) = points(public["prompt"])
    require("has center $" in public["prompt"] and "passes through" in public["prompt"], "The circle is given")
    cp = square_of_difference(px, cx) + square_of_difference(py, cy)
    cq = square_of_difference(qx, cx) + square_of_difference(qy, cy)

    def true(label):
        same = re.fullmatch(rf"Yes, because \${c}{p} = {c}{q} = (.+)\$", label)
        if same:
            return cp == cq == squared(same[1])
        differ = re.fullmatch(rf"No, because \${c}{p} = ([^$]+)\$ and \${c}{q} = ([^$]+)\$", label)
        require(differ is not None, f"Unread choice {label!r}")
        require(squared(differ[1]) != squared(differ[2]), "A no needs two different distances")
        return cp != cq and (cp, cq) == (squared(differ[1]), squared(differ[2]))

    hits = [o["id"] for o in public["response"]["options"] if true(o["label"])]
    require(len(hits) == 1, f"{len(hits)} true choices")
    return hits[0]


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    options = problem["public"]["response"]["options"]
    require(len({o["label"][:2] for o in options}) == 2, "Both verdicts are offered")
    label = next(o["label"] for o in options if o["id"] == expected)
    last = problem["explanation"][-1]
    require(("is not on the circle" in last) == label.startswith("No"), "The explanation's verdict")


def self_test():
    def ask(prompt, *labels):
        return solve({"templateId": "circle-point-check", "prompt": prompt, "response": {"options": [
            {"id": f"option-{'abcd'[i]}", "label": label} for i, label in enumerate(labels)]}})
    prompt = "A circle has center $C(0, 0)$ and passes through $P(0, 2)$. Is the point $Q(1, \\sqrt{3})$ on the circle?"
    require(ask(prompt, "No, because $CP = 2$ and $CQ = \\sqrt{10}$", "Yes, because $CP = CQ = 2$") == "option-b",
            "The standard's own example")
