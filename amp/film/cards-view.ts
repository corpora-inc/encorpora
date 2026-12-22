/**
 * Cards on the page: their elements, built once, and their state at time t.
 * cards.ts has the plan and the layout; this file measures the text, then draws.
 * A card is one element, paper and words together, so a card in flight covers
 * what it passes over.
 */
import type { Part } from "./schema";
import { CARD_TYPE, cardRect, CardsModel, layoutCards, type CardsLayout, type Rect, type TextFit } from "./cards";

export type CardsPart = Extract<Part, { cards: unknown }>;
/** What the stage lends: its prose and the layers to draw in. */
export type CardsHost = { prose: (s: string) => string; layer: SVGElement; labels: HTMLElement; struck: number };
type Chain = (ids: string[], start: boolean) => { o: number; em: number; tone: (own: string) => string };

const SVG = "http://www.w3.org/2000/svg";
const f2 = (n: number) => n.toFixed(2);
const clamp = (u: number) => Math.max(0, Math.min(1, u));
const show = (e: SVGElement | HTMLElement, o: number) => {
  e.style.display = o < 0.002 ? "none" : "";
  e.style.opacity = String(o);
};
const box = (r: Rect, q: number) => `M${f2(r.x + q)} ${f2(r.y)}h${f2(r.w - 2 * q)}q${q} 0 ${q} ${q}v${f2(r.h - 2 * q)}q0 ${q} ${-q} ${q}h${f2(2 * q - r.w)}q${-q} 0 ${-q} ${-q}v${f2(2 * q - r.h)}q0 ${-q} ${q} ${-q}Z`;

/** A light's wash: the figure's own fill beside that ink, or a little of the ink where it has none. */
const wash = (tone: string) => {
  const own = tone.match(/^var\((--color-figure-(?:gold|accent|warm))\)$/);
  return own ? `var(${own[1]}-fill)` : `color-mix(in srgb, ${tone} 18%, var(--color-answer))`;
};

export class CardsView {
  readonly g: SVGElement;
  layout!: CardsLayout;
  /** Pixels per figure unit when the layout was made, and the layout's corner on the card then. */
  scale = 1;
  private cards = new Map<string, { el: HTMLElement; words: HTMLElement; cross: SVGElement; rows: number }>();
  private slots = new Map<string, SVGElement>();
  private rows: { row: number; el: HTMLElement; rect: Rect }[] = [];
  private heads: { el: HTMLElement; rect: Rect }[] = [];
  constructor(readonly p: CardsPart, readonly model: CardsModel, private host: CardsHost) {
    if (p.heads && p.heads.length !== (model.prompts || model.reasons ? 2 : 1)) throw new Error(`cards ${p.id}: "heads" names each column over the slots: ${model.prompts || model.reasons ? "two" : "one"} here, not ${p.heads.length}.`);
    for (const c of p.later ?? []) model.card(`${p.id}.${c}`, "later");
    this.g = document.createElementNS(SVG, "g");
    this.g.setAttribute("class", "film-cards");
    host.layer.appendChild(this.g);
  }
  /** The card elements, for the checks that look at everything a part draws. */
  get html() { return [...[...this.cards.values()].map((c) => c.el), ...this.rows.map((r) => r.el), ...this.heads.map((h) => h.el)]; }

  private element(cls: string, html: string, type: number, width?: number) {
    const e = document.createElement("div");
    e.className = cls;
    e.innerHTML = html;
    e.style.fontSize = `${type}px`;
    if (width !== undefined) e.style.width = `${width.toFixed(1)}px`;
    this.host.labels.appendChild(e);
    // a formula too long for one line breaks after a relation or an operation, as in a book
    for (const m of e.querySelectorAll<HTMLElement>(".film-nowrap")) if (m.offsetWidth > (m.closest<HTMLElement>(".film-card-words") ?? e).clientWidth) m.classList.add("breaks");
    return e;
  }
  private cardHtml(id: string) {
    const c = this.p.cards[id]!, spec = typeof c === "string" ? { text: c } : c;
    return `${"tag" in spec && spec.tag ? `<span class="film-card-tag">${this.host.prose(spec.tag)}</span>` : ""}<div class="film-card-words"><span>${this.host.prose(spec.text)}</span></div>`;
  }
  /** Each row of a card's words: its ends, and the height of a line through it. */
  private rowsOf(words: HTMLElement, type: number) {
    const range = document.createRange(), home = words.getBoundingClientRect(), k = home.width / (words.offsetWidth || 1) || 1;
    range.selectNodeContents(words);
    const rows: { l: number; r: number; y: number }[] = [], tall = 1.3 * type;
    for (const b of range.getClientRects()) {
      if (b.width < 0.5) continue;
      const row = Math.max(0, Math.floor(((b.top + b.bottom) / 2 - home.top) / k / tall)), l = (b.left - home.left) / k, r = (b.right - home.left) / k;
      const at = (rows[row] ??= { l, r, y: (row + 0.54) * tall });
      at.l = Math.min(at.l, l); at.r = Math.max(at.r, r);
    }
    return rows.filter(Boolean);
  }
  private measured = new Map<string, TextFit>();
  private measure(cls: string, html: string, width: number, type: number) {
    const key = `${cls} ${type} ${width.toFixed(1)} ${html}`;
    let z = this.measured.get(key);
    if (!z) {
      const e = this.element(cls, html, type, width);
      const words = e.querySelector<HTMLElement>(".film-card-words") ?? e;
      z = { h: Math.ceil(e.offsetHeight), broke: !!e.querySelector(".breaks"), over: words.scrollWidth > words.clientWidth + 1 };
      e.remove();
      this.measured.set(key, z);
    }
    return z;
  }
  /** Lay the cards out in `w` by `h` pixels. What does not fit is returned, for the author. */
  arrange(scale: number, w: number, h: number): string[] {
    const { p, model } = this;
    this.scale = scale;
    const l = (this.layout = layoutCards(model, {
      card: (id, width, type) => this.measure("film-card", this.cardHtml(id), width, type),
      prompt: (row, width, type) => this.measure("film-card-prompt", this.host.prose(model.prompts![row]!), width, type),
      heads: (type) => (p.heads ? this.measure("film-card-head", this.host.prose(p.heads.join(" ")), w, type).h : 0),
    }, w, h));
    this.build();
    if (l.fits) return [];
    return [l.over
      ? `cards ${p.id}: a word or a formula is wider than its card (${Math.round(l.width)} px) even at the smallest type. Shorten it.`
      : `cards ${p.id}: at the smallest type a phone can show (${CARD_TYPE.min} px) the cards need ${Math.round(l.h)} px of height and have ${Math.round(h)}. Use fewer or shorter cards${model.list ? "" : ", or leave out \"slots\" and put a list in order in place"}.`];
  }
  private build() {
    const { p, model, layout: l } = this;
    for (const [place] of l.places) {
      const e = document.createElementNS(SVG, "path");
      e.setAttribute("class", "film-card-slot");
      e.dataset.place = place;
      this.g.appendChild(e);
      this.slots.set(place, e);
    }
    const set = (e: HTMLElement, r: Rect) => { e.style.height = `${f2(r.h)}px`; return { el: e, rect: r }; };
    l.numbers.forEach((r, i) => this.rows.push({ row: i + 1, ...set(this.element("film-card-number", String(i + 1), l.type, r.w), r) }));
    l.prompts.forEach((r, i) => this.rows.push({ row: i + 1, ...set(this.element("film-card-prompt", this.host.prose(model.prompts![i]!), l.type, r.w), r) }));
    l.heads.forEach((r, i) => this.heads.push(set(this.element("film-card-head", this.host.prose(p.heads![i]!), l.type, r.w), r)));
    for (const id of model.ids) {
      const el = this.element("film-card", this.cardHtml(id), l.type, l.width), h = l.heights.get(id)!;
      el.dataset.card = id;
      el.style.height = `${f2(h)}px`;
      // struck: a line through each row of the words, so they can still be read
      const cross = document.createElementNS(SVG, "svg") as SVGElement;
      cross.setAttribute("class", "film-card-cross");
      cross.setAttribute("aria-hidden", "true");
      const words = el.querySelector<HTMLElement>(".film-card-words")!, rows = this.rowsOf(words, l.type), past = l.type * 0.14;
      cross.style.cssText = `left:${words.offsetLeft}px;top:${words.offsetTop}px;width:${words.offsetWidth}px;height:${words.offsetHeight}px`;
      for (const r of rows) {
        const s = document.createElementNS(SVG, "path");
        s.setAttribute("d", `M${f2(r.l - past)} ${f2(r.y)}H${f2(r.r + past)}`);
        s.setAttribute("pathLength", "1");
        s.setAttribute("stroke-dasharray", "1 2");
        s.setAttribute("stroke-width", f2(l.type * 0.085));
        cross.appendChild(s);
      }
      el.appendChild(cross);
      this.cards.set(id, { el, words, cross, rows: rows.length });
    }
  }

  /** Cards that are sent, swapped or struck while nobody can see them. */
  unseen(look: (t: number) => Chain): string[] {
    const { model, p } = this, out = new Set<string>();
    for (const m of [...model.moves, ...model.strikes])
      if (this.cardLook(m.card, look(m.t0 + m.dur)).o < 0.5) out.add(`cards ${p.id}: "${m.card}" is moved or struck while it is hidden. Show ${p.id}.${m.card} first.`);
    return [...out];
  }
  private cardLook(id: string, chain: Chain) {
    const { p } = this;
    const whole = chain([p.id], !!p.start), own = `${p.id}.${id}`;
    // a card that comes later waits for its own word; any other comes with the part, or alone
    if (p.later?.includes(id)) { const st = chain([own], false); return { ...(whole.em > st.em ? whole : st), o: st.o }; }
    return chain([p.id, own], !!p.start);
  }
  /** Everything at time t. `at` is the layout's corner on the card and `zoom` how far the view has pushed in since. */
  draw(t: number, at: [number, number], zoom: number, own: number, chain: Chain) {
    const { p, model, layout: l } = this, start = !!p.start;
    const X = (x: number) => at[0] + x * zoom, Y = (y: number) => at[1] + y * zoom;
    const put = (e: HTMLElement, x: number, y: number, o: number) => {
      show(e, o);
      if (o >= 0.002) e.style.transform = `translate(${f2(X(x))}px, ${f2(Y(y))}px) scale(${zoom.toFixed(4)})`;
    };
    const frame = chain([p.id, `${p.id}.slots`], start);
    let any = 0;
    for (const [place, e] of this.slots) {
      const r = l.places.get(place)!, st = chain([`${p.id}.${place}`], false), o = Math.max(frame.o, st.o) * own, em = clamp(Math.max(st.em, frame.em));
      any = Math.max(any, o);
      show(e, o);
      // just inside the card that will lie on it, which hides it
      e.setAttribute("d", box({ x: X(r.x) + 3, y: Y(r.y) + 3, w: r.w * zoom - 6, h: r.h * zoom - 6 }, 15 * zoom));
      const tone = (st.em >= frame.em ? st : frame).tone("var(--color-figure-axis)");
      e.style.stroke = em > 0.02 ? `color-mix(in srgb, ${tone} ${Math.round(100 * em)}%, var(--color-figure-axis))` : "";
      e.style.strokeWidth = f2(2.5 + 3 * em);
      e.style.fill = em > 0.02 ? `color-mix(in srgb, ${wash(tone)} ${Math.round(100 * em)}%, transparent)` : "";
    }
    this.g.style.display = any < 0.002 ? "none" : "";
    for (const r of this.rows) put(r.el, r.rect.x, r.rect.y, Math.max(frame.o, chain([`${p.id}.slot.${r.row}`], false).o) * own);
    for (const h of this.heads) put(h.el, h.rect.x, h.rect.y, frame.o * own);
    for (const [id, c] of this.cards) {
      const mine = this.cardLook(id, chain), o = mine.o * own;
      // a lit place lights the card in it
      const there = chain([`${p.id}.slots`, `${p.id}.${model.placeAt(id, t)}`], false), st = there.em > mine.em ? there : mine;
      const q = model.at(id, t, (card, place) => cardRect(l, card, place));
      put(c.el, q.x, q.y, o);
      if (o < 0.002) continue;
      const em = clamp(st.em), struck = model.struckAt(id, t), tone = st.tone("var(--color-border)");
      // the one that set off last passes over the others
      c.el.style.zIndex = q.lift > 0 ? String(2 + model.moves.findIndex((m) => m.card === id && m.t0 === q.since)) : "1";
      c.el.style.boxShadow = `inset 0 0 0 ${f2(2 + 4 * em)}px color-mix(in srgb, ${tone} ${Math.round(100 * em)}%, var(--color-border)), 0 ${f2(2 + 14 * q.lift)}px ${f2(5 + 30 * q.lift)}px var(--color-shadow)`;
      c.el.style.background = em > 0.02 ? `color-mix(in srgb, ${wash(tone)} ${Math.round(100 * em)}%, var(--color-answer))` : "";
      c.words.style.opacity = String(1 - (1 - this.host.struck) * struck);
      c.cross.style.visibility = struck > 0 ? "visible" : "hidden";
      // one row after another, as a hand would
      [...c.cross.children].forEach((e, k) => {
        const u = clamp(struck * c.rows - k);
        (e as SVGElement).setAttribute("stroke-dashoffset", (1 - u).toFixed(4));
        (e as SVGElement).style.visibility = u > 0 ? "inherit" : "hidden";
      });
    }
  }
}
