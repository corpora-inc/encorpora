"""Derive each plot count from public ruler endpoints, in exact fractional units."""
import json
from fractions import Fraction as F

SUPPORTED = frozenset({"measure-fraction-plot"})
CHOICE_REVIEW = SUPPORTED
REVIEW_RETURNS_ANSWER = True


def number(text):
    parts = text.split()
    return sum((F(p) for p in parts), F(0))


def solve(public):
    elements = public["figure"]["scene"]["elements"]
    rulers = [e for e in elements if e["type"] == "ruler"]
    assert len(rulers) in (5, 6)
    d = rulers[0]["parts"]
    assert d in (2, 4)
    values = []
    for r in rulers:
        assert r["parts"] == d and r["unit"] == "in" and r["length"] <= 5
        a, b = r["object"]["from"], r["object"]["to"]
        assert a == 0 and isinstance(b, int)
        values.append(F(b - a, d))
    response = public["response"]
    assert response["kind"] == "multi-part-choice" and response["layout"] == "table"
    blanks = response["blanks"]
    assert 4 <= len(blanks) <= 6
    marks = [number(b["label"]) for b in blanks]
    assert marks[0].denominator == 1 and 1 <= marks[0] <= 3 and marks[-1] <= F(19, 4)
    assert all(b - a == F(1, d) for a, b in zip(marks, marks[1:]))
    assert all(v in marks for v in values)
    assert any((v * d).numerator % 2 for v in values)
    counts = [values.count(v) for v in marks]
    assert 0 in counts and 2 <= max(counts) <= 3 and sum(counts) == len(rulers)
    assert all(r["length"] == marks[-1].numerator // marks[-1].denominator + 1 for r in rulers)
    drawn_labels = [number(e["text"]) for e in elements if e["type"] == "text" and e["text"] != "inches"]
    assert drawn_labels == marks
    result = {}
    for b, count in zip(blanks, counts):
        options = b["options"]
        assert [o["label"] for o in options] == ["0", "1", "2", "3", "4"]
        result[b["id"]] = next(o["id"] for o in options if int(o["label"]) == count)
    return json.dumps(result, separators=(",", ":"), sort_keys=True)


def review_problem(problem):
    expected = solve(problem["public"])
    assert json.loads(expected) == json.loads(problem["answer"])
    completed = problem["walkthrough"]["elements"][0]
    ends = [F(e["object"]["to"], e["parts"]) for e in problem["public"]["figure"]["scene"]["elements"] if e["type"] == "ruler"]
    assert sorted(F(str(v)) for v in completed["groups"][0]["values"]) == sorted(ends)
    return expected


def self_test():
    assert number("3 2/4") == F(7, 2)
    assert number("4") == 4
    return {"fixtures": 2}


if __name__ == "__main__":
    print(self_test())
