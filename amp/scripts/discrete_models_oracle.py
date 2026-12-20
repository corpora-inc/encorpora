"""Solve printed discrete models independently of the authored solutions."""
import re
from fractions import Fraction
from math import gcd, prod


SUPPORTED = frozenset("fd-" + name for name in """
exact-order feasible-plans resource-mix supply-cost seat-rows savings
scale-growth scale-decay turn-order percent-growth sequence-rule copy-rule sequence-domain sensor-domain polygon-symmetry
tile-shift remainder-loop disk-moves fractal-count fib-growth
finite-difference repeated-deposit
""".split())


def _mix(text, nums):
    # Enumerate whole plans rather than assuming the maximizing corner.
    a, b, p, c, d, q, boards, hours = nums
    best = max((p*x + q*y, x)
               for x in range(boards // a + 1)
               for y in range(hours // d + 1)
               if a*x + c*y <= boards and b*x + d*y <= hours)
    return best[1] if "how many stools" in text else best[0]


def _supply(text, nums):
    # Each pack supplies at least one of each color. More packs than this
    # bound would cost more than buying just the cheapest kind.
    a, b, p, c, d, q, red, blue = nums
    limit = max(red, blue)
    best = min((p*x + q*y, y)
               for x in range(limit + 1)
               for y in range(limit + 1 - x)
               if a*x + c*y >= red and b*x + d*y >= blue)
    return best[1] if "How many cool packs" in text else best[0]


def _interpolate(values, index):
    """Sample a degree-at-most-two polynomial at the requested index."""
    return sum(v * prod(Fraction(index - j, i - j)
                        for j in range(len(values)) if i != j)
               for i, v in enumerate(values))


def solve(p):
    name = p["templateId"]
    text = p["prompt"].replace("$", "")
    nums = list(map(int, re.findall(r"\d+", text)))
    if name == "fd-exact-order":
        count, cheap, deluxe, budget = nums
        plans = [(x, count - x) for x in range(count + 1)
                 if cheap*x + deluxe*(count - x) <= budget]
        return min(plans)[0] if "smallest" in text else max(y for _, y in plans)
    if name == "fd-feasible-plans":
        count, capacity, fixed, light, heavy = nums
        plans = [y for y in range(capacity + 1)
                 if fixed + y >= count and light*fixed + heavy*y <= capacity]
        return len(plans) if "How many different" in text else max(plans)
    if name == "fd-resource-mix":
        return _mix(text, nums)
    if name == "fd-supply-cost":
        return _supply(text, nums)
    if name == "fd-seat-rows":
        i, u, j, v, k = nums
        return Fraction((j-k)*u + (k-i)*v, j-i)
    if name == "fd-savings":
        balance, payment, goal = nums
        weeks = 0
        while balance < goal:
            weeks += 1
            balance += payment
        return balance - goal if "above the goal" in text else weeks
    if name == "fd-turn-order":
        corners, step = nums
        order = corners // gcd(corners, step)
        return step * order // corners if "complete revolutions" in text else order
    if name == "fd-percent-growth":
        volume, rate, goal = nums
        decrease = "decreases" in text
        multiplier = Fraction(100 - rate if decrease else 100 + rate, 100)
        for day in range(1, 100):
            volume *= multiplier
            if (volume <= goal if decrease else volume >= goal):
                return day
        raise ValueError("unreached target")
    if name == "fd-scale-growth":
        first, second, *threshold = nums
        ratio = Fraction(second, first)
        if not threshold:
            return ratio
        return next(i for i in range(20) if first * ratio**i >= threshold[0])
    if name == "fd-scale-decay":
        step, n, count = nums
        initial = "How many started" in text
        rounds, value = (n, count) if initial else (count, n)
        for _ in range(rounds):
            value *= step if initial else Fraction(1, step)
        return value
    if name == "fd-copy-rule":
        earlier, first, later, second = nums[:4]
        factor, = [k for k in range(1, later // earlier + 1)
                   if earlier * k**(second - first) == later]
        return factor if "What is q?" in text else Fraction(earlier, factor**first)
    if name == "fd-sequence-rule":
        start, first, pos, later = nums[:4]
        slope = Fraction(later - first, pos - start)
        return slope if "What is d?" in text else first - slope*start
    if name == "fd-sensor-domain":
        first, spacing, stop = nums[:3]
        domain = {t for t in range(first, stop+1) if (t-first) % spacing == 0}
        if "missing from" in text:
            return sum(t not in domain for t in range(first, stop+1))
        return max(domain)
    if name == "fd-sequence-domain":
        recursive = "domain" in text
        stock = nums[1] if recursive else nums[0]
        cost = nums[-1]
        count = len(range(0, stock+1, cost))
        return count if recursive else count-1
    if name == "fd-polygon-symmetry":
        return len(range(0, 360, nums[0]))
    if name == "fd-tile-shift":
        size, colors, step = nums
        return size * (colors // gcd(colors, step) if "straight up" in text else colors)
    if name == "fd-remainder-loop":
        a, b = nums
        if "greatest common" in text:
            return gcd(a, b)
        count = 0
        while b:
            _, remainder = divmod(a, b)
            a, b = b, remainder
            count += 1
        return count
    if name == "fd-disk-moves":
        n, = nums
        moves = 0
        for _ in range(n-1):
            moves = 2*moves + 1
        return moves + 1 if "On which move" in text else 2*moves + 1
    if name == "fd-fractal-count":
        length, divisions, rounds = nums
        survivor = len(range(1, divisions + 1, 2))
        if "total surviving" in text:
            return length * Fraction(survivor, divisions)**rounds
        return survivor**rounds
    if name == "fd-fib-growth":
        _, start, first, stop, last, target = nums
        assert stop == start + 1
        if start > target:
            first, last = last, first
            for _ in range(start-target):
                first, last = last, first - last
        else:
            for _ in range(target-stop):
                first, last = last, first + last
        return last
    if name == "fd-finite-difference":
        a, b, c, d, *index = nums
        assert _interpolate((a, b, c), 3) == d
        if index:
            return _interpolate((a, b, c), index[0])
        return c - 2*b + a
    if name == "fd-repeated-deposit":
        q, bonus, first, second = nums
        reverse = "originally" in text
        rounds, balance = (first, second) if reverse else (second, first)
        extras = bonus * sum(q**i for i in range(rounds))
        if reverse:
            return Fraction(balance - extras, q**rounds)
        return balance * q**rounds + extras
    raise ValueError(name)
