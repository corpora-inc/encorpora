"""Choose the number line, strip, or grid that shows a stated decimal."""
import re
from fractions import Fraction

SUPPORTED = frozenset({"decimal-model-choose"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def close(left, right):
    return abs(float(left) - float(right)) < 1e-9


def shown(scene):
    elements = scene["elements"]
    line = next((element for element in elements if element.get("type") == "numberLine"), None)
    if line:
        require(len(line.get("marks") or []) == 1, "One point")
        return Fraction(str(line["marks"][0]["at"]))
    strips = [
        element
        for element in elements
        if str(element.get("id", "")).startswith("t") and element.get("fill") == "accent-fill"
    ]
    if strips:
        parts = [e for e in elements if str(e.get("id", "")).startswith("t")]
        require(len({Fraction(str(e["size"][0])).limit_denominator(100) for e in parts}) == 1, "Equal parts")
        return Fraction(len(strips), len(parts))
    grids = [
        element
        for element in elements
        if str(element.get("id", "")).startswith("h") and element.get("type") == "rect"
    ]
    if grids:
        cells = sum(element["size"][0] * element["size"][1] for element in grids)
        return Fraction(cells, 100)
    raise ValueError("No decimal model")


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    found = re.fullmatch(
        r"Which (?:number line shows a point at|model shows) (0\.\d{1,2})\?",
        public["prompt"],
    )
    require(found is not None, "Unexpected decimal-model prompt")
    target = Fraction(found.group(1))
    options = public["response"]["options"]
    require(len(options) == 4, "Four models")
    require(len({option["label"] for option in options}) == 4, "Distinct labels")
    hits = [option["id"] for option in options if close(shown(option["scene"]), target)]
    require(len(hits) == 1, "Exactly one model shows the decimal")
    return hits[0]


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    wrong = {option["id"] for option in problem["public"]["response"]["options"]} - {expected}
    require(set(problem.get("choiceFeedback") or {}) == wrong, "Feedback for each other model")
    return expected


def self_test():
    def line(at):
        return {
            "elements": [
                {
                    "type": "numberLine",
                    "min": 0,
                    "max": 1,
                    "denominator": 10,
                    "marks": [{"at": at, "label": "P"}],
                }
            ]
        }

    problem = {
        "public": {
            "templateId": "decimal-model-choose",
            "prompt": "Which number line shows a point at 0.7?",
            "response": {
                "options": [
                    {"id": "option-a", "label": "Ten parts, 7 from 0.", "scene": line(0.7)},
                    {"id": "option-b", "label": "Ten parts, 3 from 0.", "scene": line(0.3)},
                    {"id": "option-c", "label": "Eight parts, 7 from 0.", "scene": line(0.875)},
                    {"id": "option-d", "label": "A line from 0 to 10, point at 7.", "scene": line(7)},
                ]
            },
        },
        "answer": "option-a",
        "choiceFeedback": {"option-b": "from 1", "option-c": "eight parts", "option-d": "wholes"},
    }
    require(review_problem(problem) == "option-a", "0.7 is 7 tenths from 0")
    return {"ok": True}


if __name__ == "__main__":
    print(self_test())
