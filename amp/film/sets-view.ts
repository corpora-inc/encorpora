/**
 * Sets on the page: circles in a box, their members, the number in each region.
 * sets.ts has the plan, the regions and the layout; this file measures, then draws.
 */
import type { Part } from "./schema";
import { circlesAt, countSpot, layoutSets, memberAt, regionLoops, SETS_TYPE, type SetsLayout, type SetsModel } from "./sets";

export type SetsPart = Extract<Part, { sets: unknown }>;
export type SetsHost = {
  tex: (s: string) => string; prose: (s: string) => string; layer: SVGElement; labels: HTMLElement;
  /** A region's lasting colour at t, and text that reads on it ("" for the usual ink). */
  tint: (key: string, t: number) => { fill: string; ink: string };
};
type Look = { o: number; em: number; tone: (own: string) => string };
type Chain = (ids: string[], start: boolean) => Look;

const SVG = "http://www.w3.org/2000/svg";
/** The sets' own colours, in order: the app's Venn, and one more. */
const SET_INKS = ["var(--color-figure-accent)", "var(--color-figure-warm)", "var(--color-info-accent)"];
const f2 = (n: number) => n.toFixed(2);
const clamp = (u: number) => Math.max(0, Math.min(1, u));
const show = (e: SVGElement | HTMLElement, o: number) => {
  e.style.display = o < 0.002 ? "none" : "";
  e.style.opacity = String(o);
};
/** A light's wash: the figure's own fill beside that ink, or a little of the ink where it has none. */
const wash = (tone: string) => {
  const own = tone.match(/^var\((--color-figure-(?:gold|accent|warm))\)$/);
  return own ? `var(${own[1]}-fill)` : `color-mix(in srgb, ${tone} 18%, var(--color-answer))`;
};

export class SetsView {
  readonly g: SVGElement;
  layout!: SetsLayout;
  scale = 1;
  private box!: SVGElement;
  private areas = new Map<number, { tint: SVGElement; light: SVGElement }>();
  private rings: SVGElement[] = [];
  private names: HTMLElement[] = [];
  private members = new Map<string, HTMLElement>();
  private spots = new Map<number, HTMLElement>();
  private tally: { region?: number; el: HTMLElement; number: HTMLElement; x: number; w: number; row: number }[] = [];
  constructor(readonly p: SetsPart, readonly model: SetsModel, private host: SetsHost) {
    for (const n of p.later ?? []) if (n !== "counts" && !model.sets.includes(n) && !model.members.includes(n)) throw new Error(`sets ${p.id}: "later" names "${n}", which is not a set, a member or "counts".`);
    for (const n of Object.keys(p.names ?? {})) if (!model.sets.includes(n)) throw new Error(`sets ${p.id}: "names" names "${n}", which is not one of the sets.`);
    this.g = this.el("g", "film-sets", host.layer);
  }
  /** The label elements, for the checks that look at everything a part draws. */
  get html() { return [...this.names, ...this.members.values(), ...this.spots.values(), ...this.tally.map((c) => c.el)]; }
  private el(tag: string, cls: string, parent: Element) {
    const e = document.createElementNS(SVG, tag) as SVGElement;
    e.setAttribute("class", cls);
    parent.appendChild(e);
    return e;
  }
  private div(cls: string, html: string, type?: number, width?: number) {
    const e = document.createElement("div");
    e.className = cls;
    e.innerHTML = html;
    if (type) e.style.fontSize = `${type}px`;
    if (width) e.style.width = `${f2(width)}px`;
    this.host.labels.appendChild(e);
    return e;
  }
  private size(e: HTMLElement) {
    const z = { w: e.offsetWidth, h: e.offsetHeight };
    e.remove();
    return z;
  }
  private name(i: number) { const s = this.model.sets[i]!; return this.p.names?.[s] ?? (s.length === 1 ? `$${s}$` : s); }
  private said(member: string) { return /^-?\d+$/.test(member) ? this.host.tex(member) : this.host.prose(member); }
  private caption(region: number) {
    const { sets } = this.model, n = sets.length, inside = sets.flatMap((_, i) => (region & (1 << i) ? [this.name(i)] : []));
    return region === 0 ? (n === 2 ? "neither" : "none") : inside.length === n ? (n === 2 ? "both" : "all") : `${inside.join(", ")} only`;
  }
  /** Lay it out in `w` by `h` pixels. What does not fit is returned, for the author. */
  arrange(scale: number, w: number, h: number): string[] {
    const { p, model } = this;
    this.scale = scale;
    const titles = [...model.sets.map((_, i) => this.name(i)), ...(p.universe ? [p.universe] : [])];
    const cells = [...model.regions(), undefined], perRow = 5, cellW = w / Math.min(perRow, cells.length);
    const captions = cells.map((r) => (r === undefined ? "in all" : this.caption(r)));
    const cell = (i: number) => this.div("film-sets-cell", `<div class="film-sets-caption">${this.host.prose(captions[i]!)}</div><div class="film-sets-number">${this.host.tex("0")}</div>`, undefined, cellW - 10);
    const cellH = p.counts ? Math.max(...cells.map((_, i) => this.size(cell(i)).h)) : 0, tallRows = Math.ceil(cells.length / perRow);
    const l = (this.layout = layoutSets(model, {
      member: (type) => {
        const all = model.members.map((m) => this.size(this.div("film-sets-member", this.said(m), type)));
        return { w: Math.max(...all.map((z) => z.w)), h: Math.max(...all.map((z) => z.h)) };
      },
      names: titles.map((n, i) => this.size(this.div(`film-sets-name${i >= model.sets.length ? " box" : ""}`, this.host.prose(n)))),
      tally: cellH && cellH * tallRows + 8 * (tallRows - 1),
    }, w, h));

    this.box = this.el("path", "film-sets-box", this.g);
    for (const region of model.regions()) this.areas.set(region, { tint: this.el("path", "film-sets-area", this.g), light: this.el("path", "film-sets-area film-em", this.g) });
    this.rings = model.sets.map((s, i) => { const e = this.el("path", "film-sets-ring", this.g); e.dataset.set = s; e.style.stroke = SET_INKS[i]!; return e; });
    this.names = titles.map((n, i) => {
      const e = this.div(`film-sets-name${i >= model.sets.length ? " box" : ""}`, this.host.prose(n));
      if (i < model.sets.length) e.style.color = SET_INKS[i]!;
      return e;
    });
    for (const m of model.members) {
      const e = this.div("film-sets-member", this.said(m), l.type, l.chip.w);
      e.dataset.member = m;
      e.style.height = `${l.chip.h}px`;
      this.members.set(m, e);
    }
    if (model.counted) for (const r of model.regions()) this.spots.set(r, this.div("film-sets-spot", this.host.tex("0")));
    if (p.counts) cells.forEach((region, i) => {
      const e = cell(i);
      e.style.height = `${cellH}px`;
      if (region !== undefined) e.dataset.region = model.regionName(region);
      const row = Math.floor(i / perRow), inRow = Math.min(perRow, cells.length - row * perRow);
      this.tally.push({ region, el: e, number: e.querySelector<HTMLElement>(".film-sets-number")!, x: (w - inRow * cellW) / 2 + (i % perRow) * cellW + 5, w: cellW - 10, row: l.tally.y + row * (cellH + 8) });
    });
    const out: string[] = [];
    if (l.crowded !== undefined) out.push(`sets ${p.id}: ${model.room.get(l.crowded)} members do not fit in ${model.regionName(l.crowded)}, even at the smallest type a phone can show (${SETS_TYPE.min} px). Use fewer members or shorter words${p.counts ? ", or leave out \"counts\"" : ""}.`);
    if (l.names[0]!.w + l.names[1]!.w > w - 60) out.push(`sets ${p.id}: the two names do not fit side by side. Shorten them.`);
    return out;
  }
  unseen(look: (t: number) => Chain): string[] {
    return [...new Set(this.model.sends.filter((s) => this.look(s.member, look(s.t0 + s.dur)).o < 0.3).map((s) => `sets ${this.p.id}: "${s.member}" is sent while it is hidden. Show ${this.p.id}.${s.member} first.`))];
  }
  /** Something named: it comes with the part, unless it comes `later`. */
  private look(name: string, chain: Chain): Look {
    const { p } = this, own = `${p.id}.${name}`;
    return p.later?.includes(name) ? chain([own], false) : chain([p.id, own], !!p.start);
  }
  /** Every name that covers a region. */
  private namesOf(region: number) {
    const { model } = this, s = model.sets;
    const names = ["union", "both", "all", "neither", "none", ...s, ...s.map((x) => `not.${x}`), model.regionName(region)];
    if (s.length === 3) for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) names.push(`not.${s[i]}.${s[j]}`);
    return [...new Set(names)].filter((n) => model.regionsOf(n).includes(region)).map((n) => `${this.p.id}.${n}`);
  }

  draw(t: number, at: [number, number], zoom: number, own: number, chain: Chain) {
    const { p, model, layout: l } = this;
    const X = (x: number) => at[0] + x * zoom, Y = (y: number) => at[1] + y * zoom;
    const put = (e: HTMLElement, x: number, y: number, o: number) => {
      show(e, o);
      if (o >= 0.002) e.style.transform = `translate(${f2(X(x))}px, ${f2(Y(y))}px) scale(${zoom.toFixed(4)})`;
    };
    const number = (e: HTMLElement, n: number) => { if (e.dataset.n !== String(n)) { e.dataset.n = String(n); e.innerHTML = this.host.tex(String(n)); } };
    const frame = chain([p.id], !!p.start), o = frame.o * own, circles = circlesAt(model, l, t);
    show(this.g, o > 0.002 ? 1 : 0);
    show(this.box, o);
    this.box.setAttribute("d", `M${f2(X(0))} ${f2(Y(0))}h${f2(l.box.w * zoom)}v${f2(l.box.h * zoom)}h${f2(-l.box.w * zoom)}Z`);
    const lit = new Map<number, Look>();
    for (const [region, a] of this.areas) {
      // whichever name of the region is brightest lights it
      const light = this.namesOf(region).map((n) => chain([n], false)).reduce((x, y) => (y.em > x.em ? y : x));
      lit.set(region, light);
      const tint = this.host.tint(`${p.id}.region.${region}`, t), em = clamp(light.em), shape = regionLoops(circles, region, l.box);
      const seen = model.sets.every((s, i) => !(region & (1 << i)) || this.look(s, chain).o > 0.5) ? o : 0;
      const d = shape.map((loop) => "M" + loop.map((q) => `${f2(X(q[0]))} ${f2(Y(q[1]))}`).join("L") + "Z").join("");
      for (const [e, fill, on] of [[a.tint, tint.fill, seen], [a.light, wash(light.tone("var(--color-figure-gold)")), seen * em]] as const) {
        const paint = fill !== "transparent" && on > 0.002;
        show(e, paint ? on : 0);
        if (paint) { e.setAttribute("d", d); e.style.fill = fill; }
      }
    }
    circles.forEach((c, i) => {
      const st = this.look(model.sets[i]!, chain), mine = chain([`${p.id}.${model.sets[i]}`], false).em, ring = this.rings[i]!;
      show(ring, st.o * own);
      ring.setAttribute("d", `M${f2(X(c.x - c.r))} ${f2(Y(c.y))}a${f2(c.r * zoom)} ${f2(c.r * zoom)} 0 1 0 ${f2(2 * c.r * zoom)} 0a${f2(c.r * zoom)} ${f2(c.r * zoom)} 0 1 0 ${f2(-2 * c.r * zoom)} 0Z`);
      ring.style.strokeWidth = f2(6 + 5 * clamp(mine));
      put(this.names[i]!, l.names[i]!.x, l.names[i]!.y, st.o * own);
    });
    if (this.names.length > model.sets.length) { const i = model.sets.length; put(this.names[i]!, l.names[i]!.x, l.names[i]!.y, o); }
    for (const [m, e] of this.members) {
      const st = this.look(m, chain), q = memberAt(model, l, m, t), em = clamp(st.em);
      put(e, q.at[0] - l.chip.w / 2, q.at[1] - l.chip.h / 2, st.o * own);
      if (st.o * own < 0.002) continue;
      const tone = st.tone("var(--color-border)");
      e.style.zIndex = q.flying ? "2" : "1";
      e.style.background = em > 0.02 ? `color-mix(in srgb, ${wash(tone)} ${Math.round(100 * em)}%, var(--color-answer))` : "";
      e.style.boxShadow = `inset 0 0 0 ${f2(2 + 3 * em)}px color-mix(in srgb, ${tone} ${Math.round(100 * em)}%, var(--color-border))`;
    }
    for (const [region, e] of this.spots) {
      const n = model.countAt(region, t), spot = countSpot(circles, region, l.box);
      number(e, n);
      // a sliver too thin for its number leaves it to the counts under the box
      const fits = spot ? clamp((spot.w - e.offsetWidth - 14) / 24) : 0;
      if (!spot) { show(e, 0); continue; }
      e.style.color = this.host.tint(`${p.id}.region.${region}`, t).ink;
      put(e, spot.at[0] - e.offsetWidth / 2, spot.at[1] - e.offsetHeight / 2, fits * o * (region ? Math.min(...model.sets.map((s, i) => (region & (1 << i) ? this.look(s, chain).o : 1))) : 1));
    }
    const counts = this.look("counts", chain);
    for (const c of this.tally) {
      number(c.number, c.region === undefined ? model.total : model.countAt(c.region, t));
      const light = c.region === undefined ? counts : lit.get(c.region)!, em = clamp(Math.max(light.em, counts.em));
      put(c.el, c.x, c.row, counts.o * own);
      const tint = c.region === undefined ? { fill: "transparent", ink: "" } : this.host.tint(`${p.id}.region.${c.region}`, t);
      c.el.style.background = em > 0.02 ? `color-mix(in srgb, ${wash(light.tone("var(--color-figure-gold)"))} ${Math.round(100 * em)}%, ${tint.fill})` : tint.fill === "transparent" ? "" : tint.fill;
      c.el.style.color = tint.ink;
    }
  }
}
