import { fiveNumbers } from "./scene/components/dot-plot";
import { scene } from "./scene/author";
import type { Scene } from "./scene/spec";
import { shuffle, type Random } from "./distribution-practice";

/** Choose a center and a spread for a stated purpose, from a dot plot. */
export type SummaryGoal = "resistant" | "all-values";
export type SummaryShape = "right" | "left" | "symmetric";
export type SummaryModel = {
  values: number[];
  shape: SummaryShape;
  goal: SummaryGoal;
  context: "waits" | "scores" | "pages";
};

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

const SETS: readonly SummaryModel[] = [
  { values: [1, 2, 2, 3, 3, 4, 4, 13], shape: "right", goal: "resistant", context: "waits" },
  { values: [0, 1, 1, 2, 2, 3, 3, 12], shape: "right", goal: "resistant", context: "waits" },
  { values: [2, 3, 3, 4, 4, 5, 5, 16], shape: "right", goal: "all-values", context: "waits" },
  { values: [1, 10, 10, 11, 11, 12, 12, 13], shape: "left", goal: "resistant", context: "scores" },
  { values: [0, 9, 9, 10, 10, 11, 11, 12], shape: "left", goal: "resistant", context: "scores" },
  { values: [1, 8, 8, 9, 9, 10, 10, 11], shape: "left", goal: "all-values", context: "scores" },
  { values: [2, 3, 3, 4, 4, 5, 5, 6], shape: "symmetric", goal: "all-values", context: "pages" },
  { values: [1, 2, 2, 3, 3, 4, 4, 5], shape: "symmetric", goal: "all-values", context: "pages" },
  { values: [4, 5, 5, 6, 6, 7, 7, 8], shape: "symmetric", goal: "resistant", context: "pages" },
  { values: [3, 4, 4, 5, 5, 6, 6, 7], shape: "symmetric", goal: "resistant", context: "pages" },
];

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
    intro: "These are students' waiting times, in minutes.",
    unit: "minutes",
  },
  scores: {
    noun: "score",
    intro: "These are students' quiz scores, out of 20 points.",
    unit: "points",
  },
  pages: {
    noun: "number of pages",
    intro: "These are the numbers of pages students read.",
    unit: "pages",
  },
} as const;

type Option = { label: string; correct?: true; feedback: string };

function optionsFor(model: SummaryModel, stats: ReturnType<typeof summaryStats>): Option[] {
  const { mean, median } = stats;
  const resistant: Option[] = [
    {
      label:
        "Median and interquartile range, because the goal is the middle half and one extreme should not dominate.",
      correct: true,
      feedback: "",
    },
    {
      label:
        "Mean and range, because those two measures ignore an isolated extreme instead of using it.",
      feedback:
        "The mean and the range both use the extreme values. They do not ignore an isolated value.",
    },
    {
      label:
        "Median and mean absolute deviation, because both of those measures describe only the middle half.",
      feedback:
        "The median is a middle value. Mean absolute deviation is the average distance of every value, not the middle half.",
    },
    {
      label:
        "Mode and interquartile range, because the most frequent value uses every distance from the mean.",
      feedback:
        "The most frequent value is not an average of the distances. Frequency is not the same as using every value.",
    },
  ];
  const every: Option[] = [
    {
      label:
        "Mean and mean absolute deviation, because the goal uses every value and the average distance from the mean.",
      correct: true,
      feedback: "",
    },
    {
      label:
        "Median and interquartile range, because those two measures average every value and every distance.",
      feedback:
        "The median and the interquartile range describe the middle of the ordered values. They do not average every distance.",
    },
    {
      label:
        "Mean and range, because the range is the average distance of the values from the mean.",
      feedback:
        "The range is the distance from the least value to the greatest. It is not the average distance from the mean.",
    },
    {
      label:
        "Mode and range, because the most frequent value is the average distance from the mean.",
      feedback:
        "The most frequent value is not a distance, and the range is only the gap from the least value to the greatest.",
    },
  ];
  // The symmetric resistant case has no extreme pulling the mean. Keep the
  // keyed reason about the stated goal, which is still the middle half.
  if (model.goal === "resistant" && mean === median) {
    resistant[0] = {
      label:
        "Median and interquartile range, because the goal is a typical middle value and the spread of the middle half.",
      correct: true,
      feedback: "",
    };
  }
  if (model.goal === "all-values" && mean !== median) {
    every[0] = {
      label:
        "Mean and mean absolute deviation, because the goal uses every value, including one value far from the rest.",
      correct: true,
      feedback: "",
    };
  }
  return model.goal === "resistant" ? resistant : every;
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
  const source = fixed ?? SETS[r(0, SETS.length - 1)]!;
  const shiftRoom = (value: number, delta: number) =>
    source.values.every((item) => item + delta >= 0 && item + delta <= 20) &&
    value + delta >= 0 &&
    value + delta <= 20;
  let delta = 0;
  if (!fixed) {
    const low = Math.min(...source.values);
    const high = Math.max(...source.values);
    const choices: number[] = [];
    for (let step = -low; step <= 20 - high; step++)
      if (shiftRoom(low, step)) choices.push(step);
    delta = choices[r(0, choices.length - 1)] ?? 0;
  }
  const model: SummaryModel = {
    ...source,
    values: source.values.map((value) => value + delta),
  };
  const stats = summaryStats(model.values);
  const bank = optionsFor(model, stats);
  if (bank.filter((option) => option.correct).length !== 1)
    throw new Error("Summary pair needs one key");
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
      ? `We want a typical ${context.noun} and the spread of the middle half, without one extreme value dominating the summary.`
      : `We want the average ${context.noun} and the average distance from that average, using every value.`;
  const pull =
    stats.mean > stats.median
      ? "The mean is greater than the median, so the high value pulls the average up."
      : stats.mean < stats.median
        ? "The mean is less than the median, so the low value pulls the average down."
        : "The mean equals the median. No single value is pulling the average away from the middle.";
  const meanText = shown(stats.total, stats.n);
  const madText = shown(stats.distanceNum, stats.n * stats.n);
  const distanceText = shown(stats.distanceNum, stats.n);
  const spreadText = Number.isInteger(stats.iqr)
    ? String(stats.iqr)
    : shown(Math.round(stats.iqr * 2), 2);
  return {
    prompt: `Mean absolute deviation (MAD) is the average distance of the values from the mean. The interquartile range (IQR) is the spread of the middle half of the ordered values. ${context.intro} ${goal} Which pair of measures fits?`,
    response: { kind: "choice", label: "Choose one answer", options },
    answer,
    choiceFeedback,
    hint: "Does the goal use every distance, or protect the middle of the data from an extreme?",
    explanation: [
      `List the values in order: ${stats.sorted.join(", ")}.`,
      `The median is ${stats.median}. The lower quartile is ${stats.q1} and the upper quartile is ${stats.q3}, so the interquartile range is ${spreadText}.`,
      `The mean is $${meanText}$. The distances from the mean add to $${distanceText}$, so the mean absolute deviation is $${madText}$.`,
      pull,
      model.goal === "resistant"
        ? "The stated goal is the middle half, so the median and the interquartile range fit. The range is only the distance between the least and greatest values."
        : "The stated goal uses every value and the average distance from the mean, so the mean and the mean absolute deviation fit. The interquartile range does not average every distance.",
    ],
    figure: { kind: "scene", scene: plot(model) },
    model,
  };
}
