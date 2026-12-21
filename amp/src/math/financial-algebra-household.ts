import { article } from "./agreement";
import { worked, type FinanceTask } from "./financial-algebra-kit";

export const household: FinanceTask[] = [
  {
    id: "fa-earnings",
    skill: "fa-pay",
    title: "When does commission catch up?",
    goal: "Find the sales needed to match an hourly wage.",
    reason: "Explain which offer gains more from another sale.",
    opening:
      "A commission is a share of sales paid to the seller. A job with a guaranteed base plus commission pays the base even in a week with no sales. An hourly offer pays for time worked.",
    bridge:
      "Compare 300 dollars a week with 200 dollars plus 5% of sales. Every 100 dollars sold closes 5 dollars of the 100-dollar gap. It takes $100\\div5=20$ such sales to tie.",
    method: [
      "Multiply hours by the wage to set a weekly target. Subtract the base to find how much commission must cover.",
      "Divide the gap by the commission rate as a decimal. For a different sales total, multiply the change in sales by that same rate.",
    ],
    rule: "With $h$ hours, wage $w$, base $b$ and commission rate $r>0$, the tie solves $wh=b+rs$. Sales above $s=(wh-b)/r$ favor commission at those hours.",
    pitfalls: [
      "The rate applies to sales. The base enters the pay calculation only once.",
      "The tie gives the sales amount. The paycheck can be much smaller.",
    ],
    coach:
      "Sketch pay against sales. Ask which line is level and which crosses the vertical axis at the base.",
    video:
      "Hold hours fixed. Slide a sales marker along both pay graphs and freeze where their heights match.",
    targets: ["sales", "advantage"],
    make(r, alt) {
      const h = r(22, 40),
        w = r(14, 24),
        pay = h * w,
        rate = r(3, 10),
        gap = rate * r(8, 28),
        base = pay - gap,
        sales = (100 * gap) / rate,
        more = r(3, 27) * 100,
        gain = (more * rate) / 100;
      return worked(
        `For ${h} hours of work, one job pays ${w} dollars per hour. The other pays ${base} dollars for the week plus ${rate}% of sales.`,
        alt
          ? [
              `At ${sales + more} dollars of sales, how much more does the second job pay?`,
              gain,
              "Dollars",
            ]
          : ["What weekly sales amount makes the pay equal?", sales, "Dollars"],
        `Compare the hourly job’s pay for ${h} hours with the ${base}-dollar base.`,
        [
          `Hourly pay is $${h}\\times${w}=${pay}$ dollars. The other job needs $${pay}-${base}=${gap}$ dollars of commission to match it.`,
          `Each 100 dollars sold earns ${rate} dollars, so the tie occurs at $${gap}\\div${rate}\\times100=${sales}$ dollars of sales.`,
          alt
            ? `The extra $${sales + more}-${sales}=${more}$ dollars of sales earn $${more}\\times${rate}/100=${gain}$ dollars beyond the tie.`
            : `Check by adding commission to the base. $${base}+${gap}=${pay}$ dollars.`,
        ],
        "Weekly pay in dollars",
        ["Sales", "Hourly", "Base", "Total"],
        [
          ["0", pay, base, base],
          [String(sales), pay, base, pay],
          [String(sales + more), pay, base, pay + gain],
        ],
        [
          "The hourly job pays the same at every sales level.",
          "The second job starts with a fixed base.",
          "Add commission and look for the tie.",
        ],
      );
    },
  },
  {
    id: "fa-deduction",
    skill: "fa-pay",
    title: "Which income reaches the upper bracket?",
    goal: "Compare a flat deduction with a list of eligible expenses.",
    reason: "Explain why only part of a raise can reach a higher tax rate.",
    opening:
      "A deduction reduces the income subject to tax. A tax bracket is an interval of taxable income with its own rate. In this model you choose either a standard deduction or the sum of eligible expenses.",
    bridge:
      "With 120 dollars of taxable income, charge 10% on the first 100 and 20% on the rest. The bill is $10+4=14$ dollars. Only 20 dollars reach the second bracket.",
    method: [
      "Add the eligible expenses. Subtract the larger deduction from income.",
      "Split taxable income at the bracket boundary. Multiply each part by its own rate, then add the charges.",
    ],
    rule: "For taxable income $x\\ge0$ and boundary $b$, the bill is $r\\min(x,b)+s\\max(0,x-b)$ at lower rate $r$ and upper rate $s$.",
    pitfalls: [
      "Using both deductions counts one choice too many.",
      "Applying the top rate to all income would change the tax on the first bracket too.",
    ],
    coach:
      "Ask which line on the calculation changes when a deductible expense increases by 100 dollars.",
    video:
      "Remove a deduction from an income bar. Split what remains at the tax boundary, then apply one rate per segment.",
    targets: ["tax", "taxable"],
    difficulty: -1,
    make(r, alt) {
      const income = r(50, 84) * 1000,
        d = r(8, 16) * 1000,
        e = r(3, 7) * 1000,
        f = r(33, 102) * 100,
        b = r(15, 30) * 1000,
        x = income - Math.max(d, e + f),
        lo = b / 10,
        hi = (x - b) / 5;
      return worked(
        `A model taxes income of ${income} dollars after either ${article(d)} ${d}-dollar standard deduction or itemized expenses of ${e} and ${f} dollars. The first ${b} taxable dollars face 10% tax and the rest 20%.`,
        alt
          ? [
              "With the larger deduction, how much taxable income reaches the upper bracket?",
              x - b,
              "Dollars",
            ]
          : [
              "With the larger deduction, what is the total tax?",
              lo + hi,
              "Dollars",
            ],
        `Compare ${d} with the sum of both expenses before applying any rate.`,
        [
          `The expenses total $${e}+${f}=${e + f}$. Use a deduction of ${Math.max(d, e + f)} dollars, leaving $${income}-${Math.max(d, e + f)}=${x}$ taxable dollars.`,
          `The lower bracket takes ${b} dollars. The upper part is $${x}-${b}=${x - b}$ dollars.`,
          `The two taxes add to $0.10\\times${b}+0.20\\times${x - b}=${lo}+${hi}=${lo + hi}$ dollars.`,
        ],
        "Tax by bracket",
        ["Part", "Income", "Rate", "Tax"],
        [
          ["Lower", b, "10%", lo],
          ["Upper", x - b, "20%", hi],
        ],
        [
          "Separate the two taxable amounts.",
          "Assign each its rate.",
          "Add the two charges.",
        ],
      );
    },
  },
  {
    id: "fa-cash-flow",
    skill: "fa-budget",
    title: "Can the account cover every bill?",
    goal: "Find the opening cash needed to keep a running balance above a floor.",
    reason: "Explain how a monthly surplus can hide a shortfall.",
    opening:
      "A running balance includes every deposit and withdrawal through a given time. A minimum balance is a floor the account must meet after each transaction.",
    bridge:
      "Start at zero, spend 40 dollars, receive 100, then spend 30. The month ends 30 dollars ahead. Covering the first bill takes 40 dollars of starting cash.",
    method: [
      "Start at zero and track each change in order. Mark the lowest running total, including the starting zero.",
      "Add enough starting money to lift that low point to the required floor. Every balance rises by that amount.",
    ],
    rule: "If the lowest cumulative change is $m$ and the required floor is $f$, the least opening balance is $f-m$.",
    pitfalls: [
      "Deposits arriving tomorrow cannot cover a bill due today.",
      "A reserve belongs in the account after the tightest point. Add it to the cash needed to avoid a negative balance.",
    ],
    coach:
      "Move the last deposit to the beginning. Ask what changes about the low point and the final balance.",
    video:
      "Slide a balance graph upward until its lowest point touches the reserve line. Contrast that point with the last balance.",
    targets: ["opening", "closing"],
    make(r, alt) {
      const first = r(12, 46) * 10,
        pay = r(40, 87) * 10,
        bill = pay + r(-18, 26) * 10,
        reserve = r(5, 25) * 10,
        last = first + Math.max(0, bill - pay) + r(4, 22) * 10,
        low = Math.min(-first, pay - first - bill),
        start = reserve - low,
        end = start - first + pay - bill + last;
      return worked(
        `A checking account must always hold at least ${reserve} dollars. In order, ${article(first)} ${first}-dollar bill clears, ${pay} dollars arrive, ${article(bill)} ${bill}-dollar bill clears and ${last} dollars arrive.`,
        alt
          ? [
              "Using the smallest possible opening balance, how much is left at the end?",
              end,
              "Dollars",
            ]
          : [
              "What is the smallest possible opening balance?",
              start,
              "Dollars",
            ],
        `Try a zero start. Compare the balance after each bill with the floor of ${reserve} dollars.`,
        [
          `From zero the balances are $${-first},\\ ${pay - first},\\ ${pay - first - bill},\\ ${end - start}$ dollars. The lowest is ${low} dollars.`,
          `An opening balance of $${reserve}-(${low})=${start}$ dollars lifts that point exactly to the floor.`,
          `The total change is ${end - start} dollars, so the closing balance is $${start}+${end - start}=${end}$ dollars.`,
        ],
        "Balances after each event",
        ["Event", "Trial", "Actual"],
        [
          ["Bill", -first, start - first],
          ["Pay", pay - first, start - first + pay],
          ["Bill", pay - first - bill, start - first + pay - bill],
          ["Pay", end - start, end],
        ],
        [
          "Find the lowest balance from a zero start.",
          "Shift the entire column up by the same amount.",
        ],
      );
    },
  },
  {
    id: "fa-budget-limit",
    skill: "fa-budget",
    title: "How much fits the monthly budget?",
    goal: "Solve a spending constraint with a savings target.",
    reason: "Use the unspent balance to justify a whole-number limit.",
    opening:
      "Take-home pay is the money available after deductions. A budget assigns that money to needs, savings and flexible purchases. A fixed expense stays the same as the number of purchases changes.",
    bridge:
      "After bills and savings, 53 dollars remain. Tickets cost 8 dollars each. Six tickets leave 5 dollars. A seventh costs more than those 5 dollars.",
    method: [
      "Apply the savings percentage to take-home pay. Subtract both savings and fixed bills.",
      "Divide the available money by the price. Use the whole part of the quotient and check the remainder against one more purchase.",
    ],
    rule: "For available money $A\\ge0$ and unit price $p>0$, the largest allowed count $n$ satisfies $pn\\le A<p(n+1)$.",
    pitfalls: [
      "Compute savings from the income specified, before subtracting the bills.",
      "Rounding to the nearest whole item can put spending over the limit.",
    ],
    coach:
      "Ask what small increase in the budget would pay for exactly one more item.",
    video:
      "Protect a savings segment, then lay equal cost blocks across the flexible budget. Test the first block that sticks out.",
    targets: ["quantity", "cash"],
    make(r, alt) {
      const pay = r(22, 53) * 100,
        rate = r(8, 22),
        saved = (pay * rate) / 100,
        cost = r(16, 46),
        n = r(3, 15),
        left = r(2, cost - 1),
        free = cost * n + left,
        bills = pay - saved - free;
      return worked(
        `Monthly take-home pay is ${pay} dollars. Reserve ${rate}% of that for savings and pay ${bills} dollars in bills. Each music lesson costs ${cost} dollars.`,
        alt
          ? [
              "After buying as many lessons as possible, how many dollars are unassigned?",
              left,
              "Dollars",
            ]
          : ["How many whole lessons fit the budget?", n, "Lessons"],
        `Find ${rate}% of ${pay} and set it aside before counting lessons.`,
        [
          `Savings take $${pay}\\times${rate}/100=${saved}$ dollars. That leaves $${pay}-${saved}-${bills}=${free}$ dollars after bills.`,
          `Buying ${n} lessons costs $${n}\\times${cost}=${n * cost}$ dollars. The remainder is $${free}-${n * cost}=${left}$ dollars.`,
          `Since $${left}<${cost}$, one more lesson would use reserved money.`,
        ],
        "Dollars left to spend",
        ["Step", "Used", "Left"],
        [
          ["Save", saved, pay - saved],
          ["Bills", bills, free],
          ["Lessons", n * cost, left],
        ],
        [
          "Set aside each amount in order.",
          "The last balance buys less than one lesson.",
        ],
      );
    },
  },
  {
    id: "fa-claim",
    skill: "fa-insurance",
    title: "Who pays which part of a claim?",
    goal: "Split a covered bill at the deductible and apply coinsurance.",
    reason: "Distinguish the cost of coverage from the cost of using it.",
    opening:
      "A premium buys coverage. A deductible is the amount the customer pays before the insurer begins sharing a covered bill. Coinsurance is the customer’s percentage of what remains in this plan.",
    bridge:
      "For a 300-dollar bill with a 100-dollar deductible, 200 dollars are shared. With 20% coinsurance the customer pays $100+40=140$ dollars for care and the insurer pays 160 dollars.",
    method: [
      "Take the smaller of the bill and the remaining deductible. Subtract that amount before splitting any cost.",
      "Apply the customer’s share to the excess. Add the deductible used. Include premiums only for a question about total spending.",
    ],
    rule: "With bill $B$, remaining deductible $D$ and customer rate $c$, the insurer pays $(1-c)\\max(B-D,0)$ under this model. The rest of the bill belongs to the customer.",
    pitfalls: [
      "A small bill can use only part of a deductible.",
      "The premium buys the policy even in a year with no claim. Keep it separate when checking that the two shares add up to the bill.",
    ],
    coach:
      "Ask what the insurer pays when the bill exactly equals the remaining deductible.",
    video:
      "Cut a medical bill at the deductible. Split only the right-hand piece and move the premium onto a separate line.",
    targets: ["customer", "insurer"],
    make(r, alt) {
      const d = r(4, 19) * 100,
        b = r(2, 46) * 100,
        c = 5 * r(2, 8),
        p = r(8, 32) * 120,
        used = Math.min(b, d),
        rest = b - used,
        share = (rest * c) / 100,
        paid = rest - share;
      return worked(
        `A health plan costs ${p} dollars a year. Its only bill is ${b} covered dollars. The customer pays up to ${article(d)} ${d}-dollar deductible first, then ${c}% of any excess. The insurer pays the rest.`,
        alt
          ? ["How much does the insurer pay toward the bill?", paid, "Dollars"]
          : [
              "How much does the customer spend for the year, including the premium?",
              p + used + share,
              "Dollars",
            ],
        `Compare the ${b}-dollar bill with the ${d}-dollar deductible. Which dollars get split?`,
        [
          `The customer covers ${used} dollars first. The shared amount is $${b}-${used}=${rest}$ dollars.`,
          `The customer’s share of the excess is $${rest}\\times${c}/100=${share}$ dollars. The insurer covers $${rest}-${share}=${paid}$ dollars.`,
          `Including the premium, the customer spends $${p}+${used}+${share}=${p + used + share}$ dollars.`,
        ],
        "Who pays the bill?",
        ["Part", "Bill", "Buyer", "Plan"],
        [
          ["First", used, used, 0],
          ["Excess", rest, share, paid],
          ["Total", b, used + share, paid],
        ],
        [
          "Separate the deductible from the excess.",
          "Apply coinsurance only to the excess.",
          "Each row adds back to the bill.",
        ],
      );
    },
  },
  {
    id: "fa-policy-choice",
    skill: "fa-insurance",
    title: "When does a lower deductible pay off?",
    goal: "Compare policy costs at different amounts of damage.",
    reason: "Locate the interval where only one policy shares the loss.",
    opening:
      "A deductible puts the first part of a repair bill on the owner. Buying a smaller deductible can raise the yearly price of the policy, called its premium. The better deal depends on the size of the claim.",
    bridge:
      "Pay 90 dollars extra for a 200-dollar deductible instead of 500. On 250 dollars of damage the smaller deductible saves just 50 dollars on repairs. At 290 dollars it saves exactly the extra premium.",
    method: [
      "Compute the extra premium for the smaller deductible and compare it with the deductible gap.",
      "Between the deductibles, each extra dollar of damage saves one more dollar under the lower deductible. Above both, that saving stops growing.",
    ],
    rule: "The customer’s total for premium $P$, deductible $D$ and one covered loss $L$ is $P+\\min(L,D)$ if the insurer covers all excess. When the premium difference lies strictly between zero and the deductible gap, the smaller deductible plus that difference gives the unique tie.",
    pitfalls: [
      "A customer pays only the actual repair cost below the deductible.",
      "When damage exceeds both deductibles, subtract the extra premium from the repair saving to get the net advantage.",
    ],
    coach:
      "Sketch two rising lines that flatten at different losses. Ask where the cheaper premium wins.",
    video:
      "Animate the two capped cost graphs. Pause at the first bend, the crossing and the second bend.",
    targets: ["tie", "advantage"],
    make(r, alt) {
      const p = r(35, 95) * 10,
        d = r(4, 14) * 50,
        gap = r(5, 18) * 50,
        diff = r(4, gap / 10 - 3) * 10,
        loss = d + gap + r(2, 24) * 100;
      return worked(
        `For auto coverage, Basic costs ${p} dollars a year with ${article(d + gap)} ${d + gap}-dollar deductible. Plus costs ${p + diff} dollars with ${article(d)} ${d}-dollar deductible. Each pays all damage above its deductible on one covered repair.`,
        alt
          ? [
              `For ${loss} dollars of damage, how many dollars does Plus save overall?`,
              gap - diff,
              "Dollars",
            ]
          : [
              "At what damage amount do the owner’s total yearly costs tie?",
              d + diff,
              "Dollars",
            ],
        `Find the extra yearly premium for Plus. Once damage passes ${d} dollars, Plus begins paying toward the repair.`,
        [
          `Plus costs $${p + diff}-${p}=${diff}$ dollars extra. Basic leaves up to $${d + gap}-${d}=${gap}$ more repair dollars to the driver.`,
          `With damage of $${d}+${diff}=${d + diff}$ dollars, Basic leaves the whole repair to the driver. Plus saves exactly its extra premium, so the costs tie.`,
          `Above both deductibles, Plus saves $${gap}-${diff}=${gap - diff}$ dollars overall.`,
        ],
        "Owner cost with premium",
        ["Damage", "Basic", "Plus"],
        [
          ["0", p, p + diff],
          [String(d + diff), p + d + diff, p + d + diff],
          [String(loss), p + d + gap, p + diff + d],
        ],
        [
          "Basic costs less with no damage.",
          "Plus reaches its cap first. Compare each row.",
        ],
      );
    },
  },
];
