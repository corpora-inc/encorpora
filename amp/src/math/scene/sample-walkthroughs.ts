import { act, lessonStep, scene, table } from "./author";
import type { Element } from "./spec";

/** Use each set's own mean as the origin, with the same scale for both. */
export function spreadComparison(a: number[], b: number[]) {
  const parts: Element[] = [];
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const delta = (xs: number[]) => xs.map((x) => x - mean(xs));
  const rows = [delta(a), delta(b)];
  const outer = Math.max(...rows.flatMap((xs) => xs.map(Math.abs)));
  for (const [i, xs] of rows.entries()) {
    const label = i ? "B" : "A";
    const y = i === 0 ? 0.55 : 0;
    // Equal values stand on each other, so all five can be counted.
    const height = xs.map(
      (x, j) => 0.08 * xs.slice(0, j).filter((v) => v === x).length,
    );
    const top = Math.max(
      0,
      ...height.filter((_, j) => Math.abs(xs[j]!) < outer / 2),
    );
    parts.push(
      { type: "segment", from: [-1.05, y], to: [1.05, y], stroke: "axis" },
      {
        type: "text",
        font: "sans",
        text: `${label}    Mean ${mean(i ? b : a)}`,
        at: [0, y + top],
        offset: [0, -22],
        bold: true,
      },
      {
        type: "text",
        font: "sans",
        text: `−${Math.abs(xs[0]!)}`,
        at: [xs[0]! / outer, y],
        offset: [0, 21],
      },
      {
        type: "text",
        font: "sans",
        text: `+${xs.at(-1)}`,
        at: [xs.at(-1)! / outer, y],
        offset: [0, 21],
      },
      ...xs.map((x, j): Element => ({
        type: "point",
        id: label + j,
        at: [x / outer, y + height[j]!],
        r: 4,
        color: x === 0 ? "warm" : "accent",
      })),
    );
  }
  return scene(...parts).build({
    title: "Differences from each set’s mean",
    note: `The offsets for A are ${rows[0]!.join(", ")}. The offsets for B are ${rows[1]!.join(", ")}.`,
    steps: [
      lessonStep(
        "Subtract each mean to line up the two centers.",
        act.highlight("A2"),
        act.highlight("B2"),
      ),
      lessonStep(
        "Compare the outer distances on the same scale. The inner points count too.",
        act.highlight("A0"),
        act.highlight("A4"),
        act.highlight("B0"),
        act.highlight("B4"),
      ),
    ],
  });
}

/** The larger survey is B, or A when `largerFirst`. */
export function surveyMargins(n: number, factor: number, largerFirst = false) {
  const narrow = 1 / Math.sqrt(factor);
  const [above, below] = largerFirst ? [narrow, 1] : [1, narrow];
  return scene(
    {
      type: "segment",
      from: [0, 0],
      to: [0, 0.6],
      dash: "dash",
      stroke: "axis",
    },
    {
      type: "text",
      font: "sans",
      at: [0, 0.6],
      offset: [0, -23],
      text: `A    ${largerFirst ? n * factor : n} people`,
    },
    {
      type: "text",
      font: "sans",
      at: [0, 0],
      offset: [0, 23],
      text: `B    ${largerFirst ? n : n * factor} people`,
    },
    {
      type: "segment",
      id: "a",
      from: [-above, 0.6],
      to: [above, 0.6],
      stroke: "accent",
      width: 4,
    },
    {
      type: "segment",
      id: "b",
      from: [-below, 0],
      to: [below, 0],
      stroke: "warm",
      width: 4,
    },
    {
      type: "text",
      font: "sans",
      at: [0, 0],
      offset: [0, 50],
      text: "Illustration at equal proportions",
      size: "sm",
    },
  ).build({
    title: "Typical survey intervals with the same center",
    steps: [
      lessonStep(
        "Hold the estimated proportion and confidence level fixed.",
        act.highlight(largerFirst ? "b" : "a"),
      ),
      lessonStep(
        factor === 1
          ? "With the same sample size, the usual margins of error are about the same."
          : `With ${factor} times the sample size, the usual margin of error is about ${Math.round(narrow * 100)}% as large.`,
        act.highlight(largerFirst ? "a" : "b"),
      ),
    ],
  });
}

export function sampleEstimate(k: number, s: number, population: number) {
  const factor = population / s;
  return table({
    id: "estimate",
    columns: ["Count", "Total"],
    rows: [
      { label: "Sample", cells: [k, s] },
      { label: "Estimate", cells: [k * factor, population] },
    ],
  })
    .changes(0, [`×${factor}`])
    .changes(1, [`×${factor}`])
    .scene({
      title: "Scale both counts by the same factor",
      steps: [
        lessonStep(
          `The population is ${factor} times as large as the sample.`,
          act.highlight("estimate.column.1"),
        ),
        lessonStep(
          `Use the same factor on ${k}. The resulting count is an estimate.`,
          act.highlight("estimate.column.0"),
        ),
      ],
    });
}

export function studySteps(
  total: number,
  n: number,
  sampling: "random" | "volunteer" | "convenience",
  assigned: boolean,
) {
  return table({
    id: "design",
    corner: "Step",
    columns: ["Size", "Method"],
    rows: [
      { label: "Population", cells: [total, "Full group"] },
      {
        label: "Sample",
        cells: [
          n,
          sampling === "random"
            ? "Random draw"
            : sampling === "volunteer"
              ? "Volunteers"
              : "Easy to reach",
        ],
      },
      {
        label: "Treatment",
        cells: [
          assigned ? n / 2 : "Unknown",
          assigned ? "Random split" : "Own choice",
        ],
      },
      {
        label: "Control",
        cells: [
          assigned ? n / 2 : "Unknown",
          assigned ? "Random split" : "Own choice",
        ],
      },
    ],
  }).scene({
    title: "Entering the study and forming the groups",
    steps: [
      lessonStep(
        "How people entered the study determines which population the sample can represent.",
        act.highlight("design.row.1"),
      ),
      lessonStep(
        "How the two groups formed determines whether the comparison can support a causal claim.",
        act.highlight("design.row.2"),
        act.highlight("design.row.3"),
      ),
    ],
  });
}
