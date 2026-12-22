import { withArticle } from "./agreement";
import { chainFamily, dispatch, numberSurface, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { need, notPrinted } from "./curriculum-gap-kit";
import { scene } from "./scene/author";
import type { Element, Scene } from "./scene/spec";
import { defineAxis, type Random } from "./variation/axes";

/**
 * Perimeter of any polygon (3.MD.D.8). Every labeled figure is drawn to
 * scale from its own side lengths: a triangle from its three sides, a larger
 * polygon with its corners on one circle.
 */
type Pt = [number, number];

export const polygonPerimeterTemplate: TemplateMetadata = {
  id: "polygon-perimeter",
  version: 1,
  title: "Perimeter of any polygon",
  skillId: "perimeter",
  gradeBand: "3–5",
  requiredFigureCapability: "scenes-v1",
  description:
    "Find the perimeter of a labeled polygon with 3 to 8 sides, of a polygon with equal sides, or of a figure on a unit grid, or find the one side length that is missing when the perimeter is given.",
  glossarySenses: { side: "side", sides: "side" },
};

const names: Record<number, string> = {
  3: "triangle",
  4: "quadrilateral",
  5: "pentagon",
  6: "hexagon",
  7: "7-sided figure",
  8: "octagon",
};
const units = [
  { short: "cm", one: "centimeter", many: "centimeters" },
  { short: "m", one: "meter", many: "meters" },
  { short: "in", one: "inch", many: "inches" },
  { short: "ft", one: "foot", many: "feet" },
] as const;
type Unit = (typeof units)[number];

const axes = {
  ask: defineAxis("ask", ["add", "missing", "equal", "equal-side", "grid"], {
    weights: [3, 3, 2, 1, 2],
  }),
};

/** Corners of a polygon with these side lengths, in order. */
export function cornersFromSides(sides: readonly number[]): Pt[] {
  const longest = Math.max(...sides);
  if (sides.length === 3) {
    const [c, a, b] = sides as [number, number, number];
    const x = (c * c + b * b - a * a) / (2 * c);
    const y2 = b * b - x * x;
    need(y2 > 0);
    return [
      [0, 0],
      [c, 0],
      [x, Math.sqrt(y2)],
    ];
  }
  const turn = (radius: number) =>
    sides.reduce((sum, s) => sum + 2 * Math.asin(s / (2 * radius)), 0);
  let lo = longest / 2;
  // The center must lie inside, or the figure would be a thin sliver.
  need(turn(lo) > 2 * Math.PI);
  let hi = sides.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (turn(mid) > 2 * Math.PI) lo = mid;
    else hi = mid;
  }
  let at = -Math.PI / 2 - Math.asin(sides[0]! / (2 * hi));
  return sides.map((s) => {
    const p: Pt = [hi * Math.cos(at), hi * Math.sin(at)];
    at += 2 * Math.asin(s / (2 * hi));
    return p;
  });
}
function smallestAngle(points: readonly Pt[]) {
  const n = points.length;
  return Math.min(
    ...points.map((p, i) => {
      const a = points[(i + n - 1) % n]!;
      const b = points[(i + 1) % n]!;
      const u = Math.atan2(a[1] - p[1], a[0] - p[0]);
      const v = Math.atan2(b[1] - p[1], b[0] - p[0]);
      const d = Math.abs(u - v);
      return (Math.min(d, 2 * Math.PI - d) * 180) / Math.PI;
    }),
  );
}

/** The polygon with a label at the middle of each side; null leaves it off. */
function labeledPolygon(
  sides: readonly number[],
  labels: readonly (string | null)[],
): Scene {
  const points = cornersFromSides(sides);
  need(smallestAngle(points) >= 35);
  const n = points.length;
  const center: Pt = [
    points.reduce((s, p) => s + p[0], 0) / n,
    points.reduce((s, p) => s + p[1], 0) / n,
  ];
  const elements: Element[] = [
    {
      type: "polygon",
      id: "figure",
      points,
      fill: "accent-fill",
      stroke: "ink",
      width: 2,
    },
  ];
  labels.forEach((text, i) => {
    if (text === null) return;
    const p = points[i]!;
    const q = points[(i + 1) % n]!;
    const mid: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let normal: Pt = [(q[1] - p[1]) / length, (p[0] - q[0]) / length];
    if (normal[0] * (mid[0] - center[0]) + normal[1] * (mid[1] - center[1]) < 0)
      normal = [-normal[0], -normal[1]];
    elements.push({
      type: "text",
      id: `side${i}`,
      at: mid,
      text,
      font: "sans",
      size: "md",
      align: [0, 0],
      offset: [Math.round(normal[0] * 36), Math.round(-normal[1] * 18)],
    });
  });
  return scene(...elements).build({ width: 320, maxHeight: 280 });
}

const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);
const plus = (values: readonly number[]) => values.join(" + ");
const list = (values: readonly number[]) =>
  `${values.slice(0, -1).join(", ")} and ${values[values.length - 1]}`;

/* ------------------------------------------------------- figures on a grid */
/** A figure made of columns of unit squares standing on one line or hanging
 * at different heights; its corners in order. */
function gridFigure(r: Random) {
  const columns = r(3, 4);
  const widths = Array.from({ length: columns }, () => r(1, 2));
  const heights = Array.from({ length: columns }, () => r(1, 5));
  for (let i = 1; i < columns; i++) need(heights[i] !== heights[i - 1]);
  const points: Pt[] = [[0, 0]];
  let x = 0;
  heights.forEach((h, i) => {
    points.push([x, h]);
    x += widths[i]!;
    points.push([x, h]);
  });
  points.push([x, 0]);
  const height = Math.max(...heights);
  // Turned a quarter or not, so the flat side is not always at the bottom.
  const turned = r(0, 1) === 1;
  const place = ([a, b]: Pt): Pt =>
    turned ? [height - b + 1, a + 1] : [a + 1, b + 1];
  const placed = points.map(place);
  const lengths = placed.map((p, i) => {
    const q = placed[(i + 1) % placed.length]!;
    return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
  });
  const area = heights.reduce((s, h, i) => s + h * widths[i]!, 0);
  return {
    points: placed,
    lengths,
    area,
    size: (turned ? [height + 2, x + 2] : [x + 2, height + 2]) as Pt,
  };
}
function gridScene(points: Pt[], [w, h]: Pt): Scene {
  const line = (id: string, from: Pt, to: Pt): Element => ({
    type: "segment",
    id,
    from,
    to,
    stroke: "axis",
    width: 1,
  });
  return scene(
    {
      type: "polygon",
      id: "fill",
      points,
      fill: "accent-fill",
      stroke: "accent",
      width: 1,
    } as Element,
    ...Array.from({ length: w + 1 }, (_, i) => line(`v${i}`, [i, 0], [i, h])),
    ...Array.from({ length: h + 1 }, (_, i) => line(`h${i}`, [0, i], [w, i])),
    {
      type: "polygon",
      id: "figure",
      points,
      fill: "none",
      stroke: "ink",
      width: 3,
    } as Element,
  ).build({ width: 320, maxHeight: 280 });
}

/* ---------------------------------------------------------------- family */
type Ask = (typeof axes.ask.values)[number];
interface Model {
  ask: Ask;
  sides: number[];
  unit: Unit;
  /** Which side is unknown or carries the one label. */
  at: number;
  grid?: ReturnType<typeof gridFigure>;
}
function model(r: Random, ax: { ask: Ask }): Model {
  const unit = pick(r, units);
  if (ax.ask === "grid") {
    const grid = gridFigure(r);
    return { ask: ax.ask, unit, sides: grid.lengths, at: 0, grid };
  }
  const equal = ax.ask === "equal" || ax.ask === "equal-side";
  const n = equal
    ? pick(r, [3, 5, 6, 7, 8])
    : // Seven or eight unequal sides are more adding than perimeter.
      pick(r, [3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6, 7, 8]);
  const [lo, hi] = n === 3 ? [6, 24] : n <= 5 ? [4, 18] : [4, 12];
  // Within the one-digit products and tens of grade 3.
  const one = r(3, 10);
  const sides = Array.from({ length: n }, () => (equal ? one : r(lo!, hi!)));
  if (!equal) {
    need(new Set(sides).size >= Math.min(n - 1, 4));
    need(Math.max(...sides) <= 3 * Math.min(...sides));
  }
  need(sides.reduce((a, b) => a + b, 0) <= 100);
  return { ask: ax.ask, unit, sides, at: equal ? 0 : r(0, n - 1) };
}

export const polygonPerimeter = chainFamily({
  template: polygonPerimeterTemplate,
  axes,
  model,
  variant: (m) => m.ask,
  render: (m) => {
    const n = m.sides.length;
    const total = m.sides.reduce((a, b) => a + b, 0);
    const { short, many, one } = m.unit;
    const shape = names[n] ?? "figure";
    const figure = (s: Scene) => ({ kind: "scene" as const, scene: s });
    if (m.ask === "grid") {
      const { points, size, area } = m.grid!;
      // Counting squares gives a different number from counting edges.
      need(area !== total);
      const prompt = `Each small square on the grid is 1 ${one} on every side. What is the perimeter of the shaded figure, in ${many}?`;
      const hint = `Start at one corner and go around the thick outline until you are back. Count 1 ${one} for each edge of a small square that you pass.`;
      notPrinted(total, prompt, hint);
      return {
        ...numberSurface({
          prompt,
          answer: String(total),
          label: `Perimeter (${short})`,
          hint,
          explanation: [
            `Perimeter is the distance around a figure, so count along the outline and not the squares inside.`,
            `Go around from one corner back to it. The ${n} straight sides measure ${list(m.sides)} ${many}.`,
            `Add them: ${plus(m.sides)} = ${total}.`,
            `The perimeter is ${total} ${many}. The figure covers ${area} squares, but that is its area.`,
          ],
        }),
        figure: figure(gridScene(points, size)),
      };
    }
    if (m.ask === "equal" || m.ask === "equal-side") {
      const s = m.sides[0]!;
      const find = m.ask === "equal";
      const equalShape = n === 7 ? "figure" : shape;
      const prompt = find
        ? `All ${n} sides of this ${equalShape} are the same length. What is its perimeter, in ${many}?`
        : `All ${n} sides of this ${equalShape} are the same length. Its perimeter is ${total} ${many}. How long is each side, in ${many}?`;
      const hint = find
        ? `Each of the ${n} sides measures ${s} ${many}. Count the same length once for every side.`
        : `The ${n} equal sides together make ${total} ${many}. Share ${total} equally among the ${n} sides.`;
      notPrinted(find ? total : s, prompt, hint);
      return {
        ...numberSurface({
          prompt,
          answer: String(find ? total : s),
          label: find ? `Perimeter (${short})` : `Side length (${short})`,
          hint,
          explanation: find
            ? [
                `Perimeter is the distance around, so all ${n} sides count, even though only one is labeled.`,
                `Add ${s} once for each side: ${plus(m.sides)} = ${total}.`,
                `That is ${n} equal groups of ${s}, so ${n} × ${s} = ${total} gives the same number.`,
                `The perimeter is ${total} ${many}.`,
              ]
            : [
                `The perimeter is the sum of all ${n} sides, and they are equal.`,
                `So ${n} times the side length is ${total}. Dividing undoes the multiplying: ${total} ÷ ${n} = ${s}.`,
                `Check: ${n} × ${s} = ${total}.`,
                `Each side is ${s} ${many} long.`,
              ],
        }),
        figure: figure(
          labeledPolygon(
            m.sides,
            m.sides.map((_, i) =>
              i === m.at ? (find ? `${s} ${short}` : "?") : null,
            ),
          ),
        ),
      };
    }
    if (m.ask === "add") {
      const prompt = `What is the perimeter of this ${shape}, in ${many}?`;
      const hint = `Go around the ${shape} once and add every side. Start with ${m.sides[0]} + ${m.sides[1]}, and tick off each side so that all ${n} are used.`;
      notPrinted(total, prompt, hint);
      return {
        ...numberSurface({
          prompt,
          answer: String(total),
          label: `Perimeter (${short})`,
          hint,
          explanation: [
            `Perimeter is the distance around a figure, so add the lengths of all its sides.`,
            `${n === 7 ? "The figure" : capital(withArticle(shape))} has ${n} sides: ${list(m.sides)} ${many}.`,
            `${plus(m.sides)} = ${total}.`,
            `The perimeter is ${total} ${many}.`,
          ],
        }),
        figure: figure(
          labeledPolygon(
            m.sides,
            m.sides.map((s) => `${s} ${short}`),
          ),
        ),
      };
    }
    const missing = m.sides[m.at]!;
    const known = m.sides.filter((_, i) => i !== m.at);
    const sum = total - missing;
    const prompt = `The perimeter of this ${shape} is ${total} ${many}. How many ${many} long is the side marked with a question mark?`;
    const hint = `The ${known.length} labeled sides and the unknown side make ${total} ${many} together. Add the labeled sides first: ${plus(known)}.`;
    notPrinted(missing, prompt, hint);
    return {
      ...numberSurface({
        prompt,
        answer: String(missing),
        label: `Side length (${short})`,
        hint,
        explanation: [
          `The perimeter is all ${n} sides added together, and ${known.length} of them are known.`,
          `Add the known sides: ${plus(known)} = ${sum}.`,
          `The missing side is what is left of the perimeter: ${total} − ${sum} = ${missing}.`,
          `Check: ${sum} + ${missing} = ${total}. The side is ${missing} ${many} long.`,
        ],
      }),
      figure: figure(
        labeledPolygon(
          m.sides,
          m.sides.map((s, i) => (i === m.at ? "?" : `${s} ${short}`)),
        ),
      ),
    };
  },
});

export const polygonPerimeterTemplates = [polygonPerimeterTemplate] as const;
export const generatePolygonPerimeter = dispatch(polygonPerimeterTemplates, {
  "polygon-perimeter": (seed) => polygonPerimeter.generate(seed).problem,
});
