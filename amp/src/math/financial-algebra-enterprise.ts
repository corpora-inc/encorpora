import { worked, type FinanceTask } from "./financial-algebra-kit";

export const enterprise: FinanceTask[] = [
  {
    id: "fa-business-volume",
    skill: "fa-business",
    title: "How many sales cover the fixed cost?",
    goal: "Solve for the first whole quantity that meets a profit target.",
    reason: "Distinguish the break-even level from the first positive profit.",
    opening:
      "Revenue is money from sales. Fixed cost stays the same for this production run. Variable cost rises with each item made. The amount left from a sale after paying that item’s cost helps cover the fixed cost first, then contributes to profit.",
    bridge:
      "A stand costs 40 dollars. Each sale brings in 9 dollars and costs 5 to supply. After ten sales the 4 dollars left from each have exactly covered 40. The eleventh sale produces the first positive profit.",
    method: [
      "Subtract cost per item from price per item. This difference is each sale’s contribution.",
      "Add the desired profit to fixed cost. Divide by the contribution and round up if a fraction of an item remains. Check one fewer sale against the goal.",
    ],
    rule: "For quantity $q$, price $p$, unit cost $c$ and fixed cost $F$, profit is $P(q)=pq-(F+cq)$. If $p>c$, meeting target $T$ requires $q\\ge(F+T)/(p-c)$.",
    pitfalls: [
      "Price per item overstates the amount available for fixed costs when each sale has its own cost.",
      "Breaking even permits zero profit. A requirement for strictly positive profit can need one more sale.",
    ],
    coach:
      "Ask why the previous whole quantity must miss the target even when it is close to the crossing.",
    video:
      "Plot cost and revenue together. Trace the vertical profit gap until the first whole quantity meeting the goal.",
    targets: ["break-even", "target"],
    make(r, alt) {
      const fixed = r(31, 427) * 5,
        c = r(3, 28),
        p = c + r(4, 21),
        target = alt ? r(15, 93) * 10 : 0,
        q = Math.ceil((fixed + target) / (p - c)),
        before = (q - 1) * (p - c) - fixed,
        after = q * (p - c) - fixed;
      return worked(
        `A workshop pays ${fixed} dollars to set up and ${c} dollars per kit it makes. Every kit sells for ${p} dollars. Assume it sells every kit made.`,
        alt
          ? [
              `What is the smallest number of kits that earns at least ${target} dollars in profit?`,
              q,
              "Kits",
            ]
          : [
              "What is the smallest number of kits that covers all costs?",
              q,
              "Kits",
            ],
        `Each sale brings in ${p} dollars. First remove the ${c} dollars needed to make that kit.`,
        [
          `One sale contributes $${p}-${c}=${p - c}$ dollars. The required contribution is $${fixed}+${target}=${fixed + target}$ dollars.`,
          `With ${q - 1} sales the contribution is $${q - 1}\\times${p - c}=${(q - 1) * (p - c)}$, which falls short. With ${q} sales it reaches ${q * (p - c)} dollars.`,
          `The first qualifying quantity is ${q} kits. Its revenue is ${q * p} dollars and its total cost is ${fixed + c * q} dollars.`,
        ],
        "One sale changes the decision",
        ["Kits", "Sales", "Cost", "Profit"],
        [
          [String(q - 1), (q - 1) * p, fixed + (q - 1) * c, before],
          [String(q), q * p, fixed + q * c, after],
        ],
        [
          "Calculate revenue on either side of the threshold.",
          "Include setup once in each cost.",
          "Subtract total cost and test the target.",
        ],
      );
    },
  },
  {
    id: "fa-sales-tier",
    skill: "fa-business",
    title: "Which units get the lower rate?",
    goal: "Evaluate and reverse a two-tier bill with a fixed charge.",
    reason: "Identify where the cost graph changes slope without jumping.",
    opening:
      "A tier is a range of usage with its own price. A graduated rate changes the price only for units in the new tier. The bill up to the boundary stays attached to every larger order.",
    bridge:
      "Charge 10 dollars to start, then 3 per print for the first 20 prints and 2 per extra print. The bill for 20 is 70. Print 21 raises it to 72. Charging all 21 at the cheaper rate would incorrectly reduce the bill.",
    method: [
      "Find the bill at the boundary, including the fixed charge. Above the boundary, multiply only the extra quantity by the second rate.",
      "To work backward from a higher bill, subtract the entire boundary bill. Divide the remainder by the second rate and add back the first-tier quantity.",
    ],
    rule: "For setup $F$, first rate $a$, later rate $b$ and boundary $k$, the cost for whole $q\\ge0$ is $F+a\\min(q,k)+b\\max(q-k,0)$. The slope changes from $a$ to $b$ at $k$.",
    pitfalls: [
      "A rate for additional units differs from a discount on the entire order.",
      "The difference above the boundary pays for extra units only. Add the earlier units when reporting total quantity.",
    ],
    coach:
      "Ask for the increase in cost on moving one unit across the boundary in each direction.",
    video:
      "Use a graph with whole-number inputs. Join the two cost rules at their common point, then trace a bill back to quantity.",
    targets: ["bill", "quantity"],
    make(r, alt) {
      const fee = r(14, 93),
        a = r(5, 17),
        b = r(2, a - 1),
        k = r(2, 13) * 10,
        q = k + r(3, 72),
        bound = fee + a * k,
        cost = bound + b * (q - k);
      return worked(
        `A printer charges ${fee} dollars for setup, ${a} dollars each for the first ${k} posters and ${b} dollars per additional poster.`,
        alt
          ? [
              `How many posters are on a bill for ${cost} dollars?`,
              q,
              "Posters",
            ]
          : [
              `What is the total bill in dollars for ${q} posters?`,
              cost,
              "Dollars",
            ],
        `Start with the full cost of exactly ${k} posters, including the ${fee}-dollar setup charge.`,
        [
          `The first ${k} posters and setup cost $${fee}+${k}\\times${a}=${bound}$ dollars.`,
          alt
            ? `The amount above that is $${cost}-${bound}=${cost - bound}$ dollars. It pays for $${cost - bound}\\div${b}=${q - k}$ additional posters.`
            : `The extra $${q}-${k}=${q - k}$ posters cost $${q - k}\\times${b}=${cost - bound}$ dollars.`,
          `The two quantities add to $${k}+${q - k}=${q}$ posters. The charges add to $${bound}+${cost - bound}=${cost}$ dollars.`,
        ],
        "Charges by tier",
        ["Part", "Count", "Rate", "Cost"],
        [
          ["First", k, a, k * a],
          ["Extra", q - k, b, cost - bound],
        ],
        [
          "Keep the first tier full.",
          "Apply the rate for each tier.",
          "Add the two charges and the separate setup fee.",
        ],
      );
    },
  },
  {
    id: "fa-business-optimum",
    skill: "fa-market-pricing",
    title: "Does the highest revenue give the highest profit?",
    goal: "Compare the best prices for revenue and for profit in a demand model.",
    reason: "Explain why a per-sale expense can move the optimum.",
    opening:
      "A demand model predicts the quantity sold at each price. Revenue multiplies that quantity by price. Profit removes both fixed cost and the cost of supplying each sale. Selling fewer units can save enough expense to increase profit.",
    bridge:
      "Suppose quantity sold is $20-p$ at price $p$. Prices 9 and 11 each give 99 dollars in sales, so the peak lies midway at 10. With a 4-dollar unit cost, profit before fixed costs is $(p-4)(20-p)$. Its two zeroes are 4 and 20, so its peak lies at 12.",
    method: [
      "Write revenue as price times demand. For profit, subtract unit cost from price before multiplying, then subtract fixed cost.",
      "Find the midpoint of the two zeroes of each product. These downward-opening quadratics peak there. Check whole prices near that point if necessary.",
    ],
    rule: "For demand $a-p$, unit cost $c$ and fixed cost $F$, revenue is $p(a-p)$ and profit is $(p-c)(a-p)-F$. When $0<c<a$, their peaks occur at $a/2$ and $(a+c)/2$ respectively. A fixed cost shifts height without moving the peak.",
    pitfalls: [
      "Maximizing price alone can drive sales to zero.",
      "The product’s zeroes locate the axis of symmetry before the fixed cost shift. They need not be the final profit break-even prices.",
    ],
    coach:
      "Double just the setup fee and ask which optimum moves. Repeat the question with unit cost.",
    video:
      "Trace the two parabolas over feasible whole prices. Mark the two vertices and show why a fixed fee only moves one curve down.",
    targets: ["price", "profit"],
    difficulty: 1,
    make(r, alt) {
      const a = r(22, 57) * 2,
        c = r(2, 9) * 2,
        f = r(12, 120),
        best = (a + c) / 2,
        revenue = a / 2,
        q = a - best,
        profit = q * q - f;
      return worked(
        `At a whole-dollar price $p$ from 0 to ${a}, a store can sell $${a}-p$ units. It pays ${c} dollars per unit sold and ${f} dollars in fixed costs.`,
        alt
          ? [
              "What is the maximum possible profit in dollars?",
              profit,
              "Dollars",
            ]
          : ["What price in dollars maximizes profit?", best, "Dollars"],
        `The amount kept per sale before fixed costs is $p-${c}$. Multiply this by $${a}-p$. Where does that product vanish?`,
        [
          `Revenue peaks halfway from 0 to ${a}, at ${revenue} dollars. For profit, the product $(p-${c})(${a}-p)$ vanishes at ${c} and ${a}.`,
          `The midpoint is $(${c}+${a})/2=${best}$ dollars. The product opens downward and the fixed cost shifts every profit down equally, so this price maximizes profit.`,
          `It sells $${a}-${best}=${q}$ units. Profit is $(${best}-${c})\\times${q}-${f}=${profit}$ dollars.`,
        ],
        "Two competing price goals",
        ["Price", "Units", "Sales", "Profit"],
        [
          [
            String(revenue),
            revenue,
            revenue * revenue,
            (revenue - c) * revenue - f,
          ],
          [String(best), q, best * q, profit],
        ],
        [
          "A higher price reduces demand.",
          "Revenue uses the full price.",
          "Unit costs change which row has greater profit.",
        ],
      );
    },
  },
  {
    id: "fa-price-window",
    skill: "fa-market-pricing",
    title: "Which prices cover the whole bill?",
    goal: "Find a profitable interval of whole-dollar prices.",
    reason:
      "Distinguish breaking even from earning a positive profit at the endpoints.",
    opening:
      "The vertex is the highest or lowest point of a parabola. A profit model written as a maximum minus a square shows exactly how much profit falls as the price moves away from the best price.",
    bridge:
      "Suppose profit is $16-(p-10)^2$. At prices 6 and 14 the square equals 16, so profit is zero. The seven whole prices from 7 through 13 earn positive profit.",
    method: [
      "Subtract the required profit from the maximum. Find the largest distance from the center allowed by that square.",
      "Move the distance in both directions from the best price. Include a boundary for a nonnegative requirement and exclude it for a strictly positive one.",
    ],
    rule: "For $P(p)=M-(p-h)^2$ with $M>0$, profit is positive when $h-\\sqrt M<p<h+\\sqrt M$. Intersect that interval with feasible prices.",
    pitfalls: [
      "A square can come from a negative difference. Both sides of the center matter.",
      "A price with zero profit pays the bills but does not earn a surplus.",
    ],
    coach:
      "Ask why two prices equally far from the center must earn the same profit.",
    video:
      "Slide a horizontal break-even line across a profit curve. Reflect one zero across the vertex and count the whole prices inside.",
    targets: ["lower", "count"],
    make(r, alt) {
      const h = r(28, 84),
        d = r(4, 24),
        m = d * d,
        low = h - d,
        high = h + d;
      return worked(
        `A shop’s profit in dollars at a nonnegative whole-dollar price $p$ is $P(p)=${m}-(p-${h})^2$.`,
        alt
          ? [
              "How many different prices produce positive profit?",
              2 * d - 1,
              "Prices",
            ]
          : [
              "What is the lowest price in dollars that covers all costs, allowing zero profit?",
              low,
              "Dollars",
            ],
        `The square is the profit lost by moving away from ${h} dollars. What distance would use up all ${m} dollars of profit?`,
        [
          `Profit is zero when $(p-${h})^2=${m}$. The distance is $\\sqrt{${m}}=${d}$.`,
          `Both boundaries cover costs. They are $${h}-${d}=${low}$ and $${h}+${d}=${high}$ dollars.`,
          `Strictly positive profit occurs at the whole prices ${low + 1} through ${high - 1}. There are $${high - 1}-${low + 1}+1=${2 * d - 1}$ such prices.`,
        ],
        "Two break-even prices",
        ["Price", "Distance", "Profit"],
        [
          [String(low), d, 0],
          [String(h), 0, m],
          [String(high), d, 0],
        ],
        [
          "Measure distance from the best price.",
          "Equal distances give equal profits.",
        ],
      );
    },
  },
];
