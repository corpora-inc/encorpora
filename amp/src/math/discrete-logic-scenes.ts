import { act, areaModel, lessonStep, scene, table, venn } from "./scene/author";
import type { Element } from "./scene/spec";
import type { Step } from "./scene/timeline";

type Entry = string | boolean | number;
type Column = { heading: string; values: Entry[]; caption?: string };
const cell = (value: Entry) =>
  typeof value === "boolean" ? (value ? "T" : "F") : value;

// Keep the original row labels fixed as each new test is applied. Only
// after the last test do we mark the rows satisfying the whole question.
export function columns(
  title: string,
  corner: string,
  labels: string[],
  data: Column[],
  finish?: { caption: string; matches: boolean[] },
) {
  const selected = labels.flatMap((_, i) => (finish?.matches[i] ? [i] : []));
  const steps: Step[] = [];
  data.forEach(({ caption }, j) => {
    if (caption)
      steps.push(
        lessonStep(
          caption,
          act.highlight("grid.column." + j),
          ...labels.map((_, i) => act.appear(`grid.cell.${i}.${j}`)),
        ),
      );
  });
  if (finish)
    steps.push(
      lessonStep(
        finish.caption,
        ...(selected.length
          ? selected.map((i) => act.appear("grid.band.row." + i))
          : [act.highlight("grid.column." + (data.length - 1))]),
      ),
    );
  return table({
    id: "grid",
    corner,
    columns: data.map((c) => c.heading),
    rows: labels.map((label, i) => ({
      label,
      cells: data.map((c) => cell(c.values[i])),
    })),
    highlight: { rows: selected },
  }).scene({ title, steps });
}

export type TruthColumn = {
  heading: string;
  values: boolean[];
  caption: string;
};
export function truthTable(
  labels: string[],
  inputs: boolean[][],
  data: TruthColumn[],
  finish?: { caption: string; matches: boolean[] },
) {
  // On a phone a separate column for each input leaves no room for
  // several intermediate formulas. Keep P then Q beside the row label.
  if (data.length > 2) {
    const pairs = inputs.map((row) => row.map(cell).join(""));
    const numbered = labels.some((label, i) => label !== pairs[i]);
    return columns(
      "Truth table",
      numbered ? "Row · PQ" : "PQ",
      pairs.map((pair, i) => (numbered ? labels[i] + " " + pair : pair)),
      numbered
        ? data
        : data.map((column, i) =>
            i
              ? column
              : {
                  ...column,
                  caption:
                    "Read each pair as $P$ then $Q$. T means true and F means false. " +
                    column.caption,
                },
          ),
      finish,
    );
  }
  return columns(
    "Truth table",
    "Row",
    labels,
    [
      { heading: "P", values: inputs.map((pair) => pair[0]) },
      { heading: "Q", values: inputs.map((pair) => pair[1]) },
      ...data,
    ],
    finish,
  );
}

export function sequence(
  title: string,
  corner: string,
  headings: string[],
  entries: { label: string; cells: Entry[]; caption: string }[],
  focus?: { row: number; column: number; caption: string },
) {
  const steps = entries.map(({ caption }, i) =>
    lessonStep(
      caption,
      act.highlight("chain.row." + i),
      act.appear("chain.cell." + i, true),
    ),
  );
  if (focus) steps.push(lessonStep(focus.caption, act.appear("chain.mark")));
  return table({
    id: "chain",
    corner,
    columns: headings,
    rows: entries.map(({ label, cells }) => ({
      label,
      cells: cells.map(cell),
    })),
    ...(focus
      ? {
          highlight: { cells: [[focus.row, focus.column] as [number, number]] },
        }
      : {}),
  }).scene({ title, steps });
}

export function regions(
  mode: "pass" | "agreement" | "xor" | "nor",
  a: number,
  b: number,
  ab: number,
  none: number,
) {
  const gate = mode === "nor" || mode === "xor";
  const total = a + b + ab + none;
  const [left, right] = gate ? ["P", "Q"] : ["Pass", "Badge"];
  const description = gate ? "readings" : "students";
  const selected =
    mode === "nor"
      ? (["none"] as const)
      : mode === "pass"
        ? (["a"] as const)
        : (["a", "b"] as const);
  const caption =
    mode === "pass"
      ? `Count only the pass holders without a badge. That gives ${a} ${a === 1 ? "violation" : "violations"}.`
      : mode === "agreement"
        ? `“If and only if” requires both directions. The two groups with just one item give ${a} + ${b} = ${a + b} violations.`
        : mode === "xor"
          ? `XOR needs exactly one input on. Combine the outer parts of the circles for ${a} + ${b} = ${a + b} readings.`
          : `NOR needs both inputs off. The ${none} readings outside both circles count.`;
  return venn(left, right, { universe: total + " " + description })
    .id("sets")
    .totals(a + ab, b + ab)
    .regions({ a, b, ab, none })
    .shade(...(mode === "nor" ? [] : selected))
    .scene({
      title: gate ? "Input combinations" : "Passes and badges",
      steps: [
        lessonStep(
          `Both totals include the ${ab} ${description} in the overlap.`,
          act.highlight("sets.count.ab"),
        ),
        lessonStep(
          `Subtract the overlap once from each total. The left part alone has ${a + ab} − ${ab} = ${a}. The right part alone has ${b + ab} − ${ab} = ${b}.`,
          act.appear("sets.count.a"),
          act.appear("sets.count.b"),
        ),
        lessonStep(
          `The three inside regions account for ${a + ab + b} ${description}. That leaves ${total} − ${a + ab + b} = ${none} outside.`,
          act.appear("sets.count.none"),
        ),
        lessonStep(
          caption,
          ...selected.map((s) =>
            s === "none"
              ? act.fill("sets.region.none", "gold-fill")
              : act.appear("sets.region." + s),
          ),
          ...selected.map((s) => act.highlight("sets.count." + s)),
        ),
      ],
    });
}

export function nesting(
  a: string,
  b: string,
  c: string,
  outside: boolean,
  rule: string,
  conclusion: string,
) {
  const elements: Element[] = [];
  for (const [i, name] of [c, b, a].entries()) {
    const r = 3 - i;
    elements.push(
      {
        type: "circle",
        id: "set" + i,
        center: [0, 0],
        r,
        fill: (["accent-fill", "gold-fill", "paper"] as const)[i],
        stroke: (["accent", "gold", "ink"] as const)[i],
        width: 2,
      },
      {
        type: "text",
        id: "name" + i,
        at: [0, r - 0.52],
        text: name,
        bold: true,
        align: [0, 0],
      },
    );
  }
  const x = outside ? 3.65 : 0;
  elements.push(
    { type: "point", id: "point", at: [x, -0.23], r: 5, color: "warm" },
    {
      type: "text",
      id: "letter",
      at: [x, -0.23],
      offset: [11, 0],
      align: [-1, 0],
      color: "warm",
      text: "x",
    },
  );
  return scene(...elements).build({
    title: `Nested sets from inner to outer, ${a}, ${b}, ${c}`,
    steps: [
      lessonStep(
        outside
          ? `A point outside $${c}$ misses every part of $${b}$.`
          : `Every point of $${a}$ is also in $${b}$.`,
        act.highlight(outside ? "set0" : "set2"),
        act.highlight("name1"),
      ),
      lessonStep(
        outside
          ? `Even the smaller circle $${a}$ lies inside $${b}$. Card ${rule} follows for every point outside $${c}$.`
          : `Circle $${b}$ fits inside $${c}$. That carries every point of $${a}$ into $${c}$, giving card ${rule}.`,
        act.highlight("set1"),
        act.highlight(outside ? "name2" : "name0"),
      ),
      lessonStep(
        `Apply the rule to $x$. It lies ${outside ? "outside $" + a + "$" : "in $" + c + "$"}, as card ${conclusion} says.`,
        act.appear("point"),
        act.appear("letter"),
      ),
    ],
  });
}

export function capacity(boxes: number, target: number, threshold: boolean) {
  const limit = target - 1;
  const n = boxes * limit;
  return areaModel([limit], [boxes], { id: "boxes", scale: "proportional" })
    .unitGrid()
    .scene({
      title: "One row per box, one square per card",
      steps: [
        lessonStep(
          `There are ${boxes} boxes. Give each box its own row.`,
          act.highlight("boxes.down"),
          act.appear("boxes.unit.y", true),
        ),
        lessonStep(
          `Keeping a box below ${target} cards allows at most ${limit} cards in its row. A row may have fewer.`,
          act.appear("boxes.across"),
          act.appear("boxes.unit.x", true),
        ),
        lessonStep(
          `Fill every row to its limit. The largest possible total is ${boxes} × ${limit} = ${n}.`,
          act.appear("boxes.product"),
        ),
        ...(threshold
          ? [
              lessonStep(
                `One more card has no empty square. With ${n + 1} cards at least one box must hold ${target} or more.`,
                act.highlight("boxes.region"),
              ),
            ]
          : []),
      ],
    });
}

export function alarm(
  lo: number,
  hi: number,
  cut: number,
  low: boolean,
  silent: number,
  total: number,
) {
  return areaModel([total], [silent], { id: "pairs", scale: "proportional" })
    .unitGrid()
    .scene({
      title: "One square per ordered pair",
      steps: [
        lessonStep(
          `Each row is a possible first reading. Silence limits it to ${low ? cut + 1 : lo} through ${low ? hi : cut - 1}, giving ${silent} choices.`,
          act.highlight("pairs.down"),
          act.appear("pairs.unit.y", true),
        ),
        lessonStep(
          `Other triggers can sound the alarm. The second reading can be any integer from ${lo} through ${hi}, so each row has ${total} columns.`,
          act.appear("pairs.across"),
          act.appear("pairs.unit.x", true),
        ),
        lessonStep(
          `Pair each first reading with every second reading, including itself. The grid has ${silent} × ${total} = ${silent * total} squares.`,
          act.appear("pairs.product"),
        ),
      ],
    });
}

// One scale for the two divisor lists. Each mark is an actual multiple,
// with both rows extending at least to the first differing input.
export function multiples(
  a: number,
  b: number,
  lo: number,
  answer: number,
  xor: boolean,
) {
  const parts: Element[] = [];
  const end = Math.max(a, b, answer - lo);
  const x = (value: number) => ((value - lo) * 9) / end;
  const steps: Step[] = [];
  for (const [i, d] of [a, b].entries()) {
    const y = i === 0 ? 1 : -1;
    const ink = i === 0 ? "accent" : "warm";
    const dots = [];
    parts.push(
      {
        type: "segment",
        id: "axis" + i,
        from: [-0.25, y],
        to: [9.25, y],
        stroke: "grid",
        width: 2,
      },
      {
        type: "text",
        id: "divisor" + i,
        at: [0, y],
        offset: [-20, 0],
        align: [1, 0],
        color: ink,
        text: String(d),
        bold: true,
      },
    );
    const start = Math.ceil(lo / d) * d;
    for (let value = start; value <= lo + end; value += d) {
      const id = "m" + i + "v" + value;
      parts.push({ type: "point", id, at: [x(value), y], color: ink, r: 4 });
      dots.push(act.appear(id));
    }
    steps.push(
      lessonStep(
        `The first multiple of ${d} at or above ${lo} is ${start}.` +
          (dots.length === 1
            ? " It gives one dot in this range."
            : ` Add ${d} each time to place the next dot.`),
        act.highlight("divisor" + i),
        ...dots,
      ),
    );
  }
  parts.push({
    type: "text",
    id: "start",
    at: [0, -1.8],
    text: String(lo),
    align: [0, 0],
  });
  parts.push(
    {
      type: "text",
      id: "end",
      at: [9, -1.8],
      text: String(lo + end),
      align: [0, 0],
    },
    {
      type: "segment",
      id: "guide",
      from: [x(answer), 1.45],
      to: [x(answer), -1.45],
      stroke: "ink",
      dash: "dash",
      width: 1.4,
    },
    {
      type: "text",
      id: "match",
      at: [x(answer), 1.95],
      text: String(answer),
      align: [0, 0],
      bold: true,
    },
  );
  steps.push(
    lessonStep(
      xor
        ? `The first aligned dots occur at ${answer}. Both statements hold, so inclusive OR is true and exclusive OR is false.`
        : `The first unpaired dot occurs at ${answer}. Only $${answer % a === 0 ? "P" : "Q"}$ holds, so $${answer % a === 0 ? "P \\to Q" : "Q \\to P"}$ fails while its reverse holds.`,
      act.trace("guide"),
      act.appear("match"),
    ),
  );
  return scene(...parts).build({ title: "Multiples on the same scale", steps });
}
