import {
  chainFamily,
  choiceSurface,
  dispatch,
  pick,
  type ChoiceOption,
} from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { need } from "./curriculum-gap-kit";
import { defineAxis, type Random } from "./variation/axes";

/**
 * Prove or disprove that a point lies on a circle given by its center and one
 * of its points (HSG.GPE.B.4). No equation is given and no graph is drawn:
 * the two distances from the center decide.
 */
export const circlePointCheckTemplate: TemplateMetadata = {
  id: "circle-point-check",
  version: 1,
  title: "Decide whether a point lies on a circle",
  skillId: "coordinate-proofs",
  gradeBand: "9–12",
  requiredResponseCapability: "single-choice-v1",
  description:
    "Given a circle's center and one point on it, decide whether another point is on the circle and choose the two distances that prove it.",
  glossarySenses: { center: "center", radius: "radius" },
  glossaryNoLink: ["point", "points", "square", "squares", "root"],
};

/** A coordinate: a whole number, or a square root with its sign. */
interface Coord {
  whole?: number;
  root?: number;
  sign?: 1 | -1;
}
const w = (whole: number): Coord => ({ whole });
const coordTex = (c: Coord) =>
  c.root === undefined
    ? String(c.whole)
    : `${c.sign === -1 ? "-" : ""}\\sqrt{${c.root}}`;
const point = (x: Coord, y: Coord) => `(${coordTex(x)}, ${coordTex(y)})`;
/** Whole-number moves with the same length, by the square of that length. */
const moves: Record<number, [number, number][]> = {
  25: [
    [3, 4],
    [4, 3],
    [5, 0],
    [0, 5],
  ],
  50: [
    [1, 7],
    [7, 1],
    [5, 5],
  ],
  65: [
    [1, 8],
    [8, 1],
    [4, 7],
    [7, 4],
  ],
  85: [
    [2, 9],
    [9, 2],
    [6, 7],
    [7, 6],
  ],
  100: [
    [6, 8],
    [8, 6],
    [10, 0],
    [0, 10],
  ],
  125: [
    [2, 11],
    [11, 2],
    [5, 10],
    [10, 5],
  ],
  130: [
    [3, 11],
    [11, 3],
    [7, 9],
    [9, 7],
  ],
  169: [
    [5, 12],
    [12, 5],
    [13, 0],
    [0, 13],
  ],
};
const turn = (r: Random, [x, y]: [number, number]): [number, number] => [
  r(0, 1) ? x : -x,
  r(0, 1) ? y : -y,
];
const sq = (v: number) => (v < 0 ? `(${v})^2` : `${v}^2`);
const len = (v: number) => {
  const root = Math.sqrt(v);
  return Number.isInteger(root) ? String(root) : `\\sqrt{${v}}`;
};
const minus = (a: number, b: number) =>
  b < 0 ? `${a} + ${-b}` : `${a} - ${b}`;

export const circlePointCheck = chainFamily({
  template: circlePointCheckTemplate,
  axes: {
    verdict: defineAxis("verdict", ["on", "off"] as const),
    /** A center anywhere with whole-number points, or the origin with a
     * coordinate that is a square root. */
    numbers: defineAxis("numbers", ["whole", "root"] as const, {
      legacy: "whole",
      weights: [2, 1],
    }),
  },
  model: (r, axes) => {
    const on = axes.verdict === "on";
    if (axes.numbers === "root") {
      const radius = r(2, 9);
      const known: [number, number] = r(0, 1)
        ? [r(0, 1) ? radius : -radius, 0]
        : [0, r(0, 1) ? radius : -radius];
      const x = (r(0, 1) ? 1 : -1) * r(1, radius - 1);
      // Off the circle: x plus the number under the root is the radius, or
      // the radius itself is under the root, two ways to skip a square.
      const under = on
        ? radius * radius - x * x
        : pick(r, [
            radius,
            radius * radius - Math.abs(x),
            radius * radius - x * x + 1,
          ]);
      need(under > 1 && !Number.isInteger(Math.sqrt(under)));
      const second = x * x + under;
      need(on === (second === radius * radius));
      return {
        root: true as const,
        cx: 0,
        cy: 0,
        p: known,
        dp: known,
        dq: [x, 0] as [number, number],
        under,
        sign: r(0, 1) ? (1 as const) : (-1 as const),
        first: radius * radius,
        second,
        swap: r(0, 1) === 1,
      };
    }
    const first = pick(r, Object.keys(moves).map(Number));
    const a = pick(r, moves[first]!);
    const b: [number, number] = on
      ? pick(r, moves[first]!)
      : // Off the circle by a little: the same sum of legs, or one step.
        pick(r, [
          [a[0] + 1, a[1] - 1],
          [a[0] - 1, a[1] + 1],
          [a[0] + 1, a[1]],
          [a[0], a[1] - 1],
        ] as [number, number][]);
    need(b[0] >= 0 && b[1] >= 0 && (b[0] !== a[0] || b[1] !== a[1]));
    const dp = turn(r, a);
    const dq = turn(r, b);
    const cx = (r(0, 1) ? 1 : -1) * r(1, 6);
    const cy = (r(0, 1) ? 1 : -1) * r(1, 6);
    const second = b[0] ** 2 + b[1] ** 2;
    need(on === (second === first));
    return {
      root: false as const,
      cx,
      cy,
      p: [cx + dp[0], cy + dp[1]] as [number, number],
      dp,
      dq,
      under: 0,
      sign: 1 as const,
      first,
      second,
      swap: false,
    };
  },
  variant: (m) =>
    `${m.first === m.second ? "on" : "off"}-${m.root ? "root" : "whole"}`,
  render: (m, _axes, r) => {
    const { cx, cy, p, dp, dq, first, second } = m;
    const names = pick(r, ["CPQ", "KAB", "MRS", "GEF"] as const);
    const [C, P, Q] = names;
    const surd: Coord = { root: m.under, sign: m.sign };
    const qx = m.root ? (m.swap ? surd : w(dq[0])) : w(cx + dq[0]);
    const qy = m.root ? (m.swap ? w(dq[0]) : surd) : w(cy + dq[1]);
    const cText = point(w(cx), w(cy));
    const pText = point(w(p[0]), w(p[1]));
    const qText = point(qx, qy);
    /** A verdict that follows from its two distances, right or wrong. */
    const claim = (s: number, t: number) =>
      s === t
        ? `Yes, because $${C}${P} = ${C}${Q} = ${len(s)}$`
        : `No, because $${C}${P} = ${len(s)}$ and $${C}${Q} = ${len(t)}$`;
    const options: ChoiceOption[] = [
      { label: claim(first, second), correct: true },
    ];
    const add = (s: number, t: number, feedback: string) => {
      if (s > 0 && t > 0) options.push({ label: claim(s, t), feedback });
    };
    if (m.root) {
      const x = Math.abs(dq[0]);
      const radius = Math.sqrt(first);
      // The two squares in the order of the point's coordinates.
      const squares = (m.swap ? [m.under, x * x] : [x * x, m.under])
        .map((v) => `$${v}$`)
        .join(" and ");
      // A "yes" with the wrong distance, whichever verdict is right.
      if (first === second)
        add(
          radius,
          radius,
          `The verdict is right, but the distance is not. $${radius}$ is already the distance from $${C}$ to $${P}$, so do not take its square root.`,
        );
      else
        add(
          first,
          first,
          `$${P}$ is $${radius}$ units from $${C}$, but $${Q}$ is not. The squares of its coordinates are ${squares}, which add to $${second}$, not $${first}$.`,
        );
      add(
        first,
        x * x + m.under * m.under,
        `The square of $${coordTex(surd)}$ is $${m.under}$: squaring undoes the square root. Do not square $${m.under}$ again.`,
      );
      add(
        first,
        x + m.under,
        `Square both coordinates of $${Q}$. The square of $${dq[0]}$ is $${x * x}$, not $${x}$.`,
      );
      add(
        radius,
        second,
        `The distance from $${C}$ to $${P}$ is $${radius}$, not $${len(radius)}$: it is the square root of $${first}$.`,
      );
      add(
        first,
        Math.abs(x * x - m.under),
        `Add the two squares, ${squares}. The distance formula does not subtract them.`,
      );
    } else {
      const sum = (v: [number, number]) => Math.abs(v[0]) + Math.abs(v[1]);
      add(
        sum(dp) ** 2,
        sum(dq) ** 2,
        `This adds the across and up-or-down moves. The straight distance is the square root of the sum of their squares.`,
      );
      const plus = (x: number, y: number) => (x + cx) ** 2 + (y + cy) ** 2;
      add(
        plus(...p),
        plus(cx + dq[0], cy + dq[1]),
        `This adds the coordinates of $${C}$ instead of subtracting them. The move from $${C}$ to a point is the point's coordinate minus the center's.`,
      );
      add(
        p[0] ** 2 + p[1] ** 2,
        (cx + dq[0]) ** 2 + (cy + dq[1]) ** 2,
        `These are distances from the origin, $(0, 0)$. Measure from the center $${C}${cText}$.`,
      );
      add(
        Math.abs(dp[0] ** 2 - dp[1] ** 2),
        Math.abs(dq[0] ** 2 - dq[1] ** 2),
        `Add the squares of the two moves. The distance formula does not subtract them.`,
      );
    }
    const labels = new Set(options.map((o) => o.label));
    need(labels.size >= 4);
    // At least one wrong choice shares the right verdict and one opposes it.
    const [key, ...wrong] = options.filter(
      (o, i) => options.findIndex((t) => t.label === o.label) === i,
    );
    const yes = (o: ChoiceOption) => o.label.startsWith("Yes");
    const agree = wrong.filter((o) => yes(o) === yes(key!));
    const oppose = wrong.filter((o) => yes(o) !== yes(key!));
    need(agree.length && oppose.length);
    const shown = [agree[0]!, oppose[0]!];
    shown.push(wrong.find((o) => !shown.includes(o))!);
    const on = first === second;
    const firstWork = m.root
      ? `$${C}${P} = ${len(first)}$, because $${P}$ is ${len(first)} units from the origin along an axis`
      : `$${C}${P} = \\sqrt{(${minus(p[0], cx)})^2 + (${minus(p[1], cy)})^2} = \\sqrt{${sq(dp[0])} + ${sq(dp[1])}} = \\sqrt{${first}}${Number.isInteger(Math.sqrt(first)) ? ` = ${len(first)}` : ""}$`;
    const secondWork = m.root
      ? `$${C}${Q} = \\sqrt{${m.swap ? `(${coordTex(surd)})^2 + ${sq(dq[0])}` : `${sq(dq[0])} + (${coordTex(surd)})^2`}} = \\sqrt{${m.swap ? `${m.under} + ${dq[0] ** 2}` : `${dq[0] ** 2} + ${m.under}`}} = \\sqrt{${second}}${Number.isInteger(Math.sqrt(second)) ? ` = ${len(second)}` : ""}$`
      : `$${C}${Q} = \\sqrt{(${minus(cx + dq[0], cx)})^2 + (${minus(cy + dq[1], cy)})^2} = \\sqrt{${sq(dq[0])} + ${sq(dq[1])}} = \\sqrt{${second}}${Number.isInteger(Math.sqrt(second)) ? ` = ${len(second)}` : ""}$`;
    return choiceSurface(r, {
      prompt: `A circle has center $${C}${cText}$ and passes through $${P}${pText}$. Is the point $${Q}${qText}$ on the circle?`,
      label: "Choose the answer and its reason",
      options: [key!, ...shown],
      hint: `A circle is all the points at one distance from its center. Find how far $${P}${pText}$ is from $${C}${cText}$ first. Then ask the same about $${Q}$.`,
      explanation: [
        `Every point of a circle is the same distance from the center. That distance is the radius, and $${P}$ is on the circle, so the radius is $${C}${P}$.`,
        `Use the distance formula from the center. ${firstWork}.`,
        `${secondWork}.`,
        on
          ? `The distances are equal, so $${Q}$ is on the circle.`
          : `The distances are not equal, so $${Q}$ is not on the circle. It is ${second < first ? "inside" : "outside"} it.`,
      ],
    });
  },
});

export const circlePointCheckTemplates = [circlePointCheckTemplate] as const;
export const generateCirclePointCheck = dispatch(circlePointCheckTemplates, {
  "circle-point-check": (seed) => circlePointCheck.generate(seed).problem,
});
