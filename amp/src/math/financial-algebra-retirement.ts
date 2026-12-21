import { article } from "./agreement";
import { worked, type FinanceTask } from "./financial-algebra-kit";

export const retirement: FinanceTask[] = [
  {
    id: "fa-match",
    skill: "fa-retirement",
    title: "Where does an employer match stop?",
    goal: "Calculate an employer contribution with a salary-based cap.",
    reason: "Explain how a contribution above the cap changes the total saved.",
    opening:
      "An employer match adds money to a worker’s retirement account based on what the worker contributes. A matching cap limits which contributions earn that addition. The worker can still save more in this model.",
    bridge:
      "On 1,000 dollars of pay, a 50% match on the first 6% contributed applies to at most 60 dollars. Saving 80 dollars earns 30 from the employer. The full 80 and the extra 30 both enter the account.",
    method: [
      "Compute the worker’s contribution and the eligible cap as separate percentages of salary.",
      "Take the smaller amount and multiply it by the matching rate. To find the full deposit, add the entire worker contribution.",
    ],
    rule: "On pay $S$ with worker rate $w$, eligible rate cap $c$ and match fraction $m$, the total contribution is $Sw+mS\\min(w,c)$.",
    pitfalls: [
      "The matching percentage applies to eligible contributions. Applying it directly to the whole salary overstates the match.",
      "Capping the worker’s deposit at the matching limit discards real savings above the cap.",
    ],
    coach:
      "Ask how much one extra dollar adds to the account just below the cap and just above it.",
    video:
      "Fill a worker contribution bar past a salary threshold. Freeze the employer bar at the cap while the worker bar continues.",
    targets: ["match", "total"],
    difficulty: -1,
    make(r, alt) {
      const pay = 400 * r(75, 255),
        w = r(2, 12),
        c = r(3, 8),
        m = 25 * r(1, 4),
        employee = (pay * w) / 100,
        cap = (pay * c) / 100,
        eligible = Math.min(employee, cap),
        extra = (eligible * m) / 100;
      return worked(
        `On annual pay of ${pay} dollars, a worker contributes ${w}% to a retirement plan. The employer matches ${m}% of contributions up to ${c}% of pay. Contributions above that cap earn no match.`,
        alt
          ? [
              "How much goes into the account from both sources this year?",
              employee + extra,
              "Dollars",
            ]
          : ["How much does the employer add this year?", extra, "Dollars"],
        `Calculate ${w}% and ${c}% of the same salary. Which amount qualifies for the ${m}% match?`,
        [
          `The worker saves $${pay}\\times${w}/100=${employee}$ dollars. Eligible savings are capped at $${pay}\\times${c}/100=${cap}$ dollars.`,
          `The smaller amount, ${eligible} dollars, earns a match of $${eligible}\\times${m}/100=${extra}$ dollars.`,
          `The account receives $${employee}+${extra}=${employee + extra}$ dollars altogether.`,
        ],
        "Annual contributions",
        ["Source", "Rate", "Dollars"],
        [
          ["Worker", w + "%", employee],
          ["Cap", c + "%", cap],
          ["Matched", Math.min(w, c) + "%", eligible],
          ["Extra", m + "%", extra],
        ],
        [
          "The first three rates use salary. The last uses eligible savings.",
          "Add the worker amount and the extra amount once each.",
        ],
      );
    },
  },
  {
    id: "fa-tax-timing",
    skill: "fa-retirement",
    title: "Pay tax before or after growth?",
    goal: "Compare two retirement savings models with the same pretax earnings.",
    reason:
      "Explain why identical tax rates can produce equal spendable balances.",
    opening:
      "In a simplified traditional account, pretax earnings grow before tax is taken at withdrawal. In a Roth model, the saver pays tax first, invests the rest and withdraws it tax free under the stated conditions.",
    bridge:
      "Start with 100 dollars of earnings, double the investment and use 20% tax either way. Investing 80 gives 160. Investing 100 gives 200 before 40 of tax, again leaving 160.",
    method: [
      "Use the same pretax earnings for both accounts. Multiply by the fraction left after today’s tax before growing the Roth deposit.",
      "Grow the full pretax amount for the traditional model. Then apply the fraction left after withdrawal tax. Compare the spendable amounts.",
    ],
    rule: "For earnings $E$, growth factor $g$, current rate $t$ and future rate $u$, the Roth model yields $E(1-t)g$ and the traditional model yields $Eg(1-u)$. Equal rates produce equal results because multiplication commutes.",
    pitfalls: [
      "Equal deposits in the two accounts can require different amounts of pretax earnings.",
      "Tax the traditional withdrawal once. A second tax on its deposit changes the model.",
    ],
    coach:
      "Ask which account benefits if the future rate falls and all other inputs stay fixed.",
    video:
      "Move a tax gate from the entrance to the exit of a growth machine. Change only the withdrawal rate and compare the two outputs.",
    targets: ["roth", "difference"],
    make(r, alt) {
      const e = 100 * r(15, 89),
        t = r(12, 31),
        u = r(9, 29),
        g = r(2, 6),
        deposit = (e * (100 - t)) / 100,
        roth = deposit * g,
        traditional = (e * g * (100 - u)) / 100;
      return worked(
        `A saver sets aside ${e} dollars of pretax earnings. In the Roth model, pay ${t}% tax first and withdraw tax free. In the traditional model, invest all earnings and pay ${u}% tax at withdrawal. Both investments grow by a factor of ${g}.`,
        alt
          ? [
              "What is the Roth spendable amount minus the traditional spendable amount?",
              roth - traditional,
              "Dollars",
            ]
          : [
              "How many dollars are spendable from the Roth account?",
              roth,
              "Dollars",
            ],
        `Keep ${100 - t}% of the earnings for the Roth deposit. The traditional deposit uses all ${e} dollars.`,
        [
          `The Roth deposit is $${e}\\times${100 - t}/100=${deposit}$ dollars. It grows to $${deposit}\\times${g}=${roth}$ spendable dollars.`,
          `The traditional balance reaches $${e}\\times${g}=${e * g}$ dollars before tax. After tax, $${e * g}\\times${100 - u}/100=${traditional}$ dollars remain.`,
          `Subtracting the traditional payout from the Roth payout gives $${roth}-${traditional}=${roth - traditional}$ dollars.`,
        ],
        "Dollars at each stage",
        ["Plan", "Start", "Grown", "Spend"],
        [
          ["Roth", deposit, roth, roth],
          ["Pre-tax", e, e * g, traditional],
        ],
        [
          "Take the Roth tax from earnings first.",
          "Apply the same growth factor to each deposit.",
          "Only the traditional withdrawal loses tax here.",
        ],
      );
    },
  },
  {
    id: "fa-drawdown",
    skill: "fa-retirement",
    title: "How does the order of returns change the balance?",
    goal: "Compute a retirement balance after successive income withdrawals.",
    reason:
      "Explain why reversing two yearly returns can change the ending balance.",
    opening:
      "A withdrawal takes money out of an account. During retirement the remaining money may keep growing or losing value. A withdrawal changes the amount exposed to the next year’s return.",
    bridge:
      "Start with 100 dollars and withdraw 10 at each year’s end. Gain 20% then 0% and finish with $120-10-10=100$. Reverse the returns and finish with $90\\times1.2-10=98$.",
    method: [
      "Apply the first growth or loss factor to the opening balance, then subtract the first withdrawal.",
      "Use that reduced balance for the next year. To test the reverse order, restart with the original balance and exchange only the two returns.",
    ],
    rule: "For opening balance $B$, return factors $a,b$ and year-end withdrawal $W$, the result is $(Ba-W)b-W$. Reversing returns gives $(Bb-W)a-W$. The first result exceeds the second by the signed difference $W(a-b)$.",
    pitfalls: [
      "A loss of 10% leaves a factor of 0.90. A negative factor would reverse the sign of the balance.",
      "A withdrawal at the beginning of a year grows or shrinks for a different length of time. Follow the dates given.",
    ],
    coach:
      "Set the withdrawal to zero. Ask why swapping the return factors then makes no difference.",
    video:
      "Trace two balance timelines with identical returns in opposite order. Highlight the dollars removed before the second return.",
    targets: ["ending", "gap"],
    make(r, alt) {
      const b = r(6, 42) * 10000,
        w = r(12, 71) * 100,
        g = r(3, 19),
        l = r(2, 16),
        up = (b * (100 + g)) / 100 - w,
        down = (b * (100 - l)) / 100 - w,
        first = (up * (100 - l)) / 100 - w,
        second = (down * (100 + g)) / 100 - w;
      return worked(
        `A retirement account starts with ${b} dollars. It gains ${g}% in year one and loses ${l}% in year two. After each year’s return, the saver withdraws ${w} dollars.`,
        alt
          ? [
              "How many more dollars remain in this order than if the two returns were reversed?",
              first - second,
              "Dollars",
            ]
          : [
              "What balance remains after the second withdrawal?",
              first,
              "Dollars",
            ],
        `Apply the ${g}% gain first, then subtract ${w} before applying the loss.`,
        [
          `After year one the balance is $${b}\\times${100 + g}/100-${w}=${up}$ dollars.`,
          `After year two the balance is $${up}\\times${100 - l}/100-${w}=${first}$ dollars.`,
          `Reversing the returns leaves ${down} dollars after year one and $${down}\\times${100 + g}/100-${w}=${second}$ after year two. The gain-first order leaves $${first}-${second}=${first - second}$ more dollars.`,
        ],
        "Balances after withdrawals",
        ["First", "Year 1", "Year 2"],
        [
          ["Gain", up, first],
          ["Loss", down, second],
        ],
        [
          "Use the same opening money and withdrawal.",
          "Compare the results after both withdrawals.",
        ],
      );
    },
  },
  {
    id: "fa-retirement-goal",
    skill: "fa-retirement",
    title: "What savings target covers the income gap?",
    goal: "Find a retirement target using a quoted income factor.",
    reason: "Explain how a pension changes the amount savings must provide.",
    opening:
      "A pension is a stream of retirement payments. A payout annuity exchanges a lump sum for scheduled income. A quoted price factor says how much money today buys one dollar of yearly payments for a specified term.",
    bridge:
      "Suppose a pension leaves a gap of 200 dollars a month. That is 2,400 dollars a year. At a quote of 12 dollars upfront per dollar of annual income, the target is $12\\times2400=28800$ dollars.",
    method: [
      "Subtract reliable monthly income from the spending goal. Multiply the gap by 12 to get the annual income needed.",
      "Multiply the annual gap by the quote for the desired term. Subtract available funds if asked for additional savings.",
    ],
    rule: "For monthly spending goal $S$, monthly pension $P$ and price factor $f$, the purchase target is $12f\\max(S-P,0)$. A quote for a fixed term covers only that term.",
    pitfalls: [
      "A factor per dollar of annual income cannot be applied directly to a monthly shortfall.",
      "A fixed payment stream can lose purchasing power. This calculation assumes the spending goal stays fixed.",
    ],
    coach:
      "Ask what happens to the target if monthly pension income rises by 100 dollars.",
    video:
      "Fill a monthly budget from a pension, collect twelve unfilled gaps, then use the quoted price to convert them to a lump sum.",
    targets: ["target", "shortfall"],
    make(r, alt) {
      const pension = r(12, 32) * 100,
        gap = r(8, 35) * 50,
        goal = pension + gap,
        f = r(11, 17),
        annual = gap * 12,
        cost = annual * f,
        savings = 1000 * r(12, 48);
      return worked(
        `A retiree wants ${goal} dollars per month and receives ${article(pension)} ${pension}-dollar monthly pension. A 20-year annuity costs ${f} dollars upfront for every dollar of annual income. Assume fixed amounts and no fees.`,
        alt
          ? [
              `With ${savings} dollars saved, how much more is needed to buy the annuity that closes the gap?`,
              cost - savings,
              "Dollars",
            ]
          : [
              "What annuity purchase price would cover the income gap for the term?",
              cost,
              "Dollars",
            ],
        `Find the uncovered part of ${goal} dollars each month. Convert it to an annual amount before using the quote.`,
        [
          `The monthly gap is $${goal}-${pension}=${gap}$ dollars. Twelve months need $12\\times${gap}=${annual}$ dollars.`,
          `The quoted price is $${annual}\\times${f}=${cost}$ dollars. The factor already accounts for the 20-year term.`,
          alt
            ? `Existing savings leave $${cost}-${savings}=${cost - savings}$ dollars to find.`
            : `Check by dividing the price by ${f}. The result is the required annual income of ${annual} dollars.`,
        ],
        "Income in dollars",
        ["Source", "Month", "Year"],
        [
          ["Goal", goal, goal * 12],
          ["Pension", pension, pension * 12],
          ["Gap", gap, annual],
        ],
        [
          "Subtract the pension from the monthly goal.",
          "Use the annual gap to price the annuity.",
        ],
      );
    },
  },
];
