"""Select both orientations of a tenths product, and not a different factor pair."""
import re
from fractions import Fraction

SUPPORTED = frozenset({"decimal-product-models-select"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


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
    captions = {}
    areas = {}
    for element in public["figure"]["scene"]["elements"]:
        if element.get("type") == "text":
            match = re.fullmatch(
                r"([A-E])\. (Overlap|Together) (\d+) by (\d+), (\d+) hundredths\.",
                element["text"],
            )
            added = re.fullmatch(
                r"([A-E])\. (\d+) columns plus (\d+) squares, (\d+) hundredths\.",
                element["text"],
            )
            if match:
                letter, kind, left, right, count = match.groups()
                captions[letter] = (kind, int(left), int(right), int(count))
            elif added:
                letter, left, right, count = added.groups()
                captions[letter] = ("added", int(left), int(right), int(count))
            else:
                raise ValueError(f"Unrecognized model caption: {element.get('text')!r}")
        elif element.get("type") == "array":
            letter = element["id"][0]
            areas[letter] = areas.get(letter, 0) + element["rows"] * element["columns"]
    require(set(captions) == set("ABCDE"), "Five lettered models")
    hits = []
    options = {option["label"]: option["id"] for option in public["response"]["options"]}
    for letter, (kind, left, right, count) in captions.items():
        require(areas.get(letter) == count, f"Model {letter} area")
        if kind == "Overlap":
            require(count == left * right, "Overlap count")
        elif kind == "Together":
            require(count == 10 * left + 10 * right - left * right, "Union count")
        else:
            require(count == 10 * left + right, "Column-plus-squares count")
        factors = {left, right} == {a, b} and kind == "Overlap"
        if factors:
            hits.append(options[f"Model {letter}"])
        elif kind == "Overlap":
            require(count != a * b or {left, right} != {a, b}, "Extra true overlap")
    require(len(hits) == 2, "Both orientations")
    return "[" + ",".join(f'"{item}"' for item in sorted(hits)) + "]"


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    return expected


def self_test():
    def text(letter, body):
        return {"type": "text", "text": f"{letter}. {body}"}

    def block(letter, rows, columns):
        return {"type": "array", "id": f"{letter}0", "rows": rows, "columns": columns}

    problem = {
        "public": {
            "templateId": "decimal-product-models-select",
            "prompt": "Select the 2 models that show 0.3 × 0.8 = 0.24.",
            "figure": {
                "scene": {
                    "elements": [
                        text("A", "Overlap 3 by 8, 24 hundredths."),
                        block("A", 8, 3),
                        text("B", "Overlap 8 by 3, 24 hundredths."),
                        block("B", 3, 8),
                        text("C", "Together 3 by 8, 86 hundredths."),
                        block("C", 86, 1) if False else {"type": "array", "id": "C0", "rows": 10, "columns": 8},
                        {"type": "array", "id": "C1", "rows": 1, "columns": 6},
                        text("D", "Overlap 4 by 6, 24 hundredths."),
                        block("D", 6, 4),
                        text("E", "3 columns plus 8 squares, 38 hundredths."),
                        {"type": "array", "id": "E0", "rows": 10, "columns": 3},
                        {"type": "array", "id": "E1", "rows": 1, "columns": 8},
                    ]
                }
            },
            "response": {
                "options": [
                    {"id": "option-a", "label": "Model A"},
                    {"id": "option-b", "label": "Model B"},
                    {"id": "option-c", "label": "Model C"},
                    {"id": "option-d", "label": "Model D"},
                    {"id": "option-e", "label": "Model E"},
                ]
            },
        },
        "answer": '["option-a","option-b"]',
    }
    require(review_problem(problem) == '["option-a","option-b"]', "3 by 8 and 8 by 3")
    return {"ok": True}


if __name__ == "__main__":
    print(self_test())
