import { count } from "./agreement";
import type { SemanticFigure } from "./contracts";
import type { ChoiceOption } from "./chain-kit";
import { choiceSurface } from "./chain-kit";
import type { Random } from "./variation/axes";
import { scene } from "./scene/author";
import type { Element, Scene } from "./scene/spec";
import type { Surface } from "./variation/compose";

/**
 * Drawn and table comparisons on fraction-choice-compare.
 * The stated-fraction surface stays in fraction-choice-practice.ts and does
 * not call this module, so its content stream is unchanged.
 */

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const cmp = (n1: number, d1: number, n2: number, d2: number) =>
  n1 * d2 - n2 * d1;
const tex = (n: number, d: number) => `$\\frac{${n}}{${d}}$`;
const rel = (n: number) => (n > 0 ? ">" : n < 0 ? "<" : "=");
const pick = <T>(r: Random, items: readonly T[]): T =>
  items[r(0, items.length - 1)]!;
const need = (ok: boolean) => {
  if (!ok) throw new Error("Need three retries");
};

const CARD = { width: 320, maxHeight: 220 } as const;

export type Shown =
  | "sets-statement"
  | "two-totals"
  | "model-anchor"
  | "table-improper";

type SetModel = {
  shown: "sets-statement";
  n: number;
  left: number;
  right: number;
  carton: boolean;
};
type BagModel = {
  shown: "two-totals";
  shared: "numerator" | "denominator";
  left: { n: number; d: number };
  right: { n: number; d: number };
  color: string;
  thing: string;
};
type AnchorModel = {
  shown: "model-anchor";
  ask: "less" | "greater";
  shaded: number;
  parts: number;
  circle: boolean;
  choices: { n: number; d: number }[];
  correct: number;
};
type TableModel = {
  shown: "table-improper";
  noun: string;
  rows: { name: string; n: number; d: number }[];
  statements: { label: string; true: boolean; feedback: string }[];
};
export type ShownModel = SetModel | BagModel | AnchorModel | TableModel;

function circles(prefix: string, count: number, filled: number, y: number): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < count; i++)
    out.push({
      type: "circle",
      id: `${prefix}${i}`,
      center: [i * 1.05 + 0.55, y],
      r: 0.38,
      fill: i < filled ? "accent-fill" : "paper",
      stroke: "ink",
      width: 2,
    });
  return out;
}

function cells(
  prefix: string,
  count: number,
  filled: number,
  y: number,
  wide = false,
): Element[] {
  const out: Element[] = [];
  const cols = wide ? Math.ceil(count / 2) : count;
  const rows = wide ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const col = wide ? i % cols : i;
    const row = wide ? Math.floor(i / cols) : 0;
    out.push({
      type: "rect",
      id: `${prefix}${i}`,
      at: [col * 1.05, y + (rows - 1 - row) * 1.05],
      size: [0.92, 0.92],
      fill: i < filled ? "accent-fill" : "paper",
      stroke: "ink",
      width: 2,
    });
  }
  return out;
}

function labeled(id: string, text: string, at: [number, number]): Element {
  return {
    type: "text",
    id,
    at,
    text,
    font: "sans",
    size: "sm",
    align: [1, 0],
    halo: true,
  };
}

function fig(elements: Element[]): SemanticFigure {
  return { kind: "scene", scene: scene(...elements).build(CARD) };
}

function sets(r: Random): SetModel {
  const n = pick(r, [6, 8, 10, 11, 12]);
  const left = r(1, n - 1);
  let right = r(1, n - 1);
  if (right === left) right = left === n - 1 ? 1 : left + 1;
  need(left !== right);
  return { shown: "sets-statement", n, left, right, carton: n !== 11 && r(0, 1) === 0 };
}

function setScene(m: SetModel): SemanticFigure {
  const y1 = m.carton ? 2.4 : 1.7;
  const y2 = 0.15;
  const row = m.carton
    ? (prefix: string, filled: number, y: number) =>
        cells(prefix, m.n, filled, y, true)
    : (prefix: string, filled: number, y: number) =>
        circles(prefix, m.n, filled, y);
  return fig([
    labeled("t1", "Set 1", [-0.15, m.carton ? 3.0 : y1]),
    labeled("t2", "Set 2", [-0.15, m.carton ? 0.7 : y2]),
    ...row("s1c", m.left, y1),
    ...row("s2c", m.right, y2),
  ]);
}

function setOptions(m: SetModel): ChoiceOption[] {
  const sign = rel(cmp(m.left, m.n, m.right, m.n));
  const flip = sign === ">" ? "<" : ">";
  const statement = (n1: number, d1: number, op: string, n2: number, d2: number) =>
    `${tex(n1, d1)} ${op} ${tex(n2, d2)}`;
  const correct = statement(m.left, m.n, sign, m.right, m.n);
  const reversed = statement(m.left, m.n, flip, m.right, m.n);
  const equal = statement(m.left, m.n, "=", m.right, m.n);
  // Reciprocals reverse a true inequality of positive fractions.
  const swapped = statement(m.n, m.left, sign, m.n, m.right);
  need(new Set([correct, reversed, equal, swapped]).size === 4);
  need(cmp(m.n, m.left, m.n, m.right) * (sign === ">" ? 1 : -1) <= 0);
  return [
    { label: correct, correct: true },
    {
      label: reversed,
      feedback: `Set 1 has ${m.left} filled out of ${m.n}, and Set 2 has ${m.right}. The sign is turned around.`,
    },
    {
      label: equal,
      feedback: `The sets are the same size, but ${m.left} filled is not the same amount as ${m.right} filled.`,
    },
    {
      label: swapped,
      feedback: `That swaps the filled count with the size of the set. ${tex(m.n, m.left)} is not the fraction that is filled.`,
    },
  ];
}

const COLORS = ["red", "blue", "yellow", "green"] as const;
const THINGS = ["block", "tile", "square"] as const;
const DENS = [2, 3, 4, 6, 8] as const;

function bags(r: Random): BagModel {
  const shared = r(0, 1) === 0 ? "numerator" : "denominator";
  const color = pick(r, COLORS);
  const thing = pick(r, THINGS);
  if (shared === "numerator") {
    const d1 = pick(r, DENS);
    const d2 = pick(r, DENS.filter((d) => d !== d1));
    const top = r(1, Math.min(d1, d2) - 1);
    return {
      shown: "two-totals",
      shared,
      left: { n: top, d: d1 },
      right: { n: top, d: d2 },
      color,
      thing,
    };
  }
  const d = pick(r, DENS);
  const a = r(1, d - 1);
  let c = r(1, d - 1);
  if (c === a) c = a === d - 1 ? 1 : a + 1;
  need(a !== c);
  return {
    shown: "two-totals",
    shared,
    left: { n: a, d },
    right: { n: c, d },
    color,
    thing,
  };
}

function bagScene(m: BagModel): SemanticFigure {
  return fig([
    labeled("b1", "Bag 1", [-0.15, 1.55]),
    labeled("b2", "Bag 2", [-0.15, 0.2]),
    ...cells("g1c", m.left.d, m.left.n, 1.15),
    ...cells("g2c", m.right.d, m.right.n, 0),
  ]);
}

function bagOptions(m: BagModel): ChoiceOption[] {
  const order = cmp(m.left.n, m.left.d, m.right.n, m.right.d);
  need(order !== 0);
  const sign = rel(order);
  const flip = sign === ">" ? "<" : ">";
  const because = (op: string) =>
    `because ${tex(m.left.n, m.left.d)} ${op} ${tex(m.right.n, m.right.d)}`;
  const winner = order > 0 ? "Bag 1" : "Bag 2";
  const loser = order > 0 ? "Bag 2" : "Bag 1";
  const line = (bag: string, op: string) => `${bag}, ${because(op)}`;
  const piece =
    m.shared === "numerator"
      ? `A larger denominator means smaller pieces, not a larger share of ${m.color} ${m.thing}s.`
      : `The pieces are the same size, so fewer ${m.color} ${m.thing}s means a smaller fraction.`;
  return [
    { label: line(winner, sign), correct: true },
    {
      label: line(loser, sign),
      feedback: `The comparison of the two fractions is true, but it names ${loser}. ${winner} has the greater fraction.`,
    },
    {
      label: line(winner, flip),
      feedback: `${winner} does have the greater fraction, but the comparison sign is turned around.`,
    },
    { label: line(loser, flip), feedback: piece },
  ];
}

function reduced(n: number, d: number): { n: number; d: number } {
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

function anchor(r: Random): AnchorModel {
  const parts = pick(r, [2, 3, 4, 5, 6, 8, 10, 12]);
  const shaded = r(1, parts - 1);
  const ask = r(0, 1) === 0 ? "less" : "greater";
  const value = shaded / parts;
  const low = reduced(shaded, parts);
  const pool: { n: number; d: number }[] = [];
  for (const d of [2, 3, 4, 5, 6, 8, 10, 12])
    for (let n = 1; n < d; n++) {
      if (gcd(n, d) !== 1) continue;
      if (n === low.n && d === low.d) continue;
      pool.push({ n, d });
    }
  const side = (f: { n: number; d: number }) => f.n / f.d - value;
  const good = pool.filter((f) => (ask === "less" ? side(f) < 0 : side(f) > 0));
  const bad = pool.filter((f) => (ask === "less" ? side(f) > 0 : side(f) < 0));
  const trick = bad.filter((f) =>
    ask === "less" ? f.n === shaded && f.d < parts : f.n === shaded && f.d > parts,
  );
  need(good.length >= 1 && bad.length >= 3);
  const right = pick(r, good);
  const decoy = trick.length ? pick(r, trick) : pick(r, bad);
  const rest = bad.filter((f) => f !== decoy);
  const sameDen = rest.filter((f) => f.d === right.d);
  need(sameDen.length >= 1);
  const other = pick(r, sameDen);
  const thirdPool = rest.filter((f) => f !== other);
  need(thirdPool.length >= 1);
  const third = pick(r, thirdPool);
  const four = [right, third, decoy, other];
  need(new Set(four.map((f) => `${f.n}/${f.d}`)).size === 4);
  const onSide = four.filter((f) =>
    ask === "less" ? f.n / f.d < value : f.n / f.d > value,
  );
  need(onSide.length === 1 && onSide[0] === right);
  return {
    shown: "model-anchor",
    ask,
    shaded,
    parts,
    circle: r(0, 2) === 0,
    choices: four,
    correct: 0,
  };
}

function wedge(parts: number, index: number, shaded: boolean): Element[] {
  const sweep = 360 / parts;
  const from = index * sweep - 90;
  const to = from + sweep;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const x = (deg: number) => 2 + 1.5 * Math.cos(rad(deg));
  const y = (deg: number) => 1.6 + 1.5 * Math.sin(rad(deg));
  return [
    {
      type: "arc",
      id: `w${index}`,
      center: [2, 1.6],
      r: 1.5,
      from,
      to,
      fill: shaded ? "accent-fill" : "paper",
      stroke: "ink",
      width: 1.5,
    },
    {
      type: "segment",
      id: `e${index}`,
      from: [2, 1.6],
      to: [x(from), y(from)],
      stroke: "ink",
      width: 2,
    },
  ];
}

function anchorScene(m: AnchorModel): Scene {
  if (!m.circle) {
    const piece = 8 / m.parts;
    const bars: Element[] = [];
    for (let i = 0; i < m.parts; i++)
      bars.push({
        type: "rect",
        id: `p${i}`,
        at: [i * piece, 0.4],
        size: [piece * 0.92, 1.3],
        fill: i < m.shaded ? "accent-fill" : "paper",
        stroke: "ink",
        width: 2,
      });
    return scene(...bars).build(CARD);
  }
  const pieces = Array.from({ length: m.parts }, (_, i) =>
    wedge(m.parts, i, i < m.shaded),
  ).flat();
  pieces.push({
    type: "circle",
    id: "rim",
    center: [2, 1.6],
    r: 1.5,
    fill: "none",
    stroke: "ink",
    width: 2,
  });
  return scene(...pieces).build(CARD);
}

function anchorOptions(m: AnchorModel): ChoiceOption[] {
  const value = m.shaded / m.parts;
  return m.choices.map((f, i) => {
    const label = tex(f.n, f.d);
    if (i === m.correct) return { label, correct: true as const };
    const got = f.n / f.d;
    const same = Math.abs(got - value) < 1e-9;
    const feedback = same
      ? `${label} names the same amount as the shaded part, and the question asks for a fraction that is ${m.ask}.`
      : f.n === m.shaded
        ? `The top number matches the shaded count, but the bottom number changes the piece size. ${label} is ${got > value ? "greater" : "less"} than the shaded part.`
        : `${label} is ${got > value ? "greater" : "less"} than the shaded part.`;
    return { label, feedback };
  });
}

const NOUNS = [
  { noun: "rope", plural: "ropes" },
  { noun: "board", plural: "boards" },
  { noun: "wire", plural: "wires" },
  { noun: "ribbon", plural: "ribbons" },
] as const;
const NAMES = ["A", "B", "C", "D"] as const;
const TABLE_DENS = [2, 3, 4, 6, 8, 12] as const;

function mixed(n: number, d: number): string {
  const w = Math.floor(n / d);
  const rem = n % d;
  const g = gcd(rem, d);
  return `${w}\\frac{${rem / g}}{${d / g}}`;
}

function table(r: Random): TableModel {
  const w = r(5, 11);
  const picked: { n: number; d: number }[] = [];
  for (let t = 0; t < 40 && picked.length < 4; t++) {
    const d = pick(r, TABLE_DENS);
    const rem = r(1, d - 1);
    const n = w * d + rem;
    if (picked.some((p) => cmp(p.n, p.d, n, d) === 0 || p.d === d && p.n === n))
      continue;
    if (picked.some((p) => p.n === n && p.d === d)) continue;
    if (picked.filter((p) => cmp(p.n, p.d, n, d) === 0).length) continue;
    picked.push({ n, d });
  }
  need(picked.length === 4);
  need(new Set(picked.map((p) => p.n / p.d)).size === 4);
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = r(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const rows = order.map((i, k) => ({ name: NAMES[k]!, ...picked[i]! }));
  const noun = pick(r, NOUNS);
  const val = (row: { n: number; d: number }) => row.n / row.d;
  // Prefer a true comparison whose smaller value has the larger numerator.
  let best: [number, number] | null = null;
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      if (i === j || val(rows[i]!) >= val(rows[j]!)) continue;
      if (rows[i]!.n <= rows[j]!.n) continue;
      if (
        !best ||
        rows[j]!.d > rows[best[1]!]!.d ||
        (rows[j]!.d === rows[best[1]!]!.d && rows[i]!.n > rows[best[0]!]!.n)
      )
        best = [i, j];
    }
  if (!best) {
    let low = 0;
    for (let i = 1; i < 4; i++) if (val(rows[i]!) < val(rows[low]!)) low = i;
    let high = low === 0 ? 1 : 0;
    for (let i = 0; i < 4; i++)
      if (i !== low && val(rows[i]!) > val(rows[high]!)) high = i;
    best = [low, high];
  }
  const [lo, hi] = best;
  const show = (i: number) => tex(rows[i]!.n, rows[i]!.d);
  const trueLabel = `${show(lo)} < ${show(hi)}`;
  const reverse = `${show(lo)} > ${show(hi)}`;
  let numOnly = "";
  for (let i = 0; i < 4 && !numOnly; i++)
    for (let j = 0; j < 4; j++) {
      if (i === j) continue;
      if (rows[i]!.n > rows[j]!.n && val(rows[i]!) < val(rows[j]!)) {
        const label = `${show(i)} > ${show(j)}`;
        if (label !== trueLabel && label !== reverse) numOnly = label;
      }
    }
  need(numOnly.length > 0);
  let equal = "";
  let gap = Infinity;
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++) {
      const label = `${show(i)} = ${show(j)}`;
      const d = Math.abs(val(rows[i]!) - val(rows[j]!));
      if (d < gap && label !== trueLabel) {
        gap = d;
        equal = label;
      }
    }
  need(equal.length > 0 && new Set([trueLabel, reverse, numOnly, equal]).size === 4);
  const statements = [
    { label: trueLabel, true: true, feedback: "" },
    {
      label: reverse,
      true: false,
      feedback: `That turns the true comparison around. ${show(lo)} is less than ${show(hi)}.`,
    },
    {
      label: numOnly,
      true: false,
      feedback:
        "That compares only the top numbers. A larger top number is not a larger amount when the bottom numbers differ.",
    },
    {
      label: equal,
      true: false,
      feedback:
        "Those two lengths are not equal. The same whole-number part does not make the fraction parts equal.",
    },
  ];
  // Cross-multiply: exactly one statement is true.
  const truth = statements.filter((s) => {
    const m = s.label
      .replaceAll("$", "")
      .match(/\\frac\{(\d+)\}\{(\d+)\} ([<>=]) \\frac\{(\d+)\}\{(\d+)\}/);
    need(!!m);
    const c = cmp(Number(m![1]), Number(m![2]), Number(m![4]), Number(m![5]));
    const op = m![3];
    return op === "<" ? c < 0 : op === ">" ? c > 0 : c === 0;
  });
  need(truth.length === 1 && truth[0]!.true);
  return { shown: "table-improper", noun: noun.plural, rows, statements };
}

function tablePrompt(m: TableModel): string {
  const lines = m.rows
    .map((row) => `${m.noun === "ropes" ? "Rope" : m.noun === "boards" ? "Board" : m.noun === "wires" ? "Wire" : "Ribbon"} ${row.name} is ${tex(row.n, row.d)} feet.`)
    .join(" ");
  return `Four ${m.noun} have these lengths, in feet. ${lines} Which comparison is true?`;
}

export function shownModel(r: Random, shown: Shown): ShownModel {
  if (shown === "sets-statement") return sets(r);
  if (shown === "two-totals") return bags(r);
  if (shown === "model-anchor") return anchor(r);
  return table(r);
}

export function renderShown(m: ShownModel, r: Random): Surface | null {
  if (m.shown === "sets-statement") {
    const built = choiceSurface(r, {
      prompt:
        "Which statement compares the fraction of each set that is filled? The first set is on the left.",
      options: setOptions(m),
      hint: `Count the filled shapes in Set 1 and in Set 2. Each set has ${m.n} shapes, so both fractions use the denominator ${m.n}.`,
      explanation: [
        `The denominator is the number of shapes in the set. Each set has ${m.n} shapes.`,
        `Set 1 has ${m.left} filled, so its fraction is ${tex(m.left, m.n)}. Set 2 has ${m.right} filled, so its fraction is ${tex(m.right, m.n)}.`,
        `The denominators match, so the larger numerator is the larger fraction.`,
        `${tex(m.left, m.n)} ${rel(cmp(m.left, m.n, m.right, m.n))} ${tex(m.right, m.n)}.`,
      ],
    });
    return built ? { ...built, figure: setScene(m) } : null;
  }
  if (m.shown === "two-totals") {
    const sameTop = m.shared === "numerator";
    const built = choiceSurface(r, {
      prompt: `Bag 1 has ${count(m.left.n, `${m.color} ${m.thing}`)} out of ${count(m.left.d, m.thing)}. Bag 2 has ${count(m.right.n, `${m.color} ${m.thing}`)} out of ${count(m.right.d, m.thing)}. Which bag has the greater fraction of ${m.color} ${m.thing}s?`,
      options: bagOptions(m),
      hint: sameTop
        ? `Both bags have ${count(m.left.n, `${m.color} ${m.thing}`)}. Compare the denominators: a smaller denominator means larger pieces.`
        : `Both bags cut their ${m.thing}s into ${m.left.d} equal pieces. Compare how many pieces are ${m.color}.`,
      explanation: sameTop
        ? [
            `Bag 1 is ${tex(m.left.n, m.left.d)} and Bag 2 is ${tex(m.right.n, m.right.d)}.`,
            `The numerators match, so the bag with fewer ${m.thing}s has larger pieces.`,
            `${m.left.d < m.right.d ? "Bag 1" : "Bag 2"} has the greater fraction.`,
          ]
        : [
            `Bag 1 is ${tex(m.left.n, m.left.d)} and Bag 2 is ${tex(m.right.n, m.right.d)}.`,
            `The denominators match, so more ${m.color} ${m.thing}s means the greater fraction.`,
            `${m.left.n > m.right.n ? "Bag 1" : "Bag 2"} has the greater fraction.`,
          ],
    });
    return built ? { ...built, figure: bagScene(m) } : null;
  }
  if (m.shown === "model-anchor") {
    const low = reduced(m.shaded, m.parts);
    const shadedTex = tex(low.n, low.d);
    const shape = m.circle ? "circle" : "bar";
    const built = choiceSurface(r, {
      prompt: `Which fraction is ${m.ask} than the shaded part of the ${shape}?`,
      options: anchorOptions(m),
      hint: `Count the shaded parts and the equal parts in the whole. That fraction is the amount to compare. A common denominator shows which choice is ${m.ask}.`,
      explanation: [
        `The ${shape} has ${m.parts} equal parts, and ${m.shaded} of them are shaded.`,
        low.n === m.shaded
          ? `The shaded part is ${shadedTex}.`
          : `${m.shaded} shaded parts out of ${m.parts} is ${shadedTex}.`,
        `Compare each choice with ${shadedTex}.`,
        `${tex(m.choices[m.correct]!.n, m.choices[m.correct]!.d)} is ${m.ask} than ${shadedTex}.`,
      ],
    });
    return built ? { ...built, figure: { kind: "scene", scene: anchorScene(m) } } : null;
  }
  const trueOne = m.statements.find((s) => s.true)!;
  const built = choiceSurface(r, {
    prompt: tablePrompt(m),
    options: m.statements.map((s) =>
      s.true ? { label: s.label, correct: true as const } : { label: s.label, feedback: s.feedback },
    ),
    hint: `Divide each numerator by its denominator to write a mixed number. The whole-number parts match, so compare the fraction parts.`,
    explanation: [
      `Each length is an improper fraction. Divide to write it as a mixed number.`,
      m.rows
        .map((row) => `${tex(row.n, row.d)} = $${mixed(row.n, row.d)}$`)
        .join(". ") + ".",
      `The whole-number parts match, so the fraction parts decide.`,
      `${trueOne.label} is the true comparison.`,
    ],
  });
  return built;
}

/** The acceptance case for a table of improper fractions, checked by cross-multiplication. */
export function specTableTruth(): { answer: string; falseOnes: string[] } {
  const rows = [
    { n: 19, d: 2 },
    { n: 110, d: 12 },
    { n: 56, d: 6 },
    { n: 75, d: 8 },
  ];
  const less = cmp(110, 12, 75, 8) < 0;
  const numOnly = cmp(56, 6, 19, 2) > 0;
  const equal = cmp(110, 12, 56, 6) === 0;
  const reverse = cmp(110, 12, 75, 8) > 0;
  if (!less || numOnly || equal || reverse)
    throw new Error("Spec table case is not the expected truth pattern");
  return {
    answer: `${tex(110, 12)} < ${tex(75, 8)}`,
    falseOnes: [
      `${tex(56, 6)} > ${tex(19, 2)}`,
      `${tex(110, 12)} = ${tex(56, 6)}`,
      `${tex(110, 12)} > ${tex(75, 8)}`,
    ],
  };
}
