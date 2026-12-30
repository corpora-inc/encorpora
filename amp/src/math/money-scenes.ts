import { ledger } from "./discrete-visual";
import { act, lessonStep, table } from "./scene/author";
import type { Scene } from "./scene/spec";
import {
  formulaBalanceCents,
  simpleCents,
  yearlyBalances,
} from "./interest-formula-gap";

/** Amounts are in cents until displayed in a column headed "Dollars". */
export const amount = (cents: number) => (cents / 100).toFixed(2);

/** Reveal one account entry at a time. The text and amount stay paired. */
export function account(
  title: string,
  lines: [label: string, dollars: number | string, step: string][],
  unit = "Dollars",
) {
  return table({
    id: "book",
    corner: "Entry",
    columns: [unit],
    rows: lines.map(([label, value]) => ({ label, cells: [value] })),
  }).scene({
    title,
    width: 360,
    maxHeight: 300,
    steps: lines.map(([, , text], i) =>
      lessonStep(text, act.appear(`book.cell.${i}.0`)),
    ),
  });
}

export function compareInterest(
  principal: number,
  years: number,
  simpleRate: number,
  compoundRate: number,
  formula: boolean,
  simpleName: string,
  compoundName: string,
  compareGains: boolean,
) {
  const cents = principal * 100;
  const amounts = formula
    ? null
    : yearlyBalances(cents, 2 * compoundRate, years)!;
  const year = (y: number): [string, string, string] => {
    const simple = simpleCents(cents, simpleRate * 2, y)!;
    const compound =
      y === 0
        ? cents
        : formula
          ? formulaBalanceCents(cents, 2 * compoundRate, y)!
          : amounts![y]!;
    return [String(y), amount(simple), amount(compound)];
  };
  const rows = [...new Set([0, 1, years - 1, years])].map(year);
  return ledger(
    "Balances in dollars",
    "Year",
    [simpleName, compoundName],
    rows,
    [
      `${simpleName === "Simple" ? "" : simpleName + " uses simple interest. "}Simple interest adds ${simpleRate}% of the original ${principal} dollars each year.`,
      `${compoundName === "Compound" ? "" : compoundName + " compounds. "}Compound interest applies ${compoundRate}% to the growing balance. ${formula ? "Shown to cents. Use unrounded values until the final balance." : "Round each year’s interest to cents."} ${compareGains ? "Subtract year 1 from year 2 in each column. Compare those two gains." : "Both start equal. The difference in final balances is also the difference in interest."}`,
    ],
  );
}

export function loanTotals(
  principal: number,
  months: number,
  monthly: number,
  fee: number,
  comparison?: [number, number],
  byRate = false,
) {
  if (comparison) {
    const [otherMonths, otherMonthly] = comparison;
    const labels = byRate ? ["Lower", "Higher"] : ["First", "Second"];
    return ledger(
      byRate ? "Repayment by rate in dollars" : "Total cost in dollars",
      "Loan",
      ["Months", "Payment", "Total"],
      [
        [labels[0]!, months, monthly, months * monthly],
        [
          labels[1]!,
          otherMonths,
          otherMonthly,
          otherMonths * otherMonthly + fee,
        ],
      ],
      [
        "Count the monthly payments on each loan.",
        "Read the payment for each term. A lower payment can last longer.",
        fee
          ? `Multiply each payment by its count. Add the one-time fee of ${fee} dollars only to the second total.`
          : "Multiply across each row. Compare the complete totals.",
      ],
    );
  }
  return account("Where the payments go", [
    ["Borrowed", principal, "This is the amount the lender advances."],
    [
      "Repaid",
      months * monthly,
      `${months} payments of ${monthly} dollars make up the full repayment.`,
    ],
    [
      "Loan cost",
      months * monthly - principal,
      "Subtract the amount borrowed to isolate the finance charge.",
    ],
  ]);
}

export function savingPlan(
  start: number,
  deposit: number,
  months: number,
  goal?: number,
  extend = false,
) {
  const samples = [
    ...new Set([0, 1, ...(extend ? [2, 3] : []), months - 1, months]),
  ];
  return ledger(
    "Savings in dollars",
    "Month",
    ["Deposits", "Balance"],
    samples.map((m) => [String(m), m * deposit, start + m * deposit]),
    [
      `By month ${months}, there have been ${months} deposits of ${deposit} dollars each.`,
      goal
        ? `Add the starting ${start} dollars. Check the last two balances against the goal of ${goal} dollars.`
        : `Add the starting ${start} dollars to the deposits in each row.`,
    ],
  );
}

export function planPair(
  first: number,
  incFirst: number,
  second: number,
  incSecond: number,
  n: number,
  whole = false,
) {
  return ledger(
    "Plan totals in dollars",
    whole ? "Input" : "Month",
    ["Plan A", "Plan B"],
    [...new Set([0, n - 1, n])].map((x) => [
      String(x),
      first + incFirst * x,
      second + incSecond * x,
    ]),
    [
      `Plan A starts at ${first} ${first === 1 ? "dollar" : "dollars"} and increases by ${incFirst} per ${whole ? "unit" : "month"}.`,
      `Plan B starts at ${second} dollars and increases by ${incSecond} per ${whole ? "unit" : "month"}. ${whole ? "Check the last two inputs. A tie is not cheaper." : "Compare the two totals in the same row."}`,
    ],
  );
}

export function repayments(
  months: [interest: number, reduction: number, remaining: number][],
): Scene {
  return ledger(
    "Payments in dollars",
    "Month",
    ["Interest", "Reduction", "Owed"],
    months.map(([interest, reduction, remaining], i) => [
      String(i + 1),
      amount(interest),
      amount(reduction),
      amount(remaining),
    ]),
    [
      "Charge interest on the balance at the start of each month.",
      "Subtract interest from the payment. The rest reduces the debt.",
      "Subtract the reduction from the starting balance. Carry the amount owed into the next month.",
    ],
  );
}

export function breakEven(
  price: number,
  unitCost: number,
  fixed: number,
  quantities: number[],
) {
  return ledger(
    "Revenue and cost in dollars",
    "Sold",
    ["Revenue", "Cost", "Profit"],
    quantities.map((q) => [
      String(q),
      price * q,
      fixed + unitCost * q,
      (price - unitCost) * q - fixed,
    ]),
    [
      `Each sale brings in ${price} dollars.`,
      `Include the fixed cost of ${fixed} dollars even at zero sales. Each item adds ${unitCost === 1 ? "one dollar" : unitCost + " dollars"} to cost.`,
      "Subtract cost from revenue. A negative result means a loss. Zero means the sales exactly cover the costs.",
    ],
  );
}
