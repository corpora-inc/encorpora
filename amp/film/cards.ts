/**
 * Cards: sentences (words with $math$) that wrap, and move into numbered
 * places. A part is a tray of loose cards over or beside its slots, or, with no
 * tray, a numbered list whose cards change places. A slot row may carry a
 * second place for a reason, or a printed prompt that a card is matched to.
 *
 * Everything here is pure: the plan is built once from the screenplay's
 * actions, the layout once from measured text, and where a card is follows from
 * the time alone. Every card is one width, and cards that ever share a slot row
 * are one height, so a card never changes size and its text never wraps again.
 */
export type CardSpec = { text: string; tag?: string };
export type CardsSpec = {
  id: string;
  cards: Record<string, string | CardSpec>;
  /** How many numbered slots, or the prompt printed beside each. Omitted: a list, each card in its own slot. */
  slots?: number | string[];
  /** Each row has a second place, for a reason. */
  reasons?: boolean;
  /** Cards that begin in a place instead of the tray: { "g": "slot.1" }. */
  placed?: Record<string, string>;
};
/** "slot.2", "reason.2" or "tray". */
export type Place = string;
export type CardMove = { card: string; t0: number; dur: number; to: Place };
export type CardStrike = { card: string; t0: number; dur: number };
export type Rect = { x: number; y: number; w: number; h: number };

/** Seconds between cards when one action sends several. */
export const CARD_STEP = 0.4;
const clamp = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : u);
const ease = (u: number) => {
  u = clamp(u);
  return u * u * u * (u * (u * 6 - 15) + 10);
};
const RESERVED = new Set(["slot", "slots", "reason", "reasons", "tray"]);

export class CardsModel {
  readonly id: string;
  readonly ids: string[];
  readonly rows: number;
  readonly prompts?: string[];
  readonly reasons: boolean;
  /** No tray: the cards are a list that is put in order. */
  readonly list: boolean;
  readonly first = new Map<string, Place>();
  readonly moves: CardMove[] = [];
  readonly strikes: CardStrike[] = [];
  /** Where each card is once every action so far is done. */
  private now = new Map<string, Place>();

  constructor(readonly spec: CardsSpec) {
    this.id = spec.id;
    this.ids = Object.keys(spec.cards);
    const bad = this.ids.find((c) => RESERVED.has(c));
    if (bad) this.fail(`"${bad}" names a place, not a card. Rename the card.`);
    this.list = spec.slots === undefined;
    this.prompts = Array.isArray(spec.slots) ? spec.slots : undefined;
    this.reasons = !!spec.reasons;
    if (this.list && (spec.reasons || spec.placed)) this.fail(`a list with no "slots" has no reasons or tray; its cards start in the order written. Give "slots": how many rows.`);
    if (this.prompts && this.reasons) this.fail(`slots with printed prompts have one place each. For a proof whose statements are printed, the prompts are the statements and the cards the reasons: leave out "reasons".`);
    this.rows = this.list ? this.ids.length : this.prompts?.length ?? (spec.slots as number);
    for (const [card, place] of Object.entries(spec.placed ?? {})) {
      if (!this.ids.includes(card)) this.fail(`"placed" names "${card}", which is not a card. ${this.names()}`);
      this.valid(place);
      const holder = this.holder(place);
      if (holder) this.fail(`${place} holds both "${holder}" and "${card}" from the start.`);
      this.now.set(card, place);
    }
    this.ids.forEach((c, i) => { if (!this.now.has(c)) this.now.set(c, this.list ? `slot.${i + 1}` : "tray"); });
    for (const c of this.ids) this.first.set(c, this.now.get(c)!);
  }
  private fail(why: string): never { throw new Error(`cards ${this.id}: ${why}`); }
  private names() { return `The cards are ${this.ids.join(", ")}.`; }
  private valid(place: Place) {
    const m = place.match(/^(slot|reason)\.(\d+)$/);
    if (!m || (m[1] === "reason" && !this.reasons) || Number(m[2]) < 1 || Number(m[2]) > this.rows)
      this.fail(`there is no place "${place}". Places are slot.1 to slot.${this.rows}${this.reasons ? `, reason.1 to reason.${this.rows}` : ""}${this.list ? "" : " and tray"}.`);
  }
  private holder(place: Place) { return this.ids.find((c) => this.now.get(c) === place); }
  /** The part of a target after the cards' own name: `p.a` is "a". */
  local(target: string) { return target === this.id ? "" : target.slice(this.id.length + 1); }
  card(target: string, what: string) {
    const c = this.local(target);
    if (!this.ids.includes(c)) this.fail(`${what} "${target}": there is no such card. ${this.names()}`);
    return c;
  }
  /** Names that show, hide and highlight take. */
  check(target: string, what: string) {
    const n = this.local(target);
    if (n === "" || n === "slots" || this.ids.includes(n)) return;
    if (/^(slot|reason)\.\d+$/.test(n)) this.valid(n);
    else this.fail(`${what} "${target}": name a card (${this.id}.${this.ids[0]}), a place (${this.id}.slot.1) or all the places (${this.id}.slots).`);
  }
  private go(card: string, to: Place, t0: number, dur: number) {
    this.moves.push({ card, to, t0, dur });
    this.now.set(card, to);
  }
  /** Send cards to a place and the ones after it, to the next free slots, or back to the tray. Returns how long it all takes. */
  send(targets: string[], to: string, t0: number, dur: number): number {
    const cards = targets.map((x) => this.card(x, "send"));
    if (!to.startsWith(`${this.id}.`)) this.fail(`send to "${to}": cards stay in their own part. Send them to ${this.id}.slot.1${this.list ? "" : ` or ${this.id}.tray`}.`);
    const where = this.local(to);
    cards.forEach((card, i) => {
      const t = t0 + i * CARD_STEP, from = this.now.get(card)!;
      if (where === "tray") {
        if (this.list) this.fail(`send "${this.id}.${card}": a list has no tray. Give "slots" to have one.`);
        if (from !== "tray") this.go(card, "tray", t, dur);
        return;
      }
      const all = where.match(/^(slot|reason)s$/);
      let place = where;
      if (all) {
        const free = Array.from({ length: this.rows }, (_, k) => `${all[1]}.${k + 1}`).find((p) => !this.holder(p));
        if (!free || (all[1] === "reason" && !this.reasons)) this.fail(`send "${this.id}.${card}": no ${all[1]} is free.`);
        place = free;
      } else if (i > 0) {
        const [kind, k] = where.split(".") as [string, string];
        place = `${kind}.${Number(k) + i}`;
      }
      this.valid(place);
      const holder = this.holder(place);
      if (holder === card) return;
      if (holder) {
        const [kind, k] = place.split(".") as [string, string], [was, j] = from.split(".") as [string, string];
        if (was !== kind) this.fail(`send "${this.id}.${card}": ${place} already holds "${holder}". Send ${holder} to ${this.id}.tray first, or swap the two.`);
        // within one column the cards between close up, as a hand does with a pile of papers
        const a = Number(j), b = Number(k), step = a < b ? -1 : 1;
        for (const other of [...this.ids]) {
          const [ok, on] = this.now.get(other)!.split(".") as [string, string], n = Number(on);
          if (other !== card && ok === kind && n >= Math.min(a, b) && n <= Math.max(a, b)) this.go(other, `${kind}.${n + step}`, t, dur);
        }
      }
      this.go(card, place, t, dur);
    });
    return dur + (cards.length - 1) * CARD_STEP;
  }
  swap(targets: string[], t0: number, dur: number) {
    const [a, b] = targets.map((x) => this.card(x, "swap")) as [string, string];
    if (targets.length !== 2 || a === b) this.fail("swap takes two different cards.");
    const pa = this.now.get(a)!, pb = this.now.get(b)!;
    if (pa === "tray" && pb === "tray") this.fail(`swap: "${a}" and "${b}" are both in the tray.`);
    this.go(b, pa, t0, dur);
    this.go(a, pb, t0, dur);
  }
  strike(target: string, t0: number, dur: number) {
    this.strikes.push({ card: this.card(target, "strike"), t0, dur });
  }
  /** Every place a card ever has. */
  placesOf(card: string): Place[] {
    return [...new Set([this.first.get(card)!, ...this.moves.filter((m) => m.card === card).map((m) => m.to)])];
  }
  /** The cards that are ever in the tray, in the order written. */
  loose() { return this.ids.filter((c) => this.placesOf(c).includes("tray")); }
  /** How far a card's strike is drawn at t. */
  struckAt(card: string, t: number) {
    return Math.max(0, ...this.strikes.filter((s) => s.card === card).map((s) => clamp((t - s.t0) / s.dur)));
  }
  /** A card's corner at t, how high it is lifted (0 to 1), and when its last flight began. */
  at(card: string, t: number, rect: (card: string, place: Place) => Rect): { x: number; y: number; lift: number; since: number } {
    const home = rect(card, this.first.get(card)!);
    let x = home.x, y = home.y, lift = 0, since = -Infinity;
    for (const m of this.moves) {
      if (m.card !== card || t < m.t0) continue;
      const to = rect(card, m.to), u = clamp((t - m.t0) / m.dur), e = ease(u);
      x += (to.x - x) * e;
      y += (to.y - y) * e;
      lift = Math.sin(Math.PI * u);
      since = m.t0;
    }
    return { x, y, lift: lift < 1e-6 ? 0 : lift, since };
  }
  /** The place a card is in at t; one in flight is already in the place it flies to. */
  placeAt(card: string, t: number): Place {
    return [...this.moves].reverse().find((m) => m.card === card && t >= m.t0)?.to ?? this.first.get(card)!;
  }
  movingAt(t: number) {
    return [...this.moves, ...this.strikes].some((m) => t >= m.t0 - 0.03 && t <= m.t0 + m.dur + 0.03);
  }
}

// ------------------------------------------------------------------ layout
/** Type sizes in stage pixels. Under the smallest, a phone cannot show a sentence. */
export const CARD_TYPE = { max: 50, min: 34, step: 2 };
/** Room around the text and between cards, in ems of the type. */
const GUTTER = 1.35, GAP = 0.36, SPLIT = 0.9;
/** Text set at a width: its height; `broke`, a formula had to go on to a second line; `over`, something that cannot break is wider than the room. */
export type TextFit = { h: number; broke: boolean; over: boolean };
export type CardsMeasure = {
  /** A card's text at this width. */
  card: (id: string, width: number, type: number) => TextFit;
  prompt: (row: number, width: number, type: number) => TextFit;
  /** The height of the headings' row; 0 with none. */
  heads: (type: number) => number;
};
export type CardsLayout = {
  type: number;
  width: number;
  w: number;
  h: number;
  /** The slots, by place, and each row's number and prompt. */
  places: Map<Place, Rect>;
  numbers: Rect[];
  prompts: Rect[];
  heads: Rect[];
  /** Each card's place in the tray, for the cards that are ever there. */
  tray: Map<string, Rect>;
  heights: Map<string, number>;
  /** Something is wider than its card or its prompt's room. */
  over: boolean;
  broke: boolean;
  /** False: even the smallest type needs more than the room there is. */
  fits: boolean;
};
type Shape = { card: number; prompt: number; tray: "below" | "left" | "none"; columns: number };

/** The ways to share a width between the slots, their prompts and the tray, at one type size. */
function shapes(m: CardsModel, w: number, type: number, tray: number): Shape[] {
  const gutter = GUTTER * type, gap = GAP * type, room = w - gutter;
  const below = (card: number, prompt: number): Shape => {
    const columns = Math.max(1, Math.min(tray, Math.floor((room + gap + 0.5) / (card + gap))));
    return { card, prompt, tray: tray ? "below" : "none", columns };
  };
  if (m.prompts) return [0.34, 0.42, 0.5, 0.58, 0.68].map((f) => { const card = (room - gap) * f; return below(card, room - gap - card); });
  if (m.reasons) return [below((room - gap) / 2, 0)];
  const wide = below(room, 0);
  return tray ? [wide, { card: (room - SPLIT * type) / 2, prompt: 0, tray: "left", columns: 1 }] : [wide];
}

function arrange(m: CardsModel, shape: Shape, type: number, w: number, ask: CardsMeasure): CardsLayout {
  const gap = GAP * type, gutter = GUTTER * type, loose = m.loose();
  // cards that ever share a row are as tall as the tallest of them
  const rows = new Map<string, { cards: string[]; h: number }>();
  const join = (key: string, card?: string, h = 0) => {
    const r = rows.get(key) ?? { cards: [], h: 0 };
    if (card) r.cards.push(card);
    r.h = Math.max(r.h, h);
    rows.set(key, r);
  };
  let over = false, broke = false;
  const tall = (z: TextFit) => { over ||= z.over; broke ||= z.broke; return z.h; };
  const heights = new Map(m.ids.map((c) => [c, tall(ask.card(c, shape.card, type))]));
  const least = Math.min(...heights.values());
  for (let k = 1; k <= m.rows; k++) join(`row.${k}`, undefined, Math.max(least, m.prompts ? tall(ask.prompt(k - 1, shape.prompt, type)) : 0));
  for (const c of m.ids) for (const p of m.placesOf(c)) if (p !== "tray") join(`row.${p.split(".")[1]}`, c);
  for (let again = true; again; ) {
    again = false;
    for (const r of rows.values()) {
      const h = Math.max(r.h, ...r.cards.map((c) => heights.get(c)!));
      if (h > r.h) { r.h = h; again = true; }
      for (const c of r.cards) if (heights.get(c)! < h) { heights.set(c, h); again = true; }
    }
  }
  const left = shape.tray === "left" ? shape.card + SPLIT * type : 0;
  const places = new Map<Place, Rect>(), numbers: Rect[] = [], prompts: Rect[] = [], heads: Rect[] = [], tray = new Map<string, Rect>();
  const headH = ask.heads(type), top = headH ? headH + gap : 0, x0 = left + gutter;
  let y = top;
  for (let k = 1; k <= m.rows; k++) {
    const h = rows.get(`row.${k}`)!.h;
    numbers.push({ x: left, y, w: gutter, h });
    let x = x0;
    if (m.prompts) { prompts.push({ x, y, w: shape.prompt, h }); x += shape.prompt + gap; }
    places.set(`slot.${k}`, { x, y, w: shape.card, h });
    if (m.reasons) places.set(`reason.${k}`, { x: x + shape.card + gap, y, w: shape.card, h });
    y += h + gap;
  }
  const slotsH = y - gap;
  if (headH) {
    if (m.prompts) heads.push({ x: x0, y: 0, w: shape.prompt, h: headH });
    heads.push({ x: places.get("slot.1")!.x, y: 0, w: shape.card, h: headH });
    if (m.reasons) heads.push({ x: places.get("reason.1")!.x, y: 0, w: shape.card, h: headH });
  }
  const ty = shape.tray === "left" ? top : slotsH + SPLIT * type;
  // the next loose card goes to the shortest column, the leftmost of equals
  const foot = Array.from({ length: shape.columns }, () => ty);
  for (const c of loose) {
    const i = foot.indexOf(Math.min(...foot)), h = heights.get(c)!;
    tray.set(c, { x: (shape.tray === "left" ? 0 : gutter) + i * (shape.card + gap), y: foot[i]!, w: shape.card, h });
    foot[i]! += h + gap;
  }
  const h = loose.length ? Math.max(slotsH, Math.max(...foot) - gap) : slotsH;
  return { type, width: shape.card, w, h, places, numbers, prompts, heads, tray, heights, over, broke, fits: true };
}

/** The layout with the largest type that fits `w` by `h` pixels: smaller type before a formula broken over two lines. */
export function layoutCards(m: CardsModel, ask: CardsMeasure, w: number, h: number): CardsLayout {
  const tray = m.loose().length;
  let best: CardsLayout | undefined;
  for (const whole of [true, false]) for (let type = CARD_TYPE.max; type >= CARD_TYPE.min; type -= CARD_TYPE.step) {
    const tries = shapes(m, w, type, tray).map((s) => arrange(m, s, type, w, ask)).sort((a, b) => Number(a.over) - Number(b.over) || a.h - b.h);
    best = tries[0]!;
    const good = tries.find((l) => !l.over && l.h <= h && !(whole && l.broke));
    if (good) return good;
  }
  return { ...best!, fits: false };
}

/** Where a card sits in a place. */
export function cardRect(l: CardsLayout, card: string, place: Place): Rect {
  return place === "tray" ? l.tray.get(card)! : l.places.get(place)!;
}
