// Teacher and author reference. The learner-facing sampling plan imports only
// the small groups in aqr-evidence.ts. Page numbers refer to the PDF editions
// identified here. Each summary describes a demand in original wording.

export const sources = {
  teks: {
    url: "https://tea.texas.gov/laws-and-rules/sboe-rules-tac/sboe-tac-currently-effect/ch111c.pdf",
    sha256: "2072fface9fa886c09965ba7ab5a027c0f4bf8aeb3a7456d352326b01aefedfe",
  },
  breakouts: {
    url: "https://tea.texas.gov/curriculum-and-instruction/instructional-materials/review-and-adoption-process/breakout-documents/advanced-quantitative-reasoning.pdf",
    sha256: "857f21323a5f03ad972a5f3815fbbfc65b2dc3b810dd3ce43e470def5c5bcf5a",
  },
  "in-qr": {
    url: "https://www.in.gov/doe/students/indiana-academic-standards/files/2026%20Indiana%20Academic%20Standards%20-%20Quantitative%20Reasoning.pdf",
    sha256: "b70fa8465ff5c0cfad34a1912a2ae8698c34d0570a994e82156f5b7f3d1bb4ac",
  },
  stats: {
    url: "https://apcentral.collegeboard.org/media/pdf/ap25-frq-statistics.pdf",
    sha256: "28deae2e1311b32c6cbc3d1b61b33fa42022d7e08c39b0d716186fa243862c6c",
  },
  "stats-sg": {
    url: "https://apcentral.collegeboard.org/media/pdf/ap25-sg-statistics.pdf",
    sha256: "382479e1f8ff1f98152abd74d71d38d1b64d71dae19d3db308da7ffd6ea0f52f",
  },
} as const;

const pages = {
  "1A": [2, 2, 2],
  "1B": [3, 3],
  "1C": [4, 4, 5, 5, 6, 6, 7],
  "1D": [7, 7, 8, 8, 9, 9, 9, 10, 10, 11, 11, 11, 12, 12, 13, 13],
  "1E": [13, 14, 14, 14, 15, 15],
  "1F": [15, 15],
  "1G": [16, 16, 16, 17, 17, 17],
  "2A": [18, 18, 19, 19],
  "2B": [20, 20, 21, 21, 22, 22],
  "2C": [23],
  "2D": [23, 24, 24, 25, 25],
  "2E": [26],
  "2F": [26, 27, 27, 28],
  "2G": [28, 29],
  "2H": [30, 31],
  "3A": [32, 32, 33, 33, 34],
  "3B": [34, 35],
  "3C": [35, 36, 37],
  "3D": [37],
  "3E": [38],
  "3F": [38, 39, 39],
  "3G": [40, 40, 41],
  "3H": [
    42, 42, 43, 43, 44, 44, 45, 45, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 52,
    52, 53, 53, 54, 54,
  ],
  "4A": [55, 56],
  "4B": [56, 57],
  "4C": [58, 58, 59, 60, 60, 61, 62, 62],
  "4D": [63, 64],
  "4E": [64, 65],
  "4F": [66, 66, 67],
  "4G": [68],
  "4H": [68, 69],
  "4I": [70, 70],
  "4J": [71, 72],
  "4K": [72, 73, 74, 74, 75, 76, 76, 77, 78, 78],
  "4L": [79, 80, 80],
  "4M": [81, 82, 82],
  "4N": [83],
  "4O": [84, 84],
  "4P": [85, 86, 86, 87, 88, 88, 89, 90, 90, 91, 92, 92],
  "4Q": [93, 94],
  "4R": [94, 95, 96],
  "4S": [96, 97],
  "4T": [98, 98, 99, 100],
} as const;

type Demand = { demand: string; templateIds: string[]; teacher?: string };
const practice = (demand: string, types: string): Demand => ({
  demand,
  templateIds: types.split(" "),
});
const review = (demand: string, teacher: string, types?: string): Demand => ({
  demand,
  teacher,
  templateIds: types?.split(" ") ?? [],
});

const financialModels = (kind: "earnings" | "expenses", types: string) => [
  review(
    `Build competing ${kind} models`,
    "Write rules and specify when charges or earnings start.",
    types,
  ),
  review(
    `Express ${kind} models visually`,
    "Tabulate or graph both rules on a common scale.",
    types,
  ),
  practice(`Compare ${kind} at a decision point`, types),
];

const componentMap: Record<keyof typeof pages, Demand[]> = {
  "1A": [
    practice("Plan an everyday purchase", "aq-tier"),
    practice("Evaluate a change in public opinion", "aq-contrast"),
    practice(
      "Interpret workplace pay or inspection outcomes",
      "fa-earnings aq-alert",
    ),
  ],
  "1B": [
    review(
      "Evaluate a strategy after solving",
      "Plan and solve a population estimate. Defend the sampling assumptions and name a change to the method.",
      "aq-recapture",
    ),
    review(
      "Check the plausibility of the result",
      "Plan, forecast and defend an estimate. Test against a known capacity.",
      "aq-logistic",
    ),
  ],
  "1C": [
    "actual objects",
    "a physical model",
    "a paper calculation",
    "software",
    "mental arithmetic",
    "an estimate",
    "numerical benchmarks",
  ].map((tool, i) =>
    review(
      `Decide when to use ${tool}`,
      i === 3
        ? "Choose spreadsheet formulas or hand calculation for a long repayment schedule. Defend the choice and check a row."
        : "Compare two approaches in the field measurement. Explain the accuracy, effort and information each requires.",
      i === 3
        ? "fa-amortization"
        : i === 6
          ? "justified-report-from-measurements"
          : undefined,
    ),
  ),
  "1D": [
    "a mathematical idea",
    "the reasoning behind a step",
    "a consequence of a relationship",
    "a consequence of a line of reasoning",
  ].flatMap((idea) =>
    ["symbols", "a diagram", "a graph", "words"].map((medium) =>
      review(
        `Communicate ${idea} using ${medium}`,
        "Trace a capacity limit through a model. Identify where the limit affects the forecast in this representation.",
        medium === "a graph"
          ? "scatter-association-choice"
          : medium === "symbols"
            ? "matrix-data-reading"
            : undefined,
      ),
    ),
  ),
  "1E": ["Construct", "Use"].flatMap((verb) =>
    ["organize", "record", "communicate"].map((purpose) =>
      review(
        `${verb} a representation to ${purpose} ideas`,
        "Hand in a labeled record of measured pairs, a plot and a forecast traceable to the observations.",
        verb === "Use"
          ? "best-display-choice distribution-describe-dot-plot"
          : undefined,
      ),
    ),
  ),
  "1F": [
    review(
      "Link two mathematical relationships",
      "Show how a row product calculates a weighted score.",
      "aq-weighted",
    ),
    review(
      "Explain a connection to a peer",
      "Relate the row operation to a geometric change.",
      "matrix-transformation",
    ),
  ],
  "1G": ["Present", "Explain", "Defend"].flatMap((verb) =>
    ["a concept", "an argument"].map((subject) =>
      review(
        `${verb} ${subject} precisely`,
        "Define a spanning tree, then use its properties to establish a lower bound and show it is attained.",
        "dm-spanning-cost fd-argument-test",
      ),
    ),
  ),
  "2A": [
    practice("Compare repeatability of readings", "aq-repeats"),
    practice(
      "Report significant digits",
      "aq-precision measurement-report-meaning justified-report-from-measurements",
    ),
    practice("Compare readings with a reference", "aq-repeats"),
    review(
      "Relate accuracy to reported digits",
      "Give two readings with identical precision but different errors from a known reference.",
      "measurement-error-bound precision-report-critique",
    ),
  ],
  "2B": [
    review(
      "Use a published rating",
      "Cite the source and reproduce the ranking from its weights.",
      "aq-weighted",
    ),
    practice("Calculate a weighted result", "aq-weighted"),
    practice("Compute an index against a base", "aq-index"),
    review(
      "Critique a published rating",
      "Hold criteria fixed and test different weights. Check whether the choice changes.",
      "aq-weighted",
    ),
    practice("Compare weighting schemes", "aq-weighted"),
    practice("Interpret a change in an index", "aq-index"),
  ],
  "2C": [
    practice(
      "Scale up from accessible measurements",
      "aq-density aq-recapture",
    ),
  ],
  "2D": [
    practice("Infer a length by similarity", "similar-triangles-work"),
    practice(
      "Infer a length from a right triangle",
      "right-triangle-missing-leg",
    ),
    practice(
      "Use the sine law on oblique triangles",
      "oblique-triangle-solve triangle-law-reasoning",
    ),
    practice(
      "Use the cosine law on oblique triangles",
      "oblique-triangle-solve triangle-law-reasoning",
    ),
    review(
      "Measure with dynamic geometry software",
      "Drag a vertex under the stated constraints and check a second case by calculation.",
    ),
  ],
  "2E": [
    practice(
      "Count a large set without listing it",
      "combination-count dm-ranked-roles",
    ),
  ],
  "2F": [
    review(
      "Organize large data arrays",
      "Extend the workshop array to many rooms with spreadsheet formulas. Change one count and verify the affected outputs.",
      "matrix-data-reading aq-loading",
    ),
    practice(
      "Add arrays to translate points",
      "aq-coordinate-shift matrix-operations",
    ),
    practice(
      "Subtract arrays to undo a slide or dispatch stock",
      "aq-coordinate-shift aq-loading",
    ),
    practice(
      "Transform points and compute row products",
      "matrix-transformation aq-loading",
    ),
  ],
  "2G": [
    practice(
      "Compare election rules",
      "dm-ballot-score dm-pairwise-vote dm-runoff-transfer fd-runoff-change",
    ),
    review(
      "Compare selection procedures",
      "Rank the same finalists by approval and by weighted scores. Explain any reversal.",
      "fd-approval aq-weighted",
    ),
  ],
  "2H": [
    review(
      "Choose a practical algorithm",
      "Compare a search over all feasible trees with choosing short links that avoid cycles.",
      "dm-spanning-cost",
    ),
    practice(
      "Carry out a practical algorithm",
      "dm-spanning-cost dm-project-slack fd-repeated-deposit",
    ),
  ],
  "3A": [
    review(
      "Collect pairs and make a scatterplot",
      "Record dates and units, retain a test pair and plot the training observations.",
    ),
    practice("Choose a function family", "nonlinear-data-model"),
    review(
      "Justify a model",
      "Use shape, residual pattern and plausible extrapolation to defend the choice.",
      "trend-line-fit-assess residual-value",
    ),
    practice(
      "Interpret the model in context",
      "scatter-association-choice trend-line-fit-assess",
    ),
    review(
      "Predict a measured response",
      "Produce a forecast before uncovering the test pair, then measure the signed error.",
      "residual-value",
    ),
  ],
  "3B": [
    practice(
      "Detect structure when linear association vanishes",
      "correlation-choice aq-curve",
    ),
    practice(
      "Evaluate cause from correlation and design",
      "causal-claim-choice",
    ),
  ],
  "3C": [
    practice("Recognize additive growth or decay", "linear-or-exponential"),
    practice(
      "Model proportional growth or decay",
      "linear-or-exponential exponential-decay-table",
    ),
    practice("Model growth under a capacity limit", "aq-logistic aq-peak"),
  ],
  "3D": [
    practice(
      "Represent periodic variation",
      "sinusoid-model tide-cosine-equation",
    ),
  ],
  "3E": [
    practice(
      "Use a rule that changes by interval",
      "piecewise-reading aq-tier",
    ),
  ],
  "3F": financialModels("earnings", "fa-earnings fa-deduction fa-match"),
  "3G": financialModels(
    "expenses",
    "first-cheaper-whole-input credit-card-balance loan-compare-options",
  ),
  "3H": ["Construct", "Represent", "Analyze"].flatMap((verb) =>
    ["a model", "a display of balances"].flatMap((object) =>
      ["a formula", "a payment or accumulation schedule"].flatMap(
        (medium, index) =>
          ["loans", "investments"].map((product, investment) => {
            const types = investment
              ? index
                ? "aq-deposit-timing fa-deposit-series"
                : "aq-drawdown fa-drawdown compound-growth fa-investment-return"
              : index
                ? "fa-amortization"
                : "loan-payment-split";
            const evidence = index
              ? "Show opening balance, interest, cash flow and closing balance by period."
              : "State the balance rule, interest period and cash-flow dates.";
            const check =
              verb === "Analyze"
                ? "Compare the options on the same date and check a changed rate."
                : verb === "Construct"
                  ? "Build both options from the offer terms."
                  : "Trace one entry between the rule and the display.";
            return review(
              `${verb} ${object} for ${product} using ${medium}`,
              `${evidence} ${check}`,
              types,
            );
          }),
      ),
    ),
  ),
  "4A": [
    practice("Check independence in a contingency table", "independence-test"),
    practice("Interpret group proportions", "conditional-frequency-choice"),
  ],
  "4B": [
    practice(
      "Use inclusion and exclusion for two events",
      "addition-rule-probability addition-rule-steps",
    ),
    practice(
      "Interpret overlap in a real population",
      "addition-rule-probability",
    ),
  ],
  "4C": ["conditional", "compound"].flatMap((kind, index) =>
    ["a tree", "a Venn diagram", "an area diagram", "a formula"].map(
      (tool, j) =>
        practice(
          `Compute a ${kind} probability from ${tool}`,
          [
            "aq-tree",
            "aq-overlap",
            index ? "aq-region area-probability" : "aq-region",
            index
              ? "multiplication-rule-probability independent-events-probability"
              : "conditional-probability-value",
          ][j]!,
        ),
    ),
  ),
  "4D": [
    review(
      "Interpret a conditional chance for a decision",
      "Explain which reference group matters after a warning.",
      "aq-alert conditional-everyday-reasoning aq-region",
    ),
    review(
      "Use a joint chance for planning",
      "Explain how to forecast delayed trips on one route for staffing.",
      "aq-tree",
    ),
  ],
  "4E": [
    practice("Weigh everyday risks", "aq-alert aq-cover"),
    review(
      "Justify a response to risk",
      "Explain how loss severity and the ability to absorb a loss affect the decision.",
      "aq-cover",
    ),
  ],
  "4F": [
    practice(
      "Determine a fair charge",
      "expected-value strategy-expected-value",
    ),
    practice(
      "Compare expected payoffs",
      "expected-value strategy-expected-value",
    ),
    practice("Price a risk", "aq-cover"),
  ],
  "4G": [
    review(
      "Test a compound argument using a truth table",
      "Build every row and inspect each case where all premises hold.",
      "dm-truth-rows fd-argument-test fd-inference-chain",
    ),
  ],
  "4H": [
    practice("Find a study limitation", "report-flaw-critique aq-response"),
    review(
      "Identify omitted study information",
      "List what is missing from a headline and how to obtain it.",
      "report-flaw-critique",
    ),
  ],
  "4I": [
    review(
      "Interpret a margin using technology",
      "Create adjustable spreadsheet endpoints for an estimate.",
      "margin-of-error-interval aq-margin",
    ),
    review(
      "Compare two estimates using technology",
      "Compare bounds in a spreadsheet and distinguish endpoint reasoning from a test of change.",
      "aq-contrast",
    ),
  ],
  "4J": [
    practice(
      "Spot a statistical overclaim",
      "causal-claim-choice report-flaw-critique",
    ),
    review(
      "Identify the logical error in an inference",
      "Name the hidden assumption and provide a competing explanation.",
      "aq-mix report-flaw-critique",
    ),
  ],
  "4K": [
    ...["strength", "weakness"].flatMap((feature) =>
      ["sampling", "data quality", "graphical presentation"].map((aspect, i) =>
        review(
          `Find a ${feature} in ${aspect}`,
          "Use a published report. Point to a specific feature and describe its effect on the conclusion.",
          i === 2 ? "aq-truncated-axis" : "report-flaw-critique",
        ),
      ),
    ),
    ...["summary statistics", "other reported results"].flatMap((subject) =>
      ["strength", "weakness"].map((feature) =>
        review(
          `Identify a ${feature} in the interpretation of ${subject}`,
          "Check a published interpretation against the underlying display and state which claims survive.",
          subject === "summary statistics"
            ? "outlier-center-shift aq-pooled skewed-box-compare"
            : "report-flaw-critique",
        ),
      ),
    ),
  ],
  "4L": [
    review(
      "Decide whether investigation is needed",
      "Identify missing evidence and the decision it would inform.",
      "statistical-question-choice",
    ),
    review(
      "State the study purpose",
      "Specify the target quantity and population.",
      "statistical-question-choice",
    ),
    review(
      "Choose an analysis",
      "Connect a statistic and design to the decision.",
      "study-design-classify",
    ),
  ],
  "4M": [
    review(
      "Define a population",
      "State inclusion criteria and compare with the available sampling frame.",
      "representative-sample-choice",
    ),
    review(
      "Select a sampling design",
      "Specify a reproducible randomization procedure.",
      "representative-sample-choice sample-proportion-estimate aq-strata aq-grid-sample",
    ),
    review(
      "Collect observations",
      "Provide anonymized records and a log of missing values.",
    ),
  ],
  "4N": [
    review(
      "Define variables",
      "Specify each quantity, its units and a reproducible measurement protocol.",
      "study-design-choice aq-pairs",
    ),
  ],
  "4O": [
    practice(
      "Locate a source of bias",
      "representative-sample-choice aq-response",
    ),
    practice(
      "Estimate how bias could alter a claim",
      "aq-response aq-strata aq-sampling-gradient",
    ),
  ],
  "4P": ["Investigate", "Compare", "Estimate"].flatMap((verb) =>
    ["center", "shape", "spread", "unusual features"].map((feature, i) =>
      review(
        `${verb} ${feature} with an original display`,
        "Draw a labeled distribution for each group on a common scale. Support the statement with specific observations.",
        [
          "aq-pooled",
          "distribution-describe-dot-plot",
          "standard-deviation-compare",
          "skewed-box-compare",
        ][i],
      ),
    ),
  ),
  "4Q": [
    review(
      "Identify controllable variability",
      "Describe one measurement or design control and what it removes.",
      "aq-pairs aq-mix aq-repeats",
    ),
    review(
      "Identify variation that persists",
      "Describe variation among units and across repeated samples.",
      "sample-estimates-plot sample-size-margin aq-grid-sample aq-sampling-gradient",
    ),
  ],
  "4R": [
    review(
      "Choose a presentation for an audience",
      "Name a specific reader and explain the format choice.",
      "best-display-choice",
    ),
    review(
      "Create original data graphics",
      "Supply units, an honest scale and an informative comparison.",
    ),
    review(
      "Answer the study question",
      "Connect the estimate and its uncertainty to a decision.",
      "aq-contrast",
    ),
  ],
  "4S": [
    review(
      "Defend the design",
      "Justify sampling, assignment and controls where applicable.",
      "study-design-choice",
    ),
    review(
      "Defend a conclusion",
      "Name whom the result represents and what uncertainty prevents claiming.",
      "scope-of-inference-choice aq-margin",
    ),
  ],
  "4T": ["oral", "written"].flatMap((format) =>
    ["technical", "everyday"].map((register) =>
      review(
        `Produce ${format === "oral" ? "an oral" : "a written"} explanation in ${register} language`,
        "Preserve the numerical finding, population and limitations for the intended audience.",
        "aq-strata aq-contrast",
      ),
    ),
  ),
};

const roman = (n: number) =>
  "x".repeat(Math.floor(n / 10)) +
  ["", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix"][n % 10];
export const breakouts = (Object.keys(pages) as (keyof typeof pages)[]).flatMap(
  (benchmarkId) =>
    componentMap[benchmarkId].map((component, i) => ({
      ...component,
      benchmarkId,
      id: `${benchmarkId}(${roman(i + 1)})`,
      page: pages[benchmarkId][i]!,
    })),
);

// Each entry records the original public task at the lettered-part level.
// The templates are partial practice. Blank links make exclusions visible.
const groupForTask = new Map([
  [1, 0],
  [2, 1],
  [3, 2],
  [5, 3],
]);
const released = (
  part: string,
  page: number,
  criterion: string,
  links: string,
  scope: string,
) => {
  const question = Number(part[0]);
  return {
    part,
    page,
    question,
    criterion,
    scope,
    scoringStarts: [2, 8, 13, 18, 25, 29][question - 1]!,
    templateIds: links ? links.split(" ") : [],
    group: groupForTask.get(question),
  };
};
export const releasedParts = [
  released(
    "1A",
    3,
    "Compare two distributions in context",
    "skewed-box-compare",
    "Require comparative statements with units and evidence from both displays.",
  ),
  released(
    "1B",
    3,
    "Infer the likely relation of mean and median",
    "outlier-center-shift",
    "Explain how the longer tail affects the mean. Avoid claiming certainty from quartiles alone.",
  ),
  released(
    "1C",
    3,
    "Reason about pooled extremes and a possible median",
    "aq-pooled",
    "Practice supplies observations. Justifying a feasible middle value from boxplots alone is a further step.",
  ),
  released(
    "2A",
    5,
    "Identify systematic sampling omissions",
    "representative-sample-choice",
    "Read the layout on page 4 and explain the direction of the likely bias.",
  ),
  released(
    "2B",
    5,
    "Assess one realized cluster sample",
    "aq-sampling-gradient",
    "Distinguish a poor realized sample from systematic bias in the random design.",
  ),
  released(
    "2C",
    5,
    "Implement random selection within strata",
    "aq-grid-sample",
    "Give labels, a randomization device and independent draws within the groups.",
  ),
  released(
    "3A",
    6,
    "Calculate one and two independent event chances",
    "independent-events-probability",
    "Make the replacement assumption explicit.",
  ),
  released(
    "3B",
    6,
    "Define a count model and find its expectation",
    "independent-events-probability",
    "Only expected count is linked. A complete response specifies a binomial distribution and both parameters.",
  ),
  released(
    "3C",
    6,
    "Evaluate a binomial tail and evidence against a model",
    "",
    "Formal tail probability and evidence threshold fall outside the review.",
  ),
  released(
    "4",
    7,
    "Carry out a one-sided test for a proportion",
    "",
    "Formal significance testing falls outside the review.",
  ),
  released(
    "5A",
    8,
    "Summarize a discrete frequency distribution",
    "aq-weighted expected-value",
    "The weighted mean is linked. Ask separately for the cumulative probability.",
  ),
  released(
    "5B",
    8,
    "State hypotheses and interpret a false rejection",
    "",
    "Formal hypotheses and Type I errors fall outside the review.",
  ),
  released(
    "5C",
    8,
    "Relate a confidence interval to a two-sided test",
    "",
    "A margin calculation alone does not establish test-interval duality.",
  ),
  released(
    "6A",
    9,
    "Interpret a test result in context",
    "",
    "Formal inference about mean differences falls outside the review.",
  ),
  released(
    "6B",
    9,
    "Justify a two-sample procedure",
    "",
    "Distinguishing independent and paired tests goes beyond comparing paired observations.",
  ),
  released(
    "6C",
    10,
    "Compute and interpret a standardized effect",
    "",
    "Pooled standard deviation and effect sizes fall outside the review.",
  ),
  released(
    "6D",
    11,
    "Relate variation to practical significance",
    "",
    "Interpreting a change in standardized effect falls outside the review.",
  ),
];

// 2026 Indiana edition. Each link is a point of comparison with
// Texas. A blank cell is a useful extension, not a Texas requirement.
const compare = (
  id: string,
  page: number,
  demand: string,
  links: string,
  probe: string,
) => ({
  id: "QR." + id,
  essential: [
    "N.2",
    "N.7",
    "RP.1",
    "RP.4",
    "M.2",
    "M.3",
    "M.6",
    "P.3",
    "P.4",
    "S.2",
    "S.4",
    "S.5",
  ].includes(id),
  page,
  demand,
  benchmarks: links ? links.split(" ") : [],
  probe,
});
export const indiana = [
  compare(
    "N.1",
    8,
    "Compare equivalent numerical forms",
    "2B 4C",
    "Explain when a percent can exceed 100.",
  ),
  compare(
    "N.2",
    8,
    "Audit reported percent changes",
    "2B 4K",
    "Test a pair of successive discounts.",
  ),
  compare(
    "N.3",
    8,
    "Communicate small changes in several forms",
    "2A 2B",
    "Express a sub-percent change in scientific notation.",
  ),
  compare(
    "N.4",
    8,
    "Compare orders of magnitude",
    "2C",
    "Compare the effects of doubling a length on area and volume.",
  ),
  compare(
    "N.5",
    8,
    "Choose precision in contextual arithmetic",
    "1C 2A",
    "Report a small rate in scientific notation with justified precision.",
  ),
  compare(
    "N.6",
    8,
    "Estimate with numerical and contextual benchmarks",
    "1B 1C",
    "Test whether a headline is plausible using a rounded base rate.",
  ),
  compare(
    "N.7",
    8,
    "Convert several units in one calculation",
    "",
    "Calculate travel cost from distance, fuel economy and unit price.",
  ),
  compare(
    "RP.1",
    9,
    "Critique weighted summaries",
    "2B 2G",
    "Change the weights and compare rankings.",
  ),
  compare(
    "RP.2",
    9,
    "Identify the base of a percentage",
    "4C 4D",
    "Swap the reference populations in a club survey.",
  ),
  compare(
    "RP.3",
    9,
    "Interpret different ratio forms",
    "4C 4E",
    "Convert odds to a fraction of all cases.",
  ),
  compare(
    "RP.4",
    9,
    "Compare absolute and relative change",
    "2B 3C",
    "Find examples where the largest gain has the smallest percent increase.",
  ),
  compare(
    "RP.5",
    9,
    "Evaluate a proposed proportional model",
    "2C 2D",
    "Explain when density scaling breaks down.",
  ),
  compare(
    "RP.6",
    9,
    "Derive a constant-rate formula",
    "2C",
    "Express the estimated count as a function of area.",
  ),
  compare(
    "M.1",
    9,
    "Find limits of fitted models",
    "3A 3B",
    "Compare prediction inside and outside the observed range.",
  ),
  compare(
    "M.2",
    9,
    "Use spreadsheet models and test sensitivity",
    "3G 3H",
    "Change one interest rate and inspect the schedule.",
  ),
  compare(
    "M.3",
    9,
    "Justify deterministic linear or exponential models",
    "3C 3H",
    "Distinguish a fixed payment from a percentage return.",
  ),
  compare(
    "M.4",
    9,
    "Fit models to variable data in software",
    "3A",
    "Compare two models on the same held-out pair.",
  ),
  compare(
    "M.5",
    10,
    "Model with geometry",
    "2D 2F",
    "Compare plan dimensions after a transformation.",
  ),
  compare(
    "M.6",
    10,
    "Analyze graph-based schedules and routes",
    "2H",
    "Distinguish a network construction problem from a route problem.",
  ),
  compare(
    "P.1",
    10,
    "Build finite sample spaces",
    "2E 4C",
    "List possible paths and verify their probabilities sum to one.",
  ),
  compare(
    "P.2",
    10,
    "Simulate a probability and predict long-run behavior",
    "",
    "Compare a simulated warning rate with its theoretical probability.",
  ),
  compare(
    "P.3",
    10,
    "Assess evidence and costs of errors",
    "4D 4E 4F",
    "Compare costs of a missed case and a false alarm.",
  ),
  compare(
    "P.4",
    10,
    "Use diagrams and tables for risk decisions",
    "4A 4C 4D",
    "Reconcile two representations of the same conditional chance.",
  ),
  compare(
    "S.1",
    10,
    "Critique sample-based public claims",
    "4H 4I",
    "Identify a missing uncertainty estimate.",
  ),
  compare(
    "S.2",
    10,
    "Evaluate sampling, design and bias",
    "4K 4M 4O",
    "Distinguish a biased procedure from a variable estimate.",
  ),
  compare(
    "S.3",
    10,
    "Visualize multivariate observations in software",
    "3A 4P 4R",
    "Color a scatterplot by a third variable. Check for reversal across groups.",
  ),
  compare(
    "S.4",
    10,
    "Critique visual communication",
    "4K",
    "Redraw a truncated bar chart.",
  ),
  compare(
    "S.5",
    10,
    "Interpret graphical and numerical summaries",
    "4K 4P",
    "Contrast histogram intervals with category labels.",
  ),
  compare(
    "S.6",
    10,
    "Match summaries to distribution shape",
    "4P",
    "Check the impact of an extreme value on two centers.",
  ),
  compare(
    "S.7",
    10,
    "Compare distributions in context",
    "4P",
    "Give a comparison that includes shape, spread and units.",
  ),
  compare(
    "S.8",
    11,
    "Use uniform and normal distributions",
    "4C",
    "Uniform area is linked. Investigate normal probabilities separately.",
  ),
  compare(
    "S.9",
    11,
    "Assess and fit a normal model",
    "",
    "Check symmetry and tails before using estimated parameters.",
  ),
  compare(
    "S.10",
    11,
    "Manage data responsibly",
    "4M 4R",
    "Check whether a rare combination of categories could reveal a respondent and aggregate before publication.",
  ),
];
