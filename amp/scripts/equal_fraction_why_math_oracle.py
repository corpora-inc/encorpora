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


def line_drawn(elements, y):
    """Parts in one whole of the number line drawn at height y, where its 0
    stands and how long one whole is. Read from the ticks and the numbers."""
    ticks = sorted(e["at"][0] for e in elements if e["type"] == "tick" and e["at"][1] == y)
    wholes = {int(e["text"]): e["at"][0] for e in elements
              if e["type"] == "text" and e["at"][1] == y and re.fullmatch(r"\d+", e["text"])}
    require(len(ticks) >= 3 and {0, 1} <= set(wholes), "A line with 0 and 1 marked")
    zero, unit = wholes[0], wholes[1] - wholes[0]
    require(unit > 0 and all(abs(x - (zero + k * unit)) < 1e-9 for k, x in wholes.items()), "Whole numbers evenly placed")
    gaps = [b - a for a, b in zip(ticks, ticks[1:])]
    require(max(gaps) - min(gaps) < 1e-9, "Equal parts")
    parts = Fraction(unit / gaps[0]).limit_denominator(48)
    require(parts.denominator == 1 and abs(ticks[0] - zero) < 1e-9, "Whole parts, starting at 0")
    require(sorted(wholes) == list(range(len(wholes))) and abs(ticks[-1] - (zero + (len(wholes) - 1) * unit)) < 1e-9,
            "Every whole number on the line is named")
    return int(parts), zero, unit


def drawn(scene):
    """The amount drawn first, and how many parts each whole is cut into."""
    elements = scene["elements"]
    if elements[0]["type"] == "fractionBar":
        require(len(elements) == 1 and len(elements[0]["bars"]) == 2, "Two strips")
        first, second = elements[0]["bars"]
        require(first.get("wholes", 1) == 1 and second.get("wholes", 1) == 1, "One whole each")
        require(second["shaded"] == 0, "The second strip gives nothing away")
        require(first["label"] == f"{first['shaded']}/{first['parts']}", "The first strip is named for its shading")
        require(SIZES.get(second["label"]) == second["parts"], "The second strip is named for its parts")
        return Fraction(first["shaded"], first["parts"]), first["parts"], second["parts"]
    heights = sorted({e["from"][1] for e in elements if e["type"] == "segment"}, reverse=True)
    require(len(heights) == 2, "Two number lines")
    points = [e for e in elements if e["type"] == "point"]
    require(len(points) == 1 and points[0]["at"][1] == heights[0], "One point, on the first line")
    (first, zero, unit), (second, zero2, unit2) = (line_drawn(elements, y) for y in heights)
    require(zero == zero2 and unit == unit2, "Both lines use one scale")
    amount = Fraction((points[0]["at"][0] - zero) / unit).limit_denominator(48)
    require((amount * first).denominator == 1, "The point is on a mark of its line")
    names = [e["text"] for e in elements if e["type"] == "text" and "/" in e["text"]]
    require(names == [f"{amount * first}/{first}"], "The point is named, and no other")
    return amount, first, second


def reason_holds(text, given, answer):
    match = re.fullmatch(r"Each (\w+) is the same size as (\d+) (\w+)\.", text)
    if match:
        # A reason about other parts would be beside the point, true or not.
        require({SIZES[match[1]], SIZES[match[3]]} == {given[1], answer[1]}, f"Reason about other parts: {text}")
        return Fraction(1, SIZES[match[1]]) == Fraction(int(match[2]), SIZES[match[3]])
    match = re.fullmatch(r"(\d+) was (added to|taken from) the top and (?:to|from) the bottom\.", text)
    if match:
        change = int(match[1]) * (1 if match[2] == "added to" else -1)
        return (given[0] + change, given[1] + change) == answer
    require(text == "The top numbers of the two fractions are the same.", f"Unknown reason {text}")
    return given[0] == answer[0]


def key_and_parts(public):
    """The key, the given fraction, the equal fraction and the true reason."""
    require(public["templateId"] in SUPPORTED, "Wrong family")
    prompt = public["prompt"]
    given = read(prompt)
    require(len(re.findall(r"\\frac", prompt)) == 1, "One fraction is given")
    amount, first, second = drawn(public["figure"]["scene"])
    require(Fraction(*given) == amount and given[1] == first, "Drawing matches the stated fraction")
    require(("strips" in prompt) == (public["figure"]["scene"]["elements"][0]["type"] == "fractionBar"), "Strips or lines, as stated")
    equal, why = public["response"]["blanks"]
    choices = {o["id"]: read(o["label"]) for o in equal["options"]}
    require(all(d == second for _, d in choices.values()), "Choices use the second whole's parts")
    require(len(set(choices.values())) == len(choices) >= 3, "At least three different fractions")
    hits = [i for i, f in choices.items() if Fraction(*f) == amount]
    require(len(hits) == 1, "One equal fraction")
    answer = choices[hits[0]]
    reasons = [o for o in why["options"] if reason_holds(o["label"], given, answer)]
    require(len(reasons) == 1, "One true reason")
    key = json.dumps({equal["id"]: hits[0], why["id"]: reasons[0]["id"]}, separators=(",", ":"))
    return key, given, answer, reasons[0]["label"]


def solve(public):
    return key_and_parts(public)[0]


def review_problem(problem):
    expected, given, answer, reason = key_and_parts(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    steps = problem["explanation"]
    require(reason in steps, "Explanation gives the true reason")
    equality = rf"$\frac{{{given[0]}}}{{{given[1]}}}$ = $\frac{{{answer[0]}}}{{{answer[1]}}}$"
    require(equality in steps[-1], "Explanation ends with the two equal fractions")


def self_test():
    require(reason_holds("Each half is the same size as 2 fourths.", (1, 2), (2, 4)), "Halves")
    require(not reason_holds("Each half is the same size as 3 fourths.", (1, 2), (2, 4)), "Wrong count")
    require(not reason_holds("2 was added to the top and to the bottom.", (1, 2), (2, 4)), "Adding fails")
    line = [{"type": "tick", "at": [x, 0]} for x in (0, 3, 6, 9, 12)]
    line += [{"type": "text", "at": [0, 0], "text": "0"}, {"type": "text", "at": [12, 0], "text": "1"}]
    require(line_drawn(line, 0) == (4, 0, 12), "Fourths")
