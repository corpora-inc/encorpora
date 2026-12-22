/**
 * One entry per scoring point, in rubric order. The source records in
 * released-items/ap-precalculus-{year} retain PDF URLs, hashes and page ranges.
 * Topic and practice matches are editorial. A match identifies rehearsal,
 * including component practice, never automatic credit for a written response.
 */
export const examBlueprint = {
  course: "https://apcentral.collegeboard.org/courses/ap-precalculus",
  exam: "https://apcentral.collegeboard.org/courses/ap-precalculus/exam",
  releases:
    "https://apcentral.collegeboard.org/courses/ap-precalculus/exam/past-exam-questions",
  mc: {
    share: 0.625,
    questions: 42,
    unitRanges: [
      [30, 40],
      [25, 40],
      [30, 35],
    ],
  },
  frq: {
    share: 0.375,
    questions: 4,
    pointsPerQuestion: 6,
    calculatorQuestions: [1, 2],
  },
} as const;

function operation(
  topic: string,
  rehearsal: string,
  ids: string,
  evidence: string,
) {
  return { topic, rehearsal, templateIds: ids.split(" "), evidence };
}

// Evidence is what remains to be checked by a teacher in the student's work.
// Preserve separate points for a numerical decision and its written reason.
export const operations = {
  graphComposition: operation(
    "2.7",
    "Compose a plotted input with a formula",
    "pcx-composition composition-value",
    "Read the actual graphic, substitute into the outer rule and show calculator accuracy.",
  ),
  tableComposition: operation(
    "2.7",
    "Compose a table with a cubic",
    "pcx-composition composition-value",
    "Show the intermediate table entry and substitute it into the complete polynomial.",
  ),
  preimages: operation(
    "2.8",
    "Find every input of a specified output",
    "pcx-preimages inverse-value",
    "Justify completeness, including repeated outputs on a continuous graph.",
  ),
  inverse: operation(
    "2.8",
    "Recover an input from an output",
    "inverse-value pcx-preimages",
    "Use the order of the original pair to justify which coordinate is returned.",
  ),
  solveExp: operation(
    "2.13",
    "Find the input of an exponential",
    "exponential-log-solution exponential-target-time",
    "Solve with the stated decimal parameters and report the requested precision.",
  ),
  cubicZeros: operation(
    "1.5",
    "Find all real zeros",
    "zeros-from-factors cubic-graph-statement",
    "Use technology to isolate every real zero of the unfamiliar decimal cubic and verify each by substitution.",
  ),
  solveLog: operation(
    "2.13",
    "Invert a logarithmic rule",
    "log-equation exponential-parameter-log",
    "Check the domain and numerical precision after isolating the logarithm.",
  ),
  exponentialEnd: operation(
    "2.3",
    "Read a horizontal asymptote",
    "exponential-domain-range function-graph-features",
    "Write the correct limit including the direction of approach.",
  ),
  polynomialEnd: operation(
    "1.6",
    "Infer a polynomial tail",
    "polynomial-behavior-description cubic-graph-statement",
    "Justify the infinite limit by the leading term and write it formally.",
  ),
  logBoundary: operation(
    "2.11",
    "Locate a logarithmic boundary",
    "function-graph-features log-base-fraction-graph",
    "State the one-sided limit with the correct sign and allowed side.",
  ),
  inverseDecision: operation(
    "2.8",
    "Test uniqueness of inputs",
    "pcx-preimages trig-inverse-why-restrict",
    "Decide on invertibility on the full displayed domain.",
  ),
  inverseReason: operation(
    "2.8",
    "Support a horizontal-line test",
    "pcx-preimages trig-one-to-one-intervals",
    "Cite a repeated output or prove strict monotonicity everywhere. A few distinct pairs do not prove invertibility.",
  ),
  growthDecision: operation(
    "2.2",
    "Identify multiplicative growth",
    "linear-or-exponential exponential-decay-table",
    "Identify the best family without assuming equal output differences.",
  ),
  growthReason: operation(
    "2.2",
    "Justify a constant ratio",
    "geometric-rule-forms exponential-decay-table",
    "Show ratios and tie them to equally spaced inputs.",
  ),
  logSetup: operation(
    "2.14",
    "Substitute two observations into a shifted log",
    "pcx-log-fit",
    "Write both equations with the original logarithm base and the input shift.",
  ),
  logFit: operation(
    "2.14",
    "Recover both logarithmic parameters",
    "pcx-log-fit pcx-log-scale",
    "Compute both parameters for a natural logarithm and check accuracy.",
  ),
  quadraticSetup: operation(
    "1.14",
    "Represent three constraints on a quadratic",
    "quadratic-from-data",
    "Write the full system including the constant term.",
  ),
  quadraticFit: operation(
    "1.14",
    "Recover quadratic coefficients",
    "quadratic-from-data pcx-rate-table",
    "Solve the full system and validate all three supplied observations.",
  ),
  expSetup: operation(
    "2.5",
    "Represent two noninitial measurements",
    "pcx-exp-fit",
    "Write both equations before dividing and use the actual elapsed time.",
  ),
  expFit: operation(
    "2.5",
    "Infer the starting amount and factor",
    "pcx-exp-fit",
    "Report both fitted parameters at the requested precision and verify them.",
  ),
  average: operation(
    "1.2",
    "Compute the average rate from two observations",
    "average-rate-formula pcx-secant",
    "Show the signed quotient with units.",
  ),
  interpolate: operation(
    "1.2",
    "Interpolate using a secant",
    "pcx-secant",
    "Anchor the estimate to the correct endpoint and show the elapsed interval.",
  ),
  bias: operation(
    "1.2",
    "Relate a secant estimate to curvature",
    "pcx-secant pcx-rate-table",
    "Justify the sign of the error over the entire interior, including why the model lies above or below the chord.",
  ),
  divergence: operation(
    "1.13",
    "Compare the directions of observation and model",
    "pcx-drift",
    "Explain why the gap must widen after a shared starting value.",
  ),
  maximum: operation(
    "1.13",
    "Restrict an accumulated quantity",
    "pcx-constraint",
    "Identify why decreasing totals contradict the context and justify the turning-time cutoff.",
  ),
  threshold: operation(
    "2.5",
    "Stop decay at a physical threshold",
    "exponential-target-time pcx-model-window",
    "Explain why the threshold, rather than zero, ends the model’s useful domain.",
  ),
  heights: operation(
    "3.7",
    "Locate extreme and middle heights",
    "pcx-cycle sinusoid-parameters",
    "Supply all five marked outputs relative to the correct reference level.",
  ),
  times: operation(
    "3.7",
    "Locate quarter-cycle times",
    "pcx-cycle sinusoid-model",
    "Place every marked time with a common phase and period.",
  ),
  vertical: operation(
    "3.6",
    "Infer amplitude and baseline",
    "sinusoid-parameters sinusoid-model",
    "Check consistency of the vertical parameters with the chosen phase.",
  ),
  horizontal: operation(
    "3.6",
    "Infer frequency and phase",
    "pcx-cycle tide-cosine-equation",
    "Produce a sine rule with the correct period and initial direction. Accept equivalent phase shifts.",
  ),
  direction: operation(
    "3.5",
    "Distinguish sign from direction",
    "pcx-wave-rates trig-one-to-one-intervals",
    "Justify both features throughout the stated open interval.",
  ),
  bending: operation(
    "3.5",
    "Compare signed rates on a wave",
    "pcx-wave-rates pcx-rate-table",
    "Use curvature to justify the behavior of the rate throughout the arc.",
  ),
  solveExponentialExact: operation(
    "2.13",
    "Solve an exponential equation exactly",
    "exponential-log-solution same-base-equation",
    "Show equivalent steps and retain exact logarithms where required.",
  ),
  solveInverseTrig: operation(
    "3.9",
    "Undo an inverse trigonometric function",
    "inverse-trig-value restricted-trig-inverse",
    "Solve for the inner variable and check the principal range.",
  ),
  solveLogExact: operation(
    "2.13",
    "Solve a logarithmic equation exactly",
    "log-equation",
    "Show the change of form, domain check and exact solution.",
  ),
  solveTrig: operation(
    "3.10",
    "Account for both signs after squaring",
    "pcx-angle-set trig-equation-solutions",
    "Filter the complete angle set to the required interval and show the work.",
  ),
  condense: operation(
    "2.12",
    "Combine a weighted sum of logarithms",
    "log-expand log-rules-evaluate",
    "Write a single logarithm with the required base and no negative powers.",
  ),
  powers: operation(
    "2.4",
    "Combine like-base powers",
    "product-of-powers-exponent growth-model-rewrite",
    "Give one exponential with an algebraically simplified exponent.",
  ),
  identity: operation(
    "3.12",
    "Rewrite a trigonometric expression",
    "pcx-identity pcx-reciprocal trig-identity-value",
    "Show the quotient or double-angle identity and finish in the specified function on the common domain.",
  ),
  nestedRoot: operation(
    "3.10",
    "Find a first solution to a nested equation",
    "inverse-trig-value pcx-angle-set",
    "Undo the inverse function before solving the inner tangent equation.",
  ),
  allRoots: operation(
    "3.10",
    "Complete a periodic solution set",
    "pcx-angle-set trig-equation-solutions",
    "List every required solution, or give a general solution with an integer index when the domain is unrestricted.",
  ),
  substitute: operation(
    "2.13",
    "Factor a quadratic in an exponential",
    "pcx-exp-roots solve-justify-quadratic",
    "Show the substitution and both factors.",
  ),
  validRoot: operation(
    "2.13",
    "Reject inadmissible substitutions",
    "pcx-exp-roots",
    "Explain the positive range and give the surviving solution in exact logarithmic form.",
  ),
} as const;

type Operation = keyof typeof operations;
export type Release = 2024 | 2025 | 2026;
type Question = 1 | 2 | 3 | 4;
const cycles = [
  "heights",
  "times",
  "vertical",
  "horizontal",
  "direction",
  "bending",
] as const;
const scoring: Record<Release, readonly (readonly Operation[])[]> = {
  2024: [
    [
      "graphComposition",
      "preimages",
      "solveExp",
      "exponentialEnd",
      "inverseDecision",
      "inverseReason",
    ],
    ["logSetup", "logFit", "average", "interpolate", "bias", "divergence"],
    cycles,
    [
      "solveExponentialExact",
      "solveInverseTrig",
      "condense",
      "identity",
      "nestedRoot",
      "allRoots",
    ],
  ],
  2025: [
    [
      "tableComposition",
      "inverse",
      "cubicZeros",
      "polynomialEnd",
      "growthDecision",
      "growthReason",
    ],
    [
      "quadraticSetup",
      "quadraticFit",
      "average",
      "interpolate",
      "bias",
      "maximum",
    ],
    cycles,
    [
      "solveLogExact",
      "solveTrig",
      "condense",
      "identity",
      "substitute",
      "validRoot",
    ],
  ],
  2026: [
    [
      "graphComposition",
      "inverse",
      "solveLog",
      "logBoundary",
      "inverseDecision",
      "inverseReason",
    ],
    ["expSetup", "expFit", "average", "interpolate", "bias", "threshold"],
    cycles,
    [
      "solveExponentialExact",
      "solveLogExact",
      "powers",
      "identity",
      "solveTrig",
      "allRoots",
    ],
  ],
};

export const frqPoints = ([2024, 2025, 2026] as const).flatMap((year) =>
  scoring[year].flatMap((ops, i) =>
    ops.map((key, index) => {
      const question = (i + 1) as Question;
      // Q2 assigns the third explanation point to B and one point to C.
      const point = (
        question === 2
          ? ["A1", "A2", "B1", "B2", "B3", "C1"]
          : ["A1", "A2", "B1", "B2", "C1", "C2"]
      )[index]!;
      return {
        year,
        sourceId: "ap-precalculus-" + year,
        question,
        part: question + point[0]!,
        point,
        key,
        ...operations[key],
      };
    }),
  ),
);

export const frqGroups: readonly (readonly string[])[] = (
  [1, 2, 3, 4] as const
).map((question) => [
  ...new Set(
    frqPoints
      .filter((p) => p.question === question)
      .flatMap((p) => p.templateIds),
  ),
]);

export function reviewedPart(year: Release, part: string) {
  const points = frqPoints.filter((p) => p.year === year && p.part === part);
  if (!points.length)
    throw Error("Unknown AP Precalculus part " + year + " " + part);
  return {
    templateIds: [...new Set(points.flatMap((p) => p.templateIds))],
    status: "partial" as const,
    limitations:
      "Teacher review required. " +
      points.map((p) => p.point + " — " + p.evidence).join(" "),
  };
}
