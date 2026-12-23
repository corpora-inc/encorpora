"""Complex arithmetic by 2 by 2 integer matrices: a + bi is [[a, -b], [b, a]].

Matrix sums and products need no rule for i squared, so a sign slip in the
generator cannot be repeated here.
"""
import re

SUPPORTED = frozenset({"complex-sum-difference"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read(text):
    """(real, imaginary) of a printed a + bi in lowest form."""
    match = re.fullmatch(r"(-?\d+)(?: ([+-]) (\d*)i)?|(-?\d*)i", text)
    require(match is not None, f"Unread complex number {text!r}")
    if match[4] is not None:
        return 0, int({"": 1, "-": -1}.get(match[4], match[4]))
    size = int(match[3] or 1) if match[2] else 0
    return int(match[1]), -size if match[2] == "-" else size


def matrix(text):
    a, b = read(text)
    return ((a, -b), (b, a))


def combine(s, t, sign):
    return tuple(tuple(x + sign * y for x, y in zip(p, q)) for p, q in zip(s, t))


def times(s, t):
    return tuple(tuple(sum(s[i][k] * t[k][j] for k in range(2)) for j in range(2)) for i in range(2))


def worked(prompt):
    """The value asked for, and the product on the way to it (or None)."""
    found = re.fullmatch(r"Write \$(.+)\$ in the form \$a \+ bi\$\.", prompt)
    require(found is not None, "Unread prompt")
    text = found[1]
    product = re.fullmatch(r"\(([^()]+)\)\(([^()]+)\) - (?:\(([^()]+)\)|(\d+))", text)
    if product:
        u, v, t = (matrix(part) for part in (product[1], product[2], product[3] or product[4]))
        return combine(times(u, v), t, -1), times(u, v)
    match = re.fullmatch(r"\(([^()]+)\) ([+-]) \(([^()]+)\)", text)
    require(match is not None, f"Unread expression {text!r}")
    return combine(matrix(match[1]), matrix(match[3]), 1 if match[2] == "+" else -1), None


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    value, _ = worked(public["prompt"])
    hits = [o["id"] for o in public["response"]["options"] if matrix(o["label"].strip("$")) == value]
    require(len(hits) == 1, f"{len(hits)} choices equal the value")
    return hits[0]


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    label = next(o["label"] for o in problem["public"]["response"]["options"] if o["id"] == expected)
    steps = problem["explanation"]
    require(steps[-1].endswith(f"is {label}."), "The explanation ends with the value")
    value, product = worked(problem["public"]["prompt"])
    if product is not None:
        stated = [re.search(r"The product is \$([^$]+)\$\.", step) for step in steps]
        stated = [found[1] for found in stated if found]
        require(len(stated) == 1 and matrix(stated[0]) == product, "The product in the work")
    # Each part the work arrives at is the part of the value.
    real = [found[1] for step in steps for found in [re.search(r"[Tt]he real parts(?: give)?:? \$[^$]* = (-?\d+)\$", step)] if found]
    real += [found[1] for step in steps for found in [re.search(r"from the real part: \$[^$]* = (-?\d+)\$", step)] if found]
    require(len(real) == 1 and int(real[0]) == value[0][0], "The real part in the work")
    # Feedback that calls one part right is about a choice with that part right.
    for option in problem["public"]["response"]["options"]:
        if option["id"] == expected:
            continue
        said = problem["choiceFeedback"][option["id"]]
        got = matrix(option["label"].strip("$"))
        real_right, imaginary_right = got[0][0] == value[0][0], got[1][0] == value[1][0]
        require(not (real_right and imaginary_right), "A wrong choice has a wrong part")
        require(said.startswith("The $i$ term is right.") == imaginary_right, "Feedback on the $i$ term")
        require(said.startswith("The real part is right.") == real_right, "Feedback on the real part")
        require(said.startswith("Neither part is right.") == (not real_right and not imaginary_right), "Feedback on both parts")


def self_test():
    require(read("5 + 12i") == (5, 12) and read("-1 - i") == (-1, -1) and read("-i") == (0, -1), "Reading")
    value = combine(times(matrix("2 + 3i"), matrix("4 - i")), matrix("6 - 2i"), -1)
    require(value == matrix("5 + 12i"), "Lesson example")
    require(times(matrix("i"), matrix("i")) == matrix("-1"), "i squared")
