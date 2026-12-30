/**
 * Matrices: bracketed grids of entries that the kit lays out side by side, and
 * the work done on them.
 *
 * A `multiply` lifts a row, stands it against a column on a workbench, writes
 * each paired product and lands their sum in one entry of the product. The kit
 * computes every product and sum, and refuses an entry that disagrees. `swap`,
 * `negate` and `divide` change the entries of a matrix where it stands.
 *
 * Everything here is pure: arithmetic, geometry in the block's own units (one
 * entry is one unit high, y up, the block's top-left corner at 0, 0) and
 * functions of time. `matrix-view.ts` draws it. Every width comes from the
 * text itself, at its widest over the whole shot, so nothing ever makes room.
 */
import { tableCell, type Box, type Pt, type TableSpec } from "./table";

// ------------------------------------------------------------------ arithmetic
type Q = { n: number; d: number };
/** A sum of terms: letters ("" for a number, "x", "xy") to their coefficient, in the order written. */
export type Terms = Map<string, Q>;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
const q = (n: number, d = 1): Q => {
  const g = (gcd(n, d) || 1) * (d < 0 ? -1 : 1);
  return { n: n / g || 0, d: d / g };
};
const decimal = (s: string): Q => {
  const [whole, part = ""] = s.split(".");
  return q(Number((whole || "0") + part), 10 ** part.length);
};
/** TeX without its colours and spacing. */
export function plainTex(tex: string): string {
  let s = tex, was = "";
  while (s !== was) { was = s; s = s.replace(/\\c[abgmvw]\{((?:[^{}]|\{[^{}]*\})*)\}/g, "$1"); }
  return s.replace(/\\[dt]frac/g, "\\frac").replace(/\\[,;:! ]|\\left|\\right|\\cdot(?![a-z])|[\s−&]/g, (m) => (m === "−" ? "-" : ""));
}
/** An entry as numbers and letters: `-8`, `0.5`, `\frac{1}{4}`, `x`, `-3y`, `2k+10`. Undefined when it is anything else. */
export function readTerms(tex: string): Terms | undefined {
  let s = plainTex(tex);
  if (!s) return undefined;
  const out: Terms = new Map();
  for (let first = true; s; first = false) {
    const m = s.match(/^([+-]?)(?:(-?)\\frac\{(-?\d+)\}\{(\d+)\}|(\d+(?:\.\d+)?|\.\d+))?((?:[A-Za-z](?:_(?:\w|\{\w+\}))?)*)/)!;
    if ((!first && !m[1]) || (m[3] === undefined && m[5] === undefined && !m[6])) return undefined;
    const size = m[3] !== undefined ? (Number(m[4]) ? q(Number(m[3]), Number(m[4])) : undefined) : m[5] !== undefined ? decimal(m[5]) : q(1);
    if (!size) return undefined;
    const sign = (m[1] === "-" ? -1 : 1);
    addTerm(out, sortLetters(m[6]!), q(sign * size.n, size.d));
    s = s.slice(m[0].length);
  }
  return out;
}
const sortLetters = (s: string) => (s.match(/[A-Za-z](?:_(?:\w|\{\w+\}))?/g) ?? []).sort().join("");
const addTerm = (to: Terms, letters: string, c: Q) => {
  const was = to.get(letters) ?? q(0);
  to.set(letters, q(was.n * c.d + c.n * was.d, was.d * c.d));
};
export function times(a: Terms, b: Terms): Terms {
  const out: Terms = new Map();
  for (const [x, p] of a) for (const [y, r] of b) addTerm(out, sortLetters(x + y), q(p.n * r.n, p.d * r.d));
  return out;
}
export function plus(a: Terms, b: Terms, sign = 1): Terms {
  const out: Terms = new Map(a);
  for (const [x, c] of b) addTerm(out, x, q(sign * c.n, c.d));
  return out;
}
export function sameTerms(a: Terms, b: Terms): boolean {
  return [...plus(a, b, -1).values()].every((c) => c.n === 0);
}
/** Back to TeX: `4x-8y`. Zero terms go; decimals stay decimals when the work was written with them. */
export function writeTerms(terms: Terms, decimals = false): string {
  let out = "";
  for (const [letters, c] of terms) {
    if (c.n === 0) continue;
    const size = Math.abs(c.n), sign = c.n < 0 ? "-" : out ? "+" : "";
    const ends = decimals && /^2*5*$/.test(primes(c.d));
    const number = c.d === 1 ? (size === 1 && letters ? "" : String(size)) : ends ? String(Number((size / c.d).toFixed(10))) : `\\frac{${size}}{${c.d}}`;
    out += sign + number + letters;
  }
  return out || "0";
}
function primes(d: number): string {
  let out = "";
  for (const p of [2, 5]) while (d % p === 0) { d /= p; out += p; }
  return d === 1 ? out : "x";
}

/**
 * The coefficients an equation gives a row, and its constant: `-4x+y=17` in x,
 * y is [-4, 1] and 17. A letter that is missing has coefficient 0.
 */
export function readEquation(tex: string, vars: string[]): { row: Terms[]; constant: Terms } {
  const sides = plainTex(tex).split("=");
  const [left, right] = sides.map(readTerms);
  if (sides.length !== 2 || !left || !right) throw new Error(`"${tex}" is not an equation of single terms, like 4x-8y=8`);
  if ([...right].some(([k, c]) => k && c.n) || [...left].some(([k, c]) => !k && c.n))
    throw new Error(`"${tex}" still has an unknown on the right or a constant on the left. Write it with the unknowns on the left and the constant on the right, then send that line`);
  const odd = [...left.keys()].find((k) => !vars.includes(k));
  if (odd !== undefined) throw new Error(`"${tex}" has "${odd}", which is not one of the unknowns ${vars.join(", ")}`);
  return { row: vars.map((v) => new Map([["", left.get(v) ?? q(0)]])), constant: right };
}

// ------------------------------------------------------------------ type
/** About how wide a piece of TeX is, in ems. An over-estimate is only a little air. */
export function texWidth(tex: string): number {
  let s = tex, extra = 0, was = "";
  while (s !== was) { was = s; s = s.replace(/\\c[abgmvw]\{((?:[^{}]|\{[^{}]*\})*)\}/g, "$1"); }
  s = s.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a: string, b: string) => { extra += Math.max(texWidth(a), texWidth(b)) + 0.24; return ""; });
  s = s.replace(/\\(?:text|mathrm|textbf|mathbf)\{([^{}]*)\}/g, (_, a: string) => { extra += 0.52 * a.length; return ""; });
  s = s.replace(/[_^](?:\{([^{}]*)\}|(\S))/g, (_, a?: string, b?: string) => { extra += 0.72 * texWidth(a ?? b ?? ""); return ""; });
  s = s.replace(/\\[A-Za-z]+/g, () => { extra += 0.8; return ""; });
  [...s].forEach((c, i) => {
    if (/[+\-−=]/.test(c)) extra += 0.78 + (i > 0 ? 0.5 : 0);
    else if (/[.,]/.test(c)) extra += 0.3;
    else if (/\d/.test(c)) extra += 0.5;
    else if (/[A-Z]/.test(c)) extra += 0.78;
    else if (/[a-z?]/.test(c)) extra += 0.58;
    else if (/[()|]/.test(c)) extra += 0.4;
  });
  return extra;
}
/** Prose with $math$. */
export const proseWidth = (s: string) => s.split("$").reduce((w, x, i) => w + (i % 2 ? texWidth(x) : 0.54 * x.length), 0);
const TALL = 1.5;
/** Type sizes, in entries' heights: an entry, a matrix's name, and the names of rows and columns. */
export const EM = 0.54, NAME_EM = 0.46, HEAD_EM = 0.36;
/** The air between the entries and their bracket, and what is left clear outside it. */
export const PAD = 0.2, EDGE = 0.12;
const OP_GAP = 0.36, BENCH_GAP = 0.6, SIGN_W = 0.62, LINE_GAP = 0.55, NAME_H = 0.8, HEAD_H = 0.66;

// ------------------------------------------------------------------ the parts
export type MatrixInput = {
  id: string;
  matrix: string[][] | { of: string[] };
  op?: string; name?: string; rows?: string[]; cols?: string[]; line?: number; cross?: boolean; later?: boolean;
};
export type Place = [number, number];
/** An entry keeps its identity when it changes place or text. */
export type Token = { home: Place; moves: { t0: number; dur: number; to: Place }[]; texts: { t0: number; dur: number; tex: string }[] };
export type Mat = { id: string; p: MatrixInput; m: number; n: number; later: boolean; tokens: Token[]; op: string; product?: [string, string] };
export type Card = { role: "left" | "right"; /** A row is rust and a column blue; so are the two diagonals. */ ink: "warm" | "blue"; from: { id: string; place: Place; tex: string }[]; /** Bench rows its entries stand in. */ rows: number[]; turn: boolean; /** Already standing from the multiply before. */ stays: boolean };
export type Work = {
  t0: number; travel: number; cards: Card[];
  products: { tex: string; at: number }[];
  /** A row and a column of different lengths: the places with no partner. */
  alone: { role: "left" | "right"; row: number }[];
  total?: { word: string; tex: string; at: number };
  land?: { id: string; place: Place; tex: string; t0: number; dur: number };
  /** Where the cards came from, marked while the work lasts. */
  lanes: { id: string; sub: string; ink: "warm" | "blue" }[];
  end: number; /** Its end is the next multiply, which takes its place. */ replaced?: Work;
};
export type MultiplyAction = { target: string[]; into?: string };
/** The stage's own ease: quick to start, long settle. */
const smooth = (u: number) => { u = Math.min(1, Math.max(0, u)); return u * u * u * (u * (u * 6 - 15) + 10); };

export const tokenPlace = (k: Token, t: number): Place => k.moves.reduce<Place>((p, m) => (t >= m.t0 + m.dur / 2 ? m.to : p), k.home);
export const tokenTex = (k: Token, t: number) => k.texts.reduce((s, x) => (t >= x.t0 ? x.tex : s), "");

export class Matrices {
  mats = new Map<string, Mat>();
  works: Work[] = [];
  /** Each matrix's cells, as a table whose header row and label column hold the names. */
  spec = new Map<string, TableSpec>();
  /** The block's own box, everything it will ever hold included. */
  box: Box = { x: 0, y: 0, w: 0, h: 0 };
  bench = { x: 0, y: 0, wl: 1, wr: 1, wp: 1, h: 1 };
  /** Each line's middle height, for its signs. */
  signs = new Map<string, Pt>();
  cross?: Mat;

  constructor(parts: MatrixInput[]) {
    for (const p of parts) {
      let rows: string[][], product: [string, string] | undefined;
      if (Array.isArray(p.matrix)) rows = p.matrix;
      else {
        const [a, b] = p.matrix.of.map((id) => this.mats.get(id));
        if (!a || !b) throw new Error(`matrix ${p.id}: "of" names two matrices listed before it, like ["A", "B"].`);
        if (a.n !== b.m) throw new Error(`matrix ${p.id}: ${a.id} has ${a.n} columns and ${b.id} has ${b.m} rows, so the product is not defined.`);
        product = [a.id, b.id];
        const start = (x: Mat, r: number, c: number) => this.at(x, [r, c], -Infinity).texts[0]!.tex;
        rows = Array.from({ length: a.m }, (_, r) => Array.from({ length: b.n }, (_, c) =>
          this.sumOf(Array.from({ length: a.n }, (_, k) => [start(a, r + 1, k + 1), start(b, k + 1, c + 1)] as [string, string]), 1, `matrix ${p.id}`).tex));
      }
      const m = rows.length, n = rows[0]!.length;
      if (rows.some((r) => r.length !== n)) throw new Error(`matrix ${p.id}: every row needs ${n} entries, as its first row has.`);
      for (const [key, want] of [["rows", m], ["cols", n]] as const) if (p[key] && p[key]!.length !== want) throw new Error(`matrix ${p.id}: ${p[key]!.length} names in "${key}" for ${want} ${key === "rows" ? "rows" : "columns"}.`);
      if (p.cross && !product) throw new Error(`matrix ${p.id}: "cross" goes on a product, whose "matrix" is {"of": ["A", "B"]}.`);
      const first = ![...this.mats.values()].some((x) => (x.p.line ?? 1) === (p.line ?? 1));
      const mat: Mat = {
        id: p.id, p, m, n, product, later: p.later ?? !!product, op: p.cross ? "" : p.op ?? (product && !first ? "=" : ""),
        tokens: rows.flatMap((row, r) => row.map((tex, c) => ({ home: [r + 1, c + 1] as Place, moves: [], texts: [{ t0: -Infinity, dur: 0, tex }] }))),
      };
      this.mats.set(p.id, mat);
      if (p.cross) this.cross = mat;
    }
    if (this.cross && ([...this.mats.keys()].length !== 3 || [...this.mats.values()].some((x) => x.p.line)))
      throw new Error(`matrix ${this.cross.id}: a "cross" figure holds exactly the two factors and their product, on no "line".`);
  }

  // ---- names
  mat(id: string, what: string): Mat {
    const m = this.mats.get(id);
    if (!m) throw new Error(`${what}: no matrix is named ${id}.`);
    return m;
  }
  /** The entries a name reaches: `1.2`, `row.1`, `col.2`, `main` and `off` (the diagonals), or `entries`. */
  places(id: string, sub: string, what = "matrix"): Place[] {
    const { m, n } = this.mat(id, what);
    const run = (k: number) => Array.from({ length: k }, (_, i) => i + 1);
    if (sub === "entries") return run(m).flatMap((r) => run(n).map((c) => [r, c] as Place));
    if ((sub === "main" || sub === "off") && m === n) return run(m).map((r) => [r, sub === "main" ? r : n + 1 - r]);
    const g = sub.match(/^(row|col)\.(\d+)$/), k = Number(g?.[2]);
    if (g && k >= 1 && k <= (g[1] === "row" ? m : n)) return g[1] === "row" ? run(n).map((c) => [k, c]) : run(m).map((r) => [r, k]);
    const e = sub.match(/^(\d+)\.(\d+)$/), r = Number(e?.[1]), c = Number(e?.[2]);
    if (e && r >= 1 && r <= m && c >= 1 && c <= n) return [[r, c]];
    throw new Error(`${what}: there is no "${id}.${sub}". ${id} has ${m} row${m > 1 ? "s" : ""} and ${n} column${n > 1 ? "s" : ""}: ${id}.row.1, ${id}.col.1, ${id}.1.${n} (row, then column)${m === n && m > 1 ? `, ${id}.main and ${id}.off (its diagonals)` : ""}, or ${id}.entries.`);
  }
  /** The keys fades and tints are kept under: `A.1.2` for one entry. The part itself and `AX.work` stay whole. */
  keys(target: string, what: string): string[] {
    const [id, ...rest] = target.split("."), sub = rest.join(".");
    this.mat(id!, what);
    if (!sub) return [target];
    return this.places(id!, sub, `${what} "${target}"`).map(([r, c]) => `${id}.${r}.${c}`);
  }
  at(m: Mat, [r, c]: Place, t: number): Token {
    return m.tokens.find((k) => { const p = k.moves.reduce<Place>((was, x) => (t >= x.t0 ? x.to : was), k.home); return p[0] === r && p[1] === c; })!;
  }
  private sumOf(pairs: [string, string][], sign: number, what: string) {
    const decimals = pairs.flat().some((x) => /\d*\.\d/.test(x));
    const read = (x: string) => {
      const v = readTerms(x);
      if (!v) throw new Error(`${what}: the kit cannot multiply "${x}". Entries are numbers, fractions and single letters with a coefficient: -8, \\frac{1}{4}, x, 3k.`);
      return v;
    };
    const products = pairs.map(([a, b]) => times(read(a), read(b)));
    const total = products.reduce((s, p, i) => (i ? plus(s, p, sign) : p));
    return { products: products.map((p) => writeTerms(p, decimals)), total, tex: writeTerms(total, decimals) };
  }

  // ---- actions, in the order of time
  /** `words`: when each product is said (`p0`, `p1`, …) and the total (`total`). Gives back how long the whole motion takes. */
  multiply(a: MultiplyAction, t0: number, dur: number, words: Record<string, number> = {}): number {
    const what = `multiply ${a.target.join(" by ")}`;
    const [x, y] = a.target.map((s) => { const [id, ...rest] = s.split("."); return { id: id!, sub: rest.join("."), places: this.places(id!, rest.join("."), what) }; }) as [Side, Side];
    type Side = { id: string; sub: string; places: Place[] };
    const tex = (id: string, p: Place) => this.at(this.mat(id, what), p, t0);
    const entry = (s: Side, p: Place) => ({ id: s.id, place: p, tex: tokenTex(tex(s.id, p), t0) });
    const diagonals = x.id === y.id && x.sub === "main" && y.sub === "off";
    if (!diagonals && !(/^row\./.test(x.sub) && /^col\./.test(y.sub)))
      throw new Error(`${what}: name a row and then a column (["A.row.1", "B.col.1"]), or the two diagonals of one matrix for its determinant (["A.main", "A.off"]).`);
    if (diagonals && x.places.length !== 2) throw new Error(`${what}: only a 2 by 2 matrix has ad - bc for its determinant.`);
    const left = x.places.map((p) => entry(x, p)), right = y.places.map((p) => entry(y, p));
    let cards: Card[], pairs: [string, string][];
    if (diagonals) {
      // each diagonal's two entries stand on one line: a times d, then b times c
      const one = (e: Card["from"][number], role: Card["role"], row: number): Card => ({ role, ink: row ? "blue" : "warm", from: [e], rows: [row], turn: false, stays: false });
      cards = [one(left[0]!, "left", 0), one(left[1]!, "right", 0), one(right[0]!, "left", 1), one(right[1]!, "right", 1)];
      pairs = [[left[0]!.tex, left[1]!.tex], [right[0]!.tex, right[1]!.tex]];
    } else {
      cards = [{ role: "left", ink: "warm", from: left, rows: left.map((_, i) => i), turn: true, stays: false }, { role: "right", ink: "blue", from: right, rows: right.map((_, i) => i), turn: false, stays: false }];
      pairs = left.slice(0, right.length).map((l, i) => [l.tex, right[i]!.tex]);
    }
    const uneven = !diagonals && left.length !== right.length;
    if (uneven && a.into) throw new Error(`${what}: the row has ${left.length} entries and the column ${right.length}, so nothing lands. Leave out "into" to show the entry with no partner.`);
    // the bench as the last multiply left it: a row or column used again stays standing
    const before = this.works.at(-1);
    if (before && before.end > t0) {
      before.end = t0;
      for (const c of cards) c.stays = !diagonals && before.cards.some((b) => b.role === c.role && JSON.stringify(b.from) === JSON.stringify(c.from));
    }
    const work: Work = { t0, travel: dur, cards, products: [], alone: [], end: Infinity, lanes: [{ id: x.id, sub: x.sub, ink: "warm" }, { id: y.id, sub: y.sub, ink: "blue" }] };
    if (before && before.end === t0) before.replaced = work;
    this.works.push(work);
    if (words.p0 !== undefined) work.travel = Math.min(dur, Math.max(0.45, words.p0 - t0 - 0.05));
    let last = t0 + work.travel;
    if (uneven) {
      const n = Math.min(left.length, right.length);
      for (let row = n; row < Math.max(left.length, right.length); row++) work.alone.push({ role: left.length > right.length ? "right" : "left", row });
      return work.travel + 0.4;
    }
    const sum = this.sumOf(pairs, diagonals ? -1 : 1, what);
    work.products = sum.products.map((p, i) => ({ tex: p, at: (last = words[`p${i}`] !== undefined ? Math.max(words[`p${i}`]!, last) : last + (i ? 0.55 : 0.2)) }));
    if (pairs.length > 1) work.total = { word: diagonals ? "difference" : "sum", tex: sum.tex, at: (last = words.total !== undefined ? Math.max(words.total, last + 0.2) : last + 0.65) };
    if (a.into) {
      const [id, ...rest] = a.into.split("."), spots = this.places(id!, rest.join("."), `multiply into "${a.into}"`), into = this.mat(id!, what);
      if (spots.length !== 1) throw new Error(`multiply into "${a.into}": the sum is one number. Name one entry, like ${id}.1.1.`);
      if (into.product && !diagonals) {
        const want = [`row.${spots[0]![0]}`, `col.${spots[0]![1]}`];
        if (into.product[0] === x.id && into.product[1] === y.id && (x.sub !== want[0] || y.sub !== want[1]))
          throw new Error(`multiply into "${a.into}": ${x.id}.${x.sub} by ${y.id}.${y.sub} lands in ${id}.${x.sub.slice(4)}.${y.sub.slice(4)}.`);
      }
      const token = this.at(into, spots[0]!, t0), says = tokenTex(token, t0), value = readTerms(says);
      if (says !== "" && says !== "?" && !(value && sameTerms(value, sum.total))) throw new Error(`multiply into "${a.into}": the products add up to ${sum.tex}, but that entry says ${says}.`);
      const land = { id: id!, place: spots[0]!, tex: says && says !== "?" ? says : sum.tex, t0: last + 0.5, dur: 0.9 };
      // an entry written "?" is answered as the sum lands
      if (says === "" || says === "?") token.texts.push({ t0: land.t0 + land.dur, dur: 0.01, tex: sum.tex });
      if (work.total) work.total.tex = land.tex;
      work.land = land;
      last = land.t0 + land.dur;
    }
    return last - t0 + 0.4;
  }
  /** Clear the bench at t0. */
  clear(t0: number) {
    const w = this.works.at(-1);
    if (!w || w.end < t0) throw new Error(`hide the work: nothing is on the bench then.`);
    w.end = t0;
  }
  swap(targets: string[], t0: number, dur: number) {
    const what = `swap ${targets.join(" and ")}`;
    const spots = targets.map((s) => { const [id, ...rest] = s.split("."); return { m: this.mat(id!, what), places: this.places(id!, rest.join("."), what) }; });
    const pairs: [Place, Place][] = spots.length === 1 && spots[0]!.places.length === 2 ? [[spots[0]!.places[0]!, spots[0]!.places[1]!]] : spots.length === 2 ? spots[0]!.places.map((p, i) => [p, spots[1]!.places[i]!]) : [];
    if (!pairs.length || spots.some((s) => s.m !== spots[0]!.m || s.places.length !== spots[0]!.places.length))
      throw new Error(`${what}: two entries, two rows or two columns of one matrix change places: ["A.1.1", "A.2.2"], or a diagonal of a 2 by 2, "A.main".`);
    const m = spots[0]!.m;
    for (const [a, b] of pairs.map((p) => p.map((x) => ({ k: this.at(m, x, t0), x })) as [{ k: Token; x: Place }, { k: Token; x: Place }])) {
      if (a.k === b.k) throw new Error(`${what}: that is one entry, twice.`);
      a.k.moves.push({ t0, dur, to: b.x });
      b.k.moves.push({ t0, dur, to: a.x });
    }
  }
  /** Rewrite entries where they stand. */
  private rewrite(targets: string[], t0: number, dur: number, what: string, f: (v: Terms) => Terms) {
    for (const s of targets) {
      const [id, ...rest] = s.split("."), m = this.mat(id!, what);
      for (const p of this.places(id!, rest.join(".") || "entries", what)) {
        const k = this.at(m, p, t0), was = tokenTex(k, t0), v = readTerms(was);
        if (!v) throw new Error(`${what}: the kit cannot work with "${was}" in ${id}.${p.join(".")}.`);
        const tex = writeTerms(f(v), /\d*\.\d/.test(was));
        if (tex !== plainTex(was)) k.texts.push({ t0, dur, tex });
      }
    }
  }
  negate(targets: string[], t0: number, dur: number) {
    this.rewrite(targets, t0, dur, `negate ${targets.join(", ")}`, (v) => plus(new Map(), v, -1));
  }
  divide(targets: string[], by: string, t0: number, dur: number) {
    const d = readTerms(by), c = d?.size === 1 ? d.get("") : undefined;
    if (!c || !c.n) throw new Error(`divide ${targets.join(", ")}: "by" is a number other than 0, not "${by}".`);
    this.rewrite(targets, t0, dur, `divide ${targets.join(", ")}`, (v) => times(v, new Map([["", q(c.d, c.n)]])));
  }

  // ---- layout
  /** Set every box, once every action of the shot is known. */
  layout() {
    const all = [...this.mats.values()];
    const texts = (m: Mat) => m.tokens.flatMap((k) => k.texts.map((x) => x.tex));
    const tall = (xs: string[]) => (xs.some((x) => x.includes("frac")) ? TALL : 1);
    const size = new Map(all.map((m) => [m.id, {
      w: Math.max(1, ...texts(m).map((x) => texWidth(x) * EM + 0.4), ...(m.p.cols ?? []).map((x) => proseWidth(x) * HEAD_EM + 0.24)),
      h: tall(texts(m)),
    }]));
    if (this.cross) {
      // the product stands where the rows of one factor cross the columns of the other
      const [a, b] = this.cross.product!.map((id) => size.get(id)!), p = size.get(this.cross.id)!;
      a!.h = p.h = Math.max(a!.h, p.h); b!.w = p.w = Math.max(b!.w, p.w);
    }
    // matrices on one line keep one row height, so their rows and their names stand level
    if (!this.cross) for (const m of all) size.get(m.id)!.h = tall(all.filter((x) => (x.p.line ?? 1) === (m.p.line ?? 1)).flatMap(texts));
    const label = (m: Mat) => (m.p.rows ? Math.max(...m.p.rows.map((x) => proseWidth(x))) * HEAD_EM + 0.12 + PAD + EDGE : 0);
    const above = (m: Mat) => EDGE + (m.p.cols ? HEAD_H : 0) + (m.p.name ? NAME_H : 0);
    const put = (m: Mat, x: number, top: number) => {
      const { w, h } = size.get(m.id)!;
      this.spec.set(m.id, { at: [x - label(m), top + h], cols: m.n, rows: m.m, cell: [w, h], labelW: label(m) });
    };
    // ---- the bench
    const b = this.bench;
    let rows = 0, total = false;
    const on = { left: [] as string[], right: [] as string[], product: [] as string[] };
    for (const w of this.works) {
      for (const c of w.cards) { on[c.role].push(...c.from.map((f) => f.tex)); rows = Math.max(rows, ...c.rows.map((r) => r + 1)); }
      on.product.push(...w.products.map((x) => x.tex), ...(w.total ? [w.total.tex] : []));
      total ||= !!w.total;
    }
    const wide = (xs: string[]) => Math.max(1, ...xs.map((x) => texWidth(x) * EM + 0.4));
    b.wl = wide(on.left); b.wr = wide(on.right); b.wp = on.product.length ? wide(on.product) : 0;
    b.h = tall([...on.left, ...on.right, ...on.product]);
    const benchW = rows ? b.wl + SIGN_W + b.wr + (b.wp ? SIGN_W + b.wp : 0) : 0;
    const benchH = rows ? (rows + (total ? 1 : 0)) * b.h + (total ? 0.12 : 0) : 0;
    let x0 = Infinity, x1 = -Infinity, bottom = 0;
    const take = (l: number, r: number, low: number) => { x0 = Math.min(x0, l); x1 = Math.max(x1, r); bottom = Math.min(bottom, low); };
    if (this.cross) {
      const [A, B] = this.cross.product!.map((id) => this.mats.get(id)!) as [Mat, Mat], C = this.cross;
      const sa = size.get(A.id)!, sb = size.get(B.id)!, side = PAD + EDGE;
      const wa = label(A) + sa.w * A.n + 2 * side, hb = above(B) + sb.h * B.m;
      const room = Math.max(wa, benchW + 0.3), tallest = Math.max(hb, benchH + 0.1);
      const xc = room + (B.p.rows ? label(B) : 0.3) + side, top = -tallest - 0.45 - Math.max(above(A), above(C));
      put(B, xc, -(tallest - sb.h * B.m));
      put(A, room - side - sa.w * A.n, top);
      put(C, xc, top);
      take(0, xc + sb.w * B.n + side, top - sa.h * A.m - EDGE);
      b.x = room - 0.1 - benchW; b.y = -(tallest - benchH) + 0.02;
    } else {
      const lines = [...new Set(all.map((m) => m.p.line ?? 1))].sort((p, r) => p - r).map((n) => all.filter((m) => (m.p.line ?? 1) === n));
      const widths = lines.map((ms) => ms.reduce((w, m, i) => w + this.opWidth(m, i) + label(m) + size.get(m.id)!.w * m.n + 2 * (PAD + EDGE), 0));
      const widest = Math.max(...widths, benchW);
      let top = 0;
      lines.forEach((ms, li) => {
        const half = Math.max(...ms.map((m) => (size.get(m.id)!.h * m.m) / 2)), up = Math.max(...ms.map((m) => above(m) + (size.get(m.id)!.h * m.m) / 2));
        const middle = top - up;
        let x = (widest - widths[li]!) / 2;
        ms.forEach((m, i) => {
          const { w, h } = size.get(m.id)!, gap = this.opWidth(m, i);
          this.signs.set(m.id, [x + gap / 2, middle]);
          x += gap + label(m) + PAD + EDGE;
          put(m, x, middle + (h * m.m) / 2);
          x += w * m.n + PAD + EDGE;
        });
        top = middle - half - EDGE;
        take((widest - widths[li]!) / 2, (widest + widths[li]!) / 2, top);
        if (li < lines.length - 1) top -= LINE_GAP;
      });
      if (rows) {
        b.x = (widest - benchW) / 2; b.y = top - BENCH_GAP;
        take(b.x, b.x + benchW, b.y - benchH);
      }
    }
    this.box = { x: x0, y: bottom, w: x1 - x0, h: -bottom };
  }
  private opWidth(m: Mat, i: number) {
    return m.op ? texWidth(m.op) * EM + (i ? 2 : 1) * OP_GAP : i ? 0.1 : 0;
  }
  // ---- boxes, in the block's units
  cell(id: string, [r, c]: Place): Box { return tableCell(this.spec.get(id)!, r, c); }
  /** The box around every entry a name reaches; the whole matrix without a name. */
  region(id: string, sub = "entries"): Box {
    const cells = this.places(id, sub).map((p) => this.cell(id, p));
    const x = Math.min(...cells.map((b) => b.x)), y = Math.min(...cells.map((b) => b.y));
    return { x, y, w: Math.max(...cells.map((b) => b.x + b.w)) - x, h: Math.max(...cells.map((b) => b.y + b.h)) - y };
  }
  rowName(id: string, r: number): Pt { const b = this.cell(id, [r, 1]); return [b.x - PAD - EDGE - 0.1, b.y + b.h / 2]; }
  colName(id: string, c: number): Pt { const b = this.cell(id, [1, c]); return [b.x + b.w / 2, b.y + b.h + EDGE + HEAD_H / 2]; }
  title(id: string): Pt { const b = this.region(id); return [b.x + b.w / 2, b.y + b.h + EDGE + (this.mats.get(id)!.p.cols ? HEAD_H : 0) + NAME_H / 2]; }
  /** A box on the bench: the row's entries, the column's, the products, or the signs between them. */
  benchBox(col: "left" | "times" | "right" | "equals" | "product", row: number, total = false): Box {
    const b = this.bench, xs = { left: 0, times: b.wl, right: b.wl + SIGN_W, equals: b.wl + SIGN_W + b.wr, product: b.wl + 2 * SIGN_W + b.wr };
    const w = { left: b.wl, times: SIGN_W, right: b.wr, equals: SIGN_W, product: b.wp }[col];
    return { x: b.x + xs[col], y: b.y - (row + 1) * b.h - (total ? 0.12 : 0), w, h: b.h };
  }
  /**
   * A named point of a matrix, for the author's own labels and arrows: `1,2`
   * the middle of an entry; `left:1`, `right:1` beside a row's bracket;
   * `top:2`, `bottom:2` above and below a column.
   */
  anchor(id: string, name: string): Pt {
    const m = this.mat(id, "anchor"), all = this.region(id);
    let g = name.match(/^(\d+),(\d+)$/);
    if (g) { const b = this.cell(id, this.places(id, `${g[1]}.${g[2]}`, "anchor")[0]!); return [b.x + b.w / 2, b.y + b.h / 2]; }
    g = name.match(/^(left|right|top|bottom):(\d+)$/);
    if (g) {
      const across = g[1] === "left" || g[1] === "right", b = this.region(id, `${across ? "row" : "col"}.${g[2]}`), out = PAD + EDGE / 2;
      if (across) return [g[1] === "left" ? all.x - out : all.x + all.w + out, b.y + b.h / 2];
      return [b.x + b.w / 2, g[1] === "top" ? all.y + all.h + EDGE : all.y - EDGE];
    }
    throw new Error(`matrix ${m.id}: no anchor "${name}" ("1,2" for an entry; left:1; right:1; top:2; bottom:2).`);
  }

  // ---- motion
  /** Where an entry is at time t: on its place, or on an arc between two, so entries that change places pass each other. */
  tokenAt(id: string, k: Token, t: number): Pt {
    const mid = (p: Place): Pt => { const b = this.cell(id, p); return [b.x + b.w / 2, b.y + b.h / 2]; };
    let at = mid(k.home);
    for (const m of k.moves) {
      if (t < m.t0) break;
      const to = mid(m.to), u = smooth((t - m.t0) / m.dur), dx = to[0] - at[0], dy = to[1] - at[1], bow = 0.2 * Math.sin(Math.PI * u);
      at = [at[0] + dx * u + dy * bow, at[1] + dy * u - dx * bow];
    }
    return at;
  }
  /** Which entries a work's card carries, where the card is and where each of them is at time t. */
  cardAt(w: Work, c: Card, t: number): CardPose {
    const cells = c.from.map((f) => this.cell(f.id, f.place)), rest = c.rows.map((r) => this.benchBox(c.role, r));
    return cardPose(cells, rest, c.turn, c.stays ? 1 : smooth((t - w.t0) / w.travel));
  }
}

export type CardPose = { at: Pt; /** Along the entries, and across them. */ along: number; across: number; /** Degrees turned clockwise from lying as a row; a column's card never turns. */ deg: number; upright: boolean; entries: Pt[]; lift: number };
const centre = (b: Box): Pt => [b.x + b.w / 2, b.y + b.h / 2];
/**
 * A card between its place in the matrix and its place on the bench. It moves
 * as one stiff piece: its middle travels and it turns about that middle, the
 * left entry to the top, so its entries keep their distance all the way. (A
 * card whose corners slid straight to their new places would shrink to nothing
 * halfway round.) Its entries stay upright.
 */
export function cardPose(from: Box[], to: Box[], turn: boolean, u: number): CardPose {
  const n = from.length, mix = (a: number, b: number) => a + (b - a) * u;
  const mid = (bs: Box[]): Pt => { const a = centre(bs[0]!), b = centre(bs[n - 1]!); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const a = mid(from), b = mid(to), at: Pt = [mix(a[0], b[0]), mix(a[1], b[1])];
  const step = turn ? mix(from[0]!.w, to[0]!.h) : mix(from[0]!.h, to[0]!.h), deg = turn ? 90 * u : 90, r = (deg * Math.PI) / 180;
  const across = turn ? mix(from[0]!.h, to[0]!.w) : mix(from[0]!.w, to[0]!.w);
  return {
    at, along: step * n, across, deg, upright: !turn, lift: u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u),
    entries: from.map((_, i) => { const s = (i - (n - 1) / 2) * step; return [at[0] + s * Math.cos(r), at[1] - s * Math.sin(r)]; }),
  };
}
