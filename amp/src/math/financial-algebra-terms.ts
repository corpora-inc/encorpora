import { document, worked, type FinanceTask } from "./financial-algebra-kit";

export const terms: FinanceTask[] = [
  {
    id: "fa-period-factor",
    skill: "fa-periods",
    title: "Which half-year rate gives the annual growth?",
    goal: "Convert an annual factor into an equivalent rate for half a year.",
    reason:
      "Explain why dividing an effective annual percent by two changes the annual result.",
    opening:
      "A growth factor is the ratio of ending balance to starting balance. An effective annual rate includes the effect of compounding during the year. Equal half-year factors multiply together to make the annual factor.",
    bridge:
      "At 10% in each half of a year, 100 dollars become 110 and then 121. The annual rate is 21%. To reverse the change, take the positive square root of 1.21 and subtract 1.",
    method: [
      "Divide the ending amount by the starting amount to get the annual factor. Take its positive square root.",
      "Subtract one and multiply by 100 for the percent per half-year. For a midyear balance, multiply the starting amount by the half-year factor.",
    ],
    rule: "For effective annual rate $r$ and $n$ equal compounding periods, the equivalent growth rate per period is $(1+r)^{1/n}-1$. A quoted nominal rate divided by $n$ uses a different convention.",
    pitfalls: [
      "Take the root of the factor including the original money. Taking a root of the interest percent alone has no such meaning.",
      "The root is a multiplier. Subtract one before labeling it a rate.",
    ],
    coach:
      "Use a two-step arrow diagram. Ask which single number on both arrows would reproduce the observed year.",
    video:
      "Label two equal growth arrows with an unknown factor. Replace the pair by its square and reverse with the positive square root.",
    targets: ["rate", "midyear"],
    make(r, alt) {
      const start = r(1, 27) * 10000,
        k = r(1, 12),
        mid = (start * (100 + k)) / 100,
        end = (mid * (100 + k)) / 100,
        factor = (100 + k) ** 2 / 10000;
      return worked(
        `An account grows from ${start} dollars to ${end} dollars in one year. It earns the same positive percentage in each half-year. No money enters or leaves.`,
        alt
          ? [
              "How many dollars were in the account halfway through the year?",
              mid,
              "Dollars",
            ]
          : ["What percent did the account earn per half-year?", k, "Percent"],
        `Divide ${end} by ${start}. What positive factor multiplied by itself gives that ratio?`,
        [
          `The annual factor is $${end}\\div${start}=${factor}$. Each half must contribute the same factor.`,
          `The half-year factor is $${factor}^{1/2}=\\sqrt{${factor}}=${(100 + k) / 100}$. Removing 1 gives a rate of ${k}%.`,
          `At midyear the account holds $${start}\\times${(100 + k) / 100}=${mid}$ dollars. Applying the same factor again gives ${end} dollars.`,
        ],
        "The same factor twice",
        ["Time", "Factor", "Balance"],
        [
          ["Start", 1, start],
          ["Half", (100 + k) / 100, mid],
          ["Year", factor, end],
        ],
        [
          "Each factor compares that date with the start.",
          "Apply the half-year factor twice.",
        ],
      );
    },
  },
  {
    id: "fa-goal-year",
    skill: "fa-periods",
    title: "Which whole year first reaches a savings goal?",
    goal: "Solve an exponential threshold when interest posts at year-end.",
    reason:
      "Use the prior year’s balance to certify the first qualifying date.",
    opening:
      "A threshold is a value that must be reached or passed. If interest posts only at the end of a year, each eligible balance corresponds to a whole number of growth steps.",
    bridge:
      "Start at 100 dollars and earn 10% each year. The first two balances are 110 and 121. A goal of 120 is first met at year two. A goal of exactly 110 needs only one year.",
    method: [
      "Divide the goal by the deposit to find the required factor. Raise the annual factor to successive whole powers or use logarithms to find the crossing.",
      "Check the balances on both sides of the proposed date. The earlier one must be below the goal and the later one at least as large.",
    ],
    rule: "For initial deposit $P>0$, target $T>P$ and growth factor $g>1$, the first date solves $g^n\\ge T/P$. It is the smallest integer at least $\\log(T/P)/\\log(g)$.",
    pitfalls: [
      "A fractional crossing time is not an interest posting date in this model.",
      "Using rounded balances can turn a near miss into an apparent tie. Retain the original powers for comparisons.",
    ],
    coach:
      "Ask how the answer changes if interest accrues continuously at the same effective annual rate and the account is inspected only at year-end.",
    video:
      "Plot the target and yearly points. Mark the first point on or above the target and its predecessor.",
    targets: ["years", "payments"],
    difficulty: 1,
    make(r, alt) {
      const start = r(5, 55) * 100,
        g = r(3, 12),
        n = r(4, 12),
        factor = 1 + g / 100,
        amount = (i: number) => start * factor ** i,
        lower = amount(n - 1),
        upper = amount(n),
        goal = Math.floor(lower + ((upper - lower) * r(3, 7)) / 10),
        lead = r(2, n - 2);
      return worked(
        `A saver deposits ${start} dollars once. Interest of ${g}% is credited at each year’s end, with no rounding between years. The goal is at least ${goal} dollars.`,
        alt
          ? [
              `After ${lead} completed years, how many more annual interest credits are needed?`,
              n - lead,
              "Credits",
            ]
          : [
              "How many whole years from the deposit until the balance first meets the goal?",
              n,
              "Years",
            ],
        `Multiply ${start} by successive powers of ${factor.toFixed(2)}. Compare each result with ${goal}.`,
        [
          `The balance after $t$ years is $${start}(${factor.toFixed(2)})^t$. Each new year increases it.`,
          `Year ${n - 1} ends with about ${lower.toFixed(2)} dollars, below ${goal}. Year ${n} ends with about ${upper.toFixed(2)} dollars, above ${goal}.`,
          alt
            ? `Of the ${n} annual credits, ${lead} already occurred. The number left is $${n}-${lead}=${n - lead}$.`
            : `The first successful date is the end of year ${n}. Earlier dates have lower balances.`,
        ],
        "Balances near the target",
        ["Year", "Balance", "Goal"],
        [
          [String(n - 2), amount(n - 2).toFixed(2), goal],
          [String(n - 1), lower.toFixed(2), goal],
          [String(n), upper.toFixed(2), goal],
        ],
        [
          "Display each end balance to cents.",
          "Look for the first full year above the target.",
        ],
      );
    },
  },
  {
    id: "fa-adjustable-cost",
    skill: "fa-mortgage-schedule",
    title: "What does a rate reset cost over the remaining loan?",
    goal: "Sum interest on a declining principal after a rate change.",
    reason:
      "Explain why the last few years of interest use less principal than the first few.",
    opening:
      "With equal principal payments, the same amount of borrowed money is repaid each period. Interest is charged separately on the amount outstanding at the start of that period. A rate reset changes the percentage used for later charges.",
    bridge:
      "Repay 100 dollars of principal each year on a 300-dollar loan. The opening balances are 300, 200 and 100. A rate increase of two percentage points after year one adds $0.02(200+100)=6$ dollars.",
    method: [
      "List the remaining opening balances by subtracting one principal payment at a time. Add them directly or pair the first with the last.",
      "Multiply that sum by the new rate for all remaining interest, or by the rate difference for the added cost.",
    ],
    rule: "With $n$ equal principal payments of $d$ left, the opening balances are $nd,(n-1)d,\\ldots,d$. A constant remaining rate $r$ gives interest $rdn(n+1)/2$.",
    pitfalls: [
      "An equal principal payment differs from an equal total payment. Here interest is added to each principal payment.",
      "The reset applies to future charges. A new rate leaves payments already made unchanged.",
    ],
    coach:
      "Pair the first and last balances. Ask why the average balance equals the midpoint of those two amounts.",
    video:
      "Build a staircase of opening principal. Pair opposite steps and shade only the extra interest from the reset.",
    targets: ["interest", "extra"],
    make(r, alt) {
      const d = r(8, 39) * 1000,
        n = r(3, 8),
        start = n * d,
        old = r(2, 6),
        rate = old + r(1, 4),
        sum = (d * n * (n + 1)) / 2,
        total = (sum * rate) / 100,
        extra = (sum * (rate - old)) / 100;
      return worked(
        `A mortgage has ${start} dollars left. For the next ${n} years the borrower repays ${d} dollars of principal at each year’s end plus interest on that year’s opening balance. The annual rate resets from ${old}% to ${rate}% for all remaining years.`,
        alt
          ? [
              "How many extra dollars of interest will the reset cost compared with keeping the old rate?",
              extra,
              "Dollars",
            ]
          : [
              "What is the total interest over the remaining years?",
              total,
              "Dollars",
            ],
        `Start with ${start} and subtract ${d} after each year. Each opening balance gets charged once.`,
        [
          `The first opening balance is ${start} dollars and the last is ${d}. Their average is $(${start}+${d})/2=${(start + d) / 2}$ dollars.`,
          `The sum of all ${n} opening balances is $${n}\\times${(start + d) / 2}=${sum}$. At ${rate}% that produces $${sum}\\times${rate}/100=${total}$ dollars of interest.`,
          `The increase is $${rate}-${old}=${rate - old}$ percentage points. Its cost is $${sum}\\times${rate - old}/100=${extra}$ dollars.`,
        ],
        "Interest after the reset",
        ["Year", "Opening", "Old", "New"],
        Array.from({ length: n }, (_, i): [string, number, number, number] => [
          String(i + 1),
          start - i * d,
          ((start - i * d) * old) / 100,
          ((start - i * d) * rate) / 100,
        ]),
        [
          "Opening debt drops in equal steps.",
          "Compute the old charge for each year.",
          "Add the new charges or compare the columns.",
        ],
      );
    },
  },
  {
    id: "fa-recast",
    skill: "fa-mortgage-schedule",
    title: "How large must the last payment be?",
    goal: "Apply a rate reset after a payment and find the amount due at maturity.",
    reason: "Explain why one more regular payment can leave a balance unpaid.",
    opening:
      "Maturity is the date when all remaining debt must be settled. Interest is charged before the payment in this schedule. When a loan’s rate changes, each new charge uses both the new rate and the remaining principal.",
    bridge:
      "Start with 1,000 dollars, add 5% interest and pay 550. The remaining 500 grows at a reset rate of 8% to 540. That final payment is 10 less than the first.",
    method: [
      "Grow the opening principal by the first period’s factor. Subtract the actual payment.",
      "Apply the reset factor to that smaller balance. Subtract any scheduled payment to find the remaining shortfall.",
    ],
    rule: "For opening principal $B$, first rate $r$, payment $A$ and later rate $s$, the entire next payoff is $(B(1+r)-A)(1+s)$. An extra dollar in the first payment reduces that payoff by $1+s$ dollars.",
    pitfalls: [
      "Subtract the first payment before multiplying by the reset factor.",
      "If the question asks for the amount still due after a second payment, subtract that payment from the full payoff.",
    ],
    coach:
      "Ask what happens to the last bill if the first payment rises by 100 dollars.",
    video:
      "Walk left to right along two interest periods. Mark the first payment before the rate changes, then expose any unpaid remainder.",
    targets: ["payoff", "shortfall"],
    make(r, alt) {
      const b = r(5, 42) * 10000,
        first = r(2, 6),
        second = first + r(1, 5),
        payment = (b * first) / 100 + r(5, 119) * 100,
        mid = b + (b * first) / 100 - payment,
        last = mid + (mid * second) / 100;
      return worked(
        `A mortgage balance is ${b} dollars. At the end of this year add ${first}% interest, then subtract a payment of ${payment} dollars. The remaining amount accrues ${second}% interest over the final year before any further payment.`,
        alt
          ? [
              "If the borrower repeats the same payment at the end of the final year, how many dollars are still due?",
              last - payment,
              "Dollars",
            ]
          : [
              "What single payment at the end of the final year clears the debt?",
              last,
              "Dollars",
            ],
        `First charge ${first}% on ${b}. Subtract the payment before using ${second}%.`,
        [
          `First interest is $${b}\\times${first}/100=${(b * first) / 100}$ dollars. The unpaid amount becomes $${b}+${(b * first) / 100}-${payment}=${mid}$ dollars.`,
          `Final interest is $${mid}\\times${second}/100=${last - mid}$ dollars. The payoff is $${mid}+${last - mid}=${last}$ dollars.`,
          `Repeating the smaller payment would leave $${last}-${payment}=${last - payment}$ dollars unpaid.`,
        ],
        "Charges before payment",
        ["Year", "Opening", "Charge", "Due"],
        [
          ["First", b, (b * first) / 100, b + (b * first) / 100],
          ["Final", mid, last - mid, last],
        ],
        [
          "Carry the unpaid balance into the final year.",
          "Each period has its own interest rate.",
          "The final amount due is the payoff before further payments.",
        ],
      );
    },
  },
  {
    id: "fa-credit-tier",
    skill: "fa-credit",
    title: "How does a rate offer affect borrowing power?",
    document: true,
    goal: "Compare the principal affordable at two quoted payment factors.",
    reason:
      "Explain why credit history alone cannot determine the amount a lender will approve.",
    opening:
      "A credit score summarizes features of a credit record. A lender can use it with other information to decide which offer to quote. A payment factor states a monthly charge for each thousand dollars borrowed. The score bands and offers here are invented for the example.",
    bridge:
      "With a 600-dollar monthly limit, a quote of 10 dollars per thousand supports 60,000 dollars of borrowing. At 12 per thousand, the same monthly limit supports 50,000 dollars.",
    method: [
      "Read the factor for each quoted band. Divide the payment budget by the monthly price per thousand.",
      "Keep whole thousands if the lender requires them. Multiply by 1,000 to report principal, and compare principals at the same term and budget.",
    ],
    rule: "With payment budget $B$ and factor $f>0$ dollars per thousand, the largest whole-thousand principal is $1000\\lfloor B/f\\rfloor$. The floor symbol means take the greatest integer at or below the quotient.",
    pitfalls: [
      "A payment factor in dollars per thousand is not an annual percentage rate.",
      "The table quotes terms for this situation. It cannot tell you how many score points a single action will change.",
    ],
    coach:
      "Ask which of the quoted factors makes each borrowed thousand cost more, and how that limits the size of the loan.",
    video:
      "Hold the monthly budget fixed. Fill it with payment blocks of two sizes and count how many thousands fit each offer.",
    targets: ["principal", "change"],
    make(r, alt) {
      const pay = r(60, 220) * 10,
        a = r(7, 13),
        b = a + r(2, 6),
        x = Math.floor(pay / b) * 1000,
        y = Math.floor(pay / a) * 1000;
      return worked(
        `Two fictional score bands give the monthly charges shown per thousand dollars borrowed for the same term. A lender allows whole thousands only. The monthly payment limit is ${pay} dollars. Assume all other requirements are met.`,
        alt
          ? [
              "How many more dollars can be borrowed in the higher score band than in the lower band?",
              y - x,
              "Dollars",
            ]
          : [
              "What is the largest principal in dollars allowed in the lower score band?",
              x,
              "Dollars",
            ],
        `Divide ${pay} by the charge listed for each thousand dollars. Keep only whole thousands.`,
        [
          `In the lower band, ${x / 1000} thousands cost $${x / 1000}\\times${b}=${(x * b) / 1000}$ dollars monthly. One more thousand would cost ${(x * b) / 1000 + b} dollars monthly in total.`,
          `In the higher band, $${y / 1000}\\times${a}=${(y * a) / 1000}$ dollars fits. Another thousand would bring the payment to ${(y * a) / 1000 + a} dollars.`,
          `That gives principal limits of ${x} and ${y} dollars. The difference is $${y}-${x}=${y - x}$ dollars.`,
        ],
        "Principal at the payment cap",
        ["Band", "Charge", "Count", "Loan"],
        [
          ["Lower", b, x / 1000, x],
          ["Higher", a, y / 1000, y],
        ],
        [
          "The charge is per thousand dollars.",
          "Count only thousands the budget supports.",
          "Convert the counts to principal in dollars.",
        ],
        document(
          "Monthly dollars per thousand",
          ["Score", "Charge"],
          [
            ["Lower", b],
            ["Higher", a],
          ],
        ),
      );
    },
  },
  {
    id: "fa-student-loan",
    skill: "fa-credit",
    title: "What is the value of an interest subsidy?",
    goal: "Compare education loans with different fee and interest arrangements.",
    reason:
      "Explain why a smaller annual rate may leave more to repay when school ends.",
    opening:
      "A subsidy covers part of a cost. In this model a sponsor pays a student’s interest during school. Another loan has a lower rate but the student owes the interest when school ends. Both lenders advance the same amount and collect an upfront fee separately.",
    bridge:
      "Borrow 1,000 dollars for two years. A 5% simple-interest loan adds 100 dollars if the student pays the interest. A sponsor covering all interest avoids the 100 dollars. If that option costs 30 more in fees, its net saving is 70.",
    method: [
      "Multiply each loan’s principal, annual rate and years to find simple interest. Separate the sponsor’s share from the student’s share.",
      "For each offer, add only the student’s interest and upfront fee to principal. Compare totals at the same payoff date.",
    ],
    rule: "For amount $P$, rate $r$, years $t$, sponsor share $s$ and fee $F$, combined student payments under these terms are $P+Prt(1-s)+F$. This model assumes no compounding or interim principal payments.",
    pitfalls: [
      "A higher stated rate does not raise the student’s cost during a fully subsidized period.",
      "An upfront fee paid separately belongs in total cost. It does not earn interest in this example.",
    ],
    coach:
      "Remove one year of the subsidy. Ask which total changes and by how much.",
    video:
      "Split the first interest strip between sponsor and student. Keep both upfront fees visible as the two payoff dates line up.",
    targets: ["saving", "covered"],
    make(r, alt) {
      const principal = r(4, 24) * 1000,
        t = r(2, 5),
        low = r(3, 7),
        high = low + r(1, 3),
        f = r(5, 18) * 10,
        g = r(1, 4) * 10,
        interest = (principal * low * t) / 100,
        paid = (principal * high * t) / 100;
      return worked(
        `Two student loans each advance ${principal} dollars for ${t} years at simple interest. A sponsor covers all interest on the ${high}% loan with an upfront fee of ${f} dollars. The student pays all interest on the ${low}% loan with an upfront fee of ${g} dollars. Fees are separate and principal is due at graduation.`,
        alt
          ? [
              "How many dollars of interest does the sponsor cover?",
              paid,
              "Dollars",
            ]
          : [
              "Including fees, how many dollars does the student save with the sponsored loan through graduation?",
              interest + g - f,
              "Dollars",
            ],
        `For each loan multiply ${principal} by its annual rate and ${t} years. Who owes each charge?`,
        [
          `The sponsor pays $${principal}\\times${high}/100\\times${t}=${paid}$ dollars. The student pays principal and fee totaling ${principal + f} dollars.`,
          `The other loan adds $${principal}\\times${low}/100\\times${t}=${interest}$ dollars of interest. With principal and fee the student pays ${principal + interest + g} dollars.`,
          `The student saves $${principal + interest + g}-${principal + f}=${interest + g - f}$ dollars. The sponsor’s contribution differs from this saving because the fees and rates differ.`,
        ],
        "Student costs before principal",
        ["Offer", "Fee", "Interest", "Total"],
        [
          ["Sponsor", f, 0, f],
          ["Other", g, interest, g + interest],
        ],
        [
          "Count the fees paid directly by the student.",
          "Only the second loan bills interest to the student.",
          "Equal principal cancels when comparing costs.",
        ],
      );
    },
  },
];
