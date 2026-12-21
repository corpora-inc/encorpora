"""Rebuild networks from prompts and check the answer independently."""

import re
from itertools import combinations, product

SUPPORTED = frozenset(
    "fd-" + name
    for name in [
        "link-count",
        "conflict-plan",
        "directed-links",
        "reachable",
        "forest-step",
        "cycle-skip",
        "tree-count",
        "decision-leaves",
        "planar-faces",
        "bipartite",
        "circuit",
        "color-ring",
        "critical-join",
        "route-via",
    ]
)


def component(edges, start):
    seen = {start}
    for _ in range(len(edges)):
        for edge in edges:
            if seen.intersection(edge):
                seen.update(edge)
    return seen


def minimum_tree(costs):
    """Exhaust every edge set of tree size. No greedy choices are assumed."""
    vertices = set("".join(costs))
    return min(
        (sum(costs[e] for e in selection), frozenset(selection))
        for selection in combinations(costs, len(vertices) - 1)
        if component(selection, selection[0][0]) == vertices
    )


def colorable(length, hub, palette):
    # Fix the center color, then propagate all allowed choices round the ring.
    colors = set(range(int(hub), palette))
    if not colors:
        return False
    first = min(colors)
    last = {first}
    for _ in range(1, length):
        last = {b for a in last for b in colors if a != b}
    return any(c != first for c in last)


def solve(p):
    tid = p["templateId"]
    text = p["prompt"].replace("$", "")
    numbers = list(map(int, re.findall(r"\d+", text)))
    if tid in {"fd-link-count", "fd-conflict-plan"}:
        names = re.findall(r"\b[A-H]\b", text)[:6]
        edges = re.findall(r"\b[A-H]{2}\b", text)
        assert len(set(names)) == 6 and len(edges) == len(set(map(frozenset, edges)))
        if tid == "fd-link-count":
            v = re.search(r"link to ([A-H])\?", text)[1]
            neighbors = {x for pair in edges if v in pair for x in pair if x != v}
            return len(set(names) - neighbors - {v}) if "no direct" in text else len(neighbors)
        assert len(edges) == numbers[0]
        for slots in range(1, 7):
            for assignment in product(range(slots), repeat=6):
                colors = dict(zip(names,assignment))
                if all(colors[u] != colors[v] for u,v in edges):
                    return 5-slots if "unused" in text else slots
        raise ValueError(text)
    if tid == "fd-directed-links":
        edges = re.findall(r"([A-H])(?:\\to\s*|→)([A-H])", text)
        assert len(edges) == numbers[0]
        target = re.search(r"at ([A-H])\?", text)[1]
        return sum(edge[int("end at" in text)] == target for edge in edges)
    if tid == "fd-reachable":
        vertices = set(re.findall(r"\b[A-H]\b", text.split("The only")[0]))
        edges = re.findall(r"\b[A-H]{2}\b", text)
        start = re.search(r"Starting at ([A-H]),", text)[1]
        assert len(vertices) == numbers[0] and set("".join(edges)) <= vertices
        group = component(edges, start)
        return len(vertices - group if "cannot" in text else group)
    if tid in {"fd-cycle-skip", "fd-forest-step"}:
        parsed = re.findall(r"([A-H]{2})\s*=\s*(\d+)", text)
        costs = {edge: int(weight) for edge, weight in parsed}
        expected = 9 if tid == "fd-forest-step" else 5
        assert len(costs) == expected and len(set(costs.values())) == expected
        fixed = set(list(costs)[:2])
        _, tree = minimum_tree(costs)
        assert fixed < tree and len(tree) == (5 if expected == 9 else 3)
        if tid == "fd-forest-step":
            if "second additional" in text:
                return sorted(costs[e] for e in tree - fixed)[1]
            return min(costs[e] for e in costs if e not in tree)
        if "accept" in text:
            return costs[next(iter(tree - fixed))]
        return min(costs[e] for e in costs if e not in tree)
    if tid == "fd-tree-count":
        a, b = numbers
        # Any two removals must leave a connected network. The bridge
        # cannot be removed. With a mandatory edge, reserve edge 0 for it.
        return sum(
            i < a <= j
            for i, j in combinations(range(int("must stay" in text), a + b), 2)
        )
    if tid == "fd-decision-leaves":
        depth, extra = numbers
        # Each question node is a unique proper prefix of an answer sequence.
        paths = list(product((0, 1), repeat=depth))
        leaves = paths[extra:] + [p + (bit,) for p in paths[:extra] for bit in (0, 1)]
        if "question nodes" in text:
            return len({leaf[:n] for leaf in leaves for n in range(len(leaf))})
        return len(leaves)
    if tid == "fd-planar-faces":
        vertices, given = numbers
        if "How many roads" in text:
            return vertices + (given + 1) - 2
        return (2 + given - vertices) - 1
    if tid == "fd-bipartite":
        students, projects, present = numbers
        pairs = set(product(range(students), range(projects)))
        return len(pairs) - (present if "more links" in text else 0)
    if tid == "fd-circuit":
        (n,) = numbers
        if re.search(r"every (?:link|trail) exactly once", text):
            assert n % 2 == 1
            return sum(1 for _ in combinations(range(n), 2))
        assert "visit each stop exactly once" in text
        return len(set(range(n)))
    if tid == "fd-color-ring":
        (n,) = numbers
        hub = "central region" in text or "extra committee" in text
        return next(k for k in range(1, 5) if colorable(n, hub, k))
    if tid == "fd-critical-join":
        start_a, duration_a, start_b, duration_b, delay, final = numbers
        t = 0
        while t - start_a - delay < duration_a or t - start_b < duration_b:
            t += 1
        return t + (final if "test end" in text else 0)
    if tid == "fd-route-via":
        x, y, a, b, c = numbers
        shorter, longer = sorted([x + y, a + b + c])
        return longer - shorter if "apart" in text else shorter
    raise ValueError(tid)


def self_test():
    # Oak (O), Hill (H), Mill (M) and Lake (L).
    costs = {"OM": 2, "OH": 3, "HL": 4, "OL": 5, "ML": 7}
    expected = frozenset({"OM", "OH", "HL"})
    assert minimum_tree(costs) == (9, expected)
    assert minimum_tree({**costs, "OM": 6}) == (13, expected)
    assert len(component(["OH", "HL", "OL"], "O")) == 3
    assert not colorable(5, True, 3) and colorable(5, True, 4)
    return True
