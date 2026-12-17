import type { TemplateMetadata } from "./contracts";
import { dotScene, tickLabel } from "./grade4-data-practice";
import {
  defineGenerate,
  entry,
  multiPartProblem,
  need,
  pick,
  shuffle,
  gcd,
  type Random,
} from "./multi-part-support";
import { defineAxis, wordingSince } from "./variation/axes";
import { scene } from "./scene/author";
import { compileScene } from "./scene/layout";
import type { Element, Point } from "./scene/spec";

export const measureFractionPlotTemplate: TemplateMetadata = {
  id: "measure-fraction-plot",
  version: 2,
  reprintsFrom: 1,
  title: "Measure, then make a line plot",
  skillId: "fraction-line-plots",
  gradeBand: "3–5",
  requiredResponseCapability: "multi-part-choice-v1",
  requiredFigureCapability: "scenes-v2",
  description:
    "Measure five or six objects in halves or fourths of an inch, then count the measurements at each mark of a line plot.",
  glossarySenses: { "line plot": "dot-plot", "line plots": "dot-plot" },
};
export interface MeasurementModel {
  d: 2 | 4;
  origin: number;
  counts: number[];
  ticks: number[];
  noun: string;
  shape: "pencil" | "ribbon" | "bar";
}
const nouns = [
  ["crayon", "pencil"],
  ["pencil", "pencil"],
  ["ribbon", "ribbon"],
  ["straw", "bar"],
  ["stick", "bar"],
  ["string", "ribbon"],
  ["eraser", "bar"],
] as const;
export const lengthLabel = (tick: number, d: number) => {
  const g = gcd(tick, d);
  return tickLabel(tick / g, d / g);
};
export function measurementModel(r: Random, d: 2 | 4): MeasurementModel {
  const columns = r(4, 6);
  const origins = [1, 2, 3]
    .map((n) => n * d)
    .filter((o) => (o + columns - 1) / d <= 4.75);
  const origin = pick(r, origins);
  const n = r(5, 6);
  const counts = Array.from({ length: columns }, () => 0);
  const empty = r(0, columns - 1);
  for (let i = 0; i < n; i++) {
    const available = counts.flatMap((c, j) =>
      j !== empty && c < 3 ? [j] : [],
    );
    counts[pick(r, available)]!++;
  }
  const ticks = shuffle(
    r,
    counts.flatMap((c, i) => Array<number>(c).fill(origin + i)),
  );
  need(
    counts.some((c) => c >= 2),
    "a repeated length",
  );
  // Both denominators require a fractional measurement. Fourths also require
  // an odd quarter, so rounding every measurement to halves is wrong.
  need(
    ticks.some((t) => t % 2 === 1),
    "a measurement on an odd tick",
  );
  const [noun, shape] = pick(r, nouns);
  return { d, origin, counts, ticks, noun, shape };
}
export function measurementProblem(
  m: MeasurementModel,
  seed: string,
  r: Random,
) {
  const { d, origin, counts, ticks, noun, shape } = m;
  const end = origin + counts.length - 1;
  const rulerLength = Math.floor(end / d) + 1;
  const blank = dotScene({
    minTick: origin,
    maxTick: end,
    d,
    ticks: [],
    blank: true,
    maxHeight: 180,
  });
  const plot = blank.elements[0]!;
  if (plot.type !== "dotPlot") throw new Error("Expected a dot plot");
  plot.fixedLabels = false;
  // A plot's quarter-inch spacing need not equal a ruler's inch spacing.
  // Compile its blank axis to existing primitives and widen only x so every
  // tick label fits. Rulers retain their physical inch coordinates.
  const plotScale = 240;
  const targetScale = 260 / (rulerLength + 0.8);
  const x = (v: number) =>
    (v - origin / d) * (rulerLength / ((end - origin) / d));
  const prims = compileScene(blank, { s: plotScale, reveal: false });
  const axis = prims.find((p) => p.type === "segment");
  if (axis?.type !== "segment") throw new Error("Expected a plot axis");
  const axisY = axis.from[1];
  const point = (p: Point): Point => [
    x(p[0]),
    ((p[1] - axisY) * plotScale) / targetScale,
  ];
  const plotElements: Element[] = prims.map((p, i): Element => {
    const id = `plot-${i}`;
    if (p.type === "segment")
      return {
        type: "segment",
        id,
        from: point(p.from),
        to: point(p.to),
        stroke: p.stroke,
        width: p.width,
      };
    if (p.type === "tick")
      return {
        type: "tick",
        id,
        at: point(p.at),
        dir: p.dir,
        length: p.length,
        stroke: p.stroke,
        width: p.width,
      };
    if (p.type === "text") {
      const at = point(p.at);
      if (p.text === "inches") at[1] -= 12 / targetScale;
      return {
        type: "text",
        id,
        at,
        text: p.text,
        font: p.font,
        size: p.size,
        color: p.color,
        align: p.align,
        offset: p.offset,
      };
    }
    throw new Error(`Unexpected blank plot primitive ${p.type}`);
  });
  const name = noun[0]!.toUpperCase() + noun.slice(1);
  const rulers: Element[] = ticks.map((t, i) => ({
    type: "ruler",
    id: `measurement-${i + 1}`,
    unit: "in",
    length: rulerLength,
    parts: d,
    at: [0, ((ticks.length - i) * 120) / targetScale],
    object: { from: 0, to: t, shape, label: `${name} ${i + 1}` },
  }));
  const part = d === 4 ? "quarter" : "half";
  const figure = scene(...rulers, ...plotElements).build({
    title: `Measure ${ticks.length} ${noun}s`,
    width: 300,
    maxHeight: 720,
  });
  const problem = multiPartProblem(measureFractionPlotTemplate, seed, r, {
    prompt: `Measure each of these ${ticks.length} ${noun}s to the nearest ${part} inch. Then make a line plot: how many ${noun}s go at each mark?`,
    layout: "table",
    label: `Number of ${noun}s`,
    rowHeader: "Length (in)",
    slots: counts.map((c, i) => ({
      id: `t${i}`,
      label: lengthLabel(origin + i, d),
      correct: String(c),
      fixed: ["0", "1", "2", "3", "4"],
    })),
    figure: { kind: "scene", scene: figure },
    hint: `Measure the ${ticks.length} ${noun}s one at a time. Each inch is cut into ${d} equal parts, so each small space is 1/${d} inch. Start with ${name} 1: count whole inches, then the small spaces after the last whole inch. Which plot mark names that length?`,
    explanation: [
      ...ticks.map((t, i) => {
        const whole = Math.floor(t / d),
          rest = t % d;
        const where = rest
          ? `${rest} ${part}-inch ${rest === 1 ? "space" : "spaces"} past ${whole}`
          : `at ${whole}`;
        const length = `${lengthLabel(t, d)} ${t === d ? "inch" : "inches"} long`;
        return wordingSince(2)
          ? `The end of ${noun} ${i + 1} is ${where} ${whole === 1 ? "inch" : "inches"}, so the ${noun} is ${length}.`
          : `${name} ${i + 1} ends ${where} ${whole === 1 ? "inch" : "inches"}, so it is ${length}.`;
      }),
      counts
        .map(
          (c, i) =>
            `${lengthLabel(origin + i, d)} ${origin + i === d ? "inch" : "inches"}: ${c}`,
        )
        .join("; ") + ".",
      `Put one $X$ above each length. Keep marks with no ${noun} on the scale so each step is 1/${d} inch. Check: ${ticks.length} $X$ marks for ${ticks.length} ${noun}s.`,
      `Reading only whole inches drops the fractional part. Count spaces from 0, not tick marks: the starting tick adds no length.`,
      ...(d === 4
        ? [
            "Rounding a quarter-inch end to a half inch moves its $X$ to the wrong mark.",
          ]
        : []),
      "Repeated lengths need repeated $X$ marks. One $X$ per different length would leave objects out.",
    ],
  });
  const walkthrough = dotScene({
    title: "The completed line plot",
    minTick: origin,
    maxTick: end,
    d,
    ticks,
    width: 300,
    maxHeight: 220,
  });
  const completed = walkthrough.elements[0]!;
  if (completed.type === "dotPlot") completed.fixedLabels = false;
  return { ...problem, walkthrough };
}
export const measureFractionPlotTemplates = [measureFractionPlotTemplate];
export const generateMeasureFractionPlot = defineGenerate(
  measureFractionPlotTemplates,
  {
    "measure-fraction-plot": entry(
      {
        task: defineAxis("task", ["halves", "fourths"], { weights: [1, 3] }),
      },
      ({ seed, r, axes }) =>
        measurementProblem(
          measurementModel(r, axes.task === "halves" ? 2 : 4),
          seed,
          r,
        ),
    ),
  },
);
