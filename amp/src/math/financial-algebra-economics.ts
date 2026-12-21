import { document, worked, type FinanceTask } from "./financial-algebra-kit";

export const economics: FinanceTask[] = [
  {
    id: "fa-stock-index",
    skill: "fa-price-levels",
    title: "How does one company move a stock index?",
    document: true,
    goal: "Build an index from prices and share counts.",
    reason:
      "Explain why equal price changes can affect an index by different amounts.",
    opening:
      "An index tracks the value of a chosen group relative to a base date. Here the group holds a fixed number of shares of each company. The company with more shares moves the index more for every dollar its share price changes.",
    bridge:
      "Hold ten shares of one company and twenty of another. A 1-dollar rise in the first adds 10 dollars. A 1-dollar decline in the second removes 20. The group loses 10 dollars even though the changes per share cancel.",
    method: [
      "Multiply the share count by each date’s price for each holding. Add the holding values separately by date.",
      "Divide current total by base total, then multiply by the starting index level. For the percent change use 100 times the change divided by base value.",
    ],
    rule: "With fixed share counts $q_i$ and prices $p_{i,t}$, the group value is $V_t=\\sum q_ip_{i,t}$. Starting from level $I_0$, the index becomes $I_t=I_0V_t/V_0$.",
    pitfalls: [
      "Adding the prices gives each company one share in the calculation. Use the listed counts.",
      "An index point equals one percent of base value only for a starting level of 100.",
    ],
    coach:
      "Ask what would happen if both share counts doubled without changing any price.",
    video:
      "Grow the two holdings from their share counts and prices. Rescale the combined value to an index, then reverse a price move.",
    targets: ["level", "change"],
    make(r, alt) {
      const q = r(2, 14) * 10,
        a = 2 * r(12, 29),
        b = (100 - a) / 2,
        x = r(-8, 13),
        y = r(-6, 9),
        level = r(2, 9) * 100,
        delta = x + 2 * y,
        last = (level * (100 + delta)) / 100;
      return worked(
        `The table shows a fixed portfolio of shares, with prices in dollars. Its index starts at ${level} on the base date. Ignore dividends and fees.`,
        alt
          ? [
              "What is the percent change from the base date? Use a negative number for a decline.",
              delta,
              "Percent",
            ]
          : ["What is the current index level?", last, "Index"],
        `Use the share counts as weights. Multiply each company’s base price by its shares before scaling to ${level}.`,
        [
          `The starting value is $${q}\\times${a}+${2 * q}\\times${b}=${100 * q}$ dollars. The new value is $${q}\\times${a + x}+${2 * q}\\times${b + y}=${q * (100 + delta)}$ dollars.`,
          `Their ratio is $${q * (100 + delta)}/${100 * q}=${(100 + delta) / 100}$. The percent change is $100(${(100 + delta) / 100}-1)=${delta}$ percent.`,
          `The new index is $${level}\\times${(100 + delta) / 100}=${last}$.`,
        ],
        "Value of each holding",
        ["Stock", "Base", "Now"],
        [
          ["A", q * a, q * (a + x)],
          ["B", 2 * q * b, 2 * q * (b + y)],
          ["Total", q * 100, q * (100 + delta)],
        ],
        [
          "Count all the shares at the starting prices.",
          "Compare the combined value at current prices.",
        ],
        document(
          "Share counts and prices",
          ["Stock", "Shares", "Base", "Now"],
          [
            ["A", q, a, a + x],
            ["B", 2 * q, b, b + y],
          ],
        ),
      );
    },
  },
  {
    id: "fa-output",
    skill: "fa-price-levels",
    title: "Why are imports subtracted from spending?",
    goal: "Compute domestic output and the trade balance from expenditure records.",
    reason: "Explain why a purchase and its import adjustment can cancel.",
    opening:
      "Gross domestic product, or GDP, measures production within an economy over a period. In the expenditure model, household purchases, investment and government purchases can include imported goods. Add exports produced here and subtract imports produced elsewhere.",
    bridge:
      "A household buys an imported bicycle for 300 dollars. If its full value is imported, purchases and imports each rise by 300. Their contributions to domestic output cancel.",
    method: [
      "Add household spending, investment and government purchases for one period, keeping the units the same.",
      "Subtract imports from exports to find net exports. Add that signed result to the first total to find GDP.",
    ],
    rule: "In the expenditure model $Y=C+I+G+(X-M)$, where $X$ denotes exports and $M$ imports. A trade deficit means $X-M<0$.",
    pitfalls: [
      "The size of a trade deficit is positive. In the GDP calculation, net exports enter as a negative amount.",
      "Adding imports again after counting purchases would include some products twice.",
    ],
    coach:
      "Increase both imports and household purchases by the same amount. Ask which total changes.",
    video:
      "Stack the three spending categories. Mark the imported part, remove it and place exported production beside what stays.",
    targets: ["gdp", "trade"],
    make(r, alt) {
      const c = r(24, 84) * 10,
        i = r(4, 18) * 10,
        g = r(11, 35) * 10,
        x = r(28, 171),
        m = r(35, 192),
        total = c + i + g;
      return worked(
        `In one year, household purchases are ${c}, investment ${i}, government purchases ${g}, exports ${x} and imports ${m}, all in millions of dollars.`,
        alt
          ? [
              "What are net exports in millions? Use a negative number for a deficit.",
              x - m,
              "Millions",
            ]
          : [
              "What is expenditure GDP in millions of dollars?",
              total + x - m,
              "Millions",
            ],
        `Compare exports of ${x} million with imports of ${m} million. Which part was produced elsewhere?`,
        [
          `Net exports are $${x}-${m}=${x - m}$ million dollars.`,
          `Household, investment and government spending total $${c}+${i}+${g}=${total}$ million dollars.`,
          `Including trade, GDP is $${total}+${x}-${m}=${total + x - m}$ million dollars.`,
        ],
        "Spending in millions",
        ["Step", "Change", "Total"],
        [
          ["Purchases", total, total],
          ["Exports", x, total + x],
          ["Imports", -m, total + x - m],
        ],
        [
          "Imports enter with a negative sign.",
          "Read the final total after both trade entries.",
        ],
      );
    },
  },
  {
    id: "fa-labor",
    skill: "fa-price-levels",
    title: "Who belongs in an unemployment rate?",
    goal: "Calculate the unemployment rate using the labor force.",
    reason:
      "Explain how a rate can change when people stop searching and nobody finds work.",
    opening:
      "In this survey model the labor force consists of employed people and people available for work who are actively seeking it. An unemployed person meets those search and availability criteria and has no job. People outside the labor force do not enter the rate.",
    bridge:
      "With 90 employed and 10 seeking, unemployment is 10%. If five stop searching, the rate becomes $5/95$ or about 5.3%. Employment is unchanged.",
    method: [
      "Add employed and unemployed counts to find the labor force. Exclude people who are outside it.",
      "Divide the unemployed count by the labor force and multiply by 100. For a target rate with a fixed labor force, calculate the target count before finding the change.",
    ],
    rule: "For employed count $E$ and unemployed count $U$, the rate as a fraction is $U/(E+U)$ when $E+U>0$. Moving job seekers into employment leaves this denominator unchanged.",
    pitfalls: [
      "The entire surveyed population can include people outside the labor force.",
      "A fall in the rate need not mean a rise in employment. Check both counts and the size of the labor force.",
    ],
    coach:
      "Keep the employed count fixed and move a job seeker out of the labor force. Ask which parts of the fraction change.",
    video:
      "Separate workers, active seekers and those outside the labor force. Animate one hiring and one exit to contrast denominators.",
    targets: ["rate", "hires"],
    difficulty: -1,
    make(r, alt) {
      const force = 100 * r(8, 95),
        rate = r(5, 17),
        u = (force * rate) / 100,
        e = force - u,
        out = r(2, 17) * 100,
        target = r(2, rate - 1);
      return worked(
        `A survey counts ${e} employed people, ${u} unemployed people actively seeking and available for work, and ${out} people outside the labor force.`,
        alt
          ? [
              `With a fixed labor force, how many of the unemployed must be hired to reach exactly ${target}% unemployment?`,
              u - (target * force) / 100,
              "People",
            ]
          : ["What is the unemployment rate as a percent?", rate, "Percent"],
        `Combine the ${e} employed people with the ${u} unemployed people. Keep the other group separate.`,
        [
          `The labor force has $${e}+${u}=${force}$ people. The rate is $${u}/${force}\\times100=${rate}$ percent.`,
          alt
            ? `At ${target}% unemployment, $${force}\\times${target}/100=${(target * force) / 100}$ people would be unemployed. The required hires are $${u}-${(target * force) / 100}=${u - (target * force) / 100}$.`
            : `The remaining ${out} people are outside this denominator. They affect the total surveyed, which is ${force + out}.`,
        ],
        "The denominator of the rate",
        ["Group", "Count", "Included"],
        [
          ["Working", e, e],
          ["Seeking", u, u],
          ["Outside", out, 0],
        ],
        [
          "Sort the population into three groups.",
          "Add only the included counts for the labor force.",
        ],
      );
    },
  },
];
