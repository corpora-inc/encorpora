"""Solve from the learner's numbers, cash transfers and stated question."""

import re
from decimal import Decimal
from fractions import Fraction
from itertools import accumulate
from statistics import mean

SUPPORTED = frozenset(
    "fa-" + name for name in """
    earnings deduction cash-flow budget-limit claim policy-choice
    amortization deferred borrowing-rate refinance
    closing-costs debt-limit equity balloon own-or-rent mortgage-points
    continuous deposit-series price-index exchange
    investment-return yield portfolio claims
    match tax-timing drawdown retirement-goal
    """.split()
)


def solve(public):
    key = public["templateId"]
    if public["response"]["kind"] != "number" or key not in SUPPORTED:
        raise ValueError(key)
    text = public["prompt"]
    numbers = [Fraction(n) for n in re.findall(r"\d+(?:\.\d+)?", text)]
    if key == "fa-earnings":
        hours, wage, base, rate, *sale = numbers
        if sale:
            return base + sale[0] * rate / 100 - wage * hours
        return (wage * hours - base) / (rate / 100)
    if key == "fa-deduction":
        gross, standard, a, b, boundary, low, high = numbers
        taxable = min(gross - standard, gross - a - b)
        upper = max(0, taxable - boundary)
        if "upper bracket" in text:
            return upper
        return (low * (taxable - upper) + high * upper) / 100
    if key == "fa-cash-flow":
        floor, bill, income, expense, pay = numbers
        path = list(accumulate([-bill, income, -expense, pay], initial=0))
        start = max(floor - x for x in path)
        return start + path[-1] if "at the end" in text else start
    if key == "fa-budget-limit":
        pay, rate, bills, price = numbers
        n, cash = divmod(pay * (100 - rate) / 100 - bills, price)
        return cash if "unassigned" in text else n
    if key == "fa-claim":
        premium, bill, deductible, rate = numbers
        paid = max(0, bill - deductible) * (100 - rate) / 100
        return paid if "does the insurer" in text else premium + bill - paid
    if key == "fa-policy-choice":
        basic, high, plus, low, *repair = numbers
        def gap(loss):
            return basic + min(high, loss) - plus - min(low, loss)
        if repair:
            return gap(repair[0])
        # Scan the interval where the difference is changing.
        return next(x for x in range(int(low), int(high) + 1) if gap(x) == 0)
    if key == "fa-amortization":
        start, rate, payment = numbers
        factor = 1 + rate / 100
        end = start * factor ** 2 - payment * (1 + factor)
        return start * factor - payment - end if "reduces principal" in text else end
    if key == "fa-deferred":
        start, rate = numbers
        balance = start
        for _ in range(2):
            balance += balance * rate / 100
        if "more is owed" in text:
            return balance - start * (1 + rate / 50)
        return balance
    if key == "fa-borrowing-rate":
        face, fee, interest = numbers
        ratio = (face + interest) / (face - fee)
        return 100 * (ratio - 1) if "APR" in text else fee + interest
    if key == "fa-refinance":
        months, old, fee, new_months, new = numbers
        assert months == new_months
        if "strictly lower" in text:
            return next(n for n in range(1, int(months) + 1) if n * old > fee + n * new)
        return old * months - (fee + new * months)
    if key == "fa-closing-costs":
        price, down, rate, points, unit, fixed = numbers
        costs = fixed + (price - down) * (rate + points * unit) / 100
        return costs if "fees alone" in text else costs + down
    if key == "fa-debt-limit":
        income, housing, debt, amount = numbers
        room = income * debt / 100 - amount
        if "what is the largest housing" in text:
            return min(room, income * housing / 100)
        return room
    if key == "fa-equity":
        value, first, second = numbers
        equity = value - first - second
        return 100 * (1 - equity / value) if "percentage" in text else equity
    if key == "fa-balloon":
        principal, rate, n, final = numbers
        balloon = principal * (1 + final / 100)
        if "total interest" in text:
            payments = [principal * rate / 100] * int(n) + [balloon]
            return sum(payments) - principal
        return balloon
    if key == "fa-own-or-rent":
        rent, price, cost, sale, *term = numbers
        if term:
            return rent * term[0] - (price + term[0] * cost - sale)
        return next(n for n in range(1, 1000) if rent * n + sale == price + cost * n)
    if key == "fa-mortgage-points":
        loan, n, high, low, pts, unit = numbers
        charged = low * n + loan * pts * unit / 100
        return charged if "total of payments" in text else high * n - charged
    if key == "fa-continuous":
        rate, term, factor, amount = numbers
        rounded = (Decimal(int(rate * term)) / 100).exp().quantize(Decimal(".0001"))
        assert Fraction(rounded) == factor
        return amount * factor if "future balance" in text else amount / factor
    if key == "fa-deposit-series":
        deposit, rate = numbers
        balance = Fraction(0)
        for _ in range(3):
            balance += balance * rate / 100 + deposit
        return balance - 3 * deposit if "How much interest" in text else balance
    if key == "fa-price-index":
        meals, old, old_pass, new, new_pass, base = numbers
        baskets = base / (meals * old + old_pass)
        return baskets * (meals * new + new_pass)
    if key == "fa-exchange":
        rate, fee, cash = numbers
        return cash / rate + fee if "dollars must" in text else (cash - fee) * rate
    if key == "fa-investment-return":
        budget, buy, fee, dividend, sale = numbers
        shares, leftover = divmod(budget - fee, buy)
        if "How many shares" in text:
            return shares
        return shares * (sale + dividend) - fee + leftover - budget
    if key == "fa-yield":
        amount, common, dividend, preferred, payment, rate = numbers
        yields = [dividend / common, payment / preferred, rate / 100]
        if "combined" in text:
            return sum(yields) * amount
        return (max(yields) - min(yields)) * amount
    if key == "fa-portfolio":
        stock, bonds, gain, loss = numbers
        end = stock * (1 + gain / 100) + bonds * (1 - loss / 100)
        return end if "ending portfolio" in text else end - stock - bonds
    if key == "fa-claims":
        loss, a, b, c, claim = numbers
        values = [-loss, a, b, c]
        return claim - (mean(values) if "arithmetic mean" in text else max(values))
    if key == "fa-match":
        pay, worker, employer, cap = numbers
        rate = min(worker, cap) * employer / 100
        if "both sources" in text:
            rate += worker
        return pay * rate / 100
    if key == "fa-tax-timing":
        gross, current, later, factor = numbers
        if "minus" in text:
            return gross * factor * (later - current) / 100
        return (gross - gross * current / 100) * factor
    if key == "fa-drawdown":
        start, gain, loss, withdrawal = numbers
        if "reversed" in text:
            return withdrawal * (gain + loss) / 100
        return start * (1 + gain / 100) * (1 - loss / 100) - withdrawal * (2 - loss / 100)
    if key == "fa-retirement-goal":
        spending, pension, term, factor, *saved = numbers
        assert term == 20
        return spending * 12 * factor - pension * 12 * factor - sum(saved)
    raise ValueError(key)


def review_problem(problem):
    expected = solve(problem["public"])
    if expected != Fraction(problem["answer"]):
        raise ValueError(f"{problem['public']['prompt']} expected {expected}, got {problem['answer']}")


def self_test():
    sample = {
        "templateId": "fa-amortization",
        "response": {"kind": "number"},
        "prompt": "500 dollars, 2% interest, 110 payment. How much reduces principal?",
    }
    assert solve(sample) == 102
    sample["prompt"] = "500 dollars, 2% interest, 110 payment. What is left?"
    assert solve(sample) == 298
