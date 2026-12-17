"""Choose the hundredths model of a tenths product or a decimal quotient.

The solver reads the prompt and each option's label, then checks that the
drawn squares match the count the label states. It never reads the answer.
"""
import re
from fractions import Fraction

SUPPORTED = frozenset({"decimal-grid-operation-choice"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def area(element):
    if element.get("type") == "rect":
        width, height = element["size"]
        return width * height
    if element.get("type") == "array":
        return element["rows"] * element["columns"]
    if element.get("type") == "polygon":
        points = element["points"]
        twice = sum(
            x0 * y1 - x1 * y0
            for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1])
        )
        return abs(Fraction(twice).limit_denominator(1000)) / 2
    return 0


def named(scene, prefix):
    total = 0
    found = False
    for element in scene["elements"]:
        if str(element.get("id", "")).startswith(prefix):
            total += area(element)
            found = True
    return found, total


def require_picture(scene, kind, count, detail):
    if kind == "overlap":
        columns, rows = detail
        _, outline = named(scene, "outline")
        _, cols = named(scene, "cols")
        _, row_area = named(scene, "rows")
        require(outline == count == columns * rows, "Overlap block")
        require(cols == columns * 10, "Column tint")
        require(row_area == rows * 10, "Row tint")
        return
    if kind in {"union", "columns", "rows"}:
        rects = sum(area(element) for element in scene["elements"] if element.get("type") == "rect")
        require(rects == count, f"{kind} area")
        return
    _, drawn = named(scene, "w" if kind == "place" else "d")
    require(drawn == count, f"{kind} squares")


def require_groups(scene, shaded_count, groups, size):
    totals = {}
    for element in scene["elements"]:
        match = re.match(r"g(\d+)", str(element.get("id", "")))
        if not match or area(element) == 0:
            continue
        key = match.group(1)
        totals[key] = totals.get(key, 0) + area(element)
    require(len(totals) == groups, "One drawing per group")
    require(set(totals.values()) == {size}, "Equal groups")
    require(sum(totals.values()) == shaded_count, "Shaded hundredths")


def parse_product(label):
    overlap = re.fullmatch(
        r"(\d+) columns? tinted one color and (\d+) rows? tinted another\. "
        r"Their overlap is an outlined block of (\d+) hundredths\.",
        label,
    )
    if overlap:
        a, b, n = map(int, overlap.groups())
        require(n == a * b, "Overlap count")
        return ("overlap", a, b, n)
    union = re.fullmatch(
        r"(\d+) columns? and (\d+) rows? are shaded together, (\d+) hundredths in all\.",
        label,
    )
    if union:
        a, b, n = map(int, union.groups())
        require(n == 10 * a + 10 * b - a * b, "Union count")
        return ("union", a, b, n)
    place = re.fullmatch(
        r"(\d+) (?:full hundredths grids?|grids? of hundredths) and (\d+) columns? are shaded, (\d+) hundredths\.",
        label,
    )
    if place:
        grids, columns, n = map(int, place.groups())
        require(n == grids * 100 + columns * 10, "Place-shift count")
        return ("place", grids, columns, n)
    place_whole = re.fullmatch(
        r"(\d+) (?:full hundredths grids?|grids? of hundredths) (?:is|are) shaded, (\d+) hundredths\.",
        label,
    )
    if place_whole:
        grids, n = map(int, place_whole.groups())
        require(n == grids * 100, "Whole-grid place-shift count")
        return ("place", grids, 0, n)
    columns = re.fullmatch(r"(\d+) columns? (?:is|are) shaded, (\d+) hundredths\.", label)
    if columns:
        a, n = map(int, columns.groups())
        require(n == 10 * a, "Column count")
        return ("columns", a, 0, n)
    rows = re.fullmatch(r"(\d+) rows? (?:is|are) shaded, (\d+) hundredths\.", label)
    if rows:
        b, n = map(int, rows.groups())
        require(n == 10 * b, "Row count")
        return ("rows", 0, b, n)
    added = re.fullmatch(
        r"(\d+) hundredths are shaded, the two factors counted one by one\.",
        label,
    )
    if added:
        n = int(added.group(1))
        return ("added", 0, 0, n)
    raise ValueError(f"Unrecognized product model: {label!r}")


def parse_groups(label):
    found = re.fullmatch(
        r"(\d+) hundredths are shaded in (\d+) equal groups of (\d+)\.",
        label,
    )
    require(found is not None, f"Unrecognized quotient model: {label!r}")
    shaded_count, groups, size = map(int, found.groups())
    require(groups * size == shaded_count and groups >= 2 and size >= 1, "Equal groups")
    return shaded_count, groups, size


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    prompt = public["prompt"]
    options = public["response"]["options"]
    require(len(options) == 4, "Four models")
    require(len({option["label"] for option in options}) == 4, "Distinct labels")
    product = re.fullmatch(r"Which model shows 0\.(\d) × 0\.(\d)\?", prompt)
    if product:
        a, b = int(product.group(1)), int(product.group(2))
        require(1 <= a <= 9 and 1 <= b <= 9, "Tenths factors")
        want = a * b
        hits = []
        for option in options:
            kind, left, right, count = parse_product(option["label"])
            require_picture(option["scene"], kind, count, (left, right))
            if kind == "overlap" and left == a and right == b and count == want:
                hits.append(option["id"])
            else:
                require(count != want or kind != "overlap", "A second overlap equals the product")
        require(len(hits) == 1, "One overlap shows the product")
        return hits[0]
    quotient = re.fullmatch(r"Which model shows (\d+\.\d{2}) ÷ (\d+)\?", prompt)
    require(quotient is not None, f"Unrecognized model prompt: {prompt!r}")
    dividend = Fraction(quotient.group(1))
    k = int(quotient.group(2))
    require(dividend.denominator == 1 or (dividend * 100).denominator == 1, "Dividend in hundredths")
    D = int(dividend * 100)
    require(2 <= k <= 6 and D % k == 0, "Equal groups of a hundredths dividend")
    hits = []
    for option in options:
        count, groups, size = parse_groups(option["label"])
        require_groups(option["scene"], count, groups, size)
        if count == D and groups == k and size == D // k:
            hits.append(option["id"])
        else:
            require(Fraction(size, 100) != Fraction(D, 100 * k), "Another group equals the quotient")
    require(len(hits) == 1, "One model shows the quotient")
    return hits[0]


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"Answer {problem['answer']} != {expected}")
    wrong = {option["id"] for option in problem["public"]["response"]["options"]} - {expected}
    require(set(problem.get("choiceFeedback") or {}) == wrong, "Feedback for each wrong model")
    return expected


def _option(index, label, elements):
    return {"id": f"option-{index}", "label": label, "scene": {"elements": elements}}


def _rect(name, width, height):
    return {"type": "rect", "id": name, "size": [width, height], "fill": "accent-fill"}


def _groups(groups, size):
    return [
        {"type": "array", "id": f"g{i}p0", "rows": size, "columns": 1}
        for i in range(groups)
    ]


def self_test():
    # A run of 5 squares that wraps a row: 3 at the end of one, 2 at the start of the next.
    staircase = [[7, 10], [10, 10], [10, 9], [2, 9], [2, 8], [0, 8], [0, 9], [7, 9]]
    require(area({"type": "polygon", "points": staircase}) == 5, "Wrapped run area")
    product = {
        "public": {
            "templateId": "decimal-grid-operation-choice",
            "prompt": "Which model shows 0.6 × 0.4?",
            "response": {
                "kind": "figure-choice",
                "options": [
                    _option(0, "6 columns tinted one color and 4 rows tinted another. Their overlap is an outlined block of 24 hundredths.", [_rect("cols", 6, 10), _rect("rows", 10, 4), _rect("outline", 6, 4)]),
                    _option(1, "6 columns and 4 rows are shaded together, 76 hundredths in all.", [_rect("cols", 6, 10), _rect("rows", 4, 4)]),
                    _option(2, "2 full hundredths grids and 4 columns are shaded, 240 hundredths.", [{"type": "array", "id": "w0", "rows": 10, "columns": 10}, {"type": "array", "id": "w1", "rows": 10, "columns": 10}, {"type": "array", "id": "w2", "rows": 10, "columns": 4}]),
                    _option(3, "6 columns are shaded, 60 hundredths.", [_rect("cols", 6, 10)]),
                ],
            },
        },
        "answer": "option-0",
        "choiceFeedback": {"option-1": "added", "option-2": "place", "option-3": "one factor"},
    }
    # Option ids in the real generator are option-a, not option-0. The fixture
    # uses the ids it declares. solve returns the matching id.
    product["answer"] = "option-0"
    require(review_problem(product) == "option-0", "0.6 times 0.4 is 24 hundredths")
    # Version 2 names the grids the other way. The count is still the place shift.
    product["public"]["response"]["options"][2]["label"] = (
        "2 grids of hundredths and 4 columns are shaded, 240 hundredths."
    )
    require(review_problem(product) == "option-0", "New grid wording is the same place shift")
    require(
        parse_product("1 grid of hundredths is shaded, 100 hundredths.") == ("place", 1, 0, 100),
        "One grid of hundredths",
    )
    quotient = {
        "public": {
            "templateId": "decimal-grid-operation-choice",
            "prompt": "Which model shows 1.44 ÷ 4?",
            "response": {
                "kind": "figure-choice",
                "options": [
                    _option(0, "144 hundredths are shaded in 4 equal groups of 36.", _groups(4, 36)),
                    _option(1, "144 hundredths are shaded in 36 equal groups of 4.", _groups(36, 4)),
                    _option(2, "44 hundredths are shaded in 4 equal groups of 11.", _groups(4, 11)),
                    _option(3, "140 hundredths are shaded in 4 equal groups of 35.", _groups(4, 35)),
                ],
            },
        },
        "answer": "option-0",
        "choiceFeedback": {"option-1": "groups of the divisor", "option-2": "whole dropped", "option-3": "tenths dropped"},
    }
    require(review_problem(quotient) == "option-0", "1.44 divided by 4 is one group of 36")
    return {"ok": True}


if __name__ == "__main__":
    print(self_test())
