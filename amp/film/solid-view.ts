/** Draws a `solid` part. The geometry and the timeline are in solid.ts; this only sets elements from t. */
import {
  seen, slab, smooth, SolidModel,
  type P2, type P3, type Slab, type SolidDim, type SolidSpec, type SolidState,
} from "./solid";

export type SolidPart = SolidSpec & {
  at: string; group?: string; start?: boolean; fill?: string; ink?: string; axis?: boolean; liquid?: string;
  slice?: SolidSpec["slice"] & { fill?: string };
};
/** How present something is, how strongly it is lit, how far it may swell, and the colour of the light. */
export type Light = { o: number; em: number; grow: number; tone: (own: string) => string };
/** What the stage lends: its element makers, type and paints. */
export type SolidKit = {
  svg: (tag: string, cls?: string) => SVGElement;
  div: (cls: string, parent?: Element) => HTMLElement;
  tex: (s: string) => string;
  num: (v: number) => string;
  /** A stroke's ink, turned toward its light's colour. */
  emph: (ink: string, em: number, tone: Light["tone"]) => string;
  ink: Record<string, string>;
  fill: Record<string, string>;
};
/** One moment, as the stage sees it. */
export type SolidFrame = {
  /** Figure units to stage pixels. */
  map: (p: P2) => P2;
  at: P2;
  beside?: P2;
  /** The fades and lights on any of these names, inside this part. "" is the part itself. */
  state: (names: string[], start: boolean) => Light;
  /** A colour after every tint on these names. */
  tint: (base: string, names: string[]) => string;
};
type Slot = { body: SVGElement; right: SVGElement; top: SVGElement; back: SVGElement; front: SVGElement };
const EDGE = 4.5, HIDDEN = 3, OFF = 24, GAP = 12;
const clamp = (u: number) => Math.max(0, Math.min(1, u));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const show = (el: SVGElement | HTMLElement, o: number) => { el.style.display = o < 0.002 ? "none" : ""; el.style.opacity = o.toFixed(4); };
const line = (pts: readonly P2[], closed = false) => (pts.length ? "M" + pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join("L") + (closed ? "Z" : "") : "");

export class SolidView {
  model: SolidModel;
  g: SVGElement;
  labels: HTMLElement[] = [];
  /** What does not fit, for the film's checks. */
  problems = new Set<string>();
  private below: Slot[] = [];
  private over: Slot[] = [];
  private whole?: Slot;
  private el: Record<"liquid" | "surface" | "plane" | "planeLine" | "cutFace" | "cutLine" | "cutChord" | "cells" | "boreLow" | "boreHigh" | "axis" | "lit" | "flatFace" | "flatLine" | "flatChord" | "flatLen", SVGElement>;
  private dims = new Map<SolidDim, { line: SVGElement; label: HTMLElement; text: string }>();
  private flatText?: HTMLElement;
  private lenText?: HTMLElement;
  private room?: { l: number; r: number; b: number; t: number };
  /** Half the room kept for the flat slice. Slices laid side by side share the tallest, so their labels line up. */
  spare?: { w: number; h: number };
  /** The widest that the labels in the inner column ever get, so a live number never moves the outer one. */
  private wide?: number;

  constructor(public p: SolidPart, private kit: SolidKit, private host: Element) {
    this.model = new SolidModel(p);
    this.g = kit.svg("g", "film-solid");
    this.el = {} as SolidView["el"];
  }
  /** The elements, once every action is known: a solid never cut or parted has only its own few. */
  build() {
    const { p, kit, model } = this, add = (cls: string) => { const el = kit.svg("path", cls); this.g.appendChild(el); return el; };
    const slot = (inner?: () => void): Slot => {
      const s = { body: add("film-solid-face"), right: add("film-solid-face"), top: add("film-solid-face"), back: add("film-solid-hidden") } as Slot;
      inner?.();
      s.front = add("film-solid-edge");
      return s;
    };
    const n = model.shape.pieces.length * model.maxLayers, e = this.el;
    this.below = Array.from({ length: n }, () => slot(model.poured ? () => { e.liquid = add("film-solid-face"); e.surface = add("film-solid-surface"); } : undefined));
    if (model.sliced) {
      e.plane = add("film-solid-plane"); e.planeLine = add("film-solid-plane-line"); e.cutFace = add("film-solid-cut"); e.cutChord = add("film-solid-cut-chord");
      this.over = Array.from({ length: n }, () => slot());
      // the curve itself is the lesson: it shows whole, over the glassy half that stands on it
      e.cutLine = add("film-solid-cut-line");
    }
    if (model.maxLayers > 1) this.whole = slot();
    if (p.bore) { e.boreLow = add("film-solid-hidden"); e.boreHigh = add("film-solid-hidden"); }
    e.cells = add("film-solid-cells");
    e.lit = add("film-solid-lit film-em");
    e.axis = add("film-solid-axis");
    if (model.sliced && p.slice?.beside) {
      e.flatFace = add("film-solid-cut"); e.flatChord = add("film-solid-cut-chord"); e.flatLine = add("film-solid-cut-line"); e.flatLen = add("film-solid-dim-line");
      if (p.slice.tex) this.flatText = this.label("film-solid-flat");
      if (p.slice.len) this.lenText = this.label("");
    }
    for (const [key, text] of Object.entries(p.dims ?? {}) as [SolidDim, string][]) this.dims.set(key, { line: add("film-solid-dim-line"), label: this.label(""), text });
    this.room = model.extent(); this.spare = model.flatRoom();
    for (const m of model.problems()) this.problems.add(m);
  }
  private label(cls: string) {
    const el = this.kit.div(`film-label halo film-solid-label ${cls}`, this.host);
    this.labels.push(el);
    return el;
  }
  /** Everything the solid and its flat slice cover with their labels, in the figure's units at `scale` pixels each: about `at`, and about the point beside. */
  extent(scale: number): { own: [P2, P2]; flat?: [P2, P2] } {
    const b = this.model.extent(), f = this.model.flatRoom(), { p } = this, dims = p.dims ?? {};
    const px = (n: number) => n / scale, line = 60;
    // type is not set yet: about how wide a label will be
    const wide = (text?: string) => (text === undefined ? 0 : 26 * text.replace(/\\[a-zA-Z]+/g, "").replace(/[{}^_$]/g, "").replace(/@./g, "00").length + 2 * GAP);
    const inner = Math.max(0, ...[dims.cut, dims.tip, dims.level].map(wide));
    const left = (inner ? OFF + inner : 0) + (dims.h ? OFF + wide(dims.h) : 0), right = Math.max(wide(dims.r), wide(dims.d), dims.slant ? OFF + wide(dims.slant) : 0);
    const down = dims.w || dims.d || dims.dia ? OFF + line : 0, under = (p.slice?.tex ? line : 0) + (p.slice?.len && !this.model.shape.round ? OFF + line : 0);
    return {
      own: [[b.l - px(left), b.b - px(down)], [b.r + px(right), b.t]],
      flat: p.slice?.beside ? [[-f.w, -f.h - px(under)], [f.w + px(this.model.shape.round ? wide(p.slice.len) : 0), f.h]] : undefined,
    };
  }
  /** A named point, about the solid's own. */
  anchor(name: string, t: number): P2 {
    const { shape } = this.model, st = this.model.at(t), c = st.cut;
    const z = name === "top" ? shape.z1 : name === "base" ? shape.z0 : name === "tip" ? shape.apex : name === "center" ? (shape.z0 + shape.z1) / 2
      : name === "cut" && c ? c.h : name === "level" && st.level !== undefined ? st.level : undefined;
    if (z === undefined) throw new Error(`solid ${this.p.id}: no anchor "${name}" (top, base, tip, center; cut, once it is sliced; level, once it is filled).`);
    return seen(shape, [this.model.shiftAt(st, z), 0, z]);
  }
  private write(el: HTMLElement, text: string, t: number) {
    const now = this.model.read(text, t, this.kit.num);
    if (el.dataset.tex !== now) { el.innerHTML = this.kit.tex(now); el.dataset.tex = now; }
  }
  private put(el: HTMLElement, c: P2, o: number, em = 0) {
    show(el, o);
    if (o < 0.002) return;
    el.style.transform = `translate(${(c[0] - el.offsetWidth / 2).toFixed(2)}px, ${(c[1] - el.offsetHeight / 2).toFixed(2)}px) scale(${(1 + 0.12 * em).toFixed(4)})`;
  }
  /** Put a label's box against a point, on the side `n` looks to. */
  private beside(el: HTMLElement, q: P2, n: P2, gap: number, o: number, em: number) {
    el.style.display = "";
    const reach = Math.abs(n[0]) * el.offsetWidth / 2 + Math.abs(n[1]) * el.offsetHeight / 2 + gap;
    this.put(el, [q[0] + n[0] * reach, q[1] + n[1] * reach], o, em);
  }
  /** Lit in place: thicker, and in the light's colour. */
  private lit(el: SVGElement, w: number, { em, tone }: Light, ink: string) {
    el.style.stroke = this.kit.emph(ink, em, tone);
    el.style.strokeWidth = (w * (1 + 0.6 * em)).toFixed(2);
    if (em > 0.02) { el.dataset.hot = "1"; el.dataset.em0 = em.toFixed(3); }
  }

  draw(t: number, f: SolidFrame) {
    const { p, model, kit } = this, { shape } = model, st = model.at(t), later = new Set(p.later ?? []);
    const own = f.state([""], !!p.start);
    this.g.style.display = own.o < 0.002 ? "none" : "";
    if (own.o < 0.002) { for (const l of this.labels) l.style.display = "none"; return; }
    /** How present and how lit something inside is. */
    const part = (name: string) => { const s = f.state([name], !later.has(name)); return { ...s, o: own.o * s.o }; };
    const U = ([x, y]: P2): P2 => f.map([x + f.at[0], y + f.at[1]]), W = (q: P3) => U(seen(shape, q));
    const fill = p.fill ?? "accent-fill", face = f.tint(kit.fill[fill]!, ["", "body"]);
    const deep = kit.ink[(p.fill ?? "accent-fill").replace("-fill", "")] ?? kit.ink.ink!;
    const tone = (k: number) => (fill === "none" ? "none" : `color-mix(in srgb, ${face} ${k}%, ${deep})`);
    const ink = kit.ink[p.ink ?? "ink"]!;
    const body = part("body"), above = part("above"), all = own.em > body.em ? own : body;
    const side = !!p.side, cut = st.cut, came = cut ? smooth(st.in / 0.5) : 0, thin = st.layers > 12 ? 0.62 : 1;

    const n = st.layers;
    const paint = (s: Slot, q: Slab | undefined, o: number, solid: number, edges: number) => {
      for (const el of [s.body, s.right, s.top, s.back, s.front]) show(el, q ? o : 0);
      if (!q) return;
      const px = (list: P2[][], closed = false) => list.map((l) => line(l.map(U), closed)).join("");
      const at = (k: number) => px(q.faces.filter((x) => x.tone === k).map((x) => x.pts), true);
      s.body.setAttribute("d", px([q.outline], true)); s.right.setAttribute("d", at(1)); s.top.setAttribute("d", at(2));
      s.body.style.fill = face; s.right.style.fill = tone(90); s.top.style.fill = tone(80);
      for (const el of [s.body, s.right, s.top]) el.style.fillOpacity = solid.toFixed(3);
      // a layer's far edge lies on the one below it
      s.back.setAttribute("d", n > 1 && s !== this.whole ? "" : px(q.back)); s.front.setAttribute("d", px([q.outline], true) + px(q.front));
      s.back.style.opacity = (o * edges * 0.7).toFixed(4); s.front.style.opacity = (o * edges).toFixed(4);
      s.back.style.strokeWidth = String(HIDDEN); s.back.style.stroke = ink;
      this.lit(s.front, EDGE * thin, all, ink);
    };

    // the body, a slab at a time from the bottom: what lies behind the plane, then the plane, then what stands on it
    const H = shape.z1 - shape.z0, level = !!cut && cut.deg > 90 - 1e-9, halves = !!cut && !side;
    const glass = model.poured ? 0.3 : p.bore ? 0.6 : 1, stripes = n > 1 ? st.parted : 1;
    const lower: Slab[] = [], upper: Slab[] = [], shift = (i: number) => model.shift(st, i);
    for (const piece of shape.pieces) for (let i = 0; i < n; i++) {
      const a = n > 1 ? shape.z0 + (H * i) / n : piece.z0, b = n > 1 ? shape.z0 + (H * (i + 1)) / n : piece.z1, sh = shift(i);
      if (!halves) { lower.push(slab(shape, piece, a, b, sh)); continue; }
      if (level) {
        if (cut.h > a + 1e-9) lower.push(slab(shape, piece, a, Math.min(b, cut.h), sh));
        if (cut.h < b - 1e-9) upper.push(slab(shape, piece, Math.max(a, cut.h), b, sh));
        continue;
      }
      for (const [list, keep] of [[lower, -1], [upper, 1]] as const) { const q = slab(shape, piece, a, b, sh, { cut, side: keep }); if (q.outline.length > 2) list.push(q); }
    }
    this.below.forEach((s, i) => paint(s, lower[i], body.o, glass, stripes));
    this.over.forEach((s, i) => paint(s, upper[i], body.o * (cut ? above.o : 1), glass * lerp(1, 0.3, came * f.state(["slice"], true).o), stripes));
    if (this.whole) {
      const w = n > 1 && stripes < 1 ? slab(shape, shape.pieces[0]!, shape.z0, shape.z1, (z) => (st.lean * (z - shape.z0)) / H) : undefined;
      paint(this.whole, w, body.o, 0, 1 - stripes);
    }

    const e = this.el;
    if (model.poured) {
      const deepEnough = st.level! > shape.z0 + 1e-6 * H, q = deepEnough ? slab(shape, shape.pieces[0]!, shape.z0, st.level!, () => 0) : undefined;
      const wet = part("level"), blue = kit.fill[p.liquid ?? "blue-fill"]!, tint = f.tint(blue, ["level"]), wave = kit.ink[(p.liquid ?? "blue-fill").replace("-fill", "")] ?? ink;
      show(e.liquid, q ? wet.o : 0); show(e.surface, q ? wet.o : 0);
      if (q) {
        e.liquid.setAttribute("d", line(q.outline.map(U), true)); e.liquid.style.fill = `color-mix(in srgb, ${tint} 78%, ${wave})`; e.liquid.style.fillOpacity = "0.85";
        e.surface.setAttribute("d", line((q.top ?? []).map(U), true)); e.surface.style.fill = tint; 
        this.lit(e.surface, 3, wet, wave);
      }
    }
    if (model.sliced) this.drawCut(t, f, st, part, W, came);
    if (p.bore) {
      const ring = (z: number) => shape.outline.map(([x, y]): P2 => W([(x * z) / H, (y * z) / H, z])), tip = W([0, 0, 0]);
      // the two sides of the hollow, where its cone turns from us
      const sides = (z0: number, z1: number) => {
        const r = ring(z1).map((q): P2 => [q[0] - tip[0], q[1] - tip[1]]);
        let a = r[0]!, b = r[0]!;
        for (const q of r) { if (a[0] * q[1] - a[1] * q[0] > 0) a = q; if (b[0] * q[1] - b[1] * q[0] < 0) b = q; }
        return [a, b].map((q) => line([[tip[0] + (q[0] * z0) / z1, tip[1] + (q[1] * z0) / z1], [tip[0] + q[0], tip[1] + q[1]]])).join("");
      };
      const mid = cut?.h ?? H;
      e.boreLow.setAttribute("d", mid > 0 ? sides(0, mid) : ""); e.boreHigh.setAttribute("d", mid < H ? sides(mid, H) : "");
      show(e.boreLow, body.o); show(e.boreHigh, body.o * above.o);
      for (const el of [e.boreLow, e.boreHigh]) this.lit(el, HIDDEN + 1, all, ink);
    }
    if (st.cells) {
      const [a, b, c] = st.cells, [A, B, C, D] = shape.outline as [P2, P2, P2, P2], u = st.parted;
      const mix = (x: P2, y: P2, k: number, z: number): P3 => [lerp(x[0], y[0], k), lerp(x[1], y[1], k), z];
      const cutLine = (from: P3, to: P3) => line([W(from), W([lerp(from[0], to[0], u), lerp(from[1], to[1], u), lerp(from[2], to[2], u)])]);
      let d = "";
      for (let i = 1; i < a; i++) d += cutLine(mix(A, B, i / a, 0), mix(A, B, i / a, H)) + cutLine(mix(A, B, i / a, H), mix(D, C, i / a, H));
      for (let i = 1; i < b; i++) d += cutLine(mix(B, C, i / b, 0), mix(B, C, i / b, H)) + cutLine(mix(B, C, i / b, H), mix(A, D, i / b, H));
      for (let i = 1; i < c; i++) d += cutLine([...A, (H * i) / c], [...B, (H * i) / c]) + cutLine([...B, (H * i) / c], [...C, (H * i) / c]);
      e.cells.setAttribute("d", d); e.cells.style.stroke = ink; e.cells.style.strokeWidth = String(HIDDEN);
    }
    show(e.cells, st.cells ? body.o : 0);
    this.light(st, part, U);
    const axis = part("axis"), over = 0.1 * H;
    show(e.axis, p.axis ?? (side && p.solid === "double-cone") ? axis.o : 0);
    e.axis.setAttribute("d", line([W([0, 0, shape.z0 - over]), W([st.lean, 0, shape.z1 + over])]));
    this.lit(e.axis, 3, axis, kit.ink.muted!);
    this.drawDims(t, st, part, U, W, came);
  }

  /** The plane, the face it cuts, and the same face turned flat beside the solid. */
  private drawCut(t: number, f: SolidFrame, st: SolidState, part: (n: string) => Light, W: (q: P3) => P2, came: number) {
    const { p, model, kit, el: e } = this, { shape } = model, c = st.cut;
    const parts = [e.plane, e.planeLine, e.cutFace, e.cutLine, e.cutChord], flats = [e.flatFace, e.flatLine, e.flatChord, e.flatLen].filter(Boolean);
    if (!c) { for (const el of [...parts, ...flats]) show(el, 0); for (const l of [this.flatText, this.lenText]) if (l) l.style.display = "none"; return; }
    const cut = part("slice"), flat = part("flat");
    const at = smooth((st.in - 0.35) / 0.25), dx = model.shiftAt(st, c.h);
    const on = (q: P2): P2 => { const w = shape.onPlane(c, q); return W([w[0] + dx, w[1], w[2]]); };
    const hue = f.tint(kit.fill[p.slice?.fill ?? "warm-fill"]!, ["slice"]), name = (p.slice?.fill ?? "warm-fill").replace("-fill", ""), stroke = kit.ink[name] ?? kit.ink.ink!;
    const q = model.patch(c), slide = (1 - came) * 1.2 * model.reach;
    const sec = shape.section(c);
    for (const el of parts) show(el, 0);
    if (p.side) {
      e.planeLine.setAttribute("d", line([on([q.s0 + slide, 0]), on([q.s1 + slide, 0])]));
      show(e.planeLine, cut.o * came);
      e.planeLine.style.strokeWidth = "5";
      e.cutLine.setAttribute("d", sec.loops.map((l) => { const s = l.pts.map((x) => x[0]); return line([on([Math.min(...s), 0]), on([Math.max(...s), 0])]); }).join(""));
      show(e.cutLine, cut.o * at); this.lit(e.cutLine, 11, cut, stroke);
    } else {
      const patch = line(([[q.s0, -q.v], [q.s1, -q.v], [q.s1, q.v], [q.s0, q.v]] as P2[]).map(([s, v]) => on([s + slide, v])), true);
      e.plane.setAttribute("d", patch); show(e.plane, cut.o * came);
      this.face(e.cutFace, e.cutLine, e.cutChord, sec.loops.map((l) => ({ pts: l.pts.map(on), chord: l.chord })), sec.hole?.map(on), hue, stroke, cut.o * at, cut);
    }
    if (!f.beside || !e.flatFace) return;
    // the slice lifts out of the solid and turns to face us, keeping its size
    const go = smooth((st.in - 0.45) / 0.55), o = flat.o * clamp((st.in - 0.45) / 0.12);
    const { loops, hole, w, h } = model.flat(c), mid = f.beside;
    const land = (from: P2, to: P2): P2 => { const a = on(from), b = f.map([mid[0] + to[0], mid[1] + to[1]]); return [lerp(a[0], b[0], go), lerp(a[1], b[1], go)]; };
    this.face(e.flatFace, e.flatLine, e.flatChord, loops.map((l, i) => ({ pts: l.pts.map((x, j) => land(sec.loops[i]!.pts[j]!, x)), chord: l.chord })), hole?.map((x, j) => land(sec.hole![j]!, x)), hue, stroke, loops.length ? o : 0, flat);
    const done = flat.o * clamp((go - 0.9) / 0.1), room = this.spare!;
    const low = f.map([mid[0], mid[1] - room.h]);
    let under = 0;
    show(e.flatLen, 0);
    if (this.lenText) {
      const flatOn = c.deg > 90 - 1e-9 && loops.length ? done : 0;
      this.write(this.lenText, p.slice!.len!, t);
      if (shape.round) {
        const O = f.map(mid), R = f.map([mid[0] + w / 2, mid[1]]);
        e.flatLen.setAttribute("d", line([O, R]) + `M${(O[0] - 5).toFixed(1)} ${O[1].toFixed(1)}h10`);
        show(e.flatLen, flatOn); this.lit(e.flatLen, 5, flat, kit.ink.ink!);
        this.beside(this.lenText, R, [1, 0], GAP + 6, flatOn, flat.grow);
      } else {
        const a = f.map([mid[0] - w / 2, mid[1] - h / 2]), b = f.map([mid[0] + w / 2, mid[1] - h / 2]);
        this.span(e.flatLen, this.lenText, a, b, [0, 1], flatOn, flat);
        this.lenText.style.display = ""; under = OFF + this.lenText.offsetHeight + GAP;
        this.lenText.style.display = flatOn < 0.002 ? "none" : "";
      }
    }
    if (this.flatText) {
      this.write(this.flatText, p.slice!.tex!, t);
      this.beside(this.flatText, [low[0], low[1] + under], [0, 1], GAP + 10, done, flat.grow);
    }
  }
  private face(fill: SVGElement, edge: SVGElement, chord: SVGElement, loops: { pts: P2[]; chord: boolean[] }[], hole: P2[] | undefined, hue: string, stroke: string, o: number, light: Light) {
    fill.setAttribute("d", loops.map((l) => line(l.pts, true)).join("") + (hole ? line(hole, true) : ""));
    let curve = hole ? line(hole, true) : "", flat = "";
    for (const l of loops) {
      if (!l.chord.some(Boolean)) { curve += line(l.pts, true); continue; }
      l.pts.forEach((q, i) => { const d = line([q, l.pts[(i + 1) % l.pts.length]!]); if (l.chord[i]) flat += d; });
      // the curve in unbroken runs, from one flat end to the next
      const start = l.chord.findIndex(Boolean) + 1;
      let run: P2[] = [];
      for (let j = 0; j < l.pts.length; j++) {
        const i = (start + j) % l.pts.length;
        run.push(l.pts[i]!);
        if (l.chord[i]) { curve += line(run); run = []; }
      }
      curve += line(run);
    }
    edge.setAttribute("d", curve); chord.setAttribute("d", flat);
    fill.style.fill = hue; chord.style.stroke = stroke;
    show(fill, o); show(edge, o); show(chord, o * 0.75);
    this.lit(edge, 6, light, stroke);
  }
  /** A face, a layer or the liquid, lit where it is. */
  private light(st: SolidState, part: (n: string) => Light, U: (p: P2) => P2) {
    const { shape } = this.model, H = shape.z1 - shape.z0, n = st.layers, last = shape.pieces[shape.pieces.length - 1]!, first = shape.pieces[0]!;
    const straight = (z: number) => this.model.shiftAt(st, z);
    let d = "", em = 0, tone: Light["tone"] | undefined;
    const add = (name: string, make: () => string) => { const s = part(name); if (s.em > 0.02 && s.o > 0.002) { d += make(); if (s.em > em) { em = s.em; tone = s.tone; } } };
    const own = (piece: typeof first) => slab(shape, piece, piece.z0, piece.z1, straight);
    add("base", () => line((own(first).base ?? []).map(U), true));
    add("top", () => line((own(last).top ?? []).map(U), true));
    add("side", () => shape.pieces.map((x) => { const q = own(x); return line(q.outline.map(U), true) + (q.top && !this.p.side ? line(q.top.map(U), true) : ""); }).join(""));
    for (let i = 0; i < n && n > 1; i++) add(`layer.${i + 1}`, () => line(slab(shape, first, shape.z0 + (H * i) / n, shape.z0 + (H * (i + 1)) / n, this.model.shift(st, i)).outline.map(U), true));
    this.el.lit.setAttribute("d", d);
    show(this.el.lit, em);
    const hue = tone?.(this.kit.ink.gold!) ?? "";
    this.el.lit.style.stroke = hue;
    this.el.lit.style.fill = hue && `color-mix(in srgb, ${hue} 30%, ${this.kit.fill.paper})`;
  }
  /** A measuring line beside a length, with its label on the far side. */
  private span(el: SVGElement, label: HTMLElement, a: P2, b: P2, n: P2, o: number, light: Light, off = OFF) {
    const A: P2 = [a[0] + n[0] * off, a[1] + n[1] * off], B: P2 = [b[0] + n[0] * off, b[1] + n[1] * off], k = 9;
    const end = (q: P2) => line([[q[0] - n[0] * k, q[1] - n[1] * k], [q[0] + n[0] * k, q[1] + n[1] * k]]);
    el.setAttribute("d", line([A, B]) + end(A) + end(B));
    show(el, o); this.lit(el, 3.5, light, this.kit.ink.ink!);
    this.beside(label, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], n, GAP, o, light.grow);
  }
  private drawDims(t: number, st: SolidState, part: (n: string) => Light, U: (p: P2) => P2, W: (q: P3) => P2, came: number) {
    if (!this.dims.size) return;
    const { p, model } = this, { shape } = model, { z0, z1, r } = shape, c = st.cut, room = this.room!;
    for (const [, d] of this.dims) { this.write(d.label, d.text, t); d.label.style.display = ""; }
    const lx = U([room.l, 0])[0], Y = (z: number) => W([0, 0, z])[1], left: P2 = [-1, 0];
    // short lengths stand next to the solid, its whole height outside them
    const inner = (["cut", "tip", "level"] as const).flatMap((k) => { const d = this.dims.get(k); return d ? [d] : []; });
    if (this.wide === undefined && inner.length) {
      const ends = [0, ...model.spans().flatMap((s) => [s.t0, s.t0 + s.dur / 2, s.t0 + s.dur])];
      const most = Math.max(...inner.flatMap((d) => ends.map((x) => { this.write(d.label, d.text, x); return d.label.offsetWidth; })));
      for (const d of inner) this.write(d.label, d.text, t);
      // not laid out yet: measure on the next draw
      if (most) this.wide = most;
    }
    const outer = inner.length ? OFF + (this.wide ?? 0) + GAP + OFF : OFF;
    const upright = (key: SolidDim, a: number, b: number, off: number, on: number) => {
      const d = this.dims.get(key);
      if (!d) return;
      const s = part(key);
      this.span(d.line, d.label, [lx, Y(a)], [lx, Y(b)], left, s.o * on * (Math.abs(b - a) < 1e-6 ? 0 : 1), s, off);
    };
    upright("h", p.solid === "double-cone" ? 0 : z0, z1, outer, 1);
    if (this.dims.has("cut")) upright("cut", p.solid === "double-cone" || p.solid === "sphere" ? 0 : z0, c?.h ?? z0, OFF, came);
    if (this.dims.has("tip")) upright("tip", c?.h ?? shape.apex, shape.apex, OFF, came);
    if (this.dims.has("level")) upright("level", z0, st.level ?? z0, OFF, 1);
    const put = (key: SolidDim, make: (d: { line: SVGElement; label: HTMLElement }, s: Light) => void) => { const d = this.dims.get(key); if (d) make(d, part(key)); };
    const rz = p.solid === "sphere" || p.solid === "hemisphere" || (p.solid === "cone" && p.tip !== "down") ? 0 : z1;
    put("r", (d, s) => {
      const x = model.shiftAt(st, rz), a = W([x, 0, rz]), b = W([x + r, 0, rz]);
      d.line.setAttribute("d", line([a, b]) + `M${(a[0] - 6).toFixed(1)} ${a[1].toFixed(1)}a6 6 0 1 0 12 0a6 6 0 1 0 -12 0`);
      show(d.line, s.o); this.lit(d.line, 5, s, this.kit.ink.ink!);
      this.beside(d.label, b, [1, 0], GAP + 4, s.o, s.grow);
    });
    put("dia", (d, s) => { const y = U([0, room.b])[1]; this.span(d.line, d.label, [W([-r, 0, z0])[0], y], [W([r, 0, z0])[0], y], [0, 1], s.o, s); });
    const edge = (i: number) => {
      const o = shape.outline, k = p.tip === "down" ? z1 : z0, a = W([...o[i]!, k]), b = W([...o[(i + 1) % o.length]!, k]), m = W([0, 0, k]);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let nn: P2 = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
      if (nn[0] * ((a[0] + b[0]) / 2 - m[0]) + nn[1] * ((a[1] + b[1]) / 2 - m[1]) < 0) nn = [-nn[0], -nn[1]];
      return [a, b, nn] as const;
    };
    put("w", (d, s) => this.span(d.line, d.label, ...edge(0), s.o, s));
    put("d", (d, s) => this.span(d.line, d.label, ...edge(1), s.o, s));
    put("slant", (d, s) => {
      const a = W([0, 0, shape.apex]), b = W([r, 0, p.solid === "cone" && p.tip !== "down" ? z0 : z1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let nn: P2 = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
      if (nn[0] < 0) nn = [-nn[0], -nn[1]];
      this.span(d.line, d.label, a, b, nn, s.o, s);
    });
    // true angles, on the side view: the side line against the axis, and the plane against the axis
    const size = 0.3 * Math.abs(W([0, 0, z1])[1] - W([0, 0, z0])[1]) * (p.solid === "double-cone" ? 0.6 : 1);
    const arc = (d: { line: SVGElement }, o: P2, from: number, to: number, R: number) => {
      d.line.setAttribute("d", line(Array.from({ length: 25 }, (_, i): P2 => { const a = lerp(from, to, i / 24); return [o[0] + R * Math.sin(a), o[1] - R * Math.cos(a)]; })));
    };
    put("alpha", (d, s) => {
      const a = Math.atan2(r, z1 - (p.solid === "double-cone" ? 0 : z0)), o = W([0, 0, shape.apex]), up = p.tip === "down";
      const from = up ? 0 : Math.PI, to = up ? a : Math.PI - a;
      arc(d, o, from, to, size); show(d.line, s.o); this.lit(d.line, 6, s, this.kit.ink.accent!);
      const m = to + (up ? 0.1 : -0.1);
      d.label.style.color = this.kit.ink.accent!;
      this.beside(d.label, [o[0] + size * Math.sin(m), o[1] - size * Math.cos(m)], [1, 0], GAP, s.o, s.grow);
    });
    put("beta", (d, s) => {
      const b = ((c?.deg ?? 90) * Math.PI) / 180, o = W([0, 0, c?.h ?? 0]);
      arc(d, o, 0, b, size); show(d.line, s.o * came); this.lit(d.line, 6, s, this.kit.ink.blue!);
      d.label.style.color = this.kit.ink.blue!;
      this.beside(d.label, [o[0], o[1] - size * 0.8], [-1, 0], GAP + 4, s.o * came, s.grow);
    });
  }
}
