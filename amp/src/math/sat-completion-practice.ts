import { spreadComparison, surveyMargins } from "./scene/sample-walkthroughs";
import { circleReading } from "./trig-walkthroughs";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import {
  assemble,
  random,
  rational,
  type Draft,
} from "./distribution-practice";
import { scene, table, graph, f } from "./scene/author";
import { dataGraph } from "./algebra-statistics-scenes";
import {
  defineAxis,
  generatingVersion,
  wordingSince,
  type AxisValues,
} from "./variation/axes";
import { literalIsolate } from "./literal-radical-reciprocal";
import { generateWithAxes } from "./variation/legacy";
import { times } from "./signed-terms";

/** Surface axes of the SAT-completion families that share one model across
 * several ways of giving or asking it. The first value of each axis is the
 * surface these families showed before the axis existed. */
/** Plain openings: the idea each template rests on, with its terms defined
 * (issue #1781). */
const OPENERS: Record<string, string[]> = {
  "sample-mean-estimate": [
    "A sample mean, the average of the sample, estimates the mean of the whole population when the sample is chosen at random.",
  ],
  "probability-missing-count": [
    "A probability is favorable outcomes divided by all outcomes. Set that fraction equal to the given probability and solve for the missing count.",
  ],
  "standard-deviation-compare": [
    "The standard deviation measures spread: the typical distance of values from their mean. Values bunched near the mean give a smaller standard deviation.",
  ],
  "sample-size-margin": [
    "A larger random sample gives a smaller margin of error, because averages of more values vary less.",
  ],
  "compound-unit-conversion": [
    "A compound unit is built from other units, such as square meters or miles per hour. Convert each unit inside with a factor equal to 1 so the old units cancel.",
  ],
  "degree-radian-conversion": [
    "Degrees and radians are two units for angles. A half turn is 180 degrees, which is $\\pi$ radians.",
  ],
  "unit-circle-coordinate": [
    "A reference angle is the acute angle between the angle's ray and the $x$-axis. It sets the size of each coordinate; the quadrant sets its sign.",
  ],
  "similar-solid-volume": [
    "Similar solids have the same shape. If lengths scale by a factor $k$, areas scale by $k^2$ and volumes by $k^3$.",
  ],
  "nonlinear-formula-isolate": [
    "Solving a formula for one letter means getting that letter alone on one side. Undo the operations on it in reverse order, doing the same to both sides.",
  ],
  "quadratic-context-model": [
    "A quadratic model describes something that rises and falls, or falls and rises. Its graph is a parabola, and the vertex is the highest or lowest point.",
  ],
  "exponential-time-scale": [
    "An exponential model multiplies by the same factor in each equal period. Changing the time unit changes the exponent, not the starting amount.",
  ],
  "symbolic-rational-exponent": [
    "A fractional exponent is a root: the bottom number says which root, and the top number says which power.",
  ],
  "rational-expression-operation": [
    "A rational expression is a fraction with polynomials on top and bottom. Combine them like number fractions: use a common denominator to add, and multiply tops and bottoms to multiply.",
  ],
  "nonlinear-data-model": [
    "Different models grow in different ways: linear models add the same amount each step, exponential models multiply by the same factor, and quadratic models change by amounts that change steadily.",
  ],
  "quadratic-parameter-root": [
    "The discriminant, $b^2-4ac$, is the part under the square root in the quadratic formula. When it equals 0, the quadratic has exactly one real solution.",
  ],
  "rational-function-representation": [
    "A rational function is one polynomial divided by another, such as $\\frac{x+1}{x-2}$. A polynomial is a sum of terms like $3x^2$, $-x$ and 5. The function has no value where the denominator, the bottom, is 0, so that input is excluded.",
  ],
};

export const satCompletionAxes = {
  "similar-solid-volume": {
    "scale-given": defineAxis("scale-given", [
      "lengths-volumes",
      "surface-areas",
    ]),
  },
  "symbolic-rational-exponent": {
    direction: defineAxis("direction", [
      "radical-to-power",
      "power-to-radical",
    ]),
  },
  "quadratic-parameter-root": {
    "leading-sign": defineAxis("leading-sign", ["positive", "negative"]),
  },
  "exponential-time-scale": {
    "number-domain": defineAxis("number-domain", [
      "whole-periods",
      "decimal-periods",
    ]),
  },
} as const;
/** Axes added after the first release of a family; kept apart so the frozen
 * number-domain list above stays as released. `tests/unit-axes.test.ts`
 * freezes the legacy output. */
export const satCompletionExtraAxes = {
  "compound-unit-conversion": {
    /** The mixed conversions of the first release (legacy), or an
     * acceleration whose time unit is squared. */
    rate: defineAxis("rate", ["mixed", "squared-time"], { legacy: "mixed" }),
  },
  /** `combine` is the stored add, subtract or multiply task. Division and
   * the closure sentence are later surfaces; a version-1 reprint stays on
   * combine and does not record the axis. */
  "rational-expression-operation": {
    task: defineAxis(
      "task",
      [
        "combine",
        "divide",
        "twin-value",
        "letter-result",
        "closure-statement",
      ] as const,
      {
        legacy: "combine",
        silentLegacy: true,
        since: 2,
        // A sum of two number fractions is grade 5 work, so version 3 stops
        // drawing it.
        revised: { since: 3, weights: [1, 1, 0, 1, 1] },
      },
    ),
  },
  /** Squared formulas stay the stored task. A radical or a reciprocal is later. */
  "nonlinear-formula-isolate": {
    task: defineAxis("task", ["squared", "radical", "reciprocal"] as const, {
      legacy: "squared",
      weights: [1, 2, 2],
      silentLegacy: true,
      since: 2,
    }),
  },
} as const;
type SatAxes = Record<string, string>;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** A decimal rounded to four places, written without exponent notation. */
const fourPlaces = (x: number) => x.toFixed(4);

// Each row closes a distinct SAT demand inside an existing exposure objective.
const definitions = [
  [
    "sample-mean-estimate",
    "Estimate a population mean",
    "statistical-inference",
    "Use a random sample mean to estimate a population mean or total, while retaining sampling uncertainty.",
  ],
  [
    "probability-missing-count",
    "Recover a count from probability",
    "probability",
    "Recover an unknown event frequency from a stated probability and known complementary count.",
  ],
  [
    "standard-deviation-compare",
    "Compare standard deviations",
    "statistical-summary-comparison",
    "Compare spread under a translation, scaling, or a change in distances from a shared mean.",
  ],
  [
    "sample-size-margin",
    "Sample size and uncertainty",
    "sampling-margin-error",
    "Compare margins of error for comparable random samples at the same confidence level.",
  ],
  [
    "compound-unit-conversion",
    "Convert compound units",
    "units-and-precision",
    "Convert rates, squared and cubed units, density, and energy from power and time.",
  ],
  [
    "degree-radian-conversion",
    "Degrees and radians",
    "radians-unit-circle",
    "Convert in either direction using the exact relationship between a half turn and $\\pi$ radians.",
  ],
  [
    "unit-circle-coordinate",
    "Coordinates on a unit circle",
    "radians-unit-circle",
    "Use exact sine and cosine values and quadrant signs for angles around the unit circle.",
  ],
  [
    "similar-solid-volume",
    "Volumes of similar solids",
    "dilation-properties",
    "Use a cubed scale factor to connect corresponding lengths and volumes, in either direction.",
  ],
  [
    "nonlinear-formula-isolate",
    "Rearrange a nonlinear formula",
    "formula-rearrangement",
    "Isolate a positive quantity appearing squared, under a square root, or in a reciprocal, retaining the stated domain.",
  ],
  [
    "quadratic-context-model",
    "Model with a quadratic",
    "nonlinear-equation-modeling",
    "Build an area or height model and interpret its maximum or positive zero.",
  ],
  [
    "exponential-time-scale",
    "Equivalent exponential models",
    "exponential-models",
    "Rewrite a growth or decay model for another time interval and interpret its factor.",
  ],
  [
    "symbolic-rational-exponent",
    "Radicals and fractional exponents",
    "rational-exponents",
    "Recognize equivalent symbolic radical and rational-exponent expressions on a positive domain.",
  ],
  [
    "rational-expression-operation",
    "Combine rational expressions",
    "rational-expressions",
    "Add, subtract, multiply or divide rational expressions, and see that the result stays in that system.",
  ],
  [
    "nonlinear-data-model",
    "Fit a data model",
    "regression-interpretation",
    "Choose a linear, quadratic, or exponential model fitting plotted observations by comparing squared residuals.",
  ],
  [
    "quadratic-parameter-root",
    "A quadratic with one real root",
    "quadratic-formula",
    "Find a coefficient giving exactly one distinct real root using a zero discriminant.",
  ],
  [
    "rational-function-representation",
    "Read a rational function",
    "cross-representation-comparison",
    "Connect a rational rule with a table or solve for an input, respecting the excluded denominator.",
  ],
] as const;
const numeric = new Set([
  "sample-mean-estimate",
  "probability-missing-count",
  "compound-unit-conversion",
  "similar-solid-volume",
  "quadratic-parameter-root",
]);
/** Families past version 1. Every version from 1 on still replays. The clause
 * tasks of "degree-radian-conversion" add one more to its number. */
const versions: Record<string, number> = {
  "rational-expression-operation": 3,
  "nonlinear-formula-isolate": 2,
  "standard-deviation-compare": 2,
  "sample-size-margin": 2,
  "quadratic-parameter-root": 2,
  "degree-radian-conversion": 2,
  "unit-circle-coordinate": 2,
  // 2: a stated surface area and volume belong to a solid that can exist.
  "similar-solid-volume": 2,
};
export const satCompletionTemplates: readonly TemplateMetadata[] =
  definitions.map(([id, title, skillId, description]) => ({
    id,
    title,
    skillId,
    description,
    version: versions[id] ?? 1,
    ...(id === "exponential-time-scale"
      ? { hasNumericVariants: true as const }
      : {}),
    ...(versions[id] ? { reprintsFrom: 1 as const } : {}),
    gradeBand: "9–12",
    ...(!numeric.has(id)
      ? { requiredResponseCapability: "single-choice-v1" as const }
      : {}),
    ...(["nonlinear-data-model", "rational-function-representation"].includes(
      id,
    )
      ? { requiredFigureCapability: "scenes-v1" as const }
      : {}),
  }));
function choices(labels: string[], explanation: string): Draft["choices"] {
  if (new Set(labels).size !== labels.length)
    throw new Error("Duplicate SAT choices");
  return labels.map((label, i) =>
    i === 0 ? { label, correct: true } : { label, feedback: explanation },
  );
}
const math = (s: string) => {
  // A bare positive number between dollar signs is read as currency by the
  // shared typesetter. Leave integer choices as text; typeset fractions fully.
  if (/^-?\d+$/.test(s)) return s;
  const fraction = /^(-?\d+)\/(\d+)$/.exec(s);
  return fraction ? `$\\frac{${fraction[1]}}{${fraction[2]}}$` : `$${s}$`;
};
const piMultiple = (numerator: number, denominator: number) => {
  const q = rational(numerator, denominator);
  if (q === "1") return "\\pi";
  const [n, d] = q.split("/");
  if (d && n === "1" && wordingSince(3)) return `\\frac{\\pi}{${d}}`;
  return d ? `\\frac{${n}\\pi}{${d}}` : `${n}\\pi`;
};
const lin = (k: number) => (k > 0 ? `x+${k}` : `x-${-k}`);
const excludedList = (values: number[]) => `\\{${values.join(",")}\\}`;
const withExcluded = (expr: string, values: number[]) =>
  `$${expr}$, excluded $${excludedList(values)}$`;
const fracOf = (num: string, den: string) => `\\frac{${num}}{${den}}`;
/** Shared-factor or difference-of-squares division, with the exclusion set
 * in every choice. a, b and c are nonzero and distinct. */
export function rationalDivideModel(
  a: number,
  b: number,
  c: number,
  squares: boolean,
): { prompt: string; correct: string; distractors: [string, string, string] } {
  const top = squares
    ? fracOf(`x^{2}-${a * a}`, lin(b))
    : fracOf(lin(a), lin(b));
  const bottom = squares ? fracOf(lin(-a), lin(c)) : fracOf(lin(a), lin(c));
  const answer = squares
    ? fracOf(`(${lin(a)})(${lin(c)})`, lin(b))
    : fracOf(lin(c), lin(b));
  const holes = squares ? [-b, -c, a] : [-b, -c, -a];
  const denomHoles = [-b, -c];
  const multiplied = squares
    ? fracOf(`(x^{2}-${a * a})(${lin(-a)})`, `(${lin(b)})(${lin(c)})`)
    : fracOf(`(${lin(a)})^{2}`, `(${lin(b)})(${lin(c)})`);
  const flipped = squares
    ? fracOf(lin(b), `(${lin(-a)})(${lin(c)})`)
    : fracOf(lin(b), lin(c));
  return {
    prompt: `Which expression equals $${top}\\div${bottom}$ for all allowed inputs? State every excluded value.`,
    correct: withExcluded(answer, holes),
    distractors: [
      withExcluded(multiplied, denomHoles),
      withExcluded(answer, denomHoles),
      withExcluded(flipped, squares ? holes : denomHoles),
    ],
  };
}
const CLOSURE_TRUE =
  "$P+Q$, $P-Q$ and $PQ$ are always rational expressions, and $P\\div Q$ is one whenever $Q$ is not the zero expression.";
const CLOSURE_WRONG = [
  "$P\\div Q$ is a rational expression for every $Q$, because flipping never leaves the system.",
  "$P-Q$ can fail to be rational when it simplifies to a polynomial such as $x+2$, since a polynomial is not a fraction.",
  "$P+Q$ is a rational expression only when $P$ and $Q$ already share a denominator.",
] as const;
function reduced(n: number, d: number): [number, number] {
  if (d < 0) [n, d] = [-n, -d];
  const g = gcd(Math.abs(n), d) || 1;
  return [n / g, d / g];
}
function sameFraction(a: [number, number], b: [number, number]) {
  return a[0] * b[1] === b[0] * a[1];
}
function closureNumbers(
  op: "+" | "−" | "×" | "÷",
  k: number,
  s: number,
  n: number,
): [number, number] {
  if (op === "+") return reduced(k * (2 * n + s), n * (n + s));
  if (op === "−") return reduced(k * s, n * (n + s));
  if (op === "×") return reduced(n + s, n);
  return reduced(k, n + s);
}
function closureExprs(op: "+" | "−" | "×" | "÷", k: number, s: number) {
  const letter =
    op === "+"
      ? `\\frac{${k}}{x}+\\frac{${k}}{x+${s}}`
      : op === "−"
        ? `\\frac{${k}}{x}-\\frac{${k}}{x+${s}}`
        : op === "×"
          ? `\\frac{${k}}{x}\\cdot\\frac{x+${s}}{${k}}`
          : `\\frac{x}{x+${s}}\\div\\frac{x}{${k}}`;
  const simplified =
    op === "+"
      ? `\\frac{${2 * k}x+${k * s}}{x(x+${s})}`
      : op === "−"
        ? `\\frac{${k * s}}{x(x+${s})}`
        : op === "×"
          ? `\\frac{x+${s}}{x}`
          : `\\frac{${k}}{x+${s}}`;
  const wrong =
    op === "+"
      ? [
          `\\frac{${2 * k}}{2x+${s}}`,
          `\\frac{${2 * k}x+${k * s}}{x+${s}}`,
          `\\frac{${k}x+${k * (s + 1)}}{x(x+${s})}`,
        ]
      : op === "−"
        ? [
            `\\frac{0}{2x+${s}}`,
            `\\frac{${k * s}}{x+${s}}`,
            `\\frac{${k}}{x(x+${s})}`,
          ]
        : op === "×"
          ? [`\\frac{x+${s}}{${k}}`, `\\frac{${k}}{x(x+${s})}`, `x+${s}`]
          : [
              `\\frac{x^{2}}{${k}(x+${s})}`,
              `\\frac{x+${s}}{${k}}`,
              `\\frac{${k}x}{x+${s}}`,
            ];
  return { letter, simplified, wrong };
}
function closureAt(
  op: "+" | "−" | "×" | "÷",
  k: number,
  s: number,
  n: number,
  which: "answer" | 0 | 1 | 2,
): [number, number] {
  if (which === "answer") return closureNumbers(op, k, s, n);
  if (op === "+") {
    const nums: [number, number][] = [
      reduced(2 * k, 2 * n + s),
      reduced(k * (2 * n + s), n + s),
      reduced(k * n + k * (s + 1), n * (n + s)),
    ];
    return nums[which]!;
  }
  if (op === "−") {
    const nums: [number, number][] = [
      [0, 1],
      reduced(k * s, n + s),
      reduced(k, n * (n + s)),
    ];
    return nums[which]!;
  }
  if (op === "×") {
    const nums: [number, number][] = [
      reduced(n + s, k),
      reduced(k, n * (n + s)),
      reduced(n + s, 1),
    ];
    return nums[which]!;
  }
  const nums: [number, number][] = [
    reduced(n * n, k * (n + s)),
    reduced(n + s, k),
    reduced(k * n, n + s),
  ];
  return nums[which]!;
}

/** Two data sets whose spreads are equal, or differ by scale, by the outer
 * values or by clustering alone. Either set may be the first. */
function spreadDraft(r: ReturnType<typeof random>): Draft {
  const kind = (
    ["shifted", "shifted", "scaled", "outer", "clustered", "clustered"] as const
  )[r(0, 5)]!;
  const center = 5 * r(3, 8),
    s = r(1, 4),
    shift = r(2, 12),
    scale = r(2, 5),
    baseFirst = r(0, 1) === 0;
  const at = (steps: number[]) => steps.map((k) => center + k * s);
  const even = [-2, -1, 0, 1, 2];
  const tight = r(0, 1) ? [-2, 0, 0, 0, 2] : even;
  const [base, other] =
    kind === "shifted"
      ? [at(even), at(even).map((v) => v + shift)]
      : kind === "scaled"
        ? [at(even), at(even).map((v) => v * scale)]
        : kind === "outer"
          ? [at(even), at([-3, -1, 0, 1, 3])]
          : [at(tight), at([-2, -2, 0, 2, 2])];
  const [a, b] = baseFirst ? [base!, other!] : [other!, base!];
  const mean = (values: number[]) =>
    values.reduce((sum, v) => sum + v, 0) / values.length;
  const distances = (values: number[]) =>
    values.map((v) => Math.abs(v - mean(values)));
  const listed = (values: number[]) =>
    `${values.slice(0, -1).join(", ")} and ${values.at(-1)}`;
  const baseName = baseFirst ? "A" : "B",
    otherName = baseFirst ? "B" : "A";
  const larger = (name: string) =>
    `Data set ${name} has the larger standard deviation.`;
  const equal = "The standard deviations are equal.";
  const result = kind === "shifted" ? equal : larger(otherName);
  const why: Record<string, string> = {
    [equal]:
      kind === "clustered"
        ? "The two sets have the same mean and the same range, but the values between the ends sit at different distances from the mean."
        : "The values of the two sets are not equally far from their own means.",
    [larger("A")]:
      `The values of data set A are ${kind === "shifted" ? "exactly as far" : "not as far"} from their mean as the values of data set B are from theirs.`,
    [larger("B")]:
      `The values of data set B are ${kind === "shifted" ? "exactly as far" : "not as far"} from their mean as the values of data set A are from theirs.`,
  };
  return {
    walkthrough: spreadComparison(a, b),
    prompt: `Data set A is ${a.join(", ")}. Data set B is ${b.join(", ")}. Which statement compares their standard deviations? Standard deviation measures how far values typically lie from their mean.`,
    answer: "",
    hint: `The mean of data set A is ${mean(a)}, and the mean of data set B is ${mean(b)}. How far is each value from the mean of its own set?`,
    choices: [
      { label: result, correct: true },
      ...[equal, larger("A"), larger("B")]
        .filter((label) => label !== result)
        .map((label) => ({ label, feedback: why[label]! })),
      {
        label:
          "Standard deviation cannot be compared unless the means are equal.",
        feedback:
          "Each standard deviation is measured from the set's own mean, so the two can be compared whatever the means are.",
      },
    ],
    explanation: [
      `The mean of data set A is ${mean(a)}. Its values are ${listed(distances(a))} away from it.`,
      `The mean of data set B is ${mean(b)}. Its values are ${listed(distances(b))} away from it.`,
      kind === "shifted"
        ? "The distances are the same, so the standard deviations are equal. Adding one number to every value moves the data and keeps its spread."
        : kind === "scaled"
          ? `Every distance in data set ${otherName} is ${scale} times the matching distance in data set ${baseName}, so its standard deviation is ${scale} times as large.`
          : kind === "outer"
            ? `The outer distances are larger in data set ${otherName} and the others are the same, so data set ${otherName} has the larger standard deviation.`
            : `The smallest and largest values match, so the range does not decide it. More of data set ${otherName} sits far from the mean, so it has the larger standard deviation.`,
    ],
  };
}

/** Sample size against margin of error: which survey is surer, and by how
 * much. The margin of a simple random sample varies as 1/√n. */
function marginDraft(r: ReturnType<typeof random>): Draft {
  const form = (
    [
      "larger",
      "larger",
      "equal",
      "new-margin",
      "new-margin",
      "new-size",
    ] as const
  )[r(0, 5)]!;
  const conditions =
    "Two surveys use independent simple random samples from the same large population, the same question and confidence level, and comparable sample proportions.";
  if (form === "larger" || form === "equal") {
    const n = 50 * r(4, 16),
      factor = r(2, 4),
      firstLarger = r(0, 1) === 0;
    const same = form === "equal";
    const a = !same && firstLarger ? n * factor : n,
      b = !same && !firstLarger ? n * factor : n;
    const better = firstLarger ? "A" : "B";
    const smaller = (name: string) =>
      `Survey ${name} generally has a smaller margin of error.`;
    const equal = "The two surveys have about the same margin of error.";
    const result = same ? equal : smaller(better);
    return {
      walkthrough: surveyMargins(n, same ? 1 : factor, firstLarger),
      prompt: `${conditions} Survey A samples ${a} people; survey B samples ${b} people. Which statement is justified?`,
      answer: "",
      hint: `The surveys differ only in how many people they ask: ${a} and ${b}. What does the number of people do to the chance variation of an estimate?`,
      choices: [
        { label: result, correct: true },
        ...[equal, smaller("A"), smaller("B")]
          .filter((label) => label !== result)
          .map((label) => ({
            label,
            feedback: same
              ? `Both surveys ask ${a} people in the same way, so neither has less chance variation.`
              : `Survey ${better} samples ${factor} times as many people. A larger random sample varies less from sample to sample.`,
          })),
        {
          label: `Survey ${better} is guaranteed to have an estimate equal to the population proportion.`,
          feedback:
            "No random sample guarantees an exact estimate. A margin of error says how far off it could reasonably be.",
        },
      ],
      explanation: same
        ? [
            `Each survey asks ${a} people, chosen the same way, about the same question.`,
            "With the same sample size and the same conditions, the estimates vary by chance to about the same degree.",
            "So the margins of error are about the same. The two estimates can still differ, because the samples are different people.",
          ]
        : [
            `Survey ${better} samples ${factor} times as many people: ${Math.max(a, b)} compared with ${Math.min(a, b)}.`,
            "Everything else about the two surveys is alike, so the larger random sample generally gives the smaller margin of error.",
            "That is a statement about chance variation. It does not guarantee a better estimate this time, and it does not repair a biased sample.",
          ],
    };
  }
  const [n, margin] = (
    [
      [100, 10],
      [400, 5],
      [625, 4],
      [2500, 2],
    ] as const
  )[r(0, 3)]!;
  const root = ([2, 4, 5] as const)[r(0, 2)]!,
    times = root * root;
  const points = (v: number) =>
    `${Number(v.toFixed(4))} percentage point${v === 1 ? "" : "s"}`;
  const rule = `The margin of error of a random sample shrinks with the square root of the sample size: to divide the margin by a number $k$, sample $k^2$ times as many people.`;
  if (form === "new-size") {
    return {
      walkthrough: surveyMargins(n, times),
      prompt: `A simple random sample of ${n} people gives a margin of error of about ${points(margin)}. About how many people should a new simple random sample from the same large population have, at the same confidence level, to bring the margin of error down to about ${points(margin / root)}?`,
      answer: "",
      hint: `The margin must go from ${margin} to ${Number((margin / root).toFixed(4))}. The margin shrinks with the square root of the sample size, not with the sample size itself.`,
      choices: [
        { label: `${n * times} people`, correct: true },
        {
          label: `${n * root} people`,
          feedback: `Multiplying the sample by ${root} divides the margin only by $\\sqrt{${root}}$.`,
        },
        {
          label: `${n + times} people`,
          feedback: `Adding ${times} people barely changes a sample of ${n}. The sample has to be multiplied.`,
        },
        {
          label: `${n} people`,
          feedback:
            "The same sample size gives about the same margin of error.",
        },
      ],
      explanation: [
        rule,
        `The margin must be divided by $${margin} \\div ${Number((margin / root).toFixed(4))} = ${root}$.`,
        `So the sample must be $${root}^2 = ${times}$ times as large: $${times} \\times ${n} = ${times * n}$ people.`,
      ],
    };
  }
  const grows = r(0, 2) === 0;
  const [first, second] = grows ? [n * times, n] : [n, n * times];
  const given = grows ? margin / root : margin,
    asked = grows ? margin : margin / root;
  return {
    walkthrough: surveyMargins(n, times, grows),
    prompt: `${conditions} Survey A samples ${first} people and has a margin of error of about ${points(given)}. Survey B samples ${second} people. About what is the margin of error of survey B?`,
    answer: "",
    hint: `Compare the sample sizes ${first} and ${second}: one is ${times} times the other. The margin changes with the square root of that number.`,
    choices: [
      { label: points(asked), correct: true },
      {
        label: points(grows ? given * times : given / times),
        feedback: `This ${grows ? "multiplies" : "divides"} the margin by ${times}. The margin follows the square root of the sample size, so use $\\sqrt{${times}}$.`,
      },
      {
        label: points(grows ? given / root : given * root),
        feedback: `This goes the wrong way. A ${grows ? "smaller" : "larger"} random sample gives a ${grows ? "larger" : "smaller"} margin of error.`,
      },
      {
        label: points(given),
        feedback:
          "The margin of error depends on the sample size, and the two samples are different sizes.",
      },
    ],
    explanation: [
      rule,
      `Survey B samples ${grows ? `$\\frac{1}{${times}}$ as many` : `${times} times as many`} people, and $\\sqrt{${times}} = ${root}$.`,
      `So its margin is ${grows ? "multiplied" : "divided"} by ${root}: $${Number(given.toFixed(4))} ${grows ? "\\times" : "\\div"} ${root} = ${Number(asked.toFixed(4))}$. That is about ${points(asked)}.`,
    ],
  };
}

function draft(
  id: string,
  r: ReturnType<typeof random>,
  axes: SatAxes = {},
): Draft {
  if (id === "sample-mean-estimate") {
    const mean = r(12, 50),
      n = 10 * r(4, 10),
      population = 100 * r(15, 40),
      total = r(0, 1) === 1;
    return {
      prompt: `A simple random sample of ${n} plants from a population of ${population} plants has mean height ${mean} centimeters. What is the sample-based estimate of the ${total ? "sum of all plant heights, in centimeters" : "population mean height, in centimeters"}?`,
      answer: String(total ? mean * population : mean),
      hint: `The sample mean is ${mean} centimeters per plant. ${total ? "Scale that average by the whole population size to estimate the total." : "A random sample's average estimates the average for the population from which it was selected."}`,
      explanation: [
        `Use the sample mean, ${mean} centimeters, to estimate the population mean.`,
        total
          ? `The estimated total is ${mean} × ${population} = ${mean * population} centimeters.`
          : "The population mean estimate is the same sample average, not the sum of the sampled heights.",
        "This is an estimate from a random sample; the true population value may differ.",
      ],
    };
  }
  if (id === "probability-missing-count") {
    const red = r(1, 12),
      blue = r(2, 15);
    // The prompt shows the reduced fraction n/d, so the algebra uses it too.
    const g = gcd(red, red + blue),
      n = red / g,
      d = (red + blue) / g,
      times = (k: number) => (k === 1 ? "" : String(k));
    return {
      prompt: `A bag contains only red and blue counters. It contains ${blue} blue counters. One counter is selected uniformly at random. The probability that it is red is ${rational(red, red + blue)}. How many red counters are in the bag?`,
      answer: String(red),
      hint: `There are ${blue} blue counters. Let $x$ be the red count, so the total is $x+${blue}$. Express the stated red probability as red count divided by total count.`,
      explanation: [
        `The equation is $x/(x+${blue})=${rational(red, red + blue)}$.`,
        `Multiply both sides by ${d} and by the total $x+${blue}$ to clear the fractions: $${d}x=${n === 1 ? `x+${blue}` : `${n}(x+${blue})`}$. Subtract $${times(n)}x$ from both sides: $${times(d - n)}x=${n * blue}$.`,
        `Thus $x=${red}$ red counters. Check: ${red} out of ${red + blue} counters gives the stated probability.`,
      ],
    };
  }
  if (id === "standard-deviation-compare" && wordingSince(2))
    return spreadDraft(r);
  if (id === "sample-size-margin" && wordingSince(2)) return marginDraft(r);
  if (id === "standard-deviation-compare") {
    const mode = r(0, 2),
      shift = r(2, 12),
      scale = r(2, 5),
      center = 5 * r(3, 8),
      spread = r(1, 4);
    const values = [
      center - 2 * spread,
      center - spread,
      center,
      center + spread,
      center + 2 * spread,
    ];
    const other =
      mode === 0
        ? values.map((v) => v + shift)
        : mode === 1
          ? values.map((v) => v * scale)
          : [
              center - 3 * spread,
              center - spread,
              center,
              center + spread,
              center + 3 * spread,
            ];
    const result =
      mode === 0
        ? "The standard deviations are equal."
        : "Data set B has the larger standard deviation.";
    return {
      walkthrough: spreadComparison(values, other),
      prompt: `Data set A is ${values.join(", ")}. Data set B is ${other.join(", ")}. Which statement compares their standard deviations? Standard deviation measures how far values typically lie from their mean.`,
      answer: "",
      hint: `Start with the middle value ${center} in data set A. Compare each set's distances from its own mean, rather than the size of the values.`,
      choices: choices(
        [
          result,
          mode === 0
            ? "Data set B has the larger standard deviation."
            : "The standard deviations are equal.",
          "Data set A has the larger standard deviation.",
          "Standard deviation cannot be compared unless the means are equal.",
        ],
        "Compare distances from each set's own mean; a shift changes the mean but not the spread.",
      ),
      explanation:
        mode === 0
          ? [
              `Every value increases by ${shift}, so the mean also increases by ${shift}.`,
              "Each distance from the mean is unchanged. The standard deviations are equal.",
            ]
          : mode === 1
            ? [
                `Every value is multiplied by ${scale}. The mean, the sum divided by the count, is then multiplied by ${scale} too.`,
                `Every distance from the mean is multiplied by ${scale}. The standard deviation of B is ${scale} times that of A.`,
              ]
            : [
                `Both means equal ${center}.`,
                `The two outer distances increase from ${2 * spread} to ${3 * spread}; the other distances are unchanged.`,
                "The mean of squared distances increases, so its square root, the standard deviation, increases.",
              ],
    };
  }
  if (id === "sample-size-margin") {
    const n = 100 * r(2, 8),
      factor = r(2, 4);
    return {
      walkthrough: surveyMargins(n, factor),
      prompt: `Two surveys use independent simple random samples from the same large population, the same question and confidence level, and comparable sample proportions. Survey A samples ${n} people; survey B samples ${n * factor} people. Which statement is justified?`,
      answer: "",
      hint: `Survey A uses ${n} people. Compare that sample size with survey B while keeping the sampling method and confidence level fixed.`,
      choices: choices(
        [
          "Survey B generally has a smaller margin of error.",
          "Survey A generally has a smaller margin of error.",
          "Both margins of error must be identical.",
          "Survey B is guaranteed to have an estimate equal to the population proportion.",
        ],
        "A larger comparable random sample generally reduces sampling uncertainty, but does not guarantee an exact estimate.",
      ),
      explanation: [
        `Survey B uses ${factor} times as many sampled people.`,
        "With comparable conditions, a larger random sample generally gives a smaller margin of error.",
        "This is a statement about sampling uncertainty, not a guarantee of a more accurate realized estimate or a cure for biased sampling.",
      ],
    };
  }
  if (id === "compound-unit-conversion" && axes.rate === "squared-time") {
    const v = r(2, 20),
      toHours = r(0, 1) === 0;
    return toHours
      ? {
          prompt: `A cart speeds up at ${v} meters per second squared. Given 1 kilometer = 1000 meters and 1 hour = 3600 seconds, what is its acceleration in kilometers per hour squared?`,
          answer: String(v * 12960),
          hint: `Start with ${v} meters per second squared. The time unit is squared, so convert seconds to hours twice, and convert meters to kilometers once.`,
          explanation: [
            `One second is 1/3600 hour, so one second squared is 1/3600 × 1/3600 hour squared. Dividing by seconds squared multiplies by $3600 \\times 3600 = 12960000$ per hour squared.`,
            `${v} meters per second squared is $${v} \\times 12960000 = ${v * 12960000}$ meters per hour squared.`,
            `Divide by 1000 meters per kilometer: $${v * 12960000} \\div 1000 = ${v * 12960}$ kilometers per hour squared.`,
          ],
          fraction: true,
        }
      : {
          prompt: `A train speeds up at ${v * 12960} kilometers per hour squared. Given 1 kilometer = 1000 meters and 1 hour = 3600 seconds, what is its acceleration in meters per second squared?`,
          answer: String(v),
          hint: `Start with ${v * 12960} kilometers per hour squared. Convert kilometers to meters once, and convert hours to seconds twice because the time unit is squared.`,
          explanation: [
            `${v * 12960} kilometers is $${v * 12960} \\times 1000 = ${v * 12960000}$ meters.`,
            `One hour squared is $3600 \\times 3600 = 12960000$ seconds squared.`,
            `$${v * 12960000} \\div 12960000 = ${v}$ meters per second squared.`,
          ],
          fraction: true,
        };
  }
  if (id === "compound-unit-conversion") {
    const mode = r(0, 4),
      v = r(2, 20);
    const cases = [
      {
        prompt: `A vehicle travels at ${v * 18} kilometers per hour. Given 1 kilometer = 1000 meters and 1 hour = 3600 seconds, what is its speed in meters per second?`,
        answer: String(v * 5),
        hint: `Start with ${v * 18} kilometers per hour. Convert the distance to meters and the time to seconds.`,
        explanation: [
          "Convert both units of the rate. Each kilometer is 1000 meters, so multiply the distance by 1000. Each hour is 3600 seconds, so divide by 3600 to find the distance covered in one second.",
          `${v * 18} × 1000 ÷ 3600 = ${v * 5} meters per second.`,
        ],
      },
      {
        prompt: `A panel has area ${v} square meters. Given 1 meter = 100 centimeters, what is its area in square centimeters?`,
        answer: String(v * 10000),
        hint: `One square meter has side lengths of 1 meter each. Convert both lengths using 100 centimeters per meter.`,
        explanation: [
          "A square meter is 100 × 100 = 10000 square centimeters.",
          `Multiply: ${v} × 10000 = ${v * 10000} square centimeters.`,
        ],
      },
      {
        prompt: `A container holds ${v} cubic meters. Given 1 meter = 100 centimeters, what is this volume in cubic centimeters?`,
        answer: String(v * 1000000),
        hint: `A cubic meter has 3 length dimensions. Apply the factor 100 to each dimension.`,
        explanation: [
          "One cubic meter equals 100 × 100 × 100 = 1000000 cubic centimeters.",
          `The volume is ${v} × 1000000 = ${v * 1000000} cubic centimeters.`,
        ],
      },
      {
        prompt: `A material has density ${v} grams per cubic centimeter. Given 1 kilogram = 1000 grams and 1 cubic meter = 1000000 cubic centimeters, what is its density in kilograms per cubic meter?`,
        answer: String(v * 1000),
        hint: `At ${v} grams per cubic centimeter, first find the grams in 1000000 cubic centimeters. Then convert grams to kilograms.`,
        explanation: [
          `A cubic meter has mass ${v} × 1000000 grams.`,
          `Divide by 1000 grams per kilogram: ${v * 1000} kilograms per cubic meter.`,
        ],
      },
      {
        prompt: `A device uses constant power of ${v * 250} watts for 30 minutes. Given 1000 watts = 1 kilowatt and 60 minutes = 1 hour, how many kilowatt-hours of energy does it use?`,
        answer: rational(v, 8),
        hint: `Convert ${v * 250} watts to kilowatts and 30 minutes to hours before multiplying power by time.`,
        explanation: [
          `Power is ${v * 250}/1000 = ${rational(v, 4)} ${v === 4 ? "kilowatt" : "kilowatts"}; time is 30/60 = 1/2 hour.`,
          `Energy is power × time = ${rational(v, 4)} × 1/2 = ${rational(v, 8)} kilowatt-hours.`,
        ],
      },
    ];
    return { ...cases[mode]!, fraction: true };
  }
  if (id === "degree-radian-conversion") {
    const degree = [
        30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330,
      ][r(0, 14)]!,
      reverse = r(0, 1) === 1;
    const q = rational(degree, 180),
      rad = piMultiple(degree, 180),
      labels = reverse
        ? [degree, degree / 2, degree * 2, degree + 1].map(String)
        : [
            rad,
            piMultiple(degree, 360),
            piMultiple(degree, 90),
            String(degree),
          ];
    return {
      prompt: reverse
        ? `An angle measures $${rad}$ radians. What is its measure in degrees?`
        : `An angle measures ${degree} degrees. Which expression gives its measure in radians?`,
      answer: "",
      hint:
        degree === 180
          ? reverse
            ? "The stated radian measure represents half a turn. Express that fraction of a full turn in degrees."
            : "The given 180 degrees is half of a full turn. Express that same fraction of a turn in radians."
          : `A half turn is 180 degrees or $\\pi$ radians. Compare the stated ${reverse ? math(rad) + " radians" : degree + " degrees"} with that half turn.`,
      choices: choices(
        labels.map(math),
        "Use the equivalence between 180 degrees and $\\pi$ radians, keeping the same fraction of a half turn.",
      ),
      explanation: reverse
        ? [
            `Multiply the radian measure by $180/\\pi$.`,
            `$${rad} \\times 180/\\pi = ${degree}$ degrees.`,
          ]
        : [
            "Divide by 180 to count half turns, then multiply by $\\pi$.",
            `$${degree}/180 = ${q}$, so the angle is $${rad}$ radians.`,
          ],
    };
  }
  if (id === "unit-circle-coordinate") {
    const a = [30, 45, 60][r(0, 2)]!,
      quadrant = r(0, 3),
      degree = [a, 180 - a, 180 + a, 360 - a][quadrant]!,
      sin = r(0, 1) === 1;
    // From version 2 a negative value is a minus sign before the fraction, not
    // a negative number on top of it.
    const [half, root2, root3] = wordingSince(2)
      ? ["\\frac{1}{2}", "\\frac{\\sqrt{2}}{2}", "\\frac{\\sqrt{3}}{2}"]
      : ["1/2", "\\sqrt{2}/2", "\\sqrt{3}/2"];
    const base = a === 45 ? root2! : a === (sin ? 30 : 60) ? half! : root3!;
    const negative = sin ? quadrant >= 2 : quadrant === 1 || quadrant === 2;
    const answer = (negative ? "-" : "") + base;
    const other = base === half ? root3! : half!;
    return {
      walkthrough: circleReading((degree * Math.PI) / 180),
      prompt: `On the unit circle centered at the origin, an angle of ${degree} degrees is measured counterclockwise from the positive $x$-axis. What is the ${sin ? "$y$" : "$x$"}-coordinate of its endpoint?`,
      answer: "",
      hint: `The angle ${degree} degrees has reference angle ${a} degrees. Use that acute triangle, then check the sign of the ${sin ? "$y$" : "$x$"}-coordinate in this quadrant.`,
      choices: choices(
        [answer, (negative ? "" : "-") + base, other, "-" + other].map(math),
        "The $x$-coordinate is cosine and the $y$-coordinate is sine; the quadrant determines the sign.",
      ),
      explanation: [
        `The unit circle has radius 1. Its coordinates are $(\\cos\\theta,\\sin\\theta)$.`,
        `The reference angle is ${a} degrees; the corresponding positive ${sin ? "sine" : "cosine"} is $${base}$.`,
        `The endpoint is in quadrant ${quadrant + 1}, where its ${sin ? "$y$" : "$x$"}-coordinate is ${negative ? "negative" : "positive"}. The requested coordinate is $${answer}$.`,
      ],
    };
  }
  if (id === "similar-solid-volume") {
    const k = r(2, 5),
      length = r(2, 7),
      drawnVolume = r(10, 80),
      reverse = r(0, 1) === 1;
    let volume = drawnVolume;
    if (axes["scale-given"] === "surface-areas") {
      // Same similarity model, given by surface areas: area scales by k², volume by k³.
      // The smaller solid has the measures of a box with these edges, so both can
      // be true of one solid. Version 1 drew the area apart from the volume.
      const box = wordingSince(2)
        ? ([r(1, 4), r(2, 5), r(2, 6)] as const)
        : null;
      const area = box
          ? 2 * (box[0] * box[1] + box[1] * box[2] + box[2] * box[0])
          : r(6, 40),
        large = area * k ** 2;
      if (box) volume = box[0] * box[1] * box[2];
      // The answer must not equal a number the problem states (the units differ,
      // so a learner could otherwise copy a given): step the volume until it does not.
      const clash = (v: number) =>
        reverse
          ? [area, v, v * k ** 3].includes(large)
          : [area, v, large].includes(v * k ** 3);
      if (box && clash(volume)) throw new Error("Need three: draw another box");
      while (clash(volume)) volume++;
      return {
        prompt: reverse
          ? `Two solids are similar. The smaller solid has surface area ${area} square centimeters and volume ${volume} cubic centimeters. The larger solid has volume ${volume * k ** 3} cubic centimeters. What is the larger solid's surface area, in square centimeters?`
          : `Two solids are similar. The smaller solid has surface area ${area} square centimeters and volume ${volume} cubic centimeters. The larger solid has surface area ${large} square centimeters. What is the larger solid's volume, in cubic centimeters?`,
        answer: String(reverse ? large : volume * k ** 3),
        hint: reverse
          ? `Compare the volumes ${volume} and ${volume * k ** 3} cubic centimeters. Volume scales with the cube of the length scale factor and surface area with its square: find the length scale factor first.`
          : `Compare the surface areas ${area} and ${large} square centimeters. Surface area scales with the square of the length scale factor and volume with its cube: find the length scale factor first.`,
        explanation: reverse
          ? [
              `The volume ratio is ${volume * k ** 3}/${volume} = ${k ** 3}, so the length scale factor is its cube root, ${k}.`,
              `Surface area scales by ${k}² = ${k ** 2}, so the larger surface area is ${area} × ${k ** 2} = ${large} square centimeters.`,
            ]
          : [
              `The surface-area ratio is ${large}/${area} = ${k ** 2}, so the length scale factor is its square root, ${k}.`,
              `Volume scales by ${k}³ = ${k ** 3}, so the larger volume is ${volume} × ${k ** 3} = ${volume * k ** 3} cubic centimeters.`,
            ],
      };
    }
    return {
      prompt: reverse
        ? `Two solids are similar. The smaller has volume ${volume} cubic centimeters and a corresponding edge of ${length} cm. The larger has volume ${volume * k ** 3} cubic centimeters. How long is the corresponding edge of the larger solid, in centimeters?`
        : `Two solids are similar. Corresponding edges measure ${length} cm and ${length * k} cm. The smaller solid has volume ${volume} cubic centimeters. What is the larger solid's volume, in cubic centimeters?`,
      answer: String(reverse ? length * k : volume * k ** 3),
      hint: `Compare the ${reverse ? volume + " and " + volume * k ** 3 + " cubic-centimeter volumes" : length + " and " + length * k + " centimeter edges"}. A length scale factor acts in all 3 dimensions of volume.`,
      explanation: reverse
        ? [
            `The volume ratio is ${volume * k ** 3}/${volume} = ${k ** 3}.`,
            `The edge ratio is its cube root, ${k}. The edge is ${length} × ${k} = ${length * k} cm.`,
          ]
        : [
            `The length scale factor is ${length * k}/${length} = ${k}.`,
            `Volume scales by ${k}³ = ${k ** 3}, so the larger volume is ${volume} × ${k ** 3} = ${volume * k ** 3} cubic centimeters.`,
          ],
    };
  }
  if (id === "nonlinear-formula-isolate") {
    const task = axes.task ?? "squared";
    if (task !== "squared") return literalIsolate(r, task);
    const variant = r(0, 2);
    const cases = [
      {
        prompt:
          "A circle has area $A=\\pi r^2$, where $A>0$ and $r>0$. Which expression gives its radius?",
        labels: ["\\sqrt{A/\\pi}", "A/\\pi", "\\sqrt{\\pi A}", "A/(2\\pi)"],
        hint: "In $A=\\pi r^2$, first divide both sides by the positive constant $\\pi$ to isolate the square.",
        steps: [
          "Dividing by $\\pi$ gives $r^2=A/\\pi$.",
          "Since $r>0$, take the positive square root: $r=\\sqrt{A/\\pi}$.",
        ],
      },
      {
        prompt:
          "A cylinder has volume $V=\\pi r^2h$, where $V>0$, $h>0$, and $r>0$. Which expression gives its radius?",
        labels: [
          "\\sqrt{V/(\\pi h)}",
          "V/(\\pi h)",
          "\\sqrt{Vh/\\pi}",
          "\\sqrt{V/\\pi}/h",
        ],
        hint: "In $V=\\pi r^2h$, divide by the positive product $\\pi h$ before undoing the square.",
        steps: [
          "Divide by $\\pi h$: $r^2=V/(\\pi h)$.",
          "The radius is positive, so $r=\\sqrt{V/(\\pi h)}$.",
        ],
      },
      {
        prompt:
          "Kinetic energy is $E=mv^2/2$, where $E>0$, mass $m>0$, and speed $v>0$. Which expression gives the speed?",
        labels: ["\\sqrt{2E/m}", "2E/m", "\\sqrt{E/(2m)}", "\\sqrt{2Em}"],
        hint: "In $E=mv^2/2$, first multiply by 2. Then divide by the positive mass $m$ to isolate the squared speed.",
        steps: [
          "Multiply by 2 and divide by $m$: $v^2=2E/m$.",
          "Speed is positive, so $v=\\sqrt{2E/m}$.",
        ],
      },
    ];
    const c = cases[variant]!;
    return {
      prompt: c.prompt,
      answer: "",
      hint: c.hint,
      explanation: c.steps,
      choices: choices(
        c.labels.map(math),
        "Isolate the squared quantity first, then choose the positive square root required by the stated domain.",
      ),
    };
  }
  if (id === "quadratic-context-model") {
    const mode = r(0, 4),
      b = 2 * r(5, 15),
      a = r(1, 4),
      end = 2 * r(3, 8);
    if (mode === 0)
      return {
        prompt: `A rectangle has perimeter ${2 * b} meters. Its width is $x$ meters. Which expression gives its area in square meters?`,
        answer: "",
        hint: `Half the perimeter ${2 * b} meters equals the length plus the width. Express the other side using $x$ before multiplying.`,
        choices: choices(
          [`x(${b}-x)`, `x(${2 * b}-x)`, `2x(${b}-x)`, `x(${b}+x)`].map(math),
          "The sum of one length and one width is half the perimeter; area is their product.",
        ),
        explanation: [
          `One length plus one width equals ${b} meters, so the length is $${b}-x$.`,
          `Area equals width times length: $A=x(${b}-x)$, with $0<x<${b}$.`,
        ],
      };
    if (mode === 1)
      return {
        prompt: `A ball's height in meters after $t$ seconds is $h(t)=${a}t(${end}-t)$ for $0\\le t\\le ${end}$. What is its maximum height, in meters?`,
        answer: "",
        hint: `The height is zero at $t=0$ and $t=${end}$. The maximum lies halfway between these two times because the parabola is symmetric.`,
        choices: choices(
          [a * (end / 2) ** 2, a * end, a * end ** 2, end / 2].filter(
            (v, i, arr) => arr.indexOf(v) === i,
          ).length === 4
            ? [a * (end / 2) ** 2, a * end, a * end ** 2, end / 2].map((v) =>
                math(String(v)),
              )
            : [
                a * (end / 2) ** 2,
                a * (end / 2) ** 2 + 1,
                a * (end / 2) ** 2 - 1,
                a * (end / 2) ** 2 + end,
              ].map((v) => math(String(v))),
          "Find the vertex time, then evaluate the height; the time and height are different quantities.",
        ),
        explanation: [
          `The zeros are 0 and ${end}, so the maximum occurs at $t=${end / 2}$.`,
          `Substitute: $h(${end / 2})=${a}(${end / 2})(${end / 2})=${a * (end / 2) ** 2}$ meters.`,
        ],
      };
    if (mode === 3)
      return {
        prompt: `A ball's height in meters at time $t$ seconds is $h(t)=${a}(${end}-t)(t+${b})$ for $t\\ge0$. After how many seconds does it first reach the ground?`,
        answer: "",
        hint: `Ground level means height 0. For $h(t)=${a}(${end}-t)(t+${b})$, set each variable factor equal to zero and keep a nonnegative time.`,
        choices: choices(
          [end, -b, end / 2, end + 1].map((v) => math(String(v))),
          "Use a zero of the height model, then apply the nonnegative time domain.",
        ),
        explanation: [
          `Ground level requires $h(t)=0$, so $${end}-t=0$ or $t+${b}=0$.`,
          `The candidate times are ${end} and ${-b}. Only ${end} is nonnegative, so the ball reaches the ground after ${end} seconds.`,
        ],
      };
    if (mode === 4)
      return {
        prompt: `A ball's height in meters at time $t$ seconds is $h(t)=${a}(${end}-t)(t+${b})$ for $t\\ge0$. What is its initial height, in meters?`,
        answer: "",
        hint: `Initial height means the height at time 0. Substitute 0 into $${a}(${end}-t)(t+${b})$ before multiplying.`,
        choices: choices(
          [a * end * b, end, 0, a * end * b + 1].map((v) => math(String(v))),
          "Evaluate the output at time zero; an intercept time is a different quantity.",
        ),
        explanation: [
          `At $t=0$, $h(0)=${a}(${end})(${b})=${a * end * b}$.`,
          `The model's initial height is ${a * end * b} meters.`,
        ],
      };
    return {
      prompt: `A rectangle is $x$ meters wide and $x+${a}$ meters long. Its area is ${end * (end + a)} square meters. What is its width, in meters?`,
      answer: "",
      hint: `Multiply the two side lengths $x$ and $x+${a}$ to obtain the stated area ${end * (end + a)}. A side length must be positive.`,
      choices: choices(
        [end, end + a, -end - a, -end].map((v) => math(String(v))),
        "Solve the area equation, then reject a negative length.",
      ),
      explanation: [
        `The equation is $x(x+${a})=${end * (end + a)}$.`,
        `Rearrange and factor: $(x-${end})(x+${end + a})=0$.`,
        `The candidates are ${end} and ${-end - a}. Only ${end} is a positive width.`,
      ],
    };
  }
  if (id === "exponential-time-scale") {
    const a = 10 * r(2, 20),
      period = r(2, 6),
      factor = r(0, 1) ? 2 : r(2, 5),
      decay = r(0, 1) === 1;
    const f = decay ? `1/${factor}` : String(factor);
    const form = r(0, 1);
    if (axes["number-domain"] === "decimal-periods") {
      // The period is a decimal number of years, so the yearly factor is a
      // decimal found with a calculator and rounded to four places.
      const value = decay ? 1 / factor : factor;
      const periods = [1.5, 2.5, 3.2, 4.5, 5.7, 8.1, 12.4];
      const h = periods[r(0, periods.length - 1)]!;
      const yearly = value ** (1 / h);
      const labels = [
        yearly,
        1 / yearly,
        value / h,
        value ** (1 / Math.round(h)),
      ].map(fourPlaces);
      if (
        new Set(labels).size !== labels.length ||
        labels.some((l, i) => i && Math.abs(Number(l) - yearly) < 5e-4) ||
        Math.abs(yearly * 1e4 - Math.round(yearly * 1e4)) > 0.45
      )
        throw new Error("Need three distinct decimal factors");
      return {
        prompt: `A population is modeled by $P(t)=${a}(${f})^{t/${h}}$, where $t$ is in years. Which expression is an equivalent model with one factor per year? Each choice rounds the yearly factor to four decimal places.`,
        answer: "",
        hint: `Write the exponent $t/${h}$ as $\\frac{1}{${h}}\\,t$, so the yearly factor is ${f} raised to the power $1/${h}$. Evaluate that power on a calculator.`,
        choices: choices(
          labels.map((l) => math(`P(t)=${a}\\left(${l}\\right)^t`)),
          "The yearly factor is the base raised to $1/h$ with $h$ as given, not rounded: it is not the reciprocal, the base divided by $h$, or the base to a rounded root.",
        ),
        explanation: [
          `For a positive base, $b^{t/${h}}=\\left(b^{1/${h}}\\right)^t$.`,
          `The yearly factor is $${decay ? `\\left(\\frac{1}{${factor}}\\right)` : factor}^{1/${h}}\\approx ${labels[0]}$.`,
          `So $P(t)\\approx ${a}\\left(${labels[0]}\\right)^t$; the initial value stays ${a}.`,
        ],
      };
    }
    if (form === 1)
      return {
        prompt: `A population is modeled by $P(t)=${a}(${f})^{t/${period}}$, where $t$ is in years. Which expression is an equivalent model?`,
        answer: "",
        hint: `The exponent $t/${period}$ means $t$ times $1/${period}$. Use the power-of-a-power rule to write one factor for each year.`,
        choices: choices(
          [
            `P(t)=${a}\\left(\\left(${f}\\right)^{1/${period}}\\right)^t`,
            `P(t)=${a}(${f})^t`,
            `P(t)=${a}(${f})^{${period}t}`,
            `P(t)=${a}+(${f})^{t/${period}}`,
          ].map(math),
          "Use the positive annual factor whose power over the full interval equals the stated factor.",
        ),
        explanation: [
          `For a positive base, $b^{uv}=(b^u)^v$.`,
          `Write $t/${period}=\\frac{1}{${period}}t$, so $P(t)=${a}\\left(\\left(${f}\\right)^{1/${period}}\\right)^t$.`,
          `The initial value stays ${a}; the per-year factor is the positive root of ${f} with index ${period}.`,
        ],
      };
    return {
      prompt: `A population is modeled by $P(t)=${a}(${f})^{t/${period}}$, where $t$ is in years. Which statement describes the model?`,
      answer: "",
      hint: `Compare $P(t+${period})$ with $P(t)$. Increasing $t$ by ${period} adds 1 to the exponent.`,
      choices: choices(
        [
          `Every ${period} years, the population is multiplied by ${f}.`,
          `Every year, the population is multiplied by ${f}.`,
          `Every ${period} years, the population changes by ${factor} individuals.`,
          `The initial population is ${a * factor}.`,
        ],
        "The denominator of the exponent defines the time interval for one multiplication by the base.",
      ),
      explanation: [
        `At $t=0$, the population is $${a}$.`,
        `Since $(t+${period})/${period}=t/${period}+1$, $P(t+${period})=${decay ? `\\frac{1}{${factor}}` : f}P(t)$.`,
        `An equivalent annual form is $P(t)=${a}\\left(\\left(${f}\\right)^{1/${period}}\\right)^t$. The annual factor is the positive root of ${f} with index ${period}.`,
      ],
    };
  }
  if (id === "symbolic-rational-exponent") {
    const n = r(2, 5),
      m = r(1, n - 1),
      mode = r(0, 1),
      radicalTex = (index: number, power: number) =>
        `\\sqrt${index === 2 ? "" : `[${index}]`}{${power === 1 ? "x" : `x^{${power}}`}}`,
      expression = mode === 0 ? radicalTex(n, m) : `1/${radicalTex(n, m)}`,
      exponent = rational(mode === 0 ? m : -m, n);
    if (axes.direction === "power-to-radical") {
      // The exponent is given; the equivalent radical may use a scaled index and power.
      const g = gcd(m, n),
        lo = m / g,
        hi = n / g,
        s = 2 + (r(0, 1) as number);
      const radical = (index: number, power: number) =>
        `\\sqrt${index === 2 ? "" : `[${index}]`}{${power === 1 ? "x" : `x^{${power}}`}}`;
      return {
        prompt: `For $x>0$, which expression is equivalent to $x^{${rational(lo, hi)}}$?`,
        answer: "",
        hint: `In $x^{${rational(lo, hi)}}$ the denominator ${hi} is the root index and the numerator ${lo} is the power. Write it as a radical first, then look for a choice that multiplies the index and the power by the same number.`,
        choices: choices(
          [
            radical(hi * s, lo * s),
            radical(lo * s, hi * s),
            radical(hi * s, lo),
            radical(hi, lo * s),
          ].map(math),
          "A radical $\\sqrt[b]{x^{a}}$ equals $x^{a/b}$: the index is the denominator and the power is the numerator.",
        ),
        explanation: [
          `The exponent ${lo}/${hi} puts ${lo} on top and ${hi} below, so $x^{${rational(lo, hi)}}=${radical(hi, lo)}$.`,
          `Multiplying the index and the power by ${s} keeps the exponent ${lo * s}/${hi * s} = ${lo}/${hi}.`,
          `So $x^{${rational(lo, hi)}}=${radical(hi * s, lo * s)}$.`,
        ],
      };
    }
    return {
      prompt: `For $x>0$, which expression is equivalent to $${expression}$?`,
      answer: "",
      hint: `The root index ${n} divides the exponent ${m}. ${mode === 1 ? "A reciprocal reverses the exponent's sign." : "Keep the power and the root as separate operations."}`,
      choices: choices(
        [
          `x^{${exponent}}`,
          `x^{${rational(n, m)}}`,
          `x^{${m + n}}`,
          mode === 0 ? `x^{${rational(-m, n)}}` : `x^{${rational(m, n)}}`,
        ].map(math),
        "For a positive base, an nth root is a power of 1/n; a reciprocal negates the exponent.",
      ),
      explanation: [
        `For $x>0$, $${radicalTex(n, m)}=x^{${rational(m, n)}}$.`,
        mode === 0
          ? `The equivalent expression is $x^{${exponent}}$.`
          : `Taking the reciprocal gives $x^{${exponent}}$.`,
      ],
    };
  }
  if (id === "rational-expression-operation") {
    const task = axes.task ?? "combine";
    if (task === "divide") {
      const squares = r(0, 2) === 0;
      const pool = squares
        ? [-4, -3, -2, -1, 1, 2, 3, 4]
        : [-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6];
      let a = 0,
        b = 0,
        c = 0,
        model = rationalDivideModel(2, -3, 1, false);
      for (let attempt = 0; attempt < 40; attempt++) {
        const bag = [...pool];
        const take = () => bag.splice(r(0, bag.length - 1), 1)[0]!;
        a = take();
        b = take();
        c = take();
        if (squares && (a + b === 0 || a + c === 0)) continue;
        model = rationalDivideModel(a, b, c, squares);
        if (new Set([model.correct, ...model.distractors]).size === 4) break;
      }
      const safe = [0, 1, -4, 4, 5, -5, 6].find(
        (x) =>
          x + b !== 0 &&
          x + c !== 0 &&
          (squares ? x !== a : x + a !== 0) &&
          (squares ? x - a !== 0 : x + a !== 0),
      );
      if (safe === undefined) throw new Error("Need a safe check value");
      const top = squares ? safe * safe - a * a : safe + a;
      const bot = safe + b;
      const divTop = squares ? safe - a : safe + a;
      const divBot = safe + c;
      const simpleTop = squares ? (safe + a) * (safe + c) : safe + c;
      const simpleBot = safe + b;
      // (top/bot) / (divTop/divBot) = simpleTop/simpleBot
      if (top * divBot * simpleBot !== divTop * bot * simpleTop)
        throw new Error("Division identity failed");
      if (new Set([model.correct, ...model.distractors]).size !== 4)
        throw new Error("Need three distinct division choices");
      return {
        prompt: model.prompt,
        answer: "",
        hint: `The division uses ${b} and ${c} in the denominators. A divisor has to be a nonzero expression, so keep every input that makes its numerator 0. Then multiply by the reciprocal and cancel.`,
        choices: choices(
          [model.correct, ...model.distractors],
          "Dividing by a fraction multiplies by its reciprocal. Canceling a factor does not remove the input that made that factor 0.",
        ),
        explanation: [
          `The divisor must be nonzero, and neither denominator may be 0. Those inputs are excluded even after a factor cancels.`,
          squares
            ? `Multiply by the reciprocal, then cancel $${wordingSince(3) ? lin(-a) : `x-${a > 0 ? a : `(${a})`}`}$ from the difference of squares. The hole stays.`
            : `Multiply by the reciprocal of the divisor, then cancel the shared factor $${lin(a)}$. The hole at that factor stays.`,
          `The quotient is ${model.correct.split(",")[0]}. Check it at $x=${safe}$.`,
        ],
      };
    }
    if (
      task === "twin-value" ||
      task === "letter-result" ||
      task === "closure-statement"
    ) {
      const ops = ["+", "−", "×", "÷"] as const;
      for (let attempt = 0; attempt < 50; attempt++) {
        const op = pickOps();
        function pickOps() {
          return ops[r(0, 3)]!;
        }
        const k = r(2, 9),
          s = r(1, 6),
          n = r(2, 7);
        const twin = closureNumbers(op, k, s, n);
        if (twin[1] === 1) continue;
        const values = [
          twin,
          closureAt(op, k, s, n, 0),
          closureAt(op, k, s, n, 1),
          closureAt(op, k, s, n, 2),
        ];
        if (
          values.some((v, i) =>
            values.slice(i + 1).some((w) => sameFraction(v, w)),
          )
        )
          continue;
        const exprs = closureExprs(op, k, s);
        if (new Set([exprs.simplified, ...exprs.wrong]).size !== 4) continue;
        const letterAt = closureNumbers(op, k, s, n);
        if (!sameFraction(letterAt, twin))
          throw new Error("The letter result does not match the numeric twin");
        const twinTex =
          twin[1] === 1 ? String(twin[0]) : `\\frac{${twin[0]}}{${twin[1]}}`;
        const numeric =
          op === "+"
            ? `\\frac{${k}}{${n}}+\\frac{${k}}{${n + s}}`
            : op === "−"
              ? `\\frac{${k}}{${n}}-\\frac{${k}}{${n + s}}`
              : op === "×"
                ? `\\frac{${k}}{${n}}\\cdot\\frac{${n + s}}{${k}}`
                : `\\frac{${n}}{${n + s}}\\div\\frac{${n}}{${k}}`;
        if (task === "twin-value")
          return {
            prompt: `Which number equals $${numeric}$?`,
            answer: "",
            hint: `Use ${n} and ${n + s} as the denominators. ${op === "×" || op === "÷" ? "Multiply by the reciprocal when you see division, and cancel a common factor." : "Add or subtract only after both fractions share the product of the denominators."}`,
            choices: choices(
              [
                twinTex,
                ...exprs.wrong.map((_, i) => {
                  const v = closureAt(op, k, s, n, i as 0 | 1 | 2);
                  return v[0] === 0
                    ? `\\frac{0}{${n + (n + s)}}`
                    : `\\frac{${v[0]}}{${v[1]}}`;
                }),
              ].map((s) => math(s.startsWith("\\") ? s : s)),
              "Combine the fractions the way you would combine number fractions. Do not add the denominators.",
            ),
            explanation: [
              `Substitute the same denominators the letter problem uses: $${numeric}$.`,
              `The value in lowest terms is $${twinTex}$.`,
              `At this input the letter result agrees, which is the closure check for this draw.`,
            ],
          };
        if (task === "letter-result")
          return {
            prompt: `Which expression equals $${exprs.letter}$ for all allowed $x$?`,
            answer: "",
            hint: `The denominators are $x$ and $x+${s}$. ${op === "÷" ? "Multiply by the reciprocal of the divisor, then cancel." : op === "×" ? "Multiply the numerators and the denominators, then cancel the common factor." : "Use their product as the common denominator before combining the numerators."}`,
            choices: choices(
              [exprs.simplified, ...exprs.wrong].map(math),
              "Combine like number fractions. Canceling a factor does not change the excluded inputs.",
            ),
            explanation: [
              wordingSince(3)
                ? `Work it the way you would work the number fractions $${numeric}$, which is the case $x=${n}$.`
                : `Work the letters the same way as the numbers $${numeric}$.`,
              `The combined expression is $${exprs.simplified}$.`,
              wordingSince(3)
                ? `Check at $x=${n}$: both sides equal $${twinTex}$.`
                : `At $x=${n}$ it equals $${twinTex}$, the same value as the numeric twin.`,
            ],
          };
        if (
          CLOSURE_TRUE.length > 120 ||
          CLOSURE_WRONG.some((line) => line.length > 120)
        )
          throw new Error("Closure statement exceeds 120 characters");
        return {
          prompt: `You simplified $${numeric}$ to $${twinTex}$ and $${exprs.letter}$ to $${exprs.simplified}$. Both results are a polynomial over a polynomial. Which statement is true for every pair of rational expressions $P$ and $Q$?`,
          answer: "",
          hint: `You simplified $${numeric}$ and the letter form $${exprs.letter}$. A rational expression is one polynomial divided by another. The operation that can fail is division, and only when the divisor is the zero expression.`,
          choices: choices(
            [CLOSURE_TRUE, ...CLOSURE_WRONG],
            "Rational expressions stay rational under the four operations, with one exception: you cannot divide by the zero expression.",
          ),
          explanation: [
            ...(wordingSince(3)
              ? [
                  `The number result is $${twinTex}$ and the letter result is $${exprs.simplified}$. Each is a polynomial over a polynomial.`,
                  `Check at $x=${n}$: the letter result also equals $${twinTex}$.`,
                ]
              : [
                  `The numeric twin is $${twinTex}$ and the letter result is $${exprs.simplified}$. Each is a polynomial over a polynomial.`,
                  `At $x=${n}$ the letter result equals the numeric twin.`,
                ]),
            `That is true for addition, subtraction and multiplication of any two rational expressions.`,
            `Division stays in the system only when the divisor is not the zero expression, for numbers and for letters.`,
            `$x+2=\\frac{x+2}{1}$, so a polynomial is still a rational expression.`,
          ],
        };
      }
      throw new Error("Need three distinct closure choices");
    }
    const a = r(2, 7),
      b = r(2, 7),
      c = r(1, 6),
      mode = r(0, 2);
    const expression =
      mode === 0
        ? `\\frac{${a}}{x}+\\frac{${b}}{x+${c}}`
        : mode === 1
          ? `\\frac{${a}}{x}-\\frac{${b}}{x+${c}}`
          : `\\frac{x+${c}}{x}\\cdot\\frac{${a}}{x+${c}}`;
    const slope = mode === 0 ? a + b : a - b;
    // Before version 3 a difference could read "1x+30", "-1x+4" or "0x+12".
    const numerator = !wordingSince(3)
      ? `${slope}x+${a * c}`
      : slope === 0
        ? `${a * c}`
        : `${times(slope, "x")}+${a * c}`;
    const result =
      mode === 2 ? `\\frac{${a}}{x}` : `\\frac{${numerator}}{x(x+${c})}`;
    return {
      prompt: `Which expression equals $${expression}$ for all allowed inputs? Retain the restrictions $x\\ne0$ and $x\\ne-${c}$.`,
      answer: "",
      hint: `The denominators contain $x$ and $x+${c}$. ${mode === 2 ? "Multiply numerators and denominators before cancelling a common factor." : "Use their product as a common denominator before combining numerators."}`,
      choices: choices(
        [
          result,
          mode === 2 ? `\\frac{${a}}{x+${c}}` : `\\frac{${numerator}}{2x+${c}}`,
          mode === 2 ? `\\frac{${a}}{x^2}` : `\\frac{${numerator}}{x}`,
          mode === 2 ? String(a) : `-\\frac{${numerator}}{x(x+${c})}`,
        ].map(math),
        "Add or subtract numerators only after expressing both terms over a common denominator; never cancel terms in a sum.",
      ),
      explanation:
        mode === 2
          ? [
              `The product is $\\frac{${a}(x+${c})}{x(x+${c})}$.`,
              `Cancel the nonzero factor $x+${c}$ to get $${result}$.`,
              `The original restrictions $x\\ne0,-${c}$ still apply.`,
            ]
          : [
              `The common denominator is $x(x+${c})$.`,
              `The numerator is $${a}(x+${c})${mode === 0 ? "+" : "-"}${b}x=${numerator}$.`,
              `The result is $${result}$ with $x\\ne0,-${c}$.`,
            ],
    };
  }
  if (id === "nonlinear-data-model") {
    const mode = r(0, 2),
      exponential = mode === 1,
      linear = mode === 2,
      a = r(2, 5),
      b = r(2, 3);
    const xs = [0, 1, 2, 3],
      y = xs.map((x) =>
        exponential ? a * b ** x : linear ? a * x + b : a * x * x + b,
      ),
      ys = y.map((v, i) => v + [1, -1, 1, -1][i]!);
    const labels = exponential
      ? [`${a}(${b})^x`, `${a}x^2+${b}`, `${a * b}x+${a}`, `${a * b ** 3}`]
      : [`${a}x^2+${b}`, `${a}(${b})^x`, `${a}x+${b}`, `${a * 9 + b}`];
    // Occasionally a competing model fits better; calculate exact least-squares
    // comparison rather than assuming the model used to generate data wins.
    const funcs = exponential
      ? [
          (x: number) => a * b ** x,
          (x: number) => a * x * x + b,
          (x: number) => a * b * x + a,
          (_x: number) => a * b ** 3,
        ]
      : [
          (x: number) => a * x * x + b,
          (x: number) => a * b ** x,
          (x: number) => a * x + b,
          (_x: number) => a * 9 + b,
        ];
    const errors = funcs.map((fn) =>
      xs.reduce((sum, x, i) => sum + (ys[i]! - fn(x)) ** 2, 0),
    );
    const sorted = errors.map((e, i) => ({ e, i })).sort((l, r) => l.e - r.e);
    if (sorted[0]!.e === sorted[1]!.e) throw new Error("Ambiguous model fit");
    const best = sorted[0]!.i;
    const visual = scene(
      dataGraph(
        { start: 0, end: 4, step: 1, label: "Time (days)" },
        {
          start: 0,
          end: Math.ceil((Math.max(...ys) + 5) / 10) * 10,
          step: 10,
          label: "Measured amount",
        },
      )
        .point(0, ys[0]!)
        .point(1, ys[1]!)
        .point(2, ys[2]!)
        .point(3, ys[3]!),
    ).build({
      title: "Observed growth",
      note: `Observed input-output pairs: ${xs.map((x, i) => `(${x}, ${ys[i]})`).join(", ")}.`,
      width: 360,
      maxHeight: 260,
    });
    return {
      prompt: `Observed (day, amount) pairs: $${xs.map((x, i) => `(${x},${ys[i]})`).join(", ")}$. A residual is observed minus predicted amount. Which model gives the smallest sum of squared residuals?`,
      figure: { kind: "scene", scene: visual },
      answer: "",
      hint: `At time 3, the observed amount is ${ys[3]}. For each model, subtract its predicted amount from the observed amount, square the difference, and add over all 4 observations.`,
      choices: choices(
        [labels[best]!, ...labels.filter((_, i) => i !== best)].map((s) =>
          math(`y=${s}`),
        ),
        "Compare all four squared residual totals; the closest fit need not pass through every observed point.",
      ),
      explanation: labels
        .map((label, i) => {
          const predicted = xs.map((x) => funcs[i]!(x));
          const residuals = predicted.map((p, j) => ys[j]! - p);
          return `For $y=${label}$, the predicted amounts are $${predicted.join(", ")}$. The residuals are $${residuals.join(", ")}$, and their squares add to $${residuals.map((e) => (e < 0 ? `(${e})^2` : `${e}^2`)).join("+")}=${errors[i]}$.`;
        })
        .concat(
          `The smallest total is ${errors[best]}, so choose $y=${labels[best]}$. This is a fit to these observations, not proof of a causal law.`,
        ),
    };
  }
  if (id === "quadratic-parameter-root") {
    const magnitude = r(1, 5),
      root = r(1, 9) * (r(0, 1) ? 1 : -1),
      negative = axes["leading-sign"] === "negative",
      a = negative ? -magnitude : magnitude,
      b = -2 * a * root,
      c = a * root * root;
    // Version 1 printed a leading 1: "1x^2".
    const plus = a === 1 && wordingSince(2) ? "" : `${a}`;
    const lead = negative ? `-${magnitude === 1 ? "" : magnitude}` : plus;
    return {
      prompt: `For which value of $c$ does $${lead}x^2${b < 0 ? "-" : "+"}${Math.abs(b)}x+c=0$ have exactly one distinct real solution?`,
      answer: String(c),
      hint: negative
        ? `The leading coefficient $a$ is negative, with $|a|=${magnitude}$, and the linear coefficient has $|b|=${Math.abs(b)}$. Exactly one distinct real root requires the discriminant $b^2-4ac$ to be zero.`
        : `The leading coefficient is ${a} and the linear coefficient is ${b}. Exactly one distinct real root requires the discriminant $b^2-4ac$ to be zero.`,
      explanation: [
        `Set the discriminant equal to zero: $${b < 0 ? `(${b})` : b}^2-${negative ? `(${4 * a})` : 4 * a}c=0$.`,
        `Thus $c=\\frac{${b * b}}{${negative ? `(${4 * a})` : 4 * a}}=${c}$.`,
        `Check: the equation becomes $${lead}(x${root < 0 ? "+" : "-"}${Math.abs(root)})^2=0$, with the single distinct real root $x=${root}$.`,
      ],
    };
  }
  if (id === "rational-function-representation") {
    const a = r(2, 9),
      h = r(1, 4),
      k = r(1, 5),
      input = h + r(1, 4),
      output = rational(a + k * (input - h), input - h),
      reverse = r(0, 1) === 1;
    const xs = [h - 2, h - 1, h + 1, h + 2],
      outputs = xs.map((x) =>
        rational((a + k * (x - h)) * Math.sign(x - h), Math.abs(x - h)),
      );
    const tableVisual = scene(
      table({
        columns: ["Input", "Output"],
        rows: xs.map((x, i) => ({
          label: `Row ${i + 1}`,
          cells: [x, outputs[i]!],
        })),
      }),
    ).build({
      title: "Rational function values",
      note: "The table shows four input-output pairs. The excluded input is not included.",
      width: 360,
      maxHeight: 240,
    });
    const useGraph = !reverse && r(0, 1) === 1;
    const graphVisual = useGraph
      ? scene(
          graph({
            x: [h - 4, h + 4],
            y: [k - a - 2, k + a + 2],
            grid: 1,
            tick: 2,
            aspect: 1,
          })
            .curve(f.rational([k, a - k * h], [1, -h]), { label: false })
            .point(h - 1, k - a)
            .point(h + 1, k + a),
        ).build({
          title: "A rational function",
          note: `Marked input-output pairs include (${h - 1}, ${k - a}) and (${h + 1}, ${k + a}). The graph has no point at input ${h}.`,
          width: 360,
          maxHeight: 260,
        })
      : tableVisual;
    return {
      prompt: reverse
        ? `The function is $f(x)=\\frac{${a}}{x-${h}}+${k}$, with $x\\ne${h}$. For which input is $f(x)=${output}$?`
        : useGraph
          ? `Which rule matches the graphed function and its marked points?`
          : `The table shows values of one of these functions. Which rule matches every row?`,
      figure: { kind: "scene", scene: graphVisual },
      answer: "",
      hint: reverse
        ? `Subtract ${k} from the output ${output} before solving for the denominator $x-${h}$.`
        : `Use the ${useGraph ? "marked point" : "row"} with input ${useGraph ? h - 1 : xs[0]} to test the denominator and vertical shift in each proposed rule.`,
      choices: choices(
        reverse
          ? [input, h, h + input, -input].map((v) => math(String(v)))
          : [
              `f(x)=\\frac{${a}}{x-${h}}+${k}`,
              `f(x)=\\frac{${a}}{x+${h}}+${k}`,
              `f(x)=\\frac{${a}}{x-${h}}-${k}`,
              `f(x)=${a}(x-${h})+${k}`,
            ].map(math),
        "Substitute into the full expression and retain its excluded input.",
      ),
      explanation: reverse
        ? [
            `Subtract ${k}: $\\frac{${a}}{x-${h}}=${rational(a, input - h)}$.`,
            `Thus $x-${h}=${input - h}$ and $x=${input}$.`,
            `This input is allowed because ${input} differs from ${h}; substitution recovers the stated output.`,
          ]
        : useGraph
          ? [
              `The marked points are $(${h - 1},${k - a})$ and $(${h + 1},${k + a})$. Both match $f(x)=\\frac{${a}}{x-${h}}+${k}$.`,
              `The two curved branches rule out the linear candidate, even though it passes through both marked points. The graph has no point at $x=${h}$, where the denominator is zero.`,
            ]
          : [
              `For $f(x)=\\frac{${a}}{x-${h}}+${k}$, substituting ${xs.join(", ")} gives ${outputs.join(", ")}.`,
              `Every row matches. The denominator excludes $x=${h}$, even though that input is absent from the table.`,
            ],
    };
  }
  throw new Error("Unknown SAT completion family");
}
export function generateSatCompletionProblem(
  id: string,
  seed: string,
): GeneratedProblem {
  const meta = satCompletionTemplates.find((t) => t.id === id);
  if (!meta) throw new Error("Unknown SAT completion family");
  if (typeof seed !== "string" || seed.length < 1 || seed.length > 128)
    throw new Error("Seed must contain 1–128 characters");
  const build = (axes: SatAxes) => {
    const r = random(id, seed);
    for (let attempt = 0; attempt < 80; attempt++) {
      try {
        const d = draft(id, r, axes);
        return assemble(meta, seed, r, {
          ...d,
          explanation: [...(OPENERS[id] ?? []), ...d.explanation],
        });
      } catch (error) {
        if (!(error instanceof Error && error.message.startsWith("Need three")))
          throw error;
      }
    }
    throw new Error("Could not generate a valid problem");
  };
  const axes = (
    { ...satCompletionAxes, ...satCompletionExtraAxes } as Record<
      string,
      Record<string, ReturnType<typeof defineAxis>>
    >
  )[id];
  const problem = axes
    ? generateWithAxes(id, seed, axes, (values: AxisValues<typeof axes>) =>
        build(values),
      )
    : build({});
  if (
    id !== "rational-expression-operation" &&
    id !== "nonlinear-formula-isolate"
  )
    return problem;
  const task = problem.variant?.axes?.task;
  const legacyTask = id === "nonlinear-formula-isolate" ? "squared" : "combine";
  const silent = task === undefined || task === legacyTask;
  const printed = silent
    ? (() => {
        const { variant: _variant, ...rest } = problem;
        return rest;
      })()
    : problem;
  return {
    ...printed,
    public: {
      ...printed.public,
      templateVersion: generatingVersion() ?? meta.version,
    },
  };
}
