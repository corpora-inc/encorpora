import { document, worked, type FinanceTask } from "./financial-algebra-kit";

export const rates: FinanceTask[] = [
  {
    id: "fa-hours-weight",
    skill: "fa-weighted-rates",
    title: "What is the true hourly average?",
    goal: "Combine work paid at two rates using the hours at each rate.",
    reason: "Explain when the ordinary mean of two hourly rates is valid.",
    opening:
      "In a weighted mean, each value counts in proportion to how much it represents. A worker earns an hourly rate once for each hour worked. Hours therefore supply the weights.",
    bridge:
      "Work one hour at 30 dollars and three at 10. The four hourly payments add to 60 dollars. The effective hourly rate is 15 dollars, closer to the rate paid for more hours.",
    method: [
      "Multiply each hourly rate by the hours worked at that rate. Add the earnings and the hours separately.",
      "Divide total earnings by total hours. If a rate is missing, start with total pay and subtract earnings at the known rate.",
    ],
    rule: "For $a$ hours at $r$ and $b$ hours at $s$, mean pay per hour is $(ar+bs)/(a+b)$. It must fall between the two rates for positive hours.",
    pitfalls: [
      "Averaging the two rates directly weights the two jobs equally, even when one has more hours.",
      "To find a missing rate, divide its earnings by only the hours paid at that rate.",
    ],
    coach:
      "Move an hour from the lower rate to the higher rate. Ask how total pay changes and why total hours stay fixed.",
    video:
      "Repeat two different hourly payments in a row of work blocks. Share the total equally, then reveal the unknown rate in reverse.",
    targets: ["mean", "unknown"],
    make(r, alt) {
      const a = r(2, 7),
        b = r(1, a - 1),
        k = r(2, 5),
        base = r(12, 26),
        step = r(1, 3),
        other = base + (a + b) * step,
        h = a * k,
        j = b * k,
        mean = base + b * step,
        total = mean * (h + j);
      return worked(
        `A worker spends ${h} hours packing at ${base} dollars per hour and ${j} hours making deliveries. All hours are paid at the stated job rates.`,
        alt
          ? [
              `The average pay across all hours is ${mean} dollars per hour. What hourly rate did delivery work pay?`,
              other,
              "Dollars per hour",
            ]
          : [
              `Delivery work pays ${other} dollars per hour. What is the average pay per hour across both jobs?`,
              mean,
              "Dollars per hour",
            ],
        `Find the packing pay for ${h} hours at ${base} dollars. Count all paid hours before using the average.`,
        [
          `Packing earns $${h}\\times${base}=${h * base}$ dollars. The worker has $${h}+${j}=${h + j}$ paid hours.`,
          alt
            ? `Total pay is $${h + j}\\times${mean}=${total}$ dollars. Deliveries account for $${total}-${h * base}=${j * other}$ dollars.`
            : `Deliveries earn $${j}\\times${other}=${j * other}$ dollars. Total earnings are $${h * base}+${j * other}=${total}$ dollars.`,
          alt
            ? `The hourly delivery rate is $${j * other}/${j}=${other}$ dollars.`
            : `Across both jobs the hourly average is $${total}/${h + j}=${mean}$ dollars. It is closer to the packing rate because packing takes more hours.`,
        ],
        "Hourly pay by job",
        ["Job", "Hours", "Rate", "Pay"],
        [
          ["Pack", h, base, h * base],
          ["Deliver", j, other, j * other],
          ["All", h + j, mean, total],
        ],
        [
          "Add the hours worked.",
          "Use an hourly rate for each row.",
          "The two jobs must produce the same total as the combined rate.",
        ],
      );
    },
  },
  {
    id: "fa-loan-blend",
    skill: "fa-weighted-rates",
    title: "What rate represents two balances?",
    goal: "Find the single annual rate that matches two simple-interest charges.",
    reason: "Explain where the extra cost of a rate change comes from.",
    opening:
      "A blended rate applies to the total balance and produces the same interest as charging each part separately. For one year of simple interest, each borrowed dollar contributes in proportion to its own rate.",
    bridge:
      "A 100-dollar balance at 8% costs 8 dollars a year. Another 300 at 4% costs 12. Together 400 costs 20, which is 5% of 400.",
    method: [
      "Compute a year’s interest on each balance. Add the two charges, then add the two balances.",
      "Divide combined interest by combined principal for the blended rate. Apply a replacement rate to the same total principal before comparing interest costs.",
    ],
    rule: "Weights are balance fractions. For principal amounts $A,B>0$ and annual rates $r,s$, the blended rate is $\\frac{A}{A+B}r+\\frac{B}{A+B}s$. This comparison assumes no fees or intermediate payments.",
    pitfalls: [
      "An average of rates with equal weights is valid for equal balances. Unequal balances need different weights.",
      "A one-year interest saving alone cannot settle a comparison if loan terms or fees differ.",
    ],
    coach:
      "Ask why adding money to the lower-rate balance pulls the blended rate down even though total interest rises.",
    video:
      "Allocate a money strip between two rates. Pool interest charges and fit one rate to the entire strip.",
    targets: ["rate", "saving"],
    make(r, alt) {
      const k = r(2, 8),
        u = 100 * r(8, 38),
        a = u * (k - 1),
        b = u,
        lo = r(3, 9),
        gap = r(1, 2),
        hi = lo + k * gap,
        rate = lo + gap,
        lower = rate - r(1, 3),
        charge = (a * lo + b * hi) / 100;
      return worked(
        `For one year of simple interest, a student owes ${a} dollars at ${lo}% and ${b} dollars at ${hi}%. Assume no fees or payments during the year.`,
        alt
          ? [
              `If both balances move to a single rate of ${lower}%, how many dollars of interest are saved for the year?`,
              charge - ((a + b) * lower) / 100,
              "Dollars",
            ]
          : [
              "What single annual percent rate on the combined balance gives the same interest?",
              rate,
              "Percent",
            ],
        `Find ${lo}% of ${a} and ${hi}% of ${b} separately. Combine the interest charges.`,
        [
          `The charges are ${(a * lo) / 100} and ${(b * hi) / 100} dollars, totaling ${charge} dollars. The two balances total $${a}+${b}=${a + b}$ dollars.`,
          `The blended rate is $${charge}\\div${a + b}\\times100=${rate}$ percent.`,
          alt
            ? `At ${lower}% the total charge is ${((a + b) * lower) / 100} dollars, saving $${charge}-${((a + b) * lower) / 100}=${charge - ((a + b) * lower) / 100}$ dollars.`
            : `Check by applying ${rate}% to ${a + b} dollars. The result is ${charge} dollars in interest.`,
        ],
        "One year of interest",
        ["Loan", "Balance", "Rate", "Charge"],
        [
          ["First", a, lo + "%", (a * lo) / 100],
          ["Second", b, hi + "%", (b * hi) / 100],
          ["Both", a + b, rate + "%", charge],
        ],
        [
          "Pool the amounts borrowed.",
          "Weight the rates by the borrowed dollars.",
          "Add the interest charges and verify the blended rate.",
        ],
      );
    },
  },
  {
    id: "fa-screen-table",
    skill: "fa-transaction-tables",
    title: "Which payments does a screening rule flag or miss?",
    goal: "Convert conditional alert rates into a two-way count table.",
    reason:
      "Distinguish the share of valid payments flagged from the share of alerts that are false.",
    opening:
      "A screening rule flags some payments for review. A false positive is a valid payment that gets flagged. A false negative is a fraudulent payment that is missed. Each error rate must identify the group supplying its denominator.",
    bridge:
      "A screen flags 9 of 10 fraudulent payments and 9 of 90 valid ones. Only 10% of valid payments are flagged, yet half the alerts are false. There are many more valid payments to begin with.",
    method: [
      "Separate fraudulent and valid payments. Apply each flagging rate only to the group it describes.",
      "Subtract flagged payments from each group to get the unflagged cells. Add the flagged column to count all alerts.",
    ],
    rule: "For group sizes $F,V$ and flagging rates $r,s$ respectively, false positives number $Vs$, missed frauds number $F(1-r)$ and the fraction of alerts that are false is $Vs/(Fr+Vs)$ when any alerts exist.",
    pitfalls: [
      "A high catch rate can coexist with many false alarms. Check the size of the valid group.",
      "Missed frauds are the unflagged part of the fraud row. The valid row cannot contain a missed fraud.",
    ],
    coach:
      "Cover the group labels and ask what denominator would make each given percentage true.",
    video:
      "Branch payments into fraud and valid, then into flagged and clear. Fold the four leaves into a table and total the alerts.",
    targets: ["alerts", "missed"],
    make(r, alt) {
      const f = r(1, 6) * 100,
        v = r(13, 82) * 100,
        detect = r(72, 96),
        falseRate = r(2, 11),
        caught = (f * detect) / 100,
        falseAlarms = (v * falseRate) / 100;
      return worked(
        `Of ${f + v} payments, ${f} were fraudulent and the rest valid. A screen flagged ${detect}% of the fraudulent payments and ${falseRate}% of the valid payments.`,
        alt
          ? [
              "How many fraudulent payments went unflagged?",
              f - caught,
              "Payments",
            ]
          : [
              "How many payments were flagged in total, including false alarms?",
              caught + falseAlarms,
              "Payments",
            ],
        `First separate the ${f} fraudulent payments from the valid payments. The ${detect}% applies only to the fraud group.`,
        [
          `There are $${f + v}-${f}=${v}$ valid payments. Their false alarms number $${v}\\times${falseRate}/100=${falseAlarms}$.`,
          `The screen catches $${f}\\times${detect}/100=${caught}$ fraudulent payments and misses $${f}-${caught}=${f - caught}$.`,
          `Combining the two flagged cells gives $${caught}+${falseAlarms}=${caught + falseAlarms}$ alerts.`,
        ],
        "Payments by actual status",
        ["Status", "Total", "Flag", "Clear"],
        [
          ["Fraud", f, caught, f - caught],
          ["Valid", v, falseAlarms, v - falseAlarms],
          ["All", f + v, caught + falseAlarms, f + v - caught - falseAlarms],
        ],
        [
          "Separate the actual groups first.",
          "Multiply each row total by its own flagging rate.",
          "Subtract each flagged count to complete the table.",
        ],
      );
    },
  },
  {
    id: "fa-branch-share",
    skill: "fa-transaction-tables",
    title: "Which group supplies the denominator?",
    document: true,
    goal: "Compare a group-specific payment percentage with the overall percentage.",
    reason:
      "Describe an association without attributing it to the payment channel.",
    opening:
      "A two-way table sorts each observation by two categories. The share of transactions in one cell among all observations is a joint relative frequency. Restrict the denominator to one row or column to obtain a conditional relative frequency.",
    bridge:
      "Out of 100 payments, 40 are online and 10 of those are late. The online-and-late share is 10% of all payments. Among online payments alone the late share is $10/40=25\\%$.",
    method: [
      "Mark the group following “among” or “of all.” Sum its cells to get the denominator.",
      "Find the part meeting both conditions. Divide by the chosen denominator and express the fraction per hundred.",
    ],
    rule: "For a group of size $G$ inside a total $N$, a cell count $C$ has joint share $C/N$ and within-group share $C/G$ when both denominators are positive.",
    pitfalls: [
      "A column total includes both channels. A joint cell contains only one channel.",
      "Different proportions show association in these records. They do not prove that choosing a channel changes payment behavior.",
    ],
    coach:
      "Ask how the denominator would change if the question instead began “Among the late payments.”",
    video:
      "Highlight one late-payment cell and cycle the denominator between one row and the whole table.",
    targets: ["conditional", "joint"],
    make(r, alt) {
      const k = r(1, 9) * 100,
        other = r(2, 4),
        on = k,
        desk = other * k,
        a = (other + 1) * r(2, 11),
        b = r(2, 21),
        late = (on * a) / 100,
        lateB = (desk * b) / 100;
      return worked(
        `The table records payment counts. Each of the ${on + desk} payments used exactly one channel and was either on time or late.`,
        alt
          ? [
              "What percent of all payments were both online and late?",
              a / (other + 1),
              "Percent",
            ]
          : ["Among online payments, what percent were late?", a, "Percent"],
        `Find the late count in the Online row. Decide whether the denominator is the whole ${on + desk} or only the Online row.`,
        [
          `There were $${on - late}+${late}=${on}$ online payments. Of these, ${late} were late.`,
          `Among online payments the late rate is $${late}/${on}\\times100=${a}$ percent.`,
          `Among all payments the online-and-late share is $${late}/${on + desk}\\times100=${a / (other + 1)}$ percent. The numerator stayed the same.`,
        ],
        "Same cell, two denominators",
        ["Group", "Both", "Base", "Share"],
        [
          ["Online", late, on, a + "%"],
          ["All", late, on + desk, a / (other + 1) + "%"],
        ],
        [
          "Use the same online late count both times.",
          "Change the denominator to match the question.",
          "A larger denominator gives a smaller share.",
        ],
        document(
          "Payments by channel",
          ["Channel", "Timely", "Late"],
          [
            ["Online", on - late, late],
            ["Desk", desk - lateB, lateB],
          ],
        ),
      );
    },
  },
];
