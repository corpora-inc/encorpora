import { worked, type FinanceTask } from "./financial-algebra-kit";

export const protection: FinanceTask[] = [
  {
    id: "fa-warranty-break",
    skill: "fa-warranty-risk",
    title: "Which failure rate makes the warranty worthwhile?",
    goal: "Solve for the probability that makes two average costs equal.",
    reason:
      "Separate the lowest long-run average from the largest bill in one case.",
    opening:
      "A warranty can cover a repair in exchange for a fixed price. Some also require a service payment when a repair occurs. Expected cost means the long-run average under the stated probabilities.",
    bridge:
      "A 20-dollar plan cuts a possible 120-dollar repair to a 20-dollar service fee. When the failure rate is 20%, the average repair saving is $0.20\\times100=20$ dollars. That covers the price of the plan exactly.",
    method: [
      "Subtract the service payment from the full repair cost. The difference is saved only when a failure occurs.",
      "Divide the fixed price by that possible saving to find the break-even probability. Compare what the owner pays in the worst case separately.",
    ],
    rule: "For price $F$, service fee $s$, repair price $R>s$ and failure probability $p$, expected costs are $F+ps$ with coverage and $pR$ without it. They tie at $p=F/(R-s)$ if that ratio is at most 1.",
    pitfalls: [
      "The fee for buying protection is due even when there is no repair.",
      "The least expensive average can still come with a larger worst-case bill. State which comparison you are making.",
    ],
    coach:
      "Draw two outcomes for each choice. Ask which cost appears in both outcomes when buying protection.",
    video:
      "Stack a fixed plan price with the expected service cost. Slide the failure rate until both expected totals match.",
    targets: ["rate", "risk"],
    make(r, alt) {
      const saving = r(2, 12) * 100,
        service = r(2, 13) * 10,
        pricePct = r(6, 39),
        price = (pricePct * saving) / 100,
        repair = saving + service;
      return worked(
        `An appliance may need one repair costing ${repair} dollars or no repair. A warranty costs ${price} dollars upfront. With the warranty the owner pays only ${service} more dollars if repair is needed.`,
        alt
          ? [
              "By how many dollars does the warranty reduce the largest possible total cost, including its price?",
              saving - price,
              "Dollars",
            ]
          : [
              "At what repair probability, as a percent, are the two expected costs equal?",
              pricePct,
              "Percent",
            ],
        `Subtract the ${service}-dollar service fee from the ${repair}-dollar repair. Which cost is paid even without a repair?`,
        [
          `Protection cuts the repair charge by $${repair}-${service}=${saving}$ dollars whenever a failure happens.`,
          `To recover the price on average, the repair probability must be $${price}\\div${saving}=${pricePct / 100}$, or ${pricePct}%.`,
          `With a failure, the owner pays $${price}+${service}=${price + service}$ dollars including the plan. That lowers the largest possible bill by $${repair}-${price + service}=${saving - price}$ dollars.`,
        ],
        "What each choice can cost",
        ["Choice", "Works", "Fails"],
        [
          ["No plan", 0, repair],
          ["Covered", price, price + service],
        ],
        [
          "Without a repair only the upfront price is paid.",
          "With a repair add the service fee to the price.",
        ],
      );
    },
  },
  {
    id: "fa-warranty-fleet",
    skill: "fa-warranty-risk",
    title: "How many repairs justify covering the fleet?",
    goal: "Find the first whole repair count that favors a protection plan.",
    reason:
      "Explain why a comparison for one damaged item can reverse across many purchases.",
    opening:
      "When every unit is covered, even units that never fail contribute to the plan’s cost. Each repair saves the difference between the unprotected bill and the service fee.",
    bridge:
      "Cover ten devices at 12 dollars each. Each repair saves 40 dollars after service fees. Three repairs recover the 120-dollar purchase cost. A fourth is required for a strict saving.",
    method: [
      "Multiply the number of units by the price per plan. Compute the saving for each actual repair.",
      "Divide the total plan cost by the saving per repair. Choose the first whole count strictly greater than that quotient and check it is feasible.",
    ],
    rule: "For $n$ units at price $F$ each, repair cost $R$ and service charge $s<R$, coverage saves money on $k$ repairs if $k(R-s)>nF$.",
    pitfalls: [
      "If only two devices fail, the company still bought all the plans.",
      "An exact tie is enough to break even. A lower total cost requires going past the tie.",
    ],
    coach:
      "Ask whether one extra failure would reverse the decision and how much the decision would then be worth.",
    video:
      "Fill a grid of devices with fixed plan costs. Mark each repair and count the savings until the total first becomes positive.",
    targets: ["count", "advantage"],
    make(r, alt) {
      const units = r(12, 59),
        cost = r(11, 45),
        full = r(15, 42) * 10,
        fee = r(2, 7) * 10,
        total = units * cost,
        diff = full - fee,
        n = Math.floor(total / diff) + 1,
        k = n + r(1, 4);
      return worked(
        `A business can cover all ${units} tablets at ${cost} dollars each. Each tablet may need one repair. Repairs cost ${full} dollars each without coverage or ${fee} dollars each with it.`,
        alt
          ? [
              `If ${k} tablets need repair, how many dollars does coverage save overall?`,
              k * diff - total,
              "Dollars",
            ]
          : [
              "What is the smallest number of repairs that makes coverage strictly cheaper?",
              n,
              "Repairs",
            ],
        `Find the total to protect all ${units} tablets. Each repair avoids only the difference between ${full} and ${fee}.`,
        [
          `Covering the fleet costs $${units}\\times${cost}=${total}$ dollars. Each repair saves $${full}-${fee}=${diff}$ dollars before plan costs.`,
          `The gross saving must exceed ${total}. Since $${(n - 1) * diff}\\le${total}<${n * diff}$, the first qualifying repair count is ${n}.`,
          alt
            ? `At the given count, net savings are $${k}\\times${diff}-${total}=${k * diff - total}$ dollars.`
            : `That count is possible because there are ${units} tablets.`,
        ],
        "Total spending by repair count",
        ["Repairs", "Uncovered", "Covered"],
        [n - 1, n, k].map((x): [string, number, number] => [
          String(x),
          x * full,
          total + x * fee,
        ]),
        [
          "Without coverage, pay the full repair bills.",
          "Compare with the price of all plans plus the service fees.",
        ],
      );
    },
  },
];
