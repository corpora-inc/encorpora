/**
 * Draws the matrices and the workbench of `matrix.ts` on a film's stage: every
 * element is built once, and `draw` sets each one from the time alone.
 */
import { bandOpacity, CONTEXT, DIM, restriction, type Box, type Given, type Pt } from "./table";
import { EM, HEAD_EM, NAME_EM, PAD, tokenPlace, type Card, type Mat, type Matrices, type Place, type Token, type Work } from "./matrix";

/** What the view borrows from the stage it is drawn on. */
export type MatrixStage = {
  svg(tag: string, cls?: string): SVGElement;
  div(cls: string, parent?: Element): HTMLElement;
  tex(s: string): string;
  prose(s: string): string;
  ease(u: number): number;
  emphInk(ink: string, em: number, tone?: (own: string) => string): string;
  roundRect(x: number, y: number, w: number, h: number, r: number): string;
  INK: Record<string, string>;
  FILL: Record<string, string>;
  /** Visibility and light, after every fade on any of `ids`. */
  state(ids: string[], start: boolean, t: number): { o: number; em: number; tone?: (own: string) => string };
  /** The highlights a screenplay names, as written. */
  lights: string[];
  tinted(key: string, t: number): { fill: string; ink: string } | undefined;
  givens(id: string): Given[];
};
type Brackets = "square" | "round" | "bars";
type MatrixView = {
  m: Mat; start: boolean; group?: string; brackets: Brackets;
  g: SVGElement; bracket: SVGElement; tints: SVGElement;
  bands: Map<string, SVGElement>; rings: Map<string, SVGElement>; wash: Map<string, SVGElement>;
  sign?: HTMLElement; title?: HTMLElement; rowNames: HTMLElement[]; colNames: HTMLElement[];
  tokens: { k: Token; els: HTMLElement[] }[];
};
type WorkView = {
  w: Work;
  lanes: { sub: string; id: string; els: SVGElement[]; ink: string }[]; spot?: SVGElement;
  cards: { c: Card; el: HTMLElement; texts: HTMLElement[] }[];
  times: HTMLElement[]; products: { sign: HTMLElement; el: HTMLElement }[]; alone: HTMLElement[];
  total?: { rule: HTMLElement; word: HTMLElement; el: HTMLElement }; courier?: HTMLElement;
};
/** How a frame maps the block's units to the card. */
type Frame = { px(p: Pt): Pt; u: number };

export class MatricesView {
  mats = new Map<string, MatrixView>();
  works: WorkView[] = [];
  constructor(public model: Matrices, private k: MatrixStage, private labels: HTMLElement) {}

  private text(cls: string, html: string, flying = false) {
    const el = this.k.div(`film-label film-matrix-text ${cls}`, this.labels);
    el.innerHTML = html;
    if (flying) el.dataset.flying = "1";
    return el;
  }
  build(p: { id: string; start?: boolean; group?: string; brackets?: Brackets }, layer: SVGElement): { el: SVGElement; html: HTMLElement[] } {
    const { k } = this, m = this.model.mats.get(p.id)!, g = k.svg("g", "film-matrix");
    layer.appendChild(g);
    const path = (cls: string, parent: SVGElement = g) => { const el = k.svg("path", cls); parent.appendChild(el); return el; };
    const bands = new Map([...new Set(k.givens(p.id).flatMap((x) => (x.target ? [x.target] : [])))].map((t) => [t, path("film-table-band film-em")]));
    const tints = k.svg("g"); g.appendChild(tints);
    const wash = new Map<string, SVGElement>();
    for (const [r, c] of this.model.places(p.id, "entries")) { const key = `${p.id}.${r}.${c}`; if (k.tinted(key, 0)) wash.set(key, path("film-grid-tint", tints)); }
    const bracket = path("film-matrix-bracket");
    const rings = new Map(k.lights.filter((x) => x.startsWith(`${p.id}.`)).map((x) => [x, path("film-matrix-ring film-em")]));
    const v: MatrixView = {
      m, start: !!p.start, group: p.group, brackets: p.brackets ?? "square", g, bracket, tints, bands, rings, wash,
      sign: m.op ? this.text("", k.tex(m.op)) : undefined,
      title: m.p.name ? this.text("", k.tex(m.p.name)) : undefined,
      rowNames: (m.p.rows ?? []).map((x) => this.text("film-matrix-head end", k.prose(x))),
      colNames: (m.p.cols ?? []).map((x) => this.text("film-matrix-head", k.prose(x))),
      tokens: m.tokens.map((t) => ({ k: t, els: t.texts.map((x) => this.text("film-matrix-entry", x.tex ? k.tex(x.tex.replace(/\\frac/g, "\\dfrac")) : "")) })),
    };
    this.mats.set(p.id, v);
    return { el: g, html: [v.sign, v.title, ...v.rowNames, ...v.colNames, ...v.tokens.flatMap((x) => x.els)].filter((x): x is HTMLElement => !!x) };
  }
  /** The bench, over every part, so a card lifted off a matrix covers what it passes. */
  buildWorks() {
    const { k } = this, math = (s: string, cls = "") => this.text(cls, k.tex(s.replace(/\\frac/g, "\\dfrac")), true);
    for (const w of this.model.works) {
      const spot = w.land && k.svg("path", "film-matrix-spot film-em");
      if (spot) this.mats.get(w.land!.id)!.g.appendChild(spot);
      this.works.push({
        w, spot,
        lanes: w.lanes.map((l) => {
          const under = this.mats.get(l.id)!, n = /^(row|col)\./.test(l.sub) ? 1 : this.model.places(l.id, l.sub).length;
          const els = Array.from({ length: n }, () => { const el = k.svg("path", "film-matrix-lane"); el.style.fill = k.FILL[`${l.ink}-fill`]!; under.g.insertBefore(el, under.tints); return el; });
          return { ...l, els };
        }),
        cards: w.cards.map((c) => {
          const el = k.div("film-matrix-card", this.labels);
          el.style.background = k.FILL[`${c.ink}-fill`]!; el.style.borderColor = k.INK[c.ink]!;
          return { c, el, texts: c.from.map((f) => math(f.tex)) };
        }),
        times: w.products.map(() => math("\\times", "film-matrix-sign")),
        products: w.products.map((p) => ({ sign: math("=", "film-matrix-sign"), el: math(p.tex) })),
        alone: w.alone.map(() => math("?", "film-matrix-alone")),
        total: w.total && { rule: k.div("film-matrix-rule", this.labels), word: this.text("film-matrix-head end", w.total.word, true), el: math(w.total.tex) },
        courier: w.land && (() => { const el = math(w.land!.tex, "film-matrix-courier"); el.style.background = k.FILL["accent-fill"]!; return el; })(),
      });
    }
  }
  private set(el: HTMLElement | SVGElement, o: number) {
    el.style.display = o < 0.002 ? "none" : "";
    el.style.opacity = String(o);
    return o >= 0.002;
  }
  private write(el: HTMLElement, at: Pt, px: number, o: number) {
    this.set(el, o);
    el.style.fontSize = `${px.toFixed(2)}px`;
    el.style.transform = `translate(${at[0].toFixed(2)}px, ${at[1].toFixed(2)}px) translate(${el.classList.contains("end") ? -100 : -50}%, -50%)`;
  }
  private rect(b: Box, f: Frame, out = 0, r = 0.14) {
    const [x, y] = f.px([b.x - out, b.y + b.h + out]);
    return this.k.roundRect(x, y, (b.w + 2 * out) * f.u, (b.h + 2 * out) * f.u, r * f.u);
  }
  /** Set every element at time t. `px` maps the block's units to the card, whose unit is `u` pixels. */
  draw(t: number, f: Frame) {
    for (const v of this.mats.values()) this.drawMatrix(v, t, f);
    this.works.forEach((v) => this.drawWork(v, t, f));
  }
  /** How present a matrix is as a whole. */
  shown(id: string, t: number) {
    const v = this.mats.get(id)!;
    return this.k.state([id, ...(v.group ? [v.group] : [])], v.start, t);
  }
  private drawMatrix(v: MatrixView, t: number, f: Frame) {
    const { model, k } = this, { m } = v, id = m.id, own = this.shown(id, t), body = model.region(id), givens = k.givens(id);
    if (!this.set(v.g, own.o)) {
      for (const el of [v.sign, v.title, ...v.rowNames, ...v.colNames, ...v.tokens.flatMap((x) => x.els)]) if (el) el.style.display = "none";
      return;
    }
    const inside = new Map(givens.flatMap((g) => (g.target ? [[g.target, new Set(model.places(id, g.target).map(String))] as const] : [])));
    const near = (level: (target: string) => number) => own.o * restriction(givens, t, level, k.ease);
    // ---- the bracket
    const y0 = body.y + body.h + 0.05, y1 = body.y - 0.05, hook = v.brackets === "square" ? 0.15 : 0;
    const p = (x: number, y: number) => f.px([x, y]).map((n) => n.toFixed(2)).join(" ");
    const side = (x: number, dir: 1 | -1) => (v.brackets === "round"
      ? `M${p(x + 0.16 * dir, y0)}Q${p(x - 0.12 * dir, (y0 + y1) / 2)} ${p(x + 0.16 * dir, y1)}`
      : `M${p(x + hook * dir, y0)}L${p(x, y0)}L${p(x, y1)}L${p(x + hook * dir, y1)}`);
    v.bracket.setAttribute("d", side(body.x - PAD, 1) + side(body.x + body.w + PAD, -1));
    v.bracket.style.stroke = k.emphInk(k.INK.ink!, own.em, own.tone);
    v.bracket.style.strokeWidth = String(Math.max(4, 0.05 * f.u) * (1 + 0.6 * own.em));
    // ---- the names and the sign
    if (v.sign) this.write(v.sign, f.px(model.signs.get(id)!), EM * f.u, own.o);
    if (v.title) this.write(v.title, f.px(model.title(id)), NAME_EM * f.u, own.o);
    const heads = (els: HTMLElement[], kind: "row" | "col", at: (id: string, n: number) => Pt) => els.forEach((el, i) =>
      this.write(el, f.px(at(id, i + 1)), HEAD_EM * f.u, near((target) => (target === `${kind}.${i + 1}` ? 1 : /^(row|col)/.test(target) && !target.startsWith(kind) ? CONTEXT : DIM))));
    heads(v.rowNames, "row", (a, n) => model.rowName(a, n));
    heads(v.colNames, "col", (a, n) => model.colName(a, n));
    // ---- the entries
    for (const { k: token, els } of v.tokens) {
      const place = tokenPlace(token, t), key = `${id}.${place.join(".")}`;
      const st = k.state([key], !m.later, t), at = f.px(model.tokenAt(id, token, t)), em = Math.max(own.em, st.em);
      const o = st.o * near((target) => (inside.get(target)!.has(String(place)) ? 1 : DIM));
      const ink = k.tinted(key, t)?.ink || k.INK.ink!, travelling = token.moves.some((x) => t > x.t0 && t < x.t0 + x.dur) ? "1" : "0";
      els.forEach((el, i) => {
        // one text gives way to the next: the old goes, then the new comes, never both to read at once
        const came = token.texts[i]!, next = token.texts[i + 1];
        const fade = (x: { t0: number; dur: number }, from: number) => k.ease(((t - x.t0) / x.dur - from) / 0.5);
        const now = (i ? fade(came, 0.5) : 1) * (next ? 1 - fade(next, 0) : 1);
        this.write(el, at, EM * f.u, o * now);
        el.style.color = k.emphInk(ink, em, st.em > 0.02 ? st.tone : own.tone);
        el.style.setProperty("-webkit-text-stroke", em > 0.02 ? `${(0.03 * em).toFixed(4)}em currentColor` : "");
        if (el.dataset.flying !== travelling) el.dataset.flying = travelling;
      });
    }
    // ---- what colours and lights them
    for (const [key, el] of v.wash) {
      const [r, c] = key.split(".").slice(1).map(Number) as [number, number];
      el.setAttribute("d", this.rect(model.cell(id, [r, c]), f, 0, 0));
      el.style.fill = k.tinted(key, t)!.fill;
      el.style.opacity = String(near((target) => (inside.get(target)!.has(String([r, c])) ? 1 : DIM)) / Math.max(own.o, 0.002));
    }
    for (const [target, el] of v.bands) if (this.set(el, bandOpacity(givens, t, target, k.ease))) el.setAttribute("d", this.outline(id, target, f));
    for (const [target, el] of v.rings) {
      const lit = k.state([target], true, t);
      if (!this.set(el, lit.em)) continue;
      el.setAttribute("d", this.outline(id, target.slice(id.length + 1), f));
      el.style.stroke = lit.tone?.(k.INK.ink!) ?? "";
    }
  }
  /** Around a row, a column or an entry; around each entry of a diagonal. */
  private outline(id: string, sub: string, f: Frame) {
    const { model } = this;
    return sub === "main" || sub === "off" ? model.places(id, sub).map((p) => this.rect(model.cell(id, p), f, -0.05)).join("") : this.rect(model.region(id, sub), f, -0.03);
  }
  private drawWork(v: WorkView, t: number, f: Frame) {
    const { model, k } = this, { w } = v, mid = (b: Box): Pt => f.px([b.x + b.w / 2, b.y + b.h / 2]), type = EM * f.u;
    const on = (at: number, dur = 0.3) => (t < at ? 0 : k.ease((t - at) / dur));
    const gone = 1 - on(w.end, 0.25), there = w.t0 + w.travel;
    // ---- where the row and the column came from
    const same = (a: Work | undefined, l: { id: string; sub: string }) => !!a?.lanes.some((x) => x.id === l.id && x.sub === l.sub);
    const before = model.works.find((x) => x.replaced === w);
    for (const l of v.lanes) {
      const o = (same(before, l) ? (t >= w.t0 ? 1 : 0) : on(w.t0)) * (t >= w.end && same(w.replaced, l) ? 0 : gone);
      let boxes: Box[];
      if (l.els.length > 1) boxes = model.places(l.id, l.sub).map((p) => model.cell(l.id, p));
      else {
        boxes = [model.region(l.id, l.sub)];
        // the row runs on across, and the column on down, to the entry where they cross
        if (w.land && model.cross?.id === w.land.id) {
          const b = boxes[0]!, to = model.cell(w.land.id, w.land.place);
          boxes = [l.sub.startsWith("row") ? { ...b, w: to.x + to.w - b.x } : { ...b, y: to.y, h: b.y + b.h - to.y }];
        }
      }
      l.els.forEach((el, i) => { if (this.set(el, o * 0.9)) el.setAttribute("d", this.rect(boxes[i]!, f, l.els.length > 1 ? -0.06 : -0.02)); });
    }
    if (v.spot && this.set(v.spot, on(w.t0) * (1 - on(w.land!.t0 + w.land!.dur)) * gone)) v.spot.setAttribute("d", this.rect(model.cell(w.land!.id, w.land!.place), f, -0.08));
    // ---- the cards
    v.cards.forEach(({ c, el, texts }) => {
      const kept = !!w.replaced?.cards.some((x) => x.stays && x.role === c.role), o = t < w.t0 ? 0 : (c.stays ? 1 : on(w.t0, 0.15)) * (kept ? (t < w.end ? 1 : 0) : gone);
      if (!this.set(el, o)) { for (const x of texts) x.style.display = "none"; return; }
      const pose = model.cardAt(w, c, t), at = f.px(pose.at), wide = (pose.along - 0.1) * f.u, high = (pose.across - 0.14) * f.u;
      el.style.width = `${wide.toFixed(2)}px`; el.style.height = `${high.toFixed(2)}px`;
      el.style.borderRadius = `${(0.16 * f.u).toFixed(1)}px`;
      el.style.transform = `translate(${(at[0] - wide / 2).toFixed(2)}px, ${(at[1] - high / 2).toFixed(2)}px) rotate(${pose.deg.toFixed(2)}deg)`;
      el.style.boxShadow = pose.lift > 0.01 ? `0 0 ${(26 * pose.lift).toFixed(1)}px rgb(20 40 36 / ${(0.3 * pose.lift).toFixed(3)})` : "none";
      texts.forEach((x, i) => this.write(x, f.px(pose.entries[i]!), type, o));
    });
    // ---- the products and their sum
    v.times.forEach((el, i) => this.write(el, mid(model.benchBox("times", i)), type * 0.85, on(there) * gone));
    v.products.forEach((x, i) => {
      const o = on(w.products[i]!.at) * gone;
      this.write(x.sign, mid(model.benchBox("equals", i)), type * 0.85, o);
      this.write(x.el, mid(model.benchBox("product", i)), type, o);
    });
    v.alone.forEach((el, i) => this.write(el, mid(model.benchBox(w.alone[i]!.role, w.alone[i]!.row)), type * 1.15, on(there) * gone));
    const last = w.products.length;
    if (v.total) {
      const o = on(w.total!.at) * gone, b = model.benchBox("product", last, true), e = model.benchBox("equals", last, true);
      const [x, y] = f.px([b.x, b.y + b.h + 0.06]);
      if (this.set(v.total.rule, o)) { v.total.rule.style.width = `${(b.w * f.u).toFixed(2)}px`; v.total.rule.style.transform = `translate(${x.toFixed(2)}px, ${(y - 2).toFixed(2)}px)`; }
      this.write(v.total.word, f.px([e.x + e.w - 0.1, e.y + e.h / 2]), HEAD_EM * f.u, o);
      this.write(v.total.el, mid(b), type, o);
    }
    if (v.courier) {
      const { land } = w, u = k.ease((t - land!.t0) / land!.dur), landed = land!.t0 + land!.dur;
      const a = mid(v.total ? model.benchBox("product", last, true) : model.benchBox("product", last - 1)), b = mid(model.cell(land!.id, land!.place));
      this.write(v.courier, [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], type, t < land!.t0 ? 0 : on(land!.t0, 0.15) * (1 - on(landed, 0.35)) * gone);
    }
  }
  /** Where an entry stands on the page, and its type size there. */
  entryBox(id: string, place: Place) {
    const v = this.mats.get(id)!, { els } = v.tokens.find((x) => String(x.k.home) === String(place))!, el = els[0]!, was = el.style.display;
    el.style.display = "";
    const { left, right, top, bottom, width } = el.getBoundingClientRect();
    const px = (parseFloat(el.style.fontSize) * width) / (el.offsetWidth || 1);
    el.style.display = was;
    return { left, right, top, bottom, px };
  }
  /** Text wider than the room the layout gave it, for the author to know. */
  misfits(f: Frame): string[] {
    const out: string[] = [];
    for (const v of this.mats.values()) for (const { k, els } of v.tokens) els.forEach((el, i) => {
      const cell = this.model.cell(v.m.id, k.home);
      if (el.offsetWidth > (cell.w - 0.08) * f.u) out.push(`matrix ${v.m.id}: "${k.texts[i]!.tex}" is wider than its column. Write it shorter.`);
    });
    return out;
  }
}
