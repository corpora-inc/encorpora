/**
 * A tape: amounts to scale. Bars on one shared scale, each cut into named
 * pieces. A length is always as long as its number says, whatever happens to
 * it: a piece splits into pieces that tile it exactly, a piece that is sent or
 * leaves keeps its length, and the bar it left closes up. This file is the
 * plan and the layout, with no page: the pieces at any time, and where every
 * label goes. Boxes are pixels, x from the bars' common start, y down.
 */
export type TapeBox = { x: number; y: number; w: number; h: number };
export type TapeInk = "ink" | "muted" | "accent" | "warm" | "gold" | "blue" | "violet" | "paper" | "wood";
export type TapePieceSpec = { id: string; n: number; name?: string; tex?: string; ink?: TapeInk; start?: boolean };
export type TapeRowSpec = { id: string; name?: string; start?: boolean; pieces: TapePieceSpec[] };
export type TapeLimitSpec = { id: string; n: number; name?: string; tex?: string; ink?: TapeInk; rows?: string[]; start?: boolean };
/** What a piece splits into: an amount, "rest" for what remains, or either with a name and an ink. */
export type TapeInto = Record<string, number | "rest" | { n: number | "rest"; name?: string; tex?: string; ink?: TapeInk }>;
export type TapePiece = {
  /** `row.name`, the row it began in: it keeps this name wherever it goes. */
  id: string;
  n: number;
  name?: string;
  tex?: string;
  ink: TapeInk;
  start?: boolean;
  /** Marked `start: false` itself: showing its row or its tape does not show it. */
  waits?: boolean;
  /** The piece it was cut from, and where in it: fractions of its length. */
  parent?: string;
  span?: [number, number];
  /** One of several equal parts: labelled together with its neighbours. */
  cell?: boolean;
  /** The step that made it; 0 for a piece that was there from the start. */
  born: number;
};
type State = Record<string, string[]>;
export type TapeToward = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
type Step = { kind: "split" | "send" | "leave"; t0: number; dur: number; gone: string[]; toward?: TapeToward };

const clamp = (u: number) => Math.max(0, Math.min(1, u));
export const smooth = (u: number) => { u = clamp(u); return u * u * u * (u * (u * 6 - 15) + 10); };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const mixBox = (a: TapeBox, b: TapeBox, u: number): TapeBox => ({ x: mix(a.x, b.x, u), y: mix(a.y, b.y, u), w: mix(a.w, b.w, u), h: mix(a.h, b.h, u) });
const TOWARD: Record<TapeToward, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [0.7, -0.7], nw: [-0.7, -0.7], se: [0.7, 0.7], sw: [-0.7, 0.7] };
/** The inks a tape hands out, in order, to pieces that name none. */
const CYCLE: TapeInk[] = ["accent", "warm", "blue", "gold", "violet"];
/** No bar needs more pieces than this, and fewer read better. */
export const MAX_CELLS = 100;
export const MAX_ROWS = 8;
const quote = (s: string) => `"${s}"`;

/** An amount as TeX: dollars with commas and, when they are not whole, cents; other units after the number. */
export function amountTex(n: number, unit?: string): string {
  const comma = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, "{,}");
  if (unit === "$") {
    const cents = Math.round(Math.abs(n) * 100), sign = n < 0 && cents ? "-" : "";
    const whole = comma(String(Math.floor(cents / 100)));
    return `${sign}\\$${whole}${cents % 100 ? `.${String(cents % 100).padStart(2, "0")}` : ""}`;
  }
  const r = Math.round(n * 1000) / 1000, [int, dec] = String(Math.abs(r)).split(".") as [string, string?];
  const num = `${r < 0 ? "-" : ""}${int.length > 4 ? comma(int) : int}${dec ? `.${dec}` : ""}`;
  if (!unit) return num;
  if (unit === "%") return `${num}\\%`;
  return `${num}\\text{ ${unit.replace(/([%$&#_{}])/g, "\\$1")}}`;
}

export class TapeModel {
  readonly pieces = new Map<string, TapePiece>();
  readonly states: State[];
  readonly steps: Step[] = [];
  constructor(readonly id: string, readonly rows: TapeRowSpec[], readonly limits: TapeLimitSpec[] = []) {
    const fail = (m: string): never => { throw new Error(`tape ${id}: ${m}`); };
    if (rows.length > MAX_ROWS) fail(`${rows.length} rows; at most ${MAX_ROWS} can be read.`);
    const names = [...rows.map((r) => r.id), ...limits.map((l) => l.id)];
    const twice = names.find((n, i) => names.indexOf(n) !== i);
    if (twice) fail(`two rows or limits are named ${quote(twice)}.`);
    for (const l of limits) for (const r of l.rows ?? []) if (!rows.some((x) => x.id === r)) fail(`limit ${quote(l.id)} crosses ${quote(r)}, which is not a row.`);
    const state: State = {};
    for (const [ri, r] of rows.entries()) {
      state[r.id] = [];
      r.pieces.forEach((p, i) => {
        const pid = `${r.id}.${p.id}`;
        if (this.pieces.has(pid)) fail(`row ${quote(r.id)} has two pieces named ${quote(p.id)}.`);
        if (!(p.n > 0)) fail(`piece ${quote(pid)} needs an amount above 0.`);
        // one piece to a row: the rows are what differ, so they take the inks in turn
        const ink = p.ink ?? CYCLE[(r.pieces.length === 1 ? ri : i) % CYCLE.length]!;
        this.pieces.set(pid, { id: pid, n: p.n, name: p.name, tex: p.tex, ink, start: p.start ?? r.start, waits: p.start === false, born: 0 });
        state[r.id]!.push(pid);
      });
    }
    this.states = [state];
  }
  get last() { return this.states[this.states.length - 1]!; }
  /** `m.pay.left` without the tape's own name; the empty string is the whole tape. */
  local(target: string) { return target === this.id ? "" : target.slice(this.id.length + 1); }
  row(id: string) { return this.rows.find((r) => r.id === id); }
  limit(id: string) { return this.limits.find((l) => l.id === id); }
  /** The row a piece sits in, in a state. */
  rowOf(piece: string, state = this.last) { return Object.keys(state).find((r) => state[r]!.includes(piece)); }
  /** A piece, then the pieces it was cut from, nearest first. */
  lineage(id: string): string[] {
    const out: string[] = [];
    for (let p = this.pieces.get(id); p; p = p.parent ? this.pieces.get(p.parent) : undefined) out.push(p.id);
    return out;
  }
  /** The pieces a name stands for now: itself, or what it was cut into, left to right; a row's name is what it holds. */
  live(id: string): string[] {
    const all = this.rows.flatMap((r) => this.last[r.id]!);
    if (id === "") return all;
    if (this.row(id)) return this.last[id]!;
    return all.filter((p) => this.lineage(p).includes(id));
  }
  /** What showing a row, or the whole tape (""), brings in: not what waits for a `show` of its own. */
  shownBy(id: string): string[] {
    const rows = this.rows.filter((r) => r.id === id || (id === "" && r.start !== false)).map((r) => r.id);
    return [...rows, ...rows.flatMap((r) => this.last[r]!).filter((p) => !this.pieces.get(p)!.waits)];
  }
  /** The live pieces of a target, or an error that says what the tape has. */
  find(target: string, what: string): string[] {
    const id = this.local(target);
    const now = this.rows.flatMap((r) => this.last[r.id]!).map((p) => `${this.id}.${p}`);
    if (id && !this.row(id) && !this.pieces.has(id)) throw new Error(`${what} ${quote(target)}: tape ${this.id} has no such piece then. It has rows ${this.rows.map((r) => `${this.id}.${r.id}`).join(", ")} and pieces ${now.slice(0, 24).join(", ") || "none"}.`);
    const got = this.live(id);
    if (!got.length) throw new Error(`${what} ${quote(target)}: ${this.row(id) ? "the row is empty" : "the piece has already left the tape"}.`);
    return got;
  }
  private one(target: string, what: string): TapePiece {
    const got = this.find(target, what), id = this.local(target);
    if (this.row(id) && got.length === 1) return this.pieces.get(got[0]!)!;
    if (got.length > 1 || got[0] !== id) throw new Error(`${what} ${quote(target)}: name one uncut piece: ${got.slice(0, 24).map((p) => `${this.id}.${p}`).join(", ")}.`);
    return this.pieces.get(got[0]!)!;
  }
  private push(step: Step, next: State) { this.steps.push(step); this.states.push(next); }
  private replace(piece: TapePiece, kids: TapePiece[], t0: number, dur: number) {
    const next: State = {};
    for (const [r, list] of Object.entries(this.last)) next[r] = list.flatMap((p) => (p === piece.id ? kids.map((k) => k.id) : [p]));
    let at = 0;
    for (const k of kids) {
      if (this.pieces.has(k.id)) throw new Error(`tape ${this.id}: ${quote(k.id)} is already the name of a piece. Give the new piece another name.`);
      k.span = [at / piece.n, (at + k.n) / piece.n];
      at += k.n;
      this.pieces.set(k.id, k);
    }
    this.push({ kind: "split", t0, dur, gone: [piece.id] }, next);
  }
  /** Cut a piece into named amounts, left to right. They must add up to it. */
  split(target: string, into: TapeInto, t0: number, dur: number) {
    const piece = this.one(target, "split"), row = piece.id.split(".")[0]!;
    const parts = Object.entries(into).map(([id, v]) => ({ id, ...(typeof v === "object" ? v : { n: v }) }));
    if (parts.length < 2) throw new Error(`split ${quote(target)}: name at least two amounts.`);
    if (parts.filter((p) => p.n === "rest").length > 1) throw new Error(`split ${quote(target)}: only one amount can be "rest".`);
    const known = parts.reduce((s, p) => s + (p.n === "rest" ? 0 : p.n), 0), eps = piece.n * 1e-6;
    const rest = piece.n - known, hasRest = parts.some((p) => p.n === "rest");
    if (hasRest ? rest <= eps : Math.abs(rest) > eps)
      throw new Error(`split ${quote(target)}: the amounts add up to ${+known.toFixed(6)}, and the piece is ${+piece.n.toFixed(6)}.${hasRest ? " Nothing is left for \"rest\"." : ""}`);
    const from = Math.max(0, CYCLE.indexOf(piece.ink));
    this.replace(piece, parts.map((p, i) => {
      const n = p.n === "rest" ? rest : p.n;
      if (!(n > 0)) throw new Error(`split ${quote(target)}: ${quote(p.id)} needs an amount above 0.`);
      return { id: `${row}.${p.id}`, n, name: p.name, tex: p.tex, ink: p.ink ?? CYCLE[(from + i) % CYCLE.length]!, start: piece.start, waits: piece.waits, parent: piece.id, born: this.states.length };
    }), t0, dur);
  }
  /** Cut a piece into equal parts: `into` of them, or as many of `size` as fit, with what is left over as its own piece. */
  partition(target: string, how: { into?: number; size?: number; name?: string; rest?: string }, t0: number, dur: number) {
    const piece = this.one(target, "partition");
    if ((how.into === undefined) === (how.size === undefined)) throw new Error(`partition ${quote(target)}: give "into" (how many equal parts) or "size" (how big each part is).`);
    const count = how.into ?? Math.floor(piece.n / how.size! + 1e-9), each = how.size ?? piece.n / count;
    if (count < 1) throw new Error(`partition ${quote(target)}: a part of ${how.size} does not fit in ${piece.n}.`);
    if (count > MAX_CELLS) throw new Error(`partition ${quote(target)}: ${count} parts are too many to see; at most ${MAX_CELLS}.`);
    const over = piece.n - count * each, born = this.states.length;
    const base = { start: piece.start, waits: piece.waits, parent: piece.id, born };
    const kids: TapePiece[] = Array.from({ length: count }, (_, i) => ({ ...base, id: `${piece.id}.${i + 1}`, n: each, ink: piece.ink, cell: true }));
    if (over > piece.n * 1e-6) kids.push({ ...base, id: `${piece.id}.rest`, n: over, name: how.rest, ink: "muted" });
    if (how.name !== undefined) this.groupNames.set(piece.id, how.name);
    this.replace(piece, kids, t0, dur);
  }
  readonly groupNames = new Map<string, string>();
  /** Pieces go to the end of another bar. */
  send(targets: string[], to: string, t0: number, dur: number) {
    const row = this.local(to);
    if (!to.startsWith(`${this.id}.`) || !this.row(row)) throw new Error(`send to ${quote(to)}: name a row of the same tape: ${this.rows.map((r) => `${this.id}.${r.id}`).join(", ")}.`);
    const ids = [...new Set(targets.flatMap((t) => this.find(t, "send")))];
    const there = ids.find((p) => this.last[row]!.includes(p));
    if (there) throw new Error(`send ${quote(`${this.id}.${there}`)}: it is already in ${to}.`);
    const next: State = {};
    for (const [r, list] of Object.entries(this.last)) next[r] = list.filter((p) => !ids.includes(p));
    next[row]!.push(...ids);
    this.push({ kind: "send", t0, dur, gone: ids }, next);
  }
  /** Pieces leave; the bar closes up behind them. */
  leave(targets: string[], toward: TapeToward | undefined, t0: number, dur: number) {
    const ids = [...new Set(targets.flatMap((t) => this.find(t, "leave")))];
    const next: State = {};
    for (const [r, list] of Object.entries(this.last)) next[r] = list.filter((p) => !ids.includes(p));
    this.push({ kind: "leave", t0, dur, gone: ids, toward }, next);
  }
  /** The largest total any bar reaches, and the largest limit: what the scale must hold. */
  reach() {
    const totals = this.states.flatMap((s) => Object.values(s).map((list) => list.reduce((n, p) => n + this.pieces.get(p)!.n, 0)));
    return Math.max(0, ...totals, ...this.limits.map((l) => l.n));
  }
  /** How far step k has gone at t. */
  progress(k: number, t: number) { const s = this.steps[k]!; return clamp((t - s.t0) / s.dur); }
  movingAt(t: number) { return this.steps.some((s) => t > s.t0 + 1e-6 && t < s.t0 + s.dur - 1e-6); }
  /** In the air: sent or leaving, and not there yet. */
  flyingAt(id: string, t: number) { return this.steps.some((s) => s.kind !== "split" && s.gone.includes(id) && t > s.t0 && t < s.t0 + s.dur); }
  /** The state whose pieces are on the tape at t. */
  stateAt(t: number) { let i = 0; while (i < this.steps.length && t >= this.steps[i]!.t0) i++; return i; }
  /**
   * A piece at time t, given its box in every state that holds it: undefined
   * before it exists and once it is cut or gone. Steps fold one onto the next,
   * so a step that starts before another ends carries on from where things are.
   */
  boxAt(id: string, t: number, boxes: Map<string, TapeBox>[], upto = this.steps.length): { box: TapeBox; o: number } | undefined {
    const p = this.pieces.get(id)!;
    if (p.born > 0 && (p.born > upto || t < this.steps[p.born - 1]!.t0)) return undefined;
    let box: TapeBox;
    if (p.parent) {
      const from = this.boxAt(p.parent, t, boxes, p.born - 1)!.box, [a, b] = p.span!;
      box = { ...from, x: from.x + from.w * a, w: from.w * (b - a) };
    } else box = boxes[0]!.get(id)!;
    let o = 1;
    for (let k = p.born; k < upto; k++) {
      const s = this.steps[k]!;
      if (t < s.t0) break;
      const next = boxes[k + 1]!.get(id), raw = this.progress(k, t);
      if (next) {
        // a bar waits for the leaving piece to be clear of it before it closes up
        box = mixBox(box, next, smooth(s.kind === "leave" ? (raw - 0.3) / 0.7 : raw));
        continue;
      }
      if (s.kind === "split") return undefined;
      const d = TOWARD[s.toward ?? "s"], u = smooth(raw / 0.6);
      box = { ...box, x: box.x + d[0] * box.h * 0.7 * u, y: box.y + d[1] * box.h * 0.7 * u };
      o *= 1 - u;
      return o < 0.002 ? undefined : { box, o };
    }
    return { box, o };
  }
}

// ------------------------------------------------------------------ layout
/** Text sizes and the room around them, in stage pixels. */
export const TAPE = {
  /** A piece's text keeps this much clear of the piece's sides, and of its top and bottom. */
  padX: 11, padY: 8,
  /** Between two labels under a bar, and between two on a limit's row. */
  gap: 20,
  /** From a bar's foot to the label under it: the leader's length. */
  leader: 54,
  /** Between two lines of labels under one bar. */
  lane: 12,
  header: 12, rowGap: 34, limit: 14,
  /** How far a label may stand out past the bars' ends. */
  out: 14,
  /** A bar's thickness when the author gives none. */
  minH: 132, maxH: 220,
  /** How far a limit line stands out above and below a bar. */
  over: 18,
};
export type TapeSize = { w: number; h: number };
/** One label of one state. `owner` is the piece it names, or the pieces of a run of equal parts. */
export type TapeLabel = {
  /** Same key, same text: a label that stays put across a step keeps its element. */
  key: string;
  owners: string[];
  /** The group's name for a run of equal parts, and how many. */
  run?: { of: string; count: number };
  mode: "in" | "out";
  /** From the owner's left edge and top to the label's centre; `bend` is where its leader turns, from the owner's left edge. */
  dx: number; dy: number; bend: number;
};
export type TapeRowLayout = { top: number; bar: number; h: number; foot: number };
export type TapeLayout = {
  rows: Record<string, TapeRowLayout>;
  h: number;
  /** Pixels per unit of amount. */
  k: number;
  boxes: Map<string, TapeBox>[];
  labels: TapeLabel[][];
  limits: { id: string; x: number; label: { x: number; y: number }; spans: [number, number][] }[];
  issues: string[];
};
type Slot = { x: number; w: number };
/**
 * Keep labels in a line apart, each as near its own place as the others let it
 * be: labels that would meet settle as one block about their common middle.
 * Null when the line cannot hold them.
 */
export function spreadTape(slots: Slot[], left: number, right: number, gap: number): number[] | null {
  const order = slots.map((s, i) => ({ ...s, i })).sort((a, b) => a.x - b.x || a.i - b.i);
  if (order.reduce((n, s) => n + s.w, 0) + gap * Math.max(0, order.length - 1) > right - left + 1e-6) return null;
  type Block = { items: typeof order; w: number; at: number };
  const settle = (b: Block) => {
    let off = 0, sum = 0;
    for (const s of b.items) { sum += s.x - (off + s.w / 2); off += s.w + gap; }
    b.w = off - gap;
    b.at = Math.max(left, Math.min(right - b.w, sum / b.items.length));
  };
  const blocks: Block[] = [];
  for (const s of order) {
    let b: Block = { items: [s], w: 0, at: 0 };
    settle(b);
    for (let prev = blocks[blocks.length - 1]; prev && prev.at + prev.w + gap > b.at + 1e-9; prev = blocks[blocks.length - 1]) {
      blocks.pop();
      b = { items: [...prev.items, ...b.items], w: 0, at: 0 };
      settle(b);
    }
    blocks.push(b);
  }
  const out: number[] = [];
  for (const b of blocks) { let at = b.at; for (const s of b.items) { out[s.i] = at + s.w / 2; at += s.w + gap; } }
  return out;
}

export type TapeMeasure = {
  /** The label of one piece, both lines. */
  piece: (id: string) => TapeSize;
  /** The label under a run of equal parts. */
  run: (of: string, count: number) => TapeSize;
  /** A row's name with its widest total; 0 by 0 when it has neither. */
  header: (row: string) => TapeSize;
  limit: (id: string) => TapeSize;
};
export type TapeRoom = {
  /** The width in pixels that stands for `max`. */
  w: number; max: number;
  /** Every bar's thickness, or the height the whole figure may take, shared out among its bars. */
  h?: number; height: number;
  /** The text's size, and the room around it, as a share of the usual. */
  type?: number;
};
/**
 * Every bar, piece and label in every state. A bar's room, the lines of labels
 * under it included, is what its fullest state needs, so nothing moves down or
 * up when a piece splits, a label arrives or a bar fills.
 */
export function layoutTape(m: TapeModel, size: TapeMeasure, room: TapeRoom): TapeLayout {
  const q = room.type ?? 1, T = Object.fromEntries(Object.entries(TAPE).map(([key, v]) => [key, v * q])) as typeof TAPE;
  const k = room.w / room.max, issues = new Set<string>();
  const left = -T.out, right = room.w + T.out;
  const say = (p: string) => `${m.id}.${p}`;
  type Plan = { label: TapeLabel; x: number; from: number; size: TapeSize; lane: number };
  const starts = m.states.map((s) => {
    const at = new Map<string, { row: string; x: number; w: number }>();
    for (const r of m.rows) { let x = 0; for (const p of s[r.id]!) { const w = m.pieces.get(p)!.n * k; at.set(p, { row: r.id, x, w }); x += w; } }
    return at;
  });
  // which labels sit inside depends on a bar's thickness, and a thickness left to the kit on the room the labels leave
  const plan = (thick: number) => {
    const lanes: Record<string, number[]> = Object.fromEntries(m.rows.map((r) => [r.id, []]));
    const bad = new Set<string>();
    const plans = m.states.map((s, si) => {
      const all: Plan[] = [];
      for (const r of m.rows) {
        const out: Plan[] = [];
        const list = s[r.id]!;
        const inside = (p: string) => { const z = size.piece(p); return z.w + 2 * T.padX <= starts[si]!.get(p)!.w && z.h + 2 * T.padY <= thick; };
        for (let i = 0; i < list.length; i++) {
          const p = m.pieces.get(list[i]!)!, a = starts[si]!.get(p.id)!;
          if (p.cell) {
            let j = i;
            while (j + 1 < list.length && m.pieces.get(list[j + 1]!)!.cell && m.pieces.get(list[j + 1]!)!.parent === p.parent) j++;
            const run = list.slice(i, j + 1);
            if (run.length > 1) {
              if (run.every(inside)) for (const q of run) all.push({ label: { key: q, owners: [q], mode: "in", dx: starts[si]!.get(q)!.w / 2, dy: thick / 2, bend: 0 }, x: 0, from: 0, size: size.piece(q), lane: -1 });
              const z = size.run(p.parent!, run.length), w = a.w * run.length;
              out.push({ label: { key: `${run[0]}+${run.length}`, owners: run, run: { of: p.parent!, count: run.length }, mode: "out", dx: 0, dy: 0, bend: 0 }, x: a.x + w / 2, from: a.x, size: z, lane: 0 });
              i = j;
              continue;
            }
          }
          const z = size.piece(p.id);
          if (inside(p.id)) all.push({ label: { key: p.id, owners: [p.id], mode: "in", dx: a.w / 2, dy: thick / 2, bend: 0 }, x: 0, from: 0, size: z, lane: -1 });
          else out.push({ label: { key: p.id, owners: [p.id], mode: "out", dx: 0, dy: 0, bend: 0 }, x: a.x + a.w / 2, from: a.x, size: z, lane: 0 });
        }
        if (!out.length) continue;
        out.sort((a, b) => a.x - b.x);
        let xs = spreadTape(out.map((o) => ({ x: o.x, w: o.size.w })), left, right, T.gap), bends = xs;
        if (!xs) {
          // two lines: every other label drops to the second, its leader passing between the labels of the first
          out.forEach((o, i) => { o.lane = i % 2; });
          bends = spreadTape(out.map((o) => ({ x: o.x, w: o.lane ? 4 : o.size.w })), left, right, T.gap * 0.7);
          const low = out.map((o, i) => ({ o, i })).filter(({ o }) => o.lane);
          const lowX = bends && spreadTape(low.map(({ o, i }) => ({ x: bends![i]!, w: o.size.w })), left, right, T.gap);
          if (bends && lowX) { xs = [...bends]; low.forEach(({ i }, j) => { xs![i] = lowX[j]!; }); }
        }
        if (!xs || !bends) {
          bad.add(`tape ${m.id}: the labels under ${say(r.id)} do not fit side by side (${out.map((o) => say(o.label.run?.of ?? o.label.key)).join(", ")}). Shorten their names, or show fewer thin pieces at once.`);
          xs = bends = out.map((o) => o.x);
        }
        out.forEach((o, i) => {
          o.label.dx = xs![i]! - o.from;
          o.label.bend = bends![i]! - o.from;
          lanes[r.id]![o.lane] = Math.max(lanes[r.id]![o.lane] ?? 0, o.size.h);
        });
        all.push(...out);
      }
      return all;
    });
    return { lanes, plans, bad };
  };
  const heads = Object.fromEntries(m.rows.map((r) => [r.id, size.header(r.id)]));
  const crosses = (l: TapeLimitSpec, r: string) => !l.rows?.length || l.rows.includes(r);
  // a limit is named above the first bar it crosses
  const named = Object.fromEntries(m.rows.map((r) => [r.id, m.limits.filter((l) => m.rows.find((q) => crosses(l, q.id))!.id === r.id)]));
  // beside the bar's own name when both have room there, so the line runs straight up to it; if not, on a line of
  // its own between the bar and its name
  const caps = Object.fromEntries(m.rows.map((r) => {
    const slots = named[r.id]!.map((l) => ({ x: l.n * k, w: size.limit(l.id).w })), h = Math.max(0, ...named[r.id]!.map((l) => size.limit(l.id).h));
    const beside = heads[r.id]!.h ? spreadTape(slots, heads[r.id]!.w + 1.6 * T.gap, right, T.gap) : null;
    const shared = !!beside?.every((x, i) => Math.abs(x - slots[i]!.x) < slots[i]!.w / 2 - 4);
    return [r.id, { shared, h, xs: shared ? beside : spreadTape(slots, left, right, T.gap) }];
  }));
  const limitH = (r: string) => (caps[r]!.shared ? 0 : caps[r]!.h);
  const lanesH = (hs: number[]) => (hs.length ? T.leader + hs.reduce((a, b) => a + (b ?? 0), 0) + T.lane * (hs.length - 1) : 0);
  const around = (lanes: Record<string, number[]>) => m.rows.reduce((sum, r) =>
    sum + (limitH(r.id) ? limitH(r.id) + T.limit : 0) + (heads[r.id]!.h ? heads[r.id]!.h + T.header : 0) + lanesH(lanes[r.id]!), T.rowGap * (m.rows.length - 1));
  let thick = room.h ?? T.maxH, got = plan(thick);
  if (room.h === undefined) for (let i = 0; i < 3; i++) {
    const next = Math.max(T.minH, Math.min(T.maxH, (room.height - around(got.lanes)) / m.rows.length));
    if (Math.abs(next - thick) < 0.5) break;
    thick = next;
    got = plan(thick);
  }
  got.bad.forEach((b) => issues.add(b));
  const rows: Record<string, TapeRowLayout> = {};
  let y = 0;
  for (const r of m.rows) {
    const top = y;
    if (heads[r.id]!.h) y += heads[r.id]!.h + T.header;
    if (limitH(r.id)) y += limitH(r.id) + T.limit;
    const bar = y, foot = bar + thick + lanesH(got.lanes[r.id]!);
    rows[r.id] = { top, bar, h: thick, foot };
    y = foot + T.rowGap;
  }
  const boxes = starts.map((at) => new Map([...at].map(([id, a]) => [id, { x: a.x, y: rows[a.row]!.bar, w: a.w, h: thick }] as const)));
  const labels = got.plans.map((state, si) => state.map((p) => {
    if (p.label.mode === "out") {
      const row = starts[si]!.get(p.label.owners[0]!)!.row, hs = got.lanes[row]!;
      p.label.dy = thick + T.leader + hs.slice(0, p.lane).reduce((a, b) => a + (b ?? 0) + T.lane, 0) + p.size.h / 2;
    }
    return p.label;
  }));
  // a number inside a piece moves aside for a limit that would run through it, when its piece has the room;
  // when it has not, the line breaks around the number
  const gaps: { row: string; limit: string; y: [number, number] }[] = [];
  got.plans.forEach((state, si) => state.forEach((p) => {
    if (p.label.mode !== "in") return;
    const a = starts[si]!.get(p.label.owners[0]!)!, half = p.size.w / 2 + T.padX;
    for (const l of m.limits) {
      const x = l.n * k - a.x;
      if (!crosses(l, a.row) || Math.abs(x - p.label.dx) >= half) continue;
      const sides = [x / 2, (x + a.w) / 2].filter((c, i) => (i ? a.w - x : x) >= 2 * half && m.limits.every((o) => o === l || !crosses(o, a.row) || Math.abs(o.n * k - a.x - c) >= half));
      if (sides.length) p.label.dx = sides.sort((c, d) => Math.abs(c - a.w / 2) - Math.abs(d - a.w / 2))[0]!;
      else gaps.push({ row: a.row, limit: l.id, y: [rows[a.row]!.bar + (thick - p.size.h) / 2 - 6, rows[a.row]!.bar + (thick + p.size.h) / 2 + 6] });
    }
  }));
  const limits: TapeLayout["limits"] = [];
  for (const r of m.rows) {
    const here = named[r.id]!;
    if (!here.length) continue;
    const cap = caps[r.id]!, xs = cap.xs, foot = rows[r.id]!.bar - (cap.shared ? T.header : T.limit);
    if (!xs) issues.add(`tape ${m.id}: the names of the limits ${here.map((l) => say(l.id)).join(", ")} do not fit side by side. Shorten them.`);
    here.forEach((l, i) => {
      const x = l.n * k, label = { x: xs?.[i] ?? x, y: foot - cap.h / 2 };
      const spans: [number, number][] = [];
      const add = (a: number, b: number) => { const end = spans[spans.length - 1]; if (end && a <= end[1] + 0.5) end[1] = Math.max(end[1], b); else spans.push([a, b]); };
      const mine = m.rows.filter((q) => crosses(l, q.id)), stop = m.rows.indexOf(mine[mine.length - 1]!);
      for (const [qi, q] of m.rows.entries()) {
        const z = rows[q.id]!, first = q.id === r.id;
        if (qi > stop || qi < m.rows.indexOf(r)) continue;
        // never through a row's name, nor through a label under a bar, in any state
        if (first) add(foot + 2, z.bar);
        else if (x > heads[q.id]!.w + 12) add(z.top - T.rowGap, z.bar);
        if (crosses(l, q.id)) {
          const cut = gaps.filter((g) => g.row === q.id && g.limit === l.id), from = first ? z.bar : z.bar - (heads[q.id]!.h ? T.header * 0.7 : T.over);
          if (cut.length) add(from, Math.min(...cut.map((g) => g.y[0])));
          add(cut.length ? Math.max(...cut.map((g) => g.y[1])) : from, z.bar + z.h + T.over);
        }
        const hit = got.plans.some((state, si) => state.some((p) => p.label.mode === "out" && starts[si]!.get(p.label.owners[0]!)!.row === q.id && Math.abs(p.from + p.label.dx - x) < p.size.w / 2 + 12));
        if (!hit && qi < stop) add(z.bar + z.h, z.foot);
      }
      limits.push({ id: l.id, x, label, spans });
    });
  }
  return { rows, h: y - T.rowGap, k, boxes, labels, limits, issues: [...issues] };
}
/** Steps a label fades across: gone by the first part, there after the last, never two texts at once. */
export const labelOut = (u: number) => 1 - smooth(u / 0.4);
export const labelIn = (u: number) => smooth((u - 0.5) / 0.5);
/** The part of `a` that `b` covers, 0 to 1. */
export function covered(a: TapeBox, b: TapeBox) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 && a.w * a.h > 0 ? (w * h) / (a.w * a.h) : 0;
}
