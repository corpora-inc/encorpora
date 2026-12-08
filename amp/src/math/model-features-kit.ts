import { graph, lineTable, table } from "./scene/author";
import type { Fn, Scene } from "./scene/spec";
import { figures } from "./clause-kit";

/** The graph is chosen from a description; feedback refers to that task. */
export function modelFigures(...args: Parameters<typeof figures>) {
  const result = figures(...args);
  if (result.response.kind === "figure-choice")
    result.choiceFeedback = Object.fromEntries(
      result.response.options
        .filter((option) => option.id !== result.answer)
        .map((option) => [
          option.id,
          `${option.label} This does not match the description. ${args[3].at(-1)}`,
        ]),
    );
  return result;
}

/** Short exact decimals or explicitly rounded hundredths, with US separators. */
export const modelNumber = (n: number) =>
  (n === 0 ? 0 : n)
    .toLocaleString("en-US", { maximumFractionDigits: 2 })
    .replace(/^-/, "−");

/** The same number inside TeX: a bare comma there reads as a list separator. */
export const modelMath = (n: number) => modelNumber(n).replace(/,/g, "{,}");

/** "a" or "an" before a whole number read aloud: an 8, an 11, an 18. */
export const article = (n: number) =>
  /^(8|11|18)$|^8\d/.test(String(n)) ? "an" : "a";

export interface ModelPlot {
  x: [number, number];
  y: [number, number];
  tick: [number, number];
  names: [string, string];
  domain: [number, number];
  ends?: [
    "open" | "closed" | "arrow" | "none",
    "open" | "closed" | "arrow" | "none",
  ];
}

/** All options in a set share this window, tick spacing and axis names. */
export function modelCurve(fn: Fn, plot: ModelPlot): Scene {
  return graph({
    x: plot.x,
    y: plot.y,
    grid: plot.tick,
    tick: plot.tick,
    axisNames: plot.names,
  })
    .curve(fn, { domain: plot.domain, ends: plot.ends ?? ["closed", "closed"] })
    .scene({ width: 260, maxHeight: 260 });
}

export function modelTable(
  rows: [number, number][],
  names: [string, string],
): Scene {
  // A track with its last zero at 14 has nine samples. lineTable supports
  // ten rows including the header; the two-way table component stops at eight.
  if (rows.length > 8)
    return lineTable(
      [names, ...rows.map(([x, y]) => [modelNumber(x), modelNumber(y)])],
      { header: "row" },
    ).scene({ width: 300, maxHeight: 340 });
  return table({
    corner: names[0],
    columns: [names[1]],
    rows: rows.map(([x, y]) => ({
      label: modelNumber(x),
      cells: [modelNumber(y)],
    })),
  }).scene({ width: 300, maxHeight: 310 });
}
