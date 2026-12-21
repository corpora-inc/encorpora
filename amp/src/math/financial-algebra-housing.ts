import { article } from "./agreement";
import { worked, type FinanceTask } from "./financial-algebra-kit";

export const housing: FinanceTask[] = [
  {
    id: "fa-closing-costs",
    skill: "fa-housing",
    title: "How much cash is due at closing?",
    goal: "Calculate mortgage fees charged on different amounts.",
    reason:
      "Distinguish money that buys a share of the home from fees paid to complete the purchase.",
    opening:
      "A mortgage is a loan secured by a home. The down payment is the part of the price the buyer pays upfront. Closing is the transfer of ownership. An origination fee pays for arranging the loan, and a discount point costs 1% of the loan to obtain a lower rate.",
    bridge:
      "For a 100,000-dollar home with 20,000 down, the loan is 80,000 dollars. One point costs 800 dollars. A separate 200-dollar recording charge brings fees to 1,000 dollars and cash due to 21,000.",
    method: [
      "Subtract the down payment from the price. Apply points and loan-based fees to that borrowed amount.",
      "Add flat charges to obtain fees. Add the down payment only when finding total cash needed.",
    ],
    rule: "For price $V$, down payment $D$, combined loan-based fee rate $r$ and fixed charges $F$, closing fees are $r(V-D)+F$. The loan starts at $V-D$ if all fees are paid upfront.",
    pitfalls: [
      "The property price and the loan amount differ whenever there is a down payment.",
      "A point describes an upfront price. The lender must separately state how much the interest rate changes.",
    ],
    coach:
      "Ask which charges would shrink if the buyer doubled the down payment.",
    video:
      "Split a purchase price into down payment and loan. Attach two fee arrows to the loan, then assemble a cash-to-close receipt.",
    targets: ["cash", "fees"],
    difficulty: -1,
    make(r, alt) {
      const price = r(18, 59) * 10000,
        down = r(2, 8) * 10000,
        loan = price - down,
        points = r(2, 3),
        fixed = r(3, 46) * 25,
        orig = loan / 100,
        fees = (points + 1) * orig + fixed;
      return worked(
        `A home costs ${price} dollars with ${down} dollars down. Upfront fees are 1% of the loan for origination, ${points} discount points at 1% of the loan each and ${article(fixed)} ${fixed}-dollar recording fee.`,
        alt
          ? ["How much are the fees alone?", fees, "Dollars"]
          : [
              "How much cash is due for the down payment and fees together?",
              down + fees,
              "Dollars",
            ],
        `Subtract ${down} from ${price} before computing any percentages.`,
        [
          `The loan is $${price}-${down}=${loan}$ dollars. One percent is ${orig} dollars.`,
          `Origination costs ${orig} dollars and points cost $${points}\\times${orig}=${points * orig}$. With recording, fees total $${orig}+${points * orig}+${fixed}=${fees}$ dollars.`,
          `Cash due is $${down}+${fees}=${down + fees}$ dollars. Only ${down} of that goes toward the purchase price.`,
        ],
        "Fees in dollars",
        ["Charge", "Amount", "Running"],
        [
          ["Loan", orig, orig],
          ["Points", points * orig, orig * (1 + points)],
          ["Record", fixed, fees],
        ],
        [
          "Separate loan-based charges from the flat fee.",
          "The last total excludes the down payment.",
        ],
      );
    },
  },
  {
    id: "fa-debt-limit",
    skill: "fa-housing",
    title: "Which payment limit is tighter?",
    goal: "Apply housing and total debt limits together.",
    reason:
      "Identify the constraint that rules out the next dollar of housing expense.",
    opening:
      "A front-end ratio divides monthly housing cost by gross monthly income, the amount before deductions. A total debt-to-income ratio also includes other required debt payments in the numerator. A lender can set a separate ceiling for each ratio.",
    bridge:
      "Suppose housing can use 30% of 4,000 dollars and all debt can use 40%. Housing alone can reach 1,200 dollars. With 500 dollars of other debt payments, only $1600-500=1100$ dollars fit both limits.",
    method: [
      "Multiply gross income by each allowed fraction. Subtract other payments from the total debt cap only.",
      "Choose the smaller remaining housing amount. To find room for other payments at a given housing cost, subtract that cost from the total cap.",
    ],
    rule: "For income $I$, housing cap rate $h$, total cap rate $d$ and other debt payments $P$, housing must satisfy $H\\le\\min(hI,dI-P)$. If $dI<P$, even zero housing cost fails.",
    pitfalls: [
      "Use amounts for the same month. A loan balance and its monthly payment have different roles.",
      "The total cap includes housing. Spending all of it on housing can leave no room for other debt.",
    ],
    coach:
      "Ask the learner to test one dollar above the proposed maximum against both ratios.",
    video:
      "Show two budget bars. Fill part of the total-debt bar with other payments, then extend housing until one bar fills.",
    targets: ["housing", "other"],
    make(r, alt) {
      const income = r(36, 99) * 100,
        h = r(24, 33),
        d = h + r(7, 14),
        front = (income * h) / 100,
        total = (income * d) / 100,
        p = r(18, 95) * 10,
        max = Math.min(front, total - p),
        cost = front - r(3, 22) * 10;
      return worked(
        `Gross income is ${income} dollars a month. Housing may use at most ${h}% of income. Housing plus all other monthly debt payments may use at most ${d}%.`,
        alt
          ? [
              `With ${cost} dollars in monthly housing, how much can other debt payments total at most?`,
              total - cost,
              "Dollars",
            ]
          : [
              `With ${p} dollars in other monthly debt payments, what is the largest housing payment allowed?`,
              max,
              "Dollars",
            ],
        `Find both percentage limits in dollars using the same income of ${income}.`,
        [
          `Housing alone is capped at $${income}\\times${h}/100=${front}$ dollars. Total debt payments are capped at $${income}\\times${d}/100=${total}$ dollars.`,
          alt
            ? `Housing of ${cost} dollars fits its own limit. Other debt payments can use the remaining $${total}-${cost}=${total - cost}$ dollars.`
            : `Other payments leave $${total}-${p}=${total - p}$ dollars under the total cap. The smaller of ${front} and ${total - p} is ${max} dollars.`,
          alt
            ? `One dollar more would bring the total to ${total + 1} dollars, above the limit.`
            : `At ${max} dollars of housing the total is $${max}+${p}=${max + p}$ dollars. At least one cap is exactly full.`,
        ],
        "Monthly payment limits",
        ["Limit", "Rate", "Dollars"],
        [
          ["Home", h + "%", front],
          ["Total", d + "%", total],
        ],
        [
          "Use the same gross income for both limits.",
          "Leave room under the total cap for other payments.",
        ],
      );
    },
  },
  {
    id: "fa-equity",
    skill: "fa-housing",
    title: "How much of a home’s value is equity?",
    goal: "Calculate combined loan-to-value and equity with two outstanding loans.",
    reason: "Explain why a change in appraised value affects both quantities.",
    opening:
      "An appraisal estimates what a home is worth. Equity is that value minus debts secured by the home. Loan-to-value (LTV) compares the first mortgage balance with the value. Combined LTV includes the other loans secured by the same home.",
    bridge:
      "A home worth 200,000 dollars has 120,000 due on a first loan and 20,000 on a second. The first loan accounts for 60% of the value. Together they account for 70%, leaving 60,000 dollars of equity.",
    method: [
      "Add the unpaid balances of the loans secured by the home.",
      "Divide by the current value for combined LTV. Subtract the combined debt from that value for equity in dollars.",
    ],
    rule: "At value $V>0$ with loans $A$ and $B$, the combined ratio is $(A+B)/V$ and equity is $V-A-B$. A ratio above 1 means equity is negative.",
    pitfalls: [
      "Use the current estimate of value, even when a different purchase price is available.",
      "A second mortgage reduces equity too. Excluding it overstates what the owner could keep in a sale before costs.",
    ],
    coach:
      "Hold both debts fixed and lower the appraisal. Ask what value gives exactly zero equity.",
    video:
      "Place both secured loans on a value bar and slide the right edge past total debt to show negative equity.",
    targets: ["equity", "combined"],
    make(r, alt) {
      const v = r(15, 65) * 10000,
        a = r(58, 93),
        b = r(4, 19),
        first = (v * a) / 100,
        second = (v * b) / 100,
        debt = first + second;
      return worked(
        `A home appraises for ${v} dollars. The unpaid first mortgage is ${first} dollars. A second loan secured by the home has ${second} dollars unpaid. These are its only debts.`,
        alt
          ? ["What is the combined loan-to-value percentage?", a + b, "Percent"]
          : [
              "What is the equity in dollars? Use a negative number if debt exceeds value.",
              v - debt,
              "Dollars",
            ],
        `Include both the ${first}-dollar loan and the ${second}-dollar loan before comparing with the appraisal.`,
        [
          `The first mortgage uses $${first}\\div${v}\\times100=${a}$ percent of the value. The second adds ${b} percentage points.`,
          `Total debt is $${first}+${second}=${debt}$ dollars. Combined LTV is $${debt}\\div${v}\\times100=${a + b}$ percent.`,
          `Equity is $${v}-${debt}=${v - debt}$ dollars. ${debt > v ? "The loans exceed the appraisal." : debt === v ? "Debt exactly equals value." : "The appraisal exceeds debt."}`,
        ],
        "Debt against home value",
        ["Loan", "Balance", "Share"],
        [
          ["First", first, a + "%"],
          ["Second", second, b + "%"],
          ["Both", debt, a + b + "%"],
        ],
        [
          "Add both secured balances.",
          "Each share uses the same appraised value.",
        ],
      );
    },
  },
  {
    id: "fa-balloon",
    skill: "fa-housing",
    title: "What is due in the balloon payment?",
    goal: "Calculate a final payment that clears a remaining mortgage balance.",
    reason: "Separate the last payment from the cost of borrowing.",
    opening:
      "A balloon payment is a large final payment that clears debt left after smaller payments. An interest-only payment covers the new interest and leaves principal unchanged.",
    bridge:
      "A loan of 1,000 dollars charges 5% each year. Two interest-only payments of 50 dollars leave 1,000 due. At the end of year three the last payment includes another 50 dollars of interest, so it is 1,050.",
    method: [
      "Track principal through the interest-only years. Compute the last year’s charge using its stated rate.",
      "Add principal to the last charge for the balloon. For lifetime interest, add the charges from every year and leave out the principal.",
    ],
    rule: "For principal $P$, rate $r$ for $n$ interest-only years and final-year rate $s$, the balloon is $P(1+s)$ and total interest is $P(nr+s)$.",
    pitfalls: [
      "The final year adds interest even though that year also clears principal.",
      "Counting the return of principal as interest overstates the financing cost.",
    ],
    coach:
      "Ask why an interest-only payment can be smaller but leave a much larger last payment.",
    video:
      "Carry the same debt bar through several annual payments. Change the rate for the final year and attach that charge to the principal.",
    targets: ["balloon", "interest"],
    make(r, alt) {
      const loan = r(60, 389) * 1000,
        rate = r(3, 7),
        n = r(2, 8),
        last = rate + r(1, 4),
        i = (loan * rate) / 100,
        j = (loan * last) / 100;
      return worked(
        `${article(loan, true)} ${loan}-dollar mortgage requires interest-only payments at ${rate}% annually for ${n} years. In the following year the rate rises to ${last}%. A single payment at that year’s end clears principal and that year’s interest.`,
        alt
          ? [
              "What is the total interest paid over all years?",
              n * i + j,
              "Dollars",
            ]
          : ["How large is the final balloon payment?", loan + j, "Dollars"],
        `Paying only interest leaves ${loan} dollars of principal. Which rate applies in the final year?`,
        [
          `Each early payment is $${loan}\\times${rate}/100=${i}$ dollars. They cover $${n}\\times${i}=${n * i}$ dollars of interest without reducing debt.`,
          `Final interest is $${loan}\\times${last}/100=${j}$ dollars. The balloon is $${loan}+${j}=${loan + j}$ dollars.`,
          `All interest together is $${n * i}+${j}=${n * i + j}$ dollars.`,
        ],
        "What the payments cover",
        ["Years", "Interest", "Principal"],
        [
          ["Early", n * i, 0],
          ["Last", j, loan],
          ["All", n * i + j, loan],
        ],
        [
          "Add the charges for all years in each period.",
          "Only the last payment clears principal.",
        ],
      );
    },
  },
  {
    id: "fa-own-or-rent",
    skill: "fa-housing",
    title: "When do renting and owning cost the same?",
    goal: "Solve a rent-versus-buy comparison that includes resale proceeds.",
    reason: "Explain how a longer stay changes the comparison.",
    opening:
      "A cash purchase ties up money, part of which can come back when the owner sells. For a cost comparison, net resale proceeds are the money left after selling costs. Use both purchase and resale amounts over the same length of stay.",
    bridge:
      "Buy equipment for 500 dollars and resell for 380. The 120-dollar difference plus 10 dollars a month to maintain it competes with renting for 30 a month. Saving 20 each month covers 120 in six months.",
    method: [
      "Subtract expected net resale proceeds from the upfront cost. Subtract ownership expenses per month from rent per month.",
      "Divide the unrecovered upfront cost by the monthly saving for the tie. For a particular stay, compare the two costs at that many months.",
    ],
    rule: "With purchase price $P$, fixed net resale $S$, monthly ownership cost $c$ and rent $r>c$, equal cost solves $P-S+cm=rm$. Different resale assumptions change the solution.",
    pitfalls: [
      "Including the entire purchase price without returning the resale proceeds treats the asset as worthless at the end.",
      "A fixed resale estimate is an assumption. Changing prices or earnings on unused cash can move the tie.",
    ],
    coach:
      "Ask how many more months it takes to break even if resale falls by exactly one month’s savings.",
    video:
      "Start the ownership line at purchase less resale. Move the resale slider and observe the crossing with rent.",
    targets: ["tie", "advantage"],
    difficulty: 1,
    make(r, alt) {
      const cost = r(6, 19) * 50,
        s = r(4, 23) * 50,
        rent = cost + s,
        months = r(14, 85),
        price = r(13, 42) * 10000,
        sale = price - months * s,
        t = months + r(3, 38);
      return worked(
        `Rent is ${rent} dollars a month. Buying a home for ${price} dollars in cash costs another ${cost} dollars monthly. Assume a net resale of ${sale} dollars at any move date and ignore other costs and investment returns.`,
        alt
          ? [
              `Over ${t} months, how much less does owning cost?`,
              s * (t - months),
              "Dollars",
            ]
          : [
              "After how many months are the two net costs equal?",
              months,
              "Months",
            ],
        `Find the part of ${price} dollars that resale will not recover. Compare it with the monthly saving.`,
        [
          `The unrecovered cost is $${price}-${sale}=${price - sale}$ dollars. Each month of owning saves $${rent}-${cost}=${s}$ dollars before that cost.`,
          `The tie comes after $${price - sale}\\div${s}=${months}$ months. Both net costs then equal ${months * rent} dollars.`,
          alt
            ? `The additional $${t}-${months}=${t - months}$ months save $${t - months}\\times${s}=${s * (t - months)}$ dollars.`
            : `After the tie, each extra month favors ownership by ${s} dollars under these assumptions.`,
        ],
        "Net cost in dollars",
        ["Months", "Rent", "Own"],
        [
          ["0", 0, price - sale],
          [String(months), months * rent, months * rent],
          [String(t), t * rent, price - sale + t * cost],
        ],
        [
          "Rent accumulates at a constant monthly rate.",
          "Ownership starts higher but rises more slowly.",
        ],
      );
    },
  },
  {
    id: "fa-mortgage-points",
    skill: "fa-housing",
    title: "What does a lower mortgage rate save?",
    goal: "Compare the full cost of two mortgage offers with different points.",
    reason: "Explain when the lower payment justifies paying more upfront.",
    opening:
      "A lender may offer a lower interest rate in exchange for discount points paid upfront. One point costs 1% of the amount borrowed. A full-term comparison includes both the points and all payments needed to clear each loan.",
    bridge:
      "On a 100,000-dollar loan, paying two points costs 2,000 dollars. A monthly saving of 20 dollars over 120 payments adds up to 2,400. The borrower saves 400 dollars overall.",
    method: [
      "Multiply principal by the point percentage. Multiply the monthly payment difference by the number of payments.",
      "Subtract the cost of points from payment savings. A positive result favors the lower-rate offer over the full term.",
    ],
    rule: "For principal $P$, $k$ points, payment reduction $d$ and $n$ payments, net saving is $nd-kP/100$. Selling early also requires comparing the outstanding balances.",
    pitfalls: [
      "Use the loan principal for each point. A separate down payment does not earn a rate discount in this model.",
      "Do not add interest again to payments that already include it.",
    ],
    coach:
      "Ask how the conclusion could change if a borrower sells long before the last payment.",
    video:
      "Pair two equal-length payment strips. Gather their monthly differences into a pile, then remove the upfront points.",
    targets: ["saving", "total"],
    make(r, alt) {
      const loan = r(12, 46) * 10000,
        points = r(2, 3),
        months = r(12, 25) * 12,
        fee = (points * loan) / 100,
        low = Math.ceil(loan / months) + r(35, 93) * 10,
        diff = Math.ceil(fee / months) + r(4, 37),
        high = low + diff;
      return worked(
        `Two fixed-rate mortgages of ${loan} dollars each run for ${months} monthly payments. The higher rate costs ${high} dollars monthly with no points. The lower costs ${low} dollars monthly plus ${points} upfront points at 1% of principal each. Payments include interest and clear the loans. No other fees apply.`,
        alt
          ? [
              "What is the total of payments and points for the lower rate?",
              low * months + fee,
              "Dollars",
            ]
          : [
              "How much does the lower rate save over the full term after paying for points?",
              months * diff - fee,
              "Dollars",
            ],
        `Find the price of ${points} points using ${loan} dollars, then compare it with the full term’s payment difference.`,
        [
          `Points cost $${points}\\times${loan}/100=${fee}$ dollars. The lower payment saves $${high}-${low}=${diff}$ dollars each month.`,
          `The lower rate costs $${months}\\times${low}+${fee}=${months * low + fee}$ dollars with points. The higher costs $${months}\\times${high}=${months * high}$ dollars.`,
          `Net savings are $${months}\\times${diff}-${fee}=${months * diff - fee}$ dollars over the full term.`,
        ],
        "Total dollars paid",
        ["Rate", "Payments", "Fees", "Total"],
        [
          ["High", months * high, 0, months * high],
          ["Low", months * low, fee, months * low + fee],
        ],
        [
          "Multiply each payment by the full count.",
          "Charge points just once.",
          "Compare the two totals.",
        ],
      );
    },
  },
];
