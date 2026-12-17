"""Select both orientations of a tenths product, and not a different factor pair.

The solver reads only the prompt and the drawn grids: for each lettered
model, the rectangles it shades. It never reads the answer.
"""
import re
from fractions import Fraction

SUPPORTED = frozenset({"decimal-product-models-select"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def shaded_cells(rects):
    """Squares of a 10 by 10 grid covered by any of the rectangles."""
    cells = set()
    for rect in rects:
        x, y = rect["at"]
        width, height = rect["size"]
        for column in range(10):
            for row in range(10):
                cx, cy = column + 0.5, row + 0.5
                if x <= cx <= x + width and y <= cy <= y + height:
                    cells.add((column, row))
    return cells


def read_model(elements):
    """(kind, columns, rows, shaded squares) of one lettered grid, in grid units."""
    named = {}
    origin = None
    for element in elements:
        name = element["id"][1:]
        if name == "lines":
            origin = element["d"][0][1:3]
        named[name] = element
    require(origin is not None, "Every model is a hundredths grid")
    ox, oy = origin
    rects = []
    for name, element in named.items():
        if element.get("type") != "rect" or element.get("fill") == "none":
            continue
        x, y = element["at"]
        rects.append({"name": name, "at": [x - ox, y - oy], "size": element["size"]})
    cells = shaded_cells(rects)
    outline = named.get("outline")
    if outline:
        x, y = outline["at"]
        width, height = outline["size"]
        cols, rows = named["cols"], named["rows"]
        require(cols["size"] == [width, 10] and cols["at"] == [ox, oy], "Column tint from the left")
        require(rows["size"] == [10, height] and rows["at"][1] == oy + 10 - height, "Row tint from the top")
        require([x, y] == [ox, oy + 10 - height], "Outline where the tints meet")
        return "overlap", width, height, len(cells)
    return "other", None, None, len(cells)


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    found = re.fullmatch(
        r"Select the 2 models that show 0\.(\d) × 0\.(\d) = (0\.\d{2})\.",
        public["prompt"],
    )
    require(found is not None, "Unexpected product-select prompt")
    a, b = int(found.group(1)), int(found.group(2))
    require(Fraction(found.group(3)) == Fraction(a * b, 100), "Stated product")
    require(2 <= a <= 9 and 2 <= b <= 9 and a != b, "Distinct tenths factors")
    groups = {}
    for element in public["figure"]["scene"]["elements"]:
        letter = str(element.get("id", ""))[:1]
        require(letter in "ABCDE" and letter, "Every element belongs to a lettered model")
        groups.setdefault(letter, []).append(element)
    require(sorted(groups) == list("ABCDE"), "Five lettered models")
    options = {option["label"]: option["id"] for option in public["response"]["options"]}
    hits = []
    for letter, elements in groups.items():
        names = [e for e in elements if e.get("type") == "text"]
        require(len(names) == 1 and names[0]["text"] == letter, f"Model {letter} is named by its letter only")
        kind, columns, rows, cells = read_model(elements)
        if kind == "overlap" and {columns, rows} == {a, b}:
            hits.append(options[f"Model {letter}"])
        else:
            require(cells != 0, "Every model shades squares")
    require(len(hits) == 2, "Both orientations")
    return "[" + ",".join(f'"{item}"' for item in sorted(hits)) + "]"


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    return expected


def self_test():
    def grid(letter, x, extra):
        return [
            {"type": "text", "id": f"{letter}name", "text": letter},
            {"type": "path", "id": f"{letter}lines", "d": [["M", x, 0], ["L", x, 10]]},
            *extra,
        ]

    def rect(letter, name, at, size, fill="accent-fill"):
        return {"type": "rect", "id": f"{letter}{name}", "at": at, "size": size, "fill": fill}

    def overlap(letter, x, columns, rows):
        return grid(letter, x, [
            rect(letter, "cols", [x, 0], [columns, 10]),
            rect(letter, "rows", [x, 10 - rows], [10, rows]),
            rect(letter, "outline", [x, 10 - rows], [columns, rows], "none"),
        ])

    elements = [
        *overlap("A", 0, 3, 8),
        *overlap("B", 13, 8, 3),
        *grid("C", 26, [rect("C", "cols", [26, 0], [3, 10]), rect("C", "rows", [29, 2], [7, 8])]),
        *overlap("D", 39, 4, 6),
        *grid("E", 52, [rect("E", "cols", [52, 0], [3, 10]), rect("E", "more", [55, 2], [1, 8])]),
    ]
    problem = {
        "public": {
            "templateId": "decimal-product-models-select",
            "prompt": "Select the 2 models that show 0.3 × 0.8 = 0.24.",
            "figure": {"scene": {"elements": elements}},
            "response": {
                "options": [
                    {"id": f"option-{c}", "label": f"Model {c.upper()}"} for c in "abcde"
                ]
            },
        },
        "answer": '["option-a","option-b"]',
    }
    require(review_problem(problem) == '["option-a","option-b"]', "3 by 8 and 8 by 3")
    require(read_model(overlap("D", 39, 4, 6))[3] == 76, "4 columns and 6 rows tint 76 squares")
    return {"ok": True}


if __name__ == "__main__":
    print(self_test())
