/** Draws a `network` part. The plan and the timeline are in network.ts; this only sets elements from t. */
import {
  along, backward, chooseBends, curve, DOT_MIN, dotRadius, freeSide, headPath, NetworkModel, outside, pathOf, piece, placeWeights,
  type Glow, type Mix, type NetPart, type Pt, type Route,
} from "./network";

/** What the stage lends: its element makers, type and paints. */
export type NetKit = {
  svg: (tag: string, cls?: string) => SVGElement;
  div: (cls: string, parent?: Element) => HTMLElement;
  tex: (s: string) => string;
  prose: (s: string) => string;
  ink: Record<string, string>;
  fill: Record<string, string>;
  glow: Glow;
};
type LinkEls = { glow: SVGElement; base: SVGElement; head: SVGElement; takes: { line: SVGElement; head: SVGElement }[]; pill?: SVGElement; weight?: HTMLElement };
const PLAIN = 5, TAKEN = 13, TRAIL = 11, HEAD = 28, GAP = 5;
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const show = (el: SVGElement | HTMLElement, o: number) => { el.style.display = o < 0.002 ? "none" : ""; el.style.opacity = o.toFixed(4); };

export class NetworkView {
  model: NetworkModel;
  g: SVGElement;
  labels: HTMLElement[] = [];
  /** What does not fit, for the film's checks. */
  problems = new Set<string>();
  private areas = new Map<string, { el: SVGElement; glow: SVGElement }>();
  private links = new Map<string, LinkEls>();
  private dots = new Map<string, { glow: SVGElement; el: SVGElement; name?: HTMLElement }>();
  private trails: SVGElement[] = [];
  private markers: SVGElement[] = [];
  private heads: HTMLElement[] = [];
  private r = 0;
  private bends = new Map<string, number>();
  /** Where each weight sits along its link, and whether the names are inside their dots. Needs type measured, so it is planned at the first drawing. */
  private spots?: Map<string, number>;
  private inside = true;
  private unlabelled = new Set<string>();

  constructor(public p: NetPart, private kit: NetKit, labels: Element) {
    this.model = new NetworkModel(p);
    const { svg } = kit;
    this.g = svg("g", "film-net");
    const add = (cls: string, tag = "path") => { const el = svg(tag, cls); this.g.appendChild(el); return el; };
    for (const r of Object.keys(p.regions ?? {})) this.areas.set(r, { el: add("film-net-area"), glow: add("film-net-area-glow film-em") });
    for (const l of this.model.links) this.links.set(l.id, { glow: add("film-net-glow film-em"), base: add("film-net-link"), head: add("film-net-head"), takes: [] });
    for (const x of this.links.values()) x.takes = [0, 1].map(() => ({ line: add("film-net-take"), head: add("film-net-head") }));
    // one line per link walked, in any one moment; a kept trail and a fresh one may share a link
    this.trails = this.model.links.flatMap(() => [add("film-net-trail"), add("film-net-trail")]);
    this.markers = [add("film-net-marker", "circle"), add("film-net-marker", "circle")];
    for (const d of this.model.dots) {
      const els: { glow: SVGElement; el: SVGElement; name?: HTMLElement } = { glow: add("film-net-dot-glow film-em", "circle"), el: add("film-net-dot", "circle") };
      els.el.dataset.dot = d.name;
      const html = d.tex !== undefined ? (d.tex ? kit.tex(d.tex) : "") : d.text ? kit.prose(d.text) : "";
      if (html) { els.name = this.label("film-net-name", html, labels); els.name.dataset.netDot = d.name; }
      this.dots.set(d.name, els);
    }
    for (const l of this.model.links) {
      if (l.weight === undefined) continue;
      const x = this.links.get(l.id)!;
      x.pill = add("film-net-pill", "rect");
      x.weight = this.label("film-net-weight", kit.tex(l.weight), labels);
      x.weight.dataset.netLink = l.id;
    }
    for (const h of p.heads ?? []) this.heads.push(this.label("size-s film-net-title", kit.prose(h), labels));
  }
  private label(cls: string, html: string, parent: Element) {
    const el = this.kit.div(`film-label film-net-label ${cls}`, parent);
    el.innerHTML = html;
    this.labels.push(el);
    return el;
  }
  /** Radius and bends, from where the dots sit at the smallest scale the shot shows them. */
  plan(place: (name: string) => Pt) {
    const at = new Map(this.model.dots.map((d) => [d.name, place(d.name)]));
    this.r = dotRadius([...at.values()]);
    if (!this.model.dots.some((d) => d.tex ?? d.text)) this.r = Math.min(this.r, 24);
    if (this.r < DOT_MIN) this.problems.add(`network ${this.p.id}: its closest dots are ${Math.round(this.r / 0.34)} px apart, too close to read. Use fewer dots (about 16 across), or give it more room. For a large case, draw a small one first.`);
    const { bends, blocked } = chooseBends(this.model.links, at, this.r);
    this.bends = bends;
    for (const b of blocked) this.problems.add(`network ${this.p.id}: the link ${b.link} runs through the dot ${b.dot}. Move a dot, or bow the link: { "link": [...], "bend": 0.3 }.`);
    this.spots = undefined;
  }
  /** Directions already used around a dot: its links, and its name when that is outside. */
  private taken(name: string, at: Map<string, Pt>, withName: boolean): Pt[] {
    const c = at.get(name)!, out: Pt[] = [];
    for (const l of this.model.links) {
      if (l.from !== name && l.to !== name) continue;
      const r = curve(at.get(l.from)!, at.get(l.to)!, this.bends.get(l.id));
      const q = along(l.from === name ? r : backward(r), Math.min(0.5, (this.r + 30) / Math.max(r.length, 1)));
      const L = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1;
      out.push([(q[0] - c[0]) / L, (q[1] - c[1]) / L]);
    }
    if (withName && !this.inside && this.dots.get(name)!.name) out.push(this.nameSide(name, at));
    return out;
  }
  private nameSide(name: string, at: Map<string, Pt>): Pt {
    const d = this.model.dot(name)!;
    if (d.column !== undefined) {
      const last = Math.max(...this.model.dots.map((x) => x.column ?? 0));
      if (d.column === 0) return [-1, 0];
      if (d.column === last) return [1, 0];
      return [0, -1];
    }
    if (d.level !== undefined && !this.model.dots.some((x) => (x.level ?? 0) > d.level! && this.model.links.some((l) => (l.from === name && l.to === x.name) || (l.to === name && l.from === x.name)))) return [0, 1];
    return freeSide(this.taken(name, at, false));
  }
  /** A named point: a dot, `by:` a dot (beside it, on its free side), a link's middle, a region's middle. In stage pixels. */
  anchor(name: string, place: (name: string) => Pt): Pt {
    const at = new Map(this.model.dots.map((d) => [d.name, place(d.name)]));
    const by = name.match(/^by:(.+)$/)?.[1];
    if (by && at.has(by)) {
      const u = freeSide(this.taken(by, at, true)), c = at.get(by)!;
      return [c[0] + u[0] * (this.r + 38), c[1] + u[1] * (this.r + 38)];
    }
    if (at.has(name)) return at.get(name)!;
    const l = this.model.link(name);
    if (l) return along(curve(at.get(l.from)!, at.get(l.to)!, this.bends.get(l.id)), 0.5);
    const region = this.p.regions?.[name];
    if (region) return region.reduce<Pt>((s, n) => [s[0] + at.get(n)![0] / region.length, s[1] + at.get(n)![1] / region.length], [0, 0]);
    throw new Error(`network ${this.p.id}: no anchor "${name}" (a dot; by:<dot>, beside it; a link, for its middle; a region).`);
  }
  /** Fit the type: every name inside its dot at one size, or every name outside; weights as large as their links have room for. */
  private settle(at: Map<string, Pt>, routes: Map<string, Route>) {
    const all = [...this.dots.values()].flatMap((d) => (d.name ? [d.name] : []));
    const was = this.labels.map((el) => el.style.display);
    this.labels.forEach((el) => { el.style.display = ""; });
    const size = (els: HTMLElement[], px: number) => els.forEach((el) => { el.style.fontSize = `${px}px`; });
    let px = Math.min(46, this.r * 1.15);
    const fit = () => all.every((el) => Math.hypot(el.offsetWidth, el.offsetHeight * 0.62) / 2 <= this.r - 4);
    for (size(all, px); px > 28 && !fit(); ) size(all, (px -= 2));
    this.inside = px >= 28 && fit();
    if (!this.inside) { size(all, 40); this.r = Math.min(this.r, 20); }
    const items = this.model.links.flatMap((l) => { const el = this.links.get(l.id)!.weight; return el ? [{ id: l.id, el, route: routes.get(l.id)! }] : []; });
    let plan = { at: new Map<string, number>(), crowded: [] as string[] };
    const settleIn = (own: typeof items) => {
      for (const f of [44, 38, 32]) {
        size(own.map((x) => x.el), f);
        plan = placeWeights(own.map((x) => ({ ...x, size: this.pill(x.el) })), routes, [...at.values()], this.r);
        if (!plan.crowded.length) return;
      }
    };
    settleIn(items);
    // a tree's choices repeat at every split, so a level too narrow for them goes without, the whole level alike
    const levelOf = (id: string) => this.model.dot(this.model.link(id)!.to)!.level!;
    while (this.p.choices && plan.crowded.length) {
      const level = Math.max(...plan.crowded.map(levelOf));
      for (const x of items) if (levelOf(x.id) === level) this.unlabelled.add(x.id);
      settleIn(items.filter((x) => !this.unlabelled.has(x.id)));
    }
    if (plan.crowded.length) this.problems.add(`network ${this.p.id}: there is no clear place for the weight on ${plan.crowded.join(", ")}. Spread the dots, shorten the text, or show fewer weights.`);
    this.spots = plan.at;
    this.labels.forEach((el, i) => { el.style.display = was[i]!; });
  }
  private pill(el: HTMLElement) {
    const h = el.offsetHeight + 14;
    return { w: Math.max(h, el.offsetWidth + 22), h };
  }
  private paint(m: Mix, paints: Record<string, string>) {
    const c = (k: string) => (k === "none" ? "transparent" : paints[k]!);
    return m.u >= 1 || m.from === m.to ? c(m.to) : `color-mix(in srgb, ${c(m.to)} ${(m.u * 100).toFixed(1)}%, ${c(m.from)})`;
  }
  /** Lit in place: thicker, with a gold band behind it. Its own colour stays, since here a colour is a decision. */
  private lit(el: SVGElement, w: number, em: number) {
    el.style.strokeWidth = String(w * (1 + 0.6 * em));
    if (em > 0.02) { el.dataset.hot = "1"; el.dataset.em0 = em.toFixed(3); }
  }
  private put(el: HTMLElement, c: Pt, o: number) {
    show(el, o);
    if (o >= 0.002) el.style.transform = `translate(${(c[0] - el.offsetWidth / 2).toFixed(2)}px, ${(c[1] - el.offsetHeight / 2).toFixed(2)}px)`;
  }
  /** `own` is how present the whole part is; a group's fade reaches it there. */
  draw(t: number, place: (name: string) => Pt) {
    const { model, kit, p } = this, { ink, fill, glow } = kit;
    const at = new Map(model.dots.map((d) => [d.name, place(d.name)]));
    const whole = new Map(model.links.map((l) => [l.id, curve(at.get(l.from)!, at.get(l.to)!, this.bends.get(l.id))]));
    if (!this.spots) this.settle(at, whole);
    const inset = p.arrows ? this.r + GAP : this.r, headSize = Math.min(HEAD, Math.max(16, this.r * 0.85));
    const outer = new Map([...whole].map(([id, r]) => [id, outside(r, inset)]));
    /** A stroke along `r` from its start to `u` of the way, with an arrowhead of the given size at either end. The line stops inside its head. */
    const stroke = (line: SVGElement, head: SVGElement | undefined, r: Route, u: number, ends: [number, number], big = 1) => {
      const run = piece(r, 0, u), size = Math.min(headSize * big, run.length * 0.6), a = size * ends[0], b = size * ends[1];
      const L = Math.max(run.length, 1e-6);
      line.setAttribute("d", pathOf(piece(run, (a * 0.7) / L, 1 - (b * 0.7) / L)));
      head?.setAttribute("d", headPath(along(run, Math.min(1, size / L)), along(run, 0), a) + headPath(along(run, Math.max(0, 1 - size / L)), along(run, 1), b));
    };

    // a light is gold, or the colour the action names: a soft band behind a link, a firm ring around a dot
    const ringInk = (key: string) => ink[model.lightInk(key, t) ?? "gold"]!;
    const band = (key: string) => { const k = model.lightInk(key, t) ?? "gold"; return fill[`${k}-fill`] ?? ink[k]!; };

    for (const [name, { el, glow: ring }] of this.areas) {
      const look = model.regionLook(name, t, glow), names = p.regions![name]!;
      // the edge follows the links between its dots, bows and all
      const edge = names.map((n, i) => {
        const next = names[(i + 1) % names.length]!, l = model.links.find((x) => (x.from === n && x.to === next) || (x.from === next && x.to === n));
        return l ? (l.from === n ? whole.get(l.id)! : backward(whole.get(l.id)!)) : curve(at.get(n)!, at.get(next)!);
      });
      const d = edge.map((r, i) => (i ? pathOf(r).replace(/^M/, "L") : pathOf(r))).join("") + "Z";
      el.setAttribute("d", d);
      el.style.fill = this.paint(look.fill, fill);
      show(el, look.fill.from === "none" && look.fill.to === "none" ? 0 : 1);
      ring.setAttribute("d", d);
      ring.style.stroke = ringInk(name);
      show(ring, look.em);
    }

    for (const l of model.links) {
      const x = this.links.get(l.id)!, look = model.linkLook(l.id, t, glow), r = outer.get(l.id)!;
      const ends = (back: boolean): [number, number] => (back ? [look.heads[1], look.heads[0]] : look.heads);
      const way = look.back ? backward(r) : r;
      const o = look.o * (look.drawn > 0 ? 1 : 0), dim = o * lerp(1, 0.42, look.skip);
      stroke(x.base, x.head, way, look.drawn, ends(look.back));
      show(x.base, dim); show(x.head, dim);
      x.base.style.strokeDasharray = look.skip > 0.01 ? `${lerp(40, 15, look.skip).toFixed(1)} ${(15 * look.skip).toFixed(1)}` : "";
      this.lit(x.base, PLAIN, look.em * (o > 0.5 ? 1 : 0));
      x.glow.setAttribute("d", x.base.getAttribute("d")!);
      x.glow.style.strokeWidth = look.takes.length ? "32" : "24";
      x.glow.style.stroke = band(l.id);
      show(x.glow, o * look.em);
      x.takes.forEach((k, i) => {
        const take = look.takes[look.takes.length - x.takes.length + i];
        show(k.line, take ? take.o * o : 0); show(k.head, take && p.arrows ? take.o * o : 0);
        if (!take) return;
        stroke(k.line, k.head, take.back ? backward(r) : r, take.u, ends(take.back), 1.3);
        k.line.style.stroke = k.head.style.fill = ink[take.ink]!;
        k.line.style.strokeWidth = String(TAKEN);
      });
      if (!x.weight || !x.pill) continue;
      const part = this.spots!.get(l.id) ?? 0.5, w = model.weightLook(l.id, part, t, glow), c = along(whole.get(l.id)!, part);
      if (this.unlabelled.has(l.id)) w.o = 0;
      this.put(x.weight, c, w.o * lerp(1, 0.55, w.skip));
      show(x.pill, w.o);
      if (w.o < 0.002) continue;
      const s = this.pill(x.weight);
      for (const [k, v] of Object.entries({ x: c[0] - s.w / 2, y: c[1] - s.h / 2, width: s.w, height: s.h, rx: s.h / 2 })) x.pill.setAttribute(k, v.toFixed(2));
      x.pill.style.fill = this.paint({ from: "paper", to: w.take && fill[`${w.take.ink}-fill`] ? `${w.take.ink}-fill` : "paper", u: w.take?.u ?? 1 }, fill);
      x.pill.style.stroke = w.em > 0.02 ? ringInk(model.lightInk(`${l.id}.w`, t) ? `${l.id}.w` : l.id) : "";
      this.lit(x.pill, 2.5, w.em);
    }

    const walk = model.walkAt(t, glow);
    this.trails.forEach((el, i) => {
      const tr = walk.trails[i];
      show(el, tr ? tr.o : 0);
      if (!tr) return;
      const r = whole.get(tr.link)!;
      el.setAttribute("d", pathOf(piece(tr.back ? backward(r) : r, 0, tr.u)));
      el.style.stroke = ink[tr.ink]!;
      this.lit(el, TRAIL, walk.em);
    });
    this.markers.forEach((el, i) => {
      const m = walk.markers[i];
      show(el, m ? m.o : 0);
      if (!m) return;
      // a ring around the dot it stands on. On the way it is a bead, which slips under each dot as the ring opens
      let c: Pt, size = this.r + 11;
      if (m.dot) c = at.get(m.dot)!;
      else {
        const r = whole.get(m.link!)!, way = m.back ? backward(r) : r, near = Math.min(m.u, 1 - m.u) * r.length;
        if (near > this.r) { c = along(way, m.u); size = Math.min(17, near - this.r); }
        else { c = along(way, Math.round(m.u)); size = lerp(this.r + 11, this.r - 2, near / this.r); }
      }
      el.setAttribute("cx", c[0].toFixed(2)); el.setAttribute("cy", c[1].toFixed(2));
      el.setAttribute("r", size.toFixed(2));
      el.style.fill = ink[m.ink]!;
      this.lit(el, 3, walk.em);
    });

    for (const d of model.dots) {
      const x = this.dots.get(d.name)!, look = model.dotLook(d.name, t, glow), c = at.get(d.name)!;
      for (const el of [x.el, x.glow]) { el.setAttribute("cx", c[0].toFixed(2)); el.setAttribute("cy", c[1].toFixed(2)); }
      x.el.setAttribute("r", String(this.r));
      x.el.style.fill = this.paint(look.fill, fill);
      show(x.el, look.o);
      this.lit(x.el, 4, look.em);
      x.glow.setAttribute("r", String(this.r + 7));
      x.glow.style.stroke = ringInk(d.name); x.glow.style.fill = band(d.name);
      show(x.glow, look.em * look.o);
      if (!x.name) continue;
      if (this.inside) { this.put(x.name, c, look.o); continue; }
      const u = this.nameSide(d.name, at), gap = this.r + 12;
      this.put(x.name, [c[0] + u[0] * (gap + x.name.offsetWidth / 2), c[1] + u[1] * (gap + x.name.offsetHeight / 2)], look.o);
    }
    this.heads.forEach((el, i) => {
      const own = model.dots.filter((d) => d.column === i), all = model.dots.map((d) => at.get(d.name)!);
      const o = Math.max(...own.map((d) => model.dotLook(d.name, t, glow).o));
      this.put(el, [at.get(own[0]!.name)![0], Math.min(...all.map((q) => q[1])) - this.r - 52], o);
    });
  }
  /** Everything the network covers, about its own centre, in the figure's units. */
  extent(): [Pt, Pt] {
    const xs = this.model.dots.map((d) => d.at[0]), ys = this.model.dots.map((d) => d.at[1]);
    return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
  }
}
