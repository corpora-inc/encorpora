import { mixedTex, pick } from "../chain-kit";
import { graph } from "../scene/author";
import type { Point } from "../scene/spec";
import type { Random } from "../variation/axes";
import { choiceTask, drawn, need, picture, type TestGapEntry } from "./kit";

/**
 * The coordinate rule of one motion, as one choice (8.G.A.3; TEKS 8.3.C and
 * 8.10.C): a translation drawn on a grid or told in words, a rotation about
 * the origin, a dilation about the origin.
 */
const arrow = (x: string, y: string) => `$(x, y) \\to (${x}, ${y})$`;
const shift = (v: "x" | "y", n: number) =>
  n === 0 ? v : n < 0 ? `${v} - ${-n}` : `${v} + ${n}`;
const NAMES = [
  ["P", "Q", "R"],
  ["J", "K", "L"],
  ["A", "B", "C"],
  ["D", "E", "F"],
] as const;

/** A small triangle with whole corners and three different sides. */
function triangle(r: Random, lo: number, hi: number, least = 6): Point[] {
  const pts = [0, 1, 2].map((): Point => [r(lo, hi), r(lo, hi)]);
  const [a, b, c] = pts as [Point, Point, Point];
  const twice = Math.abs(
    (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]),
  );
  need(twice >= least && twice <= 24);
  return pts;
}
const spread = (pts: Point[], gap: number) =>
  pts.every((p, i) =>
    pts.every((q, j) => i >= j || Math.hypot(p[0] - q[0], p[1] - q[1]) >= gap),
  );
function planeOf(before: Point[], after: Point[], names: readonly string[]) {
  const reach = Math.max(
    6,
    ...[...before, ...after].flat().map((v) => Math.abs(v) + 1),
  );
  need(reach <= 10);
  const g = graph({
    x: [-reach, reach],
    y: [-reach, reach],
    grid: 1,
    tick: 2,
    axisNames: ["x", "y"],
  });
  for (const [pts, dash] of [
    [before, "solid"],
    [after, "dash"],
  ] as const)
    pts.forEach((p, i) => {
      const next = pts[(i + 1) % 3]!;
      const color = dash === "solid" ? ("accent" as const) : ("warm" as const);
      g.segment(p, next, { dash, color });
      g.point(p[0], p[1], `${names[i]}${dash === "dash" ? "′" : ""}`, {
        color,
      });
    });
  return picture(g.scene({ width: 340, maxHeight: 340 }));
}
const primes = (n: readonly string[]) => n.map((c) => `${c}'`).join("");

function translation(r: Random) {
  const a = r(1, 9) * (r(0, 1) ? 1 : -1);
  const b = r(1, 9) * (r(0, 1) ? 1 : -1);
  need(Math.abs(a) !== Math.abs(b));
  const one = r(0, 2) === 0;
  const [dx, dy] = one ? (r(0, 1) ? [a, 0] : [0, b]) : [a, b];
  const rule = (p: number, q: number) => arrow(shift("x", p), shift("y", q));
  const names = pick(r, NAMES);
  const [across, up] = [
    `${Math.abs(dx)} ${Math.abs(dx) === 1 ? "unit" : "units"} ${dx > 0 ? "right" : "left"}`,
    `${Math.abs(dy)} ${Math.abs(dy) === 1 ? "unit" : "units"} ${dy > 0 ? "up" : "down"}`,
  ];
  const move = [dx ? across : "", dy ? up : ""].filter(Boolean).join(" and ");
  const signs =
    "Right and up add to a coordinate. Left and down subtract from it.";
  const wrong = one
    ? [
        {
          label: rule(-dx, -dy),
          feedback: `This moves the other way. ${signs}`,
        },
        {
          label: rule(dy, dx),
          feedback:
            "The first coordinate tells how far left or right. The second tells how far up or down.",
        },
        {
          label: rule(-dy, -dx),
          feedback:
            "This changes the wrong coordinate and moves the other way.",
        },
      ]
    : [
        { label: rule(-dx, dy), feedback: `Check left and right. ${signs}` },
        { label: rule(dx, -dy), feedback: `Check up and down. ${signs}` },
        {
          label: rule(-dx, -dy),
          feedback: `Both moves go the other way. ${signs}`,
        },
      ];
  const drawnOne = r(0, 2) > 0;
  const name = names.join("");
  if (!drawnOne)
    return choiceTask(r, {
      prompt: `Triangle $${name}$ is translated ${move} to make triangle $${primes(names)}$. Which rule describes the translation?`,
      correct: rule(dx, dy),
      wrong,
      keep: true,
      hint: `The move is ${move}. Which coordinate changes when a point moves left or right, and which when it moves up or down?`,
      explanation: [
        `A move left or right changes the $x$-coordinate. A move up or down changes the $y$-coordinate.`,
        signs,
        `Moving ${move} gives the rule ${rule(dx, dy)}.`,
      ],
    });
  const before = triangle(r, -6, 6);
  const after = before.map(([x, y]): Point => [x + dx, y + dy]);
  need(spread([...before, ...after], 1.4));
  const [p, q] = [before[0]!, after[0]!];
  return choiceTask(r, {
    prompt: `Triangle $${name}$ is translated to make triangle $${primes(names)}$, as shown on the grid. Which rule describes the translation?`,
    correct: rule(dx, dy),
    wrong,
    keep: true,
    hint: `Follow one corner: from $${names[0]}(${p[0]}, ${p[1]})$ to $${names[0]}'$. How many units does it go left or right, and how many up or down?`,
    explanation: [
      `Every corner moves the same way, so one corner is enough. Take $${names[0]}(${p[0]}, ${p[1]})$ and $${names[0]}'(${q[0]}, ${q[1]})$.`,
      `The move is ${move}. ${signs}`,
      `The rule is ${rule(dx, dy)}. Check: it takes $(${p[0]}, ${p[1]})$ to $(${q[0]}, ${q[1]})$.`,
    ],
    figure: planeOf(before, after, names),
  });
}

type Turn = 90 | 180 | 270;
/** Counterclockwise about the origin. */
const turned = (d: Turn, [x, y]: Point): Point =>
  d === 90 ? [-y, x] : d === 180 ? [-x, -y] : [y, -x];
const turnRule = {
  90: arrow("-y", "x"),
  180: arrow("-x", "-y"),
  270: arrow("y", "-x"),
};
function rotation(r: Random) {
  const ccw = pick(r, [90, 270, 90, 270, 180] as const);
  const clockwise = r(0, 1) === 1;
  const said = clockwise ? 360 - ccw : ccw;
  const dir = clockwise ? "clockwise" : "counterclockwise";
  const names = pick(r, NAMES);
  const corner: Point = [r(2, 9), r(1, 8)];
  need(corner[0] !== corner[1]);
  const image = turned(ccw, corner);
  const [x, y] = corner;
  const said2 = (label: string, p: Point, why: string) => ({
    label,
    feedback: `This takes $(${x}, ${y})$ to $(${p[0]}, ${p[1]})$. ${why}`,
  });
  const pool = [
    said2(
      turnRule[90],
      [-y, x],
      "That is a turn of $90^\\circ$ counterclockwise.",
    ),
    said2(turnRule[180], [-x, -y], "That is a half turn, $180^\\circ$."),
    said2(
      turnRule[270],
      [y, -x],
      "That is a turn of $270^\\circ$ counterclockwise, or $90^\\circ$ clockwise.",
    ),
    said2(
      arrow("y", "x"),
      [y, x],
      "That is a reflection across the line $y = x$, not a turn.",
    ),
    said2(
      arrow("-y", "-x"),
      [-y, -x],
      "That is a reflection across the line $y = -x$, not a turn.",
    ),
    said2(
      arrow("x", "-y"),
      [x, -y],
      "That is a reflection across the $x$-axis.",
    ),
    said2(
      arrow("-x", "y"),
      [-x, y],
      "That is a reflection across the $y$-axis.",
    ),
  ].filter((w) => w.label !== turnRule[ccw]);
  const quadrant = (p: Point) =>
    p[0] > 0
      ? p[1] > 0
        ? "upper right"
        : "lower right"
      : p[1] > 0
        ? "upper left"
        : "lower left";
  return choiceTask(r, {
    prompt: `Triangle $${names.join("")}$ has a corner at $${names[0]}(${x}, ${y})$. The triangle is rotated $${said}^\\circ$ ${dir} about the origin to make triangle $${primes(names)}$. Which rule describes the rotation?`,
    correct: turnRule[ccw],
    wrong: pool,
    hint: `Turn the page $${said}^\\circ$ ${dir} and follow $(${x}, ${y})$. It starts in the upper right quarter. In which quarter does it land?`,
    explanation: [
      `The point $(${x}, ${y})$ starts in the upper right quarter of the plane. A turn of $${said}^\\circ$ ${dir} takes it to the ${quadrant(image)} quarter.`,
      ccw === 180
        ? "A half turn keeps each distance from the axes and changes both signs."
        : "A quarter turn, or three of them, swaps the distances from the two axes. So $x$ and $y$ trade places, and one of them changes sign.",
      `The image is $(${image[0]}, ${image[1]})$, so the rule is ${turnRule[ccw]}.`,
    ],
  });
}

const FACTORS = [
  [2, 1],
  [3, 1],
  [4, 1],
  [5, 1],
  [6, 1],
  [1, 2],
  [1, 3],
  [1, 4],
  [2, 3],
  [3, 2],
  [3, 4],
  [4, 3],
  [5, 2],
  [2, 5],
] as const;
const DRAWN = FACTORS.filter(([n, d]) => Math.max(n, d) <= 4);
const num = (n: number, d: number) => (d === 1 ? `${n}` : `\\frac{${n}}{${d}}`);
function dilationWrongs(n: number, d: number) {
  const k = num(n, d);
  const back = num(d, n);
  const add =
    d === 1 ? `${n}` : mixedTex(Math.floor(n / d), n % d, d).replace(/^0/, "");
  return [
    {
      label: arrow(`${back}x`, `${back}y`),
      feedback: `This multiplies by $${back}$, which goes from the image back to the first figure.`,
    },
    {
      label: arrow(`x + ${add}`, `y + ${add}`),
      feedback:
        "Adding slides the figure and keeps its size. A dilation multiplies both coordinates.",
    },
    {
      label: arrow(`${k}x`, "y"),
      feedback:
        "This stretches the figure in one direction only. A dilation multiplies both coordinates.",
    },
    {
      label: arrow("x", `${k}y`),
      feedback:
        "This stretches the figure in one direction only. A dilation multiplies both coordinates.",
    },
    {
      label: arrow(`${k}x`, `${back}y`),
      feedback: "Both coordinates are multiplied by the same scale factor.",
    },
    {
      label: arrow(`x - ${add}`, `y - ${add}`),
      feedback:
        "Subtracting slides the figure and keeps its size. A dilation multiplies both coordinates.",
    },
    {
      label: arrow(`${back}x`, "y"),
      feedback:
        "Both coordinates are multiplied, by new length over old length.",
    },
  ];
}
function dilationDrawn(r: Random) {
  const [n, d] = pick(r, DRAWN);
  const reach = Math.floor(9 / Math.max(n, d));
  // One small triangle, d times and n times as large.
  const core = triangle(r, -reach, reach, 3);
  const before = core.map(([x, y]): Point => [x * d, y * d]);
  const after = core.map(([x, y]): Point => [x * n, y * n]);
  need(spread([...before, ...after], 1));
  const names = pick(r, NAMES);
  const i = before.findIndex(([x, y]) => x !== 0 && y !== 0);
  need(i >= 0);
  const [p, q] = [before[i]!, after[i]!];
  const k = num(n, d);
  return choiceTask(r, {
    prompt: `Triangle $${names.join("")}$ is dilated with the origin as the center to make triangle $${primes(names)}$, as shown on the grid. Which rule describes the dilation?`,
    correct: arrow(`${k}x`, `${k}y`),
    wrong: dilationWrongs(n, d),
    hint: `Read one corner before and after. $${names[i]}$ is at $(${p[0]}, ${p[1]})$. What number multiplies each coordinate to give $${names[i]}'$?`,
    explanation: [
      `A dilation with its center at the origin multiplies both coordinates of every point by the same number, the scale factor.`,
      `Take $${names[i]}(${p[0]}, ${p[1]})$ and $${names[i]}'(${q[0]}, ${q[1]})$. Divide new by old: $${q[0]} \\div ${p[0] < 0 ? `(${p[0]})` : p[0]} = ${k}$ and $${q[1]} \\div ${p[1] < 0 ? `(${p[1]})` : p[1]} = ${k}$.`,
      `The rule is ${arrow(`${k}x`, `${k}y`)}.`,
    ],
    figure: planeOf(before, after, names),
  });
}
const SHAPES = ["Triangle", "Rectangle", "Trapezoid", "Pentagon", "Hexagon"];
function dilationTold(r: Random) {
  const [n, d] = pick(r, FACTORS);
  const k = num(n, d);
  const shape = pick(r, SHAPES);
  const bySide = r(0, 1) === 1;
  const old = d * r(2, 9);
  const now = (old * n) / d;
  need(old !== n && now !== n);
  const given = bySide
    ? `One side of the first figure is ${old} units long. The matching side of the image is ${now} units long.`
    : `The scale factor is $${k}$.`;
  return choiceTask(r, {
    prompt: `${shape} 1 is dilated with the origin as the center to make ${shape.toLowerCase()} 2. ${given} Which rule describes the dilation?`,
    correct: arrow(`${k}x`, `${k}y`),
    wrong: dilationWrongs(n, d),
    hint: bySide
      ? `The scale factor is the new length over the old length. Which is which: ${old} or ${now}?`
      : `Think of a point such as $(${d * 2}, ${d * 4})$. A scale factor of $${k}$ acts on both of its coordinates. How?`,
    explanation: [
      ...(bySide
        ? [
            `The scale factor is new length over old length: $${now} \\div ${old} = ${k}$.`,
          ]
        : []),
      `With the origin as the center, a dilation multiplies both coordinates of every point by the scale factor.`,
      `The scale factor is $${k}$, so the rule is ${arrow(`${k}x`, `${k}y`)}.`,
    ],
  });
}

export const motionRuleTasks: Record<string, TestGapEntry> = {
  "transformation-rule-slots": {
    since: 3,
    tasks: ["translation-rule", "rotation-rule"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(r, task === "rotation-rule" ? rotation : translation),
  },
  "dilation-rule-slots": {
    since: 3,
    tasks: ["dilation-rule-drawn", "dilation-rule-told"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(r, task === "dilation-rule-drawn" ? dilationDrawn : dilationTold),
  },
};
