import type { CourseUnit, CourseBenchmark } from "./course-types";

export const businessUnits: CourseUnit[] = [
  {
    semester: 1,
    title: "Records that justify a payment",
    question:
      "Can you verify what was earned, what was charged and what reached the account?",
    templateIds: [
      "fa-pay-slip",
      "fa-hours-weight",
      "fa-invoice",
      "fa-bank-reconcile",
      "percent-applications",
    ],
    review: ["unit-rates", "signed-addition", "percent-change"],
    task: "A worker logged 12 hours at 18 dollars and 8 hours at 28 dollars. Cumulative tax rose from 310 to 370 and other deductions from 90 to 110. Find the hourly average and the net deposit. A register shows 925 dollars after that deposit and a 64-dollar check. Neither has reached the statement, which shows 617. Reconcile the two records if the register omitted one bank fee. An unexpected message asks for the account password to reverse the fee. Explain how to verify the fee independently.",
    solution:
      "Pay totals 216 plus 224, or 440 dollars. Divide by 20 hours for 22 dollars per hour. Deductions of 60 and 20 leave a 360-dollar deposit. Adjusting the statement gives 617 plus 360 minus 64, or 913. A 12-dollar fee brings the register to 913. Keep the password private. Check the account through a known bank channel instead of using the message link.",
    rubric: [
      "Weight each hourly rate by time and use changes in deductions.",
      "Show both balances after pending entries and the fee.",
      "Distinguish an unexplained charge from evidence that a message is authentic.",
    ],
  },
  {
    semester: 1,
    title: "Setting prices and meeting costs",
    question:
      "Should a seller seek the most sales, the most revenue or the most profit?",
    templateIds: [
      "fa-business-volume",
      "fa-sales-tier",
      "fa-business-optimum",
      "fa-price-window",
      "piecewise-reading",
      "piecewise-evaluate",
      "graph-of-linear-rule",
      "structure-meaning",
      "formula-value",
      "function-evaluation",
    ],
    review: ["linear-models", "function-evaluation", "quadratic-graphs"],
    task: "A shop can sell 60 minus p items when it charges p dollars per item. Each costs 10 to make and the booth costs 225. Use a spreadsheet to model whole prices from 0 through 60. Plot sales revenue and cost against price. Find the price with maximum revenue, the price with maximum profit and all prices that break even or earn a profit. At a price of 25, how many sales would cover the booth fee? A supplier offers to reduce production cost to 8 dollars for every unit after the first 20. Graph the resulting cost against units sold.",
    solution:
      "Revenue is price times quantity. It peaks at 30 dollars, with sales of 900 dollars. Profit is the product of p minus 10 and 60 minus p, less 225. Equivalently, subtract the square of the difference between p and 35 from 400. The peak is 400 dollars at 35. The two zeroes are 15 and 55. Every whole price between them, inclusive, covers cost. At 25 each sale contributes 15, requiring 15 sales. With the new supplier the cost graph starts at 225 and rises by 10 per unit to 425 at 20 units. It then rises by 8 per unit.",
    rubric: [
      "Use distinct formulas for quantity, revenue, cost and profit with appropriate domains.",
      "Show the two optima and both boundaries on the spreadsheet graph.",
      "Verify the sales threshold and connect the two cost segments at 20 units and 425 dollars.",
    ],
  },
];

export const dataUnits: CourseUnit[] = [
  {
    semester: 2,
    title: "Interest over different time intervals",
    question:
      "Which rates describe the same growth and which dates meet a savings goal?",
    templateIds: [
      "fa-period-factor",
      "fa-goal-year",
      "fa-loan-blend",
      "growth-model-rewrite",
      "rg-rational-exponent-forms",
      "symbolic-rational-exponent",
      "exponential-time-scale",
      "graph-exponential-points",
      "exponential-domain-range",
      "arithmetic-sequence-as-function",
      "geometric-sequence-as-function",
    ],
    review: ["exponent-laws", "geometric-sequences", "arithmetic-sequences"],
    task: "Two accounts start at 1,000 dollars. One adds 50 dollars a year. The other compounds by 5% every half-year. Write the annual balance rule for both and plot the first four year-end balances. Find the annual growth factor and first year the second account reaches 1,300. Express the equivalent quarterly factor as a radical and a rational power. How much more must the first account add each year to reach 1,300 in three years?",
    solution:
      "After n years the first account holds 1,000 plus 50 times n. The second holds 1,000 times 1.05 raised to twice n. The annual factor is 1.1025. Year-end balances are 1,050, 1,100, 1,150 and 1,200 for the first and about 1,102.50, 1,215.51, 1,340.10 and 1,477.46 for the second. The second account first passes 1,300 in year three. The quarterly factor is the positive square root of 1.05, or 1.05 to the power one half. The first account needs 100 each year, an increase of 50.",
    rubric: [
      "Distinguish year-end inputs from fractional growth periods.",
      "Connect the two exponents to the number of crediting periods and use full precision to compare the goal.",
      "Show the preceding year and solve for the required fixed addition.",
    ],
  },
  {
    semester: 2,
    title: "Prices, jobs and production",
    question: "What belongs in a published economic indicator?",
    templateIds: ["fa-output", "fa-stock-index", "fa-labor"],
    review: ["percent-change", "signed-addition"],
    task: "Build a report with clearly labeled denominators. A market basket holds 20 shares priced at 30 dollars and 10 at 40. Prices move to 35 and 35. Find the new level from a base of 200. Of 5,000 working-age residents, 3,500 are employed, 500 are available and looking, and 1,000 are outside the labor force. Find unemployment and recalculate if 100 stop searching. For the same region over one year, household purchases, investment, government purchases, exports and imports are 400, 90, 70, 50 and 75 million dollars respectively. What happens to measured output if the import estimate rises by 5 million while other figures stay unchanged?",
    solution:
      "The portfolio rises from 1,000 to 1,050, moving the index from 200 to 210. Unemployment is 500 out of 4,000, or 12.5%. It falls to 400 out of 3,900, about 10.26%, with no hiring. Net exports are negative 25 million. Output is 535 million, revised to 530 million if imports alone rise by 5 million.",
    rubric: [
      "Weight market prices by shares and distinguish points from percent.",
      "Show how exits change both parts of the labor-force ratio.",
      "State the sign of the trade contribution and the effect of a measurement revision.",
    ],
  },
  {
    semester: 2,
    title: "Payment alerts and evidence",
    question:
      "How much does an alert tell us, and why might a financial report mislead?",
    templateIds: [
      "fa-screen-table",
      "fa-branch-share",
      "fa-survey-weight",
      "fa-chart-scale",
      "fa-trend-fit",
      "two-way-missing",
      "two-way-association-choice",
      "conditional-frequency-choice",
      "regression-line-predict",
      "representative-sample-choice",
      "report-flaw-critique",
      "distribution-match-description",
    ],
    review: ["two-way-tables", "scatterplots", "sampling"],
    task: "Of 2,000 payments, 5% are fraudulent. A rule flags 90% of fraudulent and 10% of valid payments. Build a tree, count table and relative-frequency table. Draw a segmented bar for each group. Is a flagged payment more likely to be valid or fraudulent? A report compares 250 flags last month with the new total using bars starting at 240. Compare the visible ratio and actual change. Explain why surveying only flagged customers cannot measure overall satisfaction. Classify payment status and amount as variables. Choose a display for each separately and for the pair.",
    solution:
      "The fraud row has 90 flagged and 10 clear, or 4.5% and 0.5% of all payments. The valid row has 190 flagged and 1,710 clear, or 9.5% and 85.5%. Within rows, the flagged segments occupy 90% and 10%. Of 280 alerts, 190 are valid payments. The chart compares visible lengths of 10 and 40 even though flags rose by 30 out of 250, or 12%. Unflagged customers have no chance of selection. Status is categorical and amount numerical. Use a bar chart for status, a histogram for amount and side-by-side box plots to compare amount distributions by status.",
    rubric: [
      "Show both joint and conditional frequencies with correct group sizes.",
      "Explain why the majority of alerts can be false despite a high detection rate.",
      "Correct the chart and sample claims. Match each variable or pair with a suitable display.",
    ],
  },
];

function related(
  code: string,
  goal: string,
  types: string,
  teacherEvidence: string,
): CourseBenchmark {
  return {
    id: "MA.912." + code,
    goal,
    templateIds: types.split(" "),
    teacherEvidence,
  };
}
export const mathBenchmarks: CourseBenchmark[] = [
  related(
    "NSO.1.1",
    "Evaluate rational powers and connect them to roots.",
    "fa-period-factor rg-rational-exponent-forms",
    "Convert an annual factor into equal shorter-period factors. Explain why the positive root applies.",
  ),
  related(
    "NSO.1.2",
    "Rewrite expressions using exponent properties.",
    "symbolic-rational-exponent exponential-time-scale growth-model-rewrite",
    "Prove that two annual and monthly growth rules preserve balances on common dates.",
  ),
  related(
    "AR.1.1",
    "Interpret groups of terms and factors in money models.",
    "structure-meaning fa-sales-tier fa-business-optimum",
    "Identify the units of a product, the role of a fixed cost and which factor describes growth.",
  ),
  related(
    "AR.1.2",
    "Isolate an unknown in a business or finance formula.",
    "formula-value fa-earnings fa-continuous",
    "Rearrange a compound-interest formula for principal symbolically before substituting.",
  ),
  related(
    "AR.2.5",
    "Graph linear models and interpret constraints.",
    "graph-of-linear-rule fa-business-volume fa-earnings",
    "Draw both cost and revenue with units, intercepts and feasible quantities. Interpret their intersection.",
  ),
  related(
    "AR.5.7",
    "Use exponential functions to solve growth questions.",
    "graph-exponential-points exponential-domain-range fa-goal-year",
    "Plot growth at eligible dates and explain the initial value, domain, range and threshold.",
  ),
  related(
    "AR.9.10",
    "Interpret and graph piecewise financial rules.",
    "fa-sales-tier fa-policy-choice piecewise-reading piecewise-evaluate",
    "Graph each segment with the boundary assigned correctly. Explain changes in slope or jumps.",
  ),
  related(
    "AR.10.1",
    "Model equal additions as arithmetic sequences.",
    "arithmetic-sequence-as-function savings-plan-growth fa-adjustable-cost",
    "Compare a first term indexed from one with an opening balance indexed from zero.",
  ),
  related(
    "AR.10.2",
    "Model repeated factors as geometric sequences.",
    "geometric-sequence-as-function fa-goal-year fa-period-factor",
    "Write an explicit rule and use it to locate a whole-number date.",
  ),
  related(
    "F.1.2",
    "Evaluate a function at an allowed input and interpret its output.",
    "function-evaluation fa-price-window fa-sales-tier",
    "State the units and explain why one proposed input is outside the model.",
  ),
  related(
    "F.3.2",
    "Combine functions and interpret the resulting domain.",
    "fa-business-optimum fa-price-window fa-own-or-rent",
    "Build a revenue product and subtract cost. Compare cost per unit by dividing on a positive domain.",
  ),
  related(
    "DP.1.2",
    "Distinguish data types and compare suitable displays.",
    "distribution-match-description fa-branch-share fa-trend-fit",
    "Classify categorical and numerical variables. Match univariate and bivariate data to displays and explain what each reveals.",
  ),
  related(
    "DP.2.4",
    "Fit a line to paired numerical data and interpret its parameters.",
    "fa-trend-fit regression-line-predict",
    "Fit a cost line in a spreadsheet. Interpret slope and intercept, check residuals and flag extrapolation.",
  ),
  related(
    "DP.3.1",
    "Reconstruct count tables and examine associations.",
    "two-way-missing two-way-association-choice fa-screen-table",
    "Construct a two-way count table and compare proportions conditional on each row.",
  ),
  related(
    "DP.3.2",
    "Combine group sizes and conditional rates in a relative-frequency table.",
    "fa-screen-table fa-survey-weight",
    "Construct a probability tree, multiply along branches and verify the row and column totals.",
  ),
  related(
    "DP.3.3",
    "Interpret joint and conditional shares in tables and segmented bars.",
    "fa-branch-share fa-screen-table conditional-frequency-choice",
    "Compare both error types. Re-express the same cell using the whole table and a single group.",
  ),
  related(
    "DP.5.11",
    "Evaluate statistical claims, displays and sampling decisions.",
    "fa-chart-scale fa-survey-weight report-flaw-critique representative-sample-choice",
    "Audit a published report, redraw its display, name excluded customers and state which conclusion the design supports.",
  ),
];
