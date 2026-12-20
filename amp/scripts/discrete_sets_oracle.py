"""Reconstruct finite sets, relations and counts from the public exercise."""
import math
import re
from collections import Counter
from fractions import Fraction
from itertools import combinations, permutations, product


SUPPORTED = frozenset("fd-" + name for name in """
subset-witness power-set relation-repair inverse-image residue-class
partition-blocks set-members ordered-product venn-regions venn-bound
demorgan-proof equivalence-proof event-members paired-events branch-count
code-probability order-choice classify-relation set-proof
""".split())


def one(values):
    (value,) = values
    return value


def numbers(text):
    return [int(n) for n in re.findall(r"\d+", text)]


def rosters(text):
    return [frozenset(numbers(s)) for s in re.findall(r"\\\{([\d ,]+)\\\}", text)]


def venn(public, counts, n=None, totals=None):
    """Check that the same facts appear in the diagram and the prompt."""
    diagram = one(public["figure"]["scene"]["elements"])
    assert diagram["type"] == "venn" and diagram["sets"] == ["Art", "Band"]
    assert diagram["universe"] == (f"{n} students" if n else "Students")
    assert diagram.get("totals") == (list(map(str, totals)) if totals else None)
    assert diagram["regions"] == {
        k: None if v is None else str(v) for k, v in counts.items()
    }


def solve(public):
    key = public["templateId"]
    text = public["prompt"].replace("$", "")
    nums = numbers(text)
    if key == "fd-subset-witness":
        a, b = rosters(text)
        if "delete" in text:
            assert a <= b
            return len(b - a)
        assert len(a) == len(b)
        return one(a - b)
    if key == "fd-power-set":
        if "contain " in text:
            first, last, label = nums
            assert first <= label <= last
            n = last - first + 1
            # Group by the final size of each subset containing the label.
            return sum(math.comb(n - 1, k - 1) for k in range(1, n + 1))
        universal, *listed = rosters(text)
        assert r"\varnothing" in text
        nonempty = {frozenset(c) for k in range(1, len(universal) + 1)
                    for c in combinations(universal, k)}
        assert len(listed) == len(set(listed)) and set(listed) <= nonempty
        return int("".join(map(str, sorted(one(nonempty - set(listed))))))
    if key in ("fd-relation-repair", "fd-inverse-image"):
        pairs = [tuple(map(int, m)) for m in re.findall(r"\((\d+),\s*(\d+)\)", text)]
        if key == "fd-inverse-image":
            inputs = {x for x, y in pairs if y == nums[-1]}
            assert len(inputs) == (1 if "single" in text else 2)
            return sum(inputs)
        start, end, low, high = nums[:4]
        original = set(pairs)
        left, right = set(range(start, end + 1)), set(range(low, high + 1))

        def bijective(relation):
            return (len(relation) == len(left) == len(right)
                    and {x for x, _ in relation} == left
                    and {y for _, y in relation} == right)

        if "remove" in text:
            return one(p[1] for p in pairs if bijective(original - {p}))
        return one(p[1] for p in product(left, right) if bijective(original | {p}))
    if key == "fd-classify-relation":
        lo, hi, a, b = nums[:4]
        domain, codomain = set(range(lo, hi+1)), set(range(a, b+1))
        classes = {}
        for digit, line in re.findall(r"\[(\d)\] ([^·.]+)", text):
            pairs = [tuple(map(int, m)) for m in re.findall(r"\((\d+),\s*(\d+)\)", line)]
            assert all(x in domain and y in codomain for x, y in pairs)
            if any(len({y for x, y in pairs if x == v}) != 1 for v in domain):
                category = "not function"
            elif any(len({x for x, y in pairs if y == v}) != 1 for v in codomain):
                category = "not bijective"
            else:
                category = "bijection"
            assert category not in classes
            classes[category] = digit
        return int(classes["not function"] + classes["not bijective"] + classes["bijection"])
    if key == "fd-set-proof":
        universe = {0, 1, 2, 3}
        a, b = {1, 3}, {2, 3}
        wanted = universe - ((a | b) if r"\cup" in text.split("=")[0] else (a & b))
        cards = {}
        for digit, label in re.findall(r"\[(\d)\] ([^·.]+)", text):
            if label.startswith(r"\neg("):
                stage = "translate"
                hits = universe - ((a | b) if r"\lor" in label else (a & b))
            elif label.startswith(r"\neg "):
                stage = "negate"
                op = any if r"\lor" in label else all
                hits = {x for x in universe if op((x not in a, x not in b))}
            else:
                assert label.startswith(r"x\in ")
                stage = "membership"
                op = set.union if r"\cup" in label else set.intersection
                hits = op(universe - a, universe - b)
            if hits == wanted:
                assert stage not in cards
                cards[stage] = digit
        return int(cards["translate"] + cards["negate"] + cards["membership"])
    if key == "fd-residue-class":
        first, last, divisor, label = nums
        hits = [x for x in range(first, last + 1) if (x-label) % divisor == 0]
        return max(hits) if "largest" in text else len(hits)
    if key == "fd-partition-blocks":
        lo, hi = nums[:2]
        tally = Counter(x for group in rosters(text) for x in group)
        x = one(k for k in range(lo, hi + 1) if tally[k] != 1)
        assert tally[x] == (0 if "no group" in text else 2)
        return x
    if key == "fd-set-members":
        lo, hi = nums[:2]
        a, b = rosters(text)
        if "in both" in text:
            return sum(a & b)
        if "at least one" in text:
            return sum(a | b)
        if "but not" in text:
            return sum(a - b)
        assert "neither" in text
        return sum(set(range(lo, hi+1)) - (a | b))
    if key == "fd-ordered-product":
        rows = product(*rosters(text))
        if "sum" in text:
            return sum(sum(p) <= nums[-1] for p in rows)
        return sum(a < b for a, b in rows)
    if key in ("fd-venn-regions", "fd-venn-bound"):
        n, a, b = nums[:3]
        # Enumerate all admissible integer partitions into four regions.
        legal = {}
        for overlap in range(n + 1):
            only_a, only_b = a - overlap, b - overlap
            outside = n - only_a - only_b - overlap
            if min(only_a, only_b, outside) >= 0:
                legal[overlap] = outside
        if key == "fd-venn-bound":
            venn(public, {"ab": None}, n, [a, b])
            return max(legal) if "largest" in text else min(legal)
        given = nums[3]
        if "How many are outside" in text:
            venn(public, {"ab": given, "none": None}, n, [a, b])
            return legal[given]
        venn(public, {"ab": None, "none": given}, n, [a, b])
        return one(k for k, v in legal.items() if v == given)
    if key == "fd-demorgan-proof":
        a, b, ab, none = nums
        venn(public, {"a": a, "b": b, "ab": ab, "none": none})
        regions = {(True, False): a, (False, True): b,
                   (True, True): ab, (False, False): none}
        count = 0
        for (x, y), size in regions.items():
            if "intersection" in text:
                agrees = (not (x and y)) == (not x and not y)
            else:
                agrees = (not (x or y)) == (not x or not y)
            if not agrees:
                count += size
        return count
    if key == "fd-equivalence-proof":
        d, v, m, *rest = nums
        assert d == v
        # Set the middle variable to zero to get concrete witnesses.
        x, y = v * m, 0
        if "chains" in text:
            step, times, last = rest
            assert step == d == last
            z = y - step * times
            return (x - z) // last
        assert one(rest) == d
        return (y - x) // d
    if key == "fd-event-members":
        first, last, divisor, cut = nums
        multiples = set(range(divisor, last + 1, divisor))
        above = set(range(cut + 1, last + 1))
        union = multiples | above
        event = union if " or greater" in text else set(range(first, last+1)) - union
        return int("".join(map(str, sorted(event))))
    if key == "fd-paired-events":
        deck = nums[:3]
        first, second = nums[-2:]
        diagram = one(public["figure"]["scene"]["elements"])
        assert diagram["type"] == "table" and diagram["columns"] == ["First", "Second"]
        visible = [(int(i), int(a), int(b))
                   for i, a, b in re.findall(r"\[(\d)\] \((\d+),\s*(\d+)\)", text)]
        assert visible == [(int(row["label"]), *row["cells"]) for row in diagram["rows"]]
        labels = {(a, b): i for i, a, b in visible}
        space = set(permutations(deck, 2))
        assert len(visible) == len(space) == len(set(labels.values())) == 6
        assert set(labels) == space
        either = {(first, x) for x in deck if x != first} | {
            (x, second) for x in deck if x != second
        }
        event = space - either if "neither condition" in text else either
        return int("".join(map(str, sorted(labels[pair] for pair in event))))
    if key == "fd-branch-count":
        a, b, c, d = nums
        return sum(1 for m, n in [(a, b), (c, d)] for _ in product(range(m), range(n)))
    if key == "fd-code-probability":
        start, end, cut, limit = nums
        digits = range(start, end + 1)
        combine = any if " or the second" in text else all
        hits = sum(combine((x < cut, y >= limit)) for x, y in product(digits, repeat=2))
        assert len(digits)**2 == 100
        return hits
    if key == "fd-order-choice":
        n, k = nums
        if "team" in text:
            return math.comb(n, k)
        return math.perm(n, k)
    raise ValueError(key)


def review_problem(problem):
    if solve(problem["public"]) != Fraction(problem["answer"]):
        raise ValueError(problem["public"]["prompt"])
