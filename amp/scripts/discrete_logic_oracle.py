"""Check logic tasks from the printed premises, without the private solution."""

import itertools
import re

SUPPORTED = frozenset(
    "fd-" + name
    for name in [
        "translate-logic",
        "policy-logic",
        "separating-value",
        "alarm-inference",
        "truth-table",
        "conditional-forms",
        "negate-all",
        "logic-gates",
        "equivalent-logic",
        "argument-test",
        "proof-vocabulary",
        "induction-step",
        "assemble-proof",
        "proof-repair",
        "inference-chain",
        "tautology",
        "counterexample",
    ]
)


def cards(text):
    pieces = re.split(r"\[(\d)\] ", text)
    return {
        label.split(". ")[0].strip(" ·."): int(digit)
        for digit, label in zip(pieces[1::2], pieces[2::2])
    }


def number(digits):
    return int("".join(map(str, digits)) or "0")


def evaluate(expression, values):
    """Evaluate a printed expression by its outermost logical connective."""
    expr = expression.strip()
    level = 0
    for i, char in enumerate(expr):
        if char == "(":
            level += 1
        if char == ")":
            level -= 1
        if level == 0:
            for symbol, op in (
                (r" \lor ", any),
                (r" \land ", all),
                (r" \to ", lambda pair: pair[0] <= pair[1]),
            ):
                if expr.startswith(symbol, i):
                    return op(
                        [
                            evaluate(expr[:i], values),
                            evaluate(expr[i + len(symbol) :], values),
                        ]
                    )
    if expr.startswith(r"\neg"):
        return not evaluate(expr[4:], values)
    if expr.startswith("(") and expr.endswith(")"):
        return evaluate(expr[1:-1], values)
    return values[expr]


def table(tid, text, bank):
    def match(values):
        if tid == "fd-truth-table":
            expr = text.split("Where is ")[1].split(" true?")[0]
            return evaluate(expr, values)
        if tid == "fd-equivalent-logic":
            expressions = (
                text.split("Where do ")[1].split(" disagree?")[0].split(" and ")
            )
            return len({evaluate(s, values) for s in expressions}) > 1
        a, b, c = re.search(
            r"Given (.*?) and (.*?), which rows .*? falsify (.*?)\?", text
        ).groups()
        return all(evaluate(s, values) for s in (a, b)) and not evaluate(c, values)

    return number(
        sorted(
            bank[row]
            for row in ("FF", "FT", "TF", "TT")
            if match(dict(zip("PQ", (x == "T" for x in row))))
        )
    )


def solve(p):
    tid = p["templateId"]
    text = p["prompt"].replace("$", "")
    bank = cards(text)
    numbers = list(map(int, re.findall(r"\d+", text)))
    if tid in {"fd-truth-table", "fd-equivalent-logic", "fd-argument-test"}:
        return table(tid, text, bank)
    if tid == "fd-policy-logic":
        rows = [
            dict(zip("BSP", bits))
            for bits in itertools.product([False, True], repeat=3)
        ]

        def allowed(row):
            qualified = (all if "sign in and" in text else any)((row["S"], row["P"]))
            return (
                (not row["B"] or qualified)
                if "only if" in text
                else (not qualified or row["B"])
            )

        valid = tuple(map(allowed, rows))
        signatures = {
            tuple(evaluate(formula, row) for row in rows): digit
            for formula, digit in bank.items()
        }
        return number([signatures[valid], signatures[tuple(not ok for ok in valid)]])
    if tid == "fd-separating-value":
        lo, hi, a, b = numbers
        for n in range(lo, hi + 1):
            p, q = n % a == 0, n % b == 0
            if "exclusive OR" in text:
                outputs = (p or q, p ^ q)
            else:
                outputs = (not p or q, not q or p)
            if outputs[0] != outputs[1]:
                return n
        raise ValueError("No counterexample in range")
    if tid == "fd-alarm-inference":
        lo, hi, threshold = numbers

        def possible(value, sounds):
            triggered = value <= threshold if "at most" in text else value >= threshold
            return not triggered or sounds

        return sum(
            possible(a, False) and possible(b, True)
            for a, b in itertools.product(range(lo, hi + 1), repeat=2)
        )
    if tid == "fd-translate-logic":
        meanings = {
            "both P and Q": r"P \land Q",
            "at least one of P and Q": r"P \lor Q",
            "if P, then Q": r"P \to Q",
            "P exactly when Q": r"P \leftrightarrow Q",
            "P and not Q": r"P \land \neg Q",
            "neither P nor Q": r"\neg(P \lor Q)",
            "if Q, then P": r"Q \to P",
        }
        meanings.update({v: k for k, v in meanings.items()})
        items = (
            text.split("expressions to a card. ")[1].split(". Cards")[0].split(" / ")
        )
        return number(bank[meanings[item]] for item in items)
    if tid == "fd-conditional-forms":
        lhs, rhs = text.split("Start with ")[1].split(". Cards")[0].split(r" \to ")

        def opposite(atom):
            return atom[-1] if atom.startswith(r"\neg") else r"\neg " + atom

        def lookup(x, y):
            return bank[x + r" \to " + y]

        return number(
            [
                lookup(rhs, lhs),
                lookup(opposite(lhs), opposite(rhs)),
                lookup(opposite(rhs), opposite(lhs)),
            ]
        )
    if tid in {"fd-negate-all", "fd-logic-gates"}:
        if tid == "fd-negate-all":
            n, common, left, right = numbers
            misses = (
                (lambda a, b: a != b)
                if "only if" in text
                else (lambda a, b: a and not b)
            )
        else:
            n, left, right, common = numbers
            misses = (
                (lambda a, b: not (a or b)) if "NOR" in text else (lambda a, b: a ^ b)
            )
        # Assign distinct people or readings to the left and right groups.
        a = set(range(left))
        b = set(range(left - common, left - common + right))
        assert len(a & b) == common and max(a | b) < n
        return sum(misses(i in a, i in b) for i in range(n))
    if tid == "fd-proof-vocabulary":

        def role(item):
            for signal, name in (
                ("without", "undefined term"),
                ("accepted", "axiom"),
                ("taken as given", "axiom"),
                ("established", "theorem"),
                ("after it has", "theorem"),
                ("argument", "proof"),
                ("chain", "proof"),
                ("predicting", "inductive reasoning"),
                ("guessing", "inductive reasoning"),
                ("applying", "deductive reasoning"),
                ("using", "deductive reasoning"),
            ):
                if signal in item:
                    return bank[name]
            raise ValueError(item)

        return number(
            role(item)
            for item in text.split("phrase. ")[1].split(". Use")[0].split(" / ")
        )
    if tid == "fd-induction-step":
        term = text.split("Term i is ")[1].split(".")[0]
        scale = int(re.match(r"\d+", term).group())

        def total(n):
            return sum(
                scale * (2 * i - 1 if "(" in term else i) for i in range(1, n + 1)
            )

        a, c = re.search(r"(\d+)k\^2\+bk\+(\d+)", text).groups()
        # Evaluate the actual sum at k = 1, then test the resulting polynomial.
        b = total(2) - int(a) - int(c)
        assert all(total(k + 1) == int(a) * k * k + b * k + int(c) for k in range(2, 7))
        return b
    if tid == "fd-assemble-proof":
        direct = "arbitrary" in text
        order = (
            ["Take", "Write", "Then", "Since"]
            if direct
            else ["Suppose", "Then", "Thus", "This"]
        )
        steps = {s.split()[0]: d for s, d in bank.items()}
        if direct:
            factor, multiplier = numbers[:2]
            assert f"{multiplier}x={factor}({multiplier}m)" in text
        else:
            a, b = numbers[:2]
            assert 0 < b < a and f"{a}n+{b}={a}m" in text
            assert rf"\tfrac{{{b}}}{{{a}}}" in text
        return number(steps[step] for step in order)
    if tid == "fd-proof-repair":
        boxes, target, faulty, repeated = numbers
        assert target == repeated == faulty + 1
        # The most even allocation minimizes the largest group. Simulate
        # distributing one more card each turn until reaching the target.
        sizes = [0] * boxes
        while max(sizes) < target:
            sizes[sizes.index(min(sizes))] += 1
        return sum(sizes) - int("largest possible" in text)
    if tid == "fd-inference-chain":
        inner, middle, outer = re.search(
            r"circle (.) is entirely inside (.), which is entirely inside (.)\.", text
        ).groups()

        # Model the four possible regions. Verify each rule on all of them.
        def membership(region, clause):
            end = {inner: 1, middle: 2, outer: 3}[clause[-1]]
            return (region < end) != ("outside" in clause)

        fact = text.split(". ")[1]
        regions = range(4)
        rules = []
        for label, digit in bank.items():
            if label.startswith("If "):
                condition, consequence = (
                    label[3:].replace("y is ", "x is ").split(", then ")
                )
                if condition == fact and all(
                    not membership(i, condition) or membership(i, consequence)
                    for i in regions
                ):
                    rules.append((digit, bank[consequence]))
        assert len(rules) == 1
        return number(rules[0])
    if tid == "fd-tautology":
        truth = {}
        for formula, digit in bank.items():
            outputs = {
                evaluate(formula, dict(zip("PQ", row)))
                for row in itertools.product([False, True], repeat=2)
            }
            if len(outputs) == 1:
                truth[outputs.pop()] = digit
        return number([truth[True], truth[False]])
    if tid == "fd-counterexample":
        lo, hi, divisor, *conditions, result = numbers
        return next(
            n
            for n in range(lo, hi + 1)
            if n % divisor == 0
            and all(n * n % c == 0 for c in conditions)
            and n % result
        )
    raise ValueError(tid)
