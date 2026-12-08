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
  const rows = Math.ceil(n / columns);
  const panel = 2.4 + rows * 1.5;
  const arranged = (i: number, spread: number): Point => {
    const row = Math.floor(i / columns),
      col = i % columns;
    return [(row % 2 ? columns - 1 - col : col) * spread, -row * 1.5];
  };
  const before: Point[] = Array.from({ length: n }, (_, i) =>
    arrangement === "line-array" ? [(i * 6) / (n - 1), 0] : arranged(i, 2),
  );
  const after: Point[] = Array.from({ length: n }, (_, i) => {
    const p = recount
      ? before[i]!
      : arranged(i, arrangement === "rows" ? 1.35 : 2);
    return [
      p[0] + (arrangement === "scatter" ? r(-2, 2) / 10 : 0),
      p[1] - panel + (arrangement === "scatter" ? r(-2, 2) / 10 : 0),
    ];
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
  const key = `${n} ${noun}. Same number.`;
  const wrong = [
    `${n + 1} ${noun}. One more.`,
    `${n - 1} ${noun}. One fewer.`,
    `${2 * n} ${noun}. Twice as many.`,
  ];
  const result = choice(
    r,
    recount
      ? `Count the ${noun} this way, then that way. What stays the same?`
      : `${n} ${noun}. We move them. Which is true?`,
    key,
    wrong,
    [
      `Both pictures show the same ${n} ${noun}. No ${shape} comes or goes.`,
      recount
        ? `The first count visits each ${shape} once and ends at ${n}. Start at the other end and count each one once again.`
        : `Match each ${shape} in Before to the same ${shape} in After. Only its place changes.`,
      `The last count is ${n} in either order. One set shown twice is not two sets to add.`,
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
              : "Spreading the objects farther apart adds no object. Match each object between the pictures."
            : o.label === wrong[1]
              ? recount
                ? "Include the starting object. Changing direction removes no object."
                : "Moving objects closer together removes no object. Each object is still visible."
              : "These are two views of one set. Counting the set twice does not double its number of objects.",
        ]),
    );
  return result;
}
