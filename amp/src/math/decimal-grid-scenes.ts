import { numberLine, scene } from "./scene/author";
import type { Element, PathOp, Scene } from "./scene/spec";
import { wordingSince } from "./variation/axes";

/** Hundredths grids, tenths circles and number lines for decimal-model tasks.
 * Every hundredths grid is drawn as one path of its 22 lines, laid over its
 * shading, so each shaded square can be counted. Rows are counted from the
 * top and y points up. */

type Fill = "accent-fill" | "warm-fill" | "gold-fill";

/** The 22 lines of a 10 by 10 grid with its lower left corner at (x0, y0). */
export function gridPath(id: string, x0: number, y0: number): Element {
  const d: PathOp[] = [];
  for (let k = 0; k <= 10; k++)
    d.push(
      ["M", x0 + k, y0],
      ["L", x0 + k, y0 + 10],
      ["M", x0, y0 + k],
      ["L", x0 + 10, y0 + k],
    );
  return { type: "path", id, d, stroke: "ink", width: 1 };
}

export function asScene(
  elements: Element[],
  width: number,
  maxHeight: number,
  note?: string,
): Scene {
  return scene(...elements).build({
    width,
    maxHeight,
    ...(note ? { note } : {}),
  });
}

/** The first `count` squares of a grid, row by row from the top, as one
 * rectangle per row. Ids are `${prefix}${row}`. */
function rowRects(
  prefix: string,
  count: number,
  x0: number,
  y0: number,
  fill: Fill = "accent-fill",
): Element[] {
  const elements: Element[] = [];
  for (let row = 0; row * 10 < count; row++)
    elements.push({
      type: "rect",
      id: `${prefix}${row}`,
      at: [x0, y0 + 9 - row],
      size: [Math.min(10, count - row * 10), 1],
      fill,
    });
  return elements;
}

/** A hundredths grid with its first `shaded` squares filled, row by row. */
export function hundredthsGrid(
  shaded: number,
  prefix = "h",
  x0 = 0,
  y0 = 0,
): Element[] {
  return [
    ...rowRects(prefix, shaded, x0, y0),
    gridPath(`lines-${prefix}`, x0, y0),
  ];
}

export type ProductKind =
  "overlap" | "union" | "columns" | "rows" | "place" | "added";

/** One hundredths picture of a tenths product, or of a named wrong reading.
 * Ids carry `prefix`, so several models can share one scene. */
export function productElements(
  kind: ProductKind,
  a: number,
  b: number,
  prefix = "",
  x0 = 0,
  y0 = 0,
): Element[] {
  if (kind === "place") return tenthsAsGrids(a * b, prefix);
  if (kind === "added")
    return [
      ...rowRects(`${prefix}d`, a + b, x0, y0),
      gridPath(`${prefix}lines`, x0, y0),
    ];
  const shading: Element[] = [];
  if (kind === "overlap")
    shading.push(
      {
        type: "rect",
        id: `${prefix}cols`,
        at: [x0, y0],
        size: [a, 10],
        fill: "warm-fill",
      },
      {
        type: "rect",
        id: `${prefix}rows`,
        at: [x0, y0 + 10 - b],
        size: [10, b],
        fill: "accent-fill",
        opacity: 0.75,
      },
    );
  else if (kind === "union") {
    shading.push({
      type: "rect",
      id: `${prefix}cols`,
      at: [x0, y0],
      size: [a, 10],
      fill: "accent-fill",
    });
    if (a < 10)
      shading.push({
        type: "rect",
        id: `${prefix}rows`,
        at: [x0 + a, y0 + 10 - b],
        size: [10 - a, b],
        fill: "accent-fill",
      });
  } else if (kind === "columns")
    shading.push({
      type: "rect",
      id: `${prefix}cols`,
      at: [x0, y0],
      size: [a, 10],
      fill: "warm-fill",
    });
  else
    shading.push({
      type: "rect",
      id: `${prefix}rows`,
      at: [x0, y0 + 10 - b],
      size: [10, b],
      fill: "accent-fill",
    });
  return [
    ...shading,
    gridPath(`${prefix}lines`, x0, y0),
    ...(kind === "overlap"
      ? [
          {
            type: "rect" as const,
            id: `${prefix}outline`,
            at: [x0, y0 + 10 - b] as [number, number],
            size: [a, b] as [number, number],
            fill: "none" as const,
            stroke: "ink" as const,
            width: 3.5,
          },
        ]
      : []),
  ];
}

/** `tenthsCount` tenths as shaded grids two across: full grids, then a grid
 * with the leftover columns. At most four grids. */
function tenthsAsGrids(tenthsCount: number, prefix: string): Element[] {
  const grids = Math.ceil(tenthsCount / 10);
  if (grids > 4) throw new Error("At most four grids of tenths");
  const elements: Element[] = [];
  for (let g = 0; g < grids; g++) {
    const x0 = (g % 2) * 12;
    const y0 = (grids > 2 ? 1 - Math.floor(g / 2) : 0) * 12;
    elements.push(
      {
        type: "rect",
        id: `${prefix}w${g}`,
        at: [x0, y0],
        size: [Math.min(10, tenthsCount - g * 10), 10],
        fill: "accent-fill",
      },
      gridPath(`${prefix}lines${g}`, x0, y0),
    );
  }
  return elements;
}

export function productSquares(
  kind: ProductKind,
  a: number,
  b: number,
): number {
  if (kind === "overlap") return a * b;
  if (kind === "union") return 10 * a + 10 * b - a * b;
  if (kind === "columns") return 10 * a;
  if (kind === "rows") return 10 * b;
  if (kind === "place") return 10 * a * b;
  return a + b;
}

/** Square `index` of a grid in snake order: the top row left to right, the
 * next right to left, and so on, so consecutive squares always share a side
 * and every run of them is one connected piece. Returns its lower left
 * corner. */
function snakeCell(index: number): [number, number] {
  const row = Math.floor(index / 10);
  const step = index % 10;
  return [row % 2 === 0 ? step : 9 - step, 9 - row];
}

/** The outline of a connected set of unit squares, as one closed polygon:
 * the sides no two squares share, chained end to end. */
function outline(cells: [number, number][]): [number, number][] {
  const key = (x: number, y: number) => `${x},${y}`;
  const edges = new Map<string, [number, number][]>();
  const have = new Set<string>();
  const sides: [number, number, number, number][] = [];
  for (const [x, y] of cells)
    sides.push(
      [x, y, x + 1, y],
      [x + 1, y, x + 1, y + 1],
      [x + 1, y + 1, x, y + 1],
      [x, y + 1, x, y],
    );
  for (const [a, b, c, d] of sides) have.add(`${key(a, b)}>${key(c, d)}`);
  for (const [a, b, c, d] of sides) {
    if (have.has(`${key(c, d)}>${key(a, b)}`)) continue;
    const from = key(a, b);
    edges.set(from, [...(edges.get(from) ?? []), [c, d]]);
  }
  const first = edges.keys().next().value!;
  const points: [number, number][] = [];
  let at = first;
  do {
    const [x, y] = at.split(",").map(Number) as [number, number];
    points.push([x, y]);
    const next = edges.get(at)!.shift()!;
    at = key(next[0], next[1]);
  } while (at !== first);
  // Drop the corners where the outline runs straight on.
  return points.filter((p, i) => {
    const prev = points[(i + points.length - 1) % points.length]!;
    const next = points[(i + 1) % points.length]!;
    return (
      (next[0] - p[0]) * (p[1] - prev[1]) !==
      (next[1] - p[1]) * (p[0] - prev[0])
    );
  });
}

/** Neighboring groups always differ; up to six groups each get their own
 * tone, so a group continued on the next grid reads as the same group. The
 * strong tones are half transparent so the grid lines show through. */
const GROUP_FILLS = [
  { fill: "accent-fill" },
  { fill: "warm-fill" },
  { fill: "gold-fill" },
  { fill: "accent", opacity: 0.45 },
  { fill: "gold", opacity: 0.45 },
  { fill: "warm", opacity: 0.4 },
] as const;
/** At most this many groups fit one scene with its grids. */
export const MAX_DRAWN_GROUPS = 50;

/** `total` hundredths dealt in snake order into equal groups of
 * `groupSize`, on as many grids as they need, side by side. Each group is
 * outlined; its ids are `g<group>p<part>`, one part per grid it reaches. */
export function groupedHundredths(total: number, groupSize: number): Element[] {
  if (total < 1 || groupSize < 1 || total % groupSize !== 0)
    throw new Error("Groups must cover every shaded hundredth");
  if (total > 200) throw new Error("At most two grids");
  if (total / groupSize > MAX_DRAWN_GROUPS)
    throw new Error("Too many groups to draw");
  const runs: Element[] = [];
  const groups = total / groupSize;
  const palette = groups <= GROUP_FILLS.length ? GROUP_FILLS.length : 3;
  for (let group = 0; group * groupSize < total; group++) {
    let index = group * groupSize;
    const stop = index + groupSize;
    for (let part = 0; index < stop; part++) {
      const grid = Math.floor(index / 100);
      const length = Math.min(stop - index, 100 - (index % 100));
      runs.push({
        type: "polygon",
        id: `g${group}p${part}`,
        points: outline(
          Array.from({ length }, (_, i) => snakeCell((index % 100) + i)),
        ).map(([x, y]) => [x + grid * 12, y]),
        ...GROUP_FILLS[group % palette]!,
        stroke: "ink",
        width: 2.5,
      });
      index += length;
    }
  }
  const grids = Math.ceil(total / 100);
  return [
    ...runs,
    ...Array.from({ length: grids }, (_, g) =>
      gridPath(`lines${g}`, g * 12, 0),
    ),
  ];
}

/** A circle cut into 10 equal sectors, the first `k` filled, with each
 * sector's edges drawn. */
export function circleTenths(k: number): Element[] {
  const spokes: PathOp[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (i * 36 * Math.PI) / 180;
    spokes.push(
      ["M", 0, 0],
      [
        "L",
        Math.round(5 * Math.cos(angle) * 1e6) / 1e6,
        Math.round(5 * Math.sin(angle) * 1e6) / 1e6,
      ],
    );
  }
  return [
    ...Array.from({ length: 10 }, (_, i) => ({
      type: "arc" as const,
      id: `s${i}`,
      center: [0, 0] as [number, number],
      r: 5,
      from: i * 36,
      to: (i + 1) * 36,
      fill: (i < k ? "accent-fill" : "paper") as "accent-fill" | "paper",
      stroke: "ink" as const,
    })),
    { type: "path", id: "spokes", d: spokes, stroke: "ink", width: 1.5 },
    {
      type: "circle",
      id: "rim",
      center: [0, 0],
      r: 5,
      fill: "none",
      stroke: "ink",
      width: 2,
    },
  ];
}

/** A labeled set: full hundredths grids, then a grid with `partial` squares
 * shaded row by row. Shaded ids start with the prefix. */
export function gridSet(
  prefix: "a" | "b",
  wholes: number,
  partial: number,
  y0: number,
): Element[] {
  const elements: Element[] = [
    {
      type: "text",
      // From version 5 the name stands clear of the grid.
      at: [0, y0 + (wordingSince(5) ? 12.6 : 11.4)],
      text: prefix === "a" ? "Set A" : "Set B",
      font: "sans",
      bold: true,
      align: [-1, -1],
    },
  ];
  for (let g = 0; g < wholes; g++)
    elements.push(
      {
        type: "rect",
        id: `${prefix}w${g}`,
        at: [g * 12, y0],
        size: [10, 10],
        fill: "accent-fill",
      },
      gridPath(`${prefix}lines${g}`, g * 12, y0),
    );
  if (partial > 0)
    elements.push(...hundredthsGrid(partial, `${prefix}p`, wholes * 12, y0));
  return elements;
}

/** A strip of `parts` equal parts side by side, the first `shaded` filled.
 * The strip is 10 units long whatever its parts. */
export function tenthsStrip(shaded: number, parts = 10): Element[] {
  return Array.from({ length: parts }, (_, i) => ({
    type: "rect" as const,
    id: `t${i}`,
    at: [(i * 10) / parts, 0] as [number, number],
    size: [10 / parts, 1.5] as [number, number],
    fill: (i < shaded ? "accent-fill" : "paper") as "accent-fill" | "paper",
    stroke: "ink" as const,
    width: 1.5,
  }));
}

/** Number line from `min` to `max` in `parts` equal steps, point `steps` from the start. */
export function decimalLine(
  min: number,
  max: number,
  parts: number,
  steps: number,
): Scene {
  if (steps < 1 || steps >= parts)
    throw new Error("The point sits strictly inside the line");
  const at = min + ((max - min) * steps) / parts;
  const spec =
    min === 0 && max === 1 && parts >= 2 && parts <= 16
      ? { min, max, denominator: parts, labels: [0, 1] as number[] }
      : { min, max, step: (max - min) / parts, labels: [min, max] };
  return numberLine(spec)
    .mark(at, { label: "P" })
    .scene({ width: 260, maxHeight: 140 });
}
