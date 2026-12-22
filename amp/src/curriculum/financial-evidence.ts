/** An optional financial decision review, separate from benchmark coverage.
 * OECD PISA 2022 framework table 3.1. Assign each eligible type to just one
 * primary context. Rates and pure algebra drills stay in the course guide. */
export const moneyGroups: readonly (readonly string[])[] = [
  // Money and transactions
  [
    "fa-invoice",
    "fa-pay-slip",
    "fa-bank-reconcile",
    "fa-exchange",
    "incentive-compare",
    "payroll-property-tax",
    "financial-terms-classify",
  ],
  // Planning and managing finances
  [
    "fa-earnings",
    "fa-hours-weight",
    "fa-cash-flow",
    "fa-budget-limit",
    "budget-percent-share",
    "savings-plan-growth",
    "loan-total-cost",
    "fa-retirement-goal",
    "fa-match",
    "fa-deposit-series",
    "net-worth-statement",
    "fa-refinance",
    "fa-own-or-rent",
  ],
  // Risk and reward
  [
    "fa-claim",
    "fa-policy-choice",
    "fa-warranty-break",
    "fa-warranty-fleet",
    "fa-drawdown",
    "fa-portfolio",
    "fa-investment-return",
    "fa-yield",
    "fa-adjustable-cost",
    "fa-balloon",
    "fa-deferred",
  ],
  // Financial landscape
  [
    "fa-claims",
    "fa-chart-scale",
    "fa-survey-weight",
    "fa-credit-tier",
    "fa-student-loan",
    "fa-borrowing-rate",
    "fa-deduction",
    "fa-tax-timing",
    "fa-price-index",
    "fa-screen-table",
  ],
];

export const financialCourseUrl =
  "https://cdn.fldoe.org/core/fileparse.php/7576/urlt/MathDataFinancialLit.pdf";
export const financialStrandUrl =
  "https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=147";

// Independent outline transcribed from Florida course 1200384. Page numbers
// are the PDF pages including the cover. Course requirements are a subset of
// the financial strand plus separate number, algebra, function and data codes.
const coursePages: readonly [number, string[]][] = [
  [6, ["NSO.1.1", "NSO.1.2"]],
  [7, ["AR.1.1", "AR.1.2"]],
  [8, ["AR.2.5", "AR.5.7"]],
  [9, ["AR.9.10", "AR.10.1", "AR.10.2"]],
  [10, ["F.1.2", "F.3.2", "FL.1.1"]],
  [11, ["FL.1.2", "FL.1.3", "FL.2.1", "FL.2.2"]],
  [12, ["FL.2.4", "FL.2.5", "FL.2.6", "FL.3.1"]],
  [13, ["FL.3.2", "FL.3.5", "FL.3.6", "FL.3.7"]],
  [14, ["FL.3.8", "FL.3.9", "FL.3.10"]],
  [15, ["FL.3.11", "FL.4.1", "FL.4.3", "FL.4.4"]],
  [16, ["FL.4.5", "FL.4.6", "DP.1.2", "DP.2.4"]],
  [17, ["DP.3.1", "DP.3.2"]],
  [18, ["DP.3.3", "DP.5.11"]],
];
export const financialCoursePages = new Map(
  coursePages.flatMap(([page, ids]) =>
    ids.map((id) => ["MA.912." + id, page] as const),
  ),
);
