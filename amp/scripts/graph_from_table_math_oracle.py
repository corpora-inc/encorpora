"""Choose the graph of a data set. Data and options are read from the drawings."""
import re

SUPPORTED = frozenset({"graph-from-table", "scaled-graph-from-table"})
CHOICE_REVIEW = SUPPORTED


def require(condition, message):
    if not condition:
        raise ValueError(message)


def text(cell):
    return cell if isinstance(cell, str) else cell["text"]


def data_of(scene):
    """Group names and amounts, and the scale or key when there is one."""
    require(len(scene["elements"]) == 1, "One drawing")
    e = scene["elements"][0]
    if e["type"] == "lineTable":
        return [(text(a), int(text(b))) for a, b in e["rows"][1:]], None
    if e["type"] == "barChart":
        require(all(b["value"] <= e["max"] and (2 * b["value"]) % e["step"] == 0 for b in e["bars"]), "Bars can be read")
        return [(b["label"], b["value"]) for b in e["bars"]], e["step"]
    require(e["type"] == "pictureGraph", "Known graph")
    return [(row["label"], row["count"]) for row in e["rows"]], e["key"]


def solve(public):
    require(public["templateId"] in SUPPORTED, "Wrong family")
    prompt = public["prompt"]
    given, key = data_of(public["figure"]["scene"])
    if prompt.startswith("The picture graph shows"):
        require(int(re.search(r"Each symbol stands for (\d+)", prompt)[1]) == key, "Stated key")
    else:
        require(prompt.startswith("The table shows") and key is None, "A table")
    wanted = "barChart" if "Which bar graph" in prompt else "pictureGraph"
    options = public["response"]["options"]
    require(all(o["scene"]["elements"][0]["type"] == wanted for o in options), "One kind of graph")
    graphs = {o["id"]: data_of(o["scene"]) for o in options}
    if public["templateId"] == "graph-from-table":
        require(all(scale == 1 for _, scale in graphs.values()), "Single units")
        require(len(given) <= 4, "Up to four groups")
    else:
        require(all(scale > 1 for _, scale in graphs.values()), "Scaled")
    hits = [i for i, (rows, _) in graphs.items() if rows == given]
    require(len(hits) == 1, "One graph shows the data")
    return hits[0]


def review_problem(problem):
    expected = solve(problem["public"])
    require(problem["answer"] == expected, f"{problem['answer']} != {expected}")
    # Each description says what its own graph shows.
    for option in problem["public"]["response"]["options"]:
        rows, key = data_of(option["scene"])
        for name, value in rows:
            whole, half = divmod(value, key)
            shown = str(value) if option["label"].startswith("A bar graph") else (
                (f"{whole} and a half symbols" if whole else "half a symbol") if half
                else f"{whole} symbol{'' if whole == 1 else 's'}")
            require(f"{shown} for {name}" in option["label"], f"Description of {name}")


def self_test():
    table = {"elements": [{"type": "lineTable", "rows": [["Pet", "Students"], ["cat", "4"], ["dog", "7"]]}]}
    require(data_of(table) == ([("cat", 4), ("dog", 7)], None), "Table")
