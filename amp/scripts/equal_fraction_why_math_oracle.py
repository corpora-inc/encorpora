"""Equal fractions on two strips or two number lines, with the reason."""
import json
import re
from fractions import Fraction

SUPPORTED = frozenset({"equal-fraction-why"})
CHOICE_REVIEW = SUPPORTED
SIZES = {"half": 2, "halves": 2, "third": 3, "thirds": 3, "fourth": 4, "fourths": 4,
         "sixth": 6, "sixths": 6, "eighth": 8, "eighths": 8}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read(text):
    match = re.search(r"\\frac\{(\d+)\}\{(\d+)\}", text)
    return int(match[1]), int(match[2])


def drawn(scene):
    """The amount drawn first, and how many parts the second whole has."""
    elements = scene["elements"]
    if elements[0]["type"] == "fractionBar":
        first, second = elements[0]["bars"]
        require(second["shaded"] == 0, "The second strip gives nothing away")
        return Fraction(first["shaded"], first["parts"]), first["parts"], second["parts"]
    point = next(e for e in elements if e["type"] == "point")
    parts, places = [], []
    for row in ("top", "low"):
        ticks = [e["at"] for e in elements if e["type"] == "tick" and e["id"].startswith(row)]
        ones = [e["at"][0] for e in elements if e["type"] == "text" and e["id"].startswith(row) and e["text"] == "1"]
        require(len(ones) == 1, "One mark for 1")
        parts.append(sum(1 for t in ticks if 0 < t[0] <= ones[0] + 1e-9))
        places.append(ones[0])
    require(places[0] == places[1], "Both lines use one scale")
    amount = Fraction(point["at"][0] / places[0]).limit_denominator(48)
    return amount, parts[0], parts[1]


def reason_holds(text, given, answer):
    match = re.fullmatch(r"Each (\w+) is the same size as (\d+) (\w+)\.", text)
    if match:
        return Fraction(1, SIZES[match[1]]) == Fraction(int(match[2]), SIZES[match[3]])
    match = re.fullmatch(r"(\d+) was (added to|taken from) the top and (?:to|from) the bottom\.", text)
    if match:
        change = int(match[1]) * (1 if match[2] == "added to" else -1)
        return (given[0] + change, given[1] + change) == answer
    require(text == "The top numbers of the two fractions are the same.", f"Unknown reason {text}")
    return given[0] == answer[0]


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    given = read(public["prompt"])
    amount, first, second = drawn(public["figure"]["scene"])
    require(Fraction(*given) == amount and given[1] == first, "Drawing matches the stated fraction")
    equal, why = public["response"]["blanks"]
    choices = {o["id"]: read(o["label"]) for o in equal["options"]}
    require(all(d == second for _, d in choices.values()), "Choices use the second whole's parts")
    hits = [i for i, f in choices.items() if Fraction(*f) == amount]
    require(len(hits) == 1, "One equal fraction")
    answer = choices[hits[0]]
    reasons = [o["id"] for o in why["options"] if reason_holds(o["label"], given, answer)]
    require(len(reasons) == 1, "One true reason")
    return json.dumps({equal["id"]: hits[0], why["id"]: reasons[0]}, separators=(",", ":"))


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")


def self_test():
    require(reason_holds("Each half is the same size as 2 fourths.", (1, 2), (2, 4)), "Halves")
    require(not reason_holds("2 was added to the top and to the bottom.", (1, 2), (2, 4)), "Adding fails")
