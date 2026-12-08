"""Independent review of similarity-theorem-proof.

Read the public figure, givens, goal and banks. Coordinate geometry checks every
statement (including the three false statements); an independent rule graph
checks the proof's reasons and dependencies. No generator, private claim, key,
hint or explanation is used to construct the expected rule graph. Claims must
match that graph and every valid ordering must be accepted. The algebra used
by the rules is also checked with exact rational lengths in self_test().
"""

import itertools
import json
import math
import re
from fractions import Fraction as F

SUPPORTED = frozenset({"similarity-theorem-proof"})
REVIEW_RETURNS_ANSWER = True


def require(condition, message):
    if not condition:
        raise ValueError(message)


def compact(text):
    return (text.replace("$", "").replace(" ", "")
            .replace("\\left", "").replace("\\right", "")
            .replace("\\,", ""))


def expression(text):
    """Parse the small TeX algebra of segment lengths, without executing it."""
    s = compact(text).replace("\\cdot", "*")
    tokens = re.findall(r"\\frac|[A-Z]{2}|\d+|[+*^(){}]", s)
    require("".join(tokens) == s, f"Unread expression {text!r}")
    pos = 0

    def peek():
        return tokens[pos] if pos < len(tokens) else None

    def take(expected=None):
        nonlocal pos
        value = peek()
        require(value is not None and (expected is None or value == expected), "Malformed expression")
        pos += 1
        return value

    def group():
        take("{")
        value = add()
        take("}")
        return value

    def atom():
        token = take()
        if token == "\\frac":
            value = ("/", group(), group())
        elif token == "(":
            value = add()
            take(")")
        elif token == "{":
            value = add()
            take("}")
        elif token.isdigit():
            value = ("n", int(token))
        else:
            require(re.fullmatch("[A-Z]{2}", token), "Expected a segment")
            value = ("s", "".join(sorted(token)))
        if peek() == "^":
            take("^")
            power = group() if peek() == "{" else ("n", int(take()))
            require(power == ("n", 2), "Only squares occur in these proofs")
            value = ("^", value, 2)
        return value

    def mul():
        value = atom()
        while peek() not in (None, "+", ")", "}"):
            if peek() == "*":
                take("*")
            value = ("*", value, atom())
        return value

    def add():
        value = mul()
        while peek() == "+":
            take("+")
            value = ("+", value, mul())
        return value

    out = add()
    require(pos == len(tokens), "Expression has trailing tokens")
    return out


def evaluate(ast, lengths):
    op = ast[0]
    if op == "s":
        return lengths[ast[1]]
    if op == "n":
        return F(ast[1])
    a = evaluate(ast[1], lengths)
    if op == "^":
        return a ** ast[2]
    b = evaluate(ast[2], lengths)
    return {"+": lambda: a + b, "*": lambda: a * b, "/": lambda: a / b}[op]()


def equation(text):
    sides = compact(text).split("=")
    require(len(sides) == 2, "An equation has two sides")
    return tuple(expression(side) for side in sides)


def read_fact(text):
    text = compact(text)
    parts = text.split("\\text{and}")
    if len(parts) > 1:
        return ("and", tuple(read_fact(part) for part in parts))
    match = re.fullmatch(r"\\overline\{([A-Z]{2})\}\\(parallel|perp)\\overline\{([A-Z]{2})\}", text)
    if match:
        return (match[2], match[1], match[3])
    match = re.fullmatch(r"\\angle([A-Z]{3})\\cong\\angle([A-Z]{3})", text)
    if match:
        return ("angles", match[1], match[2])
    match = re.fullmatch(r"\\triangle([A-Z]{3})\\(sim|cong)\\triangle([A-Z]{3})", text)
    if match:
        return (match[2], match[1], match[3])
    match = re.fullmatch(r"\\angle([A-Z]{3})=90\^\\circ", text)
    if match:
        return ("right", match[1])
    return ("eq", *equation(text))


def close(a, b):
    return abs(a - b) < 1e-8 * max(1, abs(a), abs(b))


class Proof:
    def __init__(self, public):
        require(public["templateId"] in SUPPORTED, "Unsupported template")
        self.public = public
        self.response = response = public["response"]
        require(response["kind"] == "structured-work" and response["layout"] == "proof", "Proof response")
        require(len(response["rows"]) == 6, "Exactly six proof rows")
        require(response["mode"] in ("build", "fill", "order"), "Known proof mode")
        require(public["figure"]["kind"] == "scene", "Labeled scene")
        self.elements = public["figure"]["scene"]["elements"]
        # These are public point labels at the actual vertices, not grading IDs.
        labels = {e["id"][1:]: e for e in self.elements
                  if e["type"] == "text" and re.fullmatch("n[A-E]", e["id"])}
        require(set(labels) in (set("ABCD"), set("ABCDE")), "Triangle vertex labels")
        self.names = {e["text"]: role for role, e in labels.items()}
        require(len(self.names) == len(labels), "Vertex names are distinct")
        self.points = {role: tuple(F(str(v)).limit_denominator(10 ** 6) for v in e["at"])
                       for role, e in labels.items()}
        self.lengths = {"".join(sorted((a, b))): math.sqrt(self.length2(a + b))
                        for a, b in itertools.combinations(self.points, 2)}
        match = re.search(r"Given: (.+)\. Prove: (.+)\. (?:Build|The)", public["prompt"])
        require(match, "Prompt has givens and goal")
        require(response["goal"] == match[2], "Goal agrees with prompt")
        self.givens = [read_fact(self.rename(s)) for s in match[1].split(" and ")]
        self.goal_fact = read_fact(self.rename(match[2]))
        self.config = "pythagorean" if "E" not in self.points else "converse" if self.goal_fact[0] == "parallel" else "side-splitter"
        self.check_geometry()
        banks = {b["id"]: b["options"] for b in response["banks"]}
        require(set(banks) == {"statements", "reasons"}, "Two proof banks")
        require(len(banks["statements"]) == len(banks["reasons"]) == 9, "Nine options per bank")
        for bank in banks.values():
            require(len({o["id"] for o in bank}) == len(bank), "Distinct option IDs")
            require(len({o["label"] for o in bank}) == len(bank), "Distinct option labels")
        self.facts = {o["id"]: read_fact(self.rename(o["label"])) for o in banks["statements"]}
        self.reasons = {o["id"]: self.rename_math(o["label"]) for o in banks["reasons"]}
        require(len(set(self.facts.values())) == 9, "Statements have distinct mathematical forms")
        goals = [sid for sid, fact in self.facts.items() if fact == self.goal_fact]
        require(len(goals) == 1, "Exactly one statement is the requested goal")
        self.goal = goals[0]
        self.true_ids = {sid for sid, fact in self.facts.items() if self.true(fact)}
        require(len(self.true_ids) == 6, "Exactly six true statements and three false distractors")
        self.claims = self.derive_claims()
        require(set(self.claims) == self.true_ids, "Every true statement belongs to the proof")
        self.closure = self.compute_closure()
        require(self.goal in self.closure and self.closure == self.true_ids, "All six true statements are provable")

    def rename(self, text):
        return re.sub("[A-Z]", lambda m: self.names.get(m[0], m[0]), text)

    def rename_math(self, text):
        return re.sub(r"\$([^$]+)\$", lambda m: "$" + self.rename(m[1]) + "$", text)

    def vector(self, a, b):
        return tuple(y - x for x, y in zip(self.points[a], self.points[b]))

    def length2(self, side):
        return sum(x * x for x in self.vector(*side))

    def dot(self, a, b):
        return sum(x * y for x, y in zip(a, b))

    def cross(self, a, b):
        return a[0] * b[1] - a[1] * b[0]

    def angle_parts(self, angle):
        a, v, b = angle
        u, w = self.vector(v, a), self.vector(v, b)
        return self.dot(u, w), self.dot(u, u) * self.dot(w, w)

    def equal_angles(self, a, b):
        d, n = self.angle_parts(a)
        e, m = self.angle_parts(b)
        return d * e >= 0 and d * d * m == e * e * n

    def true(self, fact):
        kind = fact[0]
        if kind == "and":
            return all(self.true(part) for part in fact[1])
        if kind in ("parallel", "perp"):
            a, b = self.vector(*fact[1]), self.vector(*fact[2])
            return (self.cross(a, b) if kind == "parallel" else self.dot(a, b)) == 0
        if kind == "angles":
            return self.equal_angles(fact[1], fact[2])
        if kind == "right":
            return self.angle_parts(fact[1])[0] == 0
        if kind in ("sim", "cong"):
            a, b = fact[1:]
            edges = [(self.length2(a[i] + a[(i + 1) % 3]), self.length2(b[i] + b[(i + 1) % 3])) for i in range(3)]
            if kind == "cong":
                return all(x == y for x, y in edges)
            x, y = edges[0]
            return all(u * y == v * x for u, v in edges)
        if kind == "eq":
            return close(evaluate(fact[1], self.lengths), evaluate(fact[2], self.lengths))
        raise ValueError(f"Unknown fact {fact}")

    def between(self, a, p, b):
        ap, pb = self.vector(a, p), self.vector(p, b)
        return self.cross(ap, pb) == 0 and self.dot(ap, pb) > 0

    def check_geometry(self):
        require(self.cross(self.vector("A", "B"), self.vector("A", "C")) != 0, "Nondegenerate triangle")
        require(self.between("A", "D", "B"), "D lies inside AB")
        require(all(self.true(given) for given in self.givens), "Every given is true in the figure")
        parallel_marks = [e for e in self.elements if e["id"].startswith("p")]
        right_marks = [e for e in self.elements if e["id"].startswith("r")]
        if self.config == "pythagorean":
            require(set(self.givens) == {("right", "ACB"), ("perp", "CD", "AB")}, "Right triangle and altitude are given")
            require(len(right_marks) == 2 and not parallel_marks, "Mark both right angles")
            require({e["id"] for e in right_marks} == {"rACB", "rADC"}, "Right-angle marks identify C and D")
            for mark in right_marks:
                a, vertex, b = mark["id"][1:]
                require(mark["type"] == "polyline" and len(mark["points"]) == 3, "Three-point right-angle mark")
                center = tuple(float(x) for x in self.points[vertex])
                first, corner, last = mark["points"]
                u = tuple(x - y for x, y in zip(first, center))
                v = tuple(x - y for x, y in zip(last, center))
                require(close(self.cross(u, self.vector(vertex, a)), 0) and self.dot(u, self.vector(vertex, a)) > 0, "Right mark starts on its angle ray")
                require(close(self.cross(v, self.vector(vertex, b)), 0) and self.dot(v, self.vector(vertex, b)) > 0, "Right mark ends on its other ray")
                require(all(close(z, x + y - c) for x, y, z, c in zip(first, last, corner, center)), "Right mark draws a square corner")
            require(self.length2("AC") != self.length2("BC"), "Small triangles cannot be congruent")
        else:
            require(self.between("A", "E", "C"), "E lies inside AC")
            require(self.true(("parallel", "DE", "BC")), "The geometry matches proportional division")
            require(self.length2("AD") != self.length2("DB"), "Interior segment is not the midsegment")
            require(not right_marks, "No unproved right-angle marks")
            require(bool(parallel_marks) == (self.config == "side-splitter"), "Only the parallel-line given has parallel marks")
            expected_given = read_fact(r"\overline{DE}\parallel\overline{BC}" if self.config == "side-splitter" else r"\frac{AD}{DB}=\frac{AE}{EC}")
            require(self.givens == [expected_given], "The prompt states precisely the theorem hypothesis")

    def derive_claims(self):
        """Reason rules, addressed by mathematical statement rather than bank ID."""
        sid = {fact: key for key, fact in self.facts.items()}
        rid = {label: key for key, label in self.reasons.items()}
        out = {}

        def rule(statement, reason, *premises):
            fact = read_fact(statement)
            require(fact in sid and self.true(fact), f"Missing or false theorem step {statement}")
            require(reason in rid, f"Missing justification {reason}")
            dependencies = frozenset(sid[read_fact(p)] for p in premises)
            out.setdefault(sid[fact], {}).setdefault(rid[reason], set()).add(dependencies)

        parallel = r"\overline{DE}\parallel\overline{BC}"
        parts = r"\frac{AD}{DB}=\frac{AE}{EC}"
        whole = r"\frac{AB}{AD}=\frac{AC}{AE}"
        similar = r"\triangle ADE\sim\triangle ABC"
        angle = r"\angle ADE\cong\angle ABC"
        if self.config == "side-splitter":
            angles = angle + r"\text{ and }\angle AED\cong\angle ACB"
            expanded = r"\frac{AD+DB}{AD}=\frac{AE+EC}{AE}"
            rule(parallel, "Given")
            rule(angles, "Corresponding angles of parallel lines are congruent", parallel)
            rule(similar, "AA: two pairs of congruent angles make triangles similar", angles)
            rule(whole, "Corresponding sides of similar triangles are proportional", similar)
            rule(expanded, "Segment addition: $AB=AD+DB$ and $AC=AE+EC$", whole)
            rule(parts, "Split each fraction, subtract 1 from each side, and take reciprocals", expanded)
            unused = {"Alternate interior angles of parallel lines are congruent", "SAS similarity", "If corresponding angles are congruent, then the lines are parallel"}
        elif self.config == "converse":
            shared = r"\angle DAE\cong\angle BAC"
            rule(parts, "Given")
            rule(whole, "Take reciprocals, add 1 to each side, and use segment addition", parts)
            rule(shared, "Reflexive property of congruence")
            rule(similar, "SAS similarity: two pairs of sides are proportional and the included angles are congruent", whole, shared)
            rule(angle, "Corresponding angles of similar triangles are congruent", similar)
            rule(parallel, "If corresponding angles are congruent, then the lines are parallel", angle)
            unused = {"AA: two pairs of congruent angles make triangles similar", "Corresponding angles of parallel lines are congruent", "Midsegment theorem"}
        else:
            left = r"\triangle ACD\sim\triangle ABC"
            right = r"\triangle CBD\sim\triangle ABC"
            left_square = r"AC^2=AB\cdot AD"
            right_square = r"BC^2=AB\cdot BD"
            added = r"AC^2+BC^2=AB(AD+BD)"
            # Matching ordered sides in these two similarities gives exactly
            # AC/AB=AD/AC and BC/AB=BD/BC. Both denominators are positive.
            require(self.equal_angles("CAD", "CAB") and self.equal_angles("CBD", "ABC"), "The acute angles are shared")
            rule(left, "AA: both triangles have a right angle, and they share $\\angle BAC$")
            rule(right, "AA: both triangles have a right angle, and they share $\\angle ABC$")
            # One generic reason serves both legs, so the bank names no
            # proportion a learner could match by its letters.
            proportional = "Corresponding sides of similar triangles are proportional; cross-multiply"
            rule(left_square, proportional, left)
            rule(right_square, proportional, right)
            rule(added, "Add the two equations and factor out $AB$", left_square, right_square)
            rule("AC^2+BC^2=AB^2", "Segment addition: $AD+BD=AB$", added)
            unused = {"Pythagorean theorem", "SAS similarity", "Base angles of an isosceles triangle are congruent", "Corresponding angles of parallel lines are congruent"}
        require(set(out) == self.true_ids, "The theorem graph contains all and only true statements")
        used_reasons = {reason for reasons in out.values() for reason in reasons}
        require({label for key, label in self.reasons.items() if key not in used_reasons} == unused, "All extra reasons represent the intended unsupported or circular arguments")
        return out

    def compute_closure(self):
        seen = set()
        while True:
            more = {sid for sid, reasons in self.claims.items() if any(p <= seen for sets in reasons.values() for p in sets)}
            if more <= seen:
                return seen
            seen |= more

    def valid(self, lines, claims=None):
        claims = self.claims if claims is None else claims
        if len(lines) != 6 or lines[-1][0] != self.goal:
            return False
        seen = set()
        for sid, rid in lines:
            if sid in seen or not any(p <= seen for p in claims.get(sid, {}).get(rid, set())):
                return False
            seen.add(sid)
        return seen == self.true_ids


def key_lines(problem):
    response = problem["public"]["response"]
    answer = json.loads(problem["answer"])
    rows = response["rows"]
    require(len(answer) == len(rows), "The answer uses every row")
    for row in rows:
        require([f.get("bank") for f in row["fields"]] == ["statements", "reasons"], "Each row chooses a statement and reason")
    if response["mode"] == "order":
        by_id = {r["id"]: tuple(f["given"] for f in r["fields"]) for r in rows}
        require(sorted(answer) == sorted(by_id), "Each shown line is ordered once")
        return [by_id[key] for key in answer]
    lines = []
    for row, cells in zip(rows, answer):
        require(isinstance(cells, list) and len(cells) == 2, "Two answer fields per row")
        line = []
        for field, cell in zip(row["fields"], cells):
            if "given" in field:
                require(cell == "", "The key does not overwrite a given")
            line.append(field.get("given", cell))
        lines.append(tuple(line))
    return lines


def solve(public):
    proof = Proof(public)
    return "provable:" + ",".join(sorted(proof.closure))


def review_problem(problem):
    proof = Proof(problem["public"])
    grading = problem["workGrading"]
    require(grading["mode"] == "proof" and grading["goal"] == proof.goal, "Private grading names the requested goal")
    claims = {sid: {rid: {frozenset(p) for p in sets} for rid, sets in reasons.items()}
              for sid, reasons in grading["claims"].items()}
    require(claims == proof.claims, "Private claims equal independently derived reasons and prerequisites")
    lines = key_lines(problem)
    require(proof.valid(lines), "Key is a valid complete proof")
    if proof.response["mode"] == "order":
        shown = [tuple(f["given"] for f in row["fields"]) for row in proof.response["rows"]]
        require(not proof.valid(shown), "Order mode starts with an invalid ordering")
    elif proof.response["mode"] == "fill":
        require(all("given" in row["fields"][0] for row in proof.response["rows"]), "Fill mode supplies all statements")
        blanks = sum("given" not in row["fields"][1] for row in proof.response["rows"])
        require(blanks == 3, "Fill mode leaves three reasons to choose")
    else:
        require(all("given" not in field for row in proof.response["rows"] for field in row["fields"]), "Build mode leaves all fields open")
    for ordering in itertools.permutations(lines):
        require(proof.valid(ordering) == proof.valid(ordering, claims), "Every valid ordering is accepted and every invalid ordering rejected")
    # Each line has exactly one usable reason at that point in a valid proof.
    # Replacing a statement by any false choice must invalidate the proof.
    for i, (sid, rid) in enumerate(lines):
        fitting = [r for r in proof.reasons if proof.valid(lines[:i] + [(sid, r)] + lines[i + 1:])]
        require(fitting == [rid], "Exactly one reason completes each line")
        for false in set(proof.facts) - proof.true_ids:
            require(not proof.valid(lines[:i] + [(false, rid)] + lines[i + 1:]), "False statement is rejected")
    explained = []
    fact_ids = {fact: sid for sid, fact in proof.facts.items()}
    reason_ids = {text: rid for rid, text in proof.reasons.items()}
    for text in problem["explanation"]:
        match = re.fullmatch(r"(\d+)\. (.+) — (.+)\.", text)
        if not match:
            continue
        require(int(match[1]) == len(explained) + 1, "Explanation lines are numbered in order")
        fact = read_fact(proof.rename(match[2]))
        reason = proof.rename_math(match[3])
        require(fact in fact_ids and reason in reason_ids, "Explanation uses the displayed statement and reason banks")
        explained.append((fact_ids[fact], reason_ids[reason]))
    require(proof.valid(explained), "Worked explanation is a complete valid proof")
    return problem["answer"]


def self_test():
    # Exact independent algebra: neither numeric checks nor a simplified
    # intermediate whole-side ratio can stand in for the theorem conclusion.
    for a, b, c in itertools.product((F(2, 3), F(7, 4), F(11, 5)), repeat=3):
        d = b * c / a
        require(a / b == c / d, "Proportional parts")
        whole = (a + b) / a
        require(whole == (c + d) / c, "Reciprocals, add one, segment addition")
        require(1 / (whole - 1) == a / b, "Split, subtract one, reciprocate")
        require(a / b != c / (c + d), "Part-over-whole distractor differs")
    # Euclid's construction supplies unrelated exact right triangles. The
    # altitude projections yield both leg identities before they are added.
    for m in range(2, 8):
        for n in range(1, m):
            ac, bc, ab = F(m * m - n * n), F(2 * m * n), F(m * m + n * n)
            ad, bd = ac * ac / ab, bc * bc / ab
            require(ad + bd == ab, "The altitude projections partition the hypotenuse")
            require(ac / ab == ad / ac and bc / ab == bd / bc, "The two similarity proportions")
            require(ac * ac + bc * bc == ab * (ad + bd) == ab * ab, "Add and substitute")
            env = {"AC": ac, "BC": bc, "AB": ab, "AD": ad, "BD": bd}
            for relation in (r"AC^2=AB\cdot AD", r"BC^2=AB\cdot BD", "AC^2+BC^2=AB(AD+BD)", "AC^2+BC^2=AB^2"):
                left, right = equation(relation)
                require(evaluate(left, env) == evaluate(right, env), "Parsed equation holds exactly")
            require(ac * ac != ad * bd and ac + bc != ab, "Pythagorean distractors are false")


if __name__ == "__main__":
    self_test()
    print("similarity theorem proof oracle self-test passed")
