import { gcd, pick } from "../chain-kit";
import { shuffle } from "../distribution-practice";
import type { Random } from "../variation/axes";
import { choiceTask, drawn, need, type TestGapEntry, type Wrong } from "./kit";
import { joined } from "./terms";

/**
 * Where a line meets a parabola or a circle, answered as ordered pairs
 * (A-REI.C.7): both numbers of the pair have to be right, and a fraction, a
 * vertical line, a shared expression or a circle off the origin can be in it.
 */
interface Q {
  n: number;
  d: number;
}
const q = (n: number, d = 1): Q => {
  const g = gcd(n, d) * (d < 0 ? -1 : 1);
  return { n: n / g, d: d / g };
};
const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
const neg = (a: Q) => q(-a.n, a.d);
const tex = (a: Q) =>
  a.d === 1
    ? `${a.n}`
    : `${a.n < 0 ? "-" : ""}\\frac{${Math.abs(a.n)}}{${a.d}}`;
const pair = (x: Q, y: Q) => `$\\left(${tex(x)}, ${tex(y)}\\right)$`;
const inside = (a: Q) =>
  a.n < 0 || a.d > 1 ? `\\left(${tex(a)}\\right)` : tex(a);

function lineAndParabola(r: Random) {
  // a(x - p)(x - s/t) = 0 where the curve and the line meet.
  const t = pick(r, [1, 1, 2, 2, 3]);
  const p = r(-6, 6);
  const s = r(-9, 9);
  need(gcd(s, t) === 1 && s !== p * t);
  const a = t * (r(0, 3) ? 1 : -1);
  const sign = a / t;
  const m = r(-6, 6);
  const c = r(-9, 9);
  need(m !== 0);
  // t x² - (pt + s) x + ps, times the sign, plus the line.
  const [A, B, C] = [a, -sign * (p * t + s) + m, sign * p * s + c];
  need(Math.abs(B) <= 20 && Math.abs(C) <= 40 && B !== 0 && C !== 0);
  const line = (x: Q) => add(mul(q(m), x), q(c));
  const curve = (x: Q) => add(add(mul(q(A), mul(x, x)), mul(q(B), x)), q(C));
  const roots = [q(p), q(s, t)];
  const asked = t > 1 ? roots[r(0, 2) ? 1 : 0]! : pick(r, roots);
  const other = asked === roots[0] ? roots[1]! : roots[0]!;
  const y = line(asked);
  need(asked.n !== 0 && y.n !== 0);
  const meets = (x: Q, v: Q) =>
    tex(line(x)) === tex(v) && tex(curve(x)) === tex(v);
  const checks = (x: Q, v: Q) => {
    const [l, k] = [line(x), curve(x)];
    return tex(l) === tex(v)
      ? `This point is on the line, but at $x = ${tex(x)}$ the parabola is at $y = ${tex(k)}$.`
      : tex(k) === tex(v)
        ? `This point is on the parabola, but at $x = ${tex(x)}$ the line is at $y = ${tex(l)}$.`
        : `At $x = ${tex(x)}$ the line is at $y = ${tex(l)}$, not $${tex(v)}$.`;
  };
  const near: [Q, Q][] = [
    [neg(asked), line(neg(asked))],
    [neg(asked), y],
    [asked, neg(y)],
    [y, asked],
    [asked, line(other)],
    [other, y],
    [neg(other), line(neg(other))],
    [q(0), q(c)],
    [q(0), q(C)],
  ];
  const wrong: Wrong[] = near
    .filter(([x, v]) => !meets(x, v))
    .map(([x, v]) => ({ label: pair(x, v), feedback: checks(x, v) }));
  const names = r(0, 1) ? { l: "f(x)", k: "g(x)" } : { l: "y", k: "y" };
  const L = joined([
    [m, "x"],
    [c, ""],
  ]);
  const K = joined([
    [A, "x^2"],
    [B, "x"],
    [C, ""],
  ]);
  const diff = joined([
    [A, "x^2"],
    [B - m, "x"],
    [C - c, ""],
  ]);
  return choiceTask(r, {
    prompt:
      names.l === "y"
        ? `Which ordered pair $(x, y)$ is a solution of the system $y = ${L}$ and $y = ${K}$?`
        : `The graphs of $f(x) = ${L}$ and $g(x) = ${K}$ meet at two points. Which of these is one of the points?`,
    correct: pair(asked, y),
    wrong,
    hint: `At a common point both rules give the same $y$. Set $${K}$ equal to $${L}$ and move everything to one side.`,
    explanation: [
      `Where the graphs meet, both rules give the same value: $${K} = ${L}$.`,
      `Subtract $${L}$ from both sides: $${diff} = 0$.`,
      `Its solutions are $x = ${tex(roots[0]!)}$ and $x = ${tex(roots[1]!)}$. Put each into $${joined(
        [[B - m, "x"]],
      )}$ and the other terms to check that they add to 0.`,
      `For $x = ${tex(asked)}$, the line gives $y = ${m === 1 ? inside(asked) : `${m === -1 ? "-" : m}(${tex(asked)})`}${c === 0 ? "" : c < 0 ? ` - ${-c}` : ` + ${c}`} = ${tex(y)}$. The point is ${pair(asked, y)}.`,
    ],
  });
}

function verticalLine(r: Random) {
  const h = r(1, 9) * (r(0, 1) ? 1 : -1);
  const k = r(-9, 9);
  const a = pick(r, [1, 1, 2, 3, -1, -2]);
  const at = r(-8, 9);
  need(at !== h && at !== 0 && k !== 0);
  const y = a * (at - h) ** 2 + k;
  need(Math.abs(y) <= 150 && y !== at);
  const form = `${a === 1 ? "" : a === -1 ? "-" : a}(x ${h < 0 ? "+" : "-"} ${Math.abs(h)})^2 ${k < 0 ? "-" : "+"} ${Math.abs(k)}`;
  const slip = (v: number, why: string): Wrong => ({
    label: pair(q(at), q(v)),
    feedback: why,
  });
  const wrong: Wrong[] = [
    slip(
      a * (at + h) ** 2 + k,
      `Inside the parentheses is $${at} ${h < 0 ? "+" : "-"} ${Math.abs(h)} = ${at - h}$. Check the sign.`,
    ),
    slip(
      a * (at - h) ** 2,
      `The last step is left out: ${k < 0 ? "subtract" : "add"} ${Math.abs(k)}.`,
    ),
    slip(
      a * 2 * (at - h) + k,
      `$(${at - h})^2$ is $${at - h}$ times itself, not $${at - h}$ times 2.`,
    ),
    {
      label: pair(q(y), q(at)),
      feedback: `The first number of the pair is $x$, and $x = ${at}$.`,
    },
    {
      label: pair(q(h), q(k)),
      feedback: `This is the turning point of the parabola. It is not on the line $x = ${at}$.`,
    },
    slip(
      k,
      `This is the height where $x = ${h}$. Put $x = ${at}$ into the rule.`,
    ),
  ].filter((w) => w.label !== pair(q(at), q(y)));
  return choiceTask(r, {
    prompt: `In the $xy$-plane, the graphs of $x = ${at}$ and $y = ${form}$ meet at the point $(x, y)$. What is this point?`,
    correct: pair(q(at), q(y)),
    wrong,
    hint: `Every point on the line $x = ${at}$ has the same first number. Put that number into $${form}$.`,
    explanation: [
      `Every point on the line $x = ${at}$ has $x$-coordinate $${at}$. So $x$ is known.`,
      `Put it into the parabola: $y = ${form.replace("x", inside(q(at)))}$.`,
      `Inside the parentheses is $${at - h}$, and its square is $${(at - h) ** 2}$. So $y = ${a === 1 ? "" : `${a} \\times `}${(at - h) ** 2} ${k < 0 ? "-" : "+"} ${Math.abs(k)} = ${y}$.`,
      `The graphs meet at ${pair(q(at), q(y))}.`,
    ],
  });
}

function sharedSquare(r: Random) {
  const a = r(1, 12) * (r(0, 1) ? 1 : -1);
  const total = r(2, 15) * (r(0, 2) ? 1 : -1);
  const x = total - a;
  const y = total * total;
  need(x !== 0 && x !== total && Math.abs(x) !== Math.abs(a));
  const part = `x ${a < 0 ? "-" : "+"} ${Math.abs(a)}`;
  const made: [number, number, string][] = [
    [
      total + a,
      y,
      `Put $x = ${total + a}$ into $${part} = ${total}$. The left side is $${total + 2 * a}$.`,
    ],
    [
      x,
      x * x,
      `The second equation squares $${part}$, not $x$. And $${part}$ is $${total}$.`,
    ],
    [
      x,
      2 * total,
      `$${total}$ squared is $${total}$ times itself, not times 2.`,
    ],
    [
      total + a,
      2 * total,
      `Check the first equation: with $x = ${total + a}$ the left side is $${total + 2 * a}$.`,
    ],
    [total, y, `$${total}$ is the value of $${part}$, not of $x$.`],
    [
      x,
      total,
      `$y$ is the square of $${part}$, so it is the square of $${total}$.`,
    ],
    [
      total + a,
      (total + a) ** 2,
      `Check the first equation: with $x = ${total + a}$ the left side is $${total + 2 * a}$.`,
    ],
  ];
  return choiceTask(r, {
    prompt: `Which ordered pair $(x, y)$ is the solution of the system $${part} = ${total}$ and $y = (${part})^2$?`,
    correct: pair(q(x), q(y)),
    wrong: made
      .filter(([u, v]) => u !== x || v !== y)
      .map(([u, v, why]) => ({ label: pair(q(u), q(v)), feedback: why })),
    hint: `Both equations hold the same part, $${part}$. The first one tells you its value. Use that in the second.`,
    explanation: [
      `The part $${part}$ is in both equations. The first says that it equals $${total}$.`,
      `Put $${total}$ in its place in the second: $y = ${total < 0 ? `(${total})` : total}^2 = ${y}$.`,
      `From the first equation, $x = ${total} ${a < 0 ? "+" : "-"} ${Math.abs(a)} = ${x}$.`,
      `The solution is ${pair(q(x), q(y))}.`,
    ],
  });
}

const RADII: Record<number, [number, number][]> = {
  5: [
    [3, 4],
    [4, 3],
    [5, 0],
    [0, 5],
  ],
  10: [
    [6, 8],
    [8, 6],
    [10, 0],
    [0, 10],
  ],
  13: [
    [5, 12],
    [12, 5],
    [13, 0],
    [0, 13],
  ],
};
function shiftedCircle(r: Random) {
  const R = pick(r, [5, 5, 10, 13]);
  const [h, k] = r(0, 1)
    ? r(0, 1)
      ? [r(1, 7) * (r(0, 1) ? 1 : -1), 0]
      : [0, r(1, 7) * (r(0, 1) ? 1 : -1)]
    : [r(1, 6) * (r(0, 1) ? 1 : -1), r(1, 6) * (r(0, 1) ? 1 : -1)];
  const onCircle = RADII[R]!.flatMap(([x, y]) => [
    [x, y],
    [-x, y],
    [x, -y],
    [-x, -y],
  ]) as [number, number][];
  const [P, S] = shuffle(r, onCircle) as [[number, number], [number, number]];
  need(P[0] !== S[0] && P[1] !== S[1]);
  // The line through both points, with small whole numbers.
  const g = gcd(S[1] - P[1], S[0] - P[0]);
  let [a, b] = [(S[1] - P[1]) / g, -(S[0] - P[0]) / g];
  if (a < 0) [a, b] = [-a, -b];
  need(a <= 4 && Math.abs(b) <= 4);
  type Pt = [number, number];
  const real: [Pt, Pt] = [
    [P[0] + h, P[1] + k],
    [S[0] + h, S[1] + k],
  ];
  const c = a * real[0][0] + b * real[0][1];
  const line = joined([
    [a, "x"],
    [b, "y"],
  ]);
  const moved = (v: string, by: number) =>
    by === 0 ? `${v}^2` : `(${v} ${by < 0 ? "+" : "-"} ${Math.abs(by)})^2`;
  const show = (pts: Pt[]) =>
    [...pts]
      .sort((u, v) => u[0] - v[0] || u[1] - v[1])
      .map(([x, y]) => `$(${x}, ${y})$`)
      .join(" and ");
  const good = ([x, y]: Pt) =>
    (x - h) ** 2 + (y - k) ** 2 === R * R && a * x + b * y === c;
  const map = (f: (p: Pt) => Pt) => real.map(f) as Pt[];
  const sets: Pt[][] = [
    map(([x, y]) => [x - 2 * h, y - 2 * k]),
    map(([x, y]) => [x - h, y - k]),
    map(([x, y]) => [y, x]),
    map(([x, y]) => [x, 2 * k - y]),
    map(([x, y]) => [2 * h - x, y]),
    [real[0], [real[1][0], 2 * k - real[1][1]]],
    [real[1], [2 * h - real[0][0], real[0][1]]],
  ];
  const wrong: Wrong[] = sets
    .filter((pts) => !pts.every(good))
    .map((pts) => {
      const bad = pts.find((p) => !good(p))!;
      const [x, y] = bad;
      const off = a * x + b * y !== c;
      return {
        label: show(pts),
        feedback: off
          ? `Test $(${x}, ${y})$ on the line: $${line}$ gives $${a * x + b * y}$, not $${c}$.`
          : `Test $(${x}, ${y})$ on the circle: the squares add to $${(x - h) ** 2 + (y - k) ** 2}$, not $${R * R}$.`,
      };
    });
  need(show(real).length);
  return choiceTask(r, {
    prompt: `Which two points are the solutions of the system $${moved("x", h)} + ${moved("y", k)} = ${R * R}$ and $${line} = ${c}$?`,
    correct: show(real),
    wrong,
    hint: `A solution must be on the line and on the circle. Start with the line: does $${line}$ equal $${c}$ for both points of a choice?`,
    explanation: [
      `The circle has its center at $(${h}, ${k})$ and radius $${R}$. Both points must be on it and on the line.`,
      ...real.map(
        ([x, y]) =>
          `For $(${x}, ${y})$: the line gives $${a * x + b * y}$. The circle gives $${(x - h) ** 2} + ${(y - k) ** 2} = ${R * R}$. Both are right.`,
      ),
      "A line meets a circle in at most two points, so these are all of them.",
    ],
  });
}

/** A line and a relation that subtracts squares: only one listed pair fits. */
function squaresApart(r: Random) {
  const x = r(2, 9) * (r(0, 1) ? 1 : -1);
  const y = r(1, 8) * (r(0, 1) ? 1 : -1);
  const gap = x * x - y * y;
  need(gap !== 0);
  const [a, b] = [r(1, 4), r(1, 3) * (r(0, 1) ? 1 : -1)];
  const c = a * x + b * y;
  need(c !== 0 && x !== y);
  const line = joined([
    [a, "x"],
    [b, "y"],
  ]);
  const near: [number, number][] = [
    [x, -y],
    [-x, y],
    [-x, -y],
    [y, x],
    [x + b, y - a],
    [x - b, y + a],
    [x + 2 * b, y - 2 * a],
  ];
  const wrong: Wrong[] = near
    .filter(([u, v]) => a * u + b * v !== c || u * u - v * v !== gap)
    .map(([u, v]) => ({
      label: pair(q(u), q(v)),
      feedback:
        a * u + b * v !== c
          ? `Test it on the line: $${line}$ gives $${a * u + b * v}$, not $${c}$.`
          : `It is on the line, but $x^2 - y^2$ gives $${u * u - v * v}$, not $${gap}$.`,
    }));
  return choiceTask(r, {
    prompt: `Which ordered pair $(x, y)$ is a solution of the system $x^2 - y^2 = ${gap}$ and $${line} = ${c}$?`,
    correct: pair(q(x), q(y)),
    wrong,
    hint: `A solution makes both equations true. Test a pair in $${line} = ${c}$ first. If it fits, square both numbers and subtract.`,
    explanation: [
      "A pair must make both equations true.",
      `For ${pair(q(x), q(y))}, the line gives $${line} = ${c}$. That is right.`,
      `The other gives $${x * x} - ${y * y} = ${gap}$. That is right too.`,
      "Each other pair fails in at least one of the equations.",
    ],
  });
}

const pairs = {
  "line-parabola-pair": lineAndParabola,
  "vertical-line-parabola": verticalLine,
  "shared-square-pair": sharedSquare,
} as const;
export const curveTasks: Record<string, TestGapEntry> = {
  "nonlinear-system-solve": {
    since: 4,
    tasks: Object.keys(pairs),
    capabilities: ["single-choice-v1"],
    build: (r, task) => drawn(r, pairs[task as keyof typeof pairs]),
  },
  "circle-line-system": {
    since: 2,
    tasks: ["shifted-circle-points", "squares-apart-pair"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(r, task === "shifted-circle-points" ? shiftedCircle : squaresApart),
  },
};
