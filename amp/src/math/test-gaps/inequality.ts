import { pick } from "../chain-kit";
import { shuffle } from "../distribution-practice";
import type { Point } from "../scene/spec";
import type { Random } from "../variation/axes";
import { choiceTask, drawn, need, tableTask, type TestGapEntry } from "./kit";

/**
 * Solutions of a linear inequality, or of two at once, from numbers alone:
 * a table whose every row works, a point that meets both, or the system one
 * point meets (A-REI.D.12; the SAT's linear inequalities items). No graph is
 * drawn, so the learner substitutes.
 */
type Op = "<" | ">" | "<=" | ">=";
interface Half {
  m: number;
  b: number;
  op: Op;
}
const OPS: readonly Op[] = ["<", ">", "<=", ">="];
const symbol = { "<": "<", ">": ">", "<=": "\\le", ">=": "\\ge" } as const;
const holds = ({ m, b, op }: Half, [x, y]: Point) => {
  const line = m * x + b;
  return op === "<"
    ? y < line
    : op === ">"
      ? y > line
      : op === "<="
        ? y <= line
        : y >= line;
};
const rule = ({ m, b }: Half) =>
  `${m === 1 ? "" : m === -1 ? "-" : m}x${b === 0 ? "" : b < 0 ? ` - ${-b}` : ` + ${b}`}`;
const text = (h: Half) => `y ${symbol[h.op]} ${rule(h)}`;
/** The right side worked out at x, with the numbers put in. */
const worked = (h: Half, x: number) =>
  `${h.m === 1 ? "" : h.m === -1 ? "-" : h.m}${h.m === 1 ? x : `(${x})`}${h.b === 0 ? "" : h.b < 0 ? ` - ${-h.b}` : ` + ${h.b}`} = ${h.m * x + h.b}`;
const half = (r: Random): Half => {
  const m = r(1, 7) * (r(0, 2) ? 1 : -1);
  const b = r(1, 15) * (r(0, 1) ? 1 : -1);
  return { m, b, op: pick(r, OPS) };
};
const strict = (h: Half) => h.op === "<" || h.op === ">";
const side = (h: Half) => (h.op.startsWith(">") ? 1 : -1);
const lineAt = (h: Half, x: number) => h.m * x + h.b;

const steps = (halves: Half[], rows: Point[]) =>
  rows.map(([x, y]) => {
    const parts = halves.map(
      (h) => `$${worked(h, x)}$, and $${y} ${symbol[h.op]} ${lineAt(h, x)}$`,
    );
    return `For $x = ${x}$: ${parts.join("; ")}. This row works.`;
  });

/** The first row of a table that fails, said with its numbers. */
function failure(halves: Half[], rows: Point[]): string {
  for (const [x, y] of rows)
    for (const h of halves)
      if (!holds(h, [x, y]))
        return y === lineAt(h, x)
          ? `The row with $x = ${x}$ gives $${y}$ on both sides of $${text(h)}$. Equal is not enough here.`
          : `Try the row with $x = ${x}$ in $${text(h)}$. The right side is $${lineAt(h, x)}$, and $${y}$ is on the wrong side of it.`;
  throw new Error("Need a failing row");
}

function tableOne(r: Random) {
  const h = half(r);
  const start = r(-4, 6);
  const gap = r(1, 4);
  const xs = [start, start + gap, start + 2 * gap];
  // How far each value stands from the line: right side, on it, wrong side.
  const used = new Set<number>();
  const at = (x: number, off: number): Point => {
    const y = lineAt(h, x) + off;
    need(!used.has(y) && Math.abs(y) < 100);
    used.add(y);
    return [x, y];
  };
  const good = () => side(h) * r(1, 9);
  const bad = () => (strict(h) && r(0, 1) ? 0 : -side(h) * r(1, 9));
  const make = (fails: boolean[]) =>
    xs.map((x, i) => at(x, fails[i] ? bad() : good()));
  const correct = make([false, false, false]);
  // One wrong row in each place, so every row has to be tried.
  const wrong = [0, 1, 2].map((k) =>
    make([0, 1, 2].map((i) => i === k || (r(0, 2) === 0 && i > k))),
  );
  return tableTask(r, {
    prompt: `Each table gives three pairs of values of $x$ and $y$. For which table are all three pairs solutions of $${text(h)}$?`,
    correct,
    wrong: wrong.map((rows) => ({ rows, feedback: failure([h], rows) })),
    hint: `Put one $x$ from a table into $${rule(h)}$ and compare the result with the $y$ beside it. One row that fails rules out the whole table.`,
    explanation: (name) => [
      `A pair is a solution when it makes $${text(h)}$ true. Every row of the table must do so.`,
      ...steps([h], correct),
      `${name} is right. Each of the other tables has a row that fails.`,
    ],
  });
}

/** Two lines with whole crossing and a region to stand in. */
function pairOf(r: Random): [Half, Half] {
  const f = half(r);
  const g = half(r);
  need(f.m !== g.m && f.b !== g.b);
  return [f, g];
}

function tableTwo(r: Random) {
  const pair = pairOf(r);
  const start = r(-3, 8);
  const gap = r(1, 4);
  const xs = [start, start + gap, start + 2 * gap];
  const used = new Set<number>();
  const draw = (x: number, wants: [boolean, boolean]): Point => {
    const near = pair.map((h) => lineAt(h, x));
    const options = Array.from({ length: 41 }, (_, i) => i - 20)
      .map((d): Point => [x, near[r(0, 1)]! + d])
      .filter(
        (p) =>
          !used.has(p[1]) &&
          Math.abs(p[1]) < 100 &&
          holds(pair[0], p) === wants[0] &&
          holds(pair[1], p) === wants[1],
      );
    need(options.length);
    const p = pick(r, options);
    used.add(p[1]);
    return p;
  };
  const correct = xs.map((x) => draw(x, [true, true]));
  // Two tables fail one inequality each; the third fails one in each half.
  const kinds: [boolean, boolean][] = shuffle(r, [
    [true, false],
    [false, true],
    r(0, 1) ? [true, false] : [false, true],
  ]);
  const places = shuffle(r, [0, 1, 2]);
  const wrong = kinds.map((kind, k) =>
    xs.map((x, i) => draw(x, i === places[k] ? kind : [true, true])),
  );
  return tableTask(r, {
    prompt: `Each table gives three pairs of values of $x$ and $y$. For which table are all three pairs solutions of the system $${text(pair[0])}$ and $${text(pair[1])}$?`,
    correct,
    wrong: wrong.map((rows) => ({ rows, feedback: failure(pair, rows) })),
    hint: `A pair must make both inequalities true. Put an $x$ into $${rule(pair[0])}$ and into $${rule(pair[1])}$, and compare the $y$ beside it with both results.`,
    explanation: (name) => [
      `A solution of the system makes both inequalities true. Every row of the table must do so.`,
      ...steps(pair, correct),
      `${name} is right. Each of the other tables has a row that fails one inequality.`,
    ],
  });
}

function pointBoth(r: Random) {
  const pair = pairOf(r);
  const some = (wants: [boolean, boolean]): Point => {
    for (let i = 0; i < 60; i++) {
      const p: Point = [r(-9, 12), r(-20, 20)];
      if (
        p[0] !== 0 &&
        holds(pair[0], p) === wants[0] &&
        holds(pair[1], p) === wants[1]
      )
        return p;
    }
    throw new Error("Need a point");
  };
  const points = [
    some([true, true]),
    some([true, false]),
    some([false, true]),
    some(r(0, 1) ? [false, false] : r(0, 1) ? [true, false] : [false, true]),
  ];
  const label = ([x, y]: Point) => `$(${x}, ${y})$`;
  need(new Set(points.map((p) => p[0])).size === 4);
  need(new Set(points.map((p) => p[1])).size === 4);
  const [x, y] = points[0]!;
  return choiceTask(r, {
    prompt: `Which point $(x, y)$ is a solution of the system $${text(pair[0])}$ and $${text(pair[1])}$?`,
    correct: label(points[0]!),
    keep: true,
    wrong: points.slice(1).map((p) => ({
      label: label(p),
      feedback: failure(pair, [p])
        .replace("the row with", "this point, with")
        .replace("The row with", "The point with"),
    })),
    hint: `Take one point. Put its $x$ into $${rule(pair[0])}$ and compare with its $y$. If that works, test $${rule(pair[1])}$ too.`,
    explanation: [
      `A solution of the system makes both inequalities true.`,
      `Try $(${x}, ${y})$ in the first: $${worked(pair[0], x)}$, and $${y} ${symbol[pair[0].op]} ${lineAt(pair[0], x)}$ is true.`,
      `Try it in the second: $${worked(pair[1], x)}$, and $${y} ${symbol[pair[1].op]} ${lineAt(pair[1], x)}$ is true.`,
      `Each other point makes at least one of the inequalities false.`,
    ],
  });
}

function systemOfPoint(r: Random) {
  const plain = r(0, 2) === 0;
  const x = r(2, 12) * (r(0, 1) ? 1 : -1);
  const y = r(2, 12) * (r(0, 1) ? 1 : -1);
  const cx = plain ? 0 : r(-10, 10);
  const cy = plain ? 0 : r(-10, 10);
  need(x !== cx && y !== cy && x !== y);
  need(plain || (cx !== 0 && cy !== 0 && cx !== cy));
  const sx = x > cx ? ">" : "<";
  const sy = y > cy ? ">" : "<";
  const other = { ">": "<", "<": ">" } as const;
  const label = (a: "<" | ">", b: "<" | ">") =>
    `$x ${a} ${cx}$ and $y ${b} ${cy}$`;
  const no = (name: "x" | "y", v: number, s: "<" | ">", c: number) =>
    `The point has $${name} = ${v}$, and $${v} ${s} ${c}$ is false.`;
  return choiceTask(r, {
    prompt: `The point $(${x}, ${y})$ is a solution of which system of inequalities?`,
    correct: label(sx, sy),
    keep: true,
    wrong: [
      {
        label: label(other[sx], sy),
        feedback: no("x", x, other[sx], cx),
      },
      {
        label: label(sx, other[sy]),
        feedback: no("y", y, other[sy], cy),
      },
      {
        label: label(other[sx], other[sy]),
        feedback: no("x", x, other[sx], cx),
      },
    ],
    hint: `In $(${x}, ${y})$ the first number is $x$ and the second is $y$. Compare each with the number in its own inequality.`,
    explanation: [
      `The point has $x = ${x}$ and $y = ${y}$.`,
      `Compare $x$ with $${cx}$: $${x} ${sx} ${cx}$. Compare $y$ with $${cy}$: $${y} ${sy} ${cy}$.`,
      `Both must hold in the system, so it is $x ${sx} ${cx}$ and $y ${sy} ${cy}$.`,
    ],
  });
}

const builders = {
  "table-solves-inequality": tableOne,
  "table-solves-system": tableTwo,
  "point-solves-system": pointBoth,
  "system-of-a-point": systemOfPoint,
} as const;
export const inequalityTasks: Record<string, TestGapEntry> = {
  "inequality-solution-point": {
    since: 2,
    tasks: Object.keys(builders),
    capabilities: ["single-choice-v1", "figure-choice-v1"],
    build: (r, task) => drawn(r, builders[task as keyof typeof builders]),
  },
};
