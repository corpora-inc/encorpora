import { worked, type FinanceTask } from "./financial-algebra-kit";

export const savings: FinanceTask[] = [
  {
    id: "fa-continuous",
    skill: "fa-savings",
    title: "What is a future amount worth today?",
    goal: "Use a continuous growth factor in either direction.",
    reason:
      "Explain how compounding frequency changes the factor over a fixed time.",
    opening:
      "Present value means the deposit today. Future value means the amount at a later date. Compounding credits interest on earlier interest. Continuous compounding is the limiting model as the number of crediting periods grows without bound.",
    bridge:
      "At 10% for a year, yearly compounding multiplies by 1.10. Two half-year credits multiply by $1.05^2=1.1025$. Continuous growth gives approximately 1.1052. Using that rounded factor, 100 dollars today become 110.52, and dividing by 1.1052 goes back.",
    method: [
      "Match the factor to the full time and rate. Multiply to move a deposit forward.",
      "To find a deposit, divide the goal by that same factor. Check that the earlier amount is smaller for a positive rate and time.",
    ],
    rule: "For yearly rate $r$ and $t$ years, simple interest gives $P(1+rt)$ and $n$ credits a year give $P(1+r/n)^{nt}$. The periodic formula’s continuous-compounding limit as $n$ grows is $Pe^{rt}$, where $e\\approx2.71828$. Thus $P=A/e^{rt}$ for future amount $A$.",
    pitfalls: [
      "A factor for the full term already includes all years. Raising it to another power repeats the term.",
      "Reversing growth requires division. Subtracting the same percent from a larger balance uses a different base.",
    ],
    coach:
      "Use the two amounts to trace forward and backward arrows. Ask what operation each arrow needs.",
    video:
      "Show a simple-interest line and three growth curves from the same deposit. Zoom in on the factors, then trace a goal back to today.",
    targets: ["present", "future"],
    make(r, alt) {
      const p = 10000 * r(1, 19),
        rate = r(2, 8),
        years = r(2, 12),
        scaled = Math.round(Math.exp((rate * years) / 100) * 10000),
        factor = (scaled / 10000).toFixed(4),
        a = (p / 10000) * scaled;
      return worked(
        `A savings model compounds continuously at ${rate}% per year for ${years} years. For the whole term, use the rounded growth factor ${factor} exactly. There are no other deposits or withdrawals.`,
        alt
          ? [`What future balance comes from ${p} dollars today?`, a, "Dollars"]
          : [`What deposit today reaches ${a} dollars?`, p, "Dollars"],
        `The factor ${factor} takes today’s amount forward. Decide which end of that multiplication is missing.`,
        [
          `The exponent is annual rate times years, $${rate}/100\\times${years}=${(rate * years) / 100}$. The stated factor approximates $e^{${(rate * years) / 100}}$.`,
          alt
            ? `Multiply once for the entire term. $${p}\\times${factor}=${a}$ dollars.`
            : `Divide to undo growth. $${a}\\div${factor}=${p}$ dollars today.`,
          `The interest is the gap, $${a}-${p}=${a - p}$ dollars. Adding that to the deposit recovers the future balance.`,
        ],
        "One deposit over time",
        ["Year", "Balance", "Gain"],
        [
          ["0", p, 0],
          [String(years), a, a - p],
        ],
        [
          "The term factor connects these two balances.",
          "Subtract the deposit to isolate interest.",
        ],
      );
    },
  },
  {
    id: "fa-deposit-series",
    skill: "fa-savings",
    title: "How long does each deposit grow?",
    goal: "Calculate the future value of a series of equal deposits.",
    reason: "Explain why depositing at the beginning changes the result.",
    opening:
      "An annuity is a series of equal payments at equal intervals. For savings, each deposit earns interest only after it arrives. A timeline shows how many growth periods each deposit receives.",
    bridge:
      "Deposit 100 dollars at each year’s end for two years at 5%. At the second year’s end, the first deposit is worth 105 and the new one 100. Together they make 205. Moving both deposits one year earlier multiplies that total by 1.05.",
    method: [
      "Mark the valuation date. Count complete interest periods from each deposit to that date.",
      "Multiply each deposit by its growth factor and add the results. For interest alone subtract the total cash deposited.",
    ],
    rule: "With end-of-period deposit $D$, rate $r>0$ and $n$ deposits, the balance just after the last deposit is $D\\sum_{k=0}^{n-1}(1+r)^k=D((1+r)^n-1)/r$. Beginning-of-period deposits earn one extra factor $1+r$ by the same date.",
    pitfalls: [
      "The last deposit at the valuation instant earns no interest yet.",
      "Giving the full term to the entire sum overstates growth on later deposits.",
    ],
    coach:
      "Point to the newest deposit. Ask which term of the sum belongs to it and why its exponent is zero.",
    video:
      "Stack three deposit strips on a timeline. Grow only the strips already present as each year ends, then isolate the interest.",
    targets: ["balance", "interest"],
    difficulty: 1,
    make(r, alt) {
      const d = r(1, 38) * 2500,
        rate = 2 * r(1, 5),
        i = (d * rate) / 100,
        j = ((d + i) * rate) / 100,
        total = 3 * d + 2 * i + j;
      return worked(
        `A saver starts with zero and deposits ${d} dollars at the end of each of three years. The account credits ${rate}% annually just before each deposit.`,
        alt
          ? [
              "How much interest has accumulated just after the third deposit?",
              total - 3 * d,
              "Dollars",
            ]
          : [
              "What is the balance just after the third deposit?",
              total,
              "Dollars",
            ],
        `The newest ${d}-dollar deposit has no time to grow. Count periods for the other two.`,
        [
          `The first deposit earns $${d}\\times${rate}/100=${i}$ dollars once, then $${d + i}\\times${rate}/100=${j}$ dollars on the larger balance. It ends at ${d + i + j} dollars.`,
          `The second deposit grows once to ${d + i} dollars. The third contributes exactly ${d}. The balance is $${d + i + j}+${d + i}+${d}=${total}$ dollars.`,
          `Deposits total $3\\times${d}=${3 * d}$ dollars, leaving $${total}-${3 * d}=${total - 3 * d}$ dollars of interest.`,
        ],
        "Value at the third deposit",
        ["Deposit", "Years", "Value", "Gain"],
        [
          ["First", 2, d + i + j, i + j],
          ["Second", 1, d + i, i],
          ["Third", 0, d, 0],
        ],
        [
          "Count the years each deposit earns interest.",
          "Use one growth factor per year.",
          "Add the gains to find total interest.",
        ],
      );
    },
  },
  {
    id: "fa-price-index",
    skill: "fa-savings",
    title: "How much buying power does a raise preserve?",
    goal: "Compute a price index for a fixed basket and the income needed to keep pace.",
    reason: "Explain why prices of frequently purchased items count more.",
    opening:
      "A consumer price index compares the cost of a basket of goods with its cost in a base period. Give the base basket an index of 100. Holding quantities fixed lets the index measure changes in prices alone.",
    bridge:
      "Two loaves at 3 dollars each and one carton at 4 cost 10 dollars. If each loaf rises to 4 dollars, the basket costs 12. The index is $100\\times12/10=120$, a 20% rise.",
    method: [
      "Multiply each price by its basket quantity for each date. Add costs separately for the two dates.",
      "Divide the new cost by the base cost. Multiply by 100 for the index or by the old income for equally strong buying power.",
    ],
    rule: "For costs $C_0>0$ and $C_1$, the index is $100C_1/C_0$. Income $Y$ buys the same number of baskets at the new prices if it rises to $YC_1/C_0$.",
    pitfalls: [
      "A plain average of item price changes misses the quantities and original costs.",
      "An index of 108 means an 8% increase from the base. Index points and percent changes differ when the comparison begins away from 100.",
    ],
    coach:
      "Double just the number of loaves. Ask whether the new basket gives more or less weight to bread.",
    video:
      "Keep basket quantities still and swap price labels. Stack two receipts and rescale income until it buys the same basket count.",
    targets: ["index", "income"],
    difficulty: -1,
    make(r, alt) {
      const n = r(3, 8),
        scale = r(1, 3),
        base = 100 * scale,
        food = scale * r(2, 7),
        pass = base - n * food,
        newFood = food + scale * r(1, 3),
        newPass = pass + scale * r(-8, 18),
        now = n * newFood + newPass,
        index = now / scale,
        income = base * r(9, 28);
      return worked(
        `A fixed basket holds ${n} meals and one transit pass. In the base month meals cost ${food} dollars each and the pass costs ${pass} dollars. This month meals cost ${newFood} dollars each and the pass costs ${newPass} dollars.`,
        alt
          ? [
              `What monthly income buys as many baskets as ${income} dollars bought in the base month?`,
              (income * now) / base,
              "Dollars",
            ]
          : [
              "With the base month set to 100, what is this month’s price index?",
              index,
              "Index",
            ],
        `Price the same ${n} meals and one pass in each month before dividing the totals.`,
        [
          `Base cost is $${n}\\times${food}+${pass}=${base}$ dollars. Current cost is $${n}\\times${newFood}+${newPass}=${now}$ dollars.`,
          `The index is $100\\times${now}/${base}=${index}$. The new basket costs ${index}% of its original price.`,
          alt
            ? `The old income bought $${income}/${base}=${income / base}$ baskets. Buying that many now requires $${income / base}\\times${now}=${(income * now) / base}$ dollars.`
            : `The cost changed by $${index}-100=${index - 100}$ percent of the base cost.`,
        ],
        "Same basket, two dates",
        ["Month", "Meals", "Pass", "Total"],
        [
          ["Base", n * food, pass, base],
          ["Now", n * newFood, newPass, now],
        ],
        [
          "Multiply by the number of meals.",
          "Count one pass at each date.",
          "Compare totals with the base month.",
        ],
      );
    },
  },
  {
    id: "fa-exchange",
    skill: "fa-investment",
    title: "Which way does an exchange rate go?",
    goal: "Convert a currency amount after accounting for a service fee.",
    reason: "Use units to decide whether to multiply or divide.",
    opening:
      "An exchange rate gives one currency per unit of another. A fixed service fee reduces the amount available to exchange. Keep the fee in its original currency until you know which amount it belongs to.",
    bridge:
      "At 8 pesos per dollar, bringing 22 dollars and paying a 2-dollar fee leaves 20 dollars to exchange. Those buy 160 pesos. To work backward, divide 160 by 8 and add the fee.",
    method: [
      "Read the rate with its units. Subtract a fee taken before exchange from the amount brought in.",
      "Multiply dollars by pesos per dollar to get pesos. To start with a peso target, divide by the rate, then add the fee back in dollars.",
    ],
    rule: "For $r$ pesos per dollar, fee $f$ in dollars and $d\\ge f$ dollars brought in, the customer receives $p=r(d-f)$ pesos. The inverse is $d=p/r+f$.",
    pitfalls: [
      "Subtracting a dollar fee directly from pesos mixes units.",
      "A fixed fee changes the effective rate more on a small exchange than on a large one.",
    ],
    coach:
      "Ask how many pesos a dollar buys before fees, then why doubling the dollars brought in can more than double the pesos received.",
    video:
      "Cross out dollar units in the forward conversion and peso units in reverse. Keep the fee on the dollar side.",
    targets: ["pesos", "dollars"],
    difficulty: -1,
    make(r, alt) {
      const rate = r(13, 24),
        fee = r(2, 12),
        cash = r(15, 148) * 5,
        pesos = rate * cash;
      return worked(
        `A currency desk gives ${rate} pesos per dollar after taking a flat ${fee}-dollar fee from the dollars brought in.`,
        alt
          ? [
              `How many dollars must a traveler bring to receive ${pesos} pesos?`,
              cash + fee,
              "Dollars",
            ]
          : [
              `How many pesos does a traveler receive for ${cash + fee} dollars including the fee?`,
              pesos,
              "Pesos",
            ],
        `Each dollar actually exchanged buys ${rate} pesos. Keep the ${fee}-dollar fee on the dollar side.`,
        alt
          ? [
              `The amount exchanged is $${pesos}\\div${rate}=${cash}$ dollars.`,
              `Add the fee to find the amount brought in, $${cash}+${fee}=${cash + fee}$ dollars.`,
            ]
          : [
              `The desk exchanges $${cash + fee}-${fee}=${cash}$ dollars.`,
              `At ${rate} pesos per dollar that buys $${cash}\\times${rate}=${pesos}$ pesos.`,
            ],
        "Currency exchange",
        ["Part", "Dollars", "Pesos"],
        [
          ["Fee", fee, 0],
          ["Trade", cash, pesos],
          ["Total", cash + fee, pesos],
        ],
        [
          "Separate the fee from the trade.",
          "Only the traded dollars buy pesos.",
        ],
      );
    },
  },
];
