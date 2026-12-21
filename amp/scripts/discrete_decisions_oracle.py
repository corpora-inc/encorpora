"""Independent checks of the displayed ballots, votes and allocations."""

from itertools import product
import re


SUPPORTED = frozenset("fd-" + name for name in """
approval majority-cycle runoff-change pivotal coalitions inheritance payroll-cap power-share
""".split())


def _rankings(text, expected):
    """Read all groups from the prose, including their complete preference order."""
    rows = re.findall(r"(\d+) (?:for|voter ranks|(?:voters )?rank) (\w+), (\w+), (\w+)", text)
    assert len(rows) == expected
    for _, *ranking in rows:
        assert set(ranking) == {"Oak", "Elm", "Pine"}
    return [(int(count), ranking) for count, *ranking in rows]


def _cycle(p, text):
    rankings = _rankings(text, 3)
    # The displayed table must encode exactly the same ballots as the prose.
    assert p["figure"]["kind"] == "scene"
    table, = p["figure"]["scene"]["elements"]
    assert table["type"] == "table" and table["corner"] == "Voters"
    assert table["columns"] == ["First", "Next", "Last"]
    assert table["rows"] == [{"label": str(n), "cells": row} for n, row in rankings]

    def margin(x, y):
        return sum(n if row.index(x) < row.index(y) else -n for n, row in rankings)

    # Verify the promised cycle including the unasked comparisons.
    assert all(margin(x, y) > 0 for x, y in (
        ("Oak", "Elm"), ("Elm", "Pine"), ("Pine", "Oak")))
    first, second = re.search(r"does (\w+) beat (\w+) head to head", text).groups()
    return margin(first, second)


def solve(p):
    name = p["templateId"]
    text = p["prompt"].replace("$", "")
    nums = list(map(int, re.findall(r"\d+", text)))
    if name == "fd-approval":
        cutoff = 1 if "first-choice votes" in text else 2
        return sum(n for n, row in _rankings(text, 4) if "Oak" in row[:cutoff])
    if name == "fd-majority-cycle":
        return _cycle(p, text)
    if name == "fd-runoff-change":
        oak, pine, elm = nums
        assert elm < pine < oak < pine + elm
        counts = [oak, pine, elm] if "before the withdrawal" in text else [oak, pine + elm]
        return sorted(counts)[-1] - sorted(counts)[-2]
    if name == "fd-power-share":
        quota, *weights = nums
        counts = [0] * len(weights)
        for ballot in product((0, 1), repeat=len(weights)):
            votes = sum(active*w for active, w in zip(ballot, weights))
            if votes >= quota:
                for voter, active in enumerate(ballot):
                    if active and votes - weights[voter] < quota:
                        counts[voter] += 1
        selected = 0 if "belong to Lee" in text else 2
        percent, remainder = divmod(counts[selected] * 100, sum(counts))
        assert not remainder
        return percent
    if name == "fd-pivotal":
        quota, *weights = nums
        voter = 0 if "is the chair pivotal" in text else 2
        count = 0
        for active in product([False, True], repeat=len(weights)):
            if active[voter]:
                total = sum(w for w, included in zip(weights, active) if included)
                count += int(total >= quota and total - weights[voter] < quota)
        return count
    if name == "fd-coalitions":
        quota, large, others, weight = nums
        if "Without the first" in text:
            return max(0, quota - sum([weight] * others))
        return next(n for n in range(others+1) if large + n * weight >= quota)
    if name == "fd-inheritance":
        bike, camera = nums
        payment, = [cash for cash in range(bike + 1) if bike - cash == camera + cash]
        return camera + payment if "net share" in text else payment
    if name == "fd-payroll-cap":
        cap, spent, players = nums
        offer = max(n for n in range(cap + 1) if players*n + spent <= cap)
        return cap - spent - players*offer if "unused" in text else offer
    raise ValueError(name)
