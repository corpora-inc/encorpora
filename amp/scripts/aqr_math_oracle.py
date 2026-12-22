"""Check quantitative reasoning problems using only the public question."""
from decimal import Decimal, ROUND_HALF_UP
from fractions import Fraction
from itertools import count
import re
from statistics import mean


SUPPORTED = frozenset("aq-" + name for name in """
density recapture weighted index logistic peak tier curve
alert cover margin contrast response strata pairs mix
precision repeats coordinate-shift loading drawdown deposit-timing
tree overlap region truncated-axis pooled grid-sample sampling-gradient
""".split())


def solve(public):
    text = public["prompt"]
    category = public["templateId"]
    if category not in SUPPORTED or public["response"]["kind"] != "number":
        raise ValueError(category)
    return Fraction(_answer(category, text))


def _answer(category, text):
    values = list(map(int, re.findall(r"\d+", text)))
    if category == "aq-precision":
        measurement = Decimal(re.search(r"0\.\d+", text)[0])
        digits = int(re.search(r"(\d+) significant", text)[1])
        unit = Decimal(1).scaleb(measurement.adjusted() + 1 - digits)
        return measurement.quantize(unit, rounding=ROUND_HALF_UP)

    if category == "aq-repeats":
        reference, *readings = values
        if "range of" in text:
            return max(readings) - min(readings)
        return Fraction(sum(v - reference for v in readings), len(readings))

    if category == "aq-coordinate-shift":
        # Corresponding corners keep their signed separation along each axis.
        old_x, old_y, new_x, new_y, second_x, second_y = map(int, re.findall(
            r"-?\d+", text.replace("−", "-")))
        old, new, second = (old_y, new_y, second_y) if "vertical coordinate of" in text else (old_x, new_x, second_x)
        return old + (second - new) if "original" in text else new + (second - old)

    if category == "aq-loading":
        a, b, c, d, e, f, g, h, small, large = values
        west = c * small + d * large - (g * small + h * large)
        east = a * small + b * large - (e * small + f * large)
        return east + west if "combined" in text else west

    if category == "aq-drawdown":
        reserve, payment, rate = values
        discount = Fraction(100, 100 + rate)
        dated_payment = payment if "beginning" in text else payment * discount
        return reserve * discount + dated_payment

    if category == "aq-deposit-timing":
        rate, deposit = values
        growth = Fraction(100 + rate, 100)
        early = late = 0
        for _ in range(2):
            early = (early + deposit) * growth
            late = late * growth + deposit
        return early - late if "more dollars" in text else early

    if category == "aq-tree":
        hill, a, b = values
        late_hill = hill * a
        late_lake = (100 - hill) * b
        assert a != b
        base = late_hill + late_lake if "Among the late" in text else 10000
        return Fraction(100 * late_hill, base)

    if category == "aq-overlap":
        drama, both, music, neither = values
        denominator = (drama + both if "drama members" in text else
                       music + both if "music members" in text else sum(values))
        return Fraction(100 * both, denominator)

    if category == "aq-region":
        width, height, west, patch, north = map(Fraction, re.findall(r"\d+(?:\.\d+)?", text))
        assert 0 < patch < width and west != patch
        in_both = min(patch, west) * north
        return 100 * in_both / (height * (west if "Given" in text else width))

    if category == "aq-truncated-axis":
        first, second, bottom = values
        assert 0 < bottom < first < second
        if "times as tall" in text:
            return Fraction(second - bottom, first - bottom)
        return 100 * (Fraction(second, first) - 1)

    if category == "aq-pooled":
        ordered = sorted(values)
        assert len(values) == 8
        if "median" in text:
            return Fraction(sum(ordered[3:5]), 2)
        return ordered[-1] - ordered[0]

    if category == "aq-sampling-gradient":
        assert len(values) == 4
        baseline = mean(values)
        assert baseline not in values
        if "percent chance" in text:
            return 25 * sum(x < baseline for x in values)
        letter = re.search(r"selects bed \$([A-D])\$", text)[1]
        return values["ABCD".index(letter)] - baseline

    if category == "aq-grid-sample":
        groups, total, sample = values
        assert groups > 1 and 0 < sample < total
        return 100 * Fraction(sample, total) ** (2 if "both Lee" in text else 1)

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
