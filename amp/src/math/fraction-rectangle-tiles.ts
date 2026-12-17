import { pick, type ClauseSurface } from "./clause-kit";
import { shuffle } from "./distribution-practice";
import type { Random } from "./variation/axes";
import type { Element, PathOp, Scene } from "./scene/spec";

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
export const tileFraction = (n: number, d: number) => {
  const g = gcd(n, d);
  return d === g ? String(n / g) : `${n / g}/${d / g}`;
};
const tex = (n: number, d: number) => `\\frac{${n}}{${d}}`;
const mixed = (n: number, d: number) =>
  n < d
    ? tex(n, d)
    : n % d
      ? `${Math.floor(n / d)}${tex(n % d, d)}`
      : String(n / d);
export type TileModel = { a: number; b: number; c: number; d: number };
const models: TileModel[] = [];
for (const b of [2, 3, 4, 5, 6, 8])
  for (const d of [2, 3, 4, 5, 6, 8]) {
    const D = (b * d) / gcd(b, d);
    if (D > 12) continue;
    for (let a = 1; a < 2 * b; a++)
      for (let c = 1; c < 2 * d; c++) {
        const m = (a * D) / b,
          n = (c * D) / d;
        if (
          gcd(a, b) === 1 &&
          gcd(c, d) === 1 &&
          m >= 2 &&
          n >= 2 &&
          m <= 12 &&
          n <= 12 &&
          m * n <= 96 &&
          // The area entry must not repeat the given tile-side value.
          m * n !== D &&
          m + n !== m * n
        )
          models.push({ a, b, c, d });
      }
  }

export function tileScene({ a, b, c, d }: TileModel): Scene {
  const D = (b * d) / gcd(b, d),
    m = (a * D) / b,
    n = (c * D) / d;
  const lines: PathOp[] = [];
  for (let x = 0; x <= m; x++) lines.push(["M", x, 0], ["L", x, n]);
  for (let y = 0; y <= n; y++) lines.push(["M", 0, y], ["L", m, y]);
  const elements: Element[] = [
    { type: "path", id: "tiles", d: lines, stroke: "ink", width: 1.2 },
    {
      type: "text",
      at: [m / 2, n],
      offset: [0, -22],
      text: tileFraction(a, b),
      font: "math",
    },
    {
      type: "text",
      at: [0, n / 2],
      offset: [-10, 0],
      align: [1, 0],
      text: tileFraction(c, d),
      font: "math",
    },
    {
      type: "polygon",
      id: "sample-tile",
      points: [
        [0, -3],
        [1, -3],
        [1, -2],
        [0, -2],
      ],
      stroke: "ink",
      fill: "none",
    },
    {
      type: "text",
      at: [1, -2.5],
      offset: [14, 0],
      align: [-1, 0],
      text: `1/${D}`,
      font: "math",
    },
  ];
  return { v: 1, width: 320, maxHeight: 440, elements };
}

export function fractionRectangleTiles(
  r: Random,
  _task?: string,
  fixed?: TileModel,
): ClauseSurface {
  // Most rectangles have two proper sides; the other bins include area one and above one.
  const category = r(0, 5);
  const model =
    fixed ??
    pick(
      r,
      models.filter(({ a, b, c, d }) =>
        category < 4
          ? a < b && c < d
          : category === 4
            ? a * c === b * d
            : a * c > b * d,
      ),
    );
  const { a, b, c, d } = model,
    D = (b * d) / gcd(b, d),
    m = (a * D) / b,
    n = (c * D) / d;
  const correct = [a, b, c, d];
  // Every option multiplies two fractions in lowest terms with a denominator
  // above 1, the form the sides are given in. A wrong factor that would
  // reduce (4/4, 2/6) or be a whole (3/1) is skipped, not reduced: no option
  // reads 1/1, and no reduction hides the miscounted partition.
  const lowest = (p: number, q: number) => p > 0 && q > 1 && gcd(p, q) === 1;
  // Ways to misread one edge, each as [numerator, denominator] of that edge.
  const misreads: [string, (p: number, q: number) => number[], string][] = [
    ["flip", (p, q) => [q, p], "Reciprocals reverse the measurements; they are not the given side lengths."],
    ["fewer", (p, q) => [p - 1, q], "One part fewer on each edge makes a different rectangle."],
    ["more", (p, q) => [p + 1, q], "One part more on each edge makes a different rectangle."],
    ["split", (p, q) => [p, q + 1], "One more partition in each whole makes both fractional units smaller."],
    ["merge", (p, q) => [p, q - 1], "One fewer partition in each whole makes both fractional units larger."],
    ["both", (p, q) => [p + 1, q + 1], "Adding a part and a partition to each edge changes both side lengths."],
    ["double", (p, q) => [p, 2 * q], "Doubling the partitions halves each fractional unit, so both sides shrink."],
  ];
  const fit = (list: { factors: number[]; why: string }[]) =>
    list.filter(({ factors: [p, q, s, t] }) => lowest(p!, q!) && lowest(s!, t!));
  // The same misreading on both edges first; mixed misreadings only fill a
  // bank that would otherwise be short. Both edges always change.
  const same = fit(
    misreads.map(([, f, why]) => ({ factors: [...f(a, b), ...f(c, d)], why })),
  );
  const mixedPairs = fit(
    misreads.flatMap(([i, f]) =>
      misreads
        .filter(([j]) => j !== i)
        .map(([, g]) => ({
          factors: [...f(a, b), ...g(c, d)],
          why: "Each side length was read differently; use the given lengths.",
        })),
    ),
  );
  const value = ([p, q, s, t]: number[]) => tileFraction(p! * s!, q! * t!);
  const values = new Set([value(correct)]);
  const wrong = [...shuffle(r, same), ...shuffle(r, mixedPairs)]
    .filter(({ factors }) => {
      const v = value(factors);
      if (values.has(v)) return false;
      values.add(v);
      return true;
    })
    .slice(0, 3);
  if (wrong.length !== 3) throw new Error("Need three distinct tile products");
  const rows = shuffle(r, [
    { factors: correct, why: "", right: true },
    ...wrong.map((x) => ({ ...x, right: false })),
  ]);
  const productTex = ([p, q, s, t]: number[]) =>
    `${tex(p!, q!)}\\times${tex(s!, t!)}`;
  const options = rows.map(({ factors }, i) => ({
    id: "abcd"[i]!,
    label: `$${productTex(factors)}$`,
  }));
  const key = options[rows.findIndex((x) => x.right)]!.id;
  const answers = [
    String(m * n),
    tileFraction(1, D * D),
    tileFraction(m * n, D * D),
  ];
  return {
    prompt: `This rectangle is $${mixed(a, b)}$ ${a > b ? "meters" : "meter"} by $${mixed(c, d)}$ ${c > d ? "meters" : "meter"}. Each small square has side length $${tex(1, D)}$ meter. Find the number of tiles, the area of one tile, and the rectangle's area. Choose the product of its side lengths.`,
    response: {
      kind: "structured-work",
      label: "Complete the four rows",
      layout: "steps",
      mode: "build",
      banks: [{ id: "products", label: "Side product", options }],
      rows: [
        ...[
          "Number of tiles",
          "One tile: square meters",
          "Rectangle: square meters",
        ].map((label, i) => ({
          id: `r${i + 1}`,
          label,
          fields: [{ kind: "number" as const, label, maxLength: 24 }],
        })),
        {
          id: "r4",
          label: "Product of side lengths",
          fields: [{ kind: "choice", label: "Product", bank: "products" }],
        },
      ],
    },
    answer: JSON.stringify([...answers.map((a) => [a]), [key]]),
    workGrading: {
      mode: "fields",
      fields: [
        ...answers.map((value) => [{ kind: "number" as const, value }]),
        [{ kind: "choice", accept: [key] }],
      ],
    },
    figure: { kind: "scene", scene: tileScene(model) },
    hint: `Each tile's side is $${tex(1, D)}$ meter. Count tiles across and rows down. Multiply a tile's side by itself to find its area.`,
    explanation: [
      `There are ${m} columns and ${n} rows: $${m}\\times${n}=${m * n}$ tiles. Adding the edge counts would not count every tile.`,
      `Each tile has area $${tex(1, D)}\\times${tex(1, D)}=${tex(1, D * D)}$ square meter. A square meter measures area, not a length or a count of tiles.`,
      `Multiply the tile count by the area of one tile: $${m * n}\\times${tex(1, D * D)}=${mixed((m * n) / gcd(m * n, D * D), (D * D) / gcd(m * n, D * D))}$ ${m * n === D * D ? "square meter" : "square meters"}.`,
      `Multiplying the rectangle's sides gives the same area: $${tex(a, b)}\\times${tex(c, d)}=${answers[2]!.includes("/") ? tex(...(answers[2]!.split("/").map(Number) as [number, number])) : answers[2]}$.`,
      `The count ${m * n} is not square meters. Multiplying it by $${tex(1, D)}$ uses a length, not a tile's area. Twice the sum of the sides gives perimeter, the distance around the edge.`,
      ...wrong.map((w) => `$${productTex(w.factors)}$: ${w.why}`),
    ],
  };
}
