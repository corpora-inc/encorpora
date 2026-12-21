import { article, count } from "./agreement";
import { worked, type FinanceTask } from "./financial-algebra-kit";

export const investment: FinanceTask[] = [
  {
    id: "fa-investment-return",
    skill: "fa-investment",
    title: "What did the stock purchase earn?",
    goal: "Find a net gain or loss after trading fees and dividends.",
    reason:
      "Explain why an unchanged share price can still produce a gain or loss.",
    opening:
      "A share is a unit of ownership. A dividend is cash a company distributes to shareholders. Net gain includes sale proceeds and dividends, less the purchase cost and any trading fees. A negative gain is a loss.",
    bridge:
      "Buy five shares for 20 dollars each and pay a 3-dollar fee. Sell for the same price with another 3-dollar fee. A dividend of 1 dollar per share brings in 5, so net gain is $5-3-3=-1$ dollar.",
    method: [
      "Subtract the buying fee from the budget. Divide by the share price and take the whole part if only whole shares are allowed.",
      "Multiply the per-share price change and dividend by the share count. Subtract each trade fee once.",
    ],
    rule: "For $n$ shares bought at $b$ and sold at $s$, dividend $d$ per share and total fees $F$, the net gain is $n(s-b+d)-F$. Leftover cash cancels when comparing final wealth to the starting budget.",
    pitfalls: [
      "A budget can leave unspent cash. Keep it in both wealth totals or leave it out of both.",
      "Per-trade fees apply once even if the order contains many shares.",
    ],
    coach:
      "Ask why buying fewer shares can change the gain even when sale and purchase prices match.",
    video:
      "Set aside the buying fee and leftover cash. Follow just the traded money through dividends and the sale, then reconcile the budget.",
    targets: ["gain", "shares"],
    make(r, alt) {
      const buy = r(18, 82),
        n = r(6, 85),
        fee = r(2, 12),
        left = r(1, buy - 1),
        budget = fee + n * buy + left,
        sell = buy + r(-11, 17),
        div = r(1, 4),
        net = n * (sell - buy + div) - 2 * fee;
      return worked(
        `From ${budget} dollars, an investor buys as many whole shares as possible at ${buy} dollars each. Buying and selling each cost a flat ${fee} dollars. Each share pays ${article(div)} ${div}-dollar dividend and sells for ${sell} dollars.`,
        alt
          ? ["How many shares can the investor buy?", n, "Shares"]
          : [
              "What is the net gain in dollars? Enter a loss as a negative number.",
              net,
              "Dollars",
            ],
        `Reserve the ${fee}-dollar buying fee before dividing the available dollars by ${buy}.`,
        [
          `The trade budget is $${budget}-${fee}=${budget - fee}$ dollars. Since $${budget - fee}=${n}\\times${buy}+${left}$, it buys ${n} shares with ${count(left, "dollar")} left.`,
          `The sale brings $${n}\\times${sell}=${n * sell}$ dollars before fees. Dividends add $${n}\\times${div}=${n * div}$ dollars.`,
          `Subtract purchase cost and both fees. The net gain is $${n * sell}+${n * div}-${n * buy}-${2 * fee}=${net}$ ${Math.abs(net) === 1 ? "dollar" : "dollars"}. The unused cash stays in the account throughout.`,
        ],
        "Cash from the investment",
        ["Event", "Shares", "Cash", "Net"],
        [
          ["Buy", n, -n * buy, -n * buy - fee],
          ["Income", n, n * div, n * div],
          ["Sell", n, n * sell, n * sell - fee],
        ],
        [
          "The same shares earn the dividend and sell.",
          "Money spent has a negative sign.",
          "Deduct the two fees on their trade rows.",
        ],
      );
    },
  },
  {
    id: "fa-yield",
    skill: "fa-investment",
    title: "Which holding pays more income?",
    goal: "Compare cash income from shares and bonds on equal investments.",
    reason: "Distinguish income yield from a change in market value.",
    opening:
      "Common and preferred shares can pay dividends. A bond is a loan to an issuer. Its coupon rate gives annual interest as a share of its face amount. Income yield divides annual cash received by the money invested.",
    bridge:
      "A 50-dollar share pays a 2-dollar dividend, a yield of 4%. A 100-dollar bond bought at face value with a 5% coupon pays 5 dollars a year. Comparing two shares with one bond puts 100 dollars in each.",
    method: [
      "Divide the investment by each unit price. Multiply the number of shares by the stated dividend per share.",
      "For a bond bought at face value, multiply the invested amount by the coupon rate. Compare annual cash income over the same period.",
    ],
    rule: "For investment $V$ at price $p$ with payment $d$ per unit, annual income is $(V/p)d$. The income yield $d/p$ omits price changes and assumes the stated payments occur.",
    pitfalls: [
      "A larger dividend per share can go with a lower yield if the share costs much more.",
      "A bond’s coupon applies to face value. Yield on purchase cost can differ when the price differs from face value.",
    ],
    coach:
      "Double a share’s price while leaving its dividend fixed. Ask what happens to the yield.",
    video:
      "Give each asset the same starting dollars. Convert to units, then to income strips. Keep price gains off the income scale.",
    targets: ["gap", "total"],
    make(r, alt) {
      const amount = r(2, 38) * 1000,
        d = r(1, 3),
        p = r(2, 6),
        rate = r(3, 8),
        common = (amount / 50) * d,
        pref = (amount / 100) * p,
        bond = (amount * rate) / 100;
      return worked(
        `An investor puts ${amount} dollars into each of three holdings. Common shares cost 50 dollars and pay ${count(d, "dollar")} per share annually. Preferred shares cost 100 dollars and pay ${p} dollars each annually. Bonds bought at face value pay ${article(rate)} ${rate}% annual coupon.`,
        alt
          ? [
              "What is the combined annual cash income?",
              common + pref + bond,
              "Dollars",
            ]
          : [
              "How many dollars separate the highest and lowest annual incomes?",
              Math.max(common, pref, bond) - Math.min(common, pref, bond),
              "Dollars",
            ],
        `Find the share counts that ${amount} dollars buys at each price. The bond rate applies to the full investment.`,
        [
          `Common shares pay $${amount}\\div50\\times${d}=${common}$ dollars. Preferred shares pay $${amount}\\div100\\times${p}=${pref}$ dollars.`,
          `Bond interest is $${amount}\\times${rate}/100=${bond}$ dollars.`,
          alt
            ? `Together the holdings pay $${common}+${pref}+${bond}=${common + pref + bond}$ dollars.`
            : `The spread is $${Math.max(common, pref, bond)}-${Math.min(common, pref, bond)}=${Math.max(common, pref, bond) - Math.min(common, pref, bond)}$ dollars.`,
        ],
        "Income on equal amounts",
        ["Holding", "Yield", "Income"],
        [
          ["Common", 2 * d + "%", common],
          ["Preferred", p + "%", pref],
          ["Bond", rate + "%", bond],
        ],
        [
          "Divide yearly income per unit by its price.",
          "Multiply each yield by the same investment.",
        ],
      );
    },
  },
  {
    id: "fa-portfolio",
    skill: "fa-investment",
    title: "How do unequal investments combine?",
    goal: "Compute a portfolio gain or loss from different returns.",
    reason: "Explain how allocation changes the effect of a loss.",
    opening:
      "A portfolio is a collection of investments. Its allocation is the portion placed in each holding. Diversification spreads exposure across holdings, which can move in different directions. It cannot guarantee a gain.",
    bridge:
      "If 800 dollars gain 10% and 200 dollars lose 10%, the changes are 80 and negative 20. The portfolio gains 60 dollars, or 6%. Averaging the two percentages equally would give zero.",
    method: [
      "Apply each return to its own starting balance. Give a loss a negative sign.",
      "Add dollar changes to find the net change. For the final value, add that change to the original portfolio.",
    ],
    rule: "With balances $A$ and $B$ and signed returns $r$ and $s$, the portfolio return is $(Ar+Bs)/(A+B)$. Equal weights give the ordinary mean.",
    pitfalls: [
      "The larger holding has the larger weight even when its percentage change is smaller.",
      "A gain in one holding can offset only part of a loss in another. Keep the signs until all changes are combined.",
    ],
    coach:
      "Exchange the starting amounts while leaving the two returns fixed. Ask how the result changes.",
    video:
      "Scale two bars to the opening amounts. Highlight a gain on one and cut a loss from the other, then combine the changes.",
    targets: ["change", "value"],
    make(r, alt) {
      const a = r(15, 88) * 100,
        b = r(7, 64) * 100,
        rise = r(2, 21),
        fall = r(3, 28),
        gain = (a * rise) / 100,
        loss = (b * fall) / 100;
      return worked(
        `A portfolio starts with ${a} dollars in a stock fund and ${b} dollars in a bond fund. Over the same year the stock fund gains ${rise}% and the bond fund loses ${fall}%. No money moves in or out.`,
        alt
          ? [
              "What is the ending portfolio value?",
              a + b + gain - loss,
              "Dollars",
            ]
          : [
              "What is the net change in dollars? Use a negative number for a loss.",
              gain - loss,
              "Dollars",
            ],
        `Apply the ${rise}% gain only to ${a} dollars and the ${fall}% loss only to ${b} dollars.`,
        [
          `The stock gain is $${a}\\times${rise}/100=${gain}$ dollars. The bond loss is $${b}\\times${fall}/100=${loss}$ dollars.`,
          `Together the changes give $${gain}-${loss}=${gain - loss}$ ${Math.abs(gain - loss) === 1 ? "dollar" : "dollars"}.`,
          `The ending value is $${a + b}+${gain}-${loss}=${a + b + gain - loss}$ dollars.`,
        ],
        "Changes in dollars",
        ["Fund", "Start", "Change", "End"],
        [
          ["Stock", a, gain, a + gain],
          ["Bond", b, -loss, b - loss],
          ["Both", a + b, gain - loss, a + b + gain - loss],
        ],
        [
          "Start with each fund’s own amount.",
          "A loss subtracts from value.",
          "Ending values add across funds.",
        ],
      );
    },
  },
  {
    id: "fa-claims",
    skill: "fa-investment",
    title: "How does a claim compare with past returns?",
    goal: "Measure how far an advertised annual return lies above historical results.",
    reason: "Explain what a short record can establish about a promise.",
    opening:
      "A percentage point measures the distance between two percentages. When evaluating a claim, compare the same time periods and fee assumptions. An unusually high promise warrants investigation. History alone cannot establish fraud or predict a future return.",
    bridge:
      "Past annual returns of 2%, 4% and 9% average 5%. A promise of 12% is 7 percentage points above that mean and 3 points above the strongest recorded year.",
    method: [
      "Add the signed annual returns and divide by the number of years for their arithmetic mean. Find the greatest observed return separately.",
      "Subtract the requested reference value from the claim. Report percentage points and identify which reference you used.",
    ],
    rule: "For $n$ annual returns $r_i$ in percent, the mean is $\\bar r=\\sum r_i/n$. The gap above the mean is $c-\\bar r$ percentage points for a claim of $c$ percent.",
    pitfalls: [
      "A loss lowers the mean. Keep its minus sign.",
      "The arithmetic mean describes a typical single year. Growth across all years uses a product of factors.",
    ],
    coach:
      "Ask what independent records and fee information would help evaluate a promise of guaranteed gains.",
    video:
      "Plot four signed returns around zero. Draw the mean and claimed return, then mark the two different gaps.",
    targets: ["mean", "best"],
    make(r, alt) {
      const loss = r(1, 13),
        a = r(2, 14),
        b = r(6, 19),
        last = r(2, 5) * 4 + ((loss - a - b + 40) % 4),
        mean = (a + b + last - loss) / 4,
        best = Math.max(a, b, last),
        claim = best + r(2, 24);
      return worked(
        `After fees a fund lost ${loss}% in its first year and gained ${a}%, ${b}% and ${last}% in the next three years. An ad promises ${claim}% each year after fees.`,
        alt
          ? [
              "How many percentage points above the best recorded year is the promise?",
              claim - best,
              "Percentage points",
            ]
          : [
              "How many percentage points above the arithmetic mean is the promise?",
              claim - mean,
              "Percentage points",
            ],
        `Record the loss as $-${loss}$ before comparing the four signed returns with the claim.`,
        [
          `The mean is $(-${loss}+${a}+${b}+${last})/4=${mean}$ percent. The largest observed return is ${best}%.`,
          alt
            ? `The promise exceeds the best year by $${claim}-${best}=${claim - best}$ percentage points.`
            : `The promise exceeds the mean by $${claim}-${mean}=${claim - mean}$ percentage points.`,
          "No year shown reached the promise. This record alone cannot verify a guarantee.",
        ],
        "Past results and a promise",
        ["Reference", "Rate", "Gap"],
        [
          ["Mean", mean + "%", claim - mean],
          ["Best", best + "%", claim - best],
          ["Claim", claim + "%", 0],
        ],
        [
          "Use the same annual scale after fees.",
          "Measure each gap in percentage points.",
        ],
      );
    },
  },
];
