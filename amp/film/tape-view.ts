/**
 * A tape on the page: its elements, built once, and their state at time t.
 * tape.ts has the plan and the layout; this file measures the text, then draws.
 */
import type { Part } from "./schema";
import {
  amountTex, covered, labelIn, labelOut, layoutColumns, layoutTape, smooth, TAPE, TapeModel,
  type TapeBox, type TapeInk, type TapeLayout, type TapeLimitSpec, type TapeMeasure, type TapeSize,
} from "./tape";

export type TapePart = Extract<Part, { tape: string }>;
type P = [number, number];
/** What the stage lends: its TeX and prose, its inks, and the layers to draw in. */
export type TapeHost = {
  tex: (s: string) => string;
  prose: (s: string) => string;
  ink: Record<string, string>;
  layer: SVGElement;
  labels: HTMLElement;
};
/** The state of something named by a path, from the fades on it: how present it is, and how lit. */
type Chain = (ids: string[], start: boolean) => { o: number; em: number };

const el = (tag: string, cls: string, parent: Element) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag) as SVGElement;
  e.setAttribute("class", cls);
  parent.appendChild(e);
  return e;
};
const f2 = (n: number) => n.toFixed(2);
const show = (e: SVGElement | HTMLElement, o: number) => {
  e.style.display = o < 0.002 ? "none" : "";
  e.style.opacity = String(o);
};
/** Smaller than this, a phone cannot show it. */
const MIN_TYPE = 0.74;
/** From a tape to its "foot" anchor, where another tape can hang. */
export const FOOT = 40;
const SPOTS: Record<string, [number, number]> = {
  center: [0.5, 0.5], top: [0.5, 0], bottom: [0.5, 1], left: [0, 0.5], right: [1, 0.5],
  topleft: [0, 0], topright: [1, 0], bottomleft: [0, 1], bottomright: [1, 1],
};

export class TapeView {
  readonly g: SVGElement;
  readonly max: number;
  layout!: TapeLayout;
  /** Pixels per figure unit when the layout was made. */
  scale = 1;
  /** The text's size as a share of the usual: a tape with many rows sets it smaller, all of it alike. */
  type = 1;
  private pieces = new Map<string, { g: SVGElement; fill: SVGElement; edge: SVGElement; ring: SVGElement }>();
  private labels = new Map<string, { el: HTMLElement; line: SVGElement; ink: TapeInk; size: TapeSize }>();
  private heads = new Map<string, { el: HTMLElement; total?: HTMLElement; base: SVGElement; size: TapeSize }>();
  /** Upright only: each column's total, over its top. */
  private tops = new Map<string, { el: HTMLElement; size: Map<string, TapeSize> }>();
  private limits = new Map<string, { el: HTMLElement; line: SVGElement; spec: TapeLimitSpec; size: TapeSize }>();
  private sizes = new Map<string, TapeSize>();
  constructor(readonly p: TapePart, readonly model: TapeModel, private host: TapeHost) {
    const reach = model.reach();
    if (p.max !== undefined && reach > p.max * (1 + 1e-9)) throw new Error(`tape ${p.id}: a bar or a limit reaches ${+reach.toFixed(6)}, past "max" ${p.max}. Raise max, or leave it out.`);
    this.max = p.max ?? reach;
    if (!(this.max > 0)) throw new Error(`tape ${p.id}: there is nothing on it to draw. Give a row a piece, or give "max".`);
    this.g = el("g", "film-tape", host.layer);
  }
  /** The label elements, for the checks that look at everything a part draws. */
  get html() { return [...this.labels.values(), ...this.heads.values(), ...this.tops.values(), ...this.limits.values()].map((x) => x.el); }

  // ---------------------------------------------------------------- text
  private amount(n: number) { return amountTex(n, this.p.unit); }
  private pieceHtml(id: string) {
    const p = this.model.pieces.get(id)!;
    return this.two(p.name, p.tex ?? this.amount(p.n));
  }
  private runHtml(of: string, count: number) {
    const cell = [...this.model.pieces.values()].find((p) => p.parent === of && p.cell)!;
    return this.two(this.model.groupNames.get(of) ?? this.model.pieces.get(of)!.name, `${count}\\times ${this.amount(cell.n)}`);
  }
  private two(name: string | undefined, amount: string) {
    return `${name ? `<div class="film-tape-name">${this.host.prose(name)}</div>` : ""}<div class="film-tape-amount">${this.host.tex(amount)}</div>`;
  }
  private limitHtml(l: TapeLimitSpec) {
    if (this.model.upright) return this.two(l.name, l.tex ?? this.amount(l.n));
    return `${l.name ? `<span class="film-tape-name">${this.host.prose(l.name)}</span>` : ""}<span class="film-tape-amount">${this.host.tex(l.tex ?? this.amount(l.n))}</span>`;
  }
  private headHtml(row: string, total: number) {
    const name = this.model.row(row)!.name;
    // a column's name is under it and its total over it
    if (this.model.upright) return name ? `<span class="film-tape-row">${this.host.prose(name)}</span>` : "";
    return `${name ? `<span class="film-tape-row">${this.host.prose(name)}</span>` : ""}${this.p.totals ? `<span class="film-tape-total">${this.host.tex(this.amount(total))}</span>` : ""}`;
  }
  private label(cls: string, html: string) {
    const e = document.createElement("div");
    e.className = `film-label ${cls}`;
    if (this.type < 1) e.style.setProperty("--film-tape-type", this.type.toFixed(3));
    e.innerHTML = html;
    this.host.labels.appendChild(e);
    return e;
  }
  private measure(cls: string, html: string): TapeSize {
    if (!html) return { w: 0, h: 0 };
    const key = `${this.type.toFixed(3)} ${cls} ${html}`;
    let z = this.sizes.get(key);
    if (!z) {
      const e = this.label(cls, html);
      z = { w: e.offsetWidth, h: e.offsetHeight };
      e.remove();
      this.sizes.set(key, z);
    }
    return z;
  }
  private totalHtml(total: number) { return `<span class="film-tape-total">${this.host.tex(this.amount(total))}</span>`; }
  private rowTotals(row: string) { return [...new Set(this.model.states.map((s) => s[row]!.reduce((n, p) => n + this.model.pieces.get(p)!.n, 0)))]; }
  /** Every total a row ever shows, so its name's room is the widest of them. */
  private headSize(row: string): TapeSize {
    const all = (this.p.totals && !this.model.upright ? this.rowTotals(row) : [0]).map((n) => this.measure("film-tape-head", this.headHtml(row, n)));
    return { w: Math.max(...all.map((z) => z.w)), h: Math.max(...all.map((z) => z.h)) };
  }

  // ---------------------------------------------------------------- layout
  /**
   * Lay it out at `scale` pixels a unit in `height` pixels: the bars share what
   * their labels leave, and when even thin bars do not fit, the text gives way.
   */
  arrange(scale: number, height: number) {
    this.scale = scale;
    this.type = 1;
    this.plan(height);
    for (let i = 0; i < 6 && (this.layout.h > height + 1 || (this.layout.tight ?? 1) > 1) && this.type > MIN_TYPE; i++) {
      this.type = Math.max(MIN_TYPE, this.type * Math.min(0.97, height / this.layout.h, 1 / (this.layout.tight ?? 1)));
      this.plan(height);
    }
    if (this.layout.h > height * 1.04) this.layout.issues.push(`tape ${this.p.id}: its rows and labels need ${Math.round(this.layout.h)} px and the card has ${Math.round(height)}. Use fewer rows, or fewer thin pieces with labels under their bars${this.p.h === undefined ? "" : ", or leave out \"h\""}.`);
  }
  private plan(height: number) {
    const scale = this.scale;
    const { upright } = this.model, cls = upright ? "film-tape-label" : "film-tape-limit";
    const text: TapeMeasure = {
      piece: (id) => this.measure("film-tape-label", this.pieceHtml(id)),
      run: (of, count) => this.measure("film-tape-label", this.runHtml(of, count)),
      header: (row) => this.headSize(row),
      limit: (id) => this.measure(cls, this.limitHtml(this.model.limit(id)!)),
      total: (row) => {
        const all = this.p.totals ? this.rowTotals(row).filter((n) => n > 0).map((n) => this.measure("film-tape-head", this.totalHtml(n))) : [];
        return { w: Math.max(0, ...all.map((z) => z.w)), h: Math.max(0, ...all.map((z) => z.h)) };
      },
    };
    const room = { w: this.p.w * scale, max: this.max, h: this.p.h === undefined ? undefined : this.p.h * scale, height, type: this.type };
    this.layout = upright ? layoutColumns(this.model, text, { ...room, totals: this.p.totals }) : layoutTape(this.model, text, room);
  }
  /** Its whole height in figure units. */
  get tall() { return this.layout.h / this.scale; }
  /** Build the elements, once the layout is final. */
  build() {
    const { model, layout } = this;
    const lines = el("g", "film-tape-limits", this.g);
    for (const r of model.rows) {
      const e = this.label("film-tape-head", this.headHtml(r.id, 0));
      e.dataset.row = r.id;
      this.heads.set(r.id, { el: e, total: e.querySelector<HTMLElement>(".film-tape-total") ?? undefined, base: el("path", "film-tape-base", this.g), size: this.headSize(r.id) });
    }
    if (model.upright && this.p.totals) for (const r of model.rows) {
      const e = this.label("film-tape-head halo", this.totalHtml(0));
      e.dataset.row = `${r.id}.total`;
      this.tops.set(r.id, { el: e, size: new Map() });
    }
    for (const id of model.pieces.keys()) {
      const g = el("g", "film-tape-piece", this.g);
      g.dataset.piece = id;
      g.dataset.n = String(model.pieces.get(id)!.n);
      this.pieces.set(id, { g, fill: el("path", "film-tape-fill", g), edge: el("path", "film-tape-edge", g), ring: el("path", "film-tape-ring film-em", g) });
    }
    for (const state of layout.labels) for (const l of state) {
      if (this.labels.has(l.key)) continue;
      const html = l.run ? this.runHtml(l.run.of, l.run.count) : this.pieceHtml(l.key), ink = model.pieces.get(l.owners[0]!)!.ink;
      const e = this.label(`film-tape-label${model.upright && l.mode === "out" ? " halo" : ""}`, html);
      e.dataset.label = l.key;
      e.style.color = this.host.ink[ink]!;
      const line = el("path", "film-tape-leader", this.g);
      line.style.stroke = this.host.ink[ink]!;
      this.labels.set(l.key, { el: e, line, ink, size: this.measure("film-tape-label", html) });
    }
    // over the bars: a limit is read against them
    this.g.appendChild(lines);
    for (const l of model.limits) {
      const cls = model.upright ? "film-tape-label" : "film-tape-limit", e = this.label(cls, this.limitHtml(l)), line = el("path", "film-tape-line", lines);
      e.dataset.limit = l.id;
      e.style.color = line.style.stroke = this.host.ink[l.ink ?? "ink"]!;
      this.limits.set(l.id, { el: e, line, spec: l, size: this.measure(cls, this.limitHtml(l)) });
    }
  }

  // ---------------------------------------------------------------- where things are
  /** The box of a name at t, in layout pixels: a row, or a piece with whatever it has been cut into. */
  private boxOf(id: string, t: number): TapeBox | undefined {
    const { model, layout } = this, z = layout.rows[id];
    if (z) {
      const boxes = this.held(id, t).flatMap((p) => model.boxAt(p, t, layout.boxes)?.box ?? []);
      if (model.upright) { const y = Math.min(z.bar + z.h, ...boxes.map((b) => b.y)); return { x: z.x, y, w: z.w, h: z.bar + z.h - y }; }
      return { x: 0, y: z.bar, w: Math.max(0, ...boxes.map((b) => b.x + b.w)), h: z.h };
    }
    const p = model.pieces.get(id);
    if (!p) return undefined;
    // a piece still to be cut is where the cut will put it; one that has gone is where it last was
    const at = p.born && Number.isFinite(p.born) ? Math.max(t, model.steps[p.born - 1]!.t0) : t;
    const now = [...model.pieces.keys()].filter((q) => model.lineage(q).includes(id)).flatMap((q) => model.boxAt(q, at, layout.boxes)?.box ?? []);
    const boxes = now.length ? now : [model.boxAt(id, at, layout.boxes, Math.max(p.born, model.states.reduce((last, s, i) => (model.rowOf(id, s) ? i : last), 0)))!.box];
    const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
    return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
  }
  /** What a row holds at t: a piece in flight belongs to where it is going once it is halfway. */
  private held(row: string, t: number) {
    const { model } = this;
    let k = 0;
    while (k < model.steps.length && model.progress(k, t) >= (model.steps[k]!.kind === "split" ? 1e-9 : 0.5)) k++;
    return model.states[k]![row]!;
  }
  /** A named place, in figure units from the tape's corner (y up). */
  anchor(name: string, t: number): P {
    const parts = name.split("."), last = parts[parts.length - 1]!, limit = this.layout.limits.find((l) => l.id === parts[0]);
    const spot = parts.length > 1 && SPOTS[last] && !this.model.pieces.has(name) ? parts.pop()! : "center", [fx, fy] = SPOTS[spot]!;
    let q: P | undefined;
    if (name === "foot") q = [0, this.layout.h + FOOT];
    else if (limit && this.model.upright) { const s = limit.spans; q = [s[0]![0] + (s[s.length - 1]![1] - s[0]![0]) * fx, limit.x]; }
    else if (limit) { const s = limit.spans; q = [limit.x, s[0]![0] + (s[s.length - 1]![1] - s[0]![0]) * fy]; }
    else { const b = this.boxOf(parts.join("."), t); if (b) q = [b.x + b.w * fx, b.y + b.h * fy]; }
    if (!q) throw new Error(`tape ${this.p.id}: no anchor "${name}". Name a row ("${this.model.rows[0]!.id}.right"), a piece ("${[...this.model.pieces.keys()][0] ?? "row.piece"}.top"), a limit, or "foot"; the places are ${Object.keys(SPOTS).join(", ")}.`);
    return [q[0] / this.scale, -q[1] / this.scale];
  }

  // ---------------------------------------------------------------- drawing
  /** Everything at time t. `at` is the tape's corner on the card and `zoom` how far the view has pushed in since the layout. */
  draw(t: number, at: P, zoom: number, own: number, chain: Chain) {
    const { model, layout, p } = this, id = p.id, q = this.type;
    this.g.style.display = own < 0.002 ? "none" : "";
    if (own < 0.002) { for (const e of this.html) e.style.display = "none"; return; }
    const X = (x: number) => at[0] + x * zoom, Y = (y: number) => at[1] + y * zoom;
    const start = (s?: boolean) => s ?? !!p.start;
    const look = (piece: string) => chain(model.lineage(piece).map((x) => `${id}.${x}`), start(model.pieces.get(piece)!.start));
    const moving = model.movingAt(t);
    const now = new Map<string, { box: TapeBox; o: number; em: number }>();
    const flying: SVGElement[] = [], over: { id: string; box: TapeBox; o: number }[] = [];
    for (const [pid, v] of this.pieces) {
      const b = model.boxAt(pid, t, layout.boxes), st = b && look(pid), o = b && st ? b.o * st.o * own : 0;
      show(v.g, o);
      if (!b || !st) continue;
      now.set(pid, { box: b.box, o, em: st.em });
      if (o < 0.002) continue;
      if (model.flyingAt(pid, t)) { flying.push(v.g); over.push({ id: pid, box: b.box, o }); }
      const piece = model.pieces.get(pid)!, x = X(b.box.x), y = Y(b.box.y), w = b.box.w * zoom, h = b.box.h * zoom;
      // a new piece is its parent's colour as the cut starts, and its own when the cut is made
      const u = piece.born ? smooth(model.progress(piece.born - 1, t)) : 1;
      const mine = this.host.ink[piece.ink]!, parent = piece.parent && model.pieces.get(piece.parent)!.ink;
      const ink = parent && parent !== piece.ink && u < 1 ? `color-mix(in srgb, ${mine} ${f2(u * 100)}%, ${this.host.ink[parent]!})` : mine;
      const thin = model.upright ? h : w, stroke = Math.min(3, thin / 5);
      v.fill.setAttribute("d", `M${f2(x)} ${f2(y)}h${f2(w)}v${f2(h)}h${f2(-w)}Z`);
      v.fill.style.fill = `color-mix(in srgb, ${ink} ${f2((thin < 10 ? 60 : 24) + 18 * clamp01(st.em))}%, var(--color-figure-paper))`;
      const [a, z] = piece.span ?? [0, 1], side = (x0: number, inner: boolean) => `M${f2(x0)} ${f2(y)}v${f2(h * (inner ? u : 1))}`;
      const rung = (y0: number, inner: boolean) => `M${f2(x)} ${f2(y0)}h${f2(w * (inner ? u : 1))}`;
      v.edge.setAttribute("d", model.upright ? `${side(x, false)}${side(x + w, false)}${rung(y + h, a > 1e-9)}${rung(y, z < 1 - 1e-9)}` : `M${f2(x)} ${f2(y)}h${f2(w)}M${f2(x)} ${f2(y + h)}h${f2(w)}${side(x, a > 1e-9)}${side(x + w, z < 1 - 1e-9)}`);
      v.edge.style.stroke = ink;
      v.edge.style.strokeWidth = f2(stroke);
      // a light deepens a piece where it is, and draws its outline heavier inside it: its length never changes
      const ring = Math.min(7, thin / 3), lit = clamp01(st.em);
      show(v.ring, lit);
      v.ring.setAttribute("d", `M${f2(x + ring / 2)} ${f2(y + ring / 2)}h${f2(w - ring)}v${f2(h - ring)}h${f2(ring - w)}Z`);
      v.ring.style.stroke = ink;
      v.ring.style.strokeWidth = f2(ring);
    }
    // a piece in the air passes over the bars; the limits stay on top of everything
    const limitLayer = this.g.lastElementChild!;
    if (flying.some((g, i) => { let q: Element | null = limitLayer; for (let n = flying.length - i; n > 0; n--) q = q?.previousElementSibling ?? null; return q !== g; }))
      for (const g of flying) this.g.insertBefore(g, limitLayer);
    // text lies above every bar: what a flying piece passes over gives way to it
    const clear = (box: TapeBox, owners: string[] = []) => over.reduce((o, f) => (owners.includes(f.id) ? o : o * (1 - f.o * smooth(covered(box, f.box) * 2.5))), 1);
    const text = (e: HTMLElement, cx: number, cy: number, z: TapeSize, o: number, em: number) => {
      show(e, o);
      if (o < 0.002) return;
      e.style.transform = `translate(${f2(cx - z.w / 2)}px, ${f2(cy - z.h / 2)}px)`;
      e.style.setProperty("-webkit-text-stroke", em > 0.02 ? `${(0.03 * clamp01(em)).toFixed(4)}em currentColor` : "");
      e.dataset.flying = moving ? "1" : "0";
    };

    for (const r of model.rows) {
      const v = this.heads.get(r.id)!, z = layout.rows[r.id]!, st = chain([`${id}.${r.id}`], start(r.start)), o = st.o * own;
      show(v.base, o);
      if (model.upright) {
        // the floor every column stands on, unbroken from the first to the last
        const at = model.rows.indexOf(r), next = model.rows[at + 1], end = next ? layout.rows[next.id]!.x : z.x + z.w + 12, y = Y(z.bar + z.h);
        v.base.setAttribute("d", `M${f2(X(at ? z.x : z.x - 12))} ${f2(y)}H${f2(X(end))}`);
        const top = this.tops.get(r.id);
        if (top) {
          let line = 0, seen = 0;
          model.states.forEach((s, k) => {
            const list = s[r.id]!, to = list.length ? layout.boxes[k]!.get(list[list.length - 1]!)!.y : z.bar + z.h;
            if (!k) { line = to; seen = list.length ? 1 : 0; return; }
            const raw = model.progress(k - 1, t), w = smooth(model.steps[k - 1]!.kind === "leave" ? (raw - 0.3) / 0.7 : raw);
            if (list.length && seen < 0.002) line = to; else line += (to - line) * w;
            seen = list.length ? Math.max(seen, labelIn(raw)) : Math.min(seen, labelOut(raw));
          });
          const total = this.held(r.id, t).reduce((n, q) => n + ((now.get(q)?.o ?? 0) >= 0.5 * own ? model.pieces.get(q)!.n : 0), 0), s = this.totalHtml(+total.toFixed(6));
          if (top.el.dataset.v !== s) { top.el.dataset.v = s; top.el.innerHTML = s; }
          const size = this.measure("film-tape-head", s), c = Y(line) - 10 * q - size.h / 2;
          text(top.el, X(z.x + z.w / 2), c, size, total > 0 ? o * seen * clear({ x: z.x + z.w / 2 - size.w / 2, y: line - 10 * q - size.h, ...size }) : 0, st.em);
        }
        text(v.el, X(z.x + z.w / 2), y + 14 * q + v.size.h / 2, v.size, v.size.h ? o : 0, st.em);
        continue;
      }
      v.base.setAttribute("d", `M${f2(X(0))} ${f2(Y(z.bar) - 9)}V${f2(Y(z.bar + z.h) + 9)}`);
      if (!v.size.h) { show(v.el, 0); continue; }
      if (v.total) {
        const total = this.held(r.id, t).reduce((n, q) => n + ((now.get(q)?.o ?? 0) >= 0.5 * own ? model.pieces.get(q)!.n : 0), 0), s = this.amount(+total.toFixed(6));
        if (v.total.dataset.v !== s) { v.total.dataset.v = s; v.total.innerHTML = this.host.tex(s); }
      }
      const box = { x: 0, y: z.top, ...v.size };
      // set from its left edge: a total that grows a digit moves nothing
      text(v.el, X(0) + v.size.w / 2, Y(z.top) + v.size.h / 2, v.size, o * clear(box), st.em);
    }

    const upto = model.stateAt(t), planned = layout.labels.map((l) => new Map(l.map((x) => [x.key, x])));
    for (const [key, v] of this.labels) {
      let o = 0, last = -1, rel: { dx: number; dy: number; bend: number; out: number } | undefined, label;
      for (let k = 0; k <= upto; k++) {
        const l = planned[k]!.get(key), u = k ? model.progress(k - 1, t) : 1;
        if (!l) { o = Math.min(o, labelOut(u)); continue; }
        const next = { dx: l.dx, dy: l.dy, bend: l.bend, out: l.mode === "out" ? 1 : 0 }, w = smooth(u);
        rel = rel && o > 0.002 ? { dx: rel.dx + (next.dx - rel.dx) * w, dy: rel.dy + (next.dy - rel.dy) * w, bend: rel.bend + (next.bend - rel.bend) * w, out: rel.out + (next.out - rel.out) * w } : next;
        o = Math.max(o, k ? labelIn(u) : 1);
        last = k; label = l;
      }
      const boxes = label?.owners.flatMap((q) => (model.boxAt(q, t, layout.boxes) ?? model.boxAt(q, t, layout.boxes, last))?.box ?? []) ?? [];
      if (!label || !rel || !boxes.length || o < 0.002) { show(v.el, 0); show(v.line, 0); continue; }
      const looks = label.owners.map(look), seen = Math.max(...looks.map((s) => s.o)), em = Math.min(...looks.map((s) => s.em));
      const x0 = Math.min(...boxes.map((b) => b.x)), x1 = Math.max(...boxes.map((b) => b.x + b.w)), y0 = Math.min(...boxes.map((b) => b.y)), foot = Math.max(...boxes.map((b) => b.y + b.h));
      const cx = x0 + rel.dx, cy = y0 + rel.dy, bend = x0 + rel.bend, z = v.size;
      const all = o * seen * own * clear({ x: cx - z.w / 2, y: cy - z.h / 2, ...z }, label.owners);
      text(v.el, X(cx), Y(cy), z, all, em);
      // on a deepened piece the number darkens with it, so it stays as easy to read
      const ink = this.host.ink[v.ink]!, tone = em > 0.02 ? `color-mix(in srgb, ${ink} ${f2(100 - 55 * clamp01(em))}%, var(--color-figure-ink))` : ink;
      if (v.el.style.color !== tone) v.el.style.color = tone;
      show(v.line, all * rel.out);
      if (all * rel.out < 0.002) continue;
      if (model.upright) {
        const a = X(x1), y = Y((y0 + foot) / 2), left = X(cx) - z.w / 2;
        v.line.setAttribute("d", label.run ? `M${f2(a + 7)} ${f2(Y(y0) + 2)}h8V${f2(Y(foot) - 2)}h-8M${f2(a + 15)} ${f2(y)}L${f2(left - 5)} ${f2(Y(cy))}` : `M${f2(a + 4)} ${f2(y)}h${f2(7 * q)}L${f2(left - 5)} ${f2(Y(cy))}`);
        continue;
      }
      const px = X((x0 + x1) / 2), py = Y(foot), top = Y(cy) - z.h / 2;
      // every leader turns below the bracket under a run, so none crosses it or another
      const run = label.run ? `M${f2(X(x0) + 2)} ${f2(py + 7)}v8H${f2(X(x1) - 2)}v-8M${f2(px)} ${f2(py + 15)}V${f2(py + 24 * q)}` : `M${f2(px)} ${f2(py + 4)}V${f2(py + 24 * q)}`;
      const turn = Math.min(py + TAPE.leader * q - 10, top - 6), low = Math.max(turn, top - 16);
      v.line.setAttribute("d", `${run}L${f2(X(bend))} ${f2(turn)}V${f2(low)}L${f2(X(cx))} ${f2(top - 5)}`);
    }

    for (const l of layout.limits) {
      const v = this.limits.get(l.id)!, st = chain([`${id}.${l.id}`], !!v.spec.start), o = st.o * own;
      show(v.line, o);
      v.line.setAttribute("d", model.upright ? l.spans.map(([a, b]) => `M${f2(X(a))} ${f2(Y(l.x))}H${f2(X(b))}`).join("") : l.spans.map(([a, b]) => `M${f2(X(l.x))} ${f2(Y(a))}V${f2(Y(b))}`).join(""));
      v.line.style.strokeWidth = f2(5 + 4 * clamp01(st.em));
      text(v.el, X(l.label.x), Y(l.label.y), v.size, o, st.em);
    }
  }
}
const clamp01 = (u: number) => Math.max(0, Math.min(1, u));
