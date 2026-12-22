"""Factor a rational number out of a linear expression, checked by expanding."""
import re
from fractions import Fraction

SUPPORTED = frozenset({"factor-rational-out"})
CHOICE_REVIEW = SUPPORTED
NUMBER = r"(?:\\frac\{\d+\}\{\d+\}|\d+)"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def number(text):
    match = re.fullmatch(r"(-?)(?:\\frac\{(\d+)\}\{(\d+)\}|(\d+))", text)
    require(match, f"Unread number {text}")
    value = Fraction(int(match[2]), int(match[3])) if match[2] else Fraction(int(match[4]))
    return -value if match[1] else value


def clean(text):
    return text.replace("\\left", "").replace("\\right", "").replace(" ", "").strip("$")


def linear(text):
    """(letter, coefficient, constant) of a two-term expression."""
    terms = re.findall(rf"([+-]?)({NUMBER})?([a-z])?(?=[+-]|$)", clean(text))
    terms = [t for t in terms if t[1] or t[2]]
    require(len(terms) == 2, f"Two terms in {text}")
    letter, coefficient, constant = None, None, None
    for sign, size, name in terms:
        value = (number(size) if size else Fraction(1)) * (-1 if sign == "-" else 1)
        if name:
            letter, coefficient = name, value
        else:
            constant = value
    require(None not in (letter, coefficient, constant), f"One letter term and one number in {text}")
    return letter, coefficient, constant


def product(text):
    match = re.fullmatch(rf"(-?{NUMBER})\((.*)\)", clean(text))
    require(match, f"Unread product {text}")
    return number(match[1]), linear(match[2])


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    prompt = public["prompt"]
    if match := re.fullmatch(r"Factor \$(.*?)\$ out of \$(.*?)\$\. Which expression is the result\?", prompt):
        factor, given, whole = number(match[1]), linear(match[2]), True
    else:
        match = re.fullmatch(r"Which expression belongs in the parentheses\?\s*\$(.*) = (.*?)\(\\;\?\\;\)\$", prompt)
        require(match, "Known question")
        factor, given, whole = number(match[2]), linear(match[1]), False
    require(factor < 0 or factor.denominator > 1, "A fraction or a negative number")
    hits, values = [], set()
    for option in public["response"]["options"]:
        outside, (letter, a, b) = product(option["label"]) if whole else (factor, linear(option["label"]))
        require(letter == given[0], "Same letter")
        values.add((outside * a, outside * b))
        if outside == factor and (outside * a, outside * b) == given[1:]:
            hits.append(option["id"])
    require(len(hits) == 1, "One equal expression")
    require(len(values) == len(public["response"]["options"]), "No two choices are equal")
    return hits[0]


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")


def self_test():
    require(linear(r"-3x + 5") == ("x", -3, 5), "Integers")
    require(linear(r"\frac{1}{2} - n") == ("n", -1, Fraction(1, 2)), "Number first")
    outside, inside = product(r"$-\frac{1}{2}\left(6x - 10\right)$")
    require((outside * inside[1], outside * inside[2]) == (-3, 5), "Expands")
