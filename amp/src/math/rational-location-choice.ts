import { figures, pick, type ClauseSurface } from "./clause-kit";
import type { Random } from "./variation/axes";
import type { Scene, Point } from "./scene/spec";

const signed = (v: number) => String(v).replace("-", "−");
const fraction = (v: number, d: number) => {
  let n = Math.round(v * d);
  let b = d;
  for (let k = d; k > 1; k--)
    if (n % k === 0 && b % k === 0) {
      n /= k;
      b /= k;
    }
  return b === 1
    ? signed(n)
    : `${n < 0 ? "-" : ""}\\frac{${Math.abs(n)}}{${b}}`;
};
const shown = (v: number, d: number, decimal: boolean) =>
  decimal ? signed(v) : fraction(v, d);
/** "−5/2 = −2.5", or just "3" when the value is whole. */
const both = (v: number, d: number) =>
  fraction(v, d) === signed(v) ? signed(v) : `${fraction(v, d)}=${signed(v)}`;
const spaces = (k: number) => `${k} small ${k === 1 ? "space" : "spaces"}`;
const distance = (v: number) =>
  `${Math.abs(v)} ${Math.abs(v) === 1 ? "unit" : "units"}`;
export type LocationModel = {
  denominator: number;
  target: Point;
  candidates: Point[];
  window: [number, number];
};

/** Tenths use one local unit: opposite-sign and ignored-denominator errors
 * cannot always fit a 1.6-unit window. Local anchor/count errors replace them. */
function lineModel(r: Random): LocationModel {
  const d = pick(r, [2, 4, 10]);
  if (d === 10) {
    const whole = r(-4, 3),
      t = r(2, 8);
    const ticks = [t, 10 - t, t - 1, t + 1, 1, 9, 0, 10];
    const distinct = [...new Set(ticks)].slice(0, 4);
    return {
      denominator: d,
      target: [(10 * whole + t) / 10, 0],
      candidates: distinct.map((k) => [(10 * whole + k) / 10, 0]),
      window: [whole, whole + 1],
    };
  }
  const nums = Array.from(
    { length: 8 * d - 1 },
    (_, i) => i + 1 - 4 * d,
  ).filter((n) => n % d !== 0);
  const n = pick(r, nums),
    v = n / d;
  // A four-unit quarter-step window has sixteen countable intervals. Farther
  // from zero, use the surrounding whole unit rather than 32 tiny intervals.
  if (d === 4 && Math.abs(v) > 2) {
    const whole = Math.floor(v),
      t = n - 4 * whole;
    const ticks = [...new Set([t, 4 - t, t - 1, t + 1, 0, 4])].slice(0, 4);
    return {
      denominator: d,
      target: [v, 0],
      candidates: ticks.map((k) => [whole + k / 4, 0]),
      window: [whole, whole + 1],
    };
  }
  const errors = [
    -v,
    n,
    Math.trunc(v),
    v - Math.sign(v) / d,
    -Math.sign(v) / d,
  ];
  const values = [
    v,
    ...new Set(
      errors.filter((x) => x !== v && Math.abs(x) <= (d === 4 ? 2 : 4)),
    ),
  ].slice(0, 4);
  const bound = Math.ceil(Math.max(...values.map(Math.abs)));
  return {
    denominator: d,
    target: [v, 0],
    candidates: values.map((x) => [x, 0]),
    window: [-bound, bound],
  };
}
function pairModel(r: Random): LocationModel {
  const d = pick(r, [2, 4]),
    bound = d === 2 ? 4 : 2;
  const ns = Array.from(
    { length: bound * d * 2 - 1 },
    (_, i) => i + 1 - bound * d,
  );
  let x = pick(r, ns),
    y = pick(r, ns);
  while (
    (x === 0 && y === 0) ||
    x === y ||
    x === -y ||
    (x % d === 0 && y % d === 0)
  ) {
    x = pick(r, ns);
    y = pick(r, ns);
  }
  const target: Point = [x / d, y / d];
  const swapped: Point = [y / d, x / d],
    reflected: Point = [-x / d, -y / d];
  const errors: Point[] = [
    [-y / d, x / d],
    [y / d, -x / d],
    [
      Math.sign(y || 1) * Math.min(bound, Math.abs(y)),
      (x + Math.sign(x || 1)) / d,
    ],
    [1 / d, -1 / d],
    [-1 / d, 1 / d],
  ];
  const candidates = [target, swapped, reflected];
  candidates.push(
    errors.find(
      (p) =>
        p.every((v) => Math.abs(v) <= bound) &&
        !candidates.some((q) => q[0] === p[0] && q[1] === p[1]),
    )!,
  );
  return { denominator: d, target, candidates, window: [-bound, bound] };
}
export function rationalLocation(
  r: Random,
  task: string,
  fixed?: LocationModel,
): ClauseSurface {
  const pair = task === "rational-pair",
    vertical = task === "rational-vertical";
  const m = fixed ?? (pair ? pairModel(r) : lineModel(r));
  const [lo, hi] = m.window,
    d = m.denominator;
  const decimal = d === 10 || r(0, 1) === 0;
  const value = shown(m.target[0], d, decimal);
  const point = `(${value}, ${shown(m.target[1], d, !decimal)})`;
  const options = m.candidates.map((p): { label: string; scene: Scene } => ({
    label: pair
      ? `Point P is ${spaces(Math.round((p[0] - lo) * d))} right of ${signed(lo)} and ${spaces(Math.round((p[1] - lo) * d))} above ${signed(lo)}.`
      : `Point P is ${spaces(Math.round((p[0] - lo) * d))} ${vertical ? "above" : "right of"} ${signed(lo)}.`,
    scene: {
      v: 1,
      width: 280,
      maxHeight: pair || vertical ? 300 : 140,
      elements: pair
        ? [
            {
              type: "graph",
              x: [lo, hi],
              y: [lo, hi],
              grid: 1 / d,
              tick: 1,
              axisNames: ["x", "y"],
              aspect: 1,
              points: [{ x: p[0], y: p[1], label: "P", color: "accent" }],
            },
          ]
        : [
            {
              type: "numberLine",
              min: lo,
              max: hi,
              step: 1 / d,
              orientation: vertical ? "vertical" : "horizontal",
              labels: Array.from({ length: hi - lo + 1 }, (_, i) => lo + i),
              marks: [{ at: p[0], label: "P", color: "accent" }],
            },
          ],
    },
  }));
  const result = figures(
    r,
    pair
      ? `Which graph shows $P${point}$?`
      : `Which ${vertical ? "vertical" : "horizontal"} number line shows $${value}$?`,
    options,
    [
      `Between consecutive whole-number labels, ${d} equal spaces make one unit. Each space is $\\frac{1}{${d}}$ unit.`,
      ...(pair
        ? [
            `Start at the origin, where the axes meet. The first coordinate is horizontal; the second is vertical.`,
            `Move ${distance(m.target[0])} ${m.target[0] < 0 ? "left" : "right"} and ${distance(m.target[1])} ${m.target[1] < 0 ? "down" : "up"}. A zero coordinate means no move on that axis.`,
            `$P${point}$ has $x=${both(m.target[0], d)}$ and $y=${both(m.target[1], d)}$.`,
          ]
        : [
            `From ${signed(lo)}, count ${spaces(Math.round((m.target[0] - lo) * d))} ${vertical ? "up" : "right"}. Negative values are ${vertical ? "below" : "left of"} zero.`,
            `The marked value is $${both(m.target[0], d)}$.`,
          ]),
    ],
    `To locate ${pair ? `$P${point}$` : `$${value}$`}, first find ${signed(lo)} and ${signed(lo + 1)} on the ${pair ? "axes" : "line"}. Count the equal spaces in that unit. Negative numbers go left or down.`,
  );
  if (result.response.kind === "figure-choice") {
    result.choiceFeedback = Object.fromEntries(
      result.response.options.flatMap((o, i) =>
        o.id === result.answer
          ? []
          : [
              [
                o.id,
                `Graph ${"ABCD"[i]} ${
                  pair
                    ? "does not have both requested coordinates. Read the horizontal coordinate first, then the vertical coordinate. Check both signs and the size of each space."
                    : "marks a different tick. Check the labeled whole and count spaces from it. A negative value goes left or down from zero; a small space is only part of a unit."
                }`,
              ],
            ],
      ),
    );
    const at = result.response.options.findIndex((o) => o.id === result.answer);
    result.explanation.push(
      `Graph ${"ABCD"[at]} puts $P$ at the requested ${pair ? "coordinates" : "value"}.`,
    );
  }
  return result;
}
