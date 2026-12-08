"""Read solid geometry, occlusion order and coordinates, without the private model."""
import re

SUPPORTED = frozenset({"shape-positions"})
CHOICE_REVIEW = SUPPORTED
REVIEW_RETURNS_ANSWER = True


def shape(elements):
    ids = {e.get("id", "") for e in elements}
    if any(i.endswith("f1") for i in ids):
        return "cube"
    if any(i.endswith("o") for i in ids):
        return "sphere"
    if any(i.endswith("t") for i in ids):
        return "cylinder"
    if any(i.endswith("s") for i in ids):
        return "cone"
    if any(e["type"] == "circle" for e in elements):
        return "circle"
    n = len(next(e for e in elements if e["type"] == "polygon")["points"])
    return {3: "triangle", 4: "square"}[n]


def bounds(elements):
    points = []
    for e in elements:
        if e["type"] in ("polygon", "polyline"):
            points.extend(e["points"])
        elif e["type"] == "segment":
            points.extend([e["from"], e["to"]])
        elif e["type"] == "circle":
            x, y = e["center"]
            points.extend([(x - e["r"], y - e["r"]), (x + e["r"], y + e["r"])])
    return (min(p[0] for p in points), max(p[0] for p in points),
            min(p[1] for p in points), max(p[1] for p in points))


def solve(public):
    els = public["figure"]["scene"]["elements"]
    prompt = public["prompt"]
    options = public["response"]["options"]
    assert len(options) == len({o["label"] for o in options}) == 4
    if "Choose its letter" in prompt:
        groups = [[e for e in els if re.fullmatch(rf"c{i}(?!box|tag).+", e.get("id", ""))] for i in range(4)]
        objects = {
            "sphere": ["ball", "orange", "globe"],
            "cube": ["number cube", "ice cube", "toy block"],
            "cylinder": ["soup can", "drum", "candle"],
            "cone": ["party hat", "traffic cone", "ice cream cone"],
        }
        wanted = next(k for k, nouns in objects.items() if any(n in prompt.lower() for n in nouns))
        names = [shape(g) for g in groups]
        assert names.count(wanted) == 1
        label = "ABCD"[names.index(wanted)]
    else:
        groups = [[e for e in els if e.get("id", "").startswith(f"s{i}-")] for i in range(3)]
        groups = [g for g in groups if g]
        names = [shape(g) for g in groups]
        boxes = [bounds(g) for g in groups]
        assert len(set(names)) == len(names)
        mask = next((i for i, e in enumerate(els) if e.get("id") == "front-mask"), None)

        def relation(a, b):
            ba, bb = boxes[a], boxes[b]
            if mask is not None and set((a, b)) == {0, 1}:
                front = next(i for i, e in enumerate(els) if e in groups[a]) > mask
                return "in front of" if front else "behind"
            if ba[0] < bb[1] and bb[0] < ba[1]:
                if ba[2] > bb[2] + 0.1:
                    return "above"
                if bb[2] > ba[2] + 0.1:
                    return "below"
            return "beside"

        if mask is not None:
            front, rear = boxes[0], boxes[1]
            assert (rear[1] - front[1]) / (rear[1] - rear[0]) >= 0.55 - 0.0002
        if prompt.startswith("Where"):
            asked = names.index(re.search(r"Where is the (\w+)", prompt)[1])
            ref = 1 - asked
            pos = relation(asked, ref)
            labels = [o["label"] for o in options]
            if pos == "beside" and f"next to the {names[ref]}" in labels:
                pos = "next to"
            label = f"{pos} the {names[ref]}"
        else:
            match = re.search(r"Which shape is (.+) the (\w+)\?", prompt)
            pos, ref = match[1], names.index(match[2])
            answers = [names[i] for i in range(len(names)) if i != ref and relation(i, ref) == pos]
            assert len(answers) == 1
            if pos == "in front of":
                # A solid standing lower on the page than the rear reference is
                # also nearer to the viewer: a second answer.
                assert all(boxes[i][2] >= boxes[ref][2] - 1e-9 for i in range(len(names))
                           if i != ref and names[i] != answers[0])
            label = answers[0]
    found = [
        o["id"]
        for o in options
        if o["label"] == label or o["label"] == f"${label}$"
    ]
    assert len(found) == 1
    return found[0]


def review_problem(problem):
    answer = solve(problem["public"])
    assert answer == problem["answer"]
    return answer


def self_test():
    assert shape([{"id": "sf1", "type": "polygon"}]) == "cube"
    assert shape([{"id": "so", "type": "circle"}]) == "sphere"
    assert bounds([{"type": "circle", "center": [2, 3], "r": 1}]) == (1, 3, 2, 4)
    return {"fixtures": 3}


if __name__ == "__main__":
    print(self_test())
