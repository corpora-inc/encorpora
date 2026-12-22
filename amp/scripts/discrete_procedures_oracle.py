"""Solve only from the numbers and directions a student receives."""
from itertools import permutations, combinations
import re

SUPPORTED = {"fd-first-fit", "fd-sort-pass", "fd-arc-table", "fd-prim-cut", "fd-tour-gap"}


def solve(public):
    text = public["prompt"].replace("$", "")
    key = public["templateId"]
    if key == "fd-arc-table":
        table = [list(map(int, row.split(", "))) for row in re.findall(r"From [ABC]: ([\d, ]+)", text)]
        index = "ABC".index(text[-2])
        return sum((table if "start at" in text else list(zip(*table)))[index])
    if key == "fd-first-fit":
        capacity, *items = map(int, re.findall(r"\d+", text.split("Place each")[0]))
        boxes = []
        for item in items:
            for box in boxes:
                if sum(box) + item <= capacity:
                    box.append(item)
                    break
            else:
                boxes.append([item])
        lower = (sum(items) + capacity - 1) // capacity
        return len(boxes) - (lower if "more boxes" in text else 0)
    if key == "fd-sort-pass":
        values = list(map(int, re.findall(r"\d+", text)))
        # An entry crosses at most one larger predecessor per pass.
        passes = 2 if "second pass" in text else 1
        return sum(min(passes, sum(y > x for y in values[:i])) for i, x in enumerate(values))
    edges = {frozenset(k): int(c) for k,c in re.findall(r"([ABCD]{2}) (\d+)",text)}
    if key == "fd-prim-cut":
        start = re.search(r"Start at ([ABCD])",text)[1]
        if "second link" in text:
            first = min((pair for pair in edges if start in pair), key=edges.get)
            return min(c for pair,c in edges.items() if len(pair & first) == 1)
        def connected(triple):
            reach = {start}
            for _ in range(3):
                for pair in triple:
                    if reach & pair:
                        reach.update(pair)
            return len(reach) == 4
        return min(sum(edges[k] for k in triple) for triple in combinations(edges,3) if connected(triple))
    assert key == "fd-tour-gap"
    def costs(stops):
        route = ("A", *stops, "A")
        return [edges[frozenset(pair)] for pair in zip(route,route[1:])]
    tours = [costs(p) for p in permutations("BCD")]
    return sum(min(tours)) - (min(map(sum,tours)) if "more does" in text else 0)
