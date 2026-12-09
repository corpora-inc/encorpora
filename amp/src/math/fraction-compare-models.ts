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
  /** Which places in each set are filled. */
  leftAt: number[];
  rightAt: number[];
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
  /** The true comparison's lesser and greater lengths. */
  key: [{ n: number; d: number }, { n: number; d: number }];
};
export type ShownModel = SetModel | BagModel | AnchorModel | TableModel;

/** A filled count fills the first places; a list fills those places. */
const isFilled = (filled: number | readonly number[], i: number) =>
  typeof filled === "number" ? i < filled : filled.includes(i);

function circles(
  prefix: string,
  count: number,
  filled: number | readonly number[],
  y: number,
): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < count; i++)
    out.push({
      type: "circle",
      id: `${prefix}${i}`,
      center: [i * 1.05 + 0.55, y],
      r: 0.38,
      fill: isFilled(filled, i) ? "accent-fill" : "paper",
      stroke: "ink",
      width: 2,
    });
  return out;
}

function cells(
  prefix: string,
  count: number,
  filled: number | readonly number[],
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
      fill: isFilled(filled, i) ? "accent-fill" : "paper",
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

/** `count` places out of `n`, in an order drawn from `r`, so the filled
 * shapes are scattered and must be counted. */
function places(r: Random, n: number, count: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = r(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order.slice(0, count).sort((x, y) => x - y);
}

function sets(r: Random): SetModel {
  const n = pick(r, [6, 8, 10, 11, 12]);
  const left = r(1, n - 1);
  let right = r(1, n - 1);
  if (right === left) right = left === n - 1 ? 1 : left + 1;
  need(left !== right);
  // When the filled counts add to the set size, the unfilled-count
  // statements name the same two fractions as the true one.
  need(left + right !== n);
  return {
    shown: "sets-statement",
    n,
    left,
    right,
    carton: n !== 11 && r(0, 1) === 0,
    leftAt: places(r, n, left),
    rightAt: places(r, n, right),
  };
}

function setScene(m: SetModel): SemanticFigure {
  const y1 = m.carton ? 2.4 : 1.7;
  const y2 = 0.15;
  const row = m.carton
    ? (prefix: string, filled: readonly number[], y: number) =>
        cells(prefix, m.n, filled, y, true)
    : (prefix: string, filled: readonly number[], y: number) =>
        circles(prefix, m.n, filled, y);
  return fig([
    labeled("t1", "Set 1", [-0.15, m.carton ? 3.0 : y1]),
    labeled("t2", "Set 2", [-0.15, m.carton ? 0.7 : y2]),
    ...row("s1c", m.leftAt, y1),
    ...row("s2c", m.rightAt, y2),
  ]);
}

/**
 * The true statement, its reversed sign, and two statements that count
 * unfilled shapes: in both sets (with the true sign), and in one set (with
 * the reversed sign). Each sign is on two choices and the filled counts are
 * on two, so the key is not the choice the others agree with.
 */
function setOptions(m: SetModel): ChoiceOption[] {
  const sign = rel(cmp(m.left, m.n, m.right, m.n));
  const flip = sign === ">" ? "<" : ">";
  const statement = (n1: number, op: string, n2: number) =>
    `${tex(n1, m.n)} ${op} ${tex(n2, m.n)}`;
  const holds = (n1: number, op: string, n2: number) =>
    rel(n1 - n2) === op;
  const correct = statement(m.left, sign, m.right);
  const reversed = statement(m.left, flip, m.right);
  const emptyLeft = m.n - m.left;
  const emptyRight = m.n - m.right;
  // Unfilled counts reverse the order, so this is false with the true sign.
  const bothEmpty = statement(emptyLeft, sign, emptyRight);
  need(!holds(emptyLeft, sign, emptyRight));
  const oneEmpty = [
    { n1: m.left, n2: emptyRight, set: "Set 2" },
    { n1: emptyLeft, n2: m.right, set: "Set 1" },
  ].find((s) => s.n1 !== s.n2 && !holds(s.n1, flip, s.n2));
  need(!!oneEmpty);
  const mixed = statement(oneEmpty!.n1, flip, oneEmpty!.n2);
  need(new Set([correct, reversed, bothEmpty, mixed]).size === 4);
  return [
    { label: correct, correct: true },
    {
      label: reversed,
      feedback: `Set 1 has ${m.left} filled out of ${m.n}, and Set 2 has ${m.right}. The sign is turned around.`,
    },
    {
      label: bothEmpty,
      feedback: `That counts the shapes that are not filled in both sets. The numerators count the filled shapes: ${m.left} in Set 1 and ${m.right} in Set 2.`,
    },
    {
      label: mixed,
      feedback: `That counts the shapes that are not filled in ${oneEmpty!.set}. ${oneEmpty!.set} has ${oneEmpty!.set === "Set 1" ? m.left : m.right} filled.`,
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
      ? `A larger denominator is not a larger fraction. The same number of ${m.color} ${m.thing}s is a smaller share of a bag with more ${m.thing}s.`
      : `Both bags have ${m.left.d} ${m.thing}s, so the bag with fewer ${m.color} ${m.thing}s has the smaller fraction.`;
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
  // When the shaded count reduces, the same amount in lowest terms is a
  // wrong choice half the time: it is equal, not less or greater.
  const sameAmount = low.n !== shaded && r(0, 1) === 0;
  const third = sameAmount ? low : pick(r, thirdPool);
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
  if (rem === 0) return `${w}`;
  const g = gcd(rem, d);
  return `${w}\\frac{${rem / g}}{${d / g}}`;
}

/**
 * Four improper lengths. Two share a whole-number part, so their fraction
 * parts decide; the others may have larger wholes, and one may be a whole
 * number written as a fraction. The true statement is written with either
 * sign, and the wrong ones use both signs and one equals sign, so no symbol
 * marks the key.
 */
function table(r: Random): TableModel {
  const w = r(5, 9);
  const wholes = [w, w, w + r(0, 2), w + r(1, 2)];
  const picked: { n: number; d: number }[] = [];
  let exact = r(0, 2) === 0;
  for (const whole of wholes) {
    let made = false;
    for (let t = 0; t < 20 && !made; t++) {
      const d = pick(r, TABLE_DENS);
      const rem = exact ? 0 : r(1, d - 1);
      const n = whole * d + rem;
      if (picked.some((p) => cmp(p.n, p.d, n, d) === 0)) continue;
      picked.push({ n, d });
      exact = false;
      made = true;
    }
    need(made);
  }
  need(new Set(picked.map((p) => p.n / p.d)).size === 4);
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = r(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const rows = order.map((i, k) => ({ name: NAMES[k]!, ...picked[i]! }));
  const noun = pick(r, NOUNS);
  const val = (row: { n: number; d: number }) => row.n / row.d;
  const whole = (i: number) => Math.floor(rows[i]!.n / rows[i]!.d);
  const show = (i: number) => tex(rows[i]!.n, rows[i]!.d);
  /** "i < j" for a lesser i, written either way round. */
  const written = (lo: number, hi: number, flipSides: boolean) =>
    flipSides ? `${show(hi)} > ${show(lo)}` : `${show(lo)} < ${show(hi)}`;
  const pairs: [number, number][] = [];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++)
      if (i !== j && val(rows[i]!) < val(rows[j]!)) pairs.push([i, j]);
  // The key: a lesser length with the larger numerator, so the top numbers
  // alone point the wrong way.
  const keyPairs = pairs.filter(([i, j]) => rows[i]!.n > rows[j]!.n);
  need(keyPairs.length > 0);
  const [lo, hi] = pick(r, keyPairs);
  const trueLabel = written(lo, hi, r(0, 1) === 0);
  // Top numbers only: claims the larger numerator is the longer length.
  const numPairs = keyPairs.filter(([i, j]) => !(i === lo && j === hi));
  const [nl, nh] = numPairs.length ? pick(r, numPairs) : [lo, hi];
  const numOnly = written(nh, nl, r(0, 1) === 0);
  // Bottom numbers only: claims the larger denominator is the longer length.
  const denPairs = pairs.filter(
    ([i, j]) =>
      rows[i]!.d > rows[j]!.d &&
      !(i === nl && j === nh) &&
      !(i === lo && j === hi),
  );
  need(denPairs.length > 0);
  const [dl, dh] = pick(r, denPairs);
  const denOnly = written(dh, dl, r(0, 1) === 0);
  // Equal: two lengths with the same whole-number part.
  const sameWhole: [number, number][] = [];
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++)
      if (whole(i) === whole(j)) sameWhole.push([i, j]);
  need(sameWhole.length > 0);
  const [e1, e2] = pick(r, sameWhole);
  const equal = `${show(e1)} = ${show(e2)}`;
  need(new Set([trueLabel, numOnly, denOnly, equal]).size === 4);
  // Both lengths in the true statement also appear in a false one, so a
  // length named only once does not mark the key.
  const wrongText = [numOnly, denOnly, equal].join(" ");
  need(wrongText.includes(show(lo)) && wrongText.includes(show(hi)));
  const statements = [
    { label: trueLabel, true: true, feedback: "" },
    {
      label: numOnly,
      true: false,
      feedback:
        "That compares only the numerators. A larger numerator is not a longer length when the denominators differ.",
    },
    {
      label: denOnly,
      true: false,
      feedback:
        "That compares only the denominators. A larger denominator makes smaller parts, not a longer length.",
    },
    {
      label: equal,
      true: false,
      feedback: `Those two lengths have the same whole-number part, ${whole(e1)}, but their fraction parts are not equal.`,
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
  return {
    shown: "table-improper",
    noun: noun.noun,
    rows,
    statements,
    key: [rows[lo]!, rows[hi]!],
  };
}

function tablePrompt(m: TableModel): string {
  const title = m.noun[0]!.toUpperCase() + m.noun.slice(1);
  const body = m.rows
    .map((row) => `\\text{${row.name}}&\\frac{${row.n}}{${row.d}}`)
    .join("\\\\");
  return `Four ${m.noun}s have these lengths, in feet. Which comparison is true?\n$\\begin{array}{c|c}\\text{${title}}&\\text{Length (feet)}\\\\\\hline ${body}\\end{array}$`;
}

/** Why the lesser of the key's two lengths is less. */
function keyReason(m: TableModel): string {
  const [a, b] = m.key;
  const wa = Math.floor(a.n / a.d);
  const wb = Math.floor(b.n / b.d);
  if (wa !== wb)
    return `$${mixed(a.n, a.d)}$ has the whole-number part ${wa} and $${mixed(b.n, b.d)}$ has ${wb}, so ${tex(a.n, a.d)} is less than ${tex(b.n, b.d)}.`;
  const common = (a.d * b.d) / gcd(a.d, b.d);
  const ra = ((a.n % a.d) * common) / a.d;
  const rb = ((b.n % b.d) * common) / b.d;
  return `$${mixed(a.n, a.d)}$ and $${mixed(b.n, b.d)}$ have the same whole-number part, ${wa}. Over the denominator ${common}, their fraction parts are ${tex(ra, common)} and ${tex(rb, common)}, so ${tex(a.n, a.d)} is less than ${tex(b.n, b.d)}.`;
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
        "Which statement compares the fraction of each set that is filled? Each statement names Set 1 first.",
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
        ? `Both bags have ${count(m.left.n, `${m.color} ${m.thing}`)}. The same count is a larger share of the bag with fewer ${m.thing}s.`
        : `Both bags have ${m.left.d} ${m.thing}s. Compare how many are ${m.color}.`,
      explanation: sameTop
        ? [
            `Bag 1 is ${tex(m.left.n, m.left.d)} and Bag 2 is ${tex(m.right.n, m.right.d)}.`,
            `The numerators match, so the same number of ${m.color} ${m.thing}s is a larger share of the bag with fewer ${m.thing}s.`,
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
    const key = m.choices[m.correct]!;
    const common = (low.d * key.d) / gcd(low.d, key.d);
    const built = choiceSurface(r, {
      prompt: `Which fraction is ${m.ask} than the shaded part of the ${shape}?`,
      options: anchorOptions(m),
      hint: `Count the shaded parts and the equal parts in the whole. That fraction is the amount to compare. A common denominator shows which choice is ${m.ask}.`,
      explanation: [
        `The ${shape} has ${m.parts} equal parts, and ${m.shaded} of them ${m.shaded === 1 ? "is" : "are"} shaded.`,
        low.n === m.shaded
          ? `The shaded part is ${shadedTex}.`
          : `${m.shaded} shaded parts out of ${m.parts} is ${shadedTex}.`,
        `Over the common denominator ${common}, the shaded part is ${tex((low.n * common) / low.d, common)} and ${tex(key.n, key.d)} is ${tex((key.n * common) / key.d, common)}.`,
        `So ${tex(key.n, key.d)} is ${m.ask} than ${shadedTex}. None of the other choices is ${m.ask} than the shaded part.`,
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
    hint: `Write each length as a mixed number: ${m.noun} ${m.rows[0]!.name} is ${tex(m.rows[0]!.n, m.rows[0]!.d)}, which is ${m.rows[0]!.n} ÷ ${m.rows[0]!.d}. Compare the whole-number parts first. When they match, compare the fraction parts.`,
    explanation: [
      `Each length is an improper fraction. Divide to write it as a mixed number.`,
      m.rows
        .map((row) => `${tex(row.n, row.d)} = $${mixed(row.n, row.d)}$`)
        .join(". ") + ".",
      keyReason(m),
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
