/**
 * Dots joined by links: a road map, a tree of questions, inputs matched to
 * outputs. The author names the dots and the links; the kit finds the places,
 * bends a link that would run through a dot or lie on its twin, and finds room
 * for every weight.
 *
 * What a graph lesson is about is what has been decided, so a decision lasts:
 * a taken link stays thick, a skipped one stays faded, a tint stays, and a
 * walk leaves its trail. All of it is a pure function of time, so any frame can
 * be drawn alone. Places are in the figure's units (y up); routes and weights
 * are planned in stage pixels (y down), where dots and type have their size.
 */
import { ring } from "../src/math/discrete-visual";

export type Pt = [number, number];
type Pair = [string, string] | [string, string, number | string];
export type NetLinkSpec = "ring" | "hub" | "all" | Pair | { link: Pair; id?: string; bend?: number };
export type NetPart = {
  id: string;
  network: "tree" | string[] | string[][] | Record<string, Pt>;
  layout?: "ring" | "tree";
  hub?: string;
  branches?: number[];
  more?: Record<string, number>;
  choices?: string[];
  links?: NetLinkSpec[];
  arrows?: boolean;
  at?: string;
  w?: number;
  h?: number;
  names?: Record<string, string>;
  heads?: string[];
  regions?: Record<string, string[]>;
  later?: string[];
  start?: boolean;
};
export type NetDot = { name: string; at: Pt; level?: number; column?: number; tex?: string; text: string };
export type NetLink = { id: string; from: string; to: string; weight?: string; bend?: number };

export const MAX_DOTS = 32, MAX_LINKS = 45;
const RESERVED = new Set(["dots", "links", "weights", "walk", "from", "to", "level", "w"]);
const clamp = (u: number) => Math.max(0, Math.min(1, u));
const smooth = (u: number) => { u = clamp(u); return Math.min(1, u * u * u * (u * (u * 6 - 15) + 10)); };
/** `AB` for two one-letter names, `20-27` otherwise. */
export const linkName = (a: string, b: string) => (/^[A-Za-z]$/.test(a) && /^[A-Za-z]$/.test(b) ? a + b : `${a}-${b}`);

/** Leaves evenly spaced in order, each parent over the middle of its children, one row per level. */
function treePlaces(root: string, kids: Map<string, string[]>, w: number, h: number) {
  const x = new Map<string, number>(), level = new Map<string, number>();
  let leaves = 0;
  const visit = (n: string, d: number): number => {
    level.set(n, d);
    const xs = (kids.get(n) ?? []).map((k) => visit(k, d + 1));
    const at = xs.length ? (xs[0]! + xs[xs.length - 1]!) / 2 : leaves++;
    x.set(n, at);
    return at;
  };
  visit(root, 0);
  const deep = Math.max(1, ...level.values());
  return new Map([...x].map(([n, v]) => [n, { at: [leaves > 1 ? (v / (leaves - 1) - 0.5) * w : 0, h / 2 - (level.get(n)! / deep) * h] as Pt, level: level.get(n)! }]));
}

/** The dots in their places (about the network's own centre) and the links by name. Throws what an author can act on. */
export function buildNetwork(p: NetPart): { dots: NetDot[]; links: NetLink[]; later: Set<string> } {
  const fail = (m: string): never => { throw new Error(`network ${p.id}: ${m}`); };
  const w = p.w ?? 12, h = p.h ?? 11;
  const later = new Set<string>();
  const dots: NetDot[] = [], links: NetLink[] = [];
  const byName = new Map<string, NetDot>();
  const addDot = (name: string, at: Pt, more: Partial<NetDot> = {}) => {
    if (RESERVED.has(name)) fail(`a dot cannot be named "${name}"; that word names a group of its parts.`);
    if (byName.has(name)) fail(`two dots are named "${name}".`);
    const d = { name, at, text: name, ...more, ...(p.names?.[name] !== undefined && { tex: p.names[name] }) };
    dots.push(d); byName.set(name, d);
  };
  const addLink = (pair: Pair, id?: string, bend?: number) => {
    const [from, to, weight] = pair;
    for (const n of [from, to]) if (!byName.has(n)) fail(`a link names "${n}", which is not one of its dots (${[...byName.keys()].join(", ")}).`);
    if (from === to) fail(`the link ${from} to ${to} joins a dot to itself. A link joins two different dots.`);
    const name = id ?? linkName(from, to);
    if (RESERVED.has(name)) fail(`a link cannot be named "${name}"; that word names a group of its parts.`);
    if (links.some((l) => l.id === name || (!p.arrows && !id && linkName(l.to, l.from) === name && l.id === linkName(l.from, l.to))))
      fail(`there are two links named "${name}". Give the second its own name: { "id": "hill", "link": ["${from}", "${to}"] }.`);
    links.push({ id: name, from, to, ...(weight !== undefined && { weight: String(weight) }), ...(bend !== undefined && { bend }) });
  };
  const tooMany = (n: number, what: string, max: number) => {
    if (n > max) fail(`${n} ${what} are too many to read; a network shows at most ${max}. Draw a small case first, then count the large one on the board.`);
  };

  const only = (field: "branches" | "more" | "choices" | "hub" | "heads" | "layout", ok: boolean, where: string) => {
    if (p[field] !== undefined && !ok) fail(`"${field}" belongs to ${where}.`);
  };
  const columns = Array.isArray(p.network) && Array.isArray(p.network[0]);
  const flat = Array.isArray(p.network) && !columns;
  only("branches", p.network === "tree", '"network": "tree"');
  only("more", p.network === "tree", '"network": "tree"');
  only("choices", p.network === "tree", '"network": "tree"');
  only("heads", columns, "a network in columns");
  only("layout", flat, "a plain list of dot names");
  only("hub", flat && p.layout !== "tree", "a ring");

  if (p.network === "tree") {
    if (!p.branches?.length) fail('a "tree" needs "branches", how many each level splits into: [2, 2, 2].');
    if (p.links?.length) fail('a "tree" makes its own links. To list them yourself, use a list of names with "layout": "tree".');
    const kids = new Map<string, string[]>(), all: string[] = ["root"];
    const split = (n: string, k: number) => {
      const own = Array.from({ length: k }, (_, i) => (n === "root" ? "" : n) + String(i + 1));
      kids.set(n, own); all.push(...own);
      tooMany(all.length, "dots", MAX_DOTS);
      return own;
    };
    let row = ["root"];
    for (const k of p.branches!) row = row.flatMap((n) => split(n, k));
    for (const [n, k] of Object.entries(p.more ?? {})) {
      if (!all.includes(n)) fail(`"more" names "${n}", which is not in the tree. The leaves are ${row.join(", ")}.`);
      if (kids.has(n)) fail(`"more" splits "${n}", which already has branches. Split a leaf: ${row.join(", ")}.`);
      for (const x of split(n, k)) later.add(x);
    }
    const places = treePlaces("root", kids, w, h);
    for (const n of all) addDot(n, places.get(n)!.at, { level: places.get(n)!.level, text: "" });
    for (const [n, own] of kids) own.forEach((x, i) => addLink(p.choices?.[i] !== undefined ? [n, x, p.choices[i]!] : [n, x]));
  } else if (columns) {
    const cols = p.network as string[][];
    tooMany(cols.flat().length, "dots", MAX_DOTS);
    if (p.heads && p.heads.length !== cols.length) fail(`${p.heads.length} heads for ${cols.length} columns.`);
    const rows = Math.max(...cols.map((c) => c.length)), gap = rows > 1 ? h / (rows - 1) : 0;
    cols.forEach((c, i) => c.forEach((n, k) => addDot(n, [(i / (cols.length - 1) - 0.5) * w, ((c.length - 1) / 2 - k) * gap], { column: i })));
  } else if (flat) {
    const names = p.network as string[];
    tooMany(names.length + (p.hub ? 1 : 0), "dots", MAX_DOTS);
    if (p.layout === "tree") for (const n of names) addDot(n, [0, 0]);
    else {
      ring(names.length, 1).forEach(([x, y], i) => addDot(names[i]!, [(x * w) / 2, (y * h) / 2]));
      if (p.hub) addDot(p.hub, [0, 0]);
    }
  } else {
    const placed = Object.entries(p.network as Record<string, Pt>);
    if (placed.length < 2) fail("give at least two dots.");
    tooMany(placed.length, "dots", MAX_DOTS);
    if (p.w !== undefined || p.h !== undefined) fail('"w" and "h" size a layout the kit makes; placed dots keep their own places.');
    for (const [n, at] of placed) addDot(n, at);
  }

  for (const l of p.links ?? []) {
    if (l === "ring") {
      if (!flat || p.layout === "tree") fail('"ring" links belong to a ring, a plain list of dot names.');
      const names = p.network as string[];
      names.forEach((n, i) => { if (names.length > 2 || i === 0) addLink([n, names[(i + 1) % names.length]!]); });
    } else if (l === "hub") {
      if (!p.hub) fail('"hub" links need a "hub", the dot in the middle of the ring.');
      for (const n of p.network as string[]) addLink([p.hub!, n]);
    } else if (l === "all") {
      // counted before they are made: a large case is an error, not a slow page
      const cols = columns ? (p.network as string[][]) : [];
      const own = dots.filter((d) => d.name !== p.hub);
      tooMany(columns ? cols.slice(1).reduce((n, c, i) => n + c.length * cols[i]!.length, 0) : (own.length * (own.length - 1)) / 2, "links", MAX_LINKS);
      if (columns) cols.slice(1).forEach((c, i) => cols[i]!.forEach((a) => c.forEach((b) => addLink([a, b]))));
      else own.forEach((a, i) => own.slice(i + 1).forEach((b) => addLink([a.name, b.name])));
    } else if (Array.isArray(l)) addLink(l);
    else addLink(l.link, l.id, l.bend);
  }
  tooMany(links.length, "links", MAX_LINKS);

  if (flat && p.layout === "tree") {
    const root = (p.network as string[])[0]!, kids = new Map<string, string[]>(), seen = new Set([root]);
    for (let queue = [root]; queue.length; ) {
      const n = queue.shift()!;
      for (const l of links) {
        const k = l.from === n ? l.to : !p.arrows && l.to === n ? l.from : undefined;
        if (k === undefined || k === root || kids.get(k)?.includes(n)) continue;
        if (seen.has(k)) fail(`a tree has one way to reach each dot, but "${k}" can be reached twice. Remove a link, or use a ring or placed dots.`);
        seen.add(k); kids.set(n, [...(kids.get(n) ?? []), k]); queue.push(k);
      }
    }
    const lost = (p.network as string[]).filter((n) => !seen.has(n));
    if (lost.length) fail(`no links lead from the root "${root}" to ${lost.join(", ")}. The first name in a tree is its root.`);
    const places = treePlaces(root, kids, w, h);
    for (const d of dots) { const q = places.get(d.name)!; d.at = q.at; d.level = q.level; }
  }
  for (const l of links) if (byName.has(l.id)) fail(`"${l.id}" names both a dot and a link. Give the link its own "id".`);
  for (const n of Object.keys(p.names ?? {})) if (!byName.has(n)) fail(`"names" has "${n}", which is not one of its dots.`);
  for (const [r, own] of Object.entries(p.regions ?? {})) {
    if (byName.has(r) || links.some((l) => l.id === r) || RESERVED.has(r)) fail(`the region "${r}" needs a name of its own.`);
    if (own.length < 3) fail(`the region "${r}" needs at least three dots around it.`);
    for (const n of own) if (!byName.has(n)) fail(`the region "${r}" names "${n}", which is not one of its dots.`);
  }
  for (const n of p.later ?? []) {
    const l = findLink(links, n, !!p.arrows);
    if (l) later.add(l.id);
    else if (byName.has(n)) later.add(n);
    else fail(`"later" names "${n}", which is not one of its dots or links.`);
  }
  for (const l of links) if (later.has(l.from) || later.has(l.to)) later.add(l.id);
  return { dots, links, later };
}
/** A link by its name, or, without arrows, by its name read the other way. */
function findLink(links: NetLink[], name: string, arrows: boolean) {
  return links.find((l) => l.id === name) ?? (arrows ? undefined : links.find((l) => l.id === linkName(l.from, l.to) && linkName(l.to, l.from) === name));
}

// ------------------------------------------------------------------ what has happened by time t
type Ev = { kind: "show" | "hide" | "draw" | "highlight"; t0: number; dur: number; end: number; own: boolean; /** A link drawn from its other end. */ back?: boolean; /** A light's colour, instead of gold. */ ink?: string };
type Decision = { kind: "take" | "skip"; t0: number; dur: number; ink: string; back: boolean };
type Tint = { t0: number; dur: number; fill: string };
type Leg = { link: string; back: boolean };
type Walk = { t0: number; dur: number; lead: number; stops: string[]; legs: Leg[]; ink: string; keep: boolean; goesOn: boolean };
export type Trail = { link: string; back: boolean; u: number; o: number; ink: string };
/** The marker: on `link` at fraction `u` of the way (from its other end when `back`), or resting on `dot`. */
export type Marker = { dot?: string; link?: string; back?: boolean; u: number; o: number; ink: string };
export type LinkLook = { o: number; drawn: number; /** Drawn from its `to` end. */ back: boolean; em: number; skip: number; takes: { ink: string; u: number; o: number; back: boolean }[]; /** Arrowhead size at the `from` end and at the `to` end, 0 to 1. */ heads: [number, number] };
export type Mix = { from: string; to: string; u: number };
/** How strongly a light shows at t; the stage's own curve, so every highlight eases alike. */
export type Glow = (t0: number, end: number, t: number) => number;
export type NetAction =
  | { do: "show" | "hide" | "draw"; target: string }
  | { do: "highlight"; target: string; ink?: string }
  | { do: "take"; target: string; ink?: string }
  | { do: "skip" | "reverse"; target: string }
  | { do: "tint"; target: string; fill: string }
  | { do: "walk"; path: string[]; ink?: string; keep?: boolean };
const LEAD = 0.3, LEG = 0.75;

/** Hiding it fully puts it back to undrawn, so it can be drawn again. */
export function seenAt(events: Ev[], start: boolean, t: number): { o: number; drawn: number; back: boolean } {
  let o = start ? 1 : 0, drawn = o, back = false;
  for (const e of [...events].sort((a, b) => a.t0 - b.t0)) {
    if (t < e.t0) break;
    const u = smooth((t - e.t0) / e.dur);
    if (e.kind === "show") { if (o < 0.002 || u >= 1) drawn = 1; o += (1 - o) * u; }
    else if (e.kind === "draw") {
      if (o < 0.002) { o = 1; drawn = u; back = !!e.back; } else { o += (1 - o) * u; drawn = Math.max(drawn, u); }
    } else if (e.kind === "hide") { o *= 1 - u; if (u >= 1) { o = 0; drawn = 0; } }
  }
  return { o, drawn, back };
}

export class NetworkModel {
  dots: NetDot[];
  links: NetLink[];
  later: Set<string>;
  private seen = new Map<string, Ev[]>();
  private decisions = new Map<string, Decision[]>();
  private tints = new Map<string, Tint[]>();
  private flips = new Map<string, { t0: number; dur: number }[]>();
  walks: Walk[] = [];
  private walkEvents: Ev[] = [];
  constructor(public p: NetPart) {
    const { dots, links, later } = buildNetwork(p);
    this.dots = dots; this.links = links; this.later = later;
  }
  private fail(what: string, m: string): never { throw new Error(`${what}: ${m}`); }
  dot(name: string) { return this.dots.find((d) => d.name === name); }
  link(name: string) { return findLink(this.links, name, !!this.p.arrows); }
  /** What a target inside the network names. `own` is false for the whole network and its three broad groups. */
  resolve(target: string, what: string) {
    const out = { dots: [] as string[], links: [] as Leg[], weights: [] as string[], regions: [] as string[], walk: false, own: true };
    const link = (l: NetLink, back = false) => out.links.push({ link: l.id, back });
    if (target === "") { out.dots = this.dots.map((d) => d.name); this.links.forEach((l) => link(l)); out.walk = true; out.own = false; return out; }
    if (target === "dots") { out.dots = this.dots.map((d) => d.name); out.own = false; return out; }
    if (target === "links") { this.links.forEach((l) => link(l)); out.own = false; return out; }
    if (target === "weights") { out.weights = this.links.filter((l) => l.weight !== undefined).map((l) => l.id); out.own = false; return out; }
    if (target === "walk") { out.walk = true; return out; }
    const m = target.match(/^(from|to|level)\.(.+)$/);
    if (m?.[1] === "level") {
      out.dots = this.dots.filter((d) => String(d.level) === m[2]).map((d) => d.name);
      if (out.dots.length) return out;
    } else if (m && this.dot(m[2]!)) {
      // without arrows a link leaves both its dots
      for (const l of this.links) {
        const near = m[1] === "from" ? l.from : l.to, far = m[1] === "from" ? l.to : l.from;
        if (near === m[2]) link(l, m[1] === "to" && !this.p.arrows);
        else if (!this.p.arrows && far === m[2]) link(l, m[1] === "from");
      }
      return out;
    }
    if (this.dot(target)) { out.dots = [target]; return out; }
    if (this.p.regions?.[target]) { out.regions = [target]; return out; }
    const weight = target.endsWith(".w"), l = this.link(weight ? target.slice(0, -2) : target);
    if (l && weight && l.weight !== undefined) { out.weights = [l.id]; return out; }
    if (l && !weight) { link(l, l.id !== target); return out; }
    const id = this.p.id;
    return this.fail(`${what} "${id}.${target}"`, `this network has no such part. It has dots (${this.dots.slice(0, 8).map((d) => `${id}.${d.name}`).join(", ")}${this.dots.length > 8 ? ", ..." : ""}), links (${this.links.slice(0, 8).map((x) => `${id}.${x.id}`).join(", ")}${this.links.length > 8 ? ", ..." : ""}), a weight (${id}.<link>.w), groups (${id}.dots, ${id}.links, ${id}.weights, ${id}.from.<dot>, ${id}.to.<dot>, ${id}.level.<n> in a tree) and ${id}.walk.`);
  }
  private push<T>(map: Map<string, T[]>, key: string, v: T) { const l = map.get(key); if (l) l.push(v); else map.set(key, [v]); }
  /** Plan one action. Returns how long it takes: a walk sets its own pace. */
  apply(a: NetAction, e: { t0: number; dur: number; end: number; /** `dur` is the author's. */ set?: boolean }): number {
    const what = a.do, id = this.p.id;
    if (a.do === "walk") {
      const last = this.walks[this.walks.length - 1];
      const stops: string[] = [], legs: Leg[] = [];
      let via: string | undefined;
      for (const n of a.path) {
        if (!this.dot(n)) {
          if (!this.link(n) || via || !stops.length) this.fail(`walk ${id}`, `"${n}" is not one of its dots. A path is dots in order; name a link between two dots only to choose among several.`);
          via = n;
          continue;
        }
        if (stops.length) {
          const from = stops[stops.length - 1]!;
          const between = this.links.filter((l) => (l.from === from && l.to === n) || (l.to === from && l.from === n));
          const ok = between.filter((l) => !this.p.arrows || (this.turned(l.id, e.t0) ? l.to : l.from) === from).filter((l) => !via || this.link(via)!.id === l.id);
          if (!between.length) this.fail(`walk ${id}`, `no link joins ${from} and ${n}.`);
          if (!ok.length) this.fail(`walk ${id}`, via ? `the link "${via}" does not lead from ${from} to ${n}.` : `the arrow between ${from} and ${n} points the other way.`);
          if (ok.length > 1) this.fail(`walk ${id}`, `${ok.length} links join ${from} and ${n}. Name the one to take between them: ["${from}", "${ok[0]!.id}", "${n}"].`);
          legs.push({ link: ok[0]!.id, back: ok[0]!.to === from });
        }
        via = undefined;
        stops.push(n);
      }
      if (via || !legs.length) this.fail(`walk ${id}`, "a path needs at least two dots, and ends on one.");
      // said quickly, "B to C, and on to D": the marker hurries to arrive before it sets off again
      if (last && e.t0 < last.t0 + last.dur) {
        if (e.t0 - last.t0 < last.lead + 0.25 * last.legs.length) this.fail(`walk ${id}`, `it starts ${(e.t0 - last.t0).toFixed(1)} s after the walk to ${last.stops[last.stops.length - 1]} set off, too soon to follow. Start it on a later word, or give one longer path.`);
        last.dur = e.t0 - last.t0;
      }
      for (const g of legs) if (this.linkLook(g.link, e.t0 + 0.01, () => 0).o < 0.5) this.fail(`walk ${id}`, `the link ${g.link} is not on screen yet. Show or draw it before the walk.`);
      const goesOn = !!last && last.stops[last.stops.length - 1] === stops[0] && !this.walkEvents.some((x) => x.kind === "hide" && x.t0 >= last.t0);
      const lead = goesOn ? 0 : Math.min(LEAD, e.set ? e.dur * 0.25 : LEAD);
      const dur = e.set ? e.dur : lead + LEG * legs.length;
      this.walks.push({ t0: e.t0, dur, lead, stops, legs, ink: a.ink ?? (goesOn ? last.ink : "warm"), keep: !!a.keep, goesOn });
      return dur;
    }
    const at = this.resolve(a.target, what), full = a.target ? `${id}.${a.target}` : id;
    if (a.do === "take" || a.do === "skip" || a.do === "reverse") {
      if (!at.links.length) this.fail(`${what} "${full}"`, `only links are ${what === "take" ? "taken" : what === "skip" ? "skipped" : "reversed"}${what === "take" ? "; colour a dot with tint" : ""}.`);
      if (a.do === "reverse" && !this.p.arrows) this.fail(`reverse "${full}"`, 'its links have no direction. Give the network "arrows": true.');
      for (const { link, back } of at.links) {
        if (a.do === "reverse") { this.push(this.flips, link, { t0: e.t0, dur: e.dur }); continue; }
        // a link decided on before it was shown comes in with the decision
        this.push(this.seen, link, { kind: a.do === "take" ? "draw" : "show", t0: e.t0, dur: e.dur, end: 0, own: true, back });
        this.push(this.decisions, link, { kind: a.do, t0: e.t0, dur: e.dur, ink: (a.do === "take" && a.ink) || "accent", back });
      }
    } else if (a.do === "tint") {
      const names = a.target === "" ? [] : [...at.dots, ...at.regions];
      if (!names.length) this.fail(`tint "${full}"`, "a tint colours a dot, a group of dots or a region. To colour a link, take it with an ink.");
      for (const n of names) this.push(this.tints, n, { t0: e.t0, dur: e.dur, fill: a.fill });
    } else {
      const ev: Ev = { kind: a.do, t0: e.t0, dur: e.dur, end: e.end, own: at.own, ...(a.do === "highlight" && a.ink && a.ink !== "own" && { ink: a.ink }) };
      if (at.regions.length && a.do !== "highlight") this.fail(`${what} "${full}"`, 'a region shows when it is tinted: { "do": "tint", "target": "' + full + '", "fill": "gold-fill" }.');
      if (at.walk) this.walkEvents.push(ev);
      for (const n of at.dots) this.push(this.seen, n, ev);
      for (const l of at.links) this.push(this.seen, l.link, { ...ev, back: l.back });
      for (const l of at.weights) this.push(this.seen, `${l}.w`, ev);
      for (const r of at.regions) this.push(this.seen, r, ev);
    }
    return e.dur;
  }
  /** Something that waits for its own action ignores a broad show, never a broad hide. */
  private events(key: string, waits: boolean) {
    const all = this.seen.get(key) ?? [];
    return waits ? all.filter((e) => e.own || (e.kind !== "show" && e.kind !== "draw")) : all;
  }
  private light(key: string, t: number, glow: Glow) {
    let em = 0;
    for (const e of this.seen.get(key) ?? []) if (e.kind === "highlight" && t >= e.t0) em = Math.max(em, glow(e.t0, e.end, t));
    return em;
  }
  /** The colour a light on this asks for, while it shows; undefined is gold. */
  lightInk(key: string, t: number): string | undefined {
    const on = (key === "walk" ? this.walkEvents : this.seen.get(key) ?? []).filter((e) => e.kind === "highlight" && t >= e.t0);
    return on.sort((a, b) => a.t0 - b.t0).at(-1)?.ink;
  }
  private turned(id: string, t: number) { return (this.flips.get(id) ?? []).filter((f) => t >= f.t0).length % 2 === 1; }
  linkLook(id: string, t: number, glow: Glow): LinkLook {
    const waits = this.later.has(id);
    const { o, drawn, back } = seenAt(this.events(id, waits), !!this.p.start && !waits, t);
    let skip = 0, takes: LinkLook["takes"] = [];
    for (const d of [...(this.decisions.get(id) ?? [])].sort((a, b) => a.t0 - b.t0)) {
      if (t < d.t0) break;
      const u = smooth((t - d.t0) / d.dur);
      if (d.kind === "take") { skip *= 1 - u; takes = [...(u >= 1 ? [] : takes), { ink: d.ink, u, o: 1, back: d.back }]; }
      else { skip += (1 - skip) * u; takes = u >= 1 ? [] : takes.map((x) => ({ ...x, o: x.o * (1 - u) })); }
    }
    let heads: [number, number] = [0, 0];
    if (this.p.arrows) {
      const flips = [...(this.flips.get(id) ?? [])].sort((a, b) => a.t0 - b.t0).filter((f) => t >= f.t0);
      const u = flips.length ? clamp((t - flips[flips.length - 1]!.t0) / flips[flips.length - 1]!.dur) : 1;
      const old = 1 - smooth(2 * u), now = flips.length ? smooth(2 * u - 1) : 1;
      heads = flips.length % 2 ? [now, old] : [flips.length ? old : 0, now];
    }
    return { o, drawn, back, em: this.light(id, t, glow), skip, takes, heads };
  }
  /** A weight comes in as its link is drawn past it. `part` is how far along the link it sits. */
  weightLook(id: string, part: number, t: number, glow: Glow) {
    const link = this.linkLook(id, t, glow), own = seenAt(this.events(`${id}.w`, false), true, t);
    return { o: link.o * own.o * smooth((link.drawn - (link.back ? 1 - part : part) + 0.05) / 0.15), em: Math.max(link.em, this.light(`${id}.w`, t, glow)), skip: link.skip, take: link.takes.length ? { ink: link.takes[link.takes.length - 1]!.ink, u: link.takes.reduce((m, x) => Math.max(m, x.u * x.o), 0) } : undefined };
  }
  /** A dot shows on its own action. One that was never named comes in with the first link that reaches it. */
  dotLook(name: string, t: number, glow: Glow): { o: number; em: number; fill: Mix } {
    const waits = this.later.has(name), mine = this.events(name, waits).filter((e) => e.kind !== "highlight");
    let { o } = seenAt(mine, !!this.p.start && !waits, t);
    if (!mine.some((e) => t >= e.t0)) {
      for (const l of this.links) {
        if (o >= 1 || (l.from !== name && l.to !== name)) continue;
        const look = this.linkLook(l.id, t, glow);
        o = Math.max(o, look.o * ((l.from === name) !== look.back ? smooth(look.drawn / 0.15) : smooth((look.drawn - 0.75) / 0.25)));
      }
    }
    return { o, em: this.light(name, t, glow), fill: this.tintAt(name, "paper", t) };
  }
  /** "none" gives a dot its own paper back, and leaves a region clear. */
  regionLook(name: string, t: number, glow: Glow) { return { em: this.light(name, t, glow), fill: this.tintAt(name, "none", t) }; }
  private tintAt(name: string, rest: string, t: number): Mix {
    let mix: Mix = { from: rest, to: rest, u: 1 };
    for (const x of [...(this.tints.get(name) ?? [])].sort((a, b) => a.t0 - b.t0)) if (t >= x.t0) mix = { from: mix.to, to: x.fill === "none" ? rest : x.fill, u: smooth((t - x.t0) / x.dur) };
    return mix;
  }
  /** The marker (or two, as one leaves and the next comes in) and every link walked so far. */
  walkAt(t: number, glow: Glow): { markers: Marker[]; trails: Trail[]; em: number } {
    const markers: Marker[] = [], trails: Trail[] = [];
    this.walks.forEach((w, i) => {
      if (t < w.t0) return;
      const gone = this.walkEvents.filter((e) => e.kind === "hide" && e.t0 >= w.t0 && t >= e.t0).reduce((m, e) => Math.min(m, 1 - smooth((t - e.t0) / e.dur)), 1);
      // a fresh walk clears the trail before it, unless that one is kept
      const fresh = this.walks.slice(i + 1).find((x) => !x.goesOn);
      const cleared = fresh && t >= fresh.t0 ? 1 - smooth((t - fresh.t0) / Math.max(fresh.lead, 0.05)) : 1;
      const n = w.legs.length, k = ((t - w.t0 - w.lead) / Math.max(w.dur - w.lead, 1e-6)) * n;
      w.legs.forEach((g, j) => { const u = smooth(k - j); if (u > 0) trails.push({ ...g, u, o: gone * (w.keep ? 1 : cleared), ink: w.ink }); });
      const next = this.walks[i + 1];
      if (next?.goesOn && t >= next.t0) return;
      const o = gone * cleared * (w.goesOn ? 1 : smooth((t - w.t0) / Math.max(w.lead, 0.05)));
      if (k <= 0) markers.push({ dot: w.stops[0]!, u: 0, o, ink: w.ink });
      else if (k >= n) markers.push({ dot: w.stops[n]!, u: 0, o, ink: w.ink });
      else { const j = Math.floor(k); markers.push({ ...w.legs[j]!, u: smooth(k - j), o, ink: w.ink }); }
    });
    const lit = this.walkEvents.filter((e) => e.kind === "highlight" && t >= e.t0).reduce((m, e) => Math.max(m, glow(e.t0, e.end, t)), 0);
    return { markers: markers.filter((m) => m.o > 0.002), trails: trails.filter((x) => x.o > 0.002), em: lit };
  }
  /** Something is travelling: a walk, a link being taken, arrows turning. */
  movingAt(t: number) {
    const hit = (x: { t0: number; dur: number }) => t >= x.t0 - 0.03 && t <= x.t0 + x.dur + 0.03;
    return this.walks.some(hit) || [...this.decisions.values()].some((l) => l.some((d) => d.kind === "take" && hit(d))) || [...this.flips.values()].some((l) => l.some(hit))
      || [...this.seen.values()].some((l) => l.some((e) => e.kind === "draw" && hit(e)));
  }
}

// ------------------------------------------------------------------ routes, in stage pixels (y down)
export type Route = { pts: Pt[]; /** Distance along the route at each point. */ s: number[]; length: number };
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function route(pts: Pt[]): Route {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1]! + dist(pts[i - 1]!, pts[i]!));
  return { pts, s, length: s[s.length - 1]! };
}
/** From a to b, bowed to the left of the way by `bend` of its length (negative: to the right). */
export function curve(a: Pt, b: Pt, bend = 0, n = 48): Route {
  if (!bend) return route([a, b]);
  const c: Pt = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * 2 * bend, (a[1] + b[1]) / 2 - (b[0] - a[0]) * 2 * bend];
  return route(Array.from({ length: n + 1 }, (_, i): Pt => {
    const u = i / n, v = 1 - u;
    return [v * v * a[0] + 2 * u * v * c[0] + u * u * b[0], v * v * a[1] + 2 * u * v * c[1] + u * u * b[1]];
  }));
}
/** The point at fraction `u` of the route's length. */
export function along(r: Route, u: number): Pt {
  const d = clamp(u) * r.length;
  let i = r.s.findIndex((x) => x >= d);
  if (i <= 0) return i < 0 ? r.pts[r.pts.length - 1]! : r.pts[0]!;
  const f = (d - r.s[i - 1]!) / (r.s[i]! - r.s[i - 1]! || 1), a = r.pts[i - 1]!, b = r.pts[i]!;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}
/** The piece of a route between two fractions of its length. */
export function piece(r: Route, u0: number, u1: number): Route {
  if (u1 <= u0) { const q = along(r, u0); return route([q, q]); }
  const a = u0 * r.length, b = u1 * r.length;
  return route([along(r, u0), ...r.pts.filter((_, i) => r.s[i]! > a + 1e-6 && r.s[i]! < b - 1e-6), along(r, u1)]);
}
/** The route outside its two dots: it starts and ends `inset` from their middles, as the app draws it. */
export function outside(r: Route, inset: number): Route {
  if (r.length <= inset * 2) return piece(r, 0.5, 0.5);
  return piece(r, inset / r.length, 1 - inset / r.length);
}
export const backward = (r: Route): Route => route([...r.pts].reverse());
export const pathOf = (r: Route) => (r.length < 0.01 ? "" : r.pts.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join(""));
/** A filled arrowhead whose tip is `tip`, pointing away from `tail`. */
export function headPath(tail: Pt, tip: Pt, size: number): string {
  const L = dist(tail, tip);
  if (size < 0.5 || L < 1e-6) return "";
  const ux = (tip[0] - tail[0]) / L, uy = (tip[1] - tail[1]) / L, bx = tip[0] - ux * size, by = tip[1] - uy * size, w = size * 0.46;
  return `M${tip[0].toFixed(2)} ${tip[1].toFixed(2)}L${(bx - uy * w).toFixed(2)} ${(by + ux * w).toFixed(2)}L${(bx + uy * w).toFixed(2)} ${(by - ux * w).toFixed(2)}Z`;
}
/** Distance from a point to a route. */
export function apart(q: Pt, r: Route): number {
  let best = Infinity;
  for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1]!, b = r.pts[i]!, dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    const u = L ? clamp(((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L) : 0;
    best = Math.min(best, Math.hypot(q[0] - a[0] - dx * u, q[1] - a[1] - dy * u));
  }
  return best;
}
export const DOT_MAX = 42, DOT_MIN = 13;
/** One radius for every dot: as large as the closest pair allows. */
export function dotRadius(places: Pt[]): number {
  let near = Infinity;
  for (let i = 0; i < places.length; i++) for (let j = i + 1; j < places.length; j++) near = Math.min(near, dist(places[i]!, places[j]!));
  return Math.min(DOT_MAX, near * 0.34);
}
/**
 * How far each link bows. Links between the same two dots are drawn apart. A
 * link that would run through a third dot bows around it: a straight one would
 * look like two links.
 */
export function chooseBends(links: NetLink[], at: Map<string, Pt>, r: number): { bends: Map<string, number>; blocked: { link: string; dot: string }[] } {
  const bends = new Map<string, number>(), blocked: { link: string; dot: string }[] = [];
  const hit = (l: NetLink, bend: number) => {
    const c = curve(at.get(l.from)!, at.get(l.to)!, bend);
    return [...at].find(([n, q]) => n !== l.from && n !== l.to && apart(q, c) < r + 10)?.[0];
  };
  for (const l of links) {
    const twins = links.filter((x) => (x.from === l.from && x.to === l.to) || (x.from === l.to && x.to === l.from));
    let bend = l.bend;
    if (bend === undefined && twins.length > 1) {
      // measured from one fixed direction, so A to B and B to A bow to opposite sides
      const side = twins.indexOf(l) - (twins.length - 1) / 2;
      bend = side * 0.3 * (l.from === twins[0]!.from ? 1 : -1) || 0;
    } else if (bend === undefined) bend = [0, 0.16, -0.16, 0.28, -0.28, 0.4, -0.4].find((b) => !hit(l, b)) ?? 0;
    bends.set(l.id, bend);
    const dot = hit(l, bend);
    if (dot) blocked.push({ link: l.id, dot });
  }
  return { bends, blocked };
}
type Size = { w: number; h: number };
const AIR = 6;
/**
 * Where each weight sits on its own link, as a fraction of the way: the middle
 * when that is free, otherwise the nearest place clear of dots, other weights
 * and, if there is one, other links. `crowded` lists what found no clear place.
 */
export function placeWeights(items: { id: string; route: Route; size: Size }[], routes: Map<string, Route>, dots: Pt[], r: number): { at: Map<string, number>; crowded: string[] } {
  const spots = Array.from({ length: 19 }, (_, i) => 0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.035);
  const at = new Map(items.map((x) => [x.id, 0.5]));
  const box = (q: Pt, s: Size) => ({ l: q[0] - s.w / 2 - AIR / 2, r: q[0] + s.w / 2 + AIR / 2, t: q[1] - s.h / 2 - AIR / 2, b: q[1] + s.h / 2 + AIR / 2 });
  const hard = (x: (typeof items)[number], u: number) => {
    const q = along(x.route, u), b = box(q, x.size);
    let n = 0;
    for (const d of dots) if (Math.hypot(d[0] - Math.max(b.l, Math.min(b.r, d[0])), d[1] - Math.max(b.t, Math.min(b.b, d[1]))) < r + AIR) n++;
    for (const y of items) {
      if (y === x) continue;
      const c = box(along(y.route, at.get(y.id)!), y.size);
      if (b.l < c.r && b.r > c.l && b.t < c.b && b.b > c.t) n++;
    }
    return n;
  };
  const cost = (x: (typeof items)[number], u: number) => {
    const q = along(x.route, u);
    let soft = 0;
    for (const [id, other] of routes) if (id !== x.id && apart(q, other) < Math.min(x.size.w, x.size.h) / 2 + 4) soft++;
    return hard(x, u) * 100 + soft * 4 + Math.abs(u - 0.5) * 6;
  };
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const x of items) {
      let best = at.get(x.id)!, low = cost(x, best) - 1e-6;
      for (const u of spots) { const c = cost(x, u); if (c < low) { low = c; best = u; } }
      if (best !== at.get(x.id)) { at.set(x.id, best); moved = true; }
    }
    if (!moved) break;
  }
  return { at, crowded: items.filter((x) => hard(x, at.get(x.id)!) > 0).map((x) => x.id) };
}
/** The direction from a dot with the most room, given the directions already taken: opposite a lone link, the middle of the widest gap otherwise, up when nothing is there. */
export function freeSide(taken: Pt[]): Pt {
  const angles = taken.map((d) => Math.atan2(d[1], d[0])).sort((a, b) => a - b);
  if (!angles.length) return [0, -1];
  let best = 0, wide = -1;
  angles.forEach((a, i) => {
    const gap = (i + 1 < angles.length ? angles[i + 1]! : angles[0]! + 2 * Math.PI) - a;
    if (gap > wide + 1e-6) { wide = gap; best = a + gap / 2; }
  });
  return [Math.cos(best), Math.sin(best)];
}
