"""How two events are related, and what that makes of P(A and B).

Numbered draws are enumerated as sets. Stated relationships are turned into
the constraints they put on P(A and B), and each choice is tested against them.
"""
import re
from fractions import Fraction as F

SUPPORTED = frozenset({"event-relationship"})
CHOICE_REVIEW = SUPPORTED
BOTH = r"P(A \text{ and } B)"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def outcomes(text, n):
    every = range(1, n + 1)
    if text in ("even", "odd"):
        return {v for v in every if v % 2 == (text == "odd")}
    match = re.fullmatch(r"a multiple of (\d+)|greater than (\d+)|less than (\d+)|from (\d+) to (\d+)", text)
    require(match is not None, f"Unread event {text!r}")
    m, above, below, low, high = (int(v) if v else None for v in match.groups())
    if m:
        return {v for v in every if v % m == 0}
    if above:
        return {v for v in every if v > above}
    if below:
        return {v for v in every if v < below}
    return {v for v in every if low <= v <= high}


def relation(a, b, n):
    """Every description that fits, from the sets alone."""
    fits = set()
    if not a & b:
        fits.add("Mutually exclusive")
    if a < b or b < a:
        fits.add("One inside the other")
    if F(len(a & b), n) == F(len(a), n) * F(len(b), n):
        fits.add("Independent")
    return fits or {"None of these"}


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    prompt, options = public["prompt"], public["response"]["options"]
    draw = re.search(r"numbered 1 to (\d+)", prompt)
    if draw:
        n = int(draw[1])
        a, b = (outcomes(re.search(rf"Event \${e}\$ is that the number is ([^.]+)\.", prompt)[1], n) for e in "AB")
        require(a and b and len(a) < n and len(b) < n, "Neither event is impossible or certain")
        if "Which describes" in prompt:
            fits = relation(a, b, n)
            require(len(fits) == 1, "One description fits")
            pa, pb, pab = F(len(a), n), F(len(b), n), F(len(a & b), n)
            some = not (a & b == set())
            other = pab == pa * pb or a <= b or b <= a
            # The words after the colon are judged too, read literally.
            claims = {
                "one happening does not change the probability of the other": pab == pa * pb,
                "the two events cannot both happen": not some,
                "one of them can happen only when the other does": a <= b or b <= a,
                "they can both happen, but no other description fits": some and not other,
            }

            def true(label):
                name, claim = label.split(": ")
                require(claims[claim] == (name in fits), "The name and its meaning agree")
                return claims[claim]
        else:
            pa, pb, pab = F(len(a), n), F(len(b), n), F(len(a & b), n)
            values = {"0": F(0), r"P(A) \cdot P(B)": pa * pb, "P(A)": pa, "P(B)": pb, "P(A) + P(B)": pa + pb}

            def true(label):
                left, right = label.strip("$").split(" = ")
                require(left == BOTH, "Each equation is about both events")
                return pab == values[right]
    else:
        given = {e: F(v) for e, v in re.findall(r"\$P\(([AB])\) = ([\d.]+)\$", prompt)}
        only = re.search(r"Event \$([AB])\$ can happen only when event \$([AB])\$ happens", prompt)
        if "Which could be" in prompt:
            require(only and "sometimes happens without" in prompt and "Neither event is impossible" in prompt,
                    "A proper, possible part")
            top = given[only[2]]

            def true(label):
                return 0 < F(label) < top
        else:
            if only:
                value = given[only[1]]
                require(value < given[only[2]], "The inside event is the less likely one")
            elif "are mutually exclusive" in prompt:
                value = F(0)
            else:
                require("are independent" in prompt, "A relationship is stated")
                value = given["A"] * given["B"]

            def true(label):
                return F(label) == value
    hits = [o["id"] for o in options if true(o["label"])]
    require(len(hits) == 1, f"{len(hits)} true choices")
    return hits[0]


def listed(text):
    return {int(v) for v in re.findall(r"\d+", text)}


def tex_fraction(text):
    match = re.fullmatch(r"\\frac\{(\d+)\}\{(\d+)\}|(\d+)", text.strip())
    require(match is not None, f"Unread fraction {text!r}")
    return F(int(match[3])) if match[3] else F(int(match[1]), int(match[2]))


def review_work(public, steps):
    """The lists, the shared outcomes and the probabilities in the worked steps."""
    prompt = public["prompt"]
    draw = re.search(r"numbered 1 to (\d+)", prompt)
    if not draw:
        return
    n = int(draw[1])
    a, b = (outcomes(re.search(rf"Event \${e}\$ is that the number is ([^.]+)\.", prompt)[1], n) for e in "AB")
    lists = re.fullmatch(r"List the outcomes\. \$A\$ has (\d+): ([^.]+)\. \$B\$ has (\d+): ([^.]+)\.", steps[0])
    require(lists is not None, "The outcomes are listed")
    require((int(lists[1]), listed(lists[2]), int(lists[3]), listed(lists[4])) == (len(a), a, len(b), b),
            "The listed outcomes are the events")
    if a & b:
        shared = re.fullmatch(r"Both lists contain ([^.]+)\. So \$" + re.escape(BOTH) + r" = ([^$]+)\$\.", steps[1])
        require(shared is not None and listed(shared[1]) == a & b, "The shared outcomes")
        for part in shared[2].split(" = "):
            require(tex_fraction(part) == F(len(a & b), n), "The probability of both")
    else:
        require(steps[1].startswith("No number is in both lists"), "No shared outcome")
    product = re.search(r"\$P\(A\) \\cdot P\(B\) = ([^$=]+) \\cdot ([^$=]+) = ([^$=]+)\$", " ".join(steps))
    if product:
        pa, pb, pab = F(len(a), n), F(len(b), n), F(len(a & b), n)
        require([tex_fraction(product[i]) for i in (1, 2, 3)] == [pa, pb, pa * pb], "The product in the work")
        require(("which equals" in steps[2]) == (pa * pb == pab), "Whether the product equals the probability of both")


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    review_work(problem["public"], problem["explanation"])
    for option in problem["public"]["response"]["options"]:
        if option["id"] != expected:
            text = problem["choiceFeedback"][option["id"]]
            require(len(text) > 20 and "  " not in text and not text.startswith(" "), "Feedback for a wrong choice")


def self_test():
    n = 12
    require(relation(outcomes("even", n), outcomes("a multiple of 3", n), n) == {"Independent"}, "Lesson example")
    require(relation(outcomes("even", n), outcomes("odd", n), n) == {"Mutually exclusive"}, "Disjoint")
    require(relation(outcomes("a multiple of 6", n), outcomes("even", n), n) == {"One inside the other"}, "Nested")
    require(relation(outcomes("even", n), outcomes("less than 6", n), n) == {"None of these"}, "Neither")
