import {
  businessUnits,
  dataUnits,
  mathBenchmarks,
} from "./financial-algebra-transfer";
import { financialCourseUrl } from "./financial-evidence";
import type { CourseGuide, CourseSkill } from "./course-types";

// Semester two starts from existing math skills, so a learner can enter
// through investing without completing a borrowing sequence first.
export const newSkills: CourseSkill[] = [
  {
    id: "fa-pay",
    title: "Pay models and income tax",
    gradeBand: "algebra-1",
    strand: "algebra",
    description:
      "Compare pay offers and apply deductions before calculating tax by bracket.",
    prerequisites: ["financial-literacy-middle", "two-step-equations"],
  },
  {
    id: "fa-budget",
    title: "Spending limits and cash flow",
    gradeBand: "algebra-1",
    strand: "algebra",
    description:
      "Find feasible purchases and opening balances under competing cash constraints.",
    prerequisites: ["financial-literacy-middle", "linear-inequalities"],
  },
  {
    id: "fa-credit",
    title: "Loan payments and financing charges",
    gradeBand: "algebra-1",
    strand: "algebra",
    description:
      "Track changing principal and evaluate the cost of fees, deferral and refinancing.",
    prerequisites: ["percent-change", "linear-models", "linear-inequalities"],
  },
  {
    id: "fa-housing",
    title: "Mortgages and housing costs",
    gradeBand: "algebra-1",
    strand: "algebra",
    description:
      "Compare housing costs, payment limits, equity and final loan obligations.",
    prerequisites: ["fa-credit", "linear-equations", "percentages"],
  },
  {
    id: "fa-insurance",
    title: "Insurance premiums and claims",
    gradeBand: "algebra-1",
    strand: "functions",
    description:
      "Model policy costs as a covered loss crosses deductible thresholds.",
    prerequisites: ["compare-functions", "piecewise-functions", "percentages"],
  },
  {
    id: "fa-savings",
    title: "Time value and purchasing power",
    gradeBand: "algebra-2",
    strand: "functions",
    description:
      "Move amounts between dates, accumulate deposits and adjust for price changes.",
    prerequisites: ["exponential-models"],
  },
  {
    id: "fa-investment",
    title: "Returns and investment risk",
    gradeBand: "algebra-1",
    strand: "data",
    description:
      "Track investment income, trading costs and portfolio returns against evidence.",
    prerequisites: ["percent-change", "mean-median", "signed-addition"],
  },
  {
    id: "fa-retirement",
    title: "Contributions and retirement income",
    gradeBand: "algebra-2",
    strand: "functions",
    description:
      "Compare employer contributions, tax timing and income from accumulated savings.",
    prerequisites: ["fa-savings", "percent-change"],
  },
  {
    id: "fa-bank-services",
    title: "Statements, invoices and payslips",
    gradeBand: "algebra-1",
    strand: "algebra",
    description:
      "Reconcile transaction records, correct charges and distinguish earnings from deposits.",
    prerequisites: ["signed-addition", "financial-literacy-middle"],
  },
  {
    id: "fa-business",
    title: "Costs, prices and business decisions",
    gradeBand: "algebra-1",
    strand: "functions",
    description:
      "Combine revenue and cost functions, locate a sales threshold and evaluate tiered prices.",
    prerequisites: [
      "linear-models",
      "linear-equations",
      "function-evaluation",
      "linear-inequalities",
      "financial-literacy-elementary",
    ],
  },
  {
    id: "fa-market-pricing",
    title: "Demand and profitable prices",
    gradeBand: "algebra-1",
    strand: "functions",
    description:
      "Compare quadratic revenue and profit models and find the prices that cover costs.",
    prerequisites: ["fa-business", "quadratic-graphs"],
  },
  {
    id: "fa-periods",
    title: "Equivalent growth periods",
    gradeBand: "algebra-2",
    strand: "functions",
    description:
      "Convert compound factors across time units and solve for the initial value or elapsed periods.",
    prerequisites: ["exponential-models", "rational-exponents"],
  },
  {
    id: "fa-mortgage-schedule",
    title: "Loan resets and final balances",
    gradeBand: "algebra-2",
    strand: "functions",
    description:
      "Model interest on declining balances and check a payoff after a rate reset.",
    prerequisites: ["fa-credit", "arithmetic-sequences"],
  },
  {
    id: "fa-weighted-rates",
    title: "Weighted rates and income",
    gradeBand: "algebra-1",
    strand: "data",
    description:
      "Combine amounts at different rates using a common unit and denominator.",
    prerequisites: [
      "statistics-mean",
      "percentages",
      "unit-rates",
      "two-step-equations",
      "aq-composite-ratings",
    ],
  },
  {
    id: "fa-price-levels",
    title: "Market and economic indicators",
    gradeBand: "algebra-1",
    strand: "data",
    description:
      "Construct market indices and distinguish the populations and flows behind economic indicators.",
    prerequisites: ["percent-change", "signed-addition"],
  },
  {
    id: "fa-transaction-tables",
    title: "Conditional transaction frequencies",
    gradeBand: "algebra-1",
    strand: "data",
    description:
      "Build and interpret payment and screening tables using joint and conditional shares.",
    prerequisites: ["two-way-tables", "categorical-association", "percentages"],
  },
  {
    id: "fa-reports",
    title: "Evidence in financial reports",
    gradeBand: "algebra-1",
    strand: "data",
    description:
      "Test the scale and sample behind a claim and interpret a fitted cost line.",
    prerequisites: ["scatterplots", "sampling", "percent-change"],
  },
  {
    id: "fa-warranty-risk",
    title: "Protection plans and uncertain costs",
    gradeBand: "algebra-1",
    strand: "probability",
    description:
      "Compare protection costs across possible claim counts and failure probabilities.",
    prerequisites: ["fa-insurance", "probability", "linear-inequalities"],
  },
];

function benchmark(
  code: string,
  goal: string,
  templateIds: string[],
  teacherEvidence: string,
) {
  return { id: "MA.912.FL." + code, goal, templateIds, teacherEvidence };
}

export const guide: CourseGuide = {
  title: "Financial Algebra",
  source:
    "Florida Mathematics for Data and Financial Literacy (1200384) and the July 2025 Financial Literacy strand",
  sourceUrl: financialCourseUrl,
  units: [
    ...businessUnits,
    {
      semester: 1,
      title: "Earnings and deductions",
      question:
        "When does a commission offer beat an hourly job, and how much of the extra pay survives tax?",
      templateIds: [
        "fa-earnings",
        "payroll-property-tax",
        "tax-bracket-owed",
        "fa-deduction",
      ],
      review: [
        "two-step-equations",
        "percent-change",
        "financial-literacy-middle",
      ],
      task: "Compare 30 hours at 20 dollars per hour with a 400-dollar base plus 5% of weekly sales. Find the tie and compare pay at 5,000 dollars in sales. For a separate model return, start with 45,000 dollars of annual income. Choose a standard deduction of 9,000 or eligible expenses of 6,500 and 3,500. Charge 10% on the first 30,000 taxable dollars and 20% on the rest. With 4,200 dollars withheld, find the refund or balance due.",
      solution:
        "The hourly job pays 600 dollars. A 200-dollar commission requires 4,000 dollars of sales. At 5,000 the commission job pays 650, a 50-dollar advantage. Itemizing gives 10,000 in deductions, leaving 35,000 taxable. Tax is 3,000 plus 1,000, so 200 dollars comes back. The standard deduction would leave 36,000 taxable and use all the withholding.",
      rubric: [
        "Write both weekly pay rules and solve the tie.",
        "Compare deductions and tax only the part inside each bracket.",
        "Reconcile withholding with tax and name the direction of the payment.",
      ],
    },
    {
      semester: 1,
      title: "Budgets and cash on hand",
      question: "Can a plan that balances for the month fail on the first day?",
      templateIds: [
        "budget-percent-share",
        "fa-budget-limit",
        "fa-cash-flow",
        "net-worth-statement",
      ],
      review: [
        "financial-literacy-middle",
        "signed-addition",
        "linear-inequalities",
      ],
      task: "A household has 700 dollars in checking, 1,900 in savings and a 900-dollar debt. This month 1,100 rent clears before a 2,400 paycheck. Groceries and transport cost 720 after payday. Maintain a 100-dollar checking reserve. Find net worth before rent, the smallest transfer needed before rent and the amount available to save from this month’s income. Repeat the budget for a 1,900 paycheck.",
      solution:
        "Opening net worth is 1,700 dollars. Checking needs 1,200 before rent, so transfer 500 from savings. The transfer leaves net worth unchanged. Income less 1,820 in expenses gives 580 dollars available to save or 80 with the smaller paycheck. After bills clear, move back 500 to restore savings, then add the 580 or 80 surplus.",
      rubric: [
        "Classify cash and debt correctly and explain why the transfer preserves wealth.",
        "Show the checking balance immediately after rent.",
        "Produce two budgets and distinguish the transfer from income.",
      ],
    },
    {
      semester: 1,
      title: "Cash, cards and deferred debt",
      question:
        "How does the timing of a fee or payment affect borrowing cost?",
      templateIds: [
        "financial-terms-classify",
        "credit-cost-concepts",
        "credit-card-balance",
        "fa-borrowing-rate",
        "fa-deferred",
        "fa-credit-tier",
        "fa-student-loan",
      ],
      review: ["percent-change", "linear-models"],
      task: "A purchase costs 1,000 dollars by debit today. A lender instead advances 1,000 on a face amount of 1,050 and collects 1,155 in one year. Find the interest rate on the face amount and the annual percentage rate on cash received. Separately, a student can pay 60 dollars of interest each year on a 1,000-dollar loan or capitalize 6% interest annually for two years. Compare the combined payments and payoff at the end of year two. Explain how a lender might distinguish an agreed deferral from a missed payment when reviewing a mortgage application.",
      solution:
        "Interest is 105 dollars on 1,050, or 10%. The cost including the withheld fee is 155 on 1,000, or 15.5%. Debit avoids that cost but uses 1,000 today. Paying interest as it accrues costs 120 plus 1,000 principal. Deferring both payments leaves 1,123.60 due, an extra 3.60 because year one’s interest accrues interest. An approved pause follows the agreement while a missed payment can signal repayment risk. A lender may consider both payment history and the outstanding balance. No score change follows from these amounts alone.",
      rubric: [
        "Distinguish cash received, face amount and final payment.",
        "Use the correct denominator for each rate.",
        "Explain the cash-flow tradeoff and distinguish payment history from the amount owed.",
      ],
    },
    {
      semester: 1,
      title: "Car payments and payoff plans",
      question:
        "Which offer fits a monthly limit and which costs less overall?",
      templateIds: [
        "incentive-compare",
        "loan-total-cost",
        "loan-compare-options",
        "fa-amortization",
        "fa-refinance",
      ],
      review: ["linear-models", "percent-change", "linear-inequalities"],
      task: "A car costs 14,000 dollars. After 2,000 down, offer A requires 36 payments of 400 and a 150 fee. Offer B requires 48 payments of 315 and a 75 fee. Upfront cash is available, but the monthly limit is 350. Compare the offers with a lease at 410 per month for 48 months and no upfront payment. Ignore resale and maintenance. Separately, a 12,000-dollar loan adds 1% interest in month one and 1.2% each month thereafter before payment. Carry full precision until reporting. Show the first two balances for payments of 315. Check whether 48 such payments clear the loan. Find a plan within the 350 monthly limit that clears it within 48 months. There is no prepayment penalty.",
      solution:
        "Offer A costs 16,550 dollars, B costs 17,195 and the lease costs 19,680. Only B meets the monthly limit, leaving 35 each month. B costs 2,075 more upfront than leasing but saves 95 per month, first covering the difference in month 22. On the separate loan, paying 315 after interest of 120 leaves 11,805. The next 141.66 in interest and 315 payment leave 11,631.66. Multiply each balance by 1.012 and subtract 315 through month 48. The debt left is 945.27 dollars. Instead, pay 350 from the start. Month one ends at 11,770. After 44 payments, the final amount with month 45 interest is 112.52 dollars.",
      rubric: [
        "Include each upfront charge once and compare totals at the stated horizons.",
        "Show why the least total and the feasible choice differ.",
        "Update the balance before applying the reset rate and justify a payment plan.",
      ],
    },
    {
      semester: 1,
      title: "Housing and mortgage choices",
      question:
        "How do fees, borrowing limits and the last payment affect a home purchase?",
      templateIds: [
        "fa-own-or-rent",
        "fa-equity",
        "fa-debt-limit",
        "fa-closing-costs",
        "fa-mortgage-points",
        "fa-balloon",
        "fa-recast",
        "fa-adjustable-cost",
      ],
      review: ["fa-credit", "linear-equations", "percent-change"],
      task: "A buyer puts 20,000 down on a 120,000-dollar home. Fees include one point, 1% origination, brokerage charged at its cap of 0.5% of the gross loan, stamps at 2 per 1,000 borrowed and 10 of 30 days of a 300-dollar expense. Compare three simplified five-year contracts with equal fees. Each charges interest on opening principal. Fixed and adjustable pay 20,000 of principal yearly. Fixed charges 5%. Adjustable charges 4% for two years and then a constant rate of your choice. Balloon charges 4% annually with all principal due in year five. Write cumulative payment rules, compare at a reset of 7% and find the reset rate that makes the five-year adjustable and fixed totals equal.",
      solution:
        "Borrow 100,000. Fees are 1,000, 1,000, 500, 200 and 100, so closing cash is 22,800. Through year n, fixed and adjustable each repay 20,000 times n plus the sum of rates times opening balances of 100, 80, 60, 40 and 20 thousand. Fixed interest totals 15,000. Adjustable interest is 7,200 plus 120,000 times the reset rate, or 15,600 at 7%. The tie is 6.5%. Balloon payments total 4,000 times n until the extra 100,000 at year five. Its last payment is 104,000. Total outlays including closing cash are 137,800, 138,400 and 142,800 dollars at the stated reset.",
      rubric: [
        "Compute each fee on its stated base and distinguish equity from fees.",
        "Show each yearly balance and a cumulative rule that handles the last payment.",
        "Solve the reset boundary and compare total cash including closing.",
      ],
    },
    {
      semester: 1,
      title: "Premiums, deductibles and insurance risk",
      question:
        "When does paying more for coverage reduce the customer’s total cost?",
      templateIds: [
        "fa-claim",
        "fa-policy-choice",
        "fa-warranty-break",
        "fa-warranty-fleet",
        "strategy-expected-value",
      ],
      review: ["percent-change", "compare-functions"],
      task: "Home policy A costs 900 dollars a year with a 1,000 deductible. Policy B costs 1,200 with a 500 deductible. Each covers the full excess. Compare costs at zero and 1,500 dollars of damage, then locate the tie. An auto pair has the same deductibles but a 400 premium difference, with the lower deductible costing more. Find its tie. A medical plan adds 20% coinsurance above a 500 deductible. Split a 1,500 bill. Finally compare two life policies with identical coverage for a fixed year, one at 30 a month and the other at 340 annually plus a 25 fee. In a spreadsheet compare a 70-dollar warranty with a 10% chance of a 600-dollar repair it would cover in full.",
      solution:
        "The home policies cost 900 and 1,200 with no claim or 1,900 and 1,700 at 1,500 damage. Between deductibles B costs 1,700, so A ties at 800 damage. The auto tie is 500 plus 400, or 900. The medical customer pays 500 plus 200, leaving 800 to the insurer. Life costs are 360 and 365 for the same year. Expected repair cost is 60 dollars. The warranty costs 10 more on average but removes the risk of a 600-dollar bill.",
      rubric: [
        "Use the smaller of loss and deductible first, then add the customer’s 20% share of any medical excess.",
        "Locate each crossing and check that it falls between deductibles.",
        "Separate premiums, fees and uncovered losses and compare equal coverage periods. Contrast expected cost with the largest loss.",
      ],
    },
    ...dataUnits,
    {
      semester: 2,
      title: "Growth and present value",
      question: "How much today will meet a future goal?",
      templateIds: [
        "interest-table-type",
        "compound-growth",
        "interest-compare-years",
        "fa-continuous",
      ],
      review: ["percent-change", "geometric-sequences", "exponential-models"],
      task: "Place 1,000 dollars for two years at 5% under simple, annual compound and continuous interest. For continuous growth use factors 1.051271 after one year and 1.105171 after two. Make a year-by-year table to the nearest cent. Explain each pattern and find the deposit that reaches 2,000 dollars in two years with annual compounding. Round the deposit up to a cent if needed.",
      solution:
        "Simple balances are 1,000, 1,050 and 1,100. Annual compounding gives 1,000, 1,050 and 1,102.50. Continuous growth gives 1,000, 1,051.27 and 1,105.17. Simple adds 50 every year. The other two use constant annual factors of 1.05 and about 1.051271. Dividing 2,000 by 1.1025 gives just over 1,814.05, so deposit 1,814.06.",
      rubric: [
        "Show balances at common dates and carry precision to the end.",
        "Describe a constant difference and two constant ratios.",
        "Reverse the appropriate factor and check that a cent less misses the target.",
      ],
    },
    {
      semester: 2,
      title: "Regular deposits and purchasing power",
      question: "Will a series of deposits meet a goal if prices rise?",
      templateIds: [
        "savings-plan-growth",
        "fa-deposit-series",
        "fa-price-index",
      ],
      review: ["percent-change", "exponential-models"],
      task: "A basket of three books at 10 dollars each and two kits at 15 costs 60 dollars. At the goal date each book costs 12 and each kit 18. Find the new index with the original basket at 100. For a separate sample economy, 12 people in a labor force of 300 are unemployed. Imports are 90 million and exports 75 million. Calculate unemployment and the trade deficit. A class deposits 200 dollars at each year’s end for three years at 5%. Can it buy nine baskets at the end of year three, just after the third deposit? Find the balance at that same date if each deposit moves to the beginning of its year.",
      solution:
        "The new basket costs 72 dollars, an index of 120 and a 20% increase. Nine cost 648. The unemployment rate is 12 divided by 300, or 4%. Imports exceed exports by 15 million. The three deposits grow to 220.50, 210 and 200, for 630.50, short by 17.50. Beginning deposits multiply that total by 1.05, giving 662.025 before rounding, enough for nine.",
      rubric: [
        "Price the same quantities at both dates and interpret both economic indicators.",
        "Give every deposit its own growth period count.",
        "Compare each fund balance with the goal in future dollars.",
      ],
    },
    {
      semester: 2,
      title: "Investment purchases and income",
      question: "How much of a stated gain survives transaction costs?",
      templateIds: [
        "profit-cost-breakeven",
        "fa-exchange",
        "fa-investment-return",
        "fa-yield",
      ],
      review: ["percent-change", "unit-rates", "decimal-arithmetic"],
      task: "From 1,000 dollars, buy whole shares at 48 after a flat 10-dollar charge. Hold for one year. Each share pays 2 in dividends that year and sells at 46. Selling costs another 10. Reconcile the account, then compare income alone with preferred shares paying 3 annually per 60-dollar share and a bond with a 4% annual coupon at face value on the same amount invested in shares. Finally convert the ending cash to pesos at 18 per dollar after a 5-dollar exchange fee.",
      solution:
        "990 buys 20 shares for 960, leaving 30. Sale proceeds are 920 before the selling fee. Adding 40 in dividends and 30 in cash, then deducting 10, gives 980, a 20-dollar loss. Preferred income is 16 times 3, or 48. Bond income is 38.40. Common income of 40 exceeds bond income but misses preferred income. Exchanging 975 dollars yields 17,550 pesos.",
      rubric: [
        "Account for unspent cash and both fees.",
        "Compare cash income on 960 dollars and explain the total loss.",
        "Convert only the cash left after the exchange fee.",
      ],
    },
    {
      semester: 2,
      title: "Portfolio risk and evidence",
      question: "What do past results tell us about a promised return?",
      templateIds: ["fa-portfolio", "fa-claims"],
      review: ["percent-change", "mean-median", "signed-multiplication"],
      task: "A stock fund gained 8%, lost 12%, then gained 10%. A bond fund earned 2% each year. Compare 10,000 dollars entirely in stocks with a mix of 6,000 in stocks and 4,000 in bonds. Leave money invested without rebalancing. Evaluate an ad guaranteeing 15% every year based on this record. Describe another way to diversify and one fact to verify before relying on the ad.",
      solution:
        "The stock-only path is 10,800, 9,504 and 10,454.40. The mix follows 10,560, 9,864 and 10,517.47 to cents, from final holdings of 6,272.64 and 4,244.832. The mix fell less in year two in this example. The promise exceeds the best stock year by five percentage points and has no support in these data. Compare holdings across industries or issuers and request independent evidence for the guarantee and its terms.",
      rubric: [
        "Compound each holding separately without resetting weights.",
        "Compare both the decline and ending value without claiming safety.",
        "Evaluate the guarantee against observed evidence and identify a specific follow-up check.",
      ],
    },
    {
      semester: 2,
      title: "Retirement contributions and taxes",
      question:
        "How do matching rules and tax timing change spendable savings?",
      templateIds: ["fa-match", "fa-tax-timing"],
      review: ["percent-change", "fa-savings"],
      task: "Compare two hypothetical workplace plans for a 60,000-dollar salary with an 8% contribution. A 401(k) matches half of contributions through 6% of pay. A 403(b) matches all contributions through 4% of pay. Separately model a 3,000-dollar pretax allocation to either a traditional IRA taxed at 15% on withdrawal or a Roth IRA taxed at 20% before deposit with a tax-free payout. Both triple. Find spendable amounts and the future tax rate that ties them.",
      solution:
        "Worker contributions are 4,800. The first employer adds 1,800 and the second adds 2,400, bringing totals to 6,600 and 7,200. In the IRA comparison, the traditional balance of 9,000 leaves 7,650. The Roth deposit of 2,400 grows to 7,200. A future rate of 20% makes 9,000 after 20% tax equal 7,200. The example uses only the stated plan terms.",
      rubric: [
        "Apply the cap before matching and keep the full worker contribution.",
        "Use equal pretax resources for both tax models.",
        "Solve the tie and explain which assumption changes the result.",
      ],
    },
    {
      semester: 2,
      title: "Retirement income and withdrawals",
      question: "How long can savings support a planned income?",
      templateIds: ["fa-retirement-goal", "fa-drawdown"],
      review: ["fa-savings", "linear-equations"],
      task: "Build a fictional monthly retirement budget with at least three spending categories totaling more than 1,800 dollars and less than 2,700 dollars. Use 1,800 dollars of monthly pension income. Compare a fixed 20-year payout priced at 14 dollars per dollar of annual income with withdrawing the same annual gap from 170,000 dollars at year-end. Test 10% growth then a 10% loss and the reverse. Compare the quote with available funds. Raise one category by 100 per month and reprice the payout. Identify missing data for years beyond the quote.",
      solution:
        "One budget uses 1,300 for housing, 600 for food and 700 for other costs. Its gap is 800 monthly or 9,600 annually. The quote covers only 20 years. Paying 134,400 upfront leaves 35,600 of the 170,000. Spending 100 more per month raises the annual gap to 10,800, so the revised quote costs 151,200 and leaves 18,800. For the original spending plan, consider withdrawals instead. With withdrawals, growth first leaves 177,400 then 150,060. Loss first leaves 143,400 then 148,140. A 1,920 difference arises from the withdrawals. A longer horizon needs assumptions about future spending, returns and other income.",
      rubric: [
        "Organize budget data, document assumptions and reconcile monthly with annual figures.",
        "Compare the quote with available funds and show both withdrawal sequences.",
        "Name the coverage period and test how one changed assumption affects the plan.",
      ],
    },
  ],
  benchmarks: [
    ...mathBenchmarks,
    benchmark(
      "1.1",
      "Apply arithmetic and percents to monetary decisions.",
      [
        "incentive-compare",
        "payroll-property-tax",
        "fa-budget-limit",
        "fa-investment-return",
        "percent-applications",
        "fa-invoice",
        "fa-pay-slip",
      ],
      "Explain the bases used for fees, tips, markup, discount, interest and percent error.",
    ),
    benchmark(
      "1.2",
      "Use ratios to compare purchases, earnings and financing.",
      [
        "fa-earnings",
        "fa-debt-limit",
        "fa-exchange",
        "fa-bank-reconcile",
        "fa-invoice",
      ],
      "Label units and explain what happens to the ratio when one input doubles.",
    ),
    benchmark(
      "1.3",
      "Use technology to calculate weighted averages.",
      ["fa-portfolio", "fa-yield", "fa-hours-weight", "fa-loan-blend"],
      "In a spreadsheet, divide each holding by total value. Multiply each return by its weight, sum and compare with equal weights.",
    ),
    benchmark(
      "2.1",
      "Track assets, debts and net worth over time.",
      ["net-worth-statement", "fa-equity"],
      "Chart personal and business net worth in a spreadsheet. Distinguish liquid funds from capital assets.",
    ),
    benchmark(
      "2.2",
      "Model revenue, costs and profit from business data.",
      [
        "profit-cost-breakeven",
        "fa-investment-return",
        "fa-business-volume",
        "fa-business-optimum",
        "fa-price-window",
      ],
      "Graph sales and expenses in a spreadsheet. Predict profit and compare choices that maximize revenue, maximize profit or minimize cost.",
    ),
    benchmark(
      "2.3",
      "Interpret price, output, employment, market and trade indicators.",
      [
        "fa-price-index",
        "fa-claims",
        "fa-stock-index",
        "fa-labor",
        "fa-output",
      ],
      "Use a sample data set to explain a basket index, GDP, a stock index, unemployment and the trade gap. Describe how measurement error affects each estimate.",
    ),
    benchmark(
      "2.4",
      "Convert currencies and compare transaction charges.",
      ["fa-exchange"],
      "Record a dated exchange quote and compare conversion, foreign transaction and merchant conversion charges.",
    ),
    benchmark(
      "2.5",
      "Build feasible budgets and manage cash at different incomes.",
      [
        "budget-percent-share",
        "fa-budget-limit",
        "fa-cash-flow",
        "savings-plan-growth",
        "fa-bank-reconcile",
      ],
      "Model household and business budgets in a spreadsheet. Test account transfers and higher prices.",
    ),
    benchmark(
      "2.6",
      "Calculate a sample federal income tax obligation.",
      [
        "tax-bracket-owed",
        "payroll-property-tax",
        "fa-deduction",
        "fa-pay-slip",
      ],
      "Use a supplied tax table in a spreadsheet. Compare deductions, reconcile withholding and connect the slope of each graph segment to its marginal rate.",
    ),
    benchmark(
      "3.1",
      "Compare simple, periodic and continuous growth.",
      [
        "interest-compare-years",
        "compound-growth",
        "fa-continuous",
        "fa-borrowing-rate",
        "fa-period-factor",
      ],
      "Compare all three balances at common dates and explain which rates and fees enter APR.",
    ),
    benchmark(
      "3.2",
      "Solve for amounts and time in interest models.",
      [
        "interest-compare-years",
        "compound-growth",
        "fa-continuous",
        "fa-period-factor",
        "fa-goal-year",
      ],
      "Find a quarterly balance and solve for doubling time. Restrict Algebra 1 cases to simple and periodic interest.",
    ),
    benchmark(
      "3.3",
      "Move cash amounts between present and future dates.",
      ["fa-continuous", "fa-deposit-series", "fa-retirement-goal"],
      "Reverse a growth factor and reconcile deposits at different dates.",
    ),
    benchmark(
      "3.4",
      "Connect simple and compound interest with linear and exponential functions.",
      ["interest-table-type", "interest-compare-years", "fa-continuous"],
      "Justify constant differences and constant ratios. Include continuous growth beyond Algebra 1.",
    ),
    benchmark(
      "3.5",
      "Compare direct payment with financing.",
      [
        "financial-terms-classify",
        "credit-cost-concepts",
        "loan-compare-options",
        "fa-bank-reconcile",
      ],
      "Compare cash, debit, card and installment payments for a household and a business. Explain when money leaves each account.",
    ),
    benchmark(
      "3.6",
      "Calculate financing costs and amounts due.",
      [
        "credit-card-balance",
        "fa-borrowing-rate",
        "fa-amortization",
        "fa-loan-blend",
        "fa-recast",
      ],
      "Estimate charges and check them in a spreadsheet. Relate periodic card rates to APR.",
    ),
    benchmark(
      "3.7",
      "Compare student borrowing and repayment options.",
      [
        "fa-deferred",
        "loan-total-cost",
        "financial-terms-classify",
        "fa-student-loan",
      ],
      "Use dated sources and a spreadsheet to compare subsidized, unsubsidized and PLUS loans. Test deferral, forbearance and any applicable tax effects.",
    ),
    benchmark(
      "3.8",
      "Compare total costs of durable goods purchases.",
      ["loan-compare-options", "fa-refinance", "fa-own-or-rent"],
      "Vary the down payment, term and fees in a spreadsheet. State any assumed tax effects separately.",
    ),
    benchmark(
      "3.9",
      "Evaluate mortgage terms, fees, eligibility and equity.",
      [
        "fa-closing-costs",
        "fa-debt-limit",
        "fa-equity",
        "fa-mortgage-points",
        "fa-balloon",
        "fa-adjustable-cost",
        "fa-recast",
        "fa-credit-tier",
      ],
      "Build fixed, adjustable and balloon schedules in a spreadsheet. Test points, brokerage caps, other fees, tax assumptions and 15-year versus 30-year terms.",
    ),
    benchmark(
      "3.10",
      "Explain how credit history can affect access to borrowing.",
      [
        "financial-terms-classify",
        "credit-card-balance",
        "fa-deferred",
        "fa-credit-tier",
      ],
      "Qualitatively assess payment history, debt, public records, history length and recent inquiries. Explain possible effects on mortgage eligibility and rates without predicting a score.",
    ),
    benchmark(
      "3.11",
      "Design a feasible debt payoff plan.",
      ["fa-amortization", "fa-refinance", "credit-card-balance"],
      "Compare payoff schedules for a household and a business, including any balance due at the final date.",
    ),
    benchmark(
      "3.12",
      "Determine the sales volume needed to break even.",
      ["profit-cost-breakeven", "fa-business-volume"],
      "Show when revenue first meets fixed and variable costs. Check the previous whole-unit quantity.",
    ),
    benchmark(
      "4.1",
      "Compare insurance policies under different losses.",
      ["fa-claim", "fa-policy-choice"],
      "Use a spreadsheet to compare premiums, fees and deductibles across medical, auto, home, life and rental-car cases for individuals and businesses.",
    ),
    benchmark(
      "4.2",
      "Weigh the cost and risk of a one-time warranty.",
      ["strategy-expected-value", "fa-warranty-break", "fa-warranty-fleet"],
      "Model store, vehicle and home warranties in a spreadsheet. Compare expected and worst-case costs over single and repeated purchases for a person and a business.",
    ),
    benchmark(
      "4.3",
      "Compare retirement plan terms and total compensation.",
      ["fa-match", "fa-tax-timing", "fa-deposit-series"],
      "Use a spreadsheet to compare job offers with salary and retirement benefits. Explain the savings a self-employed worker would need to arrange.",
    ),
    benchmark(
      "4.4",
      "Use evidence to design a retirement savings plan.",
      ["fa-retirement-goal", "fa-drawdown", "fa-tax-timing"],
      "Use current plan terms and a projected budget in a spreadsheet. Compare salaries, IRAs, pensions and annuities from worker and employer perspectives.",
    ),
    benchmark(
      "4.5",
      "Explain diversification across investments.",
      ["fa-portfolio", "fa-yield", "fa-claims"],
      "Test different stocks and a stock-bond mix against the same history. Explain why diversification cannot guarantee a return.",
    ),
    benchmark(
      "4.6",
      "Simulate portfolio transactions and track value.",
      ["fa-investment-return", "fa-portfolio"],
      "Reconcile whole-share purchases, unused cash, dividends, sale proceeds and fees across several dated transactions.",
    ),
  ],
};
