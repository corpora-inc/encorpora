import { article } from "./agreement";
import { worked, type FinanceTask } from "./financial-algebra-kit";

export const credit: FinanceTask[] = [
  {
    id: "fa-amortization",
    skill: "fa-credit",
    title: "How much of a payment reduces the loan?",
    goal: "Build two rows of an amortization schedule.",
    reason: "Explain why a fixed payment can remove more debt each month.",
    opening:
      "Principal is the unpaid loan amount. Interest is a charge for borrowing it. An amortization schedule records how each payment covers interest first and uses the remainder to reduce principal.",
    bridge:
      "With 500 dollars due, 2% monthly interest costs 10 dollars. A 110-dollar payment reduces principal by 100, leaving 400 dollars. Next month interest is only 8 dollars, so the same payment reduces principal by 102.",
    method: [
      "Multiply the opening balance by the period rate. Subtract this interest from the payment to get the reduction in principal.",
      "Subtract that reduction from the opening balance. Carry the result into the next row before computing more interest.",
    ],
    rule: "At rate $r$ per period and payment $p$, the next balance is $B_{k+1}=(1+r)B_k-p$. A payment larger than interest makes the principal shrink.",
    pitfalls: [
      "Apply the periodic rate to the unpaid balance. Using the original loan in every row makes the interest charge stay fixed.",
      "Subtract either the principal reduction from the old balance or the whole payment from the balance with interest. Mixing those methods double counts interest.",
    ],
    coach:
      "Cover the second row. Ask whether its interest charge should be larger or smaller and why.",
    video:
      "Split a fixed payment strip into interest and principal. Carry the ending balance down and resize the split for month two.",
    targets: ["balance", "principal"],
    make(r, alt) {
      const b = r(24, 92) * 100,
        rate = r(1, 2),
        i = (b * rate) / 100,
        principal = r(2, 8) * 100,
        p = principal + i,
        mid = b - principal,
        j = (mid * rate) / 100,
        end = mid + j - p;
      return worked(
        `A personal loan starts at ${b} dollars. Each month the lender adds ${rate}% interest to the unpaid balance, then receives ${article(p)} ${p}-dollar payment. There are no fees.`,
        alt
          ? [
              "How much of the second payment reduces principal?",
              p - j,
              "Dollars",
            ]
          : ["How much is owed just after the second payment?", end, "Dollars"],
        `Find ${rate}% of ${b}. Subtract that interest from the first payment to see how far the balance falls.`,
        [
          `First interest is $${b}\\times${rate}/100=${i}$ dollars. The payment removes $${p}-${i}=${principal}$ dollars of principal, leaving $${b}-${principal}=${mid}$ dollars.`,
          `Second interest is $${mid}\\times${rate}/100=${j}$ dollars. This time $${p}-${j}=${p - j}$ dollars go to principal.`,
          `The new balance is $${mid}-${p - j}=${end}$ dollars. The second payment removes ${i - j} more dollars of principal because interest fell by that amount.`,
        ],
        "Loan schedule in dollars",
        ["Month", "Interest", "Principal", "Left"],
        [
          ["1", i, principal, mid],
          ["2", j, p - j, end],
        ],
        [
          "Interest falls with the balance.",
          "Subtract interest from each payment.",
          "Subtract principal paid from each opening balance.",
        ],
      );
    },
  },
  {
    id: "fa-deferred",
    skill: "fa-credit",
    title: "What happens while payments wait?",
    goal: "Compare two ways a student loan handles an unpaid interest period.",
    reason: "Identify the extra cost of charging interest on earlier interest.",
    opening:
      "A deferral lets payments wait. During a deferral interest may still accumulate. Capitalizing that interest means adding it to the principal so the next period can charge interest on it too.",
    bridge:
      "A 100-dollar balance costs 10 dollars at 10%. A second year costs 10 dollars if principal stays at 100. If the first charge joins principal, the next year costs 11 dollars.",
    method: [
      "Compute the first year’s interest. For a plan with annual capitalization add it to principal before the second calculation.",
      "For simple interest use the same charge twice. Compare the balances at the same date, just before payments begin.",
    ],
    rule: "With principal $P$ and annual rate $r$, two years give $P(1+r)^2$ with annual compounding or $P(1+2r)$ with simple interest. Their difference is $Pr^2$.",
    pitfalls: [
      "Delaying a payment says nothing by itself about whether interest accrues. Read both plan rules.",
      "The added cost of capitalization is only the interest charged on earlier interest.",
    ],
    coach:
      "Expand the square and ask which term represents interest on interest.",
    video:
      "Keep two principal bars aligned. Color the second year’s small extra rectangle that comes from the first year's interest.",
    targets: ["balance", "gap"],
    make(r, alt) {
      const b = r(2, 19) * 5000,
        rate = r(2, 5) * 2,
        i = (b * rate) / 100,
        j = (i * rate) / 100;
      return worked(
        `${article(b, true)} ${b}-dollar student loan defers all payments for two years at ${rate}% yearly interest. Plan A charges simple interest. Plan B adds interest to principal at each year’s end.`,
        alt
          ? [
              "How much more is owed under Plan B after two years?",
              j,
              "Dollars",
            ]
          : [
              "How much is owed under Plan B after two years?",
              b + 2 * i + j,
              "Dollars",
            ],
        `Both plans charge ${rate}% of ${b} for year one. Track which balance earns the second charge.`,
        [
          `Each first charge is $${b}\\times${rate}/100=${i}$ dollars. Both balances reach ${b + i} dollars.`,
          `Plan A charges ${i} dollars again and reaches ${b + 2 * i}. Plan B charges $${b + i}\\times${rate}/100=${i + j}$ dollars and reaches ${b + 2 * i + j}.`,
          `Capitalization adds $${i + j}-${i}=${j}$ dollars to the second charge and to the final debt.`,
        ],
        "Balances before repayment",
        ["Year", "Simple", "Compound"],
        [
          ["0", b, b],
          ["1", b + i, b + i],
          ["2", b + 2 * i, b + 2 * i + j],
        ],
        [
          "Add the same charge each year.",
          "The second charge grows when interest joins principal.",
        ],
      );
    },
  },
  {
    id: "fa-borrowing-rate",
    skill: "fa-credit",
    title: "How do loan fees change the rate?",
    goal: "Calculate an annual percentage rate for one payment in one year.",
    reason:
      "Explain why a fee taken upfront changes both the cost and the usable amount.",
    opening:
      "An upfront fee can leave a borrower with less cash than the face amount of a loan. For one payment exactly a year later, the annual percentage rate (APR) in this model is the full borrowing cost divided by the cash received.",
    bridge:
      "Sign for 105 dollars, receive 100 after a 5-dollar fee and repay 110 in one year. The lender charges 5 in interest, but using 100 costs $5+5=10$ dollars. That gives a 10% APR.",
    method: [
      "Subtract the withheld fee from the face amount to find cash received. Add interest to the face amount to find the payment.",
      "Subtract cash received from the payment. Divide this total cost by the cash received, then multiply by 100 for a percent.",
    ],
    rule: "If $F$ is the face amount, $I$ the interest charge and $f<F$ the fee withheld, the one-year rate as a decimal is $(I+f)/(F-f)$. A schedule with several payments needs their dates and amounts.",
    pitfalls: [
      "Interest alone omits the withheld fee.",
      "The face amount includes cash the borrower never received. Use the smaller cash amount under the borrowing cost.",
    ],
    coach:
      "Draw just the two cash transfers the borrower sees. Ask why they suffice for this one-year calculation.",
    video:
      "Show the fee removed before cash reaches the borrower. Compare the returning payment arrow with the shorter incoming arrow.",
    targets: ["apr", "cost"],
    make(r, alt) {
      const net = 100 * r(8, 99),
        fee = (net * r(1, 6)) / 100,
        rate = r(8, 27),
        cost = (net * rate) / 100,
        interest = cost - fee,
        face = net + fee;
      return worked(
        `A one-year loan has face amount ${face} dollars. A fee of ${fee} dollars is withheld. A single payment exactly one year later covers the face amount plus ${interest} dollars of interest. Count the fee as a finance charge.`,
        alt
          ? ["What is the full borrowing cost in dollars?", cost, "Dollars"]
          : ["What is the APR as a percent?", rate, "Percent"],
        `Find the cash actually received by subtracting ${fee} from ${face}.`,
        [
          `The borrower receives $${face}-${fee}=${net}$ dollars and repays $${face}+${interest}=${face + interest}$ dollars.`,
          `The difference is $${face + interest}-${net}=${cost}$ dollars. That equals interest plus the fee.`,
          `The cost per hundred dollars received is $${cost}\\div${net}\\times100=${rate}$, so the APR is ${rate}%.`,
        ],
        "One year of borrowing",
        ["When", "Face", "Change", "Cash"],
        [
          ["Start", face, -fee, net],
          ["End", face, interest, face + interest],
        ],
        [
          "Start with the face amount.",
          "Withhold the fee and add interest at different times.",
          "Compare cash received with cash due.",
        ],
      );
    },
  },
  {
    id: "fa-refinance",
    skill: "fa-credit",
    title: "Will lower payments recover the switch fee?",
    goal: "Find the first month a replacement loan saves money.",
    reason:
      "Separate a monthly saving from a total saving over the remaining term.",
    opening:
      "Refinancing replaces an existing loan. If both choices end on the same date with no balance, the fee to switch must be weighed against all remaining payment savings.",
    bridge:
      "A switch costs 120 dollars and cuts each payment by 30. Four payments recover the fee exactly. The fifth is the first to put the borrower ahead on cash paid.",
    method: [
      "Subtract the new payment from the old to find monthly savings. Divide the fee by this difference.",
      "To spend strictly less, take the whole part of that quotient and add one month. For lifetime savings, multiply monthly savings by the remaining months and subtract the fee.",
    ],
    rule: "For fee $F$ and monthly saving $s>0$, the net cash saving after $m$ payments is $ms-F$. Early sale comparisons also need the balances due on that date.",
    pitfalls: [
      "A tie in cumulative payments gives zero savings. Check for the word “less.”",
      "A smaller payment over a longer term could raise total cost. Compare payment counts too.",
    ],
    coach:
      "Ask for net savings one month before the proposed answer. Does that prove it is the first month?",
    video:
      "Stack monthly savings against a fee line. Pause on exact recovery and take one more step to illustrate strict inequality.",
    targets: ["first", "lifetime"],
    make(r, alt) {
      const old = r(30, 78) * 10,
        s = r(12, 69),
        months = r(30, 60),
        q = r(3, 26),
        f = s * q + (r(0, 1) ? r(1, s - 1) : 0);
      return worked(
        `A car loan has ${months} payments of ${old} dollars left. Refinancing costs ${f} dollars upfront and replaces these with ${months} payments of ${old - s} dollars. Each option clears the debt.`,
        alt
          ? [
              "What is the net saving over the remaining term?",
              months * s - f,
              "Dollars",
            ]
          : [
              "After how many monthly payments is cumulative cash paid first strictly lower with refinancing?",
              q + 1,
              "Months",
            ],
        `Compare the monthly savings with the one-time fee of ${f} dollars.`,
        [
          `Switching saves $${old}-${old - s}=${s}$ dollars per payment. The fee absorbs the first ${f} dollars of savings.`,
          `After ${q} payments gross savings are ${q * s} dollars, at most the fee. After ${q + 1} they reach ${(q + 1) * s} dollars, so month ${q + 1} is the first with a net saving.`,
          `Over the full term, savings are $${months}\\times${s}-${f}=${months * s - f}$ dollars.`,
        ],
        "Savings after the fee",
        ["Month", "Saved", "Fee", "Net"],
        [
          [String(q), q * s, f, q * s - f],
          [String(q + 1), (q + 1) * s, f, (q + 1) * s - f],
          [String(months), months * s, f, months * s - f],
        ],
        [
          "Multiply by the monthly difference.",
          "The fee is paid once.",
          "Find the first positive net saving.",
        ],
      );
    },
  },
];
