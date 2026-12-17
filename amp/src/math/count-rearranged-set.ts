import { choice, pick, type ClauseSurface } from "./clause-kit";
import type { Random } from "./variation/axes";
import type { Element, Point } from "./scene/spec";

export type CountModel = {
  n: number;
  shape: "dot" | "square";
  arrangement: "rows" | "line-array" | "scatter";
};
export function countRearranged(
  r: Random,
  task: string,
  fixed?: CountModel,
): ClauseSurface {
  const recount = task === "recount-order";
  const arrangement =
    fixed?.arrangement ??
    (recount ? "rows" : pick(r, ["rows", "line-array", "scatter"] as const));
  const n = fixed?.n ?? r(3, arrangement === "rows" ? 20 : 10);
  const shape = fixed?.shape ?? pick(r, ["dot", "square"] as const);
  const noun = shape === "dot" ? "dots" : "squares";
  const columns = n <= 6 ? 3 : 4;
  const arranged = (i: number, spread: number): Point => {
    const row = Math.floor(i / columns),
      col = i % columns;
    return [(row % 2 ? columns - 1 - col : col) * spread, -row * 1.5];
  };
  // A real scatter: n of the 20 cells of a 5 × 4 field, each nudged off its
  // centre, so no row or column survives. Cells keep objects apart.
  const scattered = (): Point[] => {
    const cells = Array.from({ length: 20 }, (_, i) => i);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = r(0, i);
      [cells[i], cells[j]] = [cells[j]!, cells[i]!];
    }
    const points: Point[] = cells
      .slice(0, n)
      .sort((a, b) => a - b)
      .map((c) => [
        (c % 5) * 1.5 + r(-3, 3) / 10,
        -Math.floor(c / 5) * 1.3 + r(-3, 3) / 10,
      ]);
    const top = Math.max(...points.map((p) => p[1]));
    return points.map(([x, y]) => [x, y - top]);
  };
  const before: Point[] =
    arrangement === "line-array"
      ? Array.from({ length: n }, (_, i) => [(i * 6) / (n - 1), 0])
      : arrangement === "scatter"
        ? scattered()
        : Array.from({ length: n }, (_, i) => arranged(i, 2));
  // The After picture starts below the lowest Before object, so a one-row
  // Before picture leaves no empty band on a phone.
  const panel = 2.4 - Math.min(...before.map((p) => p[1]));
  const after: Point[] = Array.from({ length: n }, (_, i) => {
    const p = recount
      ? before[i]!
      : arranged(i, arrangement === "line-array" ? 2 : 1.35);
    return [p[0], p[1] - panel];
  });
  const elements: Element[] = [
    {
      type: "text",
      at: [0, 1.2],
      text: recount ? "Count this way" : "Before",
      align: [-1, 0],
      bold: true,
      font: "sans",
    },
    {
      type: "text",
      at: [0, 1.2 - panel],
      text: recount ? "Count that way" : "After",
      align: [-1, 0],
      bold: true,
      font: "sans",
    },
  ];
  for (const [name, points] of [
    ["before", before],
    ["after", after],
  ] as const) {
    points.forEach((at, i) =>
      elements.push({
        type: "point",
        id: `${name}-${i}`,
        at,
        shape,
        r: 7,
        color: ["accent", "warm", "gold"][i % 3] as "accent" | "warm" | "gold",
      }),
    );
  }
  if (recount) {
    before.forEach((at, i) =>
      elements.push({
        type: "text",
        id: `count-${i}`,
        at: [at[0], at[1] + 0.48],
        text: String(i + 1),
        size: "sm",
      }),
    );
    const a = before[0]!,
      b = after[n - 1]!,
      previous = after[n - 2]!;
    elements.push({
      type: "segment",
      from: [a[0] - 0.9, a[1]],
      to: [a[0] - 0.3, a[1]],
      arrow: "end",
      stroke: "ink",
    });
    const dx = previous[0] - b[0],
      dy = previous[1] - b[1],
      length = Math.hypot(dx, dy);
    elements.push({
      type: "segment",
      from: [b[0] - (dx / length) * 0.9, b[1] - (dy / length) * 0.9],
      to: [b[0] - (dx / length) * 0.3, b[1] - (dy / length) * 0.3],
      arrow: "end",
      stroke: "ink",
    });
  }
  // Plain counts: few words for a kindergartner, and no fixed phrase such
  // as "Same number" that marks the key on every instance.
  const key = `${n} ${noun}`;
  const wrong = [`${n + 1} ${noun}`, `${n - 1} ${noun}`, `${2 * n} ${noun}`];
  const result = choice(
    r,
    recount
      ? `Count this way. Then count that way. How many ${noun}?`
      : `${n} ${noun}. We move them. How many ${noun} now?`,
    key,
    wrong,
    [
      `Both pictures show the same ${n} ${noun}. No ${shape} comes or goes.`,
      recount
        ? `The first count visits each ${shape} once and ends at ${n}. Start at the other end and count each one once again.`
        : `Match each ${shape} in Before to the same ${shape} in After. Only its place changes.`,
      recount
        ? `The last count is ${n} in either order. One set shown twice is not two sets to add.`
        : `Moving the ${noun} does not change how many there are. One set shown twice is not two sets to add.`,
    ],
    recount
      ? `The first picture starts counting at 1. Does starting at the other end add or remove a ${shape}?`
      : `Look at the ${n} ${noun}. Did a ${shape} come or go?`,
    {
      kind: "scene",
      scene: {
        v: 1,
        width: 320,
        maxHeight: 560,
        title: "One collection shown twice",
        elements,
      },
    },
  );
  if (result.response.kind === "choice")
    result.choiceFeedback = Object.fromEntries(
      result.response.options
        .filter((o) => o.id !== result.answer)
        .map((o) => [
          o.id,
          o.label === wrong[0]
            ? recount
              ? "Count the starting object once, not twice. Changing direction adds no object."
              : "Moving the objects adds no object. Match each object in Before to one in After."
            : o.label === wrong[1]
              ? recount
                ? "Include the starting object. Changing direction removes no object."
                : "Moving the objects removes no object. Each one is still in the After picture."
              : "These are two views of one set. Counting the set twice does not double its number of objects.",
        ]),
    );
  return result;
}
