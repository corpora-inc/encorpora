import { act, lessonStep, scene, table, venn } from "./author";
import type { Element, Scene } from "./spec";

/** A favorable area drawn with the same linear scale as the full target.
 * The dimensions of inner regions sit in a key outside the drawing so
 * even a radius of one unit can be read on a phone. */
export function targetRegion(
  width: number,
  height: number,
  part:
    | { shape: "circle"; radius: number; outside: boolean }
    | { shape: "ring"; radius: number }
    | { shape: "triangle" | "rectangle"; base: number; height: number },
): Scene {
  const ring = part.shape === "ring";
  const outside = ring || (part.shape === "circle" && part.outside);
  const center: [number, number] = [width / 2, height / 2];
  const fill = outside ? "accent-fill" : "paper";
  const whole: Element = ring
    ? { type: "circle", id: "whole", center, r: width / 2, fill }
    : { type: "rect", id: "whole", at: [0, 0], size: [width, height], fill };
  const inner: Element[] = [];
  const cm = part.shape === "rectangle" ? "" : " cm";
  const outerLabel = ring
    ? `Target radius ${width / 2} cm`
    : `Board ${width} × ${height}${cm}`;
  let innerLabel: string;
  if (part.shape === "circle" || part.shape === "ring") {
    innerLabel = outside
      ? `Outside the circle of radius ${part.radius} cm`
      : `Inside the circle of radius ${part.radius} cm`;
    inner.push(
      {
        type: "circle",
        id: "part",
        center,
        r: part.radius,
        fill: outside ? "paper" : "accent-fill",
        stroke: "accent",
      },
      {
        type: "segment",
        from: center,
        to: [center[0] + part.radius, center[1]],
        stroke: "warm",
        width: 2.5,
      },
      { type: "point", at: center, color: "warm", r: 3 },
    );
  } else {
    const left = (width - part.base) / 2;
    const bottom = (height - part.height) / 2;
    if (part.shape === "rectangle") {
      innerLabel = `Rectangle ${part.base} × ${part.height}`;
      inner.push({
        type: "rect",
        id: "part",
        at: [left, bottom],
        size: [part.base, part.height],
        stroke: "accent",
        fill: "accent-fill",
      });
    } else {
      innerLabel = `Base ${part.base} cm, height ${part.height} cm`;
      inner.push(
        {
          type: "polygon",
          id: "part",
          points: [
            [left, bottom],
            [left + part.base, bottom],
            [width / 2, bottom + part.height],
          ],
          stroke: "accent",
          fill: "accent-fill",
        },
        {
          type: "segment",
          from: [width / 2, bottom],
          to: [width / 2, bottom + part.height],
          stroke: "warm",
          dash: "dash",
        },
      );
    }
  }
  return scene(
    whole,
    ...inner,
    {
      type: "text",
      font: "sans",
      at: [width / 2, height],
      offset: [0, -19],
      text: outerLabel,
    },
    {
      type: "text",
      font: "sans",
      at: [width / 2, 0],
      offset: [0, 20],
      text: innerLabel,
      color: "accent",
      bold: true,
    },
  ).build({
    title: outside
      ? "Favorable area outside the inner circle"
      : "Favorable area inside the smaller shape",
    note: "The colored region shows the favorable area.",
    maxHeight: 258,
    steps: [
      lessonStep(
        `${outerLabel}. Use the entire area as the denominator.`,
        act.highlight("whole"),
      ),
      lessonStep(
        outside
          ? "Subtract the inner circle’s area to get the favorable area."
          : "Use the smaller shape’s area as the numerator.",
        act.highlight("part"),
      ),
    ],
  });
}

export function payoffTable(values: number[], counts: number[], cost: number) {
  const total = counts.reduce((a, b) => a + b, 0);
  const sum = values.reduce((s, v, i) => s + v * counts[i]!, 0);
  return table({
    id: "payout",
    corner: "Prize",
    columns: ["Sections", "Prize × count"],
    rows: [
      ...values.map((value, i) => ({
        label: String(value),
        cells: [counts[i]!, value * counts[i]!],
      })),
      { label: "Total", cells: [total, sum] },
    ],
    highlight: { rows: [values.length] },
  }).scene({
    title: "One result per equal section",
    steps: [
      lessonStep(
        "Include each prize as many times as it occurs on the spinner.",
        act.highlight("payout.column.1"),
      ),
      lessonStep(
        `Divide ${sum} by ${total} to find the mean payout.${cost ? ` Subtract the cost of ${cost} tokens once per play.` : ""}`,
        act.highlight("payout.row." + values.length),
      ),
    ],
  });
}

/** Four disjoint regions. Counts need not be proportional to the circle
 * areas, so put a value in every region, including a zero overlap. */
export function eventRegions(
  total: number,
  a: number,
  b: number,
  both: number,
  ask: "either" | "neither" | "both",
  labels: [string, string] = ["A", "B"],
  measure: "count" | "percent" | "expected" = "count",
) {
  const percent = measure === "percent";
  const expected = measure === "expected";
  const fmt = (n: number) => String(n) + (percent ? "%" : "");
  const neither = total - a - b + both;
  const selected =
    ask === "both" ? both : ask === "either" ? total - neither : neither;
  const name =
    ask === "both" ? "both" : ask === "either" ? "at least one" : "neither";
  if (!both)
    return table({
      id: "separate",
      corner: "Event",
      columns: ["Outcomes"],
      rows: [
        { label: labels[0], cells: [a] },
        { label: labels[1], cells: [b] },
        { label: "Neither", cells: [neither] },
      ],
      highlight: { rows: [0, 1] },
    }).scene({
      title: "Each outcome belongs to at most one event",
      steps: [
        lessonStep(
          "There is no overlap, so the two event counts can be added directly.",
          act.highlight("separate.row.0"),
          act.highlight("separate.row.1"),
        ),
        lessonStep(
          `Together the two events cover ${a + b} of ${total} outcomes.`,
          act.highlight("separate.column.0"),
        ),
      ],
    });
  const plot = venn(
    ...labels,
    expected ? { universe: "Expected if independent" } : {},
  )
    .id("events")
    .regions({
      a: fmt(a - both),
      ab: fmt(both),
      b: fmt(b - both),
      none: fmt(neither),
    });
  if (ask === "either") plot.shade("a", "b", "ab");
  else plot.shade(ask === "both" ? "ab" : "none");
  return plot.scene({
    title: expected
      ? "Expected counts under independence"
      : `Outcomes for ${name} of two events`,
    note: `Read the numbers in the regions. Circle areas are schematic. The shaded part accounts for ${fmt(selected)} of ${fmt(total)}.`,
    steps: [
      lessonStep(
        expected
          ? `Under independence, multiply the two Yes proportions by one another and then by the sample size. The expected overlap is ${total} × (${a}/${total}) × (${b}/${total}) = ${both}.`
          : `The overlap holds ${fmt(both)}. Each side outside the overlap counts only one event.`,
        act.highlight("events.count.ab"),
      ),
      lessonStep(
        expected
          ? `We expect ${both} of ${total} people to answer Yes twice. The survey totals alone do not tell us the observed overlap.`
          : `The shaded region represents ${name} of the two events, ${fmt(selected)} out of ${fmt(total)}.`,
        ...(ask === "either"
          ? ["a", "ab", "b"]
          : [ask === "both" ? "ab" : "none"]
        ).map((k) => act.highlight("events.count." + k)),
      ),
    ],
  });
}

/** Only the stated group is the denominator. Equal-width bars compare
 * proportions and intentionally convey nothing about the group sizes. */
export function groupShares(event: string, rows: [string, number][]) {
  const parts: Element[] = [];
  for (const [i, [group, p]] of rows.entries()) {
    const y = -i * 0.31;
    parts.push(
      {
        type: "rect",
        at: [0, y],
        size: [1, 0.084],
        stroke: "axis",
        fill: "empty",
      },
      {
        type: "rect",
        id: "share" + i,
        at: [0, y],
        size: [p / 100, 0.084],
        fill: "accent-fill",
        stroke: "accent",
      },
      {
        type: "text",
        font: "sans",
        at: [0, y + 0.084],
        offset: [0, -19],
        align: [-1, 0],
        text: group,
      },
      {
        type: "text",
        font: "sans",
        at: [1, y + 0.084],
        offset: [0, -19],
        align: [1, 0],
        bold: true,
        color: "accent",
        text: `${event}   ${p}%`,
      },
    );
  }
  return scene(...parts).build({
    title: `Share with ${event} in each reference group`,
    note: "Each full bar represents 100% of the indicated group.",
    steps: rows.map(([group, p], i) =>
      lessonStep(
        `Use the full bar for the group labeled “${group}”. The shaded share for ${event} is ${p}%.`,
        act.highlight("share" + i),
      ),
    ),
  });
}

export function jointComparison(a: number, b: number, joint: number) {
  const product = (a * b) / 100;
  return groupShares("Both", [
    ["If independent", product],
    ["Observed", joint],
  ]);
}

export function directions(a: number, b: number, joint: number) {
  return table({
    id: "direction",
    corner: "Among",
    columns: ["Both", "Group size"],
    rows: [
      { label: "B", cells: [joint, b] },
      { label: "A", cells: [joint, a] },
    ],
    highlight: { columns: [0] },
  }).scene({
    title: "Same intersection, different denominators",
    steps: [
      lessonStep(
        `Of the ${b} with B, ${joint} also have A.`,
        act.highlight("direction.row.0"),
      ),
      lessonStep(
        `Reverse the condition. Of the ${a} with A, ${joint} also have B.`,
        act.highlight("direction.row.1"),
      ),
    ],
  });
}

export function netChoices(
  rows: { label: string; cells: number[] }[],
  best: number,
  minimize = false,
) {
  const tied = rows.flatMap((row, i) =>
    row.cells[0] === rows[best]!.cells[0] ? [i] : [],
  );
  return table({
    id: "returns",
    corner: "Choice",
    columns: minimize ? ["Mean cost ($)"] : ["Mean net ($)"],
    rows,
    highlight: { rows: tied },
  }).scene({
    title: minimize
      ? "Compare mean costs in dollars"
      : "Compare mean net gains in dollars",
    steps: [
      lessonStep(
        minimize
          ? "Weight each cost by its probability."
          : "Weight each gain or loss by its probability, then subtract any entry fee.",
        act.highlight("returns.column.0"),
      ),
      lessonStep(
        tied.length > 1
          ? "The expected costs are equal. The possible bills differ."
          : minimize
            ? "Choose the smaller expected cost."
            : "Choose the greater expected net gain.",
        ...tied.map((i) => act.highlight("returns.row." + i)),
      ),
    ],
  });
}
