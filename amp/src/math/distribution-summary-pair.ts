import { fiveNumbers } from "./scene/components/dot-plot";
import { scene } from "./scene/author";
import type { Scene } from "./scene/spec";
import { shuffle, type Random } from "./distribution-practice";

/** Choose a center and a spread for a stated purpose, from a dot plot.
 * The goal names the purpose, not a measure; the plot decides whether one
 * value sits far from the rest. Every option pairs two measures with a claim
 * about the plot, so the key needs both the goal and the plot's shape. */
export type SummaryGoal = "resistant" | "all-values";
export type SummaryShape = "right" | "left" | "symmetric";
export type SummaryModel = {
  values: number[];
  shape: SummaryShape;
  goal: SummaryGoal;
  context: "waits" | "scores" | "pages";
};

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

export function summaryStats(values: readonly number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const total = sorted.reduce((sum, value) => sum + value, 0);
  const { q1, median, q3 } = fiveNumbers(sorted);
  const mean = total / n;
  // Sum of |n*value - total| is the numerator of the sum of distances from the mean.
  const distanceNum = sorted.reduce(
    (sum, value) => sum + Math.abs(n * value - total),
    0,
  );
  return {
    sorted,
    n,
    total,
    q1,
    median,
    q3,
    iqr: q3 - q1,
    mean,
    distanceNum,
  };
}

/** The one value at least four units from every other value, or null. */
export function isolatedValue(values: readonly number[]): number | null {
  const s = [...values].sort((a, b) => a - b);
  const low = s[1]! - s[0]! >= 4 ? s[0]! : null;
  const high = s[s.length - 1]! - s[s.length - 2]! >= 4 ? s[s.length - 1]! : null;
  return low !== null && high !== null ? null : (low ?? high);
}

function shown(numerator: number, denominator: number) {
  const g = gcd(Math.abs(numerator), denominator) || 1;
  const num = numerator / g;
  const den = denominator / g;
  if (den === 1) return String(num);
  const decimal = num / den;
  const terminating =
    Number.isInteger(decimal * 100) && Math.abs(decimal * 100 - Math.round(decimal * 100)) < 1e-9
      ? String(Number(decimal.toFixed(2)))
      : "";
  return terminating
    ? `\\frac{${num}}{${den}} = ${terminating}`
    : `\\frac{${num}}{${den}}`;
}

const CONTEXT = {
  waits: {
    noun: "wait",
    // The hint names the prompt's own givens (scale, where it has one).
    hintNoun: "waiting time",
    intro: "These are students' waiting times, in minutes.",
    unit: "minutes",
  },
  scores: {
    noun: "score",
    hintNoun: "score out of 20",
    intro: "These are students' quiz scores, out of 20 points.",
    unit: "points",
  },
  pages: {
    noun: "page count",
    hintNoun: "page count",
    intro: "These are the numbers of pages students read.",
    unit: "pages",
  },
} as const;

/** A mound with no gaps: each half's offsets from the center c cover 1..m.
 * Mean and median are both c. A skewed set moves one extreme 5–8 units
 * further out, which leaves the median and both quartiles where they were. */
export function drawSummary(r: Random): SummaryModel {
  // Half the plots have a far value, so a claim that names a value is not a tell.
  const shape: SummaryShape = r(0, 1)
    ? "symmetric"
    : (["right", "left"] as const)[r(0, 1)]!;
  const n = [8, 10, 12][r(0, 2)]!;
  const m = r(2, 3);
  const half = Array.from({ length: m }, (_, i) => i + 1);
  while (half.length < n / 2) half.push(r(0, m - 1));
  const gap = shape === "symmetric" ? 0 : r(5, 8);
  const context: SummaryModel["context"] =
    shape === "left"
      ? "scores"
      : shape === "right"
        ? (["waits", "pages"] as const)[r(0, 1)]!
        : (["waits", "scores", "pages"] as const)[r(0, 2)]!;
  const low = m + (shape === "left" ? gap : 0);
  const high = 20 - m - (shape === "right" ? gap : 0);
  const c = r(low, high);
  const offsets = [...half.map((d) => -d), ...half].sort((a, b) => a - b);
  if (shape === "right") offsets[offsets.length - 1]! += gap;
  if (shape === "left") offsets[0]! -= gap;
  return {
    values: offsets.map((d) => c + d),
    shape,
    goal: shape === "symmetric" ? "all-values" : "resistant",
    context,
  };
}

const PAIRS = {
  medianIqr: "Median and interquartile range",
  meanMad: "Mean and mean absolute deviation",
  meanRange: "Mean and range",
  medianMad: "Median and mean absolute deviation",
} as const;
type Pair = keyof typeof PAIRS;

/** Why each wrong pair fails the goal, for feedback. */
const PAIR_FAULT: Record<Pair, string> = {
  medianIqr:
    "The median and the interquartile range use only the order of the middle values, not every value's distance from the center.",
  meanMad:
    "One far value pulls the mean and the mean absolute deviation toward it, because both use every value's full size.",
  meanRange:
    "The range is the distance between the least and greatest values, so one far value stretches it, and the mean moves too.",
  medianMad:
    "The mean absolute deviation uses every value's distance from the mean, so one far value pulls it up.",
};

type Option = { label: string; correct?: true; feedback: string };

function optionsFor(r: Random, model: SummaryModel): Option[] {
  const far = isolatedValue(model.values);
  const sorted = [...model.values].sort((a, b) => a - b);
  // A false "far" claim names an end of the plot that is not apart.
  const named = far ?? (r(0, 1) ? sorted[0]! : sorted[sorted.length - 1]!);
  const farClaim = `because the value ${named} sits far from the other values.`;
  const noneClaim = "because no value sits far from the other values.";
  const truth = far === null ? noneClaim : farClaim;
  const falsehood = far === null ? farClaim : noneClaim;
  const right: Pair = model.goal === "resistant" ? "medianIqr" : "meanMad";
  const wrongPairs: Pair[] =
    model.goal === "resistant"
      ? ["meanMad", "meanRange", "medianMad"]
      : ["medianIqr", "meanRange"];
  const wrong = wrongPairs[r(0, wrongPairs.length - 1)]!;
  const claimFault =
    far === null
      ? `The plot has no value apart from the rest: ${named} sits next to the other values.`
      : `The value ${far} sits apart from the other values on the plot.`;
  return [
    { label: `${PAIRS[right]}, ${truth}`, correct: true, feedback: "" },
    { label: `${PAIRS[right]}, ${falsehood}`, feedback: claimFault },
    { label: `${PAIRS[wrong]}, ${truth}`, feedback: PAIR_FAULT[wrong] },
    {
      label: `${PAIRS[wrong]}, ${falsehood}`,
      feedback: `${PAIR_FAULT[wrong]} ${claimFault}`,
    },
  ];
}

function plot(model: SummaryModel): Scene {
  const low = Math.min(...model.values);
  const high = Math.max(...model.values);
  return scene({
    type: "dotPlot",
    id: "data",
    min: low,
    max: high,
    denominator: 1,
    mark: "dot",
    groups: [{ values: model.values }],
    unit: CONTEXT[model.context].unit,
  }).build({ width: 360, maxHeight: 280, title: "Dot plot of the data" });
}

export type SummarySurface = {
  prompt: string;
  response: { kind: "choice"; label: string; options: { id: string; label: string }[] };
  answer: string;
  hint: string;
  explanation: string[];
  figure: { kind: "scene"; scene: Scene };
  choiceFeedback: Record<string, string>;
  model: SummaryModel;
};

export function distributionSummary(r: Random, _task: string, fixed?: SummaryModel): SummarySurface {
  const model = fixed ?? drawSummary(r);
  const far = isolatedValue(model.values);
  if ((far !== null) !== (model.goal === "resistant"))
    throw new Error("The goal and the plot's shape disagree");
  const stats = summaryStats(model.values);
  const bank = optionsFor(r, model);
  if (new Set(bank.map((option) => option.label)).size !== 4)
    throw new Error("Summary choices collided");
  for (const option of bank)
    if (option.label.length > 120) throw new Error(`Choice too long: ${option.label}`);
  const shuffled = shuffle(r, [...bank]);
  const options = shuffled.map((option, index) => ({
    id: `option-${"abcd"[index]}`,
    label: option.label,
  }));
  const answer = options[shuffled.findIndex((option) => option.correct)]!.id;
  const choiceFeedback = Object.fromEntries(
    options
      .filter((option) => option.id !== answer)
      .map((option) => [
        option.id,
        shuffled.find((item) => item.label === option.label)!.feedback,
      ]),
  );
  const context = CONTEXT[model.context];
  const goal =
    model.goal === "resistant"
      ? `We want a typical ${context.noun} and a spread that one unusual ${context.noun} cannot pull far.`
      : `We want a center and a spread that use every ${context.noun} and how far each one is from the center.`;
  const meanText = shown(stats.total, stats.n);
  const madText = shown(stats.distanceNum, stats.n * stats.n);
  const distanceText = shown(stats.distanceNum, stats.n);
  const spreadText = Number.isInteger(stats.iqr)
    ? String(stats.iqr)
    : shown(Math.round(stats.iqr * 2), 2);
  const shapeLine =
    far === null
      ? `No value sits apart: the dots spread the same way on both sides of the center. The mean equals the median.`
      : `The value ${far} sits far from the other values. It pulls the mean ${stats.mean > stats.median ? "above" : "below"} the median, and it adds a large distance to the mean absolute deviation.`;
  return {
    prompt: `Mean absolute deviation (MAD) is the average distance of the values from the mean. The interquartile range (IQR) is the spread of the middle half of the ordered values. ${context.intro} ${goal} Which pair of measures fits, and why?`,
    response: { kind: "choice", label: "Choose one answer", options },
    answer,
    choiceFeedback,
    hint: `Look at the plot first: does one ${context.hintNoun} sit far from the rest? Then ask which measures that value would pull.`,
    explanation: [
      `List the values in order: ${stats.sorted.join(", ")}.`,
      `The median is ${stats.median}. The lower quartile is ${stats.q1} and the upper quartile is ${stats.q3}, so the interquartile range is ${spreadText}.`,
      `The mean is $${meanText}$. The distances from the mean add to $${distanceText}$, so the mean absolute deviation is $${madText}$.`,
      shapeLine,
      model.goal === "resistant"
        ? "The median and the quartiles depend on the order of the middle values, so moving that far value barely changes them. The goal asks for measures it cannot pull far: the median and the interquartile range."
        : "The goal uses every value and its distance from the center. The mean and the mean absolute deviation do that, and with no far value they describe the data well. The interquartile range uses only the middle half, and the range only the two ends.",
    ],
    figure: { kind: "scene", scene: plot(model) },
    model,
  };
}
