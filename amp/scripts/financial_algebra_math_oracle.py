"""Solve from the learner's numbers, cash transfers and stated question."""

import re
from decimal import Decimal
from fractions import Fraction
from itertools import accumulate
from math import isqrt
from statistics import mean

SUPPORTED = frozenset(
    "fa-" + name for name in """
    invoice bank-reconcile pay-slip business-volume sales-tier business-optimum price-window
    period-factor goal-year adjustable-cost recast credit-tier student-loan
    warranty-break warranty-fleet stock-index output labor hours-weight loan-blend
    screen-table branch-share chart-scale trend-fit survey-weight
    earnings deduction cash-flow budget-limit claim policy-choice
    amortization deferred borrowing-rate refinance
    closing-costs debt-limit equity balloon own-or-rent mortgage-points
    continuous deposit-series price-index exchange
    investment-return yield portfolio claims
    match tax-timing drawdown retirement-goal
    """.split()
)


def _document(public, labels):
    table, = public["figure"]["scene"]["elements"]
    assert table["type"] == "table"
    assert [row["label"] for row in table["rows"]] == labels
    return [tuple(map(Fraction, row["cells"])) for row in table["rows"]]


def solve(public):
    key = public["templateId"]
    if public["response"]["kind"] != "number" or key not in SUPPORTED:
        raise ValueError(key)
    text = public["prompt"]
    numbers = [Fraction(n) for n in re.findall(r"\d+(?:\.\d+)?", text)]
    if key == "fa-invoice":
        returned, fee, deposit = numbers
        (a, price), (b, unit) = _document(public, ["Boxes", "Bins"])
        original = a * price + b * unit + fee
        revised = (a - returned) * price + b * unit + fee
        return original - revised if "reduce the bill" in text else revised - deposit
    if key == "fa-bank-reconcile":
        incoming, outgoing = numbers
        (bank,), (register,) = _document(public, ["Bank", "Register"])
        balance = bank - outgoing + incoming
        return register - balance if "missing fee" in text else balance
    if key == "fa-pay-slip":
        gross, tax, benefits = _document(public, ["Gross", "Tax", "Benefits"])
        assert numbers == [gross[0]]
        if "withheld for tax" in text:
            return 100 * (tax[1] - tax[0]) / (gross[1] - gross[0])
        net = [g - t - b for g, t, b in zip(gross, tax, benefits)]
        return net[1] - net[0]
    if key == "fa-business-volume":
        setup, cost, price, *profit = numbers
        return next(n for n in range(2000) if n * price >= setup + n * cost + sum(profit))
    if key == "fa-sales-tier":
        setup, high, threshold, low, given = numbers
        def bill(n):
            return setup + high * min(n, threshold) + low * max(n - threshold, 0)
        if "How many posters" in text:
            return next(n for n in range(500) if bill(n) == given)
        return bill(given)
    if key == "fa-business-optimum":
        start, maximum, intercept, unit, fixed = numbers
        possibilities = [((p - unit) * (intercept - p) - fixed, p)
                         for p in range(int(start), int(maximum) + 1)]
        profit, price = max(possibilities)
        return price if "What price" in text else profit
    if key == "fa-price-window":
        peak, center, power = map(int, numbers)
        profit = [peak - (p - center) ** power for p in range(2 * center + 1)]
        if "How many" in text:
            return sum(x > 0 for x in profit)
        return next(i for i, x in enumerate(profit) if x >= 0)
    if key == "fa-period-factor":
        opening, closing = numbers
        middle = isqrt(int(opening * closing))
        assert middle * middle == opening * closing
        return middle if "halfway" in text else (middle - opening) * 100 / opening
    if key == "fa-goal-year":
        balance, rate, goal, *elapsed = numbers
        count = 0
        while balance < goal and count < 100:
            balance += balance * rate / 100
            count += 1
        assert balance >= goal
        return count - sum(elapsed)
    if key == "fa-adjustable-cost":
        debt, years, amount, old, new = numbers
        initial, reset = Fraction(0), Fraction(0)
        for _ in range(int(years)):
            initial += debt * old / 100
            reset += debt * new / 100
            debt -= amount
        assert debt == 0
        return reset - initial if "extra dollars" in text else reset
    if key == "fa-recast":
        loan, first, payment, second = numbers
        principal_paid = payment - first * loan / 100
        last = (loan - principal_paid) * (1 + second / 100)
        return last - payment if "repeats" in text else last
    if key == "fa-credit-tier":
        amount, = numbers
        (low,), (high,) = _document(public, ["Lower", "Higher"])
        smaller, larger = [1000 * (amount // factor) for factor in (low, high)]
        return larger - smaller if "how many more" in text.lower() else smaller
    if key == "fa-student-loan":
        debt, years, covered, first_fee, other, second_fee = numbers
        if "does the sponsor cover" in text:
            return sum(debt * covered / 100 for _ in range(int(years)))
        return debt * (1 + years * other / 100) + second_fee - (debt + first_fee)
    if key == "fa-warranty-break":
        repair, price, fee = numbers
        if "largest possible" in text:
            return repair - max(price, price + fee)
        return next(p for p in range(101) if (100 - p)*price + p*(price + fee) == p*repair)
    if key == "fa-warranty-fleet":
        n, price, repair, fee, *claims = numbers
        def savings(k):
            return k * repair - (n * price + k * fee)
        if claims:
            return savings(claims[0])
        return next(k for k in range(int(n) + 1) if savings(k) > 0)
    if key == "fa-stock-index":
        initial, = numbers
        rows = _document(public, ["A", "B"])
        difference = sum(q * (new - old) for q, old, new in rows)
        original = sum(q * old for q, old, _ in rows)
        return 100 * difference / original if "percent change" in text else initial * (1 + difference / original)
    if key == "fa-output":
        consumption, investment, government, exports, imports = numbers
        if "net exports" in text:
            return exports - imports
        return consumption + investment + government + exports - imports
    if key == "fa-labor":
        employed, unemployed, outside, *target = numbers
        total = employed + unemployed
        if target:
            return (100 - target[0]) * total / 100 - employed
        return 100 * unemployed / total
    if key == "fa-hours-weight":
        packing, rate, delivery, other = numbers
        if "delivery work pay" in text:
            return ((packing + delivery) * other - packing * rate) / delivery
        return mean([rate] * int(packing) + [other] * int(delivery))
    if key == "fa-loan-blend":
        a, low, b, high, *new = numbers
        blended = low + (high - low) * b / (a + b)
        return (blended - new[0]) * (a + b) / 100 if new else blended
    if key == "fa-screen-table":
        total, fraud, detected, spurious = numbers
        missed = fraud * (100 - detected) / 100
        valid_clear = (total - fraud) * (100 - spurious) / 100
        return missed if "went unflagged" in text else total - missed - valid_clear
    if key == "fa-branch-share":
        total, = numbers
        online, desk = _document(public, ["Online", "Desk"])
        assert sum(online) + sum(desk) == total
        return 100 * online[1] / (sum(online) if "Among online" in text else total)
    if key == "fa-chart-scale":
        first, second, base = numbers
        if "actual percent" in text:
            return (second / first - 1) * 100
        return (second - base) / (first - base)
    if key == "fa-trend-fit":
        start, stop, spacing = numbers
        x, y = zip(*_document(public, ["First", "Next", "Last"]))
        assert x[0] == start and x[2] == stop
        assert x[2] - x[1] == x[1] - x[0] == spacing
        # General least squares, independent of the equal-spacing shortcut.
        covariance = sum((h - mean(x)) * (z - mean(y)) for h, z in zip(x, y))
        slope = covariance / sum((h - mean(x))**2 for h in x)
        return mean(y) - slope * mean(x) if "zero hours" in text else slope
    if key == "fa-survey-weight":
        mobile, other, share = numbers
        adjusted = other + (mobile - other) * share / 100
        return adjusted - mean([mobile, other]) if "percentage points" in text else adjusted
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
