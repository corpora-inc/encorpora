import { numberLine, scene } from "./scene/author";
import type { Element, Scene } from "./scene/spec";

/** Hundredths grids, tenths circles and number lines for decimal-model tasks.
 * A scene holds at most 64 elements, so a grid is its lines plus a few
 * rectangles, or one array per equal group. Rows are counted from the top
 * and y points up. */

export function gridLines(x0: number, y0: number): Element[] {
  const lines: Element[] = [];
  for (let k = 0; k <= 10; k++)
    lines.push(
      {
        type: "segment",
        from: [x0 + k, y0],
        to: [x0 + k, y0 + 10],
        stroke: "ink",
      },
      {
        type: "segment",
        from: [x0, y0 + k],
        to: [x0 + 10, y0 + k],
        stroke: "ink",
      },
    );
  return lines;
}

export function asScene(
  elements: Element[],
  width: number,
  maxHeight: number,
): Scene {
  return scene(...elements).build({ width, maxHeight });
}

function arrayOf(
  id: string,
  rows: number,
  columns: number,
  at: [number, number],
): Element {
  return { type: "array", id, rows, columns, shape: "square", at };
}

/** Factor `count` into rows and columns of at most 20, the array limit. */
function arrayShape(count: number): [number, number][] {
  if (count <= 20) return [[count, 1]];
  for (let columns = 10; columns >= 2; columns--)
    if (count % columns === 0 && count / columns <= 20)
      return [[count / columns, columns]];
  const columns = 10;
  const full = Math.floor(count / columns);
  const rest = count % columns;
  const parts: [number, number][] = [];
  if (full > 0) parts.push([full, columns]);
  if (rest > 0) parts.push([1, rest]);
  return parts;
}

/** `tenthsCount` tenths as full 10 by 10 arrays plus leftover columns. */
export function tenthsAsWholes(tenthsCount: number): Element[] {
  const grids = Math.floor(tenthsCount / 10);
  const columns = tenthsCount % 10;
  const elements: Element[] = [];
  for (let g = 0; g < grids; g++)
    elements.push(arrayOf(`w${g}`, 10, 10, [g * 12, 0]));
  if (columns)
    elements.push(arrayOf(`w${grids}`, 10, columns, [grids * 12, 0]));
  return elements;
}

export type ProductKind =
  | "overlap"
  | "union"
  | "columns"
  | "rows"
  | "place"
  | "added";

/** One hundredths picture of a tenths product, or of a named wrong reading. */
export function productElements(
  kind: ProductKind,
  a: number,
  b: number,
): Element[] {
  if (kind === "place") return tenthsAsWholes(a * b);
  if (kind === "added") {
    const shape = arrayShape(a + b);
    return shape.map(([rows, columns], i) =>
      arrayOf(`d${i}`, rows, columns, [0, i * 3]),
    );
  }
  const elements = [...gridLines(0, 0)];
  if (kind === "overlap")
    elements.push(
      {
        type: "rect",
        id: "cols",
        at: [0, 0],
        size: [a, 10],
        fill: "warm-fill",
        opacity: 0.5,
      },
      {
        type: "rect",
        id: "rows",
        at: [0, 10 - b],
        size: [10, b],
        fill: "accent-fill",
        opacity: 0.5,
      },
      {
        type: "rect",
        id: "outline",
        at: [0, 10 - b],
        size: [a, b],
        fill: "none",
        stroke: "ink",
        width: 2.5,
      },
    );
  else if (kind === "union") {
    elements.push({
      type: "rect",
      id: "cols",
      at: [0, 0],
      size: [a, 10],
      fill: "accent-fill",
    });
    if (a < 10)
      elements.push({
        type: "rect",
        id: "rows",
        at: [a, 10 - b],
        size: [10 - a, b],
        fill: "accent-fill",
      });
  } else if (kind === "columns")
    elements.push({
      type: "rect",
      id: "cols",
      at: [0, 0],
      size: [a, 10],
      fill: "warm-fill",
    });
  else
    elements.push({
      type: "rect",
      id: "rows",
      at: [0, 10 - b],
      size: [10, b],
      fill: "warm-fill",
    });
  return elements;
}

export function productSquares(kind: ProductKind, a: number, b: number): number {
  if (kind === "overlap") return a * b;
  if (kind === "union") return 10 * a + 10 * b - a * b;
  if (kind === "columns") return 10 * a;
  if (kind === "rows") return 10 * b;
  if (kind === "place") return 10 * a * b;
  return a + b;
}

/** Rectangles of one group inside 10-wide grids, plus the grid lines.
 * Returns null when the drawing would pass 64 elements. */
function linedGroups(total: number, groupSize: number): Element[] | null {
  const grids = Math.ceil(total / 100);
  const elements: Element[] = [];
  for (let g = 0; g < grids; g++) elements.push(...gridLines(g * 12, 0));
  let index = 0;
  while (index < total) {
    const group = Math.floor(index / groupSize);
    const grid = Math.floor(index / 100);
    const local = index % 100;
    const row = Math.floor(local / 10);
    const col = local % 10;
    const room = Math.min(
      10 - col,
      groupSize - (index % groupSize),
      total - index,
      100 - local,
    );
    elements.push({
      type: "rect",
      id: `g${group}p${elements.length}`,
      at: [grid * 12 + col, 9 - row],
      size: [room, 1],
      fill: (["accent-fill", "warm-fill", "gold-fill", "accent-strong", "gold-strong", "ink"] as const)[
        group % 6
      ]!,
    });
    index += room;
  }
  return elements.length <= 64 ? elements : null;
}

/** Each row of a pack is one group. Used when there are too many groups to
 * draw inside the grid lines. */
function packGroups(total: number, groupSize: number): Element[] {
  const groups = total / groupSize;
  const elements: Element[] = [];
  let left = groups;
  let index = 0;
  while (left > 0) {
    const rows = Math.min(20, left);
    elements.push(arrayOf(`pack${index}`, rows, groupSize, [index * (groupSize + 1.5), 0]));
    left -= rows;
    index++;
  }
  return elements;
}

function arrayGroups(total: number, groupSize: number): Element[] {
  if (groupSize <= 20) return packGroups(total, groupSize);
  const groups = total / groupSize;
  const elements: Element[] = [];
  const shape = arrayShape(groupSize);
  for (let group = 0; group < groups; group++) {
    let y = 0;
    shape.forEach(([rows, columns], part) => {
      elements.push(
        arrayOf(`g${group}p${part}`, rows, columns, [group * 12, y]),
      );
      y += rows + 0.4;
    });
  }
  if (elements.length > 64) throw new Error("Too many group arrays");
  return elements;
}

/** `total` hundredths in equal groups of `groupSize`. */
export function groupedHundredths(
  total: number,
  groupSize: number,
): Element[] {
  if (total < 1 || groupSize < 1 || total % groupSize !== 0)
    throw new Error("Groups must cover every shaded hundredth");
  return linedGroups(total, groupSize) ?? arrayGroups(total, groupSize);
}

/** A circle cut into 10 equal sectors, the first `k` filled. */
export function circleTenths(k: number): Element[] {
  return Array.from({ length: 10 }, (_, i) => ({
    type: "arc" as const,
    id: `s${i}`,
    center: [0, 0] as [number, number],
    r: 5,
    from: i * 36,
    to: (i + 1) * 36,
    fill: (i < k ? "accent-fill" : "paper") as "accent-fill" | "paper",
    stroke: "ink" as const,
  }));
}

/** Wholes plus a partial hundredths grid. Full grids are arrays. */
export function gridSet(
  prefix: "a" | "b",
  wholes: number,
  partial: number,
  y0: number,
): Element[] {
  const elements: Element[] = [
    {
      type: "text",
      at: [5, y0 + 12],
      text: prefix === "a" ? "Set A" : "Set B",
      font: "sans",
      align: [0, -1],
    },
  ];
  for (let g = 0; g < wholes; g++)
    elements.push(arrayOf(`${prefix}w${g}`, 10, 10, [g * 12, y0]));
  if (partial > 0) {
    const x0 = wholes * 12;
    for (let k = 0; k <= 10; k++)
      elements.push({
        type: "segment",
        from: [x0 + k, y0],
        to: [x0 + k, y0 + 10],
        stroke: "grid",
      });
    elements.push(
      {
        type: "segment",
        from: [x0, y0],
        to: [x0 + 10, y0],
        stroke: "ink",
      },
      {
        type: "segment",
        from: [x0, y0 + 10],
        to: [x0 + 10, y0 + 10],
        stroke: "ink",
      },
    );
    let left = partial;
    let row = 0;
    while (left > 0) {
      const take = Math.min(10, left);
      elements.push({
        type: "rect",
        id: `${prefix}p${row}`,
        at: [x0, y0 + (9 - row)],
        size: [take, 1],
        fill: "accent-fill",
      });
      left -= take;
      row++;
    }
  }
  return elements;
}

/** A row of 10 equal parts, the first `shaded` filled. */
export function tenthsStrip(shaded: number): Element[] {
  return Array.from({ length: 10 }, (_, i) => ({
    type: "rect" as const,
    id: `t${i}`,
    at: [i * 1.15, 0] as [number, number],
    size: [1, 1.5] as [number, number],
    fill: (i < shaded ? "accent-fill" : "paper") as "accent-fill" | "paper",
    stroke: "ink" as const,
  }));
}

/** A hundredths grid with the first `shaded` squares filled, as rows. */
export function hundredthsGrid(shaded: number): Element[] {
  const elements = [...gridLines(0, 0)];
  let left = shaded;
  let row = 0;
  while (left > 0) {
    const take = Math.min(10, left);
    elements.push({
      type: "rect",
      id: `h${row}`,
      at: [0, 9 - row],
      size: [take, 1],
      fill: "accent-fill",
    });
    left -= take;
    row++;
  }
  return elements;
}

/** Number line from `min` to `max` in `parts` equal steps, point `steps` from the start. */
export function decimalLine(
  min: number,
  max: number,
  parts: number,
  steps: number,
): Scene {
  const at = min + ((max - min) * steps) / parts;
  const spec =
    min === 0 && max === 1 && parts >= 2 && parts <= 16
      ? { min, max, denominator: parts, labels: [0, 1] as number[] }
      : { min, max, step: (max - min) / parts, labels: [min, max] };
  return numberLine(spec)
    .mark(at, { label: "P" })
    .scene({ width: 260, maxHeight: 140 });
}
