"""Comparing stories: read who has what, then who has more, from the prompt."""
import re

LIMITS = {"comparing-story-20": 20, "comparing-story-100": 100}
SUPPORTED = frozenset(LIMITS)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read(prompt):
    """Amounts by group, the comparison (more-group, fewer-group, gap), and what is asked."""
    amounts, relation, asked = {}, None, None
    for sentence in re.findall(r"[^.?]+[.?]", prompt):
        s = sentence.strip()
        if m := re.fullmatch(r"(?:How many (more|fewer) \w+ does (\w+) have than (\w+)|How many (more|fewer) (\w+) \w+ than (\w+) \w+ are there)\?", s):
            word, who, whom = [g for g in m.groups() if g]
            asked = ("difference", (who, whom) if word == "more" else (whom, who))
        elif m := re.fullmatch(r"(?:How many \w+ does (\w+) have|How many (\w+) \w+ are there)\?", s):
            asked = ("amount", m[1] or m[2])
        elif m := re.fullmatch(r"(?:(\w+) has (\d+) (more|fewer) \w+ than (\w+)|There are (\d+) (more|fewer) (\w+) \w+ than (\w+) \w+)\.", s):
            if m[1]:
                who, gap, word, whom = m[1], m[2], m[3], m[4]
            else:
                gap, word, who, whom = m[5], m[6], m[7], m[8]
            relation = ((who, whom) if word == "more" else (whom, who)) + (int(gap),)
        elif m := re.fullmatch(r"(?:(\w+) has (\d+) \w+|There are (\d+) (\w+) \w+)\.", s):
            amounts[m[1] or m[4]] = int(m[2] or m[3])
        else:
            raise ValueError(f"Unread sentence: {s}")
    return amounts, relation, asked


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    amounts, relation, asked = read(public["prompt"])
    if asked[0] == "difference":
        more, fewer = asked[1]
        require(relation is None and set(amounts) == {more, fewer}, "Two known groups")
        answer = amounts[more] - amounts[fewer]
    else:
        more, fewer, gap = relation
        require(len(amounts) == 1 and asked[1] in (more, fewer) and asked[1] not in amounts, "One unknown group")
        answer = amounts[fewer] + gap if asked[1] == more else amounts[more] - gap
    limit = LIMITS[public["templateId"]]
    require(0 < answer <= limit and all(0 < v <= limit for v in amounts.values()), "Numbers in range")
    return str(answer)


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    require(any(re.search(rf"= {expected}\.", step) for step in problem["explanation"]), "Explanation reaches the answer")


def self_test():
    def ask(prompt):
        return solve({"templateId": "comparing-story-20", "prompt": prompt})
    require(ask("Ana has 8 shells. Ana has 3 fewer shells than Ben. How many shells does Ben have?") == "11", "Larger unknown")
    require(ask("There are 9 red beads. There are 4 more red beads than blue beads. How many blue beads are there?") == "5", "Smaller unknown")
    require(ask("Ana has 8 shells. Ben has 3 shells. How many fewer shells does Ben have than Ana?") == "5", "Difference")
