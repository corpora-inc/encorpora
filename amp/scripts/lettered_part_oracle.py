"""Independent checks for lettered-part tasks, from the public problem only."""
import json
import re
from fractions import Fraction as F


def require(ok, message):
    if not ok:
        raise AssertionError(message)


def handles(public):
    template = public["templateId"]
    prompt = public["prompt"]
    kind = public["response"]["kind"]
    if template == "prism-volume-edges" and "base area of" in prompt:
        return True
    if template == "ratio-table-missing" and (
        kind == "point-plot" or prompt.startswith("Both recipes use the same concentrate")
    ):
        return True
    if template == "typical-value-choice" and "Which pair of measures fits" in prompt:
        return True
    if template == "rigid-motion-measure-verify" and "Use the scales to measure each angle" in prompt:
        return True
    return False


def median(values):
    ordered = sorted(values)
    count = len(ordered)
    mid = count // 2
    return ordered[mid] if count % 2 else (ordered[mid - 1] + ordered[mid]) / 2


def quartiles(values):
    ordered = sorted(values)
    count = len(ordered)
    lower = ordered[: count // 2]
    upper = ordered[(count + 1) // 2 :]
    return median(lower), median(ordered), median(upper)


def solve_prism(public):
    prompt = public["prompt"]
    base = int(re.search(r"base area of ([\d,]+)", prompt)[1].replace(",", ""))
    volume = re.search(r"volume of ([\d,]+)", prompt)
    height = re.search(r"(?:height of |It is )([\d,]+)", prompt)
    require((volume is None) != (height is None), "Exactly one of volume or height is given")
    if volume:
        given = int(volume[1].replace(",", ""))
        require(given % base == 0 and base > 0, "Height must be a whole number of units")
        answer = given // base
        require(answer != base and answer != given, "Answer repeats a given")
    else:
        given = int(height[1].replace(",", ""))
        answer = base * given
        require(answer != base and answer != given, "Answer repeats a given")
    texts = [
        element["text"]
        for element in public["figure"]["scene"]["elements"]
        if element["type"] == "text"
    ]
    require(any(str(base) in text for text in texts), "Base area is not labeled")
    require(not any(str(answer) == text.split()[0] for text in texts), "Figure shows the answer")
    require(6 <= base <= 120 and answer > 0, "Outside the base-area range")
    return str(answer)


def table_rows(table):
    rows = table["rows"][1:]
    return [(int(row[1]), int(row[2])) for row in rows]


def solve_ratio(public):
    tables = [
        element
        for element in public["figure"]["scene"]["elements"]
        if element["type"] == "lineTable"
    ]
    require(len(tables) == 2, "Two recipe tables")
    recipe_a = table_rows(tables[0])
    recipe_b = table_rows(tables[1])
    require(len(recipe_a) == len(recipe_b) == 2, "Two rows in each recipe")
    points = recipe_a + recipe_b
    require(len(set(points)) == 4, "Four distinct points")
    require(all(1 <= x <= 12 and 1 <= y <= 12 for x, y in points), "Point off the grid")
    rate_a = F(recipe_a[0][1], recipe_a[0][0])
    rate_b = F(recipe_b[0][1], recipe_b[0][0])
    require(rate_a != rate_b, "Recipes must differ")
    require(rate_a == F(recipe_a[1][1], recipe_a[1][0]), "Recipe A is not one ratio")
    require(rate_b == F(recipe_b[1][1], recipe_b[1][0]), "Recipe B is not one ratio")
    if public["response"]["kind"] == "point-plot":
        grid = public["response"]["grid"]
        require(grid["xMin"] <= 0 <= grid["xMax"] and grid["yMin"] <= 0 <= grid["yMax"], "Missing origin")
        require(public["response"]["ordered"] and public["response"]["pointLabels"] == ["A", "B", "C", "D"], "Labels")
        return json.dumps(points, separators=(",", ":"))
    match = re.search(r"per (\d+) cups? of water", public["response"]["options"][0]["label"])
    require(match, "Common water")
    water = int(match[1])
    concentrate_a = rate_a * water
    concentrate_b = rate_b * water
    require(concentrate_a.denominator == 1 and concentrate_b.denominator == 1, "Whole cups")
    require(water <= 24 and concentrate_a <= 24 and concentrate_b <= 24, "Comparison above 24")
    stronger = "A" if concentrate_a > concentrate_b else "B"

    named = []

    def true_statement(label):
        found = re.fullmatch(
            r"Recipe ([AB]), because (\d+) cups? of concentrate per (\d+) cups? of water is (greater|less) than Recipe ([AB])'s (\d+)",
            label,
        )
        require(found, "Unexpected statement")
        winner, own, shared, relation, other, their = (
            found[1], int(found[2]), int(found[3]), found[4], found[5], int(found[6])
        )
        require(shared == water and {winner, other} == {"A", "B"}, "Statement names the recipes")
        # No option may be ruled out by its own arithmetic.
        require((own > their) == (relation == "greater") and own != their, "Statement contradicts itself")
        named.append(winner)
        amounts = {winner: own, other: their}
        return (
            amounts["A"] == concentrate_a
            and amounts["B"] == concentrate_b
            and winner == stronger
            and relation == "greater"
        )

    hits = [option["id"] for option in public["response"]["options"] if true_statement(option["label"])]
    require(len(hits) == 1, "Comparison is ambiguous")
    require(named.count("A") == named.count("B"), "The recipe named gives the key away")
    require(len({option["label"] for option in public["response"]["options"]}) == 4, "Duplicate statements")
    return hits[0]


def solve_summary(public):
    plot = next(
        element
        for element in public["figure"]["scene"]["elements"]
        if element["type"] == "dotPlot"
    )
    values = plot["groups"][0]["values"]
    require(8 <= len(values) <= 12 and all(isinstance(v, int) and 0 <= v <= 20 for v in values), "Data range")
    require(plot["max"] - plot["min"] <= 16, "Too many ticks")
    q1, middle, q3 = quartiles(values)
    mean = F(sum(values), len(values))
    ordered = sorted(values)
    # A value at least four units from every other value sits apart.
    apart = [
        v
        for i, v in enumerate(ordered)
        if all(abs(v - w) >= 4 for j, w in enumerate(ordered) if j != i)
    ]
    require(len(apart) <= 1, "At most one far value")
    far = apart[0] if apart else None
    prompt = public["prompt"]
    resistant = "cannot pull far" in prompt
    every = "use every" in prompt and "how far each one is from the center" in prompt
    require(resistant != every, "The goal must be one purpose")
    # The goal must not name its measure.
    goal = prompt.split("We want", 1)[1]
    require(not re.search(r"median|mean|interquartile|middle half|average", goal, re.I), "Goal names a measure")
    require((far is not None) == (mean != middle), "Shape and center disagree")
    right_pair = "Median and interquartile range" if resistant else "Mean and mean absolute deviation"
    pairs, claims, hits = [], [], []
    for option in public["response"]["options"]:
        found = re.fullmatch(
            r"(Median and interquartile range|Mean and mean absolute deviation|Mean and range|Median and mean absolute deviation), because (?:the value (\d+)|no value) sits far from the other values\.",
            option["label"],
        )
        require(found, "Unexpected option")
        named = None if found[2] is None else int(found[2])
        claim_true = named == far
        pairs.append(found[1])
        claims.append(claim_true)
        if found[1] == right_pair and claim_true:
            hits.append(option["id"])
    require(len(hits) == 1, "Exactly one option has the right pair and a true claim")
    require(sorted(pairs.count(p) for p in set(pairs)) == [2, 2], "Two options per pair")
    require(claims.count(True) == 2, "Two true claims about the plot")
    require(len({option["label"] for option in public["response"]["options"]}) == 4, "Duplicate pairs")
    require(q3 >= q1, "Quartiles")
    return hits[0]


def solve_angle(public):
    protractors = [
        element
        for element in public["figure"]["scene"]["elements"]
        if element["type"] == "protractor"
    ]
    require(len(protractors) == 2, "Two protractors")
    openings = [abs(item["rays"][1] - item["rays"][0]) for item in protractors]
    require(openings[0] == openings[1], "The motion changed the opening")
    degrees = openings[0]
    require(degrees != 90 and 30 <= degrees <= 150 and degrees % 10 == 0, "Angle range")
    for item in protractors:
        require(all(0 <= ray <= 180 for ray in item["rays"]), "Ray off the protractor")
        require(all(ray != degrees for ray in item["rays"]), "A ray reading equals the opening")
    kept = [
        option["id"]
        for bank in public["response"]["banks"]
        for option in bank["options"]
        if option["label"].startswith("The measures stay equal, because the motion moves both rays")
    ]
    upward = [
        option["id"]
        for bank in public["response"]["banks"]
        for option in bank["options"]
        if "only because both rays point upward" in option["label"]
    ]
    require(len(kept) == 1 and len(upward) == 1 and kept[0] != upward[0], "Preservation claims")
    return json.dumps([[str(degrees)], [str(degrees)], kept], separators=(",", ":"))


def solve(public):
    require(handles(public), "Not a lettered-part task")
    template = public["templateId"]
    if template == "prism-volume-edges":
        return solve_prism(public)
    if template == "ratio-table-missing":
        return solve_ratio(public)
    if template == "typical-value-choice":
        return solve_summary(public)
    return solve_angle(public)


def review_problem(problem):
    answer = solve(problem["public"])
    require(answer == problem["answer"], "Incorrect answer")
    response = problem["public"]["response"]
    if response["kind"] == "choice":
        require(
            set(problem.get("choiceFeedback", {}))
            == {option["id"] for option in response["options"]} - {answer},
            "Feedback coverage",
        )
    return answer
