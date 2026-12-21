import type { CourseGuide, CourseSkill, CourseBenchmark } from "./course-types";

export const newSkills: CourseSkill[] = [
  {
    id: "aq-calibration",
    title: "Accuracy and significant figures",
    description:
      "Report a measurement at a stated precision and separate bias from scatter in repeated readings.",
    gradeBand: "algebra-1",
    strand: "modeling",
    prerequisites: ["units-and-precision", "mean-median"],
  },
  {
    id: "aq-matrix-applications",
    title: "Using matrices to organize a calculation",
    description:
      "Track corresponding entries under translations and use row products to calculate totals.",
    gradeBand: "algebra-2",
    strand: "algebra",
    prerequisites: [
      "matrix-data",
      "signed-multiplication",
      "coordinate-four-quadrants",
    ],
  },
  {
    id: "aq-event-diagrams",
    title: "Conditional and joint probability in diagrams",
    description:
      "Use a probability tree, overlapping sets or area to distinguish a joint probability from a conditional share.",
    gradeBand: "algebra-2",
    strand: "probability",
    prerequisites: ["conditional-probability", "fraction-multiplication"],
  },
  {
    id: "aq-evidence-scales",
    title: "Testing a claim against its display",
    description:
      "Read a bar chart from its baseline and compare a pooled distribution with its separate groups.",
    gradeBand: "algebra-1",
    strand: "data",
    prerequisites: ["distribution-plots", "percent-change", "mean-median"],
  },
  {
    id: "aq-cash-flows",
    title: "Timing deposits and withdrawals",
    description:
      "Reconstruct a balance from later payments and compare equal deposits made on different dates.",
    gradeBand: "algebra-2",
    strand: "functions",
    prerequisites: ["exponential-models", "two-step-equations"],
  },
  {
    id: "aq-indirect-estimates",
    title: "Estimating a hidden population",
    description:
      "Scale representative counts and estimate a total from marked observations.",
    gradeBand: "algebra-1",
    strand: "modeling",
    prerequisites: ["proportional-relationships", "sampling"],
  },
  {
    id: "aq-composite-ratings",
    title: "Ratings and price indices",
    description:
      "Build a weighted score and interpret an index against its base.",
    gradeBand: "algebra-1",
    strand: "modeling",
    prerequisites: ["statistics-mean", "percent-change"],
  },
  {
    id: "aq-growth-limits",
    title: "Growth with a carrying capacity",
    description:
      "Predict a logistic update and identify when growth is fastest.",
    gradeBand: "algebra-2",
    strand: "functions",
    prerequisites: ["exponential-models", "percentages"],
  },
  {
    id: "aq-model-decisions",
    title: "Checking a model against a decision",
    description:
      "Test a model at a price boundary or against a pattern of prediction errors.",
    gradeBand: "algebra-1",
    strand: "modeling",
    prerequisites: ["piecewise-functions", "residuals-correlation"],
  },
  {
    id: "aq-risk-decisions",
    title: "Acting under uncertainty",
    description:
      "Interpret an alert using base rates and compare expected costs against a guaranteed expense.",
    gradeBand: "algebra-2",
    strand: "probability",
    prerequisites: ["expected-value"],
  },
  {
    id: "aq-study-variables",
    title: "Separating effects in a study",
    description:
      "Compare designs that sample groups, pair observations or adjust for a third variable.",
    gradeBand: "algebra-2",
    strand: "data",
    prerequisites: ["study-design", "statistics-mean", "two-way-tables"],
  },
  {
    id: "aq-population-claims",
    title: "Who does the estimate represent?",
    description:
      "Bound the impact of missing responses and correct unequal sampling across groups.",
    gradeBand: "algebra-1",
    strand: "data",
    prerequisites: ["sampling", "percentages"],
  },
  {
    id: "aq-survey-uncertainty",
    title: "How far can a survey support a claim?",
    description:
      "Compare endpoints and quantify the uncertainty in a decision made from sample results.",
    gradeBand: "algebra-2",
    strand: "data",
    prerequisites: ["statistical-inference", "percentages"],
  },
];

const ids = (s: string) => s.split(" ");
function benchmark(
  id: string,
  goal: string,
  templates: string,
  teacherEvidence?: string,
): CourseBenchmark {
  return {
    id,
    goal,
    templateIds: ids(templates),
    ...(teacherEvidence ? { teacherEvidence } : {}),
  };
}

export const guide: CourseGuide = {
  title: "Advanced Quantitative Reasoning",
  source: "Texas Essential Knowledge and Skills, 19 TAC §111.44(c)",
  sourceUrl:
    "https://tea.texas.gov/laws-and-rules/sboe-rules-tac/sboe-tac-currently-effect/ch111c.pdf#page=20",
  units: [
    {
      semester: 1,
      title: "Measuring the inaccessible",
      question:
        "How can a small observation tell us about a much larger object or population?",
      templateIds: ids(
        "measurement-report-meaning measurement-error-bound justified-report-from-measurements precision-report-critique aq-precision aq-repeats aq-density aq-recapture similar-triangles-work right-triangle-missing-leg oblique-triangle-solve triangle-law-reasoning",
      ),
      review: [
        "unit-rates",
        "proportional-relationships",
        "sampling",
        "pythagorean-theorem",
      ],
      task: "A pole casts a 4.5 m shadow at the instant a 1.2 m stick casts a 0.90 m shadow on level ground. Both are vertical. A reference survey lists the pole as 6.1 m high. Estimate its height to two significant figures, compare with the reference, then find the straight distance from the pole tip to its shadow tip. Rebuild the triangles in dynamic geometry software. Vary the sun angle and explain which ratio changes. Sketch two further surveys of an inaccessible distance such as the width of a pond, one with angles at both ends of a baseline and one with two lengths and the angle between them. Solve each using measurements from your construction.",
      solution:
        "Equal sun angles make the triangles similar. A shadow five times as long gives a height of 6.0 m. The estimate is 0.1 m below the reference. The square root of the sum of 36 and 20.25 gives 7.5 m. Height divided by shadow length changes with the sun angle and agrees across the two objects at any one instant. For example, a 10 m baseline with base angles of 30 and 45 degrees leaves 105 degrees opposite the baseline. The sine law gives lengths of about 5.18 m and 7.32 m opposite the base angles. Sides of 5 m and 8 m enclosing 60 degrees give a third side of 7 m by the cosine law.",
      rubric: [
        "Explain the similarity and report both lengths with units and justified precision.",
        "Demonstrate the changing angle with a construction that preserves parallel rays.",
        "Fit each triangle law to the givens and compare its result with the software measurement.",
      ],
    },
    {
      semester: 1,
      title: "What counts as a win?",
      question: "How much can a ranking change when we change the rule?",
      templateIds: ids(
        "aq-weighted aq-index dm-ballot-score dm-pairwise-vote dm-runoff-transfer fd-runoff-change fd-approval combination-count dm-ranked-roles",
      ),
      review: ["statistics-mean", "percent-change", "compound-probability"],
      task: "Select two finalists from 12 designs. Count possible pairs. How many options would there be for a winner and a runner-up? Pine scores 94 for durability and 70 for comfort. Oak scores 76 and 92 respectively. Compare equal weights with double weight on durability. Rank three designs by a class vote, compare first choices and a runoff, then explain how voting differs from scoring. Find a published rating with stated weights, cite the source and test a weight change.",
      solution:
        "There are 132 ordered choices for the two places and 66 unordered pairs because each pair appears twice. Equal weighting gives 82 and 84. Double durability gives 86 and 81⅓. Pine wins only under the second scoring rule. A ranking gives order alone. Scores also show the size of each difference. A runoff transfers preferences after eliminating a design. To audit the published rating, first reproduce the score, then hold the criteria fixed while changing weights.",
      rubric: [
        "Distinguish finalists from first and second places.",
        "Show the divisor and winner. Trace the published score to its source and test the new weights.",
        "Submit complete ballots without names, a reproducible tally and a reason for choosing the rule.",
      ],
    },
    {
      semester: 1,
      title: "Organizing a network",
      question: "Which calculations can be reused when the inputs change?",
      templateIds: ids(
        "matrix-data-reading matrix-operations matrix-transformation aq-coordinate-shift aq-loading fd-repeated-deposit dm-spanning-cost dm-project-slack fd-argument-test fd-inference-chain dm-truth-rows",
      ),
      review: ["arrays", "paired-records", "logic-statements"],
      task: "A workshop stores kits in two rooms. Room one holds 8 kits of type 1 and 5 of type 2. Room two holds 6 and 9 respectively. Use one column per kit type. Add two of each type in each room and remove one of the first type in room two. Use matrices to find total mass per room with kit masses 2 and 3 kg. Rotate the point (2, 3) a quarter turn counterclockwise around the origin with a matrix. For an expansion, connect three rooms whose pairwise cable lengths are 7, 9 and 12 m with the least cable. Cables may connect rooms directly only, with no other junctions. Choose a method for finding the shortest network. Explain the algorithm to an installer and justify it mathematically.",
      solution:
        "The updated rows are (10, 7) and (7, 11). Multiplying each by the column of masses gives 41 and 47 kg. The rotation has rows (0, −1) and (1, 0), giving (−3, 2). Take the 7 m and 9 m links. One link reaches only two rooms. Any two edges of this triangle connect the rooms, so the smallest possible sum of two lengths, 16 m, is attainable.",
      rubric: [
        "Keep positions aligned under matrix addition and subtraction.",
        "Use row by column products for both mass and rotation.",
        "Give clear installation instructions and a proof of minimum length.",
      ],
    },
    {
      semester: 1,
      title: "Models that fit and models that fail",
      question: "Which feature of a pattern should survive in a forecast?",
      templateIds: ids(
        "scatter-association-choice trend-line-fit-assess residual-value correlation-choice nonlinear-data-model causal-claim-choice linear-or-exponential exponential-decay-table aq-logistic aq-peak sinusoid-model tide-cosine-equation piecewise-reading aq-tier aq-curve",
      ),
      review: ["linear-models", "scatterplots", "percent-change"],
      task: "A room holds 200 people. Recorded attendance in successive weeks is 20, 40, 80. Fit a doubling rule and forecast two weeks ahead. Compare a logistic rule that adds the current count times the unused fraction of capacity at each step. For a separate daily cycle, fit a sinusoid with peak occupancy of 180 at noon and a low of 20 at midnight. Predict occupancy at 6 p.m. Collect your own paired time and quantity data, make a scatterplot, fit a model and check a prediction against a withheld observation.",
      solution:
        "Doubling predicts 160 then 320, beyond capacity. From 80 the logistic rule adds 48, reaching 128. It then adds 46.08 to give a forecast of about 174. The logistic rule predicts 38 from 20 and 72 from 40, undershooting 40 and 80. Doubling fits all observations exactly. The room sets the limit. For the cycle, add 80 times the cosine of 15 degrees per hour since noon to a midline of 100. At 6 p.m. the cosine is zero, so occupancy is 100. For the original study, show the observed value minus the prediction in the measured units.",
      rubric: [
        "Compare the forecasts against capacity and check the sinusoid at its extremes.",
        "Plot observed pairs with named axes and units.",
        "Justify the model by its shape and test it on data held back from fitting.",
      ],
    },
    {
      semester: 2,
      title: "Comparing financial choices",
      question: "When can a smaller payment lead to a larger total cost?",
      templateIds: ids(
        "fa-earnings fa-deduction fa-match first-cheaper-whole-input credit-card-balance loan-compare-options loan-payment-split fa-amortization fa-investment-return compound-growth aq-drawdown aq-deposit-timing fa-deposit-series fa-drawdown",
      ),
      review: [
        "linear-equation-modeling",
        "percent-change",
        "exponential-models",
      ],
      task: "Compare weekly pay of 500 dollars with 300 dollars plus 5% of sales. To buy equipment, compare a 1000 dollar loan repaid in two months at 1% monthly on the outstanding balance, with 500 dollars of principal paid each month, against four monthly payments of 256 dollars and no further fees. Both offers charge at each month’s end. Compare total dollars paid without discounting. Build a spreadsheet schedule and write the balance rule for each offer where the rate is known. Separately, compare investing 1000 dollars at 1% monthly for two months with a single gain of 20 dollars over those same two months. Show the formulas and a month-by-month schedule for each investment if the second pays its gain only at maturity. Assume no other costs.",
      solution:
        "Weekly sales of 4000 dollars give equal pay. Higher sales favor commission. The first loan has interest of 10 then 5 dollars and payments of 510 then 505. Its payments total 1015 dollars, 9 dollars less than the second offer’s 1024 dollars. It finishes two months sooner with larger payments. Each month multiply the loan balance by 1.01 and subtract the payment. Principal falls to 500 then zero. The installment offer gives no interest breakdown. Multiply the first investment by 1.01 each month for balances of 1010 then 1020.10 dollars. The second stays at 1000 until it pays 1020. Compounding earns 10 cents more.",
      rubric: [
        "Represent both pay rules and interpret their crossing.",
        "Show principal, interest and balance when known. Compare both investments on the same dates.",
        "Compare total cost and payment size separately and explain the extra return from compounding.",
      ],
    },
    {
      semester: 2,
      title: "Risk and evidence",
      question: "How much evidence does a warning supply?",
      templateIds: ids(
        "independence-test addition-rule-probability addition-rule-steps independent-events-probability multiplication-rule-probability conditional-frequency-choice conditional-probability-value conditional-everyday-reasoning area-probability aq-tree aq-overlap aq-region aq-alert expected-value strategy-expected-value aq-cover",
      ),
      review: ["probability", "two-way-tables", "percentages"],
      task: "Of 1000 parcels, 40 are damaged. A scanner flags 30 damaged parcels and 70 intact ones. Make a two-way table, a probability tree, a Venn diagram and an area model. Compute the chance of a flag or damage, test independence, and decide whether to inspect flagged parcels for 4 dollars each if inspection prevents a loss of 20 dollars for each damaged parcel. Test this argument with a truth table. If this parcel is damaged, it is flagged. It is flagged. Therefore it is damaged. Separately, does the scanner flag every damaged parcel?",
      solution:
        "The unflagged group has 10 damaged and 890 intact parcels. The union has 110 parcels, a probability of 11%. The damage rate among flagged parcels is 30%, above the overall 4%, so the events are dependent. Inspect flagged parcels for an expected net gain of 2 dollars each, 6 dollars saved less 4 dollars spent. In the truth table, an intact flagged parcel makes both premises true and the conclusion false. Separately, 10 damaged parcels went unflagged.",
      rubric: [
        "Make the four displays agree on all counts and conditional denominators.",
        "Use overlap and the overall rate to justify the probability claims.",
        "Compare expected savings with cost and give the counterexample row in a complete truth table.",
      ],
    },
    {
      semester: 2,
      title: "Who is represented?",
      question:
        "Can the way we collect data change which option appears to win?",
      templateIds: ids(
        "statistical-question-choice representative-sample-choice sample-proportion-estimate study-design-classify scope-of-inference-choice study-design-choice aq-response aq-strata aq-grid-sample aq-sampling-gradient aq-pairs aq-mix",
      ),
      review: ["statistical-questions", "sampling", "statistics-mean"],
      task: "All 1000 district students are either bus riders (800) or walkers (200). Random samples of 50 in each group give 35 riders and 15 walkers favoring an earlier start. Estimate district support. Design and conduct a small investigation of a measurable school question using an available population. Define the variables, select units by chance, record missing observations and explain one source of variation you can control and one you cannot.",
      solution:
        "The raw sample is evenly split, but riders form 80% of the district. Use the group rates of 70% and 30% to estimate 560 and 60 supporters, or 62% overall. This point estimate is subject to sampling error. An example study randomly selects books from a classroom shelf to estimate average mass. Use a single calibrated scale and record grams. Record any book too heavy to weigh as missing. Omitting it could lower the estimate. Binding and page count vary across books. Limit the conclusion to that shelf.",
      rubric: [
        "Reconstruct a population estimate and explain the weighting.",
        "Identify the target group and variables, justify the sampling plan and collect the data.",
        "Explain missing data and distinguish controlled conditions from variation in the population.",
      ],
    },
    {
      semester: 2,
      title: "Defending a public claim",
      question:
        "Which conclusions survive a closer look at sampling and reporting?",
      templateIds: ids(
        "sample-estimates-plot margin-of-error-interval sample-size-margin aq-margin aq-contrast report-flaw-critique aq-truncated-axis aq-pooled best-display-choice distribution-describe-dot-plot outlier-center-shift skewed-box-compare standard-deviation-compare",
      ),
      review: ["distribution-plots", "statistical-inference"],
      task: "A headline says approval rose because of a campaign. Surveys before and after report 46% and 52%, each with a 95% margin of 4 percentage points. Compare endpoints in a spreadsheet. Then assume independent samples and normal approximations. Combine margins by taking the square root of the sum of their squares to test for a change. Critique the headline and a published graph of your choice. Use your investigation data to create a display, write a methods note for a reviewer and a plain-language finding for classmates. Present both orally and explain what the evidence cannot establish.",
      solution:
        "The ranges are 42% to 50% and 48% to 56%. If both contain the actual values, the change could be a fall of 2 points or a rise of 14, or anything between. Two separate 95% intervals give no 95% guarantee of joint coverage. Overlap alone cannot settle the question. With the stated independence and normal assumptions the margin for a difference is about 5.66 points, the square root of 32. The 6-point rise exceeds that margin, supporting an increase at the 5% significance level under those assumptions. Timing alone cannot establish the cause. Ask about recruitment, missing responses and question wording. For measured data, a labeled dot plot can show clusters and unusual points alongside a median and an interquartile range.",
      rubric: [
        "Explain what the endpoint comparison can establish and name a competing explanation.",
        "Evaluate the published graph, population, missing details and summary measures.",
        "Connect shape, center, spread and unusual values to the question in a technical note and an oral explanation.",
      ],
    },
  ],
  benchmarks: [
    benchmark(
      "1A",
      "Translate everyday decisions into quantitative questions.",
      "aq-tier fa-earnings aq-alert aq-contrast",
      "Choose between two travel plans. State what you want to minimize, what is fixed and which measurements you need.",
    ),
    benchmark(
      "1B",
      "Plan a solution and test its reasonableness.",
      "aq-recapture aq-logistic",
      "Defend the assumptions and compare a prediction with an observation.",
    ),
    benchmark(
      "1C",
      "Choose a tool and an appropriate level of precision.",
      "justified-report-from-measurements fa-amortization",
      "Compare a mental estimate with a spreadsheet or physical measurement.",
    ),
    benchmark(
      "1D",
      "Explain the same relationship in several forms.",
      "matrix-data-reading scatter-association-choice",
      "Connect the entries of a table or graph to a verbal claim and a calculation.",
    ),
    benchmark(
      "1E",
      "Organize data in an original representation.",
      "best-display-choice distribution-describe-dot-plot",
      "Collect and graph observations with labels, units and an honest scale.",
    ),
    benchmark(
      "1F",
      "Connect mathematical relationships across contexts.",
      "matrix-transformation aq-weighted",
      "Explain how row products encode several weighted sums.",
    ),
    benchmark(
      "1G",
      "Communicate and defend a precise argument.",
      "fd-argument-test dm-spanning-cost",
      "Present a solution orally and justify it in writing.",
    ),
    benchmark(
      "2A",
      "Evaluate measurement accuracy and meaningful digits.",
      "measurement-report-meaning measurement-error-bound precision-report-critique justified-report-from-measurements aq-precision aq-repeats",
      "Compare a reading with a known reference and justify the reported significant figures.",
    ),
    benchmark(
      "2B",
      "Interpret ratings and indices by identifying their weights and bases.",
      "aq-weighted aq-index",
      "Recalculate a published ranking using an alternative weight.",
    ),
    benchmark(
      "2C",
      "Use proportional reasoning for hard-to-count quantities.",
      "aq-density aq-recapture",
      "Estimate a crowd from two sample areas. Explain why the estimate changes if one sample is next to the entrance.",
    ),
    benchmark(
      "2D",
      "Use similarity, right triangles and the sine and cosine laws for indirect measurement.",
      "similar-triangles-work right-triangle-missing-leg oblique-triangle-solve triangle-law-reasoning",
      "Build and vary a dynamic geometry construction. Solve and verify one example with each triangle law.",
    ),
    benchmark(
      "2E",
      "Count large sets of possible selections and arrangements.",
      "combination-count dm-ranked-roles",
      "Count committees with and without assigned roles. Explain which arrangements count as the same selection.",
    ),
    benchmark(
      "2F",
      "Operate on matrices to organize data and transform points.",
      "matrix-data-reading matrix-operations matrix-transformation aq-coordinate-shift aq-loading",
      "Show addition, subtraction and multiplication with units in the workshop problem.",
    ),
    benchmark(
      "2G",
      "Compare winners under different election rules.",
      "dm-ballot-score dm-pairwise-vote dm-runoff-transfer fd-runoff-change fd-approval aq-weighted",
      "Apply two selection rules to the same candidates and explain why the result changes or holds.",
    ),
    benchmark(
      "2H",
      "Choose and apply a repeatable algorithm to a practical task.",
      "dm-spanning-cost dm-project-slack fd-repeated-deposit",
      "Describe the algorithm precisely to peers, justify it and explain its output to a client.",
    ),
    benchmark(
      "3A",
      "Fit, justify and use a model for two measured variables.",
      "scatter-association-choice trend-line-fit-assess residual-value nonlinear-data-model",
      "Collect pairs, create the plot and check a forecast on a withheld pair.",
    ),
    benchmark(
      "3B",
      "Distinguish linear correlation, other relationships and causation.",
      "correlation-choice aq-curve causal-claim-choice",
      "Sketch two variables that are related but have little linear correlation. Give a third variable that might influence both.",
    ),
    benchmark(
      "3C",
      "Choose among additive, multiplicative and capacity-limited change.",
      "linear-or-exponential exponential-decay-table aq-logistic aq-peak",
      "Compare changes and ratios in successive observations. Explain which model fits and where its prediction becomes unreasonable.",
    ),
    benchmark(
      "3D",
      "Represent periodic change and interpret its cycle.",
      "sinusoid-model tide-cosine-equation",
      "Mark two successive peaks and one midline crossing. Explain the period and the direction of motion at the crossing.",
    ),
    benchmark(
      "3E",
      "Apply different rules over different input intervals.",
      "piecewise-reading aq-tier",
      "Write a two-tier price rule. Evaluate it at the boundary and just beyond it, accounting for every input exactly once.",
    ),
    benchmark(
      "3F",
      "Model and compare ways of earning income.",
      "fa-earnings fa-deduction fa-match",
      "Write both income rules and identify when the preferred plan changes.",
    ),
    benchmark(
      "3G",
      "Compare spending plans including credit charges.",
      "first-cheaper-whole-input credit-card-balance loan-compare-options",
      "Write a spending rule for cash and one for credit. Graph or tabulate both, then compare total costs.",
    ),
    benchmark(
      "3H",
      "Use formulas and amortization schedules to compare borrowing and investing.",
      "loan-payment-split fa-amortization fa-investment-return compound-growth aq-drawdown aq-deposit-timing fa-deposit-series fa-drawdown",
      "Construct the repayment table and compare alternatives over a common period.",
    ),
    benchmark(
      "4A",
      "Test independence in a two-way table.",
      "independence-test conditional-frequency-choice",
      "Compare the overall rate with the rate inside one group. State what equality means for independence in this table.",
    ),
    benchmark(
      "4B",
      "Count overlap once when finding a union probability.",
      "addition-rule-probability addition-rule-steps",
      "Shade the union and identify the outcomes counted twice when adding the two event probabilities.",
    ),
    benchmark(
      "4C",
      "Calculate joint and conditional chances using multiple representations.",
      "area-probability conditional-probability-value independent-events-probability multiplication-rule-probability aq-tree aq-overlap aq-region",
      "Draw a tree, Venn diagram and area model for the same counts and connect each to its formula.",
    ),
    benchmark(
      "4D",
      "Interpret conditional and compound probabilities in a decision.",
      "aq-alert conditional-everyday-reasoning aq-tree aq-region",
      "Explain when a decision uses all cases and when it uses only those that trigger a warning.",
    ),
    benchmark(
      "4E",
      "Use event probabilities to justify a response to risk.",
      "aq-alert aq-cover",
      "Defend the decision using both the likelihood and cost of an adverse outcome.",
    ),
    benchmark(
      "4F",
      "Compare expected payoffs and identify a fair price.",
      "expected-value strategy-expected-value aq-cover",
      "Find a fee that makes the expected net gain zero. Show why an individual player could lose at that fee.",
    ),
    benchmark(
      "4G",
      "Check arguments with compound conditions using truth tables.",
      "dm-truth-rows fd-argument-test fd-inference-chain",
      "Construct all truth rows and check the conclusion wherever every premise holds.",
    ),
    benchmark(
      "4H",
      "Identify missing information in a brief study report.",
      "report-flaw-critique aq-response",
      "List the details needed to evaluate a published headline.",
    ),
    benchmark(
      "4I",
      "Compare sample estimates with reported margins of error.",
      "margin-of-error-interval aq-margin aq-contrast",
      "Use a spreadsheet to recompute the bounds when the margins change.",
    ),
    benchmark(
      "4J",
      "Find unsupported causal or logical claims in reported results.",
      "causal-claim-choice aq-mix report-flaw-critique",
      "Suggest a competing explanation and a study that could distinguish it.",
    ),
    benchmark(
      "4K",
      "Critique a study’s sample, display and choice of summary.",
      "outlier-center-shift skewed-box-compare report-flaw-critique aq-truncated-axis aq-pooled",
      "Review a published report and redraw a misleading or incomplete display.",
    ),
    benchmark(
      "4L",
      "Match an investigation and analysis to the question.",
      "statistical-question-choice study-design-classify",
      "State what the answer would change and select a statistic.",
    ),
    benchmark(
      "4M",
      "Identify a population, draw a sample and gather observations.",
      "representative-sample-choice sample-proportion-estimate aq-strata aq-grid-sample",
      "Submit the sampling frame, selection procedure and anonymized observations.",
    ),
    benchmark(
      "4N",
      "Specify the variables to measure in a study.",
      "study-design-choice aq-pairs",
      "Describe each measurement and its units before collecting data.",
    ),
    benchmark(
      "4O",
      "Explain how selection and nonresponse can bias an estimate.",
      "aq-response aq-strata aq-sampling-gradient representative-sample-choice",
      "Describe who is missing from the sample, how that could change the estimate and one way to reach the missing group.",
    ),
    benchmark(
      "4P",
      "Compare distributions through their shape, typical value, spread and unusual observations.",
      "distribution-describe-dot-plot standard-deviation-compare skewed-box-compare aq-pooled",
      "Build and interpret displays from actual measurements.",
    ),
    benchmark(
      "4Q",
      "Identify sources of variation and decide which to control.",
      "aq-pairs aq-mix sample-estimates-plot sample-size-margin aq-grid-sample aq-sampling-gradient aq-repeats",
      "Document a control and describe the variability it leaves.",
    ),
    benchmark(
      "4R",
      "Report study findings with displays appropriate to the audience.",
      "best-display-choice aq-contrast",
      "Produce an audience-specific visual and interpret it against the original question.",
    ),
    benchmark(
      "4S",
      "Defend the study design and limits of the conclusion.",
      "scope-of-inference-choice study-design-choice aq-margin",
      "Explain which people or objects the data represent and why.",
    ),
    benchmark(
      "4T",
      "Explain results in technical and everyday language.",
      "aq-strata aq-contrast",
      "Give an oral report and a written report. Explain the results in both technical and everyday language.",
    ),
  ],
};
