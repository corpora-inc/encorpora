import { act, lessonStep, scene, table } from "./author";
import type { Scene } from "./spec";

/** Plot the endpoints at a common scale. The result of multiplying or
 * dividing two measured values need not be the midpoint of its bounds. */
export function measurementWindow(
  low: string,
  center: string,
  high: string,
  rawUnit: string,
  caption: string,
  rounding = false,
): Scene {
  const unit = rawUnit.replace("^2", "²");
  const x = (Number(center) - Number(low)) / (Number(high) - Number(low));
  const title = rounding
    ? `Values that round to ${center} ${unit}`
    : `Bounds in ${unit}`;
  return scene(
    {
      type: "segment",
      from: [-0.12, 0],
      to: [1.12, 0],
      stroke: "axis",
      arrow: "end",
    },
    {
      type: "segment",
      id: "range",
      from: [0, 0],
      to: [1, 0],
      width: 5,
      stroke: "accent",
    },
    {
      type: "point",
      id: "low",
      at: [0, 0],
      shape: "dot",
      color: "accent",
      r: 5,
    },
    {
      type: "point",
      id: "high",
      at: [1, 0],
      shape: rounding ? "open" : "dot",
      color: "accent",
      r: 5,
    },
    { type: "point", id: "reading", at: [x, 0], color: "warm", r: 5 },
    { type: "text", font: "sans", at: [0, 0], offset: [0, 21], text: low },
    { type: "text", font: "sans", at: [1, 0], offset: [0, 21], text: high },
    {
      type: "text",
      font: "sans",
      at: [x, 0],
      offset: [0, -22],
      text: center + " " + unit,
      color: "warm",
      bold: true,
    },
    {
      type: "text",
      font: "sans",
      at: [0.5, 0],
      offset: [0, 50],
      text: caption,
      color: "accent",
      bold: true,
    },
  ).build({
    title,
    note: rounding
      ? `The lower endpoint ${low} is included. The upper endpoint ${high} rounds up to the next reading.`
      : `The lower bound is ${low} ${unit} and the upper bound is ${high} ${unit}.`,
    steps: [
      lessonStep(
        `Locate ${center} ${unit} on the scale.`,
        act.highlight("reading"),
      ),
      lessonStep(
        rounding
          ? `Go half a step each way. A tie rounds up, so include ${low} and exclude ${high}.`
          : `The interval extends from ${low} to ${high} ${unit}.`,
        act.highlight("range"),
        act.highlight("low"),
        act.highlight("high"),
      ),
    ],
  });
}

/** Keep input and output differences in the same order. Only the two
 * endpoints enter an average rate, even if more observations are given. */
export function rateTable(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  columns: [string, string] = ["Input", "Output"],
) {
  const count = (n: number) => n.toLocaleString("en-US").replace("-", "−");
  return table({
    id: "rate",
    columns,
    rows: [
      { label: "Start", cells: [x0, count(y0)] },
      { label: "End", cells: [x1, count(y1)] },
      { label: "Change", cells: [x1 - x0, count(y1 - y0)] },
    ],
    highlight: { rows: [2] },
  }).scene({
    title: "Average rate from two endpoints",
    steps: [
      lessonStep(
        `Subtract the starting output from the ending output. The change is ${count(y1 - y0)}.`,
        act.highlight("rate.cell.2.1"),
      ),
      lessonStep(
        `Divide by the change in input, ${x1 - x0}.`,
        act.highlight("rate.cell.2.0"),
      ),
    ],
  });
}
