import { pick } from "../chain-kit";
import { shuffle } from "../distribution-practice";
import { graph } from "../scene/author";
import type { Point } from "../scene/spec";
import type { Random } from "../variation/axes";
import {
  choiceTask,
  drawn,
  need,
  numberTask,
  picture,
  type TestGapEntry,
  type Wrong,
} from "./kit";

/**
 * From a distance to a point, in all four quadrants (6.NS.C.8 and 6.G.A.3;
 * TEKS 6.11): the point a stated number of units away, the corner that makes
 * a right triangle, and a rectangle's side from three corners.
 */
const label = ([x, y]: Point) => `$(${x}, ${y})$`;
const plane = (pts: [string, Point][], join: [Point, Point][] = []) => {
  const g = graph({
    x: [-9, 9],
    y: [-9, 9],
    grid: 1,
    tick: 2,
    axisNames: ["x", "y"],
  });
  for (const [a, b] of join) g.segment(a, b);
  for (const [name, [x, y]] of pts) g.point(x, y, name);
  return picture(g.scene({ width: 320, maxHeight: 320 }));
};
const units = (n: number) => `${n} ${n === 1 ? "unit" : "units"}`;

function pointAway(r: Random) {
  const p: Point = [r(-8, 8), r(-8, 8)];
  const n = r(3, 11);
  const ways: [string, Point][] = [
    ["right", [p[0] + n, p[1]]],
    ["left", [p[0] - n, p[1]]],
    ["up", [p[0], p[1] + n]],
    ["down", [p[0], p[1] - n]],
  ];
  const fits = ([x, y]: Point) => Math.abs(x) <= 9 && Math.abs(y) <= 9;
  const open = ways.filter(([, q]) => fits(q));
  need(open.length);
  const [way, right] = pick(r, open);
  need(p[0] * p[1] !== 0 && p[0] !== p[1] && p[0] !== -p[1]);
  const told = r(0, 1) === 1;
  const shown = r(0, 1) === 1;
  const across = way === "right" || way === "left";
  const s = way === "right" || way === "up" ? 1 : -1;
  const near: Point[] = [
    [p[1], p[0]],
    across ? [p[0], p[1] + s * n] : [p[0] + s * n, p[1]],
    across ? [p[0], p[1] - s * n] : [p[0] - s * n, p[1]],
    across ? [p[0] - s * n, p[1]] : [p[0], p[1] - s * n],
    [p[0] + n, p[1] + n],
    [p[0] - n, p[1] - n],
    across ? [s * n, p[1]] : [p[0], s * n],
    across ? [right[0] + 1, p[1]] : [p[0], right[1] + 1],
    across ? [right[0] - 1, p[1]] : [p[0], right[1] - 1],
    across ? [right[0], -p[1]] : [-p[0], right[1]],
    across ? [-right[0], p[1]] : [p[0], -right[1]],
  ];
  // Without a named direction, any point at the right distance would do.
  const away = (q: Point) =>
    (q[0] === p[0] && Math.abs(q[1] - p[1]) === n) ||
    (q[1] === p[1] && Math.abs(q[0] - p[0]) === n);
  const wrong = near
    .filter((q) => (told ? label(q) !== label(right) : !away(q)))
    .filter((q) => label(q) !== label(p))
    .map((q): Wrong => {
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      return {
        label: label(q),
        feedback:
          dx && dy
            ? `Both coordinates changed, so this point is not straight across or straight up from $P$.`
            : dx
              ? `This is ${units(Math.abs(dx))} ${dx > 0 ? "right" : "left"} of $P$.`
              : `This is ${units(Math.abs(dy))} ${dy > 0 ? "up" : "down"} from $P$.`,
      };
    });
  const place =
    way === "right" || way === "left"
      ? `to the ${way} of`
      : way === "up"
        ? "above"
        : "below";
  return choiceTask(r, {
    prompt: `${shown ? `Point $P$ is shown on the coordinate plane.` : `Point $P$ is at ${label(p)} on the coordinate plane.`} Which ordered pair names a point that is exactly ${units(n)} ${told ? `${place} $P$` : "from $P$"}?`,
    correct: label(right),
    wrong,
    hint: `${shown ? "Read the coordinates of $P$ first. " : ""}A move of ${n} units left or right changes only the first number. Which moves change only the second?`,
    explanation: [
      `Point $P$ is at ${label(p)}.`,
      told
        ? `Going ${way} ${across ? "changes the $x$-coordinate" : "changes the $y$-coordinate"} by ${n}. The other coordinate stays the same.`
        : `In ${label(right)} only the ${across ? "$x$" : "$y$"}-coordinate is different, so the distance is easy to count.`,
      `From $${across ? p[0] : p[1]}$ to $${across ? right[0] : right[1]}$ is ${n} units, so the point is ${label(right)}.`,
    ],
    ...(shown ? { figure: plane([["P", p]]) } : {}),
  });
}

function rightCorner(r: Random) {
  const [a, b]: [Point, Point] = [
    [r(-8, 8), r(-8, 8)],
    [r(-8, 8), r(-8, 8)],
  ];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  need(Math.abs(dx) >= 3 && Math.abs(dy) >= 3 && Math.abs(dx) !== Math.abs(dy));
  const right: Point = r(0, 1) ? [a[0], b[1]] : [b[0], a[1]];
  const square = (q: Point) => {
    const s = [
      [a, b, q],
      [b, a, q],
      [q, a, b],
    ] as const;
    return s.some(
      ([o, u, v]) =>
        (u[0] - o[0]) * (v[0] - o[0]) + (u[1] - o[1]) * (v[1] - o[1]) === 0,
    );
  };
  const near: Point[] = [
    [right[1], right[0]],
    [-right[0], right[1]],
    [right[0], -right[1]],
    [-right[0], -right[1]],
    [right[0] + 1, right[1]],
    [right[0], right[1] + 1],
    [right[0] - 1, right[1]],
    [right[0], right[1] - 1],
    [0, 0],
  ];
  const wrong = near
    .filter(
      (q) => !square(q) && q[0] * dy - q[1] * dx !== a[0] * dy - a[1] * dx,
    )
    .map((q): Wrong => ({
      label: label(q),
      feedback: `From ${label(q)}, the sides to $M$ and to $N$ do not go straight across and straight up or down. They do not make a square corner.`,
    }));
  need(wrong.length >= 4);
  return choiceTask(r, {
    prompt: `Points $M$ and $N$ are shown on the coordinate plane. Which ordered pair names a third point that forms a right triangle with $M$ and $N$?`,
    correct: label(right),
    wrong,
    hint: `$M$ is at ${label(a)}. A square corner is easy to make on the grid: one side goes straight across, and the other goes straight up or down.`,
    explanation: [
      `$M$ is at ${label(a)} and $N$ is at ${label(b)}.`,
      `A side straight across and a side straight up or down meet at a right angle. So the third point takes its $x$-coordinate from one of the points and its $y$-coordinate from the other.`,
      `${label(right)} has the $x$-coordinate of $${right[0] === a[0] ? "M" : "N"}$ and the $y$-coordinate of $${right[1] === a[1] ? "M" : "N"}$, so the angle there is a right angle.`,
    ],
    figure: plane([
      ["M", a],
      ["N", b],
    ]),
  });
}

function rectangleSide(r: Random) {
  const [x1, y1] = [r(-8, 1), r(-8, 1)];
  const [w, h] = [r(3, 14), r(3, 14)];
  const [x2, y2] = [x1 + w, y1 + h];
  need(x2 <= 8 && y2 <= 8 && w !== h && x1 !== 0 && y1 !== 0);
  need(x1 < 0 || y1 < 0);
  const corners: Point[] = [
    [x1, y1],
    [x2, y1],
    [x2, y2],
    [x1, y2],
  ];
  const names = pick(r, [
    ["A", "B", "C", "D"],
    ["J", "K", "L", "M"],
    ["P", "Q", "R", "S"],
  ]);
  const gone = r(0, 3);
  const [prev, next] = [(gone + 3) % 4, (gone + 1) % 4];
  // A side that ends at the corner that is not plotted.
  const side = r(0, 1) ? prev : next;
  const flat = corners[gone]![1] === corners[side]![1];
  const answer = flat ? w : h;
  const n = (i: number) => names[i]!;
  const shown = shuffle(
    r,
    [0, 1, 2, 3].filter((i) => i !== gone),
  ).sort();
  const m = corners[gone]!;
  const e = corners[side]!;
  return numberTask({
    prompt: `Three corners of rectangle $${names.join("")}$ are plotted: $${shown.map(n).join("$, $")}$. Corner $${n(gone)}$ is not shown. What is the length of side $${[gone, side].sort().map(n).join("")}$, in units?`,
    answer,
    label: "Length (units)",
    hint: `The sides of this rectangle go straight across and straight up. Corner $${n(gone)}$ lines up with $${n(prev)}$ and with $${n(next)}$. Where must it be?`,
    explanation: [
      `Corner $${n(gone)}$ lines up with $${n(prev)}$ and with $${n(next)}$, so it is at ${label(m)}.`,
      `Side $${[gone, side].sort().map(n).join("")}$ goes from ${label(m)} to ${label(e)}. Only the $${flat ? "x" : "y"}$-coordinate changes.`,
      `From $${Math.min(flat ? m[0] : m[1], flat ? e[0] : e[1])}$ to $${Math.max(flat ? m[0] : m[1], flat ? e[0] : e[1])}$ is ${answer} units.`,
    ],
    figure: plane(shown.map((i): [string, Point] => [n(i), corners[i]!])),
  });
}

const builders = {
  "point-at-a-distance": pointAway,
  "right-triangle-corner": rightCorner,
  "side-from-three-corners": rectangleSide,
} as const;
export const planeTasks: Record<string, TestGapEntry> = {
  "coordinate-point-reading": {
    since: 3,
    tasks: Object.keys(builders),
    capabilities: ["single-choice-v1"],
    build: (r, task) => drawn(r, builders[task as keyof typeof builders]),
  },
};
