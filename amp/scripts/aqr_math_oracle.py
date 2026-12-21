"""Check quantitative reasoning problems using only the public question."""
from fractions import Fraction
from itertools import count
import re
from statistics import mean


SUPPORTED = frozenset("aq-" + name for name in """
density recapture weighted index logistic peak tier curve
alert cover margin contrast response strata pairs mix
""".split())


def solve(public):
    text = public["prompt"]
    category = public["templateId"]
    if category not in SUPPORTED or public["response"]["kind"] != "number":
        raise ValueError(category)
    return Fraction(_answer(category, text))


def _answer(category, text):
    values = list(map(int, re.findall(r"\d+", text)))
    if category == "aq-density":
        field, area, seedlings = values
        estimated = Fraction(field * seedlings, area)
        return estimated - seedlings if "outside" in text else estimated

    if category == "aq-recapture":
        tags, catch, recovered = values
        assert 0 < recovered < min(tags, catch)
        per_mark = Fraction(catch, recovered)
        return tags * (per_mark - int("untagged" in text))

    if category == "aq-weighted":
        safety, comfort, u, v = values
        scores = [safety] * u + [comfort] * v
        rating = Fraction(sum(scores), len(scores))
        return rating - Fraction(safety + comfort, 2) if "minus equally" in text else rating

    if category == "aq-index":
        books, folders, old, other, new, *base = values
        assert base == ([100] if "index" in text else [])
        assert books != folders
        change = Fraction(100 * books * (new - old), books * old + folders * other)
        return change + sum(base)

    if category == "aq-logistic":
        area, capacity, percent = values
        assert 0 < area < capacity and percent <= 100
        rate = Fraction(percent, 100)
        future = area * (1 + rate - rate * Fraction(area, capacity))
        assert area < future <= capacity
        return future - area if "be added" in text else future

    if category == "aq-peak":
        *initial, capacity = values
        changes = [n - Fraction(n * n, capacity) for n in initial]
        assert len(initial) == 3 and changes[0] == changes[2] < changes[1]
        return max(changes) - (min(changes) if "difference in cells" in text else 0)

    if category == "aq-tier":
        first, threshold, later, flat = values
        assert later < flat < first
        for pages in count(1):
            shop = min(pages, threshold) * first + max(0, pages - threshold) * later
            rival = pages * flat
            if shop <= rival:
                assert shop == rival
                return pages if "match" in text else pages + 1

    if category == "aq-curve":
        temps, power, target = values[:5], values[5:10], values[10]
        assert len(set(power)) > 1
        assert sum((t - mean(temps)) * p for t, p in zip(temps, power)) == 0
        return power[temps.index(target)] - Fraction(sum(power), len(power))

    if category == "aq-alert":
        flagged_bad, damaged, flagged_good, intact = values
        assert 0 < flagged_bad < damaged < intact and 0 < flagged_good < intact
        assert flagged_bad + flagged_good not in (damaged, intact)
        among_flags = Fraction(flagged_bad, flagged_bad + flagged_good)
        return 100 * (1 - among_flags if "are intact" in text else among_flags)

    if category == "aq-cover":
        probability, loss, deductible, *fees = values
        if fees:
            fee, = fees
            return Fraction((deductible + fee) * probability + fee * (100 - probability), 100)
        return Fraction((loss - deductible) * probability, 100)

    if category == "aq-margin":
        size, estimate, margin = values
        endpoints = [Fraction(size * p, 100) for p in (estimate - margin, estimate + margin)]
        return min(endpoints) if "low end" in text else max(endpoints)

    if category == "aq-contrast":
        may, a, june, b = values
        changes = [new - old for new in (june - b, june + b) for old in (may - a, may + a)]
        return max(changes) if "highest" in text else min(changes)

    if category == "aq-response":
        members, replies, yes = values
        assert 0 < yes < replies < members
        opposed = replies - yes
        excluded = opposed if "greatest" in text else members - yes
        return 100 - Fraction(100 * excluded, members)

    if category == "aq-strata":
        east, west, sample, a, b = values
        assert sample <= min(east, west)
        rate = Fraction(a * east + b * west, sample * (east + west))
        return rate * (100 if "What percent" in text else east + west)

    if category == "aq-pairs":
        assert len(values) == 6
        net = sum(values[::2]) - sum(values[1::2])
        return Fraction(net, 3) if "mean time" in text else net

    if category == "aq-mix":
        ox, oy, a, b, ex, ey, c, d, *common = values
        overall = Fraction(ox * a + oy * b, ox + oy) - Fraction(ex * c + ey * d, ex + ey)
        adjusted = Fraction(a - c + b - d, 2)
        assert overall < 0 < adjusted and a > c and b > d
        assert common == ([100] if "each type" in text else [])
        return adjusted if common else overall

    raise ValueError(category)


def review_problem(problem):
    expected = solve(problem["public"])
    if expected != Fraction(problem["answer"]):
        raise ValueError((problem["public"]["prompt"], expected, problem["answer"]))


def self_test():
    assert _answer("aq-contrast", "May 46% margin 4, June 52% margin 4. Lowest value?") == -2
    assert _answer("aq-index", "2 books, 6 folders, prices 10 and 5, now 8. Change?") == -8
    assert _answer("aq-tier", "5 for first 10 then 2, rival 4. When cheaper?") == 16
    assert _answer("aq-recapture", "20 tags, 12 caught, 3 tagged. How many untagged?") == 60
    assert _answer("aq-alert", "5 of 6, 15 of 200. What percent are intact?") == 75
    assert _answer("aq-mix", "10,90 90% 50%, 90,10 80% 40%.") == -22
