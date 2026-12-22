/**
 * The film is a pure function of time. `seek(t)` sets every element from t and
 * nothing else, so any frame can be rendered alone, in any order.
 * The board is laid out once. Each shot's figure is fitted once, to everything
 * that shot will draw, and that frame stays put until the next shot.
 */
import katex from "katex";
import type { Action, BeatTime, Geo, Part, Script, Shot, Timing } from "./schema";
import { compile } from "./expr";
import { highlightEnd, sceneHighlightHeld, wordTime } from "./timing";
import { placeNames, planStack, type StackPlan } from "./stack";
import { BlocksModel, chartView, subBox, zoomView, type Box, type Dir, type Place } from "./blocks";
import { axisSpan, glided, onCircle, sectorAngles, sweepLabelAngle, traceRange } from "./wave";
import { planVector, vectorPath } from "./vector";
import { angleTex, arcAngles, constant, curveBox, direction, onCurve, paramCurve, polarGrid, traceCurve, type ParamCurve } from "./param";
import { fillLine, readLine, readsLine } from "./line";
import { resolveCast } from "./cast";
import type { VoiceSpec } from "./voices";
import { amountAt, barAnchor, barCells, checkBar, planBar, shareBox, shadedAt, spreadBarLabels, type BarCut, type BarShade, type BarSpec } from "./bar";
import {
  bandOpacity, checkGroups, CONTEXT, DIM, fits, guideLine, inRegion, mosaicAnchor, partBox, restBox, restriction, slabBox, tableAnchor, tableBox, tableCell,
  tableRegion, type Given, type MosaicSpec, type TableSpec,
} from "./table";
import { cellLevel, cellPad, cellsOf, cellTexts, cellType, frameAt, largestGrid, MIN_CELL, MIN_CELL_TYPE, runOf, tintName, tintPaint, type Cols, type Tint } from "./cells";
import { SolidView, type SolidPart } from "./solid-view";
import { Matrices, readEquation, readTerms, sameTerms, tokenTex, EM as MATRIX_EM, type MatrixInput, type Place as MatrixPlace } from "./matrix";
import { MatricesView } from "./matrix-view";
import { NetworkView } from "./network-view";
import type { NetAction } from "./network";
import { countHold, countRun, DRIFT, groupLayout, groupOf, IN_CELL, ThingsModel, type CountRun, type GroupLayout, type Seat } from "./things";
import { TapeModel } from "./tape";
import { FOOT, TapeView, type TapePart } from "./tape-view";
import { CardsModel } from "./cards";
import { CardsView, type CardsPart } from "./cards-view";
import { SetsModel } from "./sets";
import { SetsView, type SetsPart } from "./sets-view";
import { thingArt, thingStroke } from "../src/math/scene/components/things-art";

export type Frame = { w: number; h: number };
const W = 1920;
const H = 1080;
const clamp = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : u);
/** The app's standard ease, stretched: quick to start, long settle. */
const ease = (u: number) => {
  u = clamp(u);
  return u * u * u * (u * (u * 6 - 15) + 10);
};
/**
 * A highlight grows about its own centre and takes no layout space. Open
 * strokes only bolden: their endpoints and measured spans must stay put. Growth stops
 * at the card's inner margin and at a label, and a part with no room still
 * boldens. The shot's view is a tight drawing area, so a light on its edge
 * would be clipped there: the picture's clip opens around the lit part, stroke
 * included, and the card is what keeps it on screen. A ten-frame is the
 * exception to growing alone: its cells, counters and labels grow with it
 * about one centre, so a counter stays in the middle of its cell. Two frames
 * that would otherwise swell into each other grow as one piece. The in and
 * out are a short smooth ease, with no bounce.
 */
const EMPH_GROW = 0.15;
/** At full light a shape grows by at most this many stage pixels: a small thing grows its 15%, a big box barely moves. */
export const EMPH_GROW_MAX_PX = 10;
/** The scale for a lit shape `size` pixels across at light `em` (0 to 1): calm on big shapes, unchanged on small ones. */
/** Horizontal padding of a boxed board line (answer, problem); 0 for a plain line. */
export function boxedPadding(el: HTMLElement): number {
  if (!el.classList.contains("answer") && !el.classList.contains("problem")) return 0;
  const cs = getComputedStyle(el);
  return (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
}
export function emphScale(size: number, em: number): number {
  if (!(size > 0)) return 1 + EMPH_GROW * em;
  return 1 + Math.min(EMPH_GROW * size, EMPH_GROW_MAX_PX) * em / size;
}
const EMPH_IN = 0.2;
const EMPH_OUT = 0.22;
/** How far a lit base-ten block's fill deepens toward the ink, in percent. */
const LIT_FILL = 22;
/** Air a grown highlight keeps between itself and a label it did not already cover. */
const LABEL_AIR = 8;
/**
 * A sheer polygon is a sheet of tinted glass: its fill is painted at SHEER of
 * the piece's opacity, so what it slides over shows through; its outline stays
 * whole. A sheer tile's shadow is lightened to SHEER_SHADOW of a tile's, since
 * it lies under the face and would grey it, and its thickness is drawn only
 * where it shows below the face (`sheerSide`), never as a dark slab behind it.
 */
export const SHEER = 0.55;
export const SHEER_SHADOW = 0.3;
/** How a polygon's fill and a tile's shadow are painted when the piece is at opacity `o`. */
export function polyPaint(p: { sheer?: boolean }, o: number) {
  return p.sheer ? { fill: o * SHEER, shadow: SHEER_SHADOW } : { fill: o, shadow: 1 };
}
/**
 * The clip (an even-odd path) that keeps a sheer tile's thickness out from under
 * its face: everything except the face (`pts`), which sits `up` px above the side.
 * The side tucks 1 px under the face so no seam opens between them.
 */
export function sheerSide(pts: readonly (readonly [number, number])[], up: number) {
  const hole = pts.map((q) => `${q[0].toFixed(2)} ${(q[1] - up - 1).toFixed(2)}`).join("L");
  return `M-99999 -99999H99999V99999H-99999ZM${hole}Z`;
}
/**
 * The moment a highlight is fully held: the ease-in has finished, and the
 * ease-out (which starts just after the release cue) has not. A light that is
 * still rising at release is sampled just before it fades.
 */
export function highlightHeld(t0: number, end: number): number {
  return Math.min(t0 + EMPH_IN + 0.02, end + 0.04);
}
/** How strongly a highlight that starts at t0 and lets go at `end` shows at t. */
const lightAt = (t0: number, end: number, t: number) => (t < end + 0.06 ? ease((t - t0) / EMPH_IN) : 1 - ease((t - end - 0.06) / EMPH_OUT));
const svgNS = "http://www.w3.org/2000/svg";
const svg = (tag: string, cls?: string) => {
  const e = document.createElementNS(svgNS, tag);
  if (cls) e.setAttribute("class", cls);
  return e as SVGElement;
};
const div = (cls: string, parent?: Element) => {
  const e = document.createElement("div");
  e.className = cls;
  parent?.appendChild(e);
  return e;
};
const macros = {
  "\\ca": "\\textcolor{##20776d}{#1}",
  "\\cw": "\\textcolor{##9c4420}{#1}",
  "\\cg": "\\textcolor{##9a5c12}{#1}",
  "\\cb": "\\textcolor{##2d6a9a}{#1}",
  "\\cv": "\\textcolor{##6a5aa0}{#1}",
  "\\cm": "\\textcolor{##4c625b}{#1}",
};
// KaTeX writes macro colors inline. Bind those semantic inks to the same
// theme tokens as the figures so colored equations stay readable in the dark.
const mathInks: Record<string, string> = {
  "20776d": "--color-figure-accent", "9c4420": "--color-figure-warm",
  "9a5c12": "--color-figure-gold", "2d6a9a": "--color-info-accent",
  "6a5aa0": "--color-strand-operations", "4c625b": "--color-muted-text",
};
export const tex = (s: string, display = false) =>
  katex.renderToString(s, { throwOnError: true, displayMode: display, macros, strict: false, output: "html" })
    .replace(/color:#(20776d|9c4420|9a5c12|2d6a9a|6a5aa0|4c625b)/g, (_, ink: string) => `color:var(${mathInks[ink]})`);
const esc = (t: string) => t.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!);
/**
 * Prose with $math$. Math and the punctuation touching it stay on one line:
 * a browser may break after a math box, and a comma must never start a line.
 */
export const prose = (s: string) =>
  s
    .split(/([(\[]?\$[^$]+\$[.,;:?!)\]]*)/)
    .map((p) => {
      const m = p.match(/^([(\[]?)\$([^$]+)\$([.,;:?!)\]]*)$/);
      return m ? `<span class="film-nowrap">${esc(m[1]!)}${tex(m[2]!)}${esc(m[3]!)}</span>` : esc(p);
    })
    .join("");

/** A coordinate for a readout: at most three decimals, "undefined" where there is no value. */
export const fmtNum = (v: number, digits = 3) => {
  if (!Number.isFinite(v)) return "\\text{undefined}";
  if (Math.abs(v) >= 1e7) return "\\text{huge}";
  const p = 10 ** digits, r = Math.round(v * p) / p;
  const str = String(Object.is(r, -0) ? 0 : r);
  // 10000 reads as 10,000
  return Math.abs(r) >= 1e4 ? str.replace(/\B(?=(\d{3})+(?!\d))/g, "{,}") : str;
};
const INK: Record<string, string> = {
  ink: "var(--color-figure-ink)",
  muted: "var(--color-muted-text)",
  accent: "var(--color-figure-accent)",
  warm: "var(--color-figure-warm)",
  gold: "var(--color-figure-gold)",
  blue: "var(--color-info-accent)",
  violet: "var(--color-strand-operations)",
  paper: "var(--color-figure-paper)",
  wood: "#b9935f",
};
const FILL: Record<string, string> = {
  none: "none",
  paper: "var(--color-figure-paper)",
  "accent-fill": "var(--color-figure-accent-fill)",
  "warm-fill": "var(--color-figure-warm-fill)",
  "gold-fill": "var(--color-figure-gold-fill)",
  "blue-fill": "var(--color-info)",
  "violet-fill": "#e6e1f2",
  wood: "#d9c19c",
  walnut: "#8f6a4a",
};

/** Fills that keep one colour in both themes need text of one colour on them. Every other fill follows the theme, as the text does. */
const ON_FILL: Record<string, string> = { "violet-fill": "#17302b", wood: "#17302b", walnut: "#ffffff" };

const DEFAULT_DUR: Record<string, number> = {
  glide: 1.4, overview: 1.6, recap: 0.5,
  show: 0.4, hide: 0.35, draw: 0.8, highlight: 0.3, move: 1.2, turn: 2.2, flip: 2.2, slide: 1.1, view: 1.3,
  cut: 1.0, split: 0.9, join: 1.4, zoom: 1.4, given: 0.7, tint: 0.45, dim: 0.45,
  partition: 1.5, shade: 1.3,
  slice: 1.6, lean: 1.6, fill: 1.8,
  multiply: 1.3, swap: 1.2, negate: 0.7, divide: 0.8,
  take: 0.7, skip: 0.5, reverse: 1,
  arrive: 0.5, count: 0.5, send: 0.9, leave: 0.45,
  problem: 0.45, write: 0.75, text: 0.45, term: 0.45, watch: 0.45, answer: 0.6, clear: 0.4, scene: 0.9,
  strike: 0.6, header: 0.45,
};

/** The longest one trade of base-ten blocks may take, when a screenplay asks for a slow one. */
const TRADE_MAX = 2.5;

/** `words`: later moments of the same action, by the words that name them (a stack column's trade and its written digit). */
type Entry = {
  a: Action; t0: number; dur: number; beatEnd: number; words?: Record<string, number>; /** A count's numbers, as the voice says them. */ run?: CountRun;
  /** When a count's lights and ticks let go: the end of the speech, or the end of the beat's own pause. */ hold?: number;
  /** Explicit highlight release; scene releases correspond to the nested action indices. */
  highlightEnd?: number; sceneEnds?: (number | undefined)[];
  /** Part of the shot's opening setup, timed from the shot's start (see `opening`). */
  setup?: boolean;
};
type P = [number, number];
/** The app's figure roles, as the film's theme tokens: things are drawn in the same paints as in a problem. */
/** The counted mark on a thing in a row or pile: centred under its 100-unit art box, clear of the art. */
export const THING_TICK = "M40 110L48 118L60 102";
/** In a grid the mark stays inside the thing's own cell (at its lower right), clear of the cell's border. */
export const THING_TICK_IN_CELL = "M81 98L89 106L102 90";
const THING_PAINT: Record<string, string> = {
  none: "none", ink: "var(--color-figure-ink)", axis: "var(--color-figure-axis)", grid: "var(--color-figure-grid)", muted: "var(--color-muted-text)",
  paper: "var(--color-figure-paper)", empty: "var(--color-figure-empty)",
  accent: "var(--color-figure-accent)", warm: "var(--color-figure-warm)", gold: "var(--color-figure-gold)",
  "accent-fill": "var(--color-figure-accent-fill)", "warm-fill": "var(--color-figure-warm-fill)", "gold-fill": "var(--color-figure-gold-fill)",
  "accent-strong": "var(--color-figure-accent-fill-strong)", "gold-strong": "var(--color-figure-gold-fill-strong)",
};

/** The first time a word is said in this beat at or after t. */
function wordAfter(beat: BeatTime, word: string, t: number, what: string) {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const hit = beat.words.find((w) => norm(w.text) === norm(word) && w.start >= t - 1e-6);
  if (!hit) throw new Error(`${what}: the word "${word}" is not said after the action starts, in: ${beat.words.map((w) => w.text).join(" ")}`);
  return hit.start;
}

/** How long a shot's opening setup takes: it is done before the shot is seen (see `opening`). */
const SETUP = 0.01;
/** A move this short is a jump: it places points, it is not a motion to watch. */
const JUMP = 0.05;
/**
 * A shot's setup: an action in its first beat with no `at` word that only sets the state the shot
 * opens in. Hiding, showing, tinting or dimming parts, a decision about a network's link, a jump of points (a move of JUMP or less), and clearing the
 * board. The shot begins, and starts to fade in, half a second before that beat's first word, so
 * setup timed from the beat would be seen to happen: a bar's title showing and then vanishing, the
 * last shot's board still beside the new figure. Setup takes effect at the shot's own start
 * instead. The figure is already in that state when the shot appears (the shot's fade-in is the
 * only entrance it gets, so its `dur` does not apply), and the board turns to its new column as
 * the old figure leaves (in a shot with a figure; a board-only shot keeps the old work until its
 * first line). A cue word, a later beat, and every action that animates are untouched.
 */
function opening(a: Action, beat: number, hasFig: boolean): "figure" | "board" | undefined {
  if (beat !== 0 || a.at) return undefined;
  // with no figure coming in, the old work has nothing to sit beside: it stays until the new column's first line
  if (a.do === "clear") return hasFig ? "board" : undefined;
  if (a.do === "hide" || a.do === "show" || a.do === "tint" || a.do === "dim") return "figure";
  // what a network's shot opens with already decided
  if (a.do === "take" || a.do === "skip" || a.do === "reverse") return "figure";
  if (a.do === "move" && a.dur !== undefined && a.dur <= JUMP) return "figure";
  return undefined;
}
/** Each beat's actions, in time. Actions without `at` start with the beat, slightly staggered; a shot's setup (see `opening`) at the shot's start `t0`. `shotEnd` is when the shot begins to fade out. */
function entries(shot: Shot, times: BeatTime[], t0Shot: number, shotEnd = Infinity) {
  const out: Entry[] = [];
  shot.beats.forEach((b, i) => {
    let stagger = 0;
    for (const a of b.do ?? []) {
      const t = times[i]!;
      if (a.do === "count") {
        // each thing lights on its own number: the count's words are its moments
        const run = countRun(t.words, a.from ?? 1, a.at, a.nth);
        const counted = a.to === undefined ? run.times : run.times.slice(0, Math.max(1, a.to - (a.from ?? 1) + 1));
        // the beat's own pause holds the counted row; it lets go as the next beat, or the shot's end, comes
        const hold = countHold(t.end, b.pause, times[i + 1]?.start ?? shotEnd);
        out.push({ a, t0: run.times[0]!, dur: a.dur ?? DEFAULT_DUR.count!, beatEnd: t.end, hold, run, words: Object.fromEntries(counted.map((x, k) => [`n${k}`, x])) });
        continue;
      }
      const setup = opening(a, i, !!shot.figure);
      // setup keeps its stagger slot, so the beat's other actions keep their times
      const t0 = setup === "figure" ? t0Shot - SETUP : setup === "board" ? t0Shot : a.at ? wordTime(t, a.at, a.nth) : t.start + stagger;
      if (!a.at) stagger += 0.1;
      const entry: Entry = { a, t0, dur: setup === "figure" ? SETUP : a.dur ?? DEFAULT_DUR[a.do] ?? 0.5, beatEnd: t.end, ...(setup && { setup: true }) };
      if (a.do === "highlight") entry.highlightEnd = highlightEnd(t, a, t0, times.slice(i + 1));
      if (a.do === "scene") entry.sceneEnds = a.actions.map((x) => x.do === "highlight" ? highlightEnd(t, x, t0) : undefined);
      if (a.do === "column") {
        const trade = a.trade ? wordAfter(t, a.trade, t0, `column of "${a.of}", trade`) : undefined;
        const write = a.write ? wordAfter(t, a.write, trade ?? t0, `column of "${a.of}", write`) : undefined;
        entry.words = { ...(trade !== undefined && { trade }), ...(write !== undefined && { write }) };
      }
      if (a.do === "multiply") {
        // each product on its own word, in the order they are said, then the sum
        const words: Record<string, number> = {}, what = `multiply ${a.target.join(" by ")}`;
        let last = t0;
        [a.products ?? []].flat().forEach((w, k) => { last = words[`p${k}`] = wordAfter(t, w, k ? last + 0.01 : last, `${what}, products`); });
        if (a.sum) words.total = wordAfter(t, a.sum, a.products ? last + 0.01 : last, `${what}, sum`);
        entry.words = words;
      }
      out.push(entry);
    }
  });
  return out.sort((x, y) => x.t0 - y.t0);
}
/** One held moment per highlight in the film. Highlights that peak together share a moment. */
export type HeldHighlight = { beat: number; t: number; word: string };
export function heldHighlights(script: Script, timing: Timing): HeldHighlight[] {
  const out: HeldHighlight[] = [];
  let beat = 0;
  script.shots.forEach((shot, si) => {
    const times = timing.shots[si] ?? [];
    shot.beats.forEach((b, bi) => {
      const span = times[bi];
      const index = beat++;
      if (!span) return;
      let stagger = 0;
      const groups = new Map<number, string[]>();
      for (const a of b.do ?? []) {
        if (a.do === "count") continue;
        const t0 = a.at ? wordTime(span, a.at, a.nth ?? 1) : span.start + stagger;
        if (!a.at) stagger += 0.1;
        const moments = a.do === "highlight" ? [highlightHeld(t0, highlightEnd(span, a, t0, times.slice(bi + 1)) ?? span.end)]
          : a.do === "scene" ? a.actions.flatMap((x) => {
            if (x.do !== "highlight") return [];
            const end = highlightEnd(span, x, t0);
            return end === undefined ? [] : [sceneHighlightHeld(t0, end, a.dur ?? DEFAULT_DUR.scene!)];
          }) : [];
        for (const moment of moments) {
          const t = Math.round(moment * 100) / 100;
          const word = (a.at ?? "").trim();
          const list = groups.get(t) ?? [];
          if (word && !list.includes(word)) list.push(word);
          groups.set(t, list);
        }
      }
      for (const [t, words] of [...groups.entries()].sort((a, b) => a[0] - b[0])) out.push({ beat: index, t, word: words.join("-") || "highlight" });
    });
  });
  return out;
}

// ------------------------------------------------------------------ figure
type Grid = Extract<Part, { grid: unknown }>;
type CirclePart = Extract<Part, { circle: string }>;
type PolarAxesPart = Extract<Part, { axes: "polar" }>;
const cellSize = (g: Grid): P => (Array.isArray(g.size) ? (g.size as P) : [g.size ?? 1, g.size ?? 1]);
const gridSize = (g: Grid): Cols => ({ cols: g.grid[0], rows: g.grid[1] });
/** A dimmed part or cell: plainly set aside, still readable. */
const DIMMED = 0.35;
/** The parts a tint can paint whole. A table and a grid are also tinted by the cell. */
const TINTED = ["poly", "circle", "angle", "sweep", "solid", "grid", "table"];
/** A grid whose cells say something or are named one by one: a text, a tint and a ring per cell, an outline over the tints, and the frame of a `given`. */
type CellsView = {
  cells: { n: number; text?: HTMLElement; tint?: SVGElement; ring?: SVGElement }[];
  outline: SVGElement;
  frame?: SVGElement;
  /** The type's size and its widest text at that size, in stage pixels, and what they were measured for. */
  px: number; wide: number; tall: number; key: string;
};
type Target = P | string | { cell: [string, number] };
/** A dot made from `counters`: it knows its shape and is sized by its cell. */
type Counter = Part & { counter?: "round" | "square" };
/** Each counter becomes its own point and dot, named id1, id2, ..., grouped under the counters' id. */
function expandCounters(geo: Geo): Geo {
  const points = { ...geo.points };
  const parts: Part[] = [];
  for (const p of geo.parts) {
    if (!("counters" in p)) { parts.push(p); continue; }
    const g = geo.parts.find((q) => q.id === p.counters && "grid" in q) as Grid | undefined;
    if (!g) throw new Error(`counters ${p.id}: there is no grid named ${p.counters}`);
    if (p.group) throw new Error(`counters ${p.id}: counters are already a group, named ${p.id}; leave out group`);
    const first = p.from ?? 1;
    if (first + p.n - 1 > g.grid[0] * g.grid[1]) throw new Error(`counters ${p.id}: ${p.n} counters from cell ${first} do not fit in ${g.id}`);
    for (let k = 1; k <= p.n; k++) {
      const nm = `${p.id}${k}`;
      if (points[nm]) throw new Error(`counters ${p.id}: ${nm} is already the name of a point`);
      points[nm] = { cell: [p.counters, first + k - 1] };
      parts.push({ id: nm, dot: nm, ink: p.ink ?? "accent", group: p.id, start: p.start, counter: p.shape ?? "round" } as Part);
    }
  }
  return { ...geo, points, parts };
}
type Blocks = Extract<Part, { blocks: unknown }>;
type ThingsPart = Extract<Part, { things: unknown }>;
/** One thing's elements: its layer, the art that a light grows, and its painted layers with their stroke weights. */
type ThingView = { g: SVGElement; art: SVGElement; tick: SVGElement; layers: { el: SVGElement; w: number }[]; px: number };
type Fade = { kind: string; t0: number; dur: number; end?: number; light?: string; tone?: Tone; held?: boolean };
/** `b.n.tenths.3` is also part of `b.n.tenths`, `b.n` and `b`: a fade on any of them reaches it. */
const prefixes = (id: string) => id.split(".").map((_, i, a) => a.slice(0, i + 1).join("."));
/** The elements of one place-value chart, built once; `drawBlocks` sets them from t. */
type BlocksView = {
  model: BlocksModel;
  p: Blocks;
  pointLine: SVGElement;
  point: SVGElement;
  pieces: Map<string, { body: SVGElement; lines: SVGElement; ring: SVGElement; overlays: Map<string, SVGElement> }>;
  heads: Map<Place, HTMLElement>;
  digits: Map<Place, HTMLElement>;
  counts: Map<Place, HTMLElement>;
  labels: { spec: NonNullable<Blocks["labels"]>[number]; el: HTMLElement }[];
};
type TablePart = Extract<Part, { table: true }>;
/** A solid part; a `poly` may be drawn `solid` too, as a tile. */
const isSolid = (p: Part): p is Extract<Part, { solid: string }> & SolidPart => "solid" in p && typeof p.solid === "string";
type MatrixPart = Extract<Part, { matrix: unknown }>;
/** An entry on its way from an equation on the board to its place in a matrix. */
type Arrival = { line: string; t0: number; dur: number; id: string; place: MatrixPlace; tex: string; /** The letter whose coefficient it is; none for the constant. */ letter?: string };
const MATRIX_ACTS = ["multiply", "swap", "negate", "divide"];
type NetworkPart = Extract<Part, { network: unknown }>;
type BarPart = Extract<Part, { bar: string }>;
type BarView = {
  p: BarPart;
  base: SVGElement; part: SVGElement; cuts: SVGElement; major: SVGElement; ring: SVGElement; unit: SVGElement;
  bracket: SVGElement; title: HTMLElement;
  values: HTMLElement[];
  scales: { kind: "top" | "amount"; line: SVGElement; caption: HTMLElement }[];
  marks: { id: string; value: number; top: HTMLElement; amount: HTMLElement; topTick: SVGElement; amountTick: SVGElement; guide: SVGElement; leaders: SVGElement }[];
};
type MosaicPart = Extract<Part, { mosaic: string }>;
/** One table's elements, built once: a background and a label per cell, the grid, the rules, and a band per row and column for "given". */
type TableView = {
  p: TablePart;
  grid: SVGElement;
  rules: SVGElement;
  cells: { r: number; c: number; bg: SVGElement; el: HTMLElement; tint?: SVGElement }[];
  bands: Map<string, SVGElement>;
};
/** One mosaic's elements: per slab a base, its colored part, a name and two counts; and the guide. */
type MosaicView = {
  p: MosaicPart;
  slabs: { base: SVGElement; part: SVGElement; edge: SVGElement; ring: SVGElement; name?: HTMLElement; kEl?: HTMLElement; restEl?: HTMLElement }[];
  guide: SVGElement;
};
/**
 * Centre one shot's figure in its card. The box is the union of everything the
 * shot draws, including a highlight's grown size — not the scene's nominal view,
 * and not a highlight's spare ink (`.film-em`: rings, bands, overlays). Every
 * side keeps a margin of at least 6% of the shorter side and 16 CSS px. Ink
 * that would cross that margin is scaled down; ink that already fits is only
 * moved. `root` is the card's `.film-fit` layer. The pose stays fixed for the shot.
 */
type InkBox = { l: number; t: number; r: number; b: number };
export type FigurePose = { tx: number; ty: number; s: number };

function isPaint(el: Element) {
  if (el instanceof SVGSVGElement || el instanceof SVGGElement) return false;
  if (el instanceof SVGGraphicsElement) return true;
  if (!(el instanceof HTMLElement)) return false;
  if (el.classList.contains("film-label")) return true;
  const bg = getComputedStyle(el).backgroundColor;
  if (bg && bg !== "transparent" && !/rgba?\([^)]*,\s*0(?:\.0+)?\)/.test(bg) && !bg.endsWith("/ 0)") && !bg.endsWith("/0)")) return true;
  return el.childElementCount === 0 && (el.textContent ?? "").trim() !== "";
}

/** Ink drawn right now, in viewport pixels. A highlight's spare decoration is not ink. */
export function measureInk(root: HTMLElement): InkBox | null {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  const walk = (el: Element, opac: number) => {
    if (el.classList.contains("film-em")) return;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return;
    const o = opac * (Number.parseFloat(cs.opacity) || 0);
    if (o < 0.04) return;
    if (isPaint(el)) {
      const box = el.getBoundingClientRect();
      if (box.width >= 0.5 || box.height >= 0.5) {
        l = Math.min(l, box.left); t = Math.min(t, box.top); r = Math.max(r, box.right); b = Math.max(b, box.bottom);
      }
    }
    if (el instanceof HTMLElement && el.classList.contains("film-label")) return;
    for (const c of el.children) walk(c, o);
  };
  for (const c of root.children) walk(c, 1);
  if (!Number.isFinite(l) || r - l < 0.5 || b - t < 0.5) return null;
  return { l, t, r, b };
}

/** The fit from #2131, applied to a box measured with the layer's transform cleared. */
export function poseFrom(root: HTMLElement, ink: InkBox): FigurePose | null {
  const area = root.getBoundingClientRect();
  const localW = root.offsetWidth, localH = root.offsetHeight;
  if (area.width < 32 || area.height < 32 || localW < 32 || localH < 32) return null;
  const k = area.width / localW;
  const shorter = Math.min(area.width, area.height);
  const margin = Math.max(shorter * 0.06, 16) + 0.75;
  const iw = ink.r - ink.l, ih = ink.b - ink.t;
  const roomW = area.width - 2 * margin, roomH = area.height - 2 * margin;
  if (roomW < 8 || roomH < 8) return null;
  const s = Math.min(1, roomW / iw, roomH / ih);
  if (!Number.isFinite(s) || s <= 0) return null;
  const tx = ((area.width - iw * s) / 2 - (ink.l - area.left) * s) / k;
  const ty = ((area.height - ih * s) / 2 - (ink.t - area.top) * s) / k;
  return { tx, ty, s };
}

export function applyPose(root: HTMLElement, pose: FigurePose) {
  root.style.transform = `translate(${pose.tx}px, ${pose.ty}px) scale(${pose.s})`;
}

/** Fit the ink drawn right now. A shot uses `poseFrom` on its whole extent instead. */
export function fitFigure(root: HTMLElement) {
  root.style.transform = "none";
  const ink = measureInk(root);
  if (!ink) return;
  const pose = poseFrom(root, ink);
  if (pose) applyPose(root, pose);
}

function readTranslate(el: HTMLElement): [number, number, string] | null {
  const m = el.style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)(\s*scale\(([-\d.]+)\))?/);
  if (!m) return null;
  return [parseFloat(m[1]!), parseFloat(m[2]!), m[4] ? ` scale(${m[4]})` : ""];
}
/** Nudge a placed label. Keeps whatever follows the first translate: a highlight scale, or a ride on a growing frame. */
function nudgeLabel(el: HTMLElement, dx: number, dy: number) {
  const m = el.style.transform.match(/^translate\(([-\d.]+)px,\s*([-\d.]+)px\)(.*)$/);
  if (!m) return;
  const x = parseFloat(m[1]!) + dx, y = parseFloat(m[2]!) + dy;
  let tail = m[3] ?? "";
  if (el.dataset.ox) {
    el.dataset.ox = x.toFixed(2);
    el.dataset.oy = (parseFloat(el.dataset.oy ?? "0") + dy).toFixed(2);
    el.dataset.cx = (parseFloat(el.dataset.cx ?? "0") + dx).toFixed(2);
    el.dataset.cy = (parseFloat(el.dataset.cy ?? "0") + dy).toFixed(2);
    if (el.dataset.ax) {
      const k = 1 + EMPH_GROW * Number(el.dataset.sem || 0);
      const rx = (parseFloat(el.dataset.cx) - parseFloat(el.dataset.ax)) * (k - 1);
      const ry = (parseFloat(el.dataset.cy!) - parseFloat(el.dataset.ay ?? "0")) * (k - 1);
      tail = ` translate(${rx.toFixed(2)}px, ${ry.toFixed(2)}px) scale(${k.toFixed(4)})`;
    }
  }
  el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)${tail}`;
}
/**
 * Labels that land on each other are pushed apart. The shot stores the nudge
 * and replays it, so a label that appears later does not shove one already there.
 * A label that `flies`, while in flight (its point is moving, or the thing it
 * rides is travelling), takes no part: it passes over the others, and what it
 * rests on is settled where it lands. An axis number never moves off its tick:
 * a label it meets takes the whole push, so the numbers keep one baseline.
 * A network's names and weights stay on their dots and links the same way.
 */
function separateLabels(root: HTMLElement) {
  const els = [...root.querySelectorAll<HTMLElement>(".film-label")].filter((el) => {
    if (el.dataset.flying === "1") return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || (Number.parseFloat(cs.opacity) || 0) < 0.85) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  });
  const k = root.getBoundingClientRect().width / root.offsetWidth || 1;
  const gap = 6;
  // Each label's box, read again only after a nudge moves it (or a label
  // around or inside it): the same boxes as asking every pair each pass.
  const boxes = new Map<HTMLElement, DOMRect>();
  const box = (el: HTMLElement) => {
    let r = boxes.get(el);
    if (!r) boxes.set(el, (r = el.getBoundingClientRect()));
    return r;
  };
  const nudge = (el: HTMLElement, dx: number, dy: number) => {
    nudgeLabel(el, dx, dy);
    for (const other of boxes.keys()) if (other === el || el.contains(other) || other.contains(el)) boxes.delete(other);
  };
  for (let pass = 0; pass < 8; pass++) {
    let moved = false;
    for (let i = 0; i < els.length; i++) {
      for (let j = i + 1; j < els.length; j++) {
        const a = box(els[i]!), b = box(els[j]!);
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox <= 0.5 || oy <= 0.5) continue;
        // the axes thin their own numbers; two numbers are never pushed apart here
        const fixedA = STAYS(els[i]!), fixedB = STAYS(els[j]!);
        if (fixedA && fixedB) continue;
        const dx = ox <= oy ? ((a.left + a.width / 2 <= b.left + b.width / 2 ? -1 : 1) * ((ox + gap) / 2)) / k : 0;
        const dy = oy < ox ? ((a.top + a.height / 2 <= b.top + b.height / 2 ? -1 : 1) * ((oy + gap) / 2)) / k : 0;
        if (fixedA) nudge(els[j]!, -2 * dx, -2 * dy);
        else if (fixedB) nudge(els[i]!, 2 * dx, 2 * dy);
        else {
          nudge(els[i]!, dx, dy);
          nudge(els[j]!, -dx, -dy);
        }
        moved = true;
      }
    }
    if (!moved) break;
  }
}
/** An axis number stays on its tick, and a matrix's entry in its column. */
const STAYS = (el: HTMLElement) => el.classList.contains("film-axis-num") || el.classList.contains("film-matrix-text") || el.classList.contains("film-net-label");
type Box4 = { l: number; t: number; r: number; b: number };
const boxesMeet = (a: Box4, b: Box4, gap: number) =>
  Math.min(a.r, b.r) - Math.max(a.l, b.l) > gap && Math.min(a.b, b.b) - Math.max(a.t, b.t) > gap;
/**
 * A highlight may grow only until it would touch a neighbour it did not already
 * cover, meet a label, or cross the card's inner margin. One frame and
 * everything in its cells share a scale, so a counter is never left behind.
 * The scale is a transform: the neighbour's layout does not move. A part with
 * no room to grow still boldens.
 */
let growN = 0;
const resetGrowIds = () => { growN = 0; };
function localToViewport(fit: HTMLElement, x: number, y: number) {
  const rect = fit.getBoundingClientRect();
  const sx = rect.width / (fit.offsetWidth || 1), sy = rect.height / (fit.offsetHeight || 1);
  return { x: rect.left + x * sx, y: rect.top + y * sy };
}
function localBoxToViewport(fit: HTMLElement, l: number, t: number, r: number, b: number): Box4 {
  const p = localToViewport(fit, l, t), q = localToViewport(fit, r, b);
  return { l: Math.min(p.x, q.x), t: Math.min(p.y, q.y), r: Math.max(p.x, q.x), b: Math.max(p.y, q.y) };
}
/** Draw this element at `factor` of its authored grow. The ink stays bold even when the scale cannot grow. A frame's riders use the same factor, so they stay centred in its cells. */
function setFactor(el: SVGElement | HTMLElement, factor: number) {
  const em0 = Number(el.dataset.em0 || 0);
  const grow = em0 * factor;
  const k = 1 + EMPH_GROW * grow * (el instanceof SVGElement && el.dataset.cap ? Number(el.dataset.cap) : 1);
  if (el instanceof HTMLElement && el.dataset.ox) {
    const ox = parseFloat(el.dataset.ox), oy = parseFloat(el.dataset.oy ?? "0");
    const cx = parseFloat(el.dataset.cx ?? "0"), cy = parseFloat(el.dataset.cy ?? "0");
    const ax = parseFloat(el.dataset.ax ?? "0"), ay = parseFloat(el.dataset.ay ?? "0");
    const dx = (cx - ax) * (k - 1), dy = (cy - ay) * (k - 1);
    el.style.transform = `translate(${ox.toFixed(2)}px, ${oy.toFixed(2)}px) translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(${k.toFixed(4)})`;
  } else {
    const tr = el instanceof SVGElement ? (el.getAttribute("transform") ?? "") : el.style.transform;
    const next = tr.replace(/scale\([-\d.]+\)/, `scale(${k.toFixed(4)})`);
    if (next !== tr) {
      if (el instanceof SVGElement) el.setAttribute("transform", next);
      else el.style.transform = next;
    }
  }
  el.dataset.sem = grow.toFixed(3);
  el.dataset.factor = String(factor);
  // dataset.em is the scale that was applied. The stroke stays at the full light, even when there is no room to grow.
  if (el.dataset.hot === "1") {
    if (grow > 0.02) el.dataset.em = grow.toFixed(3);
    else delete el.dataset.em;
  }
  if (el.dataset.sw) el.style.strokeWidth = String(parseFloat(el.dataset.sw) * (1 + 0.75 * em0));
}
/** The card's padding box, inset by the same margin the figure fit keeps. */
function cardLimit(fit: HTMLElement): Box4 | null {
  const card = fit.parentElement;
  if (!card) return null;
  const area = card.getBoundingClientRect();
  if (area.width < 32 || area.height < 32) return null;
  const cs = getComputedStyle(card);
  const l = area.left + (parseFloat(cs.borderLeftWidth) || 0);
  const t = area.top + (parseFloat(cs.borderTopWidth) || 0);
  const r = area.right - (parseFloat(cs.borderRightWidth) || 0);
  const b = area.bottom - (parseFloat(cs.borderBottomWidth) || 0);
  const margin = Math.max(Math.min(r - l, b - t) * 0.06, 16) + 0.75;
  if (r - l < margin * 2 + 8 || b - t < margin * 2 + 8) return null;
  return { l: l + margin, t: t + margin, r: r - margin, b: b - margin };
}
const pastCard = (box: Box4, limit: Box4) => box.l < limit.l - 1 || box.t < limit.t - 1 || box.r > limit.r + 1 || box.b > limit.b + 1;
const pastBox = (a: Box4, b: Box4) => a.l < b.l - 1 || a.t < b.t - 1 || a.r > b.r + 1 || a.b > b.b + 1;
/**
 * The lit part's own box after its highlight transform, including the thickened
 * stroke, in viewport pixels. `getBoundingClientRect` is the geometry only:
 * the stroke is not in it, and a clip must not be what decides the box.
 */
function fullLitBox(el: Element): Box4 | null {
  if (!(el instanceof SVGGraphicsElement || el instanceof HTMLElement)) return null;
  const b = el.getBoundingClientRect();
  if (b.width < 0.2 && b.height < 0.2) return null;
  let px = 0, py = 0;
  if (el instanceof SVGGraphicsElement) {
    const sw = parseFloat(el.style.strokeWidth || "") || parseFloat(el.getAttribute("stroke-width") || "") || 0;
    const ctm = sw > 0 && typeof el.getScreenCTM === "function" ? el.getScreenCTM() : null;
    if (sw > 0 && ctm) {
      px = Math.hypot(ctm.a, ctm.b) * sw / 2;
      py = Math.hypot(ctm.c, ctm.d) * sw / 2;
    } else if (sw > 0) px = py = sw / 2;
  }
  return { l: b.left - px, t: b.top - py, r: b.right + px, b: b.bottom + py };
}
/** Where an ancestor actually clips painting: overflow, and an SVG clip rect. */
function clipBounds(el: Element): Box4 {
  const b = el.getBoundingClientRect();
  if (!(el instanceof HTMLElement)) return { l: b.left, t: b.top, r: b.right, b: b.bottom };
  const cs = getComputedStyle(el);
  return {
    l: b.left + (parseFloat(cs.borderLeftWidth) || 0),
    t: b.top + (parseFloat(cs.borderTopWidth) || 0),
    r: b.right - (parseFloat(cs.borderRightWidth) || 0),
    b: b.bottom - (parseFloat(cs.borderBottomWidth) || 0),
  };
}
function clipRectBox(node: Element): Box4 | null {
  if (!(node instanceof SVGGraphicsElement)) return null;
  const ref = node.getAttribute("clip-path") ?? "";
  const id = ref.match(/#([^)]+)\)/)?.[1];
  const rect = id ? document.getElementById(id)?.querySelector("rect") : null;
  const svg = node.ownerSVGElement;
  if (!rect || !svg) return null;
  // The svg's border box, not getScreenCTM: a film measured off to the side
  // (the other layout) has a CTM that drops that offset, and every light looks cut off.
  const svgBox = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  const sx = vb.width ? svgBox.width / vb.width : 1;
  const sy = vb.height ? svgBox.height / vb.height : 1;
  const x = parseFloat(rect.getAttribute("x") || "0"), y = parseFloat(rect.getAttribute("y") || "0");
  const w = parseFloat(rect.getAttribute("width") || "0"), h = parseFloat(rect.getAttribute("height") || "0");
  return {
    l: svgBox.left + (x - vb.x) * sx, t: svgBox.top + (y - vb.y) * sy,
    r: svgBox.left + (x + w - vb.x) * sx, b: svgBox.top + (y + h - vb.y) * sy,
  };
}
/** The region of `el` that can actually be seen: every clipping ancestor, and a clip rect. */
function visibleRegion(el: Element): Box4 | null {
  let region: Box4 | null = null;
  const meet = (box: Box4) => {
    region = region ? { l: Math.max(region.l, box.l), t: Math.max(region.t, box.t), r: Math.min(region.r, box.r), b: Math.min(region.b, box.b) } : box;
  };
  for (let n: Element | null = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (cs.overflowX !== "visible" || cs.overflowY !== "visible") meet(clipBounds(n));
    const clip = clipRectBox(n);
    if (clip) meet(clip);
    // The film frame is the screen. The page around an off-screen second layout is not.
    if (n instanceof HTMLElement && n.dataset.layout) break;
  }
  return region;
}
/** A held light whose unclipped stroke leaves the region that is actually painted. */
function litCutOff(fit: HTMLElement): boolean {
  const hot = [...fit.querySelectorAll<HTMLElement | SVGElement>("[data-hot='1']")].filter((el) => !el.classList.contains("film-em") && Number(el.dataset.em0 || 0) > 0.35);
  const leaves = (el: Element) => {
    const box = fullLitBox(el);
    const region = box && visibleRegion(el);
    return !!box && !!region && pastBox(box, region);
  };
  for (const el of hot) {
    if (leaves(el)) return true;
    for (const c of el.querySelectorAll<Element>("*")) if (!c.classList.contains("film-em") && leaves(c)) return true;
  }
  return false;
}
type GrowFault = "card" | "label" | "neighbour";
/**
 * Why this grown group must shrink. `labelGap` is the overlap a label is
 * allowed: negative keeps air, positive allows a hair of overlap.
 */
function growFault(members: (SVGElement | HTMLElement)[], fit: HTMLElement, labelGap: number, near?: () => Neighbours): GrowFault | null {
  const mine = new Set<Element>(members);
  const grown: Box4[] = [];
  let rest: Box4 | null = null;
  const addRest = (b: Box4) => { rest = rest ? { l: Math.min(rest.l, b.l), t: Math.min(rest.t, b.t), r: Math.max(rest.r, b.r), b: Math.max(rest.b, b.b) } : b; };
  const shown: { el: SVGElement | HTMLElement; box: Box4 }[] = [];
  for (const el of members) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || (Number.parseFloat(cs.opacity) || 0) < 0.45) continue;
    const cur = el.getBoundingClientRect();
    if (cur.width < 0.4 && cur.height < 0.4) continue;
    const box = { l: cur.left, t: cur.top, r: cur.right, b: cur.bottom };
    shown.push({ el, box });
    grown.push(box);
    if (el.dataset.rl) addRest(localBoxToViewport(fit, parseFloat(el.dataset.rl), parseFloat(el.dataset.rt ?? "0"), parseFloat(el.dataset.rr ?? "0"), parseFloat(el.dataset.rb ?? "0")));
  }
  if (!shown.length) return null;
  const limit = cardLimit(fit);
  if (limit && grown.some((g) => pastCard(g, limit))) return "card";
  if (!rest) {
    for (const { el, box } of shown) {
      const k = 1 + EMPH_GROW * Number(el.dataset.em0 || 0) * Math.max(Number(el.dataset.factor || 1), 0.001);
      const cx = (box.l + box.r) / 2, cy = (box.t + box.b) / 2;
      addRest({ l: cx - (box.r - box.l) / k / 2, t: cy - (box.b - box.t) / k / 2, r: cx + (box.r - box.l) / k / 2, b: cy + (box.b - box.t) / k / 2 });
    }
  }
  if (!rest) return null;
  const home: Box4 = rest;
  const sx = fit.getBoundingClientRect().width / (fit.offsetWidth || 1);
  const slop = Math.max(0.4, 0.6 * sx);
  // Everything else on the card that shows, in the order a walk of the card
  // meets it; the first that the grown group would touch is the fault.
  const { nodes } = near ? near() : new Neighbours(fit);
  for (let i = 0; i < nodes.length; ) {
    const n = nodes[i]!;
    if (n.skip || mine.has(n.el)) {
      i = n.end + 1;
      continue;
    }
    const node = n.el;
    if (n.paint && ![...mine].some((m) => m.contains(node) || node.contains(m))) {
      const box = n.box();
      const ocx = (box.left + box.right) / 2, ocy = (box.top + box.bottom) / 2;
      const outside = !(ocx > home.l && ocx < home.r && ocy > home.t && ocy < home.b);
      if (outside && box.width >= 0.5 && grown.some((g) => boxesMeet(g, { l: box.left, t: box.top, r: box.right, b: box.bottom }, n.label ? labelGap : slop)))
        return n.label ? "label" : "neighbour";
    }
    i = n.label ? n.end + 1 : i + 1;
  }
  return null;
}
type Neighbour = { el: Element; end: number; skip: boolean; paint: boolean; label: boolean; box: () => DOMRect };
/**
 * The card as `growFault` walks it, read once while `limitGrow` sizes every
 * light of one frame: each node under the card in walk order, with what a
 * light's size does not change (whether it shows, its opacity from the card
 * down, whether it is ink, whether it is a label). Only boxes move when a light
 * grows: each is read when first asked for and read again after a grown element
 * over, under or at it changes (`moved`). The answers are the walk's own; the
 * card is no longer restyled and measured node by node for every trial size.
 */
class Neighbours {
  nodes: Neighbour[] = [];
  private boxes = new Map<Element, DOMRect>();
  private index = new Map<Element, number>();
  constructor(private fit: HTMLElement) {
    const visit = (node: Element, opac: number) => {
      const i = this.nodes.length;
      const n: Neighbour = { el: node, end: i, skip: true, paint: false, label: false, box: () => this.box(node) };
      this.nodes.push(n);
      this.index.set(node, i);
      if (node.classList.contains("film-em") || node.classList.contains("film-things-extent")) return;
      const cs = getComputedStyle(node);
      if (cs.display === "none" || cs.visibility === "hidden") return;
      const o = opac * (Number.parseFloat(cs.opacity) || 0);
      if (o < 0.45) return;
      n.skip = false;
      n.paint = isPaint(node);
      n.label = node instanceof HTMLElement && node.classList.contains("film-label");
      if (!n.label) for (const c of node.children) visit(c, o);
      n.end = this.nodes.length - 1;
    };
    for (const c of fit.children) visit(c, 1);
  }
  private box(el: Element) {
    let box = this.boxes.get(el);
    if (!box) this.boxes.set(el, (box = el.getBoundingClientRect()));
    return box;
  }
  /** `el` was scaled: its box, its descendants' and its ancestors' are stale. */
  moved(el: Element) {
    for (let up: Element | null = el; up && up !== this.fit; up = up.parentElement) this.boxes.delete(up);
    const i = this.index.get(el);
    if (i !== undefined) for (let k = i; k <= this.nodes[i]!.end; k++) this.boxes.delete(this.nodes[k]!.el);
    else for (const c of el.querySelectorAll("*")) this.boxes.delete(c);
  }
}
function growGroups(root: HTMLElement) {
  const nodes = [...root.querySelectorAll<SVGElement | HTMLElement>("[data-grow]")].filter((el) => !el.classList.contains("film-em"));
  const groups = new Map<string, (SVGElement | HTMLElement)[]>();
  for (const el of nodes) {
    const id = el.dataset.grow ?? "";
    const list = groups.get(id);
    if (list) list.push(el);
    else groups.set(id, [el]);
  }
  return groups;
}
/** Faults still showing after the grow has been limited: a light that leaves the card, covers a neighbour, or touches a label. */
function litFaults(fit: HTMLElement): GrowFault[] {
  const found = new Set<GrowFault>();
  for (const members of growGroups(fit).values()) {
    if (!members.some((el) => el.dataset.hot === "1" && Number(el.dataset.em0 || 0) > 0.35)) continue;
    const fault = growFault(members, fit, 0.5);
    if (fault) found.add(fault);
  }
  return [...found];
}
function limitGrow(root: HTMLElement) {
  const groups = growGroups(root);
  // The card's other ink, walked once for every group and trial size; a
  // group's boxes are read again after it is scaled.
  let scan: Neighbours | undefined;
  const near = () => (scan ??= new Neighbours(root));
  const size = (members: (SVGElement | HTMLElement)[], factor: number) => {
    for (const el of members) {
      setFactor(el, factor);
      scan?.moved(el);
    }
  };
  for (const members of groups.values()) {
    if (!growFault(members, root, -LABEL_AIR, near)) continue;
    let lo = 0, hi = 1;
    for (let n = 0; n < 12; n++) {
      const mid = (lo + hi) / 2;
      size(members, mid);
      if (growFault(members, root, -LABEL_AIR, near)) hi = mid;
      else lo = mid;
    }
    size(members, lo);
    if (growFault(members, root, -LABEL_AIR, near)) size(members, 0);
  }
  // Keep the collision groups separate: combining their boxes would hide the
  // neighbours between them. Only share the smallest permitted growth, and
  // only among groups driven by the same action (never merely the same time).
  const lights = new Map<string, (SVGElement | HTMLElement)[]>();
  for (const members of groups.values()) {
    const ids = new Set(members.filter((el) => el.dataset.hot === "1").map((el) => el.dataset.light));
    // A frame cluster can already contain independently lit frames. Do not
    // couple their actions through the cluster.
    if (ids.size !== 1 || ids.has(undefined)) continue;
    const id = [...ids][0]!;
    lights.set(id, [...(lights.get(id) ?? []), ...members]);
  }
  for (const members of lights.values()) {
    // One part may have several painted elements (for example a solid's top
    // and side). Leave a single lit part's existing limits alone.
    const parts = new Set(members.filter((el) => el.dataset.hot === "1" && el.dataset.part).map((el) => el.dataset.part));
    if (parts.size < 2) continue;
    const grow = Math.min(...members.map((el) => Number(el.dataset.em0) * Number(el.dataset.factor)));
    for (const el of members) {
      const em0 = Number(el.dataset.em0);
      if (em0 > 0 && em0 * Number(el.dataset.factor) > grow) setFactor(el, grow / em0);
    }
  }
}
const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
  r = Math.min(r, w / 2, h / 2);
  return `M${(x + r).toFixed(2)} ${y.toFixed(2)}H${(x + w - r).toFixed(2)}Q${(x + w).toFixed(2)} ${y.toFixed(2)} ${(x + w).toFixed(2)} ${(y + r).toFixed(2)}V${(y + h - r).toFixed(2)}Q${(x + w).toFixed(2)} ${(y + h).toFixed(2)} ${(x + w - r).toFixed(2)} ${(y + h).toFixed(2)}H${(x + r).toFixed(2)}Q${x.toFixed(2)} ${(y + h).toFixed(2)} ${x.toFixed(2)} ${(y + h - r).toFixed(2)}V${(y + r).toFixed(2)}Q${x.toFixed(2)} ${y.toFixed(2)} ${(x + r).toFixed(2)} ${y.toFixed(2)}Z`;
};
let clipSeq = 0;
class GeoStage {
  svg: SVGSVGElement;
  /** Ink lives here, clipped to the view, and the clip opens around a light. */
  layer: SVGGElement;
  viewRect: SVGElement;
  labels: HTMLElement;
  parts: { p: Part; el: SVGElement; shadow?: SVGElement; side?: SVGElement; sideCut?: SVGElement; html?: HTMLElement; extra?: SVGElement[]; extraHtml?: HTMLElement[]; blocks?: BlocksView; table?: TableView; mosaic?: MosaicView; bar?: BarView; tape?: TapeView; cells?: CellsView; solid?: SolidView; matrix?: boolean; net?: NetworkView; cards?: CardsView; sets?: SetsView; a0: number }[] = [];
  /** Each tape's plan, then its elements, by the part's id. */
  tapes = new Map<string, TapeModel>();
  tapeViews = new Map<string, TapeView>();
  /** The figure's matrices, laid out together, and what draws them. */
  matrices?: Matrices;
  matrixView?: MatricesView;
  /** Matrix entries that fly in from the board; the film draws them over both cards. */
  arrivals: Arrival[] = [];
  /** Each cards part: its plan, then its elements, by the part's id. */
  cards = new Map<string, CardsModel>();
  cardViews = new Map<string, CardsView>();
  /** Each sets part: its plan, then its elements, by the part's id. */
  sets = new Map<string, SetsModel>();
  setViews = new Map<string, SetsView>();
  barCuts = new Map<string, BarCut[]>();
  barShades = new Map<string, BarShade[]>();
  /** Each solid's plan and elements, by the part's id. */
  solids = new Map<string, SolidView>();
  /** Each network's plan and elements, by the part's id. */
  nets = new Map<string, NetworkView>();
  /** What an action asked for that the figure cannot do; the film reports each under its shot. */
  issues: string[] = [];
  /** Each place-value chart's model, by the part's id. */
  blocks = new Map<string, BlocksModel>();
  /** Things to count: the plan, each group's places, and each thing's elements (in one layer above the other parts). */
  thingsModel?: ThingsModel;
  thingGroups = new Map<string, { p: ThingsPart; layout?: GroupLayout; extent?: SVGElement; count?: HTMLElement; countWide?: number; countTall?: number }>();
  thingViews = new Map<string, ThingView>();
  thingLayer?: SVGElement;
  /** Each table's, mosaic's or grid's "given" restrictions, by the part's id. */
  givens = new Map<string, Given[]>();
  /** Colours that stay, by what they paint: a part, a group, `s.6` for a grid's cell, `t.row.1` as written for a table. */
  tints = new Map<string, Tint[]>();
  /** Labels that did not fit their table cells, found while drawing. */
  tableIssues = new Set<string>();
  moves: { name: string; t0: number; dur: number; to: Target; from?: P }[] = [];
  views: { t0: number; dur: number; from: number[]; to: number[]; lazy?: () => number[] }[] = [];
  /** For a chart that starts pushed in on one piece: when the camera first pulls back to the whole chart, and its frame (names, point) comes in. */
  frameFrom = new Map<string, { t0: number; dur: number }>();
  xforms: { targets: Set<string>; kind: string; t0: number; dur: number; a: any; about?: P; over?: [P, P] }[] = [];
  fades: Map<string, Fade[]> = new Map();
  /** Parts with something dimmed in them. */
  dims = new Set<string>();
  lightSeq = 0;
  view0: number[];
  box: { x: number; y: number; w: number; h: number };
  size = 1;
  fns = new Map<string, (x: number) => number>();
  /** Plots in t: a path x(t), y(t) or a polar curve. */
  curves = new Map<string, ParamCurve>();
  polar = new Map<string, ReturnType<typeof polarGrid>>();
  glides: { name: string; t0: number; dur: number; from: number; to: number }[] = [];
  /** Points that may leave the view: they ride a graph off to infinity. */
  riders = new Set<string>();
  readouts = new Map<HTMLElement, string>();
  /** Emphasis transforms composed at the end of the frame. A highlight never changes layout. */
  emphList: { el: SVGElement; em: number; lift: string; about?: P; group: string; hot: boolean }[] = [];
  /** Fresh ids for each frame's grow groups. */
  growSeq = 0;
  /** Whole-shot label nudges. Empty while the shot is being measured. */
  labelNudges: Map<HTMLElement, { dx: number; dy: number }> | null = null;
  /** When set, draw reports this frame's nudges instead of applying the stored ones. */
  nudgeReport: ((got: Map<HTMLElement, { dx: number; dy: number }>) => void) | null = null;

  geo: Geo;
  constructor(host: HTMLElement, geo: Geo, entriesList: Entry[], box: { x: number; y: number; w: number; h: number }, /** The TeX of a line written on the board, by its id. */ private lines?: (id: string) => string | undefined) {
    this.geo = geo = expandCounters(geo);
    this.box = box;
    this.svg = svg("svg", "film-geo") as SVGSVGElement;
    this.svg.setAttribute("width", String(box.w));
    this.svg.setAttribute("height", String(box.h));
    this.svg.setAttribute("viewBox", `0 0 ${box.w} ${box.h}`);
    host.appendChild(this.svg);
    const clipId = `film-clip-${++clipSeq}`;
    const clip = svg("clipPath");
    clip.id = clipId;
    clip.setAttribute("clipPathUnits", "userSpaceOnUse");
    this.viewRect = svg("rect", "film-em");
    this.viewRect.setAttribute("x", "0");
    this.viewRect.setAttribute("y", "0");
    this.viewRect.setAttribute("width", String(box.w));
    this.viewRect.setAttribute("height", String(box.h));
    clip.appendChild(this.viewRect);
    this.svg.appendChild(clip);
    this.layer = svg("g", "film-geo-ink") as SVGGElement;
    // An absolute url(): a bare url(#id) is resolved against the page, and the clip silently does nothing.
    this.layer.setAttribute("clip-path", `url(${new URL("#" + clipId, document.baseURI).href})`);
    this.svg.appendChild(this.layer);
    this.labels = div("film-labels", host);
    for (const p of geo.parts) if ("plot" in p) {
      if (typeof p.plot === "string") this.fns.set(p.id, compile(p.plot));
      else this.curves.set(p.id, paramCurve(p.id, p.plot, p.from, p.to));
    }
    // a point on a graph or a path may ride off the view; a point on a circle or a polar curve never leaves it
    for (const [n, d] of Object.entries(geo.points)) if (!Array.isArray(d) && "on" in d && ("x" in d || ("t" in d && !this.curves.get(d.on)?.r))) this.riders.add(n);
    for (const [n, d] of Object.entries(geo.points)) {
      if (Array.isArray(d) || !("on" in d)) continue;
      const plotPart = geo.parts.find((p) => p.id === d.on && "plot" in p), circ = this.circleOf(d.on);
      if ("t" in d) {
        const c = this.curves.get(d.on);
        if (!c) throw new Error(`Point ${n} is on "${d.on}", which is not a curve in t. A point with t sits on a plot written as { "x": ..., "y": ... } or { "r": ... }.`);
        onCurve(c, constant(d.t, `Point ${n}: t`), `Point ${n}`);
        continue;
      }
      if ("x" in d && this.curves.has(d.on)) throw new Error(`Point ${n} is on "${d.on}", a curve in t. Place it with t, not x: { "on": "${d.on}", "t": 0 }.`);
      if ("x" in d && !plotPart) throw new Error(`Point ${n} is on "${d.on}", which is not a plot. A point with x sits on a plot; one with deg sits on a circle.`);
      if ("deg" in d && !circ) throw new Error(`Point ${n} is on "${d.on}", which is not a circle. A point with deg sits on a circle; one with x sits on a plot.`);
    }
    this.checkCurves();
    for (const p of geo.parts) {
      if (!("sweep" in p)) continue;
      const d = geo.points[p.sweep];
      if (!d || Array.isArray(d) || !("on" in d) || !("deg" in d)) throw new Error(`sweep ${p.id}: "${p.sweep}" is not a point on a circle (placed with on and deg).`);
    }
    for (const p of geo.parts) {
      if ("bar" in p) {
        checkBar(this.barSpec(p, 0, true));
        const ids = (p.marks ?? []).map(m => m.id);
        if (new Set(ids).size !== ids.length || ids.some(id => id === "zero" || id === "end")) throw new Error(`bar ${p.id}: mark names must be unique; zero and end are reserved.`);
      }
      if ("mosaic" in p) {
        try { checkGroups(p.groups); } catch (err) { throw new Error(`${p.id}: ${(err as Error).message}`); }
        if (p.names && p.names.length !== p.groups.length) throw new Error(`mosaic ${p.id}: ${p.names.length} names for ${p.groups.length} groups.`);
      }
      if ("grid" in p) {
        const n = p.grid[0] * p.grid[1];
        if (p.cells) cellTexts(p.id, p.cells, gridSize(p));
        else if (p.later || p.text) throw new Error(`grid ${p.id}: "${p.later ? "later" : "text"}" is about the cells' text; give the grid "cells".`);
        if (p.fills && p.fills.length > n) throw new Error(`grid ${p.id}: ${p.fills.length} colours in "fills" for ${n} cells.`);
      }
      if ("table" in p) for (const [i, r] of p.rows.entries()) if (r.cells.length !== p.head.length) throw new Error(`table ${p.id}: row ${i + 1} ("${r.label}") has ${r.cells.length} cells under ${p.head.length} headers.`);
    }
    for (const p of geo.parts) {
      if (!("blocks" in p)) continue;
      const row = p.rows[0]!;
      const m = new BlocksModel(p.id, row.id, p.blocks, row.pieces as Record<string, number>, { squares: p.squares, point: p.point, counts: p.counts, ink: row.ink, inks: row.inks as Record<string, string> | undefined, lines: p.lines });
      if (m.digits.overflow) throw new Error(`blocks ${p.id}: the pieces add up to more than the chart's places can show.`);
      this.blocks.set(p.id, m);
    }
    for (const p of geo.parts) if ("tape" in p) {
      if (geo.stretch) throw new Error(`tape ${p.id}: a stretched graph has no one scale for lengths. Give the tape a figure of its own.`);
      this.tapes.set(p.id, new TapeModel(p.id, p.rows, p.limits, p.upright));
    }
    for (const p of geo.parts) if (isSolid(p)) {
      for (const n of [p.at, p.slice?.beside]) if (n && !geo.points[n]) throw new Error(`solid ${p.id}: no point named ${n}.`);
      this.solids.set(p.id, new SolidView(p, { svg, div, tex, num: (v) => fmtNum(v, 2), emph: emphInk, ink: INK, fill: FILL }, this.labels));
    }
    for (const p of geo.parts) if ("network" in p) {
      if (p.at && !geo.points[p.at]) throw new Error(`network ${p.id}: no point named ${p.at}.`);
      this.nets.set(p.id, new NetworkView(p, { svg, div, tex, prose, ink: INK, fill: FILL, glow: lightAt }, this.labels));
    }
    const thingParts = geo.parts.filter((p): p is ThingsPart => "things" in p);
    if (thingParts.length) {
      const cells = new Map(this.grids().map((g) => [g.id, g.grid[0] * g.grid[1]]));
      const specs = thingParts.map((p) => {
        const g = groupOf(p as unknown as Record<string, unknown>, cells);
        if (typeof g === "string") throw new Error(g);
        this.thingGroups.set(p.id, { p, layout: p.in ? undefined : groupLayout({ id: p.id, arrange: p.arrange, slots: g.slots, perRow: p.perRow, seed: p.seed, size: p.size }) });
        return g;
      });
      this.thingsModel = new ThingsModel(specs);
      for (const n of [...this.thingsModel.groups.keys(), ...this.thingsModel.things.keys()])
        if (geo.points[n] || geo.parts.some((q) => q.id === n && !("things" in q))) throw new Error(`"${n}" names both a thing and a point or another part. Rename one.`);
    }
    for (const p of geo.parts) if ("cards" in p) this.cards.set(p.id, new CardsModel(p));
    for (const p of geo.parts) if ("sets" in p) this.sets.set(p.id, new SetsModel(p));
    this.view0 = geo.view ?? [0, 0, 1, 1];
    this.planMatrices(entriesList);
    for (const e of entriesList) this.addEntry(e);
    // naming a cell never brings its grid on: say so, or the beat shows nothing
    for (const g of this.grids()) {
      const shown = (id?: string) => !!id && (this.fades.get(id) ?? []).some((f) => f.kind === "show" || f.kind === "draw");
      if (!g.start && !shown(g.id) && !shown(g.group) && [...this.fades.keys(), ...this.tints.keys()].some((k) => k.startsWith(`${g.id}.`)))
        this.issues.push(`grid ${g.id}: its cells are named, but the grid itself is never shown. Give it "start": true or show "${g.id}" first.`);
    }
    for (const p of geo.parts) {
      if (!("matrix" in p) || p.start) continue;
      if (![p.id, p.group].some((id) => id && (this.fades.get(id) ?? []).some((f) => f.kind === "show" || f.kind === "draw")))
        this.issues.push(`matrix ${p.id} is never shown. Give it "start": true or show "${p.id}"; its entries can still wait ("later").`);
    }
    // every trade is known now: columns take the width of the widest pile they ever hold,
    // and at least the room their names need at the scale the pulled-back chart will have
    for (const m of this.blocks.values()) {
      for (let k = 0; k < 3; k++) {
        const v = chartView(m.layouts[0]!);
        m.fitHeaders(Math.min(box.w / (v[2] - v[0]), box.h / (v[3] - v[1])));
      }
    }
    this.arrangeTapes();
    if (!geo.view) {
      const fp = geo.parts.find((p): p is Blocks => "blocks" in p && !!p.focus);
      this.view0 = fp ? this.blockView(fp, `${fp.id}.${fp.focus}`, 0) : this.fit();
    }
    this.arrangeCards();
    this.arrangeSets();
    // a zoom's window depends on the final layout, so it is worked out last
    let prevTo = this.view0;
    for (const v of this.views) {
      if (v.lazy) v.to = v.lazy();
      v.from = prevTo;
      prevTo = v.to;
    }
    // dots and type keep their size in pixels, so a network is planned at the smallest scale the shot shows
    const smallest = [this.view0, ...this.views.map((v) => v.to)].map((v) => this.px(0, v)).sort((a, b) => a.s - b.s)[0]!;
    for (const n of this.nets.values()) n.plan((d) => smallest.map(this.netPlace(n, d, 0)));
    for (const p of geo.parts) this.build(p);
    const laid = [...this.solids.values()].filter((v) => v.p.slice?.beside).map((v) => ({ v, y: this.base(v.p.slice!.beside!)[1], h: v.spare!.h }));
    for (const a of laid) a.v.spare!.h = Math.max(...laid.filter((b) => Math.abs(a.y - b.y) < 1e-9).map((b) => b.h));
    this.matrixView?.buildWorks();
    // things paint above every other part: a frame, a plate or a line never covers one
    if (this.thingLayer) this.layer.appendChild(this.thingLayer);
    this.size = (Math.abs(this.view0[2]! - this.view0[0]!)) / box.w;
  }
  /**
   * A tape's text is set in pixels and its bars in units, so its rows are laid
   * out at the scale the figure will have; without a view, that scale follows
   * from the layout. A few rounds settle it.
   */
  arrangeTapes() {
    const parts = this.geo.parts.filter((p): p is TapePart => "tape" in p);
    if (!parts.length) return;
    const views = parts.map((p) => {
      const v = new TapeView(p, this.tapes.get(p.id)!, { tex, prose, ink: INK, layer: this.layer, labels: this.labels });
      this.tapeViews.set(p.id, v);
      return v;
    });
    const scaleOf = (v: number[]) => Math.min(this.box.w / (v[2]! - v[0]!), this.box.h / (v[3]! - v[1]!));
    let s = this.geo.view ? scaleOf(this.geo.view) : this.box.w / (1.14 * Math.max(...parts.map((p) => p.w)));
    const share = (this.box.h * 0.84 - FOOT * (views.length - 1)) / views.length, view = this.geo.view;
    for (let i = 0; i < 12; i++) {
      // inside an author's view, a tape has the room from its corner down to the view's foot
      for (const v of views) v.arrange(s, view ? Math.max(80, Math.min(this.box.h, (this.base(v.p.tape)[1] - view[1]) * s)) : share);
      if (this.geo.view) break;
      const next = scaleOf(this.fit());
      if (Math.abs(next - s) < 0.01) break;
      s = next;
    }
    // names that do not fit side by side are the author's to fix
    for (const v of views) for (const m of v.layout.issues) this.tableIssues.add(m);
  }
  /** Lay out each cards part in the room it has, once every move is known. */
  arrangeCards() {
    for (const p of this.geo.parts) {
      if (!("cards" in p)) continue;
      if (this.geo.stretch) throw new Error(`cards ${p.id}: a stretched graph squeezes its card. Give the cards a figure of their own.`);
      const v = new CardsView(p, this.cards.get(p.id)!, { prose, layer: this.layer, labels: this.labels, struck: STRUCK });
      this.cardViews.set(p.id, v);
      const { s } = this.px(0, this.view0), room = this.cardsRoom(p);
      this.issues.push(...v.arrange(s, room.w, room.h), ...v.unseen((t) => (ids, start) => this.chainState(ids, start, t)));
    }
  }
  /** The room a cards part has, in pixels of the opening view: what the author gave, or the whole figure inside its margin. */
  cardsRoom(p: CardsPart) {
    const { s } = this.px(0, this.view0), edge = Math.min(this.box.w, this.box.h) * 0.065;
    return p.at ? { w: p.w! * s, h: p.h! * s } : { w: this.box.w - 2 * edge, h: this.box.h - 2 * edge };
  }
  /** A cards part's corner on the card at t. Cards that fill the figure are centred in it. */
  cardsAt(p: CardsPart, t: number): P {
    if (p.at) return this.px(t).map(this.at(p.at, t));
    const l = this.cardViews.get(p.id)!.layout, a = this.px(0, this.view0), v = this.view0;
    const corner: P = [(this.box.w - l.w) / 2, (this.box.h - l.h) / 2], o = a.map([v[0]!, v[3]!]);
    return this.px(t).map([v[0]! + (corner[0] - o[0]) / a.s, v[3]! - (corner[1] - o[1]) / a.s]);
  }
  /** Lay out each sets part in the room it has, once every move is known. */
  arrangeSets() {
    for (const p of this.geo.parts) {
      if (!("sets" in p)) continue;
      if (this.geo.stretch) throw new Error(`sets ${p.id}: a stretched graph would squash the circles. Give the sets a figure of their own.`);
      const v = new SetsView(p, this.sets.get(p.id)!, {
        tex, prose, layer: this.layer, labels: this.labels,
        tint: (key, t) => ({ fill: this.tinted("transparent", [key], t), ink: this.inkOver("none", [key], t) }),
      });
      this.setViews.set(p.id, v);
      const { s } = this.px(0, this.view0), edge = this.setsEdge();
      this.issues.push(...v.arrange(s, p.at ? p.w! * s : this.box.w - 2 * edge, p.at ? p.h! * s : this.box.h - 2 * edge), ...v.unseen((t) => (ids, start) => this.chainState(ids, start, t)));
    }
  }
  /** The margin round sets that fill the figure. */
  setsEdge() { return Math.min(this.box.w, this.box.h) * 0.065; }
  /** A sets part's corner on the card at t. */
  setsAt(p: SetsPart, t: number): P {
    if (p.at) return this.px(t).map(this.at(p.at, t));
    const a = this.px(0, this.view0), v = this.view0, o = a.map([v[0]!, v[3]!]), edge = this.setsEdge();
    return this.px(t).map([v[0]! + (edge - o[0]) / a.s, v[3]! - (edge - o[1]) / a.s]);
  }
  /** An action on sets. True when it was, and nothing is left to do. */
  setsEntry(e: Entry, targets: string[]): boolean {
    const a = e.a as any, m = targets.map((n) => this.sets.get(n.split(".")[0]!)).find((x) => x);
    if (!m) {
      if (a.do === "move" && a.target) throw new Error(`move "${a.target}": no sets part has that name. Everything else moves by its "points".`);
      return false;
    }
    if (["show", "hide", "draw", "highlight", "dim", "tint"].includes(a.do)) {
      for (const n of targets) {
        if (this.sets.get(n.split(".")[0]!) !== m) continue;
        const sub = m.check(n, a.do);
        if (["show", "hide", "draw", "dim"].includes(a.do) && !m.sets.includes(sub) && m.regionsOf(sub).length)
          throw new Error(`${a.do} "${n}": a region is always there. Highlight or tint it. Sets, members and counts are shown, hidden and dimmed.`);
      }
      return false;
    }
    if (a.do === "send") {
      if (Array.isArray(a.to)) throw new Error(`send "${targets.join(", ")}": members go to one region. Use a send for each.`);
      e.dur = m.send(targets, a.to, e.t0, a.dur ?? 0.9);
    } else if (a.do === "move") {
      if (a.dur === undefined) e.dur = 1.8;
      m.move(a.target, a, e.t0, e.dur);
    } else throw new Error(`${a.do} "${targets.join(", ")}": a set's members are sent, its circles are moved, its regions are tinted; all are shown, hidden and highlighted.`);
    return true;
  }
  fit() {
    // matrices alone fill their card
    if (this.matrices && this.geo.parts.every((p) => "matrix" in p)) {
      const { x, y, w, h } = this.matrixBox(0, true), pad = 0.035 * Math.max(w, h);
      return [x - pad, y - pad, x + w + pad, y + h + pad];
    }
    // a point beside a network's dot is placed in pixels, once the view is known; the network's own extent covers it
    const onNet = (k: string) => { const d = this.geo.points[k]!; return !Array.isArray(d) && "anchor" in d && this.nets.has(d.anchor[0]); };
    const pts = Object.keys(this.geo.points).filter((k) => !this.riders.has(k) && !onNet(k)).map((k) => this.base(k));
    for (const n of this.nets.values()) {
      const c: P = n.p.at ? this.base(n.p.at) : [0, 0];
      for (const q of n.extent()) pts.push([c[0] + q[0], c[1] + q[1]]);
    }
    for (const g of this.grids()) {
      const a = this.base(g.at), [cw, ch] = cellSize(g);
      pts.push(a, [a[0] + g.grid[0] * cw, a[1] - g.grid[1] * ch]);
    }
    for (const m of this.blocks.values()) {
      const v = chartView(m.layouts[0]!);
      pts.push([v[0], v[1]], [v[2], v[3]]);
    }
    for (const { p, layout } of this.thingGroups.values()) {
      if (!layout) continue;
      const a = this.base(p.at!);
      // a live count sits under the group: about one thing's height
      pts.push(a, [a[0] + layout.w, a[1] - layout.h - (p.count ? layout.thing : 0)]);
    }
    // labels keep their size in pixels: room for them at about the scale the picture will have
    const spread = (k: 0 | 1, list: P[]) => Math.max(...list.map((p) => p[k])) - Math.min(...list.map((p) => p[k]));
    const bare = [...this.solids.values()].flatMap((v) => { const { own, flat } = v.extent(Infinity), a = this.base(v.p.at), b = flat ? this.base(v.p.slice!.beside!) : a; return [...own.map((q): P => [a[0] + q[0], a[1] + q[1]]), ...(flat ?? []).map((q): P => [b[0] + q[0], b[1] + q[1]])]; });
    const scale = bare.length ? 0.7 * Math.min(this.box.w / spread(0, [...pts, ...bare]), this.box.h / spread(1, [...pts, ...bare])) : 1;
    for (const v of this.solids.values()) {
      const { own, flat } = v.extent(scale), a = this.base(v.p.at);
      for (const q of own) pts.push([a[0] + q[0], a[1] + q[1]]);
      if (flat) { const b = this.base(v.p.slice!.beside!); for (const q of flat) pts.push([b[0] + q[0], b[1] + q[1]]); }
    }
    if (this.matrices) { const b = this.matrixBox(0, true); pts.push([b.x, b.y], [b.x + b.w, b.y + b.h]); }
    for (const p of this.geo.parts) {
      if ("bar" in p) {
        const a = this.base(p.bar);
        pts.push([a[0] - 3.5, a[1] - p.h - 4.6], [a[0] + p.w + 1.1, a[1] + 2.1]);
      }
      if ("tape" in p) {
        const a = this.base(p.tape);
        pts.push(a, [a[0] + p.w, a[1] - this.tapeViews.get(p.id)!.tall]);
      }
      if (!("table" in p) && !("mosaic" in p)) continue;
      const b = "table" in p ? tableBox(this.tableSpec(p, 0, true)) : slabBox(this.mosaicSpec(p, 0, true), 1);
      const whole = "table" in p ? b : { x: this.base(p.mosaic)[0], y: this.base(p.mosaic)[1] - p.h, w: p.w, h: p.h };
      pts.push([whole.x, whole.y], [whole.x + whole.w, whole.y + whole.h]);
    }
    for (const c of this.curves.values()) pts.push(...(curveBox(c) ?? []));
    for (const p of this.geo.parts) {
      // the angles are named outside the last circle
      const k = "axes" in p && p.axes === "polar" ? p.r * (p.angles === "none" ? 1 : 1.12) : "circle" in p && p.through ? this.radiusOf(p, 0, true) : 0;
      if (!k) continue;
      const c: P = "circle" in p ? this.base(p.circle) : [0, 0];
      pts.push([c[0] - k, c[1] - k], [c[0] + k, c[1] + k]);
    }
    for (const p of this.geo.parts) if ("cards" in p && p.at) { const a = this.base(p.at); pts.push(a, [a[0] + p.w!, a[1] - p.h!]); }
    // cards alone fill the figure: any window will do
    if (!pts.length && this.cards.size) return [0, 0, this.box.w / 100, this.box.h / 100];
    for (const p of this.geo.parts) if ("sets" in p && p.at) { const a = this.base(p.at); pts.push(a, [a[0] + p.w!, a[1] - p.h!]); }
    // sets alone fill the figure: any window will do
    if (!pts.length && this.sets.size) return [0, 0, this.box.w / 100, this.box.h / 100];
    if (!pts.length) throw new Error("The figure has nothing to fit a view to.");
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    // a tape's labels already have their room in it, and a phone needs the width
    const pad = (this.tapeViews.size ? 0.07 : 0.12) * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
  }
  base(name: string): P {
    const d = this.geo.points[name];
    if (!d) throw new Error(`No point named ${name}`);
    if (Array.isArray(d)) return d as P;
    if ("mid" in d) {
      const a = this.base(d.mid[0]), b = this.base(d.mid[1]);
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    }
    if ("on" in d && "x" in d) return [d.x, this.fn(d.on)(d.x)];
    if ("on" in d && "t" in d) return this.curves.get(d.on)!.at(this.tOf(name, -Infinity));
    if ("on" in d) { const c = this.circleOf(d.on)!; return onCircle(this.base(c.circle), this.radiusOf(c, 0, true), d.deg); }
    if ("foot" in d) return [this.base(d.foot)[0], 0];
    if ("cell" in d) return this.cellAt(d.cell[0], d.cell[1], 0, true);
    if ("anchor" in d) return this.anchorAt(d.anchor[0], d.anchor[1], 0, true);
    const a = this.base(d.along[0]), b = this.base(d.along[1]);
    return [a[0] + (b[0] - a[0]) * d.t, a[1] + (b[1] - a[1]) * d.t];
  }
  /** A table's geometry at t (its corner point may move). */
  tableSpec(p: TablePart, t: number, still = false): TableSpec {
    return { at: still ? this.base(p.at) : this.at(p.at, t), cols: p.head.length, rows: p.rows.length, cell: p.cell, labelW: p.labelW };
  }
  mosaicSpec(p: MosaicPart, t: number, still = false): MosaicSpec {
    return { at: still ? this.base(p.mosaic) : this.at(p.mosaic, t), w: p.w, h: p.h, slice: p.slice, groups: p.groups };
  }
  barSpec(p: BarPart, t: number, still = false): BarSpec {
    return { at: still ? this.base(p.bar) : this.at(p.bar, t), w: p.w, h: p.h, whole: p.whole, divisions: p.divisions };
  }
  /**
   * The figure's matrices and what is done to them, in the order of time. The
   * whole plan is known before anything is laid out, so every width and the
   * bench's room are there from the first frame.
   */
  planMatrices(entries: Entry[]) {
    // two cards that change places are the cards' own (cardsEntry)
    const list = entries.filter((e) => e.a.do !== "swap" || ![e.a.target].flat().some((n) => this.geo.parts.some((p) => "cards" in p && p.id === n.split(".")[0])));
    const parts = this.geo.parts.filter((p): p is MatrixPart => "matrix" in p);
    if (!parts.length) {
      const lost = list.find((e) => MATRIX_ACTS.includes(e.a.do));
      if (lost) throw new Error(`"${lost.a.do}" works on a matrix${lost.a.do === "swap" ? " or on cards" : ""}, and this figure has no part of that name.`);
      return;
    }
    if (this.geo.stretch) throw new Error(`matrix ${parts[0]!.id}: a matrix cannot share a stretched graph.`);
    const stray = parts.slice(1).find((p) => p.at || p.size);
    if (stray) throw new Error(`matrix ${stray.id}: the kit lays the matrices out together. Give "at" and "size" to the first one, ${parts[0]!.id}.`);
    if (this.geo.parts.length > parts.length && !parts[0]!.at) throw new Error(`matrix ${parts[0]!.id}: beside other parts, say where the matrices go: "at" (a point, their top-left corner) and "size" (one entry's height) on ${parts[0]!.id}.`);
    const m = (this.matrices = new Matrices(parts as MatrixInput[]));
    const targets = (x: string | string[]) => (Array.isArray(x) ? x : [x]);
    const isMatrix = (x: string) => m.mats.has(x.split(".")[0]!);
    const land = (key: string, t0: number) => { if (!this.fades.has(key)) this.fades.set(key, []); this.fades.get(key)!.push({ kind: "show", t0, dur: 0.01 }); };
    for (const e of list) {
      const a = e.a;
      if (a.do === "multiply") {
        e.dur = m.multiply(a, e.t0, e.dur, e.words);
        const to = m.works.at(-1)!.land;
        if (to) land(`${to.id}.${to.place.join(".")}`, to.t0 + to.dur);
      } else if (a.do === "swap") m.swap(targets(a.target), e.t0, e.dur);
      else if (a.do === "negate") m.negate(targets(a.target), e.t0, e.dur);
      else if (a.do === "divide") m.divide(targets(a.target), a.by, e.t0, e.dur);
      else if (a.do === "hide") for (const n of targets(a.target)) { if (isMatrix(n) && n.endsWith(".work")) m.clear(e.t0); }
      else if (a.do === "send" && targets(a.to).some(isMatrix)) this.planArrival(a, e, m);
    }
    m.layout();
    this.matrixView = new MatricesView(m, {
      svg, div, tex, prose, ease, emphInk, roundRect, INK, FILL,
      state: (ids, start, t) => this.chainState(ids, start, t),
      lights: list.flatMap((e) => (e.a.do === "highlight" ? targets(e.a.target) : [])),
      tinted: (key, t) => (this.tints.has(key) ? { fill: this.tinted("none", [key], t), ink: this.inkOver("none", [key], t) } : undefined),
      givens: (id) => this.givens.get(id) ?? [],
    }, this.labels);
  }
  /** `send` an equation of the board into a matrix. The film finds the line and flies the entries (`Film.drawArrivals`). */
  planArrival(a: Extract<Action, { do: "send" }>, e: Entry, m: Matrices) {
    const tos = Array.isArray(a.to) ? a.to : [a.to], what = `send "${a.target}" to ${tos.join(", ")}`;
    if (Array.isArray(a.target)) throw new Error(`${what}: send one equation at a time, by its line's id.`);
    const line = this.lines?.(a.target);
    if (!line) throw new Error(`${what}: no "write" line on the board has the id "${a.target}" by then.`);
    const letters = [...m.mats.values()].find((x) => x.n === 1 && x.tokens.every((k) => /^[A-Za-z](_\w)?$/.test(k.texts[0]!.tex)));
    const vars = a.vars ?? letters?.tokens.map((k) => k.texts[0]!.tex);
    if (!vars) throw new Error(`${what}: say the order of the unknowns: "vars": ["x", "y"].`);
    let read: ReturnType<typeof readEquation>;
    try { read = readEquation(line, vars); } catch (err) { throw new Error(`${what}: ${(err as Error).message}.`); }
    // one entry after another across the row, then the constant; the action's time is the whole run
    const flights: Omit<Arrival, "t0" | "dur" | "line">[] = [];
    for (const to of tos) {
      const [id, ...rest] = to.split("."), sub = rest.join("."), places = m.places(id!, sub, what), whole = /^row\./.test(sub) && places.length === vars.length && !(places.length === 1 && tos.length > 1 && flights.length);
      if (!whole && places.length !== 1) throw new Error(`${what}: ${to} has ${places.length} entries for ${vars.length} unknowns. Coefficients go to a row (A.row.1), the constant to one entry (B.1.1).`);
      places.forEach((place, i) => {
        const says = tokenTex(m.at(m.mat(id!, what), place, e.t0), e.t0), want = whole ? read.row[i]! : read.constant, value = readTerms(says);
        if (!value || !sameTerms(value, want)) throw new Error(`${what}: the line gives ${whole ? `${vars[i]} the coefficient` : "the constant"} ${[...want.values()].map((q) => (q.d === 1 ? q.n : `${q.n}/${q.d}`))[0] ?? 0}, but ${id}.${place.join(".")} says ${says}.`);
        flights.push({ id: id!, place, tex: says, letter: whole ? vars[i] : undefined });
      });
    }
    const each = e.dur, step = 0.4;
    flights.forEach((f, i) => {
      const arrival: Arrival = { ...f, line: a.target as string, t0: e.t0 + i * step, dur: each }, key = `${f.id}.${f.place.join(".")}`;
      this.arrivals.push(arrival);
      if (!this.fades.has(key)) this.fades.set(key, []);
      this.fades.get(key)!.push({ kind: "show", t0: arrival.t0 + each, dur: 0.01 });
    });
    e.dur = each + step * (flights.length - 1) + 0.05;
  }
  /** Where the matrices' own units sit on the figure at t: their top-left corner, and one entry's height. */
  matrixAt(t: number, still = false): { at: P; size: number } {
    const p = this.geo.parts.find((x): x is MatrixPart => "matrix" in x)!;
    return { at: p.at ? (still ? this.base(p.at) : this.at(p.at, t)) : [0, 0], size: p.size ?? 1 };
  }
  matrixBox(t: number, still = false): Box {
    const { at, size } = this.matrixAt(t, still), b = this.matrices!.box;
    return { x: at[0] + b.x * size, y: at[1] + b.y * size, w: b.w * size, h: b.h * size };
  }
  /** How the matrices' units map to the card at t. */
  matrixFrame(t: number, map: (q: P) => P, s: number) {
    const { at, size } = this.matrixAt(t);
    return { px: (q: P) => map([at[0] + q[0] * size, at[1] + q[1] * size]), u: size * s };
  }
  /** Where a network's dot is, in the figure's units. */
  netPlace(n: NetworkView, dot: string, t: number): P {
    const c: P = n.p.at ? this.at(n.p.at, t) : [0, 0], q = n.model.dot(dot)!.at;
    return [c[0] + q[0], c[1] + q[1]];
  }
  /** A named point of a table, a mosaic, a matrix, a bar, a solid or a network. */
  anchorAt(id: string, name: string, t: number, still = false): P {
    const p = this.geo.parts.find((x) => x.id === id);
    if (!p) throw new Error(`anchor: no part is named ${id}`);
    if ("table" in p) return tableAnchor(this.tableSpec(p, t, still), name);
    if ("matrix" in p) { const { at, size } = this.matrixAt(t, still), q = this.matrices!.anchor(id, name); return [at[0] + q[0] * size, at[1] + q[1] * size]; }
    if ("mosaic" in p) return mosaicAnchor(this.mosaicSpec(p, t, still), name);
    if ("bar" in p) return barAnchor(this.barSpec(p, t, still), name, shadedAt(this.barShades.get(id) ?? [], t));
    if ("tape" in p) {
      const a = still ? this.base(p.tape) : this.at(p.tape, t), q = this.tapeViews.get(id)!.anchor(name, t);
      return [a[0] + q[0], a[1] + q[1]];
    }
    const solid = this.solids.get(id);
    if (solid) { const a = still ? this.base(solid.p.at) : this.at(solid.p.at, t), q = solid.anchor(name, still ? 0 : t); return [a[0] + q[0], a[1] + q[1]]; }
    const net = this.nets.get(id);
    if (net) {
      // planned in pixels, where a dot has its size; back to the figure's units
      const { map } = this.px(t, still ? this.view0 : undefined), o = map([0, 0]), u = map([1, 1]);
      const q = net.anchor(name, (d) => map(this.netPlace(net, d, still ? 0 : t)));
      return [(q[0] - o[0]) / (u[0] - o[0]), (q[1] - o[1]) / (u[1] - o[1])];
    }
    throw new Error(`anchor: ${id} is not a table, matrix, mosaic, bar, tape, solid or network`);
  }
  /** The circle part a point turns on. */
  circleOf(id: string) {
    const c = this.geo.parts.find((p) => p.id === id && "circle" in p);
    return c && "circle" in c ? c : undefined;
  }
  /** How far a point on a circle has turned at time t, in degrees: where it was placed, then every glide of it. */
  degOf(name: string, t: number) {
    const d = this.geo.points[name];
    if (!d || Array.isArray(d) || !("on" in d) || !("deg" in d)) throw new Error(`${name} is not a point on a circle`);
    return glided(d.deg, this.glides.filter((g) => g.name === name), t, ease);
  }
  /** Where a point on a curve in t has got to: where it was placed, then every glide of it. */
  tOf(name: string, t: number) {
    const d = this.geo.points[name];
    if (!d || Array.isArray(d) || !("on" in d) || !("t" in d)) throw new Error(`${name} is not a point on a curve in t`);
    return glided(onCurve(this.curves.get(d.on)!, constant(d.t, name), name), this.glides.filter((g) => g.name === name), t, ease);
  }
  /** A circle's radius now: its own, or the distance to the point it passes through. */
  radiusOf(c: CirclePart, t: number, still = false): number {
    if (!c.through) return c.r!;
    const o = still ? this.base(c.circle) : this.at(c.circle, t), q = still ? this.base(c.through) : this.at(c.through, t);
    return Math.hypot(q[0] - o[0], q[1] - o[1]);
  }
  /** Where a circle's arc starts and how far it runs, counterclockwise in degrees. A point that turns on this circle keeps counting, so a full turn is a full circle. */
  arcOf(c: CirclePart, t: number): { a: number; span: number } {
    let toward = false;
    const [a, b] = c.arc!.map((e) => {
      if (typeof e === "number") return e;
      const d = this.geo.points[e];
      if (d && !Array.isArray(d) && "on" in d && "deg" in d && d.on === c.id) return this.degOf(e, t);
      toward = true;
      return direction(this.at(c.circle, t), this.at(e, t));
    }) as [number, number];
    const span = b - a;
    return { a, span: toward || span < 0 ? ((span % 360) + 360) % 360 : span };
  }
  /** Circles through a point, arcs, curves in t and polar grids: what an author got wrong, said before anything is drawn. */
  checkCurves() {
    const { points, parts } = this.geo;
    const known = (n: string, where: string) => { if (!points[n]) throw new Error(`${where}: no point is named ${n}.`); };
    /** Every point a point is built from, through circles whose radius another point sets. */
    const reach = (n: string, seen: Set<string>): Set<string> => {
      const d = points[n];
      if (seen.has(n) || !d) return seen;
      seen.add(n);
      if (Array.isArray(d)) return seen;
      const c = "on" in d && "deg" in d ? this.circleOf(d.on) : undefined;
      const next = "mid" in d ? d.mid : "along" in d ? d.along : "foot" in d ? [d.foot] : c ? [c.circle, ...(c.through ? [c.through] : [])] : [];
      for (const m of next) reach(m, seen);
      return seen;
    };
    for (const p of parts) {
      if ("circle" in p) {
        if ((p.r === undefined) === (p.through === undefined)) throw new Error(`circle ${p.id}: give "r" (a radius) or "through" (a point it passes through), one of them.`);
        if (p.through) {
          known(p.through, `circle ${p.id}: through`);
          if (p.through === p.circle) throw new Error(`circle ${p.id}: it cannot pass through its own center, ${p.circle}.`);
          const from = reach(p.through, reach(p.circle, new Set()));
          for (const n of from) {
            const d = points[n]!;
            if (!Array.isArray(d) && "on" in d && d.on === p.id) throw new Error(`circle ${p.id}: its radius depends on ${n}, which sits on the circle itself. Pass it through a point that is placed without it.`);
          }
        }
        if (p.arc) {
          if (p.fill && p.fill !== "none") throw new Error(`circle ${p.id}: an arc is a line, so it takes no fill. Fill a sector with "sweep".`);
          const [a, b] = p.arc;
          for (const e of p.arc) if (typeof e === "string") known(e, `circle ${p.id}: arc`);
          if (typeof a === "number" && typeof b === "number" && (b <= a || b - a > 360)) throw new Error(`circle ${p.id}: an arc runs counterclockwise from its first angle to a larger one, at most 360 degrees on: [${a}, ${b < a ? b + 360 : a + 90}], not [${a}, ${b}].`);
        }
      }
      if ("plot" in p && p.upto && this.curves.has(p.id)) {
        const d = points[p.upto];
        if (!d || Array.isArray(d) || !("on" in d) || !("t" in d) || d.on !== p.id) throw new Error(`plot ${p.id}: "upto" must name a point on this curve, placed as { "on": "${p.id}", "t": 0 }; ${p.upto} is not one.`);
      }
      if ("axes" in p && p.axes === "polar") {
        if (this.geo.stretch) throw new Error(`axes ${p.id}: a polar grid needs true circles. Take "stretch" off the figure.`);
        this.polar.set(p.id, polarGrid(p.id, p));
      }
    }
  }
  /** What @t, @deg or @r reads at time t. */
  curveValue(what: "t" | "deg" | "r", who: string, t: number): number {
    const c = this.circleOf(who);
    if (c) { if (what === "r") return this.radiusOf(c, t); }
    const d = this.geo.points[who], on = d && !Array.isArray(d) && "on" in d ? d : undefined;
    if (on && "t" in on) {
      const curve = this.curves.get(on.on)!, v = this.tOf(who, t);
      if (what === "t") return v;
      if (curve.r) return what === "r" ? curve.r(v) : (v * 180) / Math.PI;
    }
    if (on && "deg" in on && what === "deg") return this.degOf(who, t);
    throw new Error({
      t: `@t reads a point placed with t on a curve; ${who} is not one`,
      deg: `@deg reads a point on a polar curve or a circle; ${who} is not one`,
      r: `@r reads a point on a polar curve, or a circle by its id; ${who} is neither`,
    }[what]);
  }
  /** Where a point is at time t: its definition, then every move of it in order. */
  at(name: string, t: number, upto = Infinity): P {
    let v = this.placed(name, t);
    const mv = this.moves.filter((m) => m.name === name);
    for (let k = 0; k < mv.length && k < upto; k++) {
      const m = mv[k]!;
      if (t < m.t0) break;
      const from = (m.from ??= this.at(name, m.t0, k));
      const to = this.target(m.to, t);
      const u = ease((t - m.t0) / m.dur);
      v = [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u];
    }
    return v;
  }
  /** True while a point is part-way through a `move`, or the thing of that name is travelling between two places. */
  inFlight(name: string, t: number) {
    if (!this.geo.points[name] && this.thingsModel?.isThing(name)) return this.thingsModel.stateAt(name, t).flying;
    return this.moves.some((m) => m.name === name && t > m.t0 + 1e-6 && t < m.t0 + m.dur - 1e-6);
  }
  target(to: Target, t: number): P {
    if (Array.isArray(to)) return to;
    if (typeof to === "string") return this.at(to, t);
    return this.cellAt(to.cell[0], to.cell[1], t);
  }
  grids() {
    return this.geo.parts.filter((p): p is Grid => "grid" in p);
  }
  grid(id: string) {
    const g = this.grids().find((x) => x.id === id);
    if (!g) throw new Error(`No grid named ${id}`);
    return g;
  }
  /** The middle of cell n (from 1, row by row from the top-left). */
  cellAt(id: string, n: number, t: number, still = false): P {
    const g = this.grid(id), [cw, ch] = cellSize(g);
    if (n > g.grid[0] * g.grid[1]) throw new Error(`Grid ${id} has no cell ${n}`);
    const a = still ? this.base(g.at) : this.at(g.at, t);
    const c = (n - 1) % g.grid[0], r = Math.floor((n - 1) / g.grid[0]);
    return [a[0] + (c + 0.5) * cw, a[1] - (r + 0.5) * ch];
  }
  /** Where a seat is at time t, and how wide a thing sitting there is, in the figure's units. */
  seatAt(seat: Seat, t: number): { c: P; size: number } {
    const g = this.thingGroups.get(seat.group)!;
    if (g.p.in) {
      const [cw, ch] = cellSize(this.grid(g.p.in));
      return { c: this.cellAt(g.p.in, (g.p.from ?? 1) + seat.slot, t), size: IN_CELL * Math.min(cw, ch) };
    }
    const a = this.at(g.p.at!, t), q = g.layout!.slots[seat.slot]!;
    return { c: [a[0] + q[0], a[1] - q[1]], size: g.layout!.thing };
  }
  /** A thing at time t: its state, its centre and its width. On its seat, or on the straight line between two seats. */
  thingAt(name: string, t: number) {
    const st = this.thingsModel!.stateAt(name, t);
    const a = this.seatAt(st.from, t), b = st.to === st.from ? a : this.seatAt(st.to, t);
    const size = a.size + (b.size - a.size) * st.u;
    const c: P = [a.c[0] + (b.c[0] - a.c[0]) * st.u + st.drift[0] * size * DRIFT.widths, a.c[1] + (b.c[1] - a.c[1]) * st.u + st.drift[1] * size * DRIFT.widths];
    return { st, c, size };
  }
  /** How many things sit in a group, or how many dots and things sit in a grid's cells: one counts once it has landed. */
  countIn(id: string, t: number) {
    if (this.thingsModel?.groups.has(id)) return this.thingsModel.countAt(id, t);
    const g = this.grid(id), [cw, ch] = cellSize(g), a = this.at(g.at, t);
    // things in this grid's cells: a cell counts once for whatever is in it, so a cookie
    // traded for a counter in the same cell (one fades out as the other fades in) stays one
    const held = this.thingsModel?.seatedAt(t).flatMap((s) => {
      const tg = this.thingGroups.get(s.seat.group)!;
      return tg.p.in === id ? [{ cell: (tg.p.from ?? 1) - 1 + s.seat.slot, o: s.o }] : [];
    });
    const cells = new Map<number, number>();
    for (const h of held ?? []) cells.set(h.cell, (cells.get(h.cell) ?? 0) + h.o);
    let n = 0;
    for (const e of this.parts) {
      if (!("dot" in e.p)) continue;
      const o = this.opacity(e.p, t).o;
      if (!held?.length && o < 0.5) continue;
      const q = this.at(e.p.dot, t);
      const x = (q[0] - a[0]) / cw - 0.5, y = (a[1] - q[1]) / ch - 0.5;
      const c = Math.round(x), r = Math.round(y);
      if (!(c >= 0 && r >= 0 && c < g.grid[0] && r < g.grid[1] && Math.hypot(x - c, y - r) < 0.2)) continue;
      if (held?.length) cells.set(r * g.grid[0] + c, (cells.get(r * g.grid[0] + c) ?? 0) + o);
      else n++;
    }
    for (const o of cells.values()) if (o >= 0.5) n++;
    return n;
  }
  placed(name: string, t: number): P {
    const d = this.geo.points[name];
    // a label can ride a thing: its name is a place too
    if (!d && this.thingsModel?.isThing(name)) return this.thingAt(name, t).c;
    if (!d) throw new Error(`No point named ${name}`);
    if (Array.isArray(d)) return d as P;
    if ("cell" in d) return this.cellAt(d.cell[0], d.cell[1], t);
    if ("mid" in d) {
      const a = this.at(d.mid[0], t), b = this.at(d.mid[1], t);
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    }
    if ("on" in d && "x" in d) {
      const x = glided(d.x, this.glides.filter((g) => g.name === name), t, ease);
      return [x, this.fn(d.on)(x)];
    }
    if ("on" in d && "t" in d) return this.curves.get(d.on)!.at(this.tOf(name, t));
    if ("on" in d) {
      const c = this.circleOf(d.on)!;
      return onCircle(this.at(c.circle, t), this.radiusOf(c, t), this.degOf(name, t));
    }
    if ("foot" in d) return [this.at(d.foot, t)[0], 0];
    if ("anchor" in d) return this.anchorAt(d.anchor[0], d.anchor[1], t);
    const a = this.at(d.along[0], t), b = this.at(d.along[1], t);
    return [a[0] + (b[0] - a[0]) * d.t, a[1] + (b[1] - a[1]) * d.t];
  }
  fn(id: string) {
    const f = this.fns.get(id);
    if (!f) throw new Error(`No plot named ${id}`);
    return f;
  }
  /** The chart a dotted target belongs to. */
  blockModel(target: string, what: string) {
    const m = this.blocks.get(target.split(".")[0]!);
    if (!m) throw new Error(`${what} "${target}": no blocks part is named ${target.split(".")[0]}.`);
    return m;
  }
  /** The view that frames a chart (its id) or one piece of it, with room for the labels tied to that piece. */
  blockView(p: Blocks, target: string, t: number): number[] {
    const m = this.blockModel(target, "zoom");
    if (target === p.id) return chartView(m.layouts[m.stateIndexAt(t)]!);
    const on = target.slice(p.id.length + 1);
    const dirs = (p.labels ?? []).filter((l) => l.on === on || l.on.startsWith(on + ".")).map((l) => l.dir ?? "n");
    return zoomView(m.boxOf(target, t), dirs);
  }
  /**
   * A network plans its own actions, and lengthens a walk to its own pace. What
   * is left of the action for the figure's other parts comes back, or null.
   */
  netEntry(e: Entry): Action | null {
    const a = e.a as any, own = a.do === "take" || a.do === "skip" || a.do === "reverse" || a.do === "walk";
    if (!this.nets.size && !own) return e.a;
    if (a.target === undefined) return e.a;
    const at = { t0: e.t0, dur: e.dur, end: e.highlightEnd ?? e.beatEnd, set: a.dur !== undefined };
    const rest: string[] = [];
    for (const n of Array.isArray(a.target) ? a.target as string[] : [a.target as string]) {
      const [id, ...sub] = n.split(".");
      const net = this.nets.get(id!), group = net ? [] : [...this.nets.values()].filter((x) => (x.p as NetworkPart).group === n);
      if (!net && own) throw new Error(`${a.do} "${n}": no network is named ${id}.`);
      if (net && !own && !["show", "hide", "draw", "highlight", "tint"].includes(a.do)) throw new Error(`${a.do} "${n}": ${id} is a network. Its links are taken, skipped and reversed, its dots and regions tinted, and a marker walks it; move it whole by its "at" point.`);
      for (const x of net ? [net] : group) e.dur = x.model.apply({ ...a, target: sub.join(".") } as NetAction, at);
      if (!net && (!group.length || this.geo.parts.some((q) => q.group === n && !("network" in q)))) rest.push(n);
    }
    return rest.length ? { ...a, target: Array.isArray(a.target) ? rest : rest[0] } as Action : null;
  }
  addEntry(e: Entry) {
    const a = this.netEntry(e) as any;
    if (!a) return;
    const list = (x: string | string[]) => (Array.isArray(x) ? x : [x]);
    if (this.cardsEntry(e, a.target === undefined ? [] : list(a.target))) return;
    // a matrix's own actions were planned before the figure was laid out (planMatrices)
    if (MATRIX_ACTS.includes(a.do) || (a.do === "send" && list(a.to).some((x) => this.matrices?.mats.has(x.split(".")[0]!)))) return;
    if (this.tapes.size && this.tapeEntry(e, list(a.target ?? []))) return;
    if (this.setsEntry(e, a.target === undefined ? [] : list(a.target))) return;
    if (a.do === "arrive" || a.do === "count" || a.do === "send" || a.do === "leave") {
      if (!this.thingsModel) throw new Error(`"${a.do}" acts on things, but this figure has no things part.`);
      // the plan owns the timing: one thing after another, or each on its counted word
      e.dur = this.thingsModel.apply(a, { t0: e.t0, beatEnd: e.hold ?? e.beatEnd, run: e.run });
    } else if (a.do === "slice" || a.do === "lean" || a.do === "fill" || (a.do === "partition" && this.solids.has(a.target))) {
      for (const n of list(a.target)) {
        const v = this.solids.get(n);
        if (!v) throw new Error(`${a.do} "${n}": no solid has that name.`);
        if (a.do === "partition" && (a.into === undefined || a.name !== undefined || a.rest !== undefined)) throw new Error(`partition ${n}: a solid is parted "into" equal layers. "size", "name" and "rest" belong to a tape's piece.`);
        v.model.apply(a, { t0: e.t0, dur: e.dur });
      }
    } else if (a.do === "partition" || a.do === "shade") {
      const p = this.geo.parts.find(x => x.id === a.target);
      if (!p || !("bar" in p)) throw new Error(`${a.do}: ${a.target} is not a bar.`);
      if (a.do === "partition") {
        if (typeof a.into !== "number" || a.name !== undefined || a.rest !== undefined) throw new Error(`partition ${a.target}: a bar is cut "into" equal parts. "size", "name" and "rest" belong to a tape's piece.`);
        if (!this.barCuts.has(p.id)) this.barCuts.set(p.id, []);
        this.barCuts.get(p.id)!.push({ t0: e.t0, dur: e.dur, into: a.into });
      } else {
        shareBox(this.barSpec(p, e.t0, true), a.from ?? 0, a.to);
        if (!this.barShades.has(p.id)) this.barShades.set(p.id, []);
        this.barShades.get(p.id)!.push({ t0: e.t0, dur: e.dur, from: a.from ?? 0, to: a.to });
      }
    } else if (a.do === "cut") {
      this.blockModel(a.target, "cut").cut(a.into, e.t0, e.dur);
    } else if (a.do === "split") {
      const m = this.blockModel(a.target, "split");
      if (a.into) throw new Error(`split "${a.target}": "into" cuts a tape's piece; base-ten blocks split into ten of the next place.`);
      const parts = a.target.split(".");
      if (parts.length !== 3 || parts[1] !== m.rowId) throw new Error(`split "${a.target}": name a pile, like ${m.chartId}.${m.rowId}.tenths.`);
      // one split may be slowed with `dur`; a run of `n` keeps its quick cuts and spends `dur` on the whole run
      const n = a.n ?? 1, each = Math.min(n > 1 ? 0.9 : TRADE_MAX, e.dur), step = n > 1 ? (a.dur === undefined ? 0.45 : Math.max(0, (e.dur - each) / (n - 1))) : 0;
      if (a.dur === undefined) e.dur = each + step * (n - 1);
      m.split(parts[2] as Place, n, e.t0, each, step);
    } else if (a.do === "join") {
      const m = this.blockModel(a.target, "join");
      const parts = a.target.split(".");
      if (parts.length !== 3 || parts[1] !== m.rowId) throw new Error(`join "${a.target}": name a pile, like ${m.chartId}.${m.rowId}.tens.`);
      // each join finishes before the next begins; `dur` is the whole run
      const n = a.n ?? 1, each = Math.min(TRADE_MAX, a.dur === undefined ? e.dur : e.dur / n);
      e.dur = each * n;
      // a join that cannot be made is left out and reported: the chart still draws, so the author sees what is there
      try { m.join(parts[2] as Place, n, e.t0, each); } catch (err) { this.issues.push(`join "${a.target}": ${(err as Error).message.replace(/^blocks: /, "")}`); }
    } else if (a.do === "zoom") {
      const p = this.geo.parts.find((x) => "blocks" in x && x.id === a.target.split(".")[0]) as Blocks | undefined;
      if (!p) throw new Error(`zoom "${a.target}": no blocks part is named ${a.target.split(".")[0]}.`);
      this.blockModel(a.target, "zoom").boxOf(a.target, e.t0); // a clear error now if the target does not exist then
      if (a.target === p.id && !this.frameFrom.has(p.id)) this.frameFrom.set(p.id, { t0: e.t0, dur: e.dur });
      this.views.push({ t0: e.t0, dur: e.dur, from: this.view0, to: this.view0, lazy: () => this.blockView(p, a.target, e.t0) });
    } else if (a.do === "given") {
      const [id, ...rest] = (a.target as string).split(".");
      const p = this.geo.parts.find((x) => x.id === id);
      if (!p || (!("table" in p) && !("mosaic" in p) && !("grid" in p) && !("matrix" in p))) throw new Error(`given "${a.target}": no table, matrix, mosaic or grid is named ${id}.`);
      const target = rest.length ? rest.join(".") : null;
      if (target !== null) {
        if ("table" in p) tableRegion(this.tableSpec(p, e.t0, true), target);
        else if ("grid" in p) runOf(id, target, gridSize(p));
        else if ("matrix" in p) this.matrices!.places(id!, target, "given");
        else {
          const m = target.match(/^slab\.(\d+)$/);
          if (!m) throw new Error(`given "${a.target}": a mosaic is restricted to a slab (${id}.slab.1), or released with "${id}".`);
          slabBox(this.mosaicSpec(p, e.t0, true), Number(m[1]));
        }
      }
      if (!this.givens.has(id)) this.givens.set(id, []);
      this.givens.get(id)!.push({ t0: e.t0, dur: e.dur, target });
    } else if (a.do === "glide") {
      const d = this.geo.points[a.point];
      if (!d || Array.isArray(d) || !("on" in d)) throw new Error(`glide needs a point on a plot or a circle; ${a.point} is not one`);
      if (["x", "t", "deg"].filter((k) => a[k] !== undefined).length !== 1) throw new Error(`glide ${a.point}: give x (along a plot), t (along a curve in t) or deg (around a circle), one of them.`);
      if ("t" in d && a.t === undefined) throw new Error(`glide ${a.point}: ${a.point} sits on a curve in t; glide it with t, not ${a.x === undefined ? "deg" : "x"}.`);
      if (!("t" in d) && a.t !== undefined) throw new Error(`glide ${a.point}: ${a.point} is not on a curve in t; glide it with ${"x" in d ? "x" : "deg"}, not t.`);
      if ("x" in d && a.x === undefined) throw new Error(`glide ${a.point}: ${a.point} sits on a plot; glide it with x, not deg.`);
      if ("deg" in d && a.deg === undefined) throw new Error(`glide ${a.point}: ${a.point} sits on a circle; glide it with deg, not x.`);
      const prev = [...this.glides].reverse().find((g) => g.name === a.point);
      const start = "x" in d ? d.x : "t" in d ? this.tOf(a.point, -Infinity) : d.deg;
      const to = "x" in d ? a.x : "t" in d ? onCurve(this.curves.get(d.on)!, constant(a.t, `glide ${a.point}: t`), `glide ${a.point}`) : a.deg;
      this.glides.push({ name: a.point, t0: e.t0, dur: e.dur, from: prev ? prev.to : start, to });
    } else if (a.do === "move") {
      for (const [name, to] of Object.entries(a.points) as [string, Target][]) {
        const d = this.geo.points[name];
        if (!d && this.thingsModel?.has(name)) throw new Error(`move: ${name} is a thing. Send it to a group: { "do": "send", "target": "${name}", "to": "<group>" }.`);
        if (!d) throw new Error(`move: no point named ${name}`);
        // a point in a grid cell or on a table's (mosaic's, bar's) anchor leaves from wherever that puts it
        if (!Array.isArray(d) && !("cell" in d) && !("anchor" in d)) throw new Error(`Point ${name} is derived; move the points it is built from`);
        if (to === name) throw new Error(`move: ${name} cannot move to itself`);
        if (typeof to === "string" && !this.geo.points[to]) throw new Error(`move: no point named ${to}`);
        if (!Array.isArray(to) && typeof to === "object") this.grid(to.cell[0]);
        this.moves.push({ name, t0: e.t0, dur: e.dur, to });
      }
    } else if (a.do === "view") {
      this.views.push({ t0: e.t0, dur: e.dur, from: this.view0, to: a.to });
    } else if (a.do === "turn" || a.do === "flip" || a.do === "slide") {
      for (const n of list(a.target)) if (this.matrices?.mats.has(n)) throw new Error(`${a.do}: ${n} is a matrix. The kit lays matrices out; move the point in the first one's "at", or use multiply, swap, negate and divide.`);
      for (const n of list(a.target)) if (this.thingsModel?.has(n)) throw new Error(`${a.do}: ${n} is a thing. Things move with "send" (to another group), "arrive" and "leave".`);
      this.xforms.push({
        targets: new Set(list(a.target)),
        kind: a.do,
        t0: e.t0,
        dur: e.dur,
        a,
        about: a.about ? this.at(a.about, e.t0) : undefined,
        over: a.over ? [this.at(a.over[0], e.t0), this.at(a.over[1], e.t0)] : undefined,
      });
    } else if (a.do === "tint") {
      for (const n of list(a.target)) for (const key of this.tintKeys(n)) {
        if (!this.tints.has(key)) this.tints.set(key, []);
        this.tints.get(key)!.push({ t0: e.t0, dur: e.dur, fill: a.fill });
      }
    } else if (a.do === "show" || a.do === "hide" || a.do === "draw" || a.do === "highlight" || a.do === "dim") {
      // A single target (including a compound part's group name) keeps its
      // existing internal growth. Multiple targets share this action's id.
      const light = a.do === "highlight" && list(a.target).length > 1 ? String(this.lightSeq++) : undefined;
      if (a.do === "highlight" && a.ink && a.ink !== "own" && !list(a.target).some((n) => this.takesInk(n)))
        throw new Error(`highlight "${list(a.target).join(", ")}": "ink" recolours lines, dots, outlines, table cells and blocks. A label, a thing, a bar, a tape or a shape with no outline keeps its own colours when lit. Leave "ink" out, or light the line itself.`);
      const tone = a.do === "highlight" ? toneOf(a.ink) : undefined;
      for (const n of list(a.target).flatMap((x) => this.gridCells(x) ?? this.matrixKeys(x, a.do) ?? [x])) {
        // a group of things, or one thing: the plan fades and lights them (a light is paint only)
        if (this.thingsModel?.has(n)) {
          if (a.do === "dim") throw new Error(`dim: ${n} is a thing. Things go away with "leave".`);
          this.thingsModel.apply({ do: a.do === "draw" ? "show" : a.do, target: n, dur: a.dur }, { t0: e.t0, beatEnd: e.highlightEnd ?? e.beatEnd });
          continue;
        }
        // a table's or a mosaic's parts are named by pattern: a typo would fade nothing, silently
        const [id, ...rest] = n.split(".");
        const p = this.geo.parts.find((x) => x.id === id);
        const sub = rest.join(".");
        if (p && "bar" in p && sub) {
          const m = sub.match(/^mark\.([A-Za-z][\w']*)(?:\.(top|amount))?$/);
          const valid = ["whole", "part", "unit", "values", "title", "scale", "amounts"].includes(sub) || (m && ["zero", "end", ...(p.marks ?? []).map(x => x.id)].includes(m[1]!));
          if (!valid) throw new Error(`${a.do} "${n}": unknown bar part or mark.`);
        }
        if (p && "table" in p && sub) {
          const m = sub.match(/^(row|col)\.(\d+)$/) ?? sub.match(/^(cell)\.(\d+)\.(\d+)$/);
          const ok = m && (m[1] === "row" ? Number(m[2]) <= p.rows.length : m[1] === "col" ? Number(m[2]) <= p.head.length : Number(m[2]) <= p.rows.length && Number(m[3]!) <= p.head.length);
          if (!ok) throw new Error(`${a.do} "${n}": a table has ${id}.row.r (0 is the header row), ${id}.col.c (0 is the labels) and ${id}.cell.r.c; this one has ${p.rows.length} rows and ${p.head.length} columns.`);
        }
        if (sub) this.solids.get(id!)?.model.check(a.do, sub);
        if (p && "mosaic" in p && sub) {
          const m = sub.match(/^(slab|part|name)\.(\d+)$/);
          const ok = sub === "parts" || sub === "guide" || (m && Number(m[2]) >= 1 && Number(m[2]) <= p.groups.length);
          if (!ok) throw new Error(`${a.do} "${n}": a mosaic has ${id}.slab.i, ${id}.part.i, ${id}.name.i, ${id}.parts and ${id}.guide; this one has ${p.groups.length} slabs.`);
        }
        if (a.do === "dim") this.dims.add(id!);
        if (!this.fades.has(n)) this.fades.set(n, []);
        this.fades.get(n)!.push({ kind: a.do, t0: e.t0, dur: e.dur, end: e.highlightEnd ?? e.beatEnd, light, tone, held: a.do === "highlight" && a.hold !== undefined });
      }
    }
  }
  /** Whether a light on this name changes any colour: labels, things and bars only thicken or grow. */
  private takesInk(n: string) {
    if (this.thingsModel?.has(n)) return false;
    const id = n.split(".")[0];
    return this.geo.parts.some((p) => (p.id === id || p.group === n) && !("label" in p || "things" in p || "bar" in p || "tape" in p || ("poly" in p && !p.ink)));
  }
  /** An action on a tape. True when every target was a tape's, or a group of tapes, and nothing is left to do. */
  tapeEntry(e: Entry, targets: string[]): boolean {
    const a = e.a as any;
    const of = (n: string) => this.tapes.get(n.split(".")[0]!);
    const mine = targets.filter(of);
    if ((a.do === "copy" || a.do === "grow") && !mine.length) throw new Error(`${a.do} "${a.target}": only a tape's rows ${a.do === "copy" ? "copy" : "and pieces grow"}, and no tape is named ${a.target.split(".")[0]}.`);
    const shape = a.do === "copy" || a.do === "grow" || a.do === "split" || a.do === "partition" || a.do === "send" || a.do === "leave";
    if (shape && mine.length) {
      const m = of(mine[0]!)!;
      if (targets.some((n) => of(n) !== m)) throw new Error(`${a.do}: ${targets.join(", ")} are not all pieces of one tape. Use an action for each.`);
      if (a.dur === undefined) e.dur = { split: 1.1, partition: 1.3, send: 1.2, leave: 1, copy: 1.2, grow: (a.by ?? 0) < 0 || (a.times ?? 1) < 1 || a.to !== undefined ? 2.6 : 1.2 }[a.do as "split"];
      if (a.do === "split") {
        if (!a.into || a.n !== undefined) throw new Error(`split "${a.target}": a tape's piece splits "into" named amounts, like { "fee": 41, "left": "rest" }.`);
        m.split(a.target, a.into, e.t0, e.dur);
      } else if (a.do === "partition") {
        if (Array.isArray(a.into)) throw new Error(`partition "${a.target}": a tape's piece is cut "into" one number of equal parts. Three numbers part a solid box.`);
        m.partition(a.target, a, e.t0, e.dur);
      }
      else if (a.do === "grow") m.grow(a.target, a, e.t0, e.dur);
      else if (a.do === "copy") {
        m.copy(a.target, a.to, a, e.t0, e.dur);
        // the row it starts comes on screen with it
        this.pushFade(a.to, { kind: "show", t0: e.t0, dur: 0.4 });
      } else if (a.do === "leave") m.leave(targets, a.toward, e.t0, e.dur);
      else {
        if (Array.isArray(a.to)) throw new Error(`send ${targets.join(", ")}: a tape's pieces go to one row. Use a send for each.`);
        m.send(targets, a.to, e.t0, e.dur);
      }
      return true;
    }
    if (["turn", "flip", "slide", "given", "cut", "join", "zoom", "count", "arrive", "shade", "tint", "dim"].includes(a.do) && mine.length)
      throw new Error(`${a.do} "${mine[0]}": a tape's pieces split, partition, send, leave and grow; move the tape with its point.`);
    if (a.do !== "show" && a.do !== "hide" && a.do !== "draw" && a.do !== "highlight") return false;
    if (a.do === "highlight" && a.ink && a.ink !== "own" && mine.length) throw new Error(`highlight "${mine[0]}": a tape's piece deepens in its own colour when lit. Leave "ink" out.`);
    for (const p of this.geo.parts) {
      const m = this.tapes.get(p.id);
      if (!m) continue;
      for (const n of targets) {
        if (of(n) !== m && !(p.group && p.group === n)) continue;
        const id = of(n) === m ? m.local(n) : "", whole = id === "" || !!m.row(id);
        // a row or the whole tape reaches what it holds now; a piece's name also reaches whatever it is cut into later
        if (!whole && !m.limit(id)) m.find(n, a.do);
        const keys = !whole ? [id] : a.do === "show" || a.do === "draw" ? m.shownBy(id) : [...m.rows.map((r) => r.id).filter((r) => id === "" || r === id), ...m.live(id)];
        const fade: Fade = { kind: a.do === "draw" ? "show" : a.do, t0: e.t0, dur: e.dur, end: e.highlightEnd ?? e.beatEnd };
        if (id === "" && a.do !== "highlight") keys.push("");
        for (const k of keys) {
          this.pushFade(k ? `${m.id}.${k}` : m.id, fade);
        }
      }
    }
    return targets.every((n) => of(n) || this.geo.parts.every((p) => p.group !== n || "tape" in p) && this.geo.parts.some((p) => p.group === n));
  }
  pushFade(key: string, fade: Fade) {
    if (!this.fades.has(key)) this.fades.set(key, []);
    this.fades.get(key)!.push(fade);
  }
  /** The cells a dotted name reaches in a grid, as `s.6`; undefined when it does not name a grid's cells. */
  gridCells(target: string): string[] | undefined {
    const [id, ...rest] = target.split(".");
    const p = rest.length ? this.grids().find((g) => g.id === id) : undefined;
    return p && cellsOf(p.id, rest.join("."), gridSize(p)).map((n) => `${p.id}.${n}`);
  }
  /** The entries a dotted name reaches in a matrix, as `A.1.2`, and the name itself, whose ring is drawn around them all when it is lit. */
  matrixKeys(target: string, what: string): string[] | undefined {
    const id = target.split(".")[0]!;
    if (target === id || !this.matrices?.mats.has(id)) return undefined;
    if (target === `${id}.work`) {
      if (what !== "hide") throw new Error(`${what} "${target}": the bench shows while a multiply works on it. "hide" clears it.`);
      return [];
    }
    const keys = this.matrices.keys(target, what);
    return what === "highlight" && !keys.includes(target) ? [...keys, target] : keys;
  }
  /** What a tint on `target` paints, checked: a name that reaches nothing would colour nothing, silently. */
  tintKeys(target: string): string[] {
    const cells = this.gridCells(target) ?? this.matrixKeys(this.matrices?.mats.has(target) ? `${target}.entries` : target, "tint");
    if (cells) return cells;
    const [id, ...rest] = target.split("."), sub = rest.join(".");
    const p = this.geo.parts.find((x) => x.id === id);
    const plan = this.sets.get(id!), regions = plan?.regionsOf(sub);
    if (plan && regions) {
      if (!regions.length) throw new Error(`tint "${target}": name a region, like ${id}.${plan.sets[0]}, ${id}.union or ${id}.${plan.regionName(3)}.`);
      return regions.map((r) => `${id}.region.${r}`);
    }
    if (p && "table" in p && sub) {
      const m = sub.match(/^(row|col|cell)\.(\d+)(?:\.(\d+))?$/), a = Number(m?.[2]), b = Number(m?.[3]);
      const ok = m && (m[1] === "cell" ? a <= p.rows.length && b <= p.head.length : m[3] === undefined && a <= (m[1] === "row" ? p.rows.length : p.head.length));
      if (!ok) throw new Error(`tint "${target}": a table has ${id}.row.r (0 is the header row), ${id}.col.c (0 is the labels) and ${id}.cell.r.c; this one has ${p.rows.length} rows and ${p.head.length} columns.`);
      return [target];
    }
    if (sub === "slice" && this.solids.has(id!)) return [target];
    const hit = sub ? [] : this.geo.parts.filter((x) => x.id === id || x.group === id);
    if (!hit.some((x) => TINTED.some((k) => k in x)))
      throw new Error(`tint "${target}": ${hit.length ? "it has no fill to colour" : "no part or group has that name"}. A tint paints a grid's or a table's cells (s.6, s.8-14, t.row.1), or a whole ${TINTED.slice(0, -2).join(", ")} or grid.`);
    return [target];
  }
  /** The paint at time t of something with its own colour `base`, after every tint on any of `ids`. */
  tinted(base: string, ids: (string | undefined)[], t: number): string {
    if (!this.tints.size) return base;
    return tintPaint(base, this.tintsOf(ids), t, (f) => FILL[f]!, ease);
  }
  /** Text over a cell's fill stays readable in both themes; empty keeps the cell's own ink. */
  inkOver(own: string, ids: (string | undefined)[], t: number): string {
    return ON_FILL[tintName(own, this.tintsOf(ids), t)] ?? "";
  }
  tintsOf(ids: (string | undefined)[]): Tint[] {
    return ids.flatMap((id) => (id && this.tints.get(id)) || []);
  }
  /** An action on cards. True when it was, and nothing is left to do. */
  cardsEntry(e: Entry, targets: string[]): boolean {
    const a = e.a as any, m = targets.map((n) => this.cards.get(n.split(".")[0]!)).find((x) => x);
    if (!m) {
      if (a.do === "strike" && a.target.includes(".")) throw new Error(`strike "${a.target}": no cards part is named ${a.target.split(".")[0]}.`);
      return false;
    }
    if (["show", "hide", "draw", "highlight"].includes(a.do)) {
      for (const n of targets) if (this.cards.get(n.split(".")[0]!) === m) m.check(n, a.do);
      return false;
    }
    if (!["send", "swap", "strike"].includes(a.do)) throw new Error(`${a.do} "${targets.join(", ")}": cards are shown, hidden, highlighted, sent, swapped and struck.`);
    if (a.do === "send") {
      if (Array.isArray(a.to)) throw new Error(`send "${targets.join(", ")}": cards go to one place, and a list of them to the places after it: "to": "${m.id}.slot.1".`);
      // `dur` is one card's flight; the action lasts until the last has landed
      e.dur = m.send(targets, a.to, e.t0, a.dur ?? 1);
    } else if (a.do === "swap") m.swap(targets, e.t0, e.dur);
    else m.strike(a.target, e.t0, e.dur);
    return true;
  }
  viewAt(t: number) {
    let v = this.view0;
    for (const m of this.views) {
      if (t < m.t0) break;
      const u = ease((t - m.t0) / m.dur);
      v = m.from.map((x, i) => x + (m.to[i]! - x) * u);
    }
    return v;
  }
  px(t: number, fixed?: number[]) {
    const v = fixed ?? this.viewAt(t);
    const vw = v[2]! - v[0]!, vh = v[3]! - v[1]!;
    const s = Math.min(this.box.w / vw, this.box.h / vh);
    if (this.geo.stretch) {
      // a graph: x and y each fill the card, so a steep curve is not a spike
      const sx = this.box.w / vw, sy = this.box.h / vh;
      return { s: Math.min(sx, sy), map: (p: P): P => [(p[0] - v[0]!) * sx, (v[3]! - p[1]) * sy] };
    }
    const ox = (this.box.w - vw * s) / 2 - v[0]! * s;
    const oy = (this.box.h + vh * s) / 2 + v[1]! * s;
    return { s, map: (p: P): P => [ox + p[0] * s, oy - p[1] * s] };
  }
  /** Every transform on a part, applied in order; `lift` is how high it is off the page. */
  xform(part: Part, t: number) {
    const hit = this.xforms.filter((x) => x.targets.has(part.id) || (part.group && x.targets.has(part.group)));
    let lift = 0, back = false;
    const steps = hit.filter((x) => t >= x.t0).map((x) => {
      const raw = clamp((t - x.t0) / x.dur); const u = ease(raw);
      if (x.kind === "turn" || x.kind === "flip") lift = Math.max(lift, Math.sin(Math.PI * u));
      if (x.kind === "flip") back = u > 0.5 ? !back : back;
      return { x, u };
    });
    const T = (p: P): P => {
      let q: P = p;
      for (const { x, u } of steps) {
        if (x.kind === "slide") q = [q[0] + x.a.by[0] * u, q[1] + x.a.by[1] * u];
        else if (x.kind === "turn") {
          const r = (x.a.deg * Math.PI * u) / 180, c = Math.cos(r), s = Math.sin(r), o = x.about!;
          const d: P = [q[0] - o[0], q[1] - o[1]];
          q = [o[0] + d[0] * c - d[1] * s, o[1] + d[0] * s + d[1] * c];
        } else {
          const [a, b] = x.over!;
          const ax = [b[0] - a[0], b[1] - a[1]]; const L = Math.hypot(ax[0]!, ax[1]!); const ux = ax[0]! / L, uy = ax[1]! / L;
          const dx = q[0] - a[0], dy = q[1] - a[1];
          const al = dx * ux + dy * uy; const px = dx - al * ux, py = dy - al * uy;
          const th = Math.PI * u; const c = Math.cos(th), s = Math.sin(th);
          // the near edge grows as it comes toward the camera
          const persp = 1 + 0.16 * s * (Math.hypot(px, py) / L) * Math.sign(px * uy - py * ux || 1);
          q = [a[0] + (al * persp) * ux + px * c, a[1] + (al * persp) * uy + py * c];
        }
      }
      return q;
    };
    return { T, lift, back };
  }
  opacity(part: Part, t: number) {
    const lists = [this.fades.get(part.id) ?? [], part.group ? (this.fades.get(part.group) ?? []) : []].flat();
    // a chart's frame (names, point) is there from the start; its pieces have their own fades.
    // A table or a mosaic works out its own cells' and slabs' visibility.
    return this.fadeState(lists, !!part.start || "blocks" in part || "table" in part || "mosaic" in part || "bar" in part || "tape" in part || "things" in part || "matrix" in part || "network" in part || "cards" in part || "sets" in part || isSolid(part), t);
  }
  /** The state of something named by a path: fades on it or on anything it is part of. */
  chainState(ids: string[], start: boolean, t: number) {
    return this.fadeState(ids.flatMap((id) => this.fades.get(id) ?? []), start, t);
  }
  fadeState(lists: Fade[], start: boolean, t: number) {
    lists = [...lists].sort((a, b) => a.t0 - b.t0);
    let o = start ? 1 : 0, drawn = start ? 1 : 0, em = 0;
    let light: string | undefined;
    let tone = GOLD, weight = 0;
    // how much it swells: a light held past its beat thickens but does not grow, so a label arriving beside it later cannot make it shrink back
    let grow = 0;
    for (const f of lists) {
      if (t < f.t0) continue;
      const u = ease((t - f.t0) / f.dur);
      if (f.kind === "show") { o = Math.max(o, u); drawn = 1; }
      else if (f.kind === "draw") { o = 1; drawn = Math.max(drawn, u); }
      else if (f.kind === "hide") { o = Math.min(o, 1 - u); }
      else if (f.kind === "dim") { o = Math.min(o, 1 - (1 - DIMMED) * u); }
      else if (f.kind === "highlight") {
        const off = (f.end ?? f.t0 + f.dur) + 0.06;
        const v = t < off ? ease((t - f.t0) / EMPH_IN) : 1 - ease((t - off) / EMPH_OUT);
        if (v > em) { em = v; light = f.light; }
        if (!f.held) grow = Math.max(grow, v);
        if (v > 0) {
          // two lights of different colours cross smoothly: the later one takes over as it comes up
          const total = v + weight * (1 - v);
          tone = weight > 0 && f.tone !== tone ? mixTones(tone, f.tone ?? GOLD, v / total) : (f.tone ?? GOLD);
          weight = total;
        }
      }
    }
    return { o, drawn, em, grow, light, tone };
  }
  build(p: Part) {
    const entry: GeoStage["parts"][number] = { p, el: svg("g"), a0: 0 };
    if ("things" in p) {
      const g = svg("g", "film-things"); this.layer.appendChild(g); entry.el = g;
      const group = this.thingGroups.get(p.id)!;
      // the group's whole footprint, including a thing that has not arrived yet, is ink from the first frame
      group.extent = svg("rect", "film-things-extent"); g.appendChild(group.extent);
      if (p.count) {
        group.count = div("film-label size-xl film-things-count", this.labels);
        entry.extraHtml = [group.count];
      }
      const layer = (this.thingLayer ??= svg("g", "film-things-top"));
      for (const th of this.thingsModel!.things.values()) {
        if (th.home.group !== p.id) continue;
        const tg = svg("g", "film-thing");
        tg.dataset.thing = th.kind;
        tg.dataset.name = th.name;
        // the art grows about its own centre when the thing is lit; the tick is spare ink
        const art = svg("g", "film-thing-art");
        const layers = thingArt[th.kind].map((l) => {
          const el = svg("path");
          el.setAttribute("d", l.d);
          el.setAttribute("stroke-linejoin", "round"); el.setAttribute("stroke-linecap", "round");
          el.style.fill = THING_PAINT[l.fill ?? "none"]!;
          el.style.stroke = l.stroke ? THING_PAINT[l.stroke]! : "none";
          art.appendChild(el);
          return { el, w: l.w ?? 1 };
        });
        tg.appendChild(art);
        // counted: a small muted tick, clear of the art when the light grows it
        const tick = svg("path", "film-thing-tick film-em");
        tick.setAttribute("d", "in" in p && p.in ? THING_TICK_IN_CELL : THING_TICK);
        tg.appendChild(tick);
        layer.appendChild(tg);
        this.thingViews.set(th.name, { g: tg, art, tick, layers, px: 0 });
      }
      this.parts.push(entry); return;
    }
    if ("tape" in p) {
      const v = this.tapeViews.get(p.id)!;
      v.build();
      this.layer.appendChild(v.g);
      entry.el = v.g; entry.tape = v; entry.extraHtml = v.html;
      this.parts.push(entry); return;
    }
    if (isSolid(p)) {
      const v = this.solids.get(p.id)!;
      v.build();
      this.layer.appendChild(v.g);
      entry.el = v.g; entry.solid = v; entry.extraHtml = v.labels;
      this.parts.push(entry); return;
    }
    if ("network" in p) {
      const net = this.nets.get(p.id)!;
      this.layer.appendChild(net.g);
      entry.el = net.g; entry.net = net; entry.extraHtml = net.labels;
      this.parts.push(entry); return;
    }
    if ("cards" in p) {
      const v = this.cardViews.get(p.id)!;
      entry.el = v.g; entry.cards = v; entry.extraHtml = v.html;
      this.parts.push(entry); return;
    }
    if ("sets" in p) {
      const v = this.setViews.get(p.id)!;
      entry.el = v.g; entry.sets = v; entry.extraHtml = v.html;
      this.parts.push(entry); return;
    }
    if ("bar" in p) {
      const g = svg("g", "film-bar"); this.layer.appendChild(g); entry.el = g;
      const path = (cls: string) => { const el = svg("path", cls); g.appendChild(el); return el; };
      const label = (cls: string, content: string) => { const el = div(`film-label ${cls}`, this.labels); el.innerHTML = tex(content); return el; };
      const base = path("film-bar-base"), part = path("film-bar-part"), cuts = path("film-bar-cuts"), major = path("film-bar-major"), unit = path("film-bar-unit"), ring = path("film-bar-ring film-em"), bracket = path("film-bar-bracket");
      const title = label("size-s film-bar-title", p.title ?? "\\text{One whole}");
      const scales: BarView["scales"] = (["top", "amount"] as const).map(kind => ({ kind, line: path("film-bar-axis"), caption: label("film-bar-caption", `\\text{${kind === "top" ? p.scale?.label ?? "Share" : p.unit ?? "Amount"}}`) }));
      const marks: BarView["marks"] = [{ id: "zero", value: 0 }, ...(p.marks ?? []), { id: "end", value: 1 }].map(m => {
        const amount = amountAt(this.barSpec(p, 0, true), m.value);
        return { id: m.id, value: m.value,
          top: label("size-s film-bar-number", ("top" in m && m.top) || `${fmtNum(m.value * (p.scale?.max ?? 1))}${p.scale?.suffix ?? ""}`),
          amount: label("size-s film-bar-number", ("bottom" in m && m.bottom) || (m.value === 0 ? "0" : amount === undefined ? "?" : fmtNum(amount))),
          topTick: path("film-bar-tick"), amountTick: path("film-bar-tick"), guide: path("film-bar-guide"), leaders: path("film-bar-leader") };
      });
      const values = Array.from({ length: 20 }, () => label("size-s film-bar-number", ""));
      entry.bar = { p, base, part, cuts, major, ring, unit, bracket, title, scales, marks, values };
      entry.extraHtml = [title, ...scales.map(x => x.caption), ...marks.flatMap(x => [x.top, x.amount]), ...values];
      this.parts.push(entry); return;
    }
    if ("blocks" in p) {
      const model = this.blocks.get(p.id)!;
      const g = svg("g", "film-blocks");
      this.layer.appendChild(g);
      entry.el = g;
      const pointLine = svg("path", "film-block-pointline"), point = svg("circle");
      g.appendChild(pointLine); g.appendChild(point);
      const pieces: BlocksView["pieces"] = new Map();
      const fadeIds = [...this.fades.keys()];
      for (const piece of model.pieces()) {
        const body = svg("path", "film-block"), lines = svg("path", "film-block-lines"), ring = svg("path", "film-block-ring film-em");
        body.dataset.piece = piece.id;
        g.appendChild(body);
        const overlays = new Map<string, SVGElement>();
        // a strip or a cell of this piece that some beat highlights gets its own gold overlay
        for (const id of fadeIds) {
          if (!id.startsWith(piece.id + ".")) continue;
          const sub = id.slice(piece.id.length + 1);
          const ov = svg("path", "film-block-overlay film-em");
          g.appendChild(ov);
          overlays.set(sub, ov);
        }
        g.appendChild(lines);
        // a light is drawn inside the piece, over its unit lines: it never reaches a neighbour
        g.appendChild(ring);
        pieces.set(piece.id, { body, lines, ring, overlays });
      }
      const heads = new Map<Place, HTMLElement>(), digits = new Map<Place, HTMLElement>(), counts = new Map<Place, HTMLElement>();
      const { digit, placeholder } = model.digits;
      for (const place of model.places) {
        const h = div("film-label film-blocks-head", this.labels);
        h.textContent = place.replace("-", " ");
        h.dataset.place = place;
        heads.set(place, h);
        if (p.digits) {
          const d = div(`film-label size-l film-blocks-digit${placeholder[place] ? " pad" : ""}`, this.labels);
          d.innerHTML = tex(String(digit[place]));
          d.dataset.digit = place;
          digits.set(place, d);
        }
        if (p.counts) { const n = div("film-label size-l film-blocks-count", this.labels); n.dataset.count = place; counts.set(place, n); }
      }
      const labels = (p.labels ?? []).map((spec) => {
        const el = div(`film-label size-${spec.size ?? "m"}`, this.labels);
        el.innerHTML = tex(spec.tex.replace(/\\frac/g, "\\dfrac"));
        el.style.color = INK[spec.ink ?? "ink"]!;
        return { spec, el };
      });
      entry.extraHtml = [...heads.values(), ...digits.values(), ...counts.values(), ...labels.map((l) => l.el)];
      entry.blocks = { model, p, pointLine, point, pieces, heads, digits, counts, labels };
      this.parts.push(entry);
      return;
    }
    if ("matrix" in p) {
      const { el, html } = this.matrixView!.build(p, this.layer);
      this.parts.push({ ...entry, el, extraHtml: html, matrix: true });
      return;
    }
    if ("table" in p) {
      const g = svg("g", "film-table");
      this.layer.appendChild(g);
      entry.el = g;
      // bands beneath, then cell backgrounds, then the lines
      const bands = new Map<string, SVGElement>();
      for (let r = 1; r <= p.rows.length; r++) bands.set(`row.${r}`, svg("path", "film-table-band film-em"));
      for (let c = 1; c <= p.head.length; c++) bands.set(`col.${c}`, svg("path", "film-table-band film-em"));
      for (const b of bands.values()) g.appendChild(b);
      const cells: TableView["cells"] = [];
      // a tint lies over a band and under every cell's light
      const tinted = [...this.tints.keys()].some((k) => k === p.id || k === p.group || k.startsWith(`${p.id}.`));
      const tints = svg("g");
      if (tinted) g.appendChild(tints);
      const text = (r: number, c: number) => (r === 0 ? (c === 0 ? p.corner ?? "" : p.head[c - 1]!) : c === 0 ? p.rows[r - 1]!.label : p.rows[r - 1]!.cells[c - 1]!);
      for (let r = 0; r <= p.rows.length; r++) {
        for (let c = 0; c <= p.head.length; c++) {
          const bg = svg("path", "film-table-bg");
          g.appendChild(bg);
          const total = p.totals && (r === p.rows.length || c === p.head.length);
          const el = div(`film-label size-${p.size ?? "s"} film-table-cell${r === 0 || c === 0 ? " head" : ""}${total ? " total" : ""}`, this.labels);
          el.innerHTML = prose(text(r, c));
          const tint = tinted ? svg("path", "film-grid-tint") : undefined;
          if (tint) tints.appendChild(tint);
          cells.push({ r, c, bg, el, tint });
        }
      }
      const grid = svg("path", "film-table-grid"), rules = svg("path", "film-table-rule");
      g.appendChild(grid);
      g.appendChild(rules);
      entry.extra = [grid, rules, ...bands.values(), ...cells.map((x) => x.bg)];
      entry.extraHtml = cells.map((x) => x.el);
      entry.table = { p, grid, rules, cells, bands };
      this.parts.push(entry);
      return;
    }
    if ("mosaic" in p) {
      const g = svg("g", "film-mosaic");
      this.layer.appendChild(g);
      entry.el = g;
      const slabs: MosaicView["slabs"] = [];
      const html: HTMLElement[] = [];
      p.groups.forEach((grp, i) => {
        const base = svg("path", "film-mosaic-base"), part = svg("path", "film-mosaic-part"), edge = svg("path", "film-mosaic-edge"), ring = svg("path", "film-mosaic-ring film-em");
        for (const el of [base, part]) g.appendChild(el);
        const slab: MosaicView["slabs"][number] = { base, part, edge, ring };
        if (p.names) {
          slab.name = div("film-label size-s film-mosaic-name", this.labels);
          slab.name.innerHTML = tex(p.names[i]!);
          html.push(slab.name);
        }
        if (p.counts) {
          slab.kEl = div("film-label size-s film-mosaic-count part halo", this.labels);
          slab.kEl.innerHTML = tex(String(grp.k));
          slab.restEl = div("film-label size-s film-mosaic-count rest halo", this.labels);
          slab.restEl.innerHTML = tex(String(grp.n - grp.k));
          html.push(slab.kEl, slab.restEl);
        }
        slabs.push(slab);
      });
      // the guide lies under the colored edges, so an edge that sits on it still shows through the dashes
      const guide = svg("path", "film-mosaic-guide");
      g.appendChild(guide);
      for (const sl of slabs) for (const el of [sl.edge, sl.ring]) g.appendChild(el);
      entry.extra = [guide, ...slabs.flatMap((s) => [s.base, s.part, s.edge, s.ring])];
      entry.extraHtml = html;
      entry.mosaic = { p, slabs, guide };
      this.parts.push(entry);
      return;
    }
    if ("poly" in p) {
      if (p.solid) {
        entry.shadow = svg("path", "film-shadow"); this.layer.appendChild(entry.shadow);
        entry.side = svg("path", "film-side"); this.layer.appendChild(entry.side);
        if (p.sheer) {
          const cut = svg("clipPath");
          cut.id = `film-clip-${++clipSeq}`;
          cut.setAttribute("clipPathUnits", "userSpaceOnUse");
          // a clip is not ink: `film-em` keeps it out of the figure's measured box
          entry.sideCut = svg("path", "film-em");
          entry.sideCut.setAttribute("clip-rule", "evenodd");
          cut.appendChild(entry.sideCut);
          this.svg.appendChild(cut);
          entry.side.setAttribute("clip-path", `url(${new URL("#" + cut.id, document.baseURI).href})`);
        }
      }
      entry.el = svg("path");
      entry.el.setAttribute("stroke-linejoin", "round");
      this.layer.appendChild(entry.el);
    } else if ("seg" in p || "curve" in p || "vector" in p) {
      entry.el = svg("path");
      entry.el.setAttribute("fill", "none");
      entry.el.setAttribute("stroke-linecap", "round");
      this.layer.appendChild(entry.el);
      if ("seg" in p && (p.arrows || p.ticks)) {
        entry.extra = [svg("path")];
        entry.extra[0]!.setAttribute("fill", "none");
        entry.extra[0]!.setAttribute("stroke-linecap", "round");
        entry.extra[0]!.setAttribute("stroke-linejoin", "round");
        this.layer.appendChild(entry.extra[0]!);
      }
    } else if ("dot" in p) {
      entry.el = svg((p as Counter).counter ? "path" : "circle");
      if ((p as Counter).counter) entry.el.dataset.kind = "counter";
      this.layer.appendChild(entry.el);
    } else if ("circle" in p) {
      entry.el = svg("path");
      this.layer.appendChild(entry.el);
    } else if ("sweep" in p) {
      entry.el = svg("path"); this.layer.appendChild(entry.el);
      entry.extra = [svg("path")];
      entry.extra[0]!.setAttribute("fill", "none");
      entry.extra[0]!.setAttribute("stroke-linecap", "round");
      this.layer.appendChild(entry.extra[0]!);
      if (p.tex) {
        entry.html = div(`film-label size-${p.size ?? "m"} halo`, this.labels);
        entry.html.innerHTML = tex(p.tex);
        entry.html.style.color = INK[p.ink ?? "gold"]!;
      }
    } else if ("grid" in p) {
      entry.el = svg("path");
      entry.el.dataset.kind = "grid";
      entry.el.dataset.cols = String(p.grid[0]);
      entry.el.dataset.rows = String(p.grid[1]);
      entry.el.setAttribute("stroke-linejoin", "round");
      this.layer.appendChild(entry.el);
      entry.extra = [svg("path")];
      entry.extra[0]!.setAttribute("fill", "none");
      this.buildCells(p, entry);
      this.layer.appendChild(entry.extra[0]!);
      if (entry.cells) for (const el of [entry.cells.outline, ...entry.cells.cells.map((c) => c.ring), entry.cells.frame]) if (el) this.layer.appendChild(el);
    } else if ("angle" in p) {
      entry.el = svg("path"); this.layer.appendChild(entry.el);
      entry.extra = [svg("path")];
      entry.extra[0]!.setAttribute("fill", "none");
      this.layer.appendChild(entry.extra[0]!);
    } else if ("label" in p) {
      // on a graph, every label is haloed so grid lines and curves never cut through it
      const halo = p.halo || this.geo.parts.some((q) => "axes" in q);
      entry.html = div(`film-label size-${p.size ?? "m"}${halo ? " halo" : ""}`, this.labels);
      // a line's slope and intercept are read from a seg: a typo would otherwise read "undefined" for the whole shot
      if (readsLine(p.label)) {
        const of = this.geo.parts.find((q) => q.id === p.of);
        if (!of || !("seg" in of)) throw new Error(`Label ${p.id}: @m and @b read a line. Give "of" the id of a seg${p.of ? `; ${p.of} is not one` : ""}.`);
      }
      for (const m of p.label.matchAll(CURVE_READS)) {
        try { this.curveValue(m[1] as "t" | "deg" | "r", p.of ?? p.at, 0); } catch (err) { throw new Error(`Label ${p.id}: ${(err as Error).message}. Name it in "of".`); }
      }
      if (p.label.includes("@")) this.readouts.set(entry.html, "");
      // a fraction on a figure is read at a glance: full size, not squeezed into a line
      else entry.html.innerHTML = tex(p.label.replace(/\\frac/g, "\\dfrac"));
      entry.html.style.color = INK[p.ink ?? "ink"]!;
    } else if ("plot" in p) {
      entry.el = svg("path");
      entry.el.setAttribute("fill", "none");
      entry.el.setAttribute("stroke-linecap", "round");
      entry.el.setAttribute("stroke-linejoin", "round");
      entry.el.setAttribute("pathLength", "1");
      this.layer.appendChild(entry.el);
    } else if ("axes" in p) {
      entry.el = svg("path");
      entry.el.setAttribute("fill", "none");
      entry.el.setAttribute("stroke-linecap", "round");
      this.layer.appendChild(entry.el);
      entry.extra = [];
      if (p.axes === "polar") {
        // the inner circles and rays, faint, under the axes
        const faint = svg("path");
        faint.setAttribute("fill", "none");
        this.layer.insertBefore(faint, entry.el);
        entry.extra.push(faint);
      }
    } else if ("dim" in p) {
      entry.el = svg("path");
      entry.el.setAttribute("fill", "none");
      entry.el.setAttribute("stroke-linecap", "round");
      this.layer.appendChild(entry.el);
      entry.html = div("film-label size-m", this.labels);
      entry.html.innerHTML = tex(p.tex);
      entry.html.style.color = INK[p.ink ?? "ink"]!;
    }
    entry.el.dataset.part = p.id;
    if (entry.html) entry.html.dataset.part = p.id;
    this.parts.push(entry);
  }
  /** A grid's own cells, when it writes in them, colours them, or an action names them. Every other grid is drawn as it always was. */
  buildCells(p: Grid, entry: GeoStage["parts"][number]) {
    const named = (keys: Iterable<string>) => [...keys].some((k) => k.startsWith(`${p.id}.`));
    if (!p.cells && !p.fills && !named(this.fades.keys()) && !named(this.tints.keys()) && !this.givens.has(p.id)) return;
    const texts = p.cells ? cellTexts(p.id, p.cells, gridSize(p)) : [];
    const cells: CellsView["cells"] = Array.from({ length: p.grid[0] * p.grid[1] }, (_, i) => {
      const n = i + 1, key = `${p.id}.${n}`, cell: CellsView["cells"][number] = { n };
      if (texts[i]) {
        cell.text = div(`film-label size-${p.text ?? "m"} film-table-cell`, this.labels);
        cell.text.dataset.cell = key;
        cell.text.innerHTML = prose(texts[i]!);
      }
      if (this.tints.has(key) || (p.fills?.[i] ?? "none") !== "none") {
        cell.tint = svg("path", "film-grid-tint");
        cell.tint.dataset.cell = key;
        this.layer.appendChild(cell.tint);
      }
      if ((this.fades.get(key) ?? []).some((f) => f.kind === "highlight")) cell.ring = svg("path", "film-grid-ring film-em");
      return cell;
    });
    const outline = svg("path", "film-grid-outline");
    entry.cells = { cells, outline, frame: this.givens.has(p.id) ? svg("path", "film-grid-frame film-em") : undefined, px: 0, wide: 0, tall: 0, key: "" };
    entry.extra!.push(outline, ...cells.flatMap((c) => (c.tint ? [c.tint] : [])));
    entry.extraHtml = cells.flatMap((c) => (c.text ? [c.text] : []));
  }
  /**
   * A grid's cells at time t, on a grid drawn at opacity `o`. A tint shows
   * whether or not its cell's text has been shown yet; `hide` and `dim` take
   * both. The type is one size for the whole grid, measured with every text it
   * will ever hold, so nothing changes size when a cell is filled in.
   */
  drawCells(p: Grid, v: CellsView, t: number, map: (q: P) => P, T: (q: P) => P, s: number, o: number) {
    const a = this.at(p.at, t), [cw, ch] = cellSize(p), g = gridSize(p), givens = this.givens.get(p.id) ?? [];
    const quad = (c0: number, r0: number, c1: number, r1: number, inx = 0, iny = 0) =>
      "M" + ([[c0 + inx, r0 + iny], [c1 - inx, r0 + iny], [c1 - inx, r1 - iny], [c0 + inx, r1 - iny]] as P[])
        .map(([c, r]) => map(T([a[0] + c * cw, a[1] - r * ch])).map((x) => x.toFixed(2)).join(" ")).join("L") + "Z";
    const [pw, ph] = this.pxSize({ x: a[0], y: a[1] - ch, w: cw, h: ch }, map, s);
    this.fitCells(v, pw, ph);
    const inside = new Map(givens.map((x) => [x.target, x.target === null ? [] : cellsOf(p.id, x.target, g)]));
    for (const cell of v.cells) {
      const c = (cell.n - 1) % g.cols, r = Math.floor((cell.n - 1) / g.cols);
      const fades = this.fades.get(`${p.id}.${cell.n}`) ?? [];
      const near = o * restriction(givens, t, (target) => cellLevel(inside.get(target)!, cell.n), ease);
      if (cell.tint) {
        cell.tint.setAttribute("d", quad(c, r, c + 1, r + 1));
        cell.tint.style.fill = this.tinted(FILL[p.fills?.[cell.n - 1] ?? "none"]!, [`${p.id}.${cell.n}`], t);
        cell.tint.style.opacity = String(near * this.fadeState(fades, true, t).o);
      }
      const st = this.fadeState(fades, !p.later, t);
      if (cell.text) {
        const shown = near * st.o;
        cell.text.style.color = this.inkOver(p.fills?.[cell.n - 1] ?? p.fill ?? "none", [p.id, p.group, `${p.id}.${cell.n}`], t);
        cell.text.style.display = shown < 0.002 ? "none" : "";
        if (shown >= 0.002) {
          const mid = map(T([a[0] + (c + 0.5) * cw, a[1] - (r + 0.5) * ch]));
          place(cell.text, mid, "c", 0, shown, st.grow, st.em);
          cell.text.dataset.px = mid[0].toFixed(2); cell.text.dataset.py = mid[1].toFixed(2);
        }
      }
      if (cell.ring) {
        const w = 4 + 4 * st.em;
        cell.ring.style.display = st.em > 0.02 ? "" : "none";
        // drawn inside the cell: a light never reaches its neighbours
        cell.ring.setAttribute("d", quad(c, r, c + 1, r + 1, (w / 2 + 2) / pw, (w / 2 + 2) / ph));
        cell.ring.style.strokeWidth = String(w);
        cell.ring.style.stroke = st.tone(INK[p.ink ?? "ink"]!);
        cell.ring.style.opacity = String(st.em * o);
      }
    }
    if (v.frame) {
      const f = frameAt(givens, t, (target) => runOf(p.id, target, g), ease);
      v.frame.style.display = f ? "" : "none";
      if (f) { v.frame.setAttribute("d", quad(f.run.c0, f.run.r0, f.run.c1, f.run.r1)); v.frame.style.opacity = String(f.o * o); }
    }
  }
  /** One type size for a grid's cells. Measured again only when a cell's size on the card, or the page's fonts, change. */
  fitCells(v: CellsView, pw: number, ph: number) {
    const els = v.cells.flatMap((c) => (c.text ? [c.text] : []));
    if (!els.length) return;
    const key = `${pw.toFixed(1)} ${ph.toFixed(1)} ${document.fonts?.status ?? ""}`;
    if (key === v.key) return;
    for (const el of els) { el.style.display = ""; el.style.fontSize = ""; el.style.fontWeight = ""; }
    const size = parseFloat(getComputedStyle(els[0]!).fontSize) || 56;
    const ink = els.map(labelInk), wide = Math.max(...ink.map((x) => x.w)), tall = Math.max(...ink.map((x) => x.h));
    // not laid out yet: measure on the next draw
    if (!wide) return;
    v.px = cellType(size, wide, tall, pw, ph);
    v.wide = (wide * v.px) / size; v.tall = (tall * v.px) / size; v.key = key;
    if (v.px < size) for (const el of els) el.style.fontSize = `${v.px.toFixed(1)}px`;
  }
  segLine(id: string, t: number): [P, P] | null {
    const part = this.parts.find((x) => x.p.id === id)?.p;
    if (part && "seg" in part) return [this.at(part.seg[0], t), this.at(part.seg[1], t)];
    if (part && "vector" in part) return [this.at(part.vector[0], t), this.at(part.vector[1], t)];
    return null;
  }
  /** Remember a shape's emphasis. The transform is composed after the whole frame is placed. */
  markEm(el: SVGElement | undefined, em: number, lift = "") {
    if (!el) return;
    this.emphList.push({ el, em: clamp(em), lift, group: `s${this.growSeq++}`, hot: true });
  }
  /** Scale `el` about `about` with the frame, instead of about its own centre. */
  setRide(el: SVGElement, em: number, about: P, group: string, hot: boolean, rest?: Box4) {
    let found = false;
    for (let i = 0; i < this.emphList.length; i++) {
      const cur = this.emphList[i]!;
      if (cur.el !== el) continue;
      this.emphList[i] = { el, em, lift: cur.lift, about, group, hot };
      found = true;
    }
    if (!found) this.emphList.push({ el, em, lift: "", about, group, hot });
    if (rest) {
      el.dataset.rl = rest.l.toFixed(2); el.dataset.rt = rest.t.toFixed(2);
      el.dataset.rr = rest.r.toFixed(2); el.dataset.rb = rest.b.toFixed(2);
    }
  }
  /**
   * A lit ten-frame grows with whatever sits in its cells, about one centre.
   * Frames that would swell across each other share that centre, so the gap
   * between them grows instead of closing. A counter highlighted on its own
   * is left to grow about itself, as before.
   */
  rideFrames(t: number, map: (p: P) => P) {
    type Lit = { em: number; l: number; t: number; r: number; b: number; sw: number; els: SVGElement[] };
    const grids: Lit[] = [];
    for (const e of this.parts) {
      if (!("grid" in e.p)) continue;
      const em = this.opacity(e.p, t).em;
      if (em <= 0.02 || !e.el) continue;
      const { T } = this.xform(e.p, t);
      const a = this.at(e.p.at, t), [cw, ch] = cellSize(e.p), [nc, nr] = e.p.grid;
      const corners = [[0, 0], [nc, 0], [nc, nr], [0, nr]].map(([c, r]) => map(T([a[0] + c! * cw, a[1] - r! * ch])));
      const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
      const sw = parseFloat(e.el.style.strokeWidth || "0") || 0;
      grids.push({
        em, sw, els: [e.el, ...(e.extra ?? [])].filter((x) => !x.classList.contains("film-em")),
        l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys),
      });
    }
    if (!grids.length) return;
    const parent = grids.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
    const grown = (g: Lit) => {
      const k = 1 + EMPH_GROW * g.em, cx = (g.l + g.r) / 2, cy = (g.t + g.b) / 2;
      // The thickened stroke sits outside the path. Count it, or two lit frames kiss and read as one.
      const pad = g.sw * (1 + 0.75 * g.em) * k / 2;
      const hw = (g.r - g.l) / 2 * k + pad, hh = (g.b - g.t) / 2 * k + pad;
      return { l: cx - hw, r: cx + hw, t: cy - hh, b: cy + hh };
    };
    for (let i = 0; i < grids.length; i++) for (let j = i + 1; j < grids.length; j++) {
      const A = grown(grids[i]!), B = grown(grids[j]!);
      if (Math.min(A.r, B.r) - Math.max(A.l, B.l) > 0.5 && Math.min(A.b, B.b) - Math.max(A.t, B.t) > 0.5) parent[find(i)] = find(j);
    }
    type Ride = Lit & { cx: number; cy: number; group: string };
    const rides: Ride[] = [];
    const clusters = new Map<number, Lit[]>();
    grids.forEach((g, i) => { const f = find(i); const list = clusters.get(f); if (list) list.push(g); else clusters.set(f, [g]); });
    for (const members of clusters.values()) {
      const group = `f${this.growSeq++}`;
      // Stay inside the box each frame would have occupied growing on its own,
      // so a pair that grows as one piece does not push the rest of the shot.
      let ol = Infinity, ot = Infinity, or_ = -Infinity, ob = -Infinity;
      for (const m of members) {
        const k = 1 + EMPH_GROW * m.em, mx = (m.l + m.r) / 2, my = (m.t + m.b) / 2;
        const hw = (m.r - m.l) / 2 * k, hh = (m.b - m.t) / 2 * k;
        ol = Math.min(ol, mx - hw); or_ = Math.max(or_, mx + hw);
        ot = Math.min(ot, my - hh); ob = Math.max(ob, my + hh);
      }
      const ul = Math.min(...members.map((m) => m.l)), ur = Math.max(...members.map((m) => m.r));
      const ut = Math.min(...members.map((m) => m.t)), ub = Math.max(...members.map((m) => m.b));
      const cx = (ul + ur) / 2, cy = (ut + ub) / 2;
      const halfW = (ur - ul) / 2, halfH = (ub - ut) / 2;
      let kCap = Math.max(...members.map((m) => 1 + EMPH_GROW * m.em));
      if (halfW > 0.5) kCap = Math.min(kCap, (cx - ol) / halfW, (or_ - cx) / halfW);
      if (halfH > 0.5) kCap = Math.min(kCap, (cy - ot) / halfH, (ob - cy) / halfH);
      const emCap = Math.max(0, (Math.max(1, kCap) - 1) / EMPH_GROW);
      for (const m of members) {
        const em = Math.min(m.em, emCap);
        const pad = m.sw / 2;
        const rest = { l: m.l - pad, t: m.t - pad, r: m.r + pad, b: m.b + pad };
        for (const el of m.els) this.setRide(el, em, [cx, cy], group, true, rest);
        rides.push({ ...m, em, cx, cy, group });
      }
    }
    const hit = (x: number, y: number) => rides.find((m) => x > m.l + 1 && x < m.r - 1 && y > m.t + 1 && y < m.b - 1);
    for (const e of this.parts) {
      const { p } = e;
      if ("grid" in p || "things" in p || !("dot" in p)) continue;
      const { T } = this.xform(p, t);
      const c = map(T(this.at(p.dot, t)));
      const m = hit(c[0], c[1]);
      if (m) this.setRide(e.el, m.em, [m.cx, m.cy], m.group, false);
    }
    for (const el of this.labels.querySelectorAll<HTMLElement>(".film-label")) {
      if (!el.dataset.px) continue;
      const m = hit(parseFloat(el.dataset.px), parseFloat(el.dataset.py ?? "0"));
      if (!m) continue;
      const tr = readTranslate(el);
      if (!tr) continue;
      const k = 1 + EMPH_GROW * m.em;
      const ccx = tr[0] + el.offsetWidth / 2, ccy = tr[1] + el.offsetHeight / 2;
      const dx = (ccx - m.cx) * (k - 1), dy = (ccy - m.cy) * (k - 1);
      el.style.transform = `translate(${tr[0].toFixed(2)}px, ${tr[1].toFixed(2)}px) translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(${k.toFixed(4)})`;
      el.dataset.ox = tr[0].toFixed(2); el.dataset.oy = tr[1].toFixed(2);
      el.dataset.cx = ccx.toFixed(2); el.dataset.cy = ccy.toFixed(2);
      el.dataset.ax = m.cx.toFixed(2); el.dataset.ay = m.cy.toFixed(2);
      el.dataset.grow = m.group;
      el.dataset.em0 = m.em.toFixed(3); el.dataset.sem = m.em.toFixed(3); el.dataset.factor = "1";
      // The label moved with the frame, so it did not scale about its own centre.
      // A tiny mark keeps the "did this highlight move the layout?" check from
      // reading the ride as a shove, without counting as a shape that covers a neighbour.
      if ((Math.abs(dx) > 0.4 || Math.abs(dy) > 0.4) && el.dataset.hot === "1") {
        delete el.dataset.hot;
        el.dataset.em = "0.350";
      }
    }
    if (!this.thingsModel) return;
    for (const [name, v] of this.thingViews) {
      if (v.g.style.display === "none") continue;
      const q = map(this.thingAt(name, t).c);
      const m = hit(q[0], q[1]);
      if (!m) continue;
      const k = (1 + EMPH_GROW * m.em).toFixed(4);
      const local = v.g.getAttribute("transform") ?? "";
      v.g.setAttribute("transform", `translate(${m.cx.toFixed(2)} ${m.cy.toFixed(2)}) scale(${k}) translate(${(-m.cx).toFixed(2)} ${(-m.cy).toFixed(2)}) ${local}`);
      v.g.dataset.grow = m.group;
      v.g.dataset.em0 = m.em.toFixed(3); v.g.dataset.sem = m.em.toFixed(3); v.g.dataset.factor = "1";
      v.g.dataset.ax = m.cx.toFixed(2); v.g.dataset.ay = m.cy.toFixed(2);
      this.emphList = this.emphList.filter((x) => x.el !== v.art);
    }
  }
  /**
   * The view clips the picture. A light is allowed past that edge, out to its
   * own thickened stroke, so the card margin — not the view — is what limits it.
   * The rect starts as the view and opens only around what is lit right now.
   */
  revealLit() {
    let l = 0, t = 0, r = this.box.w, b = this.box.h;
    const add = (el: SVGGraphicsElement) => {
      if (el.classList.contains("film-em") || el instanceof SVGGElement || el instanceof SVGSVGElement) return;
      if (typeof el.getBBox !== "function" || typeof el.getCTM !== "function") return;
      let bb: DOMRect;
      try { bb = el.getBBox(); } catch { return; }
      if (bb.width < 0.05 && bb.height < 0.05) return;
      const sw = parseFloat(el.style.strokeWidth || "") || 0;
      const pad = sw / 2 + 3;
      const ctm = el.getCTM();
      if (!ctm) return;
      for (const [x, y] of [[bb.x - pad, bb.y - pad], [bb.x + bb.width + pad, bb.y - pad], [bb.x - pad, bb.y + bb.height + pad], [bb.x + bb.width + pad, bb.y + bb.height + pad]] as [number, number][]) {
        const p = new DOMPoint(x, y).matrixTransform(ctm);
        l = Math.min(l, p.x); t = Math.min(t, p.y); r = Math.max(r, p.x); b = Math.max(b, p.y);
      }
    };
    for (const el of this.layer.querySelectorAll<SVGGraphicsElement>("[data-hot='1']")) {
      if (el instanceof SVGGElement) for (const c of el.querySelectorAll<SVGGraphicsElement>("*")) add(c);
      else add(el);
    }
    this.viewRect.setAttribute("x", l.toFixed(2));
    this.viewRect.setAttribute("y", t.toFixed(2));
    this.viewRect.setAttribute("width", Math.max(0, r - l).toFixed(2));
    this.viewRect.setAttribute("height", Math.max(0, b - t).toFixed(2));
  }
  /** Grow highlighted shapes. A frame's riders use the frame's centre. A lift stays outside the scale. */
  finishEmphasis() {
    for (const { el, em, lift, about, group, hot } of this.emphList) {
      el.dataset.grow = group;
      el.dataset.em0 = em.toFixed(3);
      el.dataset.sem = em.toFixed(3);
      el.dataset.factor = "1";
      if (hot && em > 0.02) { el.dataset.em = em.toFixed(3); el.dataset.hot = "1"; }
      else { delete el.dataset.em; delete el.dataset.hot; }
      let aboutTf = "";
      if (em > 0.02 && el instanceof SVGGraphicsElement) {
        let cx: number | undefined, cy: number | undefined;
        if (about) { cx = about[0]; cy = about[1]; }
        else {
          let box = { x: 0, y: 0, width: 0, height: 0 };
          try { box = el.getBBox(); } catch { /* not in the document yet */ }
          if (box.width >= 0.4 || box.height >= 0.4) { cx = box.x + box.width / 2; cy = box.y + box.height / 2; }
        }
        if (cx !== undefined && cy !== undefined) {
          let size = 0;
          if (!about) { try { const bb = el.getBBox(); size = Math.max(bb.width, bb.height); } catch { /* not laid out */ } }
          const k = about ? 1 + EMPH_GROW * em : emphScale(size, em);
          // a big shape's growth is capped; remember the ratio so a later crowding pass (setFactor) keeps the cap
          if (!about && em > 0.02) el.dataset.cap = ((k - 1) / (EMPH_GROW * em)).toFixed(4);
          else delete el.dataset.cap;
          aboutTf = `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) scale(${k.toFixed(4)}) translate(${(-cx).toFixed(2)} ${(-cy).toFixed(2)})`;
          el.dataset.ax = cx.toFixed(2); el.dataset.ay = cy.toFixed(2);
          // The branch just wrote the resting stroke. Keep it, then thicken.
          if (el.style.strokeWidth) {
            el.dataset.sw = el.style.strokeWidth;
            el.style.strokeWidth = String(parseFloat(el.dataset.sw) * (1 + 0.75 * em));
          }
        }
      }
      // SVG applies the list right to left: scale about the centre, then the lift.
      const transform = [lift, aboutTf].filter(Boolean).join(" ");
      if (transform) el.setAttribute("transform", transform);
      else el.removeAttribute("transform");
    }
  }
  /** An authored move, turn, camera change or draw is in progress. Appearing and highlighting are not. */
  figureMoving(t: number) {
    const hit = (t0: number, dur: number) => t >= t0 - 0.03 && t <= t0 + dur + 0.03;
    if (this.views.some((v) => hit(v.t0, v.dur))) return true;
    if (this.moves.some((m) => hit(m.t0, m.dur))) return true;
    if (this.xforms.some((x) => hit(x.t0, x.dur))) return true;
    if (this.glides.some((g) => hit(g.t0, g.dur))) return true;
    for (const m of this.blocks.values()) {
      if (m.transitions.some((tr) => hit(tr.t0, tr.dur))) return true;
      if (m.cuts.some((c) => hit(c.t0, c.dur))) return true;
    }
    for (const cuts of this.barCuts.values()) if (cuts.some((c) => hit(c.t0, c.dur))) return true;
    if (this.matrices?.works.some((w) => t < w.end && (hit(w.t0, w.travel) || (w.land && hit(w.land.t0, w.land.dur))))) return true;
    if ([...(this.matrices?.mats.values() ?? [])].some((m) => m.tokens.some((k) => k.moves.some((x) => hit(x.t0, x.dur))))) return true;
    for (const shades of this.barShades.values()) if (shades.some((c) => hit(c.t0, c.dur))) return true;
    for (const m of this.tapes.values()) if (m.steps.some((x) => hit(x.t0, x.dur))) return true;
    for (const list of this.fades.values()) if (list.some((f) => f.kind === "draw" && hit(f.t0, f.dur))) return true;
    for (const v of this.solids.values()) if (v.model.spans().some((s) => hit(s.t0, s.dur))) return true;
    for (const n of this.nets.values()) if (n.model.movingAt(t)) return true;
    for (const m of this.cards.values()) if (m.movingAt(t)) return true;
    for (const m of this.sets.values()) if (m.movingAt(t)) return true;
    // arriving, leaving and flying are motion. A light is a highlight, not motion.
    if (this.thingsModel?.movingAt(t)) return true;
    return false;
  }
  capturedNudges(host: HTMLElement) {
    const before = new Map<HTMLElement, [number, number]>();
    for (const el of host.querySelectorAll<HTMLElement>(".film-label")) {
      const m = readTranslate(el);
      if (m) before.set(el, [m[0], m[1]]);
    }
    separateLabels(host);
    const got = new Map<HTMLElement, { dx: number; dy: number }>();
    for (const [el, xy] of before) {
      const m = readTranslate(el);
      if (!m) continue;
      const dx = m[0] - xy[0], dy = m[1] - xy[1];
      if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) got.set(el, { dx, dy });
    }
    return got;
  }
  applyNudges() {
    if (!this.labelNudges) return;
    for (const [el, n] of this.labelNudges) nudgeLabel(el, n.dx, n.dy);
  }
  draw(t: number) {
    this.emphList = [];
    this.growSeq = 0;
    resetGrowIds();
    const clearGrow = (old: SVGElement | HTMLElement) => {
      delete old.dataset.em; delete old.dataset.em0; delete old.dataset.sem; delete old.dataset.factor;
      delete old.dataset.grow; delete old.dataset.hot; delete old.dataset.ax; delete old.dataset.ay;
      delete old.dataset.light;
      delete old.dataset.rl; delete old.dataset.rt; delete old.dataset.rr; delete old.dataset.rb;
      delete old.dataset.ox; delete old.dataset.oy; delete old.dataset.cx; delete old.dataset.cy;
    };
    for (const old of this.svg.querySelectorAll<SVGElement>("[data-em], [data-grow], [data-hot]")) {
      clearGrow(old);
      old.removeAttribute("transform");
    }
    for (const old of this.labels.querySelectorAll<HTMLElement>("[data-grow], [data-em]")) clearGrow(old);
    const { s, map } = this.px(t);
    const unit = 1;
    for (const e of this.parts) {
      const { p } = e;
      if (e.table) { this.drawTable(e.table, e.el, t, map, s); continue; }
      if (e.mosaic) { this.drawMosaic(e.mosaic, e.el, t, map, s); continue; }
      if (e.solid) { this.drawSolid(e.solid, t, map); continue; }
      if (e.bar) { this.drawBar(e.bar, e.el, t, map, s); continue; }
      if (e.sets) {
        const own = p.group ? this.chainState([p.group], true, t).o : 1;
        e.sets.draw(t, this.setsAt(e.sets.p, t), s / e.sets.scale, own, (ids, start) => this.chainState(ids, start, t));
        continue;
      }
      if (e.tape) {
        const v = e.tape, tp = p as TapePart;
        v.draw(t, map(this.at(tp.tape, t)), s / v.scale, this.opacity(p, t).o, (ids, start) => this.chainState(ids, start, t));
        continue;
      }
      if (e.net) {
        const net = e.net;
        net.draw(t, (d) => map(this.netPlace(net, d, t)));
        for (const m of net.problems) this.tableIssues.add(m);
        continue;
      }
      if (e.cards) {
        const own = p.group ? this.chainState([p.group], true, t).o : 1;
        e.cards.draw(t, this.cardsAt(e.cards.p, t), s / e.cards.scale, own, (ids, start) => this.chainState(ids, start, t));
        continue;
      }
      if ("things" in p || e.matrix) continue;
      const { o, drawn, em, light, tone, ...lit } = this.opacity(p, t);
      // a shape with no outline has nothing to thicken: held, it still swells
      const grow = "poly" in p && !p.ink ? em : lit.grow;
      const show = o > 0.001;
      const set = (el: Element | undefined, v: string) => { if (el) (el as SVGElement).style.display = v; };
      set(e.el, show ? "" : "none"); set(e.shadow, show ? "" : "none"); set(e.side, show ? "" : "none"); e.extra?.forEach((x) => set(x, show ? "" : "none"));
      if (e.html) e.html.style.display = show ? "" : "none";
      if (!show) e.extraHtml?.forEach((x) => { x.style.display = "none"; });
      if (!show) continue;
      if (e.blocks) { this.drawBlocks(e.blocks, t, map, s, o); continue; }
      const { T, lift, back } = this.xform(p, t);
      const P = (n: string) => map(T(this.at(n, t)));
      if ("poly" in p) {
        const pts = p.poly.map(P);
        const d = "M" + pts.map((q) => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join("L") + "Z";
        const f = back && p.back ? p.back : (p.fill ?? "none");
        e.el.setAttribute("d", d);
        const paint = polyPaint(p, o);
        const face = this.tinted(FILL[f]!, [p.id, p.group], t);
        e.el.style.fill = face;
        e.el.style.fillOpacity = String(paint.fill);
        const w = p.w ?? (p.ink ? 5 : 0);
        e.el.style.stroke = emphInk(p.ink ? INK[p.ink]! : "none", em, tone);
        e.el.style.strokeWidth = String(w);
        e.el.style.strokeOpacity = String(o);
        if (p.solid) {
          const th = 7; // thickness of the tile in px
          const off = 6 + lift * 46; const blur = 8 + lift * 26;
          e.shadow!.setAttribute("d", d);
          e.shadow!.setAttribute("transform", `translate(${off * 0.55} ${off})`);
          (e.shadow as SVGElement).style.opacity = String(o * (0.26 - lift * 0.1) * paint.shadow);
          (e.shadow as SVGElement).style.filter = `blur(${blur.toFixed(1)}px)`;
          e.side!.setAttribute("d", d);
          (e.side as SVGElement).style.opacity = String(o);
          (e.side as SVGElement).style.fill = `color-mix(in srgb, ${face} 62%, #1b2b28)`;
          e.sideCut?.setAttribute("d", sheerSide(pts, th * (1 - lift * 0.3)));
          const topLift = `translate(${(-lift * 4).toFixed(2)} ${(-lift * 14).toFixed(2)})`;
          const sideLift = `translate(${(-lift * 4).toFixed(2)} ${(th * (1 - lift * 0.3) - lift * 14).toFixed(2)})`;
          this.markEm(e.el, grow, topLift);
          this.markEm(e.side, grow, sideLift);
        }
      } else if ("vector" in p) {
        e.el.setAttribute("d", vectorPath(planVector(P(p.vector[0]), P(p.vector[1]), drawn)));
        e.el.style.stroke = emphInk(INK[p.ink ?? "accent"]!, em, tone);
        e.el.style.strokeWidth = String(p.w ?? 6);
        e.el.style.strokeLinejoin = "round";
        e.el.style.strokeDasharray = p.dash ? "16 14" : "";
        e.el.style.opacity = String(o);
      } else if ("seg" in p) {
        let a = P(p.seg[0]), b = P(p.seg[1]);
        if (p.extend) {
          // extend in the figure's own units, then map
          const fa = T(this.at(p.seg[0], t)), fb = T(this.at(p.seg[1], t));
          const L = Math.hypot(fb[0] - fa[0], fb[1] - fa[1]) || 1; const ux = (fb[0] - fa[0]) / L, uy = (fb[1] - fa[1]) / L;
          a = map([fa[0] - ux * p.extend[0], fa[1] - uy * p.extend[0]]);
          b = map([fb[0] + ux * p.extend[1], fb[1] + uy * p.extend[1]]);
        }
        const end: P = [a[0] + (b[0] - a[0]) * drawn, a[1] + (b[1] - a[1]) * drawn];
        e.el.setAttribute("d", `M${a[0].toFixed(2)} ${a[1].toFixed(2)}L${end[0].toFixed(2)} ${end[1].toFixed(2)}`);
        e.el.style.stroke = emphInk(INK[p.ink ?? "ink"]!, em, tone);
        e.el.style.strokeWidth = String(p.w ?? 5);
        e.el.style.opacity = String(o);
        e.el.style.strokeDasharray = p.dash ? "16 14" : "";
        if (e.extra) {
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
          let d = "";
          const r = 18;
          if (p.arrows) {
            for (let i = 0; i < p.arrows; i++) {
              const mx = (a[0] + b[0]) / 2 + ux * (i - (p.arrows - 1) / 2) * 20, my = (a[1] + b[1]) / 2 + uy * (i - (p.arrows - 1) / 2) * 20;
              d += `M${mx - ux * r - uy * r * 0.7} ${my - uy * r + ux * r * 0.7}L${mx} ${my}L${mx - ux * r + uy * r * 0.7} ${my - uy * r - ux * r * 0.7}`;
            }
          }
          if (p.ticks) {
            for (const f of p.tickAt ?? [0.5]) {
              for (let i = 0; i < p.ticks; i++) {
                const mx = a[0] + (b[0] - a[0]) * f + ux * (i - (p.ticks - 1) / 2) * 12, my = a[1] + (b[1] - a[1]) * f + uy * (i - (p.ticks - 1) / 2) * 12;
                d += `M${mx - uy * r} ${my + ux * r}L${mx + uy * r} ${my - ux * r}`;
              }
            }
          }
          e.extra[0]!.setAttribute("d", d);
          e.extra[0]!.style.stroke = emphInk(INK[p.ink ?? "ink"]!, em, tone);
          e.extra[0]!.style.strokeWidth = "4.5";
          e.extra[0]!.style.opacity = String(o);
        }
      } else if ("dot" in p && (p as Counter).counter) {
        const c = P(p.dot), d = this.geo.points[p.dot] as { cell: [string, number] };
        const [cw, ch] = cellSize(this.grid(d.cell[0]));
        const k = Math.min(cw, ch) * s;
        let path: string;
        if ((p as Counter).counter === "square") {
          const h = 0.27 * k, r = 0.05 * k;
          path = `M${c[0] - h + r} ${c[1] - h}H${c[0] + h - r}Q${c[0] + h} ${c[1] - h} ${c[0] + h} ${c[1] - h + r}V${c[1] + h - r}Q${c[0] + h} ${c[1] + h} ${c[0] + h - r} ${c[1] + h}H${c[0] - h + r}Q${c[0] - h} ${c[1] + h} ${c[0] - h} ${c[1] + h - r}V${c[1] - h + r}Q${c[0] - h} ${c[1] - h} ${c[0] - h + r} ${c[1] - h}Z`;
        } else {
          const r = 0.3 * k;
          path = `M${c[0] - r} ${c[1]}A${r} ${r} 0 1 0 ${c[0] + r} ${c[1]}A${r} ${r} 0 1 0 ${c[0] - r} ${c[1]}Z`;
        }
        e.el.setAttribute("d", path);
        e.el.style.fill = emphInk(INK[p.ink ?? "accent"]!, em, tone);
        e.el.style.opacity = String(o);
        // a counter in flight passes over the others
        if (this.moves.some((m) => m.name === p.dot && t >= m.t0 && t <= m.t0 + m.dur) && this.layer.lastChild !== e.el) this.layer.appendChild(e.el);
      } else if ("circle" in p) {
        // traced as points so a stretched view and every transform apply
        const c = T(this.at(p.circle, t)), n = 96, r = this.radiusOf(p, t);
        let d = "";
        if (p.arc) {
          const { a, span } = this.arcOf(p, t);
          // the ends are turned with the part, like every point of it
          d = arcAngles(a, span, drawn).map((deg, k) => { const q = map(T(onCircle(this.at(p.circle, t), r, deg))); return `${k ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`; }).join("");
          e.el.setAttribute("stroke-linecap", "round");
        } else for (let k = 0; k <= n * drawn; k++) {
          const a = Math.PI / 2 - (2 * Math.PI * k) / n;
          const q = map([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
          d += `${k ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
        }
        if (drawn >= 1 && !p.arc) d += "Z";
        e.el.setAttribute("d", d);
        e.el.style.fill = this.tinted(FILL[p.fill ?? "none"]!, [p.id, p.group], t);
        e.el.style.fillOpacity = String(o);
        e.el.style.stroke = emphInk(INK[p.ink ?? "ink"]!, em, tone);
        e.el.style.strokeWidth = String(p.w ?? 5);
        e.el.style.strokeOpacity = String(o);
      } else if ("sweep" in p) {
        const d = this.geo.points[p.sweep] as { on: string; deg: number };
        const c = map(T(this.at(this.circleOf(d.on)!.circle, t)));
        const deg = this.degOf(p.sweep, t), r = p.r ?? 80;
        // in pixels y points down, so a counterclockwise turn is a negative angle
        const px = (ang: number, rr = r): P => [c[0] + rr * Math.cos((-ang * Math.PI) / 180), c[1] + rr * Math.sin((-ang * Math.PI) / 180)];
        const ring = sectorAngles(deg).map((a) => px(a));
        const arc = ring.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join("");
        const full = deg >= 360;
        e.el.setAttribute("d", full ? arc + "Z" : `M${c[0].toFixed(1)} ${c[1].toFixed(1)}${arc.replace(/^M/, "L")}Z`);
        e.el.style.fill = this.tinted(FILL[p.fill ?? "gold-fill"]!, [p.id, p.group], t);
        e.el.style.opacity = String(o * 0.92);
        e.extra![0]!.setAttribute("d", deg > 0.01 ? arc : "");
        e.extra![0]!.style.stroke = emphInk(INK[p.ink ?? "gold"]!, em, tone);
        e.extra![0]!.style.strokeWidth = "4.5";
        e.extra![0]!.style.opacity = String(o);
        if (e.html) {
          // the reading rides the bisector, just inside the arc; a full turn reads at the top
          const lab = px(full ? 90 : sweepLabelAngle(deg), r * 0.62);
          e.html.style.display = deg > 12 ? "" : "none";
          place(e.html, lab, "c", 0, o, em);
        }
      } else if ("grid" in p) {
        const a = this.at(p.at, t), [cw, ch] = cellSize(p), [nc, nr] = p.grid;
        const k = (c: number, r: number) => { const q = map(T([a[0] + c * cw, a[1] - r * ch])); return `${q[0].toFixed(2)} ${q[1].toFixed(2)}`; };
        e.el.setAttribute("d", `M${k(0, 0)}L${k(nc, 0)}L${k(nc, nr)}L${k(0, nr)}Z`);
        let inner = "";
        for (let c = 1; c < nc; c++) inner += `M${k(c, 0)}L${k(c, nr)}`;
        for (let r = 1; r < nr; r++) inner += `M${k(0, r)}L${k(nc, r)}`;
        e.extra![0]!.setAttribute("d", inner);
        const w = String(p.w ?? 4), ink = emphInk(INK[p.ink ?? "ink"]!, em, tone);
        e.el.style.fill = this.tinted(FILL[p.fill ?? "paper"]!, [p.id, p.group], t); e.el.style.stroke = ink; e.el.style.strokeWidth = w; e.el.style.opacity = String(o);
        e.extra![0]!.style.stroke = ink; e.extra![0]!.style.strokeWidth = w; e.extra![0]!.style.opacity = String(o);
        if (e.cells) {
          // the outline again, over the tints that lie on its inner half
          const { outline } = e.cells;
          outline.setAttribute("d", e.el.getAttribute("d")!);
          outline.style.stroke = ink; outline.style.strokeWidth = w; outline.style.opacity = String(o);
          this.drawCells(p, e.cells, t, map, T, s, o);
        }
      } else if ("dot" in p) {
        const c = P(p.dot);
        if (!Number.isFinite(c[1]) || c[1] < -60 || c[1] > this.box.h + 60) { e.el.style.opacity = "0"; continue; }
        e.el.setAttribute("cx", String(c[0])); e.el.setAttribute("cy", String(c[1]));
        e.el.setAttribute("r", String(p.r ?? 9));
        e.el.style.fill = emphInk(INK[p.ink ?? "ink"]!, em, tone);
        e.el.style.stroke = "var(--color-figure-paper)"; e.el.style.strokeWidth = "3";
        e.el.style.opacity = String(o);
      } else if ("angle" in p) {
        const v = P(p.angle[1]), a = P(p.angle[0]), b = P(p.angle[2]);
        const r = p.r ?? 62;
        let a0 = Math.atan2(a[1] - v[1], a[0] - v[0]), a1 = Math.atan2(b[1] - v[1], b[0] - v[0]);
        let dl = a1 - a0; while (dl > Math.PI) dl -= 2 * Math.PI; while (dl < -Math.PI) dl += 2 * Math.PI;
        const px = (ang: number, rr = r): P => [v[0] + rr * Math.cos(ang), v[1] + rr * Math.sin(ang)];
        const s0 = px(a0), s1 = px(a0 + dl * drawn);
        let d: string, arc: string;
        if (p.right) {
          const u0: P = [Math.cos(a0) * r * 0.62, Math.sin(a0) * r * 0.62], u1: P = [Math.cos(a1) * r * 0.62, Math.sin(a1) * r * 0.62];
          arc = `M${v[0] + u0[0]} ${v[1] + u0[1]}L${v[0] + u0[0] + u1[0]} ${v[1] + u0[1] + u1[1]}L${v[0] + u1[0]} ${v[1] + u1[1]}`;
          d = `M${v[0]} ${v[1]}L${v[0] + u0[0]} ${v[1] + u0[1]}L${v[0] + u0[0] + u1[0]} ${v[1] + u0[1] + u1[1]}L${v[0] + u1[0]} ${v[1] + u1[1]}Z`;
        } else {
          const large = Math.abs(dl * drawn) > Math.PI ? 1 : 0; const sweep = dl > 0 ? 1 : 0;
          arc = `M${s0[0]} ${s0[1]}A${r} ${r} 0 ${large} ${sweep} ${s1[0]} ${s1[1]}`;
          d = `M${v[0]} ${v[1]}L${s0[0]} ${s0[1]}A${r} ${r} 0 ${large} ${sweep} ${s1[0]} ${s1[1]}Z`;
        }
        e.el.setAttribute("d", d);
        e.el.style.fill = this.tinted(FILL[p.fill ?? "gold-fill"]!, [p.id, p.group], t);
        e.el.style.opacity = String(o * 0.92);
        e.extra![0]!.setAttribute("d", arc);
        e.extra![0]!.style.stroke = emphInk(INK[p.ink ?? "gold"]!, em, tone);
        e.extra![0]!.style.strokeWidth = "4.5";
        e.extra![0]!.style.opacity = String(o);
      } else if ("curve" in p) {
        const pts = p.curve.map(P);
        let d = `M${pts[0]![0]} ${pts[0]![1]}`;
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[Math.max(0, i - 1)]!, p1 = pts[i]!, p2 = pts[i + 1]!, p3 = pts[Math.min(pts.length - 1, i + 2)]!;
          d += `C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
        }
        e.el.setAttribute("d", d);
        e.el.setAttribute("pathLength", "1");
        e.el.style.strokeDasharray = "1 1"; e.el.style.strokeDashoffset = String(1 - drawn);
        e.el.style.stroke = emphInk(INK[p.ink ?? "ink"]!, em, tone); e.el.style.strokeWidth = String(p.w ?? 5); e.el.style.opacity = String(o);
      } else if ("plot" in p && this.curves.has(p.id)) {
        const runs = traceCurve(this.curves.get(p.id)!, this.viewAt(t), p.upto ? this.tOf(p.upto, t) : undefined);
        e.el.setAttribute("d", runs.map((run) => run.map((pt, k) => { const q = map(T(pt)); return `${k ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`; }).join("")).join(""));
        e.el.style.strokeDasharray = drawn < 1 ? "1 1" : ""; e.el.style.strokeDashoffset = String(1 - drawn);
        e.el.style.stroke = emphInk(INK[p.ink ?? "accent"]!, em, tone); e.el.style.strokeWidth = String(p.w ?? 6); e.el.style.opacity = String(o);
      } else if ("plot" in p) {
        const f = this.fn(p.id), v = this.viewAt(t), end = (x: number | string | undefined, k: string) => x === undefined ? undefined : constant(x, `plot ${p.id}: ${k}`);
        const range = traceRange(end(p.from, "from"), end(p.to, "to"), [v[0]!, v[2]!], p.upto ? this.at(p.upto, t)[0] : undefined);
        if (!range) { e.el.setAttribute("d", ""); continue; }
        const [x0, x1] = range;
        const lo = v[1]!, hi = v[3]!, span = hi - lo, n = 720;
        const inside = (y: number) => Number.isFinite(y) && y >= lo - span && y <= hi + span;
        // from a (on screen) toward b, the last x where the curve is still on screen, same side
        const edge = (a: number, b: number) => {
          const sa = Math.sign(f(a));
          for (let i = 0; i < 48; i++) {
            const m = (a + b) / 2, ym = f(m);
            if (inside(ym) && Math.sign(ym) === sa) a = m; else b = m;
          }
          return a;
        };
        const pt = (x: number) => { const q = map(T([x, Math.max(lo - span, Math.min(hi + span, f(x)))])); return `${q[0].toFixed(1)} ${q[1].toFixed(1)}`; };
        let d = "", pen = false, prev: number | null = null, px0 = x0;
        for (let k = 0; k <= n; k++) {
          const x = x0 + ((x1 - x0) * k) / n, y = f(x);
          const ok = Number.isFinite(y);
          // an asymptote: the graph leaves through one edge and returns through the other
          const jump = ok && prev !== null && ((prev > hi && y < lo) || (prev < lo && y > hi) || Math.abs(y - prev) > span * 4);
          const broke = (!ok && prev !== null) || jump;
          // follow the curve right up to the edge of the view, however close the break is
          if (broke && pen && inside(prev!)) d += `L${pt(edge(px0, x))}`;
          if (!ok || jump) pen = false;
          if (ok) {
            if (!pen && k > 0 && inside(y) && (jump || prev === null)) d += `M${pt(edge(x, px0))}`, pen = true;
            d += `${pen ? "L" : "M"}${pt(x)}`;
            pen = true;
          }
          prev = ok ? y : null;
          px0 = x;
        }
        e.el.setAttribute("d", d);
        e.el.style.strokeDasharray = "1 1"; e.el.style.strokeDashoffset = String(1 - drawn);
        e.el.style.stroke = emphInk(INK[p.ink ?? "accent"]!, em, tone); e.el.style.strokeWidth = String(p.w ?? 6); e.el.style.opacity = String(o);
      } else if ("axes" in p && p.axes === "polar") {
        this.drawPolar(e, p, map, o, em, tone);
      } else if ("axes" in p) {
        const v = this.viewAt(t);
        // when the view zooms out, ticks and numbers thin out in 1-2-5 steps
        const thin = (span: number, base: number) => {
          for (let m = 1; ; m *= 10) for (const f of [1, 2, 5]) if (span / (base * f * m) <= 24) return f * m;
        };
        const fx = thin(v[2]! - v[0]!, p.step ?? 1), step = (p.step ?? 1) * fx;
        const every = p.every ? p.every * fx : step * Math.max(1, Math.ceil((v[2]! - v[0]!) / step / 12));
        let d = "";
        const xs = axisSpan([v[0]!, v[2]!], p.xrange) ?? [v[0]!, v[0]!];
        const ys = axisSpan([v[1]!, v[3]!], p.yrange) ?? [v[1]!, v[1]!];
        const ax0 = map([xs[0], 0]), ax1 = map([xs[1], 0]), ay0 = map([0, ys[0]]), ay1 = map([0, ys[1]]);
        if (ys[0] <= 0 && ys[1] >= 0 && xs[1] > xs[0]) d += `M${ax0[0]} ${ax0[1]}L${ax1[0]} ${ax1[1]}`;
        const yAxis = p.y !== false;
        if (yAxis && xs[0] <= 0 && xs[1] >= 0 && ys[1] > ys[0]) d += `M${ay0[0]} ${ay0[1]}L${ay1[0]} ${ay1[1]}`;
        const nums: [string, P, string][] = [];
        for (let x = Math.ceil(xs[0] / step) * step; x <= xs[1] + 1e-9; x += step) {
          if (Math.abs(x) < 1e-9 && yAxis) continue;
          const q = map([x, 0]); d += `M${q[0]} ${q[1] - 10}L${q[0]} ${q[1] + 10}`;
          if (Math.abs(x / every - Math.round(x / every)) < 1e-6) nums.push([fmtNum(x), q, "s"]);
        }
        const yb = p.ystep ?? p.step ?? 1, fy = thin(v[3]! - v[1]!, yb), ystep = yb * fy;
        const yevery = p.yevery ? p.yevery * fy : p.ystep ? ystep * Math.max(1, Math.ceil((v[3]! - v[1]!) / ystep / 12)) : p.every ? p.every * fy : ystep * Math.max(1, Math.ceil((v[3]! - v[1]!) / ystep / 12));
        for (let y = Math.ceil(ys[0] / ystep) * ystep; yAxis && y <= ys[1] + 1e-9; y += ystep) {
          if (Math.abs(y) < 1e-9) continue;
          const q = map([0, y]); d += `M${q[0] - 10} ${q[1]}L${q[0] + 10} ${q[1]}`;
          if (Math.abs(y / yevery - Math.round(y / yevery)) < 1e-6) nums.push([fmtNum(y), q, "w"]);
        }
        e.el.setAttribute("d", d);
        e.el.style.stroke = emphInk(INK[p.ink ?? "muted"]!, em, tone); e.el.style.strokeWidth = "3.5"; e.el.style.opacity = String(o);
        // numbers that would touch each other (near the origin, or crowded) drop out, nearest the origin first
        {
          const o0 = map([0, 0]), fs = AXIS_NUM_PX[p.size ?? "s"]!, gap = LABEL_GAP * 0.62;
          const box = (n: [string, P, string]) => {
            const w = n[0].replace(/[^0-9.\-]/g, "").length * fs * 0.55 + 6, h = fs;
            const cx = n[2] === "s" ? n[1][0] : n[1][0] - gap - w / 2, cy = n[2] === "s" ? n[1][1] + gap + h / 2 : n[1][1];
            return { l: cx - w / 2, r: cx + w / 2, t: cy - h / 2, b: cy + h / 2 };
          };
          const order = nums.map((n, i) => ({ n, i, far: Math.hypot(n[1][0] - o0[0], n[1][1] - o0[1]) })).sort((a, b) => b.far - a.far);
          const kept: ReturnType<typeof box>[] = [], keep = new Set<number>();
          for (const { n, i } of order) {
            const bx = box(n);
            if (kept.some((k) => bx.l < k.r && bx.r > k.l && bx.t < k.b && bx.b > k.t)) continue;
            kept.push(bx); keep.add(i);
          }
          for (let i = nums.length - 1; i >= 0; i--) if (!keep.has(i)) nums.splice(i, 1);
        }
        const tags = (e.extraHtml ??= []);
        // haloed: a curve through its own zero crossing never cuts through the number there
        while (tags.length < nums.length) tags.push(div(`film-label film-axis-num halo${p.size && p.size !== "s" ? ` axis-${p.size}` : ""}`, this.labels));
        tags.forEach((el, k) => {
          const it = nums[k];
          el.style.display = it ? "" : "none";
          if (!it) return;
          if (el.dataset.v !== it[0]) { el.dataset.v = it[0]; el.innerHTML = tex(it[0]); }
          place(el, it[1], it[2], 0.62, o, 0);
        });
      } else if ("label" in p) {
        if (this.readouts.has(e.html!)) {
          let text = p.label;
          if (text.includes("@n")) text = text.replace(/@n/g, String(this.countIn(p.of ?? "", t)));
          if (/@[xy]/.test(text)) {
            const who = p.of ?? p.at, q = this.at(who, t);
            // as many decimals as the point's glides need: 2.00001 must not read as 2
            const dec = (x: number) => Math.min(6, (String(x).split(".")[1] ?? "").length);
            const inT = this.curves.has((this.geo.points[who] as { on?: string } | undefined)?.on ?? "");
            const digits = inT ? 2 : Math.max(3, ...this.glides.filter((g) => g.name === who).map((g) => dec(g.to)));
            text = text.replace(/@x/g, fmtNum(q[0], digits)).replace(/@y/g, fmtNum(q[1], inT ? 2 : 3));
          }
          text = text.replace(CURVE_READS, (_, what: "t" | "deg" | "r") => {
            const who = p.of ?? p.at, v = this.curveValue(what, who, t);
            // one decimal at most while it runs, so the reading does not flicker; the value itself where it rests
            const runs = Math.abs(this.curveValue(what, who, t + 0.02) - this.curveValue(what, who, t - 0.02)) > 1e-6;
            return runs && Number.isFinite(v) ? v.toFixed(what === "deg" ? 0 : 1).replace(/^-(0(\.0)?)$/, "$1") : fmtNum(v, 2);
          });
          if (readsLine(text)) {
            // the seg's own points, wherever `move` has taken them: the numbers count as the line slides or tilts
            const [a, b] = this.segLine(p.of!, t)!;
            text = fillLine(text, readLine(a, b), (v) => fmtNum(v, 2));
          }
          if (this.readouts.get(e.html!) !== text) { this.readouts.set(e.html!, text); e.html!.innerHTML = tex(text.replace(/\\frac/g, "\\dfrac")); }
        }
        const line = this.segLine(p.at, t);
        // a pinned label (a readout, a title) stays where it is on the card when the view zooms
        const m = p.pin ? this.px(t, this.view0).map : map;
        const anchor: P = line ? m(T([(line[0][0] + line[1][0]) / 2, (line[0][1] + line[1][1]) / 2])) : m(T(this.at(p.at, t)));
        place(e.html!, anchor, p.dir ?? "n", p.far ?? 1, o, grow, em);
        // a label that flies is on its way somewhere: it may cross other labels without shoving them
        if (p.flies) {
          const flying = !line && this.inFlight(p.at, t) ? "1" : "0";
          if (e.html!.dataset.flying !== flying) e.html!.dataset.flying = flying;
        }
        e.html!.dataset.px = anchor[0].toFixed(2);
        e.html!.dataset.py = anchor[1].toFixed(2);
      } else if ("dim" in p) {
        const a = P(p.dim[0]), b = P(p.dim[1]);
        const dirv = DIRS[p.side]!; const gap = LABEL_GAP * 0.7 * (p.far ?? 1);
        const q0: P = [a[0] + dirv[0] * gap, a[1] + dirv[1] * gap], q1: P = [b[0] + dirv[0] * gap, b[1] + dirv[1] * gap];
        const tick = 13;
        e.el.setAttribute("d", `M${q0[0] - dirv[0] * tick} ${q0[1] - dirv[1] * tick}L${q0[0]} ${q0[1]}L${q1[0]} ${q1[1]}L${q1[0] - dirv[0] * tick} ${q1[1] - dirv[1] * tick}`);
        e.el.style.stroke = emphInk(INK[p.ink ?? "ink"]!, em, tone); e.el.style.strokeWidth = "4"; e.el.style.opacity = String(o);
        place(e.html!, [(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2], p.side, 0.7, o, em);
      }
      void unit;
      if ("seg" in p || "vector" in p || "dim" in p || "curve" in p || "plot" in p || "axes" in p || ("circle" in p && (p.through || p.arc))) {
        // Open paths, including their ticks and arrowheads, encode exact joins
        // or coordinates. Keep them out of grow groups, but retain lit clipping.
        for (const el of [e.el, ...(e.extra ?? [])]) {
          if (em <= 0.02) continue;
          el.style.strokeWidth = String(parseFloat(el.style.strokeWidth) * (1 + 0.75 * em));
          el.dataset.hot = "1";
          el.dataset.em0 = em.toFixed(3);
        }
      } else if (em > grow && !("dot" in p || "grid" in p || "label" in p)) {
        // held: the outline keeps the light's weight; only what is left of an ordinary light still swells
        for (const el of [e.el, ...(e.extra ?? [])]) {
          if (el.style.strokeWidth) el.style.strokeWidth = String(parseFloat(el.style.strokeWidth) * (1 + 0.75 * em) / (1 + 0.75 * grow));
          if (grow > 0.02) { if (!this.emphList.some((x) => x.el === el)) this.markEm(el, grow); }
          else if (em > 0.02) { el.dataset.hot = "1"; el.dataset.em0 = em.toFixed(3); }
        }
      } else {
        if (em > 0.02 && !this.emphList.some((x) => x.el === e.el)) this.markEm(e.el, em);
        e.extra?.forEach((x) => { if (em > 0.02 && !x.classList.contains("film-em") && !this.emphList.some((q) => q.el === x)) this.markEm(x, em); });
      }
      if (light !== undefined && em > 0.02) {
        for (const el of [e.el, e.html, e.side, ...(e.extra ?? [])]) {
          if (el && !el.classList.contains("film-em")) el.dataset.light = light;
        }
      }
    }
    this.matrixView?.draw(t, this.matrixFrame(t, map, s));
    if (this.thingsModel) this.drawThings(t, map, s);
    this.rideFrames(t, map);
    this.finishEmphasis();
    const host = this.labels.parentElement;
    if (host) {
      limitGrow(host);
      this.syncThingStrokes();
      this.revealLit();
      if (this.nudgeReport) this.nudgeReport(this.capturedNudges(host));
      else this.applyNudges();
      host.dataset.moving = this.figureMoving(t) ? "1" : "0";
    }
  }
  /** The polar grid: circles and rays, the numbers under the polar axis, the angles named outside the last circle. */
  drawPolar(e: GeoStage["parts"][number], p: PolarAxesPart, map: (p: P) => P, o: number, em: number, tone: Tone) {
    const g = this.polar.get(p.id)!, ink = emphInk(INK[p.ink ?? "muted"]!, em, tone), size = p.size ?? "s";
    const ring = (r: number) => { const a = map([r, 0]), b = map([-r, 0]), k = ((a[0] - b[0]) / 2).toFixed(2); return `M${a[0]} ${a[1]}A${k} ${k} 0 1 0 ${b[0]} ${b[1]}A${k} ${k} 0 1 0 ${a[0]} ${a[1]}Z`; };
    const out = (deg: number, r = p.r) => map(onCircle([0, 0], r, deg)), pole = map([0, 0]);
    const ray = (deg: number) => { const q = out(deg); return `M${pole[0]} ${pole[1]}L${q[0].toFixed(2)} ${q[1].toFixed(2)}`; };
    e.el.setAttribute("d", ring(p.r) + [0, 90, 180, 270].map(ray).join(""));
    e.el.style.stroke = ink; e.el.style.strokeWidth = "3.5"; e.el.style.opacity = String(o);
    const faint = e.extra![0]!;
    faint.setAttribute("d", g.circles.slice(0, -1).map(ring).join("") + g.angles.filter((a) => a % 90).map(ray).join(""));
    faint.style.stroke = ink; faint.style.strokeWidth = "2.5"; faint.style.opacity = String(o * 0.4);
    const names = p.angles === "none" ? [] : g.named;
    const tags = (e.extraHtml ??= []);
    const text = [...g.numbers.map((v) => fmtNum(v)), ...names.map((a) => angleTex(a, p.angles === "deg" ? "deg" : "rad").replace("\\frac", "\\dfrac"))];
    while (tags.length < text.length) tags.push(div(`film-label film-axis-num halo${size === "s" ? "" : ` axis-${size}`}`, this.labels));
    tags.forEach((el, i) => {
      el.style.display = "";
      if (el.dataset.v !== text[i]) { el.dataset.v = text[i]!; el.innerHTML = tex(text[i]!); }
      if (i < g.numbers.length) {
        // under the axis, just inside its circle: the circle never runs through the number
        const q = map([g.numbers[i]!, 0]);
        return place(el, [q[0] - 8 - el.offsetWidth / 2, q[1] + 8 + el.offsetHeight / 2], "c", 0, o, 0);
      }
      // clear of the circle by the same air all round, whatever the label's shape
      const deg = names[i - g.numbers.length]!, q = out(deg), a = (deg * Math.PI) / 180, ux = Math.cos(a), uy = -Math.sin(a);
      const far = 14 + (el.offsetWidth / 2) * Math.abs(ux) + (el.offsetHeight / 2) * Math.abs(uy);
      place(el, [q[0] + ux * far, q[1] + uy * far], "c", 0, o, 0);
    });
  }
  /**
   * Things at time t. Each sits on its seat or flies between two; arriving and
   * leaving it is a little smaller and higher, inside its own place. A light
   * grows the thing about its own centre and boldens its stroke. The group's
   * extent already holds every place a thing will use, so a light and an
   * arrival do not change the shot's frame.
   */
  drawThings(t: number, map: (p: P) => P, s: number) {
    for (const { p, layout, extent, count } of this.thingGroups.values()) {
      if (!extent) continue;
      // the group's box in pixels: its own places, or the grid it sits in
      let tl: P, w: number, h: number, thingPx: number;
      if (layout) { tl = map(this.at(p.at!, t)); w = layout.w * s; h = layout.h * s; thingPx = layout.thing * s; }
      else { const g = this.grid(p.in!), [cw, ch] = cellSize(g); tl = map(this.at(g.at, t)); w = g.grid[0] * cw * s; h = g.grid[1] * ch * s; thingPx = IN_CELL * Math.min(cw, ch) * s; }
      let room = 0, extra = 0;
      if (count) {
        // how many it holds now; in a grid, whatever is in the cells (a cookie traded for a counter is still one)
        const n = this.countIn(p.in ?? p.id, t);
        const text = String(n);
        if (count.dataset.n !== text) { count.dataset.n = text; count.innerHTML = tex(text); }
        const gap = 14;
        // the widest and tallest numeral this count has shown, so a new digit never refits the shot
        const group = this.thingGroups.get(p.id)!;
        group.countWide = Math.max(count.offsetWidth, group.countWide ?? 0);
        group.countTall = Math.max(count.offsetHeight, group.countTall ?? 0);
        // (two pixels more than the numeral: its box must sit strictly inside the reserved room)
        room = gap + group.countTall + 2;
        extra = Math.max(0, group.countWide - w) / 2;
        count.style.transform = `translate(${(tl[0] + w / 2 - count.offsetWidth / 2).toFixed(2)}px, ${(tl[1] + h + gap).toFixed(2)}px)`;
        count.style.opacity = n > 0 ? "1" : "0";
      }
      // room for the arrival lift and the highlight's growth, so neither re-fits the shot
      const pad = thingPx * 0.28 + extra;
      extent.setAttribute("x", (tl[0] - pad).toFixed(2)); extent.setAttribute("y", (tl[1] - pad).toFixed(2));
      extent.setAttribute("width", (w + pad * 2).toFixed(2)); extent.setAttribute("height", (h + room + pad * 2).toFixed(2));
    }
    const flying: { g: SVGElement; t0: number }[] = [];
    for (const [name, v] of this.thingViews) {
      const { st, c, size } = this.thingAt(name, t);
      if (st.o < 0.002) { v.g.style.display = "none"; continue; }
      v.g.style.display = "";
      const q = map(c), px = size * s;
      const k = (px / 100) * (1 - 0.3 * st.pose);
      v.g.setAttribute("transform", `translate(${q[0].toFixed(2)} ${(q[1] - 0.2 * px * st.pose).toFixed(2)}) scale(${k.toFixed(4)}) translate(-50 -50)`);
      v.g.style.opacity = String(st.o);
      v.px = px;
      v.tick.style.strokeWidth = ((Math.max(3, px * 0.036) * 100) / px).toFixed(3);
      // one thing lit at a time: it grows about its own centre. A counted thing keeps a muted tick.
      v.tick.style.opacity = String(st.mark);
      if (st.lit > 0.02) this.markEm(v.art, st.lit);
      if (st.flying) flying.push({ g: v.g, t0: st.flightStart });
    }
    // a thing in flight passes over the others; the one that set off last is on top
    if (flying.length && this.thingLayer) {
      flying.sort((a, b) => a.t0 - b.t0);
      const kids = this.thingLayer.children, n = kids.length;
      if (flying.some((f, i) => kids[n - flying.length + i] !== f.g)) for (const f of flying) this.thingLayer.appendChild(f.g);
    }
  }
  /** Bolden a lit thing's outline to match the emphasis that survived the neighbour check. */
  syncThingStrokes() {
    for (const v of this.thingViews.values()) {
      if (v.px <= 0) continue;
      const bold = 1 + 0.75 * Number(v.art.dataset.em0 || v.art.dataset.em || 0);
      for (const l of v.layers) l.el.style.strokeWidth = ((thingStroke(v.px, l.w) * 100) / v.px * bold).toFixed(3);
    }
  }
  /**
   * A box's width and height in pixels. A stretched graph scales x and y on
   * their own, so a table drawn beside it maps each side separately; `s` is
   * only the smaller of the two scales.
   */
  pxSize(b: Box, map: (p: P) => P, s: number): [number, number] {
    if (!this.geo.stretch) return [b.w * s, b.h * s];
    const a = map([b.x, b.y]), c = map([b.x + b.w, b.y + b.h]);
    return [Math.abs(c[0] - a[0]), Math.abs(a[1] - c[1])];
  }
  /** A rectangle in pixels from a box in units. */
  rectPath(b: Box, map: (p: P) => P, s: number, r = 0) {
    const tl = map([b.x, b.y + b.h]);
    const [w, h] = this.pxSize(b, map, s);
    return roundRect(tl[0], tl[1], w, h, r);
  }
  /** A solid sets its own elements; the stage lends it its place, its fades and its tints. */
  drawSolid(v: SolidView, t: number, map: (p: P) => P) {
    const { p } = v, names = (list: string[]) => list.flatMap((n) => (n ? [`${p.id}.${n}`] : [p.id, ...(p.group ? [p.group] : [])]));
    v.draw(t, {
      map, at: this.at(p.at, t), beside: p.slice?.beside ? this.at(p.slice.beside, t) : undefined,
      state: (list, start) => this.chainState(names(list), start, t),
      tint: (base, list) => this.tinted(base, names(list), t),
    });
    for (const m of v.problems) this.tableIssues.add(m);
  }
  /** The bar and its two aligned scales. Tick positions never move to accommodate text. */
  drawBar(v: BarView, g: SVGElement, t: number, map: (p: P) => P, s: number) {
    const { p } = v, spec = this.barSpec(p, t);
    const plan = planBar(spec, this.barCuts.get(p.id) ?? [], this.barShades.get(p.id) ?? [], t);
    const own = this.chainState([p.id, ...(p.group ? [p.group] : [])], !!p.start, t);
    const whole = this.chainState([`${p.id}.whole`], true, t);
    const o = own.o * whole.o, ink = INK[p.ink ?? "accent"]!;
    const show = (el: SVGElement | HTMLElement, opacity: number) => { el.style.display = opacity < 0.002 ? "none" : ""; el.style.opacity = String(opacity); };
    g.style.display = own.o < 0.002 ? "none" : "";
    if (own.o < 0.002) {
      for (const el of [v.title, ...v.scales.map(x => x.caption), ...v.marks.flatMap(x => [x.top, x.amount]), ...v.values]) el.style.display = "none";
      return;
    }
    show(v.base, o); v.base.setAttribute("d", this.rectPath(plan.whole, map, s));
    const shade = this.chainState([`${p.id}.part`], true, t);
    show(v.part, o * shade.o * (plan.part.w > 1e-9 ? 1 : 0));
    v.part.setAttribute("d", this.rectPath(plan.part, map, s));
    v.part.style.fill = ink;
    const k = (x: number, y: number) => { const a = map([x, y]); return `${a[0].toFixed(2)} ${a[1].toFixed(2)}`; };
    const b = plan.whole, top = b.y + b.h;
    let fine = "", major = "";
    for (const cut of plan.cuts) {
      const x = b.x + cut.share * b.w;
      const d = `M${k(x, top)}L${k(x, top - b.h * cut.progress)}`;
      if (plan.divisions <= 10 || Math.abs(cut.share * 10 - Math.round(cut.share * 10)) < 1e-7) major += d;
      else fine += d;
    }
    show(v.cuts, o); v.cuts.setAttribute("d", fine);
    show(v.major, o); v.major.setAttribute("d", major);
    const highlight = Math.max(own.em, whole.em, shade.em);
    // The bar itself grows and boldens. The old gold ring was a second shape around it.
    show(v.ring, 0); v.ring.setAttribute("d", this.rectPath(shade.em > 0 ? plan.part : b, map, s));
    // The shaded part is a piece of its bar: lit on its own it deepens where it is. Growing it
    // pulled it out of the bar's outline for the length of a word, which read as a twitch.
    const lit = own.em > 0.02 || whole.em > 0.02 ? 0 : clamp(shade.em);
    v.part.style.fillOpacity = (0.32 + 0.3 * lit).toFixed(3);
    v.part.style.stroke = lit > 0.02 ? ink : "";
    v.part.style.strokeWidth = lit > 0.02 ? (3 * lit).toFixed(2) : "";
    if (highlight > 0.02 && lit === 0) this.markEm(g, Math.max(own.em, whole.em));
    const unit = this.chainState([`${p.id}.unit`], false, t);
    show(v.unit, o * unit.o); v.unit.setAttribute("d", this.rectPath(shareBox(spec, 0, 1 / plan.divisions), map, s));
    const values = this.chainState([`${p.id}.values`], false, t);
    const settled = plan.cuts.every(c => c.progress > 0.999);
    if (values.o > 0.5 && plan.divisions > v.values.length)
      this.tableIssues.add(`bar ${p.id}: per-piece values need at most 20 pieces. Hide .values before a finer partition.`);
    const cells = barCells(spec, plan.divisions);
    v.values.forEach((el, i) => {
      const cell = cells[i], opacity = cell && settled && plan.divisions <= v.values.length ? o * values.o : 0;
      show(el, opacity);
      if (!cell || opacity < 0.002) return;
      const content = cell.amount === undefined ? "?" : Number.isInteger(cell.amount) ? fmtNum(cell.amount) : `\\frac{${fmtNum(spec.whole!)}}{${plan.divisions}}`;
      if (el.dataset.value !== content) { el.innerHTML = tex(content); el.dataset.value = content; }
      if (opacity > 0.5) fitCellLabel(el, cell.box.w * s, cell.box.h * s);
      place(el, map(cell.center), "c", 0, opacity, values.em);
      if (opacity > 0.5 && !fits(labelInk(el).w, labelInk(el).h, cell.box.w * s, cell.box.h * s, labelMargin(el), labelMargin(el)))
        this.tableIssues.add(`bar ${p.id}: a per-piece value does not fit. Widen the bar or hide .values.`);
    });
    const title = this.chainState([`${p.id}.title`], true, t);
    // an empty title draws nothing: a bracket with no words over it is only a stray line for labels to touch
    if (p.title === "") { show(v.bracket, 0); show(v.title, 0); }
    else show(v.bracket, o * title.o);
    v.bracket.setAttribute("d", `M${k(b.x, top + 0.22)}V${map([0, top + 0.6])[1]}H${map([b.x + b.w, 0])[0]}V${map([0, top + 0.22])[1]}`);
    if (p.title !== "") { show(v.title, o * title.o); place(v.title, map([b.x + b.w / 2, top + 1.35]), "c", 0, o * title.o, title.em); }
    const scaleStates = {
      top: this.chainState([`${p.id}.scale`], false, t),
      amount: this.chainState([`${p.id}.amounts`], false, t),
    };
    const levels = new Map<string, { top: number; amount: number }>();
    for (const sc of v.scales) {
      const st = scaleStates[sc.kind], axis = sc.kind === "top" ? "share" : "amount";
      const a = barAnchor(spec, `${axis}:0`), z = barAnchor(spec, `${axis}:1`);
      show(sc.line, own.o * st.o);
      sc.line.setAttribute("d", `M${k(...a)}L${k(...z)}`);
      show(sc.caption, own.o * st.o);
      place(sc.caption, map([a[0] - 0.35, a[1]]), "w", 0, own.o * st.o, st.em);
      const visible: { m: BarView["marks"][number]; x: number; y: number; el: HTMLElement; opacity: number; em: number }[] = [];
      for (const m of v.marks) {
        const end = m.id === "zero" || m.id === "end";
        const ms = this.chainState([`${p.id}.mark.${m.id}`, `${p.id}.mark.${m.id}.${sc.kind}`], end, t);
        const opacity = own.o * st.o * ms.o, el = sc.kind === "top" ? m.top : m.amount;
        const tick = sc.kind === "top" ? m.topTick : m.amountTick;
        const pos = barAnchor(spec, `${axis}:${m.value}`), [x, y] = map(pos);
        const level = levels.get(m.id) ?? { top: 0, amount: 0 }; level[sc.kind] = opacity; levels.set(m.id, level);
        show(el, opacity); show(tick, opacity);
        tick.setAttribute("d", `M${x} ${y - 8}V${y + 8}`); tick.style.stroke = end ? INK.muted! : ink;
        el.style.color = end ? INK.ink! : ink;
        if (opacity >= 0.002) visible.push({ m, x, y, el, opacity, em: Math.max(st.em, ms.em) });
      }
      const xs = spreadBarLabels(visible.map(x => ({ x: x.x, w: x.el.offsetWidth * 1.08 })), map([b.x, 0])[0] - 32, map([b.x + b.w, 0])[0] + 48, 22);
      if (!xs) this.tableIssues.add(`bar ${p.id}: ${sc.kind} labels cannot fit. Show fewer marks together or widen the bar.`);
      visible.forEach((label, i) => {
        const x = xs?.[i] ?? label.x, dir = sc.kind === "top" ? -1 : 1;
        place(label.el, [x, label.y + dir * 56], "c", 0, label.opacity, label.em);
      });
      // One leader path per mark, rebuilt for both scales on every seek.
      for (const m of v.marks) {
        if (sc.kind === "top") { m.leaders.setAttribute("d", ""); show(m.leaders, own.o); }
        const idx = visible.findIndex(x => x.m === m);
        if (idx < 0) continue;
        const l = visible[idx]!, x = xs?.[idx] ?? l.x, dir = sc.kind === "top" ? -1 : 1;
        if (Math.abs(x - l.x) > 3) m.leaders.setAttribute("d", (m.leaders.getAttribute("d") ?? "") + `M${l.x} ${l.y + dir * 12}L${x} ${l.y + dir * 32}`);
      }
    }
    for (const m of v.marks) {
      const lv = levels.get(m.id)!;
      show(m.guide, m.id === "zero" || m.id === "end" ? 0 : Math.min(lv.top, lv.amount) * 0.6);
      m.guide.setAttribute("d", `M${k(...barAnchor(spec, `share:${m.value}`))}L${k(...barAnchor(spec, `amount:${m.value}`))}`);
    }
  }
  /**
   * A table at time t. Each cell follows fades on itself, its row, its column
   * and the table, then dims if a "given" restricts the table to another row or
   * column (the header row stays legible as context). The grid shows as soon as
   * any cell does.
   */
  drawTable(v: TableView, g: SVGElement, t: number, map: (p: P) => P, s: number) {
    const { p } = v;
    const spec = this.tableSpec(p, t), givens = this.givens.get(p.id) ?? [], start = !!p.start;
    const own = this.chainState([p.id], start, t);
    let frameO = own.o;
    for (const { r, c, bg, el, tint: wash } of v.cells) {
      const st = this.chainState([p.id, `${p.id}.row.${r}`, `${p.id}.col.${c}`, `${p.id}.cell.${r}.${c}`], start, t);
      frameO = Math.max(frameO, st.o);
      const level = (target: string) => (inRegion(target, r, c) ? 1 : (r === 0 && target.startsWith("row.")) || (c === 0 && target.startsWith("col.")) ? CONTEXT : DIM);
      const o = st.o * restriction(givens, t, level, ease);
      const box = tableCell(spec, r, c);
      if (wash) wash.style.display = o < 0.002 ? "none" : "";
      if (o < 0.002) { el.style.display = "none"; bg.style.display = "none"; continue; }
      el.style.display = ""; bg.style.display = "";
      if (wash) {
        wash.setAttribute("d", this.rectPath(box, map, s));
        const ids = [p.id, p.group, `${p.id}.row.${r}`, `${p.id}.col.${c}`, `${p.id}.cell.${r}.${c}`];
        wash.style.fill = this.tinted("transparent", ids, t);
        el.style.color = this.inkOver("none", ids, t);
        wash.style.opacity = String(o);
      }
      bg.setAttribute("d", this.rectPath(box, map, s));
      const head = r === 0 || c === 0;
      const tint = head ? "var(--color-figure-head-tint, color-mix(in srgb, var(--color-muted-text) 9%, transparent))" : "transparent";
      bg.style.fill = tint;
      bg.style.stroke = st.em > 0.02 ? st.tone(INK[p.ink ?? "ink"]!) : "none";
      bg.style.strokeWidth = st.em > 0.02 ? String(3 + 4 * st.em) : "0";
      bg.style.opacity = String(o);
      if (st.grow > 0.02) this.markEm(bg, st.grow);
      const [pw, ph] = this.pxSize(box, map, s);
      // a dimmed cell keeps the type size it had, also when its frame is drawn on its own
      if (o > 0.5 || (st.o > 0.3 && this.dims.has(p.id))) fitCellLabel(el, pw, ph);
      place(el, map([box.x + box.w / 2, box.y + box.h / 2]), "c", 0, o, st.grow, st.em);
      if (o > 0.5 && !fits(labelInk(el).w, labelInk(el).h, pw, ph, labelMargin(el), labelMargin(el)))
        this.tableIssues.add(`table ${p.id}: "${(el.textContent ?? "").trim()}" does not fit cell (${r}, ${c}): ${Math.round(el.offsetWidth)} by ${Math.round(el.offsetHeight)} px in a cell ${Math.round(pw)} by ${Math.round(ph)} px. Widen the cell or shorten the text.`);
    }
    g.style.display = frameO < 0.002 ? "none" : "";
    if (frameO < 0.002) return;
    const whole = tableBox(spec), [cw, ch] = spec.cell, lw = spec.labelW ?? cw;
    const k = (x: number, y: number) => { const q = map([x, y]); return `${q[0].toFixed(2)} ${q[1].toFixed(2)}`; };
    const top = whole.y + whole.h, bottom = whole.y, left = whole.x, right = whole.x + whole.w;
    let d = `M${k(left, top)}L${k(right, top)}L${k(right, bottom)}L${k(left, bottom)}Z`;
    for (let r = 1; r <= p.rows.length; r++) d += `M${k(left, top - r * ch)}L${k(right, top - r * ch)}`;
    for (let c = 0; c < p.head.length; c++) { const x = left + lw + c * cw; d += `M${k(x, top)}L${k(x, bottom)}`; }
    v.grid.setAttribute("d", d);
    v.grid.style.opacity = String(frameO);
    if (p.ink) v.grid.style.stroke = INK[p.ink]!;
    let rules = "";
    if (p.totals) {
      rules += `M${k(left, top - p.rows.length * ch)}L${k(right, top - p.rows.length * ch)}`;
      const x = left + lw + (p.head.length - 1) * cw;
      rules += `M${k(x, top)}L${k(x, bottom)}`;
    }
    v.rules.setAttribute("d", rules);
    v.rules.style.opacity = String(frameO);
    if (p.ink) v.rules.style.stroke = INK[p.ink]!;
    for (const [target, band] of v.bands) {
      const bo = bandOpacity(givens, t, target, ease) * frameO;
      band.style.display = bo < 0.002 ? "none" : "";
      if (bo < 0.002) continue;
      band.setAttribute("d", this.rectPath(tableRegion(spec, target), map, s, 10));
      band.style.opacity = String(bo);
    }
  }
  /**
   * A mosaic at time t. A slab (its base and name) follows fades on itself and
   * the mosaic; its colored part also needs `m.parts` or `m.part.i` (or the part
   * starting shown), so a lesson can draw the groups first and color them after.
   * A "given" dims every other slab.
   */
  drawMosaic(v: MosaicView, g: SVGElement, t: number, map: (p: P) => P, s: number) {
    const { p } = v;
    const spec = this.mosaicSpec(p, t), givens = this.givens.get(p.id) ?? [], start = !!p.start;
    let any = 0;
    const fill = FILL[p.fill ?? "accent-fill"]!, rest = FILL[p.rest ?? "paper"]!, ink = INK[p.ink ?? "ink"]!;
    v.slabs.forEach((sl, idx) => {
      const i = idx + 1;
      const sb = this.chainState([p.id, `${p.id}.slab.${i}`], start, t);
      const pt = this.chainState([`${p.id}.parts`, `${p.id}.part.${i}`], start, t);
      const dim = restriction(givens, t, (target) => (target === `slab.${i}` ? 1 : DIM), ease);
      const baseO = sb.o * dim, partO = Math.min(sb.o, pt.o) * dim;
      any = Math.max(any, baseO);
      const box = slabBox(spec, i), pb = partBox(spec, i), rb = restBox(spec, i);
      const set = (el: SVGElement, o: number) => { el.style.display = o < 0.002 ? "none" : ""; el.style.opacity = String(o); };
      set(sl.base, baseO);
      sl.base.setAttribute("d", this.rectPath(box, map, s));
      sl.base.style.fill = rest;
      sl.base.style.stroke = ink;
      set(sl.part, partO);
      sl.part.setAttribute("d", this.rectPath(pb, map, s));
      sl.part.style.fill = fill;
      sl.part.style.stroke = ink;
      if (pt.em > 0.02) this.markEm(sl.part, pt.em);
      if (sb.em > 0.02) this.markEm(sl.base, sb.em);
      // the colored edge: the line a learner reads
      const a = p.slice === "rows" ? map([pb.x + pb.w, pb.y]) : map([pb.x, pb.y + pb.h]);
      const b = p.slice === "rows" ? map([pb.x + pb.w, pb.y + pb.h]) : map([pb.x + pb.w, pb.y + pb.h]);
      set(sl.edge, partO * (spec.groups[idx]!.k > 0 ? 1 : 0));
      sl.edge.setAttribute("d", `M${a[0].toFixed(2)} ${a[1].toFixed(2)}L${b[0].toFixed(2)} ${b[1].toFixed(2)}`);
      sl.edge.style.stroke = emphInk(INK[p.fill === "warm-fill" ? "warm" : p.fill === "gold-fill" ? "gold" : p.fill === "blue-fill" ? "blue" : p.fill === "violet-fill" ? "violet" : "accent"]!, pt.em, pt.tone);
      sl.edge.style.strokeWidth = "5";
      if (pt.em > 0.02) this.markEm(sl.edge, pt.em);
      const ringO = bandOpacity(givens, t, `slab.${i}`, ease) * sb.o;
      set(sl.ring, ringO);
      sl.ring.setAttribute("d", this.rectPath(box, map, s));
      if (sl.name) {
        const nm = this.chainState([p.id, `${p.id}.slab.${i}`, `${p.id}.name.${i}`], start, t);
        const o = nm.o * dim;
        sl.name.style.display = o < 0.002 ? "none" : "";
        if (p.slice === "rows") place(sl.name, map([box.x, box.y + box.h / 2]), "w", 0.6, o, Math.max(nm.em, sb.em));
        else place(sl.name, map([box.x + box.w / 2, box.y + box.h]), "n", 0.6, o, Math.max(nm.em, sb.em));
      }
      const room = (bx: Box, el: HTMLElement) => bx.w * s > el.offsetWidth + 14 && bx.h * s > el.offsetHeight + 4;
      if (sl.kEl) {
        const o = partO * (spec.groups[idx]!.k > 0 && room(pb, sl.kEl) ? 1 : 0);
        sl.kEl.style.display = o < 0.002 ? "none" : "";
        place(sl.kEl, map([pb.x + pb.w / 2, pb.y + pb.h / 2]), "c", 0, o, pt.em);
      }
      if (sl.restEl) {
        const o = baseO * (spec.groups[idx]!.k < spec.groups[idx]!.n && room(rb, sl.restEl) ? 1 : 0);
        sl.restEl.style.display = o < 0.002 ? "none" : "";
        place(sl.restEl, map([rb.x + rb.w / 2, rb.y + rb.h / 2]), "c", 0, o, 0);
      }
    });
    const gd = p.guide ? this.chainState([p.id, `${p.id}.guide`], start, t) : { o: 0, em: 0, tone: GOLD };
    v.guide.style.display = gd.o < 0.002 ? "none" : "";
    if (gd.o >= 0.002) {
      const [a, b] = guideLine(spec).map((q) => map(q));
      v.guide.setAttribute("d", `M${a![0].toFixed(2)} ${a![1].toFixed(2)}L${b![0].toFixed(2)} ${b![1].toFixed(2)}`);
      v.guide.style.opacity = String(gd.o);
      v.guide.style.strokeWidth = "5";
      v.guide.style.stroke = emphInk("var(--color-figure-warm)", gd.em, gd.tone);
      any = Math.max(any, gd.o);
    }
    g.style.display = any < 0.002 ? "none" : "";
    if (any < 0.002) for (const el of [...v.slabs.flatMap((sl) => [sl.name, sl.kEl, sl.restEl])]) if (el) el.style.display = "none";
  }
  /**
   * A place-value chart at time t. Pieces sit where the model puts them (a trade
   * in progress is a lerp between two layouts); their visibility follows fades
   * on the piece, its pile, its row or the chart, and a piece cut from another
   * is as visible as its parent was. Names and the point are the chart's frame.
   */
  drawBlocks(v: BlocksView, t: number, map: (p: P) => P, s: number, chartO: number) {
    const { model: m, p } = v;
    const shown = p.rows[0]!.shown ?? [];
    const startOf = (id: string) => !!p.start || shown.includes(m.placeOf(id));
    // pushed in on one piece, the chart's frame waits for the first pull-back
    const ff = this.frameFrom.get(p.id);
    const frameO = chartO * (!p.focus ? 1 : ff ? ease((t - ff.t0) / ff.dur) : 0);
    const lines = m.linesAt(t);
    const pieceO = new Map<string, number>();
    const lineW = Math.max(1.2, 0.055 * s), bodyW = Math.max(1.2, 0.05 * s);
    for (const piece of m.pieces()) {
      const el = v.pieces.get(piece.id)!;
      const box = m.positionAt(piece.id, t);
      const hideAll = () => { el.body.style.display = "none"; el.lines.style.display = "none"; el.ring.style.display = "none"; for (const ov of el.overlays.values()) ov.style.display = "none"; };
      if (!box) { hideAll(); continue; }
      const own = this.chainState(prefixes(piece.id), startOf(piece.id), t);
      let o = own.o;
      if (piece.from) o = Math.max(o, this.chainState(prefixes(piece.from), startOf(piece.from), t).o);
      // and a piece fused from ten is as visible as they were
      for (const part of piece.of ?? []) o = Math.max(o, this.chainState(prefixes(part), startOf(part), t).o);
      o *= chartO;
      pieceO.set(piece.id, o);
      if (o < 0.002) { hideAll(); continue; }
      el.body.style.display = ""; el.lines.style.display = "";
      const tl = map([box.x, box.y + box.h]);
      const w = box.w * s, h = box.h * s;
      el.body.setAttribute("d", roundRect(tl[0], tl[1], w, h, 0.07 * s));
      const base = INK[piece.ink] ?? INK.accent!;
      // A lit piece keeps its size and its place: a gold outline drawn inside its own edge, and a deeper fill.
      // Every piece of a lit pile lights the same way, so none pushes into the piece beside it.
      const lit = own.em > 0.02 ? clamp(own.em) : 0;
      el.body.style.fill = lit ? `color-mix(in srgb, ${base} ${Math.round(100 - LIT_FILL * lit)}%, var(--color-figure-ink))` : base;
      el.body.style.stroke = lit ? emphInk("var(--color-figure-ink)", own.em, own.tone) : "var(--color-figure-ink)";
      el.body.style.strokeWidth = String(bodyW);
      el.body.style.opacity = String(o);
      if (lit) {
        // thin enough on a rod or a cube that its own color still shows through the middle
        const rw = Math.min(Math.max(3.5, 0.2 * s), 7, 0.2 * Math.min(w, h)) * lit;
        el.ring.style.display = "";
        el.ring.setAttribute("d", roundRect(tl[0] + rw / 2, tl[1] + rw / 2, w - rw, h - rw, Math.max(0, 0.07 * s - rw / 2)));
        el.ring.style.stroke = own.tone("var(--color-figure-ink)");
        el.ring.style.strokeWidth = rw.toFixed(2);
        el.ring.style.opacity = String(o);
        el.body.dataset.lit = lit.toFixed(3);
      } else { el.ring.style.display = "none"; delete el.body.dataset.lit; }
      // unit lines: the cuts that make a flat ten rods and a rod ten squares
      let d = "";
      const cell = s * (box.h / (piece.kind === "square" ? 1 : 10));
      if (piece.kind === "flat") {
        for (let i = 1; i < 10; i++) {
          if (lines.v > 0) d += `M${(tl[0] + i * cell).toFixed(2)} ${tl[1].toFixed(2)}v${(h * lines.v).toFixed(2)}`;
          if (lines.h > 0) d += `M${tl[0].toFixed(2)} ${(tl[1] + i * cell).toFixed(2)}h${(w * lines.h).toFixed(2)}`;
        }
      } else if (piece.kind === "rod" && lines.h > 0) {
        for (let i = 1; i < 10; i++) d += `M${tl[0].toFixed(2)} ${(tl[1] + i * cell).toFixed(2)}h${(w * lines.h).toFixed(2)}`;
      }
      el.lines.setAttribute("d", d);
      el.lines.style.strokeWidth = String(lineW);
      el.lines.style.opacity = String(o);
      for (const [sub, ov] of el.overlays) {
        const st = this.chainState([`${piece.id}.${sub}`], false, t);
        if (st.em < 0.002) { ov.style.display = "none"; continue; }
        const sb = subBox(piece.kind, box, sub);
        const q = map([sb.x, sb.y + sb.h]);
        ov.style.display = "";
        ov.setAttribute("d", roundRect(q[0], q[1], sb.w * s, sb.h * s, 0.08 * s));
        ov.style.fill = "none";
        ov.style.stroke = st.tone("var(--color-figure-ink)");
        ov.style.strokeWidth = String(3 + 3 * st.em);
        ov.style.opacity = String(o);
        this.markEm(ov, st.em);
      }
    }
    // the frame: place names, the digit row, the point
    const li = m.stateIndexAt(t);
    const layout = m.layouts[li]!;
    const pileO = (place: Place) => {
      let o = 0;
      for (const pc of m.states[li]![place] ?? []) o = Math.max(o, pieceO.get(pc.id) ?? 0);
      return o;
    };
    let rowO = 0;
    for (const place of m.places) rowO = Math.max(rowO, this.chainState(prefixes(`${p.id}.${m.rowId}.${place}`), startOf(`${p.id}.${m.rowId}.${place}.0`), t).o, pileO(place));
    rowO *= frameO;
    for (const c of layout.columns) {
      const head = v.heads.get(c.place)!;
      const { em, tone } = this.chainState([`${p.id}.place.${c.place}`], false, t);
      head.style.color = em > 0.02 ? emphInk("var(--color-muted-text)", em, tone) : "";
      head.style.display = frameO < 0.002 ? "none" : "";
      place(head, map([c.cx, m.headY]), "c", 0, frameO, em);
      const dcell = v.digits.get(c.place);
      if (dcell) {
        const ph = m.digits.placeholder[c.place];
        const own = this.chainState([`${p.id}.digit.${c.place}`], false, t);
        // digits that wait come in one at a time on their own `show`, or all at once on the numeral's
        const o = p.digits === "later" ? this.chainState([`${p.id}.digit.${c.place}`, `${p.id}.digits`], false, t).o * frameO : ph ? own.o * frameO : rowO;
        const all = this.chainState([`${p.id}.digits`], false, t);
        const { em, tone } = all.em > own.em ? all : own;
        dcell.style.display = o < 0.002 ? "none" : "";
        // the label is placed as at rest; a light changes only the glyph inside it
        place(dcell, map([c.cx, m.digitY]), "c", 0, o, 0);
        lightDigit(dcell, em, ph ? "var(--color-figure-accent)" : "var(--color-figure-ink)", tone);
      }
      const count = v.counts.get(c.place);
      if (count) {
        const n = m.countAt(c.place, t), pile = m.pileAt(c.place, t), o = pileO(c.place);
        if (!n || !pile || o < 0.002) count.style.display = "none";
        else {
          count.style.display = "";
          if (count.dataset.v !== String(n)) { count.dataset.v = String(n); count.innerHTML = tex(String(n)); }
          // the count wears the pile's color when the pile is one color
          const inks = new Set((m.states[li]![c.place] ?? []).map((pc) => pc.ink));
          count.style.color = inks.size === 1 ? INK[[...inks][0]!]! : "";
          const em = this.chainState([`${p.id}.count.${c.place}`], false, t).em;
          place(count, map([pile.x + pile.w / 2, pile.y + pile.h]), "n", 0.8, o, em);
        }
      }
    }
    if (layout.pointX !== undefined && p.point !== false) {
      const { em, tone } = this.chainState([`${p.id}.point`], false, t);
      const q = map([layout.pointX, m.digitY]);
      v.point.style.display = "";
      v.point.setAttribute("cx", String(q[0])); v.point.setAttribute("cy", String(q[1] + 24));
      v.point.setAttribute("r", "9");
      v.point.style.fill = em > 0 ? tone("var(--color-figure-ink)") : "var(--color-figure-ink)";
      v.point.style.opacity = String(frameO);
      const a = map([layout.pointX, layout.top + 0.6]), b = map([layout.pointX, m.digitY + (m.headY - m.digitY) * 0.45]);
      v.pointLine.style.display = "";
      v.pointLine.setAttribute("d", `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`);
      v.pointLine.style.opacity = String(frameO * (0.35 + em * 0.5));
    } else { v.point.style.display = "none"; v.pointLine.style.display = "none"; }
    for (const { spec, el } of v.labels) {
      const st = this.chainState([spec.id], !!spec.start, t);
      if (st.o < 0.002) { el.style.display = "none"; continue; }
      el.style.display = "";
      const b = m.boxOf(`${p.id}.${spec.on}`, t);
      const dir: Dir = spec.dir ?? "n";
      const ax = dir.includes("e") ? b.x + b.w : dir.includes("w") ? b.x : b.x + b.w / 2;
      const ay = dir.includes("n") ? b.y + b.h : dir.includes("s") ? b.y : b.y + b.h / 2;
      place(el, map([ax, ay]), dir, spec.far ?? 1, st.o * chartO, st.em);
    }
  }
}
const DIRS: Record<string, P> = {
  n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [0.71, -0.71], nw: [-0.71, -0.71], se: [0.71, 0.71], sw: [-0.71, 0.71], c: [0, 0],
};
/** How far a label sits from the thing it names, before `far` scales it. */
const LABEL_GAP = 58;
/** The parts of a label that read a curve or a circle: @t, @deg, @r. */
const CURVE_READS = /@(t|deg|r)\b/g;
/** Axis numbers, in stage pixels, by the axes part's `size` (film.css draws the same sizes). */
const AXIS_NUM_PX: Record<string, number> = { s: 34, m: 46, l: 56 };
/** What a light turns a part's own colour into. Gold unless the highlight names an `ink`. */
type Tone = (own: string) => string;
const GOLD: Tone = () => "var(--color-figure-gold)";
const TONES = new Map<string, Tone>([["own", (own) => own], ...Object.entries(INK).map(([k, css]): [string, Tone] => [k, () => css])]);
const toneOf = (ink?: string): Tone => (ink === undefined || ink === "gold" ? GOLD : TONES.get(ink)!);
const mixTones = (from: Tone, to: Tone, u: number): Tone =>
  u >= 0.999 ? to : (own) => `color-mix(in srgb, ${from(own)} ${Math.round((1 - u) * 100)}%, ${to(own)})`;
/** A highlight deepens the ink toward gold, or the highlight's own tone. The wash behind an element is not a highlight. */
function emphInk(ink: string, em: number, tone: Tone = GOLD): string {
  if (em <= 0.001 || ink === "none") return ink;
  const keep = Math.round((1 - Math.min(1, em)) * 100);
  return `color-mix(in srgb, ${ink} ${keep}%, ${tone(ink)})`;
}
/**
 * A lit digit of a place-value chart turns gold, thickens, and grows a little
 * from its own baseline, inside the room its label already has. The label's
 * box does not change, so its foot, the digits beside it and the row all stay
 * where they are; the stroke thickens the glyph without widening it.
 */
function lightDigit(el: HTMLElement, em: number, ink: string, tone: Tone = GOLD) {
  const glyph = el.querySelector<HTMLElement>(".base");
  if (em <= 0.02) {
    el.style.color = "";
    el.style.removeProperty("-webkit-text-stroke");
    if (glyph) glyph.style.transform = "";
    delete el.dataset.lit;
    return;
  }
  const lit = clamp(em);
  el.style.color = emphInk(ink, lit, tone);
  el.style.setProperty("-webkit-text-stroke", `${(0.028 * lit).toFixed(4)}em currentColor`);
  el.dataset.lit = lit.toFixed(3);
  if (!glyph) return;
  // KaTeX's strut stands on the baseline; where that is in the glyph's box does not change with the scale
  if (!el.dataset.base) {
    const strut = glyph.querySelector<HTMLElement>(".strut"), box = glyph.getBoundingClientRect();
    if (strut && box.height > 0.5) el.dataset.base = (((strut.getBoundingClientRect().bottom - box.top) / box.height) * 100).toFixed(2);
  }
  glyph.style.transformOrigin = `50% ${el.dataset.base ?? "100"}%`;
  glyph.style.transform = `scale(${(1 + EMPH_GROW * lit).toFixed(4)})`;
}
/** `em` scales the label; `bold` (the same light, unless it is held) sets its weight. */
function place(el: HTMLElement, at: P, dir: string, far: number, o: number, em: number, bold = em) {
  const d = DIRS[dir]!; const gap = LABEL_GAP * far;
  // Weight can change the box. Measure after it, then anchor the centre.
  el.style.fontWeight = bold > 0.4 ? "700" : "";
  const w = el.offsetWidth, h = el.offsetHeight;
  const hw = (w / 2) * (d[0] === 0 ? 0 : Math.sign(d[0])), hh = (h / 2) * (d[1] === 0 ? 0 : Math.sign(d[1]));
  const k = Math.abs(d[0]) > 0 && Math.abs(d[1]) > 0 ? 0.6 : 1;
  const grow = 1 + EMPH_GROW * clamp(em);
  const x = at[0] + d[0] * gap + hw * k - w / 2, y = at[1] + d[1] * gap + hh * k - h / 2;
  // Scale about the label's own centre (transform-origin is center). The translate stays put.
  el.style.transform = `translate(${x}px, ${y}px) scale(${grow.toFixed(4)})`;
  el.style.opacity = String(o);
  if (em > 0.02) {
    const on = clamp(em).toFixed(3);
    el.dataset.em = on; el.dataset.em0 = on; el.dataset.sem = on;
    el.dataset.factor = "1"; el.dataset.hot = "1"; el.dataset.grow = `p${growN++}`;
  } else delete el.dataset.em;
  el.style.removeProperty("text-shadow");
}
/** Half a line of the label: the room a cell keeps on every side. */
function labelMargin(el: HTMLElement) {
  const cs = getComputedStyle(el);
  const fs = parseFloat(cs.fontSize) || 44;
  const lh = cs.lineHeight === "normal" ? fs * 1.2 : parseFloat(cs.lineHeight);
  // The extra pixels cover a font that draws a little outside its line box.
  return 0.5 * (Number.isFinite(lh) && lh > 0 ? lh : fs) + 4;
}
/** The label's ink, including what draws outside its line box. */
function labelInk(el: HTMLElement) {
  return {
    w: Math.max(el.offsetWidth, el.scrollWidth),
    h: Math.max(el.offsetHeight, el.scrollHeight),
  };
}
/** Shrink a label until it clears its cell by half a line on every side. */
function fitCellLabel(el: HTMLElement, cellW: number, cellH: number) {
  el.style.fontSize = "";
  let size = parseFloat(getComputedStyle(el).fontSize) || 44;
  const clear = () => {
    const ink = labelInk(el);
    const margin = labelMargin(el);
    return fits(ink.w, ink.h, cellW, cellH, margin, margin);
  };
  for (let i = 0; i < 10 && !clear(); i++) {
    size *= 0.9;
    if (size < 22) break;
    el.style.fontSize = `${size.toFixed(1)}px`;
  }
}

// ------------------------------------------------------------------ work column
type WorkItem = {
  kind: string; el: HTMLElement; t0: number; dur: number; page: number;
  fly?: { el: HTMLElement; dx: number; dy: number }[]; fresh?: HTMLElement[]; note?: HTMLElement; standalone?: boolean;
};
const leaves = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(".katex-html *")].filter(
    (e) => e.children.length === 0 && (e.textContent ?? "").trim() !== "" && !e.closest(".vlist-s"),
  );
const bars = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".frac-line, .overline-line, .sqrt-line, .hide-tail")];
/** Longest common subsequence of the two lines' symbols: what travels. */
function pairs(a: string[], b: string[]) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--)
    dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: [number, number][] = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) { out.push([i, j]); i++; j++; }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }
  return out;
}
// ------------------------------------------------------------------ the whiteboard
/**
 * One board for the whole lesson. Work is written down a column, the camera
 * follows the newest line, and earlier lines scroll up rather than vanish.
 * `clear` starts a new column to the right; `overview` pulls back to show every
 * column at once; `recap` adds numbered steps in a card beside that overview.
 * Everything is laid out once, at load; only the camera and opacities move.
 */
type Rect = { x: number; y: number; w: number; h: number };
/**
 * Where things go on the frame. `fig` holds the figure, `panel` the board beside
 * (or below) it, `full` the board alone, `side` the board during the recap and
 * `recap` the recap card. Wide is the 16:9 film; tall is a phone held upright.
 */
export type Layout = { name: "wide" | "tall"; w: number; h: number; fig: Rect; panel: Rect; full: Rect; side: Rect; recap: Rect; card: { fig: number; full: number }; tight: { panel: number; full: number }; minType: number };
export const WIDE: Layout = {
  name: "wide", w: 1920, h: 1080,
  fig: { x: 44, y: 44, w: 968, h: 992 },
  panel: { x: 1052, y: 44, w: 824, h: 992 },
  full: { x: 150, y: 56, w: 1620, h: 968 },
  side: { x: 56, y: 56, w: 1120, h: 968 },
  recap: { x: 1216, y: 56, w: 648, h: 968 },
  card: { fig: 780, full: 1400 },
  tight: { panel: 0.7, full: 0.8 },
  minType: 60,
};
export const TALL: Layout = {
  name: "tall", w: 1080, h: 1920,
  fig: { x: 40, y: 40, w: 1000, h: 880 },
  panel: { x: 40, y: 944, w: 1000, h: 936 },
  full: { x: 40, y: 56, w: 1000, h: 1808 },
  side: { x: 40, y: 40, w: 1000, h: 1120 },
  recap: { x: 40, y: 1184, w: 1000, h: 696 },
  card: { fig: 960, full: 960 },
  tight: { panel: 0.62, full: 0.62 },
  // an upright phone scales the frame less, so slightly smaller type still reads at about 19 px
  minType: 52,
};
/**
 * How many pixels of a recap card fall outside the frame, at its worse end; 0
 * when the whole card shows. The card is as tall as its steps and sits centred
 * in its place (`room`), so a card taller than the frame loses its top and its
 * bottom alike.
 */
export function recapCut(cardH: number, room: { y: number; h: number }, frameH: number) {
  const top = room.y + (room.h - cardH) / 2;
  return Math.max(0, Math.ceil(Math.max(-top, top + cardH - frameH) - 0.5));
}
/** Phone recap type, in stage pixels. It may shrink a little, and it stops at a size that still reads once the frame is scaled onto a phone. */
const RECAP_FONT = 44, RECAP_FONT_MIN = 40;
/** Clear band between the figure, the notes and a card on a phone. */
const REGION_GAP = 32;
const COL_W = 1640, COL_GAP = 200, EDGE_PAD = 64, CAM_DUR = 0.95;

type StackView = {
  plan: StackPlan;
  /** Per step: the answer digit, the marks written with it, and the column's highlight band. */
  stepEls: { digit: HTMLElement | null; marks: HTMLElement[]; strikes: HTMLElement[]; band: HTMLElement }[];
  pads: HTMLElement[]; point: HTMLElement | null;
  /** The place names over the columns (they come in at `placesT`, or with the stack), and when each column is lit. */
  heads: { name: string; el: HTMLElement; band: HTMLElement; lit: [number, number][] }[];
  /** Per column beat: when it starts, and when its trade and its digit are written. */
  times: { t0: number; dur: number; trade: number; write: number }[]; zerosT?: number; placesT?: number;
};
/**
 * A stack's ink on screen: its grid without the padding at its sides, which
 * holds only the shade of a lit outer column. The type is fitted to this, so a
 * stack that already fitted its board keeps its size.
 */
function stackInk(grid: HTMLElement) {
  const r = grid.getBoundingClientRect();
  const cs = getComputedStyle(grid);
  const k = grid.offsetWidth > 0 ? r.width / grid.offsetWidth : 1;
  const left = r.left + (parseFloat(cs.paddingLeft) || 0) * k, right = Math.max(left, r.right - (parseFloat(cs.paddingRight) || 0) * k);
  return { left, right, top: r.top, bottom: r.bottom, width: right - left, height: r.height };
}
/**
 * A stack drawn as a grid: a row for carries and borrows, the numbers, a rule,
 * and the answer row. With `headers`, a row of place names on top, columns of
 * one width, and the point line through every row: the place-value chart.
 */
function renderStack(plan: StackPlan, host: HTMLElement, headers = false): { el: HTMLElement; view: StackView } {
  const el = div("film-line stack", host);
  const g = div(`film-stack${headers ? " headers" : ""}`, el);
  const width = plan.int + plan.frac;
  const gcol = (c: number) => 2 + c + (plan.frac && c >= plan.int ? 1 : 0);
  const h = headers ? 1 : 0;
  const n = plan.rows.length, ansRow = n + 2 + h;
  const pointCol = 2 + plan.int;
  // under headers every place gets the same width, so the digits sit evenly, as in the chart (a snug stack gives each place its own name's width: film.css)
  const place = headers ? "var(--film-stack-place)" : "auto";
  g.style.gridTemplateColumns = `auto repeat(${plan.int}, ${place})${plan.frac ? ` auto repeat(${plan.frac}, ${place})` : ""}`;
  const cell = (cls: string, row: number, col: number, html: string) => {
    const c = div(`film-stack-cell ${cls}`, g);
    c.style.gridRow = String(row); c.style.gridColumn = String(col);
    c.innerHTML = html;
    return c;
  };
  const heads: StackView["heads"] = [];
  if (headers) {
    placeNames(plan).forEach((name, c) => {
      const band = div("film-stack-band", g);
      band.style.gridRow = `1 / ${ansRow + 1}`; band.style.gridColumn = String(gcol(c));
      heads.push({ name, el: cell("head", 1, gcol(c), name), band, lit: [] });
    });
    if (plan.frac) {
      const line = div("film-stack-pointline", g);
      line.style.gridRow = `${1 + h} / ${ansRow + 1}`; line.style.gridColumn = String(pointCol);
    }
  }
  const digitEls: HTMLElement[][] = plan.rows.map(() => []);
  const pads: HTMLElement[] = [];
  plan.rows.forEach((r, ri) => {
    const aboveRule = ri === n - 1 ? " pre-rule" : "";
    r.forEach((d, c) => {
      if (!d.digit) return;
      const e = cell(`${d.pad ? "pad" : ""}${aboveRule}`, ri + 2 + h, gcol(c), tex(d.digit));
      digitEls[ri]![c] = e;
      if (d.pad) pads.push(e);
    });
    if (plan.frac) cell(`point${aboveRule}`, ri + 2 + h, pointCol, tex("."));
  });
  cell("op pre-rule", n + 1 + h, 1, tex(plan.op === "+" ? "+" : "-"));
  const rule = div("film-stack-rule", g);
  rule.style.gridRow = String(ansRow); rule.style.gridColumn = `1 / ${2 + width + (plan.frac ? 1 : 0)}`;
  const point = plan.frac ? cell("point answer", ansRow, pointCol, tex(".")) : null;
  const stepEls = plan.steps.map((s) => {
    const band = div("film-stack-band", g);
    band.style.gridRow = `1 / ${ansRow + 1}`; band.style.gridColumn = String(gcol(s.col));
    const digit = plan.answer[s.col] ? cell("answer", ansRow, gcol(s.col), tex(plan.answer[s.col]!)) : null;
    const marks: HTMLElement[] = [], strikes: HTMLElement[] = [];
    if (s.carry) marks.push(cell("mark carry", 1 + h, gcol(s.carry.col), tex(s.carry.value)));
    if (s.lead) marks.push(cell("answer", ansRow, gcol(s.lead.col), tex(s.lead.digit)));
    for (const b of s.borrows) {
      marks.push(cell("mark borrow", 1 + h, gcol(b.col), tex(b.value)));
      const top = digitEls[0]![b.col];
      if (top) strikes.push(div("film-strike", top));
    }
    return { digit, marks, strikes, band };
  });
  return { el, view: { plan, stepEls, pads, point, heads, times: [] } };
}
/** When a column's band lights, its trade is written, and its digit is written: `write` defaults to just after the band. */
const stackTimes = (e: Entry) => ({ t0: e.t0, dur: e.dur, trade: e.words?.trade ?? e.t0, write: e.words?.write ?? e.t0 + Math.min(0.9, e.dur * 0.45) });
/** A stack at time t: placeholder zeros, then each column's borrow, digit and carry as its beat is spoken. */
function drawStack(v: StackView, t0: number, t: number) {
  const z = v.zerosT ?? t0;
  for (const p of v.pads) p.style.opacity = String(ease((t - z) / 0.5));
  for (const h of v.heads) {
    h.el.style.opacity = String(ease((t - (v.placesT ?? t0)) / 0.5));
    h.band.style.opacity = String(Math.max(0, ...h.lit.map(([a, b]) => Math.min(ease((t - a) / 0.3), 1 - ease((t - b) / 0.4)))));
  }
  if (v.point) v.point.style.opacity = String(v.times[0] ? ease((t - v.times[0].write) / 0.4) : 0);
  // a borrow rewrites a digit that an earlier borrow already rewrote: only the newest mark shows
  const latest = new Map<string, number>();
  v.stepEls.forEach((s, k) => {
    const tm = v.times[k];
    const on = tm ? t >= tm.trade : false;
    s.marks.forEach((m) => { if (on && m.classList.contains("borrow")) latest.set(m.style.gridColumn, k); });
  });
  v.stepEls.forEach((s, k) => {
    const tm = v.times[k];
    if (!tm) { s.band.style.opacity = "0"; if (s.digit) s.digit.style.opacity = "0"; for (const m of [...s.marks, ...s.strikes]) m.style.opacity = "0"; return; }
    const next = v.times[k + 1]?.t0 ?? Math.max(tm.t0 + tm.dur, tm.write + 0.45) + 0.6;
    s.band.style.opacity = String(Math.min(ease((t - tm.t0) / 0.3), 1 - ease((t - next) / 0.4)));
    const borrowU = ease((t - tm.trade) / 0.45), digitU = ease((t - tm.write) / 0.45);
    for (const st of s.strikes) st.style.opacity = String(borrowU);
    for (const m of s.marks) {
      if (m.classList.contains("borrow")) m.style.opacity = latest.get(m.style.gridColumn) === k ? String(borrowU) : "0";
      else m.style.opacity = String(digitU);
    }
    if (s.digit) s.digit.style.opacity = String(digitU);
  });
}
/** The moments a stack moves, so a render draws every frame of them. */
function stackMoves(v: StackView, t0: number): [number, number][] {
  const out: [number, number][] = [(v.zerosT ?? t0), (v.placesT ?? t0), ...v.heads.flatMap((h) => h.lit.flat())].map((a) => [a - 0.02, a + 0.52]);
  v.times.forEach((tm, k) => {
    const next = v.times[k + 1]?.t0 ?? Math.max(tm.t0 + tm.dur, tm.write + 0.45) + 0.6;
    for (const [a, d] of [[tm.t0, 0.3], [tm.trade, 0.45], [tm.write, 0.45], [next, 0.4]] as const) out.push([a - 0.02, a + d + 0.02]);
  });
  return out;
}

type BoardItem = {
  kind: string; el: HTMLElement; t0: number; dur: number; col: number; shot: number; id?: string;
  top: number; bottom: number; stack?: StackView;
  fly?: { el: HTMLElement; dx: number; dy: number }[]; fresh?: HTMLElement[]; note?: HTMLElement; standalone?: boolean;
  /** Struck out from t0: the X over the line, its two strokes, and the text that dims under it (all set when the column is laid out). */
  struck?: { t0: number; dur: number; shot: number; el?: HTMLElement; strokes?: SVGElement[]; ink?: HTMLElement };
};
/**
 * A struck line: an X over its text, corner to corner of the text's own box,
 * reaching STRIKE_PAST of the column's type size past the text at each side and
 * STRIKE_OVER of it above and below, its strokes STRIKE_THICK of it thick. The
 * first stroke is drawn from the top left to the bottom right, then the second
 * from the bottom left to the top right, each over half the strike's time. The
 * text under it dims to STRUCK. The X lies over the line and takes no room, so
 * nothing on the board moves.
 */
export const STRIKE_PAST = 0.12, STRIKE_OVER = 0.08, STRIKE_THICK = 0.065, STRUCK = 0.55;
/** Board lines a strike can go through: one row of working. A card or a stack is not struck. */
const STRIKABLE = ["write", "text", "answer"];
/**
 * A header: a formula or a short line of words, under its fine-print name,
 * pinned at the top of the board while the lines under it are written, cleared
 * and replaced. It shows from t0 until t1 (the next header, an "off", or a later
 * shot). Its band, `h` pixels at the top of the board's window, is the room it
 * takes: a column written under it is laid out and framed in the window below.
 */
type Head = { el: HTMLElement; t0: number; dur: number; t1: number; shot: number; keep: boolean; name: string; w: number; h: number };
/** How a message names a header: its fine-print name, or the start of what it says. */
const headName = (a: { tex?: string; text?: string; label?: string }) => `"${(a.label ?? a.tex ?? a.text ?? "").replace(/\s+/g, " ").slice(0, 40)}"`;
/** A header's type at full size, like the board's own math; it is set smaller only when it would be wider than the board. */
export const HEAD_TYPE = 76;
/** A header taller than this share of the board's window leaves too little room for the work under it. */
export const HEAD_MAX = 0.32;
/** A header fades out over this many seconds when it leaves. */
const HEAD_OUT = 0.35;
/** The room a header takes from the top of a window: the window below it. */
const under = (w: Rect, hh: number): Rect => (hh > 0 ? { x: w.x, y: w.y + hh, w: w.w, h: Math.max(0, w.h - hh) } : w);
/**
 * `tall`: the zoom came from a line taller than the window (a long problem card) shown whole, not from a wide line.
 * `hh`: the header's band above `win` (the window holds the lines under it). `headless`: no room for the header on this frame.
 */
type Cam = { cx: number; cy: number; s: number; win: Rect; tall?: boolean; hh?: number; headless?: boolean };
/** `cut`: a jump of more than one column dissolves in place instead of whipping across the board. */
type CamKey = { t0: number; dur: number; to: Cam; cols: Set<number>; cut?: boolean };
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const lerpRect = (a: Rect, b: Rect, u: number): Rect => ({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), w: lerp(a.w, b.w, u), h: lerp(a.h, b.h, u) });

/** Problem text: words wrap; an equation gets its own centered display line, with its punctuation. */
/** Indexes of top-level "=" signs. Braces and TeX commands are not relations. */
function equalsAt(src: string): number[] {
  const at: number[] = [];
  let depth = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (c === "\\") {
      const n = src[i + 1];
      if (!n) break;
      if (!/[A-Za-z]/.test(n)) { i++; continue; }
      let j = i + 1;
      while (j < src.length && /[A-Za-z]/.test(src[j]!)) j++;
      i = j - 1;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") depth = Math.max(0, depth - 1);
    else if (c === "=" && depth === 0) at.push(i);
  }
  return at;
}

/**
 * One equation, as a single line. An aligned or gathered break is flattened
 * when it is still one relation. Several equations stay as the author wrote them.
 */
function singleEquation(src: string): string | null {
  const wrapped = src.trim().match(/^\\begin\{(aligned|gathered|split|align)\}([\s\S]*)\\end\{\1\}$/);
  const body = wrapped ? wrapped[2]! : src;
  if (/\\begin\{/.test(body)) return null;
  const flat = body.replace(/\\\\/g, " ").replace(/&/g, "").replace(/[ \t]+/g, " ").trim();
  if (equalsAt(flat).length !== 1) return null;
  return flat;
}

/** Break one equation at its equals sign. The continuation is the right-hand side. */
function splitEquation(src: string): { lhs: string; rhs: string } | null {
  const at = equalsAt(src);
  if (at.length !== 1) return null;
  const i = at[0]!;
  const lhs = src.slice(0, i).trim();
  const rhs = src.slice(i + 1).trim();
  if (!lhs || !rhs) return null;
  return { lhs, rhs };
}

function problemHtml(text: string) {
  const parts = text.split(/(\$[^$]+\$[?.!,:;]?)/).filter((x) => x !== "");
  return parts
    .map((p) => {
      const m = p.match(/^\$([^$]+)\$([?.!,:;]?)$/);
      if (!m) return `<span class="film-prose">${prose(p.trim())}</span>`;
      const big = /=|\\d?frac|\\sqrt|\\sum|\\int|<|>|\\le|\\ge/.test(m[1]!) || m[1]!.length > 18;
      if (!big) return `<span class="film-prose film-nowrap">${tex(m[1]!)}${m[2] ?? ""}</span>`;
      return `<div class="film-display">${tex(m[1]! + (m[2] ? `\\;\\text{${m[2]}}` : ""), true)}</div>`;
    })
    .join(" ");
}

class Board {
  win: HTMLElement;
  surface: HTMLElement;
  cols: HTMLElement[] = [];
  colX: number[] = [];
  colExt: { l: number; r: number }[] = [];
  items: BoardItem[] = [];
  recapItems: { el: HTMLElement; t0: number; dur: number; marks?: Set<string> }[] = [];
  recapList!: HTMLElement;
  shotMeta: { t0: number; hasFig: boolean }[] = [];
  home: Rect[] = [];
  recapCard: HTMLElement;
  keys: CamKey[] = [];
  starts: Cam[] = [];
  colFades: { t0: number; dur: number; from: number[]; to: number[] }[] = [];
  issues: string[] = [];
  /** Every header, in time. */
  heads: Head[] = [];
  /** The header each column is written under (null: none). It is fixed for the column, so nothing in it moves. */
  colHead: (Head | null)[] = [];
  /** When the last word is said: the camera pulls back to the whole example and every line lights up, held to the end. */
  finale = Infinity;
  /** A board built a step at a time (`stepped`): what is left to build. */
  building?: Generator<void, void>;
  constructor(root: HTMLElement, shots: { list: Entry[]; t0: number; hasFig: boolean }[], public duration: number, lastWord = Infinity, public L: Layout = WIDE, stepped = false) {
    this.win = div("film-board", root);
    this.surface = div("film-surface", this.win);
    this.recapCard = div("film-recap", root);
    this.recapCard.style.cssText = `left:${L.recap.x}px;top:${L.recap.y}px;width:${L.recap.w}px;height:${L.recap.h}px`;
    this.recapCard.classList.add(`film-recap-${L.name}`);
    this.shotMeta = shots.map((s) => ({ t0: s.t0, hasFig: s.hasFig }));
    const building = this.build(root, shots, lastWord);
    if (stepped) this.building = building;
    else while (!building.next().done);
  }
  /** The board's lines, columns and camera: a shot, a column, a pass per step. */
  private *build(root: HTMLElement, shots: { list: Entry[]; t0: number; hasFig: boolean }[], lastWord: number): Generator<void, void> {
    const recapList = this.recapList = div("film-recap-list", this.recapCard);
    let col = this.newCol();
    const events: { t: number; kind: string; item?: BoardItem; shot?: number; col?: number; idx?: number; opens?: boolean }[] = [];
    let head: Head | null = null;
    const mixed = new Set<number>();
    for (let si = 0; si < shots.length; si++) {
      const sh = shots[si]!;
      events.push({ t: sh.t0, kind: "shot", shot: si });
      // a header ends with its shot, unless it keeps
      if (head && !head.keep) { head.t1 = sh.t0; head = null; }
      for (const e of sh.list) {
        const a = e.a as any;
        if (a.do === "header") {
          const what = `Shot ${si + 1}: ${a.off ? "a header off" : `the header ${headName(a)}`}`;
          if (this.items.some((i) => i.col === col)) {
            this.issues.push(`${what} comes while the column under it already holds work, so the work would have to move. A header arrives, changes or leaves only on an empty column: put it right after a "clear", before the column's first line.`);
            continue;
          }
          if (a.off && !head) { this.issues.push(`${what}, but no header is up.`); continue; }
          if (head) head.t1 = e.t0;
          head = a.off ? null : this.makeHead(root, a, e.t0, e.dur, si);
          if (head) this.heads.push(head);
          events.push({ t: e.t0, kind: "header", shot: si, col });
          continue;
        }
        if (a.do === "clear") {
          if (this.items.some((i) => i.col === col)) col = this.newCol();
          events.push({ t: e.t0, kind: "clear", shot: si, col, opens: e.setup });
          continue;
        }
        if (a.do === "overview") {
          const held = a.of ? this.items.find((i) => i.id === a.of) : undefined;
          if (a.of && !held) this.issues.push(`overview of "${a.of}", but no earlier board line has that id.`);
          events.push({ t: e.t0, kind: a.columns === "all" ? "overview-all" : "overview", shot: si, col: held?.col });
          continue;
        }
        if (a.do === "recap") {
          const li = div("film-recap-item", recapList);
          li.innerHTML = `<b>${this.recapItems.length + 1}</b><span>${prose(a.text)}</span>`;
          for (const m of a.marks ?? []) if (!this.items.some((i) => i.id === m)) this.issues.push(`recap marks "${m}", but no board line has that id.`);
          this.recapItems.push({ el: li, t0: e.t0, dur: e.dur, marks: a.marks ? new Set(a.marks) : undefined });
          events.push({ t: e.t0, kind: "recap", shot: si, idx: this.recapItems.length - 1 });
          continue;
        }
        // a card's name has a dot: the figure strikes it
        if (a.do === "strike" && sh.hasFig && a.target.includes(".")) continue;
        if (a.do === "strike") {
          const line = [...this.items].reverse().find((i) => i.id === a.target);
          const what = `Shot ${si + 1}: strike of "${a.target}"`;
          if (!line) this.issues.push(`${what}, but no earlier board line has that id. Give the line an "id" and strike it after it is written.`);
          else if (!STRIKABLE.includes(line.kind)) this.issues.push(`${what}, but that is a "${line.kind}", not a line of working. Strike a "write", a "text" or an "answer".`);
          else if (line.col !== col) this.issues.push(`${what}, but that line is in an earlier column, before a "clear". Strike a line of the column being written.`);
          else if (line.struck) this.issues.push(`${what}, but that line is already struck.`);
          else line.struck = { t0: e.t0, dur: e.dur, shot: si };
          continue;
        }
        if (a.do === "column" || a.do === "zeros" || a.do === "places") {
          const st = this.items.find((i) => i.stack && i.id === a.of);
          if (!st?.stack) { this.issues.push(`Shot ${si + 1}: "${a.do}" of "${a.of}", but no stack has that id.`); continue; }
          if (a.do === "zeros") st.stack.zerosT = e.t0;
          else if (a.do === "places") {
            const v = st.stack;
            if (!v.heads.length) this.issues.push(`Shot ${si + 1}: "places" of "${a.of}", but that stack has no headers ("headers": true).`);
            // the names come in with the first "places"; a named place also lights its column until the next "places" or the end of the beat
            if (v.placesT === undefined) v.placesT = e.t0;
            for (const h of v.heads) { const last = h.lit[h.lit.length - 1]; if (last && last[1] > e.t0) last[1] = e.t0; }
            for (const nm of a.place === undefined ? [] : [a.place].flat() as string[]) {
              const h = v.heads.find((x) => x.name === nm);
              if (!h) { this.issues.push(`Shot ${si + 1}: "places" names "${nm}", but the stack "${a.of}" has ${v.heads.map((x) => x.name).join(", ")}.`); continue; }
              h.lit.push([e.t0, e.beatEnd]);
            }
          }
          else st.stack.times.push(stackTimes(e));
          continue;
        }
        const host = this.cols[col]!;
        if (!this.items.some((i) => i.col === col)) {
          this.home[col] = sh.hasFig ? this.L.panel : this.L.full;
          host.style.setProperty("--film-card", `${sh.hasFig ? this.L.card.fig : this.L.card.full}px`);
        }
        let el: HTMLElement | null = null, note: HTMLElement | undefined;
        if (a.do === "write" || a.do === "answer") {
          el = div(`film-line ${a.do}`, host);
          el.innerHTML = `<span class="film-math">${tex(a.tex, true)}</span>`;
          const math = el.querySelector<HTMLElement>(".film-math");
          if (math) math.dataset.tex = a.tex;
          if (a.note) { note = div("film-note", el); note.innerHTML = tex(a.note); el.classList.add("has-note"); }
        } else if (a.do === "text") {
          el = div(`film-line text ${a.tone ?? "ink"}`, host); el.innerHTML = prose(a.text);
        } else if (a.do === "problem") {
          // a wordy problem (sentence-long choices) is set smaller, so the whole card still fits beside a figure
          const words = a.text.length + (a.choices ?? []).reduce((n: number, c: string) => n + c.length, 0);
          const long = words > 260 || (a.choices ?? []).some((c: string) => c.length > 40);
          el = div(`film-line problem${long ? " long" : ""}`, host);
          el.innerHTML = problemHtml(a.text) + (a.choices ? `<div class="film-choices">${a.choices.map((c: string) => `<span>${prose(c)}</span>`).join("")}</div>` : "");
        } else if (a.do === "term") {
          el = div("film-line term", host); el.innerHTML = `<b>${prose(a.word)}</b><span>${prose(a.meaning)}</span>`;
        } else if (a.do === "watch") {
          el = div("film-line watch", host); el.innerHTML = prose(a.text);
        }
        let stack: StackView | undefined;
        if (a.do === "stack") {
          const plan = planStack(a.rows, a.op);
          if (typeof plan === "string") { this.issues.push(`Shot ${si + 1}: ${plan}`); continue; }
          if (!a.id) this.issues.push(`Shot ${si + 1}: a stack needs an "id" so its "column" beats can name it.`);
          const r = renderStack(plan, host, !!a.headers);
          el = r.el; stack = r.view;
        }
        if (!el) continue;
        if (!this.items.some((i) => i.col === col)) this.colHead[col] = head;
        else if ((this.colHead[col] ?? null) !== head && !mixed.has(col)) {
          // only a later shot can change the header over a column: every other change needs an empty one
          mixed.add(col);
          const was = this.colHead[col];
          this.issues.push(was && !head
            ? `Shot ${si + 1}: this shot goes on writing in the column begun under the header ${was.name} (shot ${was.shot + 1}), but a header ends with its shot. Start this shot with a "clear" (and the header again if it should stay), or give the header "keep": true.`
            : `Shot ${si + 1}: a line is written under a different header from the lines above it. Put a "clear" before the header.`);
        }
        const item: BoardItem = { kind: a.do, el, t0: e.t0, dur: e.dur, col, shot: si, top: 0, bottom: 0, note, standalone: !!a.fresh, id: a.id, stack };
        this.items.push(item);
        events.push({ t: e.t0, kind: "item", item, shot: si });
      }
      yield;
    }
    for (const it of this.items) {
      const v = it.stack;
      if (v && v.times.length !== v.plan.steps.length)
        this.issues.push(`Shot ${it.shot + 1}: the stack "${it.id}" has ${v.plan.steps.length} columns to work but ${v.times.length} "column" beats. Give each column its own beat, right to left, and say what happens in it.`);
    }
    this.fitHeads(shots);
    yield;
    yield* this.layout();
    if (this.recapItems.length && Number.isFinite(lastWord)) {
      this.finale = lastWord + 0.15;
      events.push({ t: this.finale, kind: "finale" });
    }
    this.camera(events.sort((x, y) => x.t - y.t), shots);
  }
  /** A header's element: its fine-print name, then the formula or the words, over a quiet rule. Placed on every frame by `drawHeads`. */
  makeHead(root: HTMLElement, a: { tex?: string; text?: string; label?: string; keep?: boolean }, t0: number, dur: number, shot: number): Head {
    const el = div("film-head", root);
    if (a.label) div("film-head-label", el).innerHTML = prose(a.label);
    const body = div(`film-head-body${a.tex === undefined ? " words" : ""}`, el);
    body.innerHTML = a.tex !== undefined ? `<span class="film-math">${tex(a.tex, true)}</span>` : prose(a.text!);
    el.style.visibility = "hidden";
    return { el, t0, dur, t1: Infinity, shot, keep: !!a.keep, name: headName(a), w: 0, h: 0 };
  }
  /**
   * Each header is as wide as the narrowest board it shows over (beside a
   * figure, or the whole frame), its type as large as fits that width, and its
   * height the band it keeps at the top of the board for as long as it is up.
   */
  fitHeads(shots: { t0: number; hasFig: boolean }[]) {
    for (const h of this.heads) {
      const wins = shots.filter((s, i) => s.t0 < h.t1 && (shots[i + 1]?.t0 ?? Infinity) > h.t0).map((s) => (s.hasFig ? this.L.panel : this.L.full));
      const win = wins.reduce((a, b) => (b.w < a.w ? b : a), wins[0] ?? this.L.full);
      h.w = win.w;
      h.el.style.width = `${h.w}px`;
      const body = h.el.querySelector<HTMLElement>(".film-head-body")!;
      const ink = body.querySelector<HTMLElement>(".film-math");
      const room = body.clientWidth;
      let size = HEAD_TYPE;
      h.el.style.setProperty("--film-math", `${size}px`);
      // a formula stays on one line: smaller type, down to the board's floor; words wrap
      while (ink && ink.getBoundingClientRect().width > room + 0.5 && size > this.L.minType) {
        size -= 4;
        h.el.style.setProperty("--film-math", `${size}px`);
      }
      if (ink && ink.getBoundingClientRect().width > room + 0.5)
        this.issues.push(`Shot ${h.shot + 1}: the header ${h.name} is ${Math.round(ink.getBoundingClientRect().width)}px wide, more than the ${Math.round(room)}px of the board, even at ${size}px type. Use a shorter form.`);
      h.h = h.el.offsetHeight;
      if (h.h > win.h * HEAD_MAX)
        this.issues.push(`Shot ${h.shot + 1}: the header ${h.name} is ${h.h}px tall, more than a third of the board (${Math.round(win.h * HEAD_MAX)}px), so the work under it has too little room. Make it one short line.`);
    }
  }
  /** The band a camera key keeps for the header: the column's own header once it holds work, otherwise the header up at t. */
  band(col: number | undefined, t: number) {
    const h = col !== undefined && this.colHead[col] !== undefined ? this.colHead[col] : this.headAt(t);
    return h ? h.h : 0;
  }
  /** The header that is up at t, if any. */
  headAt(t: number) {
    return [...this.heads].reverse().find((h) => h.t0 <= t + 1e-6 && t < h.t1 - 1e-6) ?? null;
  }
  newCol() {
    const c = div("film-col", this.surface);
    c.style.width = `${COL_W}px`;
    this.cols.push(c);
    return this.cols.length - 1;
  }
  /**
   * Equals signs in one column per run of lines, the math centered.
   * Reason labels share one edge for the whole run: a margin column when it
   * fits, otherwise the left edge of the equations.
   */
  *layout(): Generator<void, void> {
    for (let ci = 0; ci < this.cols.length; ci++) {
      const c = this.cols[ci]!;
      // the largest type, up to 84 px, at which the column fits the window it is written in
      const room = (this.home[ci] ?? this.L.full).w - 24;
      let size = 84;
      c.style.setProperty("--film-math", `${size}px`);
      let ext = this.measure(ci);
      const fit = () => {
        while (ext.r - ext.l > room && size > this.L.minType) {
          size -= 4;
          c.style.setProperty("--film-math", `${size}px`);
          ext = this.measure(ci);
        }
      };
      fit();
      // still too wide: the margin notes move under their lines, and the type tries again from the top
      if (ext.r - ext.l > room && c.querySelector(".film-note")) {
        c.classList.add("notes-below");
        size = 84;
        c.style.setProperty("--film-math", `${size}px`);
        ext = this.measure(ci);
        fit();
      }
      // still too wide: a stack under place names gives each place only its own name's width (snug), and the type tries again from the top
      const charts = c.querySelectorAll<HTMLElement>(".film-stack.headers");
      if (ext.r - ext.l > room && charts.length) {
        charts.forEach((s) => s.classList.add("snug"));
        size = 84;
        c.style.setProperty("--film-math", `${size}px`);
        ext = this.measure(ci);
        fit();
        // a wide face (DejaVu on Linux) needs more: the names step down, to no less than 0.28 of the type
        for (let head = 0.32; ext.r - ext.l > room && head > 0.27; head -= 0.02) {
          charts.forEach((s) => s.style.setProperty("--film-stack-head", `${head.toFixed(2)}em`));
          ext = this.measure(ci);
        }
      }
      // A card taller than the window shrinks its type. The padding stays in pixels, so the camera does not have to scale that padding down to a sliver.
      // Under a header the window starts below its band.
      const head = this.colHead[ci];
      const winH = (this.home[ci] ?? this.L.full).h - 2 * EDGE_PAD - (head?.h ?? 0);
      const settle = () => {
        this.fitEquations(ci, room, size);
        ext = this.measure(ci);
      };
      const tallest = () => Math.max(0, ...this.items.filter((i) => i.col === ci).map((i) => i.el.offsetHeight));
      const tooTall = () => tallest() > winH;
      const wide = size;
      while (size > this.L.minType && tooTall()) {
        size -= 4;
        c.style.setProperty("--film-math", `${size}px`);
        ext = this.measure(ci);
      }
      if (head && size < wide) {
        const card = this.items.filter((i) => i.col === ci).sort((x, y) => y.el.offsetHeight - x.el.offsetHeight)[0];
        this.issues.push(`Shot ${(card?.shot ?? 0) + 1}: under the header ${head.name} the board has ${Math.round(winH)}px for the work, and "${(card?.el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 50)}" needs more: its column's type shrinks to ${size}px. Shorten it, or clear the header before it.`);
      }
      // A line that is still wider than the window scales down, and breaks at its equals sign rather than wrapping.
      settle();
      while (size > this.L.minType && (tooTall() || ext.r - ext.l > room)) {
        size -= 4;
        c.style.setProperty("--film-math", `${size}px`);
        settle();
      }
      if (ext.r - ext.l > room) {
        const its = this.items.filter((i) => i.col === ci);
        // cards wrap to the column, so the cause is a line of math (with its note)
        const lines = its.filter((i) => i.el.querySelector(".film-math"));
        const wide = (lines.length ? lines : its).map((i) => ({ i, w: (i.el.querySelector(".film-math") ?? i.el).getBoundingClientRect().width + (i.note?.getBoundingClientRect().width ?? 0) }))
          .sort((a, b) => b.w - a.w)[0];
        const what = wide ? (wide.i.el.textContent ?? "").replace(/\s+/g, " ").slice(0, 60) : "";
        this.issues.push(`Shot ${(its[0]?.shot ?? 0) + 1}: the work is ${Math.round(ext.r - ext.l)}px wide, more than the ${room}px beside the figure, even at ${size}px type. Widest: "${what}". Shorten that line, move its note, or start the work in a shot without a figure.`);
      }
      this.colExt.push(ext);
      const its = this.items.filter((i) => i.col === ci);
      for (const it of its) { it.top = it.el.offsetTop; it.bottom = it.el.offsetTop + it.el.offsetHeight; }
      this.flights(its);
      this.strikes(ci, its);
      yield;
    }
    // columns side by side, packed by what they hold
    let x = 0;
    this.cols.forEach((c, ci) => {
      const e = this.colExt[ci]!;
      if (ci > 0) x += this.half(ci - 1) + COL_GAP + this.half(ci);
      void e;
      this.colX.push(x);
      c.style.left = `${x - COL_W / 2}px`;
    });
  }
  /**
   * A long equation stays one line. It scales down to the readable floor, and
   * only then breaks, at the equals sign, with the continuation on that sign.
   */
  fitEquations(ci: number, room: number, size: number) {
    const floor = Math.min(1, this.L.minType / size);
    for (const it of this.items) {
      if (it.col !== ci) continue;
      const m = it.el.querySelector<HTMLElement>(".film-math");
      const src = m?.dataset.tex;
      if (!m || !src) continue;
      const authored = /\\\\|\\begin\{/.test(src);
      const flat = authored ? singleEquation(src) : src;
      const canonical = flat ?? src;
      // Restore one line before measuring. A previous pass may have broken this equation.
      if (m.dataset.split === "1" || (flat && flat !== src && m.dataset.flow !== "1")) {
        m.innerHTML = tex(canonical, true);
        if (flat && flat !== src) m.dataset.flow = "1";
      }
      delete m.dataset.split;
      m.classList.remove("film-eq");
      m.style.removeProperty("--film-fit");
      // a boxed line (an answer, a problem card) fits inside its own padding, not the bare column
      const pad = boxedPadding(it.el);
      const roomHere = Math.max(1, room - pad);
      const w = m.getBoundingClientRect().width;
      if (w <= roomHere + 0.5) continue;
      const fit = roomHere / w;
      const parts = flat ? splitEquation(flat) : null;
      // Scale while the type stays readable. Below that, break at the equals sign.
      if (!parts || fit >= floor - 1e-3) {
        m.style.setProperty("--film-fit", Math.min(1, fit).toFixed(4));
        continue;
      }
      m.dataset.split = "1";
      m.classList.add("film-eq");
      m.style.setProperty("--film-fit", floor.toFixed(4));
      m.innerHTML = `<span class="film-eq-lhs">${tex(parts.lhs, true)}</span><span class="film-eq-rhs">${tex("=" + parts.rhs, true)}</span>`;
      const w2 = m.getBoundingClientRect().width;
      // A side with no further equals still has to fit the window, whole.
      if (w2 > roomHere + 0.5) m.style.setProperty("--film-fit", (floor * roomHere / w2).toFixed(4));
    }
  }
  /** Place one column's lines and return how far it reaches left and right of its center. */
  measure(ci: number) {
    {
      const its = this.items.filter((i) => i.col === ci);
      const center = COL_W / 2;
      // the gap before margin notes scales with the type: 56 px at full size
      const gap = Math.round((parseFloat(this.cols[ci]!.style.getPropertyValue("--film-math")) || 84) * (2 / 3));
      let l = 0, r = 0;
      const runs: BoardItem[][] = [];
      let run: BoardItem[] = [];
      for (const it of its) {
        if (it.kind === "write") run.push(it);
        else { if (run.length) runs.push(run); run = []; }
      }
      if (run.length) runs.push(run);
      for (const rn of runs) {
        const maths = rn.map((i) => i.el.querySelector(".film-math") as HTMLElement);
        const widths = maths.map((m) => m.getBoundingClientRect().width);
        const eqs = rn.map((i, k) => {
          const rel = [...i.el.querySelectorAll<HTMLElement>(".katex-html .mrel")].find((x) => x.textContent === "=");
          return rel ? rel.getBoundingClientRect().left - maths[k]!.getBoundingClientRect().left : null;
        });
        const A = Math.max(0, ...eqs.map((e) => e ?? 0));
        const left = rn.map((_, k) => (eqs[k] === null ? A - widths[k]! / 2 : A - eqs[k]!));
        const minL = Math.min(...left);
        const lefts = left.map((x) => x - minL);
        const B = Math.max(...lefts.map((x, k) => x + widths[k]!));
        const below = this.cols[ci]!.classList.contains("notes-below");
        // Below the line, every reason shares the equations' left edge, so a wider label is part of the block.
        const noteW = below ? Math.max(0, ...rn.map((i) => i.note?.getBoundingClientRect().width ?? 0)) : 0;
        const block = Math.max(B, noteW);
        const x0 = center - block / 2;
        maths.forEach((m, k) => { m.style.transform = `translateX(${x0 + lefts[k]!}px)`; });
        const noteX = x0 + B + gap;
        rn.forEach((i) => { if (i.note) i.note.style.left = `${below ? x0 : noteX}px`; });
        l = Math.min(l, -block / 2);
        r = Math.max(r, block / 2 + (!below && rn.some((i) => i.note) ? gap + Math.max(...rn.map((i) => i.note?.getBoundingClientRect().width ?? 0)) : 0));
      }
      for (const it of its) {
        if (it.kind === "write") continue;
        // a stack's grid never wraps: past the card's width it spills out of its line, both ways, so its ink is what has to fit
        const grid = it.stack ? it.el.querySelector<HTMLElement>(".film-stack") : null;
        const w = Math.max(it.el.getBoundingClientRect().width, grid ? stackInk(grid).width : 0);
        l = Math.min(l, -w / 2); r = Math.max(r, w / 2);
      }
      return { l, r };
    }
  }
  /** What travels from the line above. */
  flights(its: BoardItem[]) {
      let prev: BoardItem | null = null;
      for (const it of its) {
        if (it.kind !== "write" && it.kind !== "answer") continue;
        const now = leaves(it.el);
        now.forEach((e) => { e.style.display = "inline-block"; });
        if (prev && !it.standalone) {
          const was = leaves(prev.el);
          const m = pairs(was.map((e) => e.textContent ?? ""), now.map((e) => e.textContent ?? ""));
          const flown = new Set<number>();
          it.fly = m.map(([i, j]) => {
            flown.add(j);
            const r0 = was[i]!.getBoundingClientRect(), r1 = now[j]!.getBoundingClientRect();
            return { el: now[j]!, dx: r0.left - r1.left, dy: r0.top - r1.top };
          });
          it.fresh = [...now.filter((_, j) => !flown.has(j)), ...bars(it.el)];
        } else it.fresh = [...now, ...bars(it.el)];
        prev = it;
      }
  }
  /**
   * Lay each strike's X over its line, over the text's own box and a little
   * past it on every side. Measured once, when the column is laid out, and
   * placed over the line: it takes no room and never moves.
   */
  strikes(ci: number, its: BoardItem[]) {
    const type = parseFloat(this.cols[ci]!.style.getPropertyValue("--film-math")) || 84;
    for (const it of its) {
      const s = it.struck;
      if (!s) continue;
      let ink = it.el.querySelector<HTMLElement>(".film-math");
      const math = !!ink;
      if (!ink) {
        // a line of words: they go into one span, so they can dim under the stroke
        ink = document.createElement("span");
        ink.className = "film-struck-words";
        ink.append(...it.el.childNodes);
        it.el.append(ink);
      }
      // the text itself: the math's own boxes (a line box is taller than its math), or the words' row
      const parts = math ? [...ink.querySelectorAll(".katex-html .base")] : [];
      const boxes = (parts.length ? parts.map((p) => p.getBoundingClientRect()) : [...ink.getClientRects()]).filter((b) => b.width > 0.5 && b.height > 0.5);
      const rows = new Set(boxes.map((b) => Math.round((b.top + b.bottom) / type)));
      const broken = math ? ink.dataset.split === "1" || (/\\\\|\\begin\{/.test(ink.dataset.tex ?? "") && ink.dataset.flow !== "1") : rows.size > 1;
      if (broken) {
        this.issues.push(`Shot ${s.shot + 1}: strike of "${it.id}", but that line takes more than one row. A strike is one X over one row: shorten the line.`);
        delete it.struck;
        continue;
      }
      const host = it.el.getBoundingClientRect();
      // the board may already be scaled on screen: work in the line's own pixels
      const k = it.el.offsetWidth && host.width ? host.width / it.el.offsetWidth : 1;
      const l = Math.min(...boxes.map((b) => b.left)), r = Math.max(...boxes.map((b) => b.right));
      const top = Math.min(...boxes.map((b) => b.top)), bottom = Math.max(...boxes.map((b) => b.bottom));
      const thick = Math.max(4, Math.round(type * STRIKE_THICK)), past = type * STRIKE_PAST, over = type * STRIKE_OVER;
      const el = div("film-struck", it.el);
      const x = svg("svg");
      x.setAttribute("aria-hidden", "true");
      el.append(x);
      // the first stroke top left to bottom right, the second bottom left to top right; each a dash of the stroke's whole length, drawn by its offset
      s.strokes = [0, 1].map(() => {
        const p = svg("path");
        p.setAttribute("pathLength", "1");
        p.setAttribute("stroke-dasharray", "1 2");
        p.setAttribute("stroke-dashoffset", "1");
        p.setAttribute("stroke-width", String(thick));
        x.append(p);
        return p;
      });
      if (boxes.length) {
        const w = (r - l) / k + 2 * past, h = (bottom - top) / k + 2 * over;
        el.style.cssText = `left:${((l - host.left) / k - it.el.clientLeft - past).toFixed(2)}px;top:${((top - host.top) / k - it.el.clientTop - over).toFixed(2)}px;width:${w.toFixed(2)}px;height:${h.toFixed(2)}px`;
        x.setAttribute("viewBox", `0 0 ${w.toFixed(2)} ${h.toFixed(2)}`);
        // the round caps end at the box's edges
        const a = thick / 2, x0 = a.toFixed(2), y0 = a.toFixed(2), x1 = (w - a).toFixed(2), y1 = (h - a).toFixed(2);
        s.strokes[0]!.setAttribute("d", `M${x0} ${y0}L${x1} ${y1}`);
        s.strokes[1]!.setAttribute("d", `M${x0} ${y1}L${x1} ${y0}`);
      }
      s.el = el; s.ink = ink;
    }
  }
  /** Half the width a column needs, measured both ways from its center: the math stays centered, notes and all. */
  half(col: number) {
    const e = this.colExt[col]!;
    return Math.max(1, -e.l, e.r);
  }
  focus(col: number, bottom: number, win: Rect, newest?: BoardItem): Cam {
    // Center the math when there is room; otherwise center math and notes together.
    const e = this.colExt[col]!, room = win.w - 24, sym = 2 * this.half(col);
    const centered = sym <= room;
    let s = Math.min(1, room / (centered ? sym : e.r - e.l));
    // A card and the lines written under it are shown whole. Extra padding shrinks the column rather than sliding the card under the figure.
    let tall = false;
    let spanTop = 0;
    if (newest) {
      const card = [...this.items].reverse().find((i) => i.col === col && i.t0 <= newest.t0 + 1e-6 && (i.kind === "problem" || i.kind === "term" || i.kind === "watch"));
      // Pull the card into frame only while the work under it is still short. A long column keeps scrolling.
      const room = (win.h - 2 * EDGE_PAD) * 1.8;
      spanTop = card && newest.bottom - card.top <= room ? card.top : newest.top;
      const span = Math.max(newest.bottom - spanTop, 1);
      if (span > (win.h - 2 * EDGE_PAD) / s) { s = Math.min(s, (win.h - 2 * EDGE_PAD) / span); tall = true; }
    }
    const visH = (win.h - 2 * EDGE_PAD) / s;
    const cy = tall ? spanTop + (bottom - spanTop) / 2 : bottom <= visH ? bottom / 2 : bottom - visH / 2;
    return { cx: this.colX[col]! + (centered ? 0 : (e.l + e.r) / 2), cy, s, win, tall };
  }
  whole(win: Rect, upTo: number, only?: number): Cam {
    const its = this.items.filter((i) => i.t0 <= upTo + 1e-6 && (only === undefined || i.col === only));
    const cols = [...new Set(its.map((i) => i.col))];
    if (!cols.length) return { cx: 0, cy: 0, s: 1, win };
    const l = Math.min(...cols.map((c) => this.colX[c]! - this.half(c)));
    const r = Math.max(...cols.map((c) => this.colX[c]! + this.half(c)));
    const b = Math.max(...its.map((i) => i.bottom));
    const s = Math.min(1, (win.w - 40) / (r - l), (win.h - 2 * EDGE_PAD) / b);
    return { cx: (l + r) / 2, cy: b / 2, s, win };
  }
  /**
   * A recap step's lines, framed. When the whole board is too small to read beside
   * the recap card, each step moves the camera to the lines it marks.
   */
  framed(win: Rect, upTo: number, col: number, marks?: Set<string>): Cam {
    const all = this.whole(win, upTo, col);
    const its = this.items.filter((i) => i.col === col && i.t0 <= upTo + 1e-6);
    const hit = its.filter((i) => i.id && marks?.has(i.id));
    if (all.s >= 0.7 || !hit.length) return all;
    const top = Math.min(...hit.map((i) => i.top)), bot = Math.max(...hit.map((i) => i.bottom));
    const b = Math.max(...its.map((i) => i.bottom));
    const s = Math.max(all.s, Math.min(1, (win.w - 40) / (2 * this.half(col)), (win.h - 2 * EDGE_PAD) / (bot - top + 160)));
    const visH = (win.h - 2 * EDGE_PAD) / s;
    const cy = Math.min(Math.max((top + bot) / 2, visH / 2), Math.max(visH / 2, b - visH / 2));
    return { cx: all.cx, cy, s, win };
  }
  camera(events: { t: number; kind: string; item?: BoardItem; shot?: number; col?: number; idx?: number; opens?: boolean }[], shots: { hasFig: boolean }[]) {
    let col = 0, bottom = 0, mode: "focus" | "overview" = "focus", recap = false, fig = false, all = false;
    let newest: BoardItem | undefined;
    let cols = new Set<number>([0]);
    const same = (a: Cam, b: Cam) =>
      Math.abs(a.cx - b.cx) < 0.5 && Math.abs(a.cy - b.cy) < 0.5 && Math.abs(a.s - b.s) < 1e-3 && Math.abs((a.hh ?? 0) - (b.hh ?? 0)) < 0.5 &&
      a.win.x === b.win.x && a.win.y === b.win.y && a.win.w === b.win.w && a.win.h === b.win.h;
    // A clear that opens a shot turns the board as the shot changes, with the old figure leaving,
    // even when the move waits to frame the column's first line: the old work never sits beside the new figure.
    let lead: number | undefined;
    const push = (when: number, to: Cam) => {
      const t = lead ?? when;
      lead = undefined;
      // a key that goes where the camera is already going would restart its ease: a visible hitch
      const last = this.keys[this.keys.length - 1];
      if (last && same(last.to, to) && [...last.cols].join() === [...cols].join()) return;
      const cut = !!last && Math.abs(to.cx - last.to.cx) > (COL_W + COL_GAP) * 1.1;
      this.keys.push({ t0: t, dur: CAM_DUR, to, cols: new Set(cols), cut });
    };
    for (let ei = 0; ei < events.length; ei++) {
      const ev = events[ei]!;
      if (ev.kind === "finale") {
        // pull back to the whole example only if it can still be read; otherwise hold the last step
        const hh = this.band(undefined, ev.t);
        const w = this.whole(under(this.L.side, hh), ev.t, all ? undefined : col);
        if (mode === "overview" && recap && w.s >= 0.42) push(ev.t, { ...w, hh });
        continue;
      }
      if (ev.kind === "shot") {
        fig = shots[ev.shot!]!.hasFig;
        // A new shot that starts a column or an overview at once moves the camera there
        // directly; a key for the old column in the new window first would be a feint.
        const nx = events[ei + 1];
        if (nx && nx.kind !== "shot" && nx.t - ev.t < 1.5) continue;
      }
      if (ev.kind === "item") {
        const it = ev.item!;
        if (it.col !== col) bottom = 0;
        col = it.col; bottom = Math.max(bottom, it.bottom); mode = "focus"; recap = false; cols = new Set([col]); newest = it;
      }
      if (ev.kind === "clear") {
        col = ev.col!; bottom = 0; mode = "focus"; recap = false; cols = new Set([col]); newest = undefined;
        if (ev.opens) lead = ev.t;
        // the column's first line (or its header) follows at once: one move straight to it, not two
        const nx = events[ei + 1];
        if (nx && ((nx.kind === "item" && nx.item!.col === col) || (nx.kind === "header" && nx.col === col)) && nx.t - ev.t < 1.5) continue;
      }
      // A header arrives, changes or leaves on an empty column: the board turns to that column as it does, and its band opens or closes.
      if (ev.kind === "header") { col = ev.col!; bottom = 0; mode = "focus"; recap = false; cols = new Set([col]); newest = undefined; all = false; }
      if (ev.kind === "overview" || ev.kind === "overview-all") { mode = "overview"; all = ev.kind === "overview-all"; if (ev.col !== undefined) col = ev.col; }
      if (ev.kind === "item") all = false;
      if (ev.kind === "recap") { mode = "overview"; recap = true; }
      if (mode === "overview") {
        cols = all ? new Set(this.items.filter((i) => i.t0 <= ev.t).map((i) => i.col)) : new Set([col]);
        const marks = ev.kind === "recap" ? this.recapItems[ev.idx!]?.marks : undefined;
        // an overview keeps the band of the header that is up as it starts
        const hh = this.band(undefined, ev.t);
        const to = recap && !all && marks ? this.framed(under(this.L.side, hh), ev.t, col, marks) : this.whole(under(recap ? this.L.side : this.L.full, hh), ev.t, all ? undefined : col);
        push(ev.t - 0.1, { ...to, hh });
      } else {
        const hh = this.band(col, ev.t);
        push(ev.t - 0.15, { ...this.focus(col, Math.max(bottom, 1), under(fig ? this.L.panel : this.L.full, hh), newest), hh });
      }
    }
    // where each move starts from: wherever the camera is when it begins
    for (const k of this.keys) this.starts.push(this.camAt(k.t0));
    // the window a key frames, below any header band: beside a figure, or the whole frame
    const inPanel = (w: Rect) => Math.abs(w.x - this.L.panel.x) < 1 && Math.abs(w.w - this.L.panel.w) < 1 && Math.abs(w.y + w.h - (this.L.panel.y + this.L.panel.h)) < 1;
    const crowded = new Set<number>();
    for (const it of this.items) {
      const k = this.keys.find((x) => x.t0 >= it.t0 - 0.2);
      if (!k || k.to.s >= (inPanel(k.to.win) ? this.L.tight.panel : this.L.tight.full)) continue;
      const head = this.colHead[it.col];
      if (!k.to.tall)
        this.issues.push(`A line in column ${it.col + 1} is too wide: the board shrinks to ${Math.round(k.to.s * 100)}%. Break the line or use a shorter form.`);
      else if (head && !crowded.has(it.col)) {
        // a card and the work under it are shown whole; under a header there is less room, and the shrinking is the author's to know about
        crowded.add(it.col);
        this.issues.push(`Shot ${it.shot + 1}: under the header ${head.name}, column ${it.col + 1} holds more than the board can show whole: it shrinks to ${Math.round(k.to.s * 100)}%. Clear sooner, or shorten the card.`);
      }
    }
  }
  camAt(t: number, first?: Cam): Cam {
    let v = first ?? this.keys[0]?.to ?? { cx: 0, cy: 0, s: 1, win: this.L.full };
    for (let i = 0; i < this.keys.length; i++) {
      const k = this.keys[i]!;
      if (t < k.t0) break;
      const from = this.starts[i] ?? v;
      // a dissolve: hold, then jump at the midpoint while the columns cross-fade
      const u = k.cut ? (t - k.t0 < k.dur / 2 ? 0 : 1) : ease((t - k.t0) / k.dur);
      v = { cx: lerp(from.cx, k.to.cx, u), cy: lerp(from.cy, k.to.cy, u), s: lerp(from.s, k.to.s, u), win: lerpRect(from.win, k.to.win, u), hh: lerp(from.hh ?? 0, k.to.hh ?? 0, u) };
    }
    return v;
  }
  colOpacity(ci: number, t: number) {
    let o = ci === 0 ? 1 : 0;
    for (const k of this.keys) {
      if (t < k.t0) break;
      const target = k.cols.has(ci) ? 1 : 0;
      if (k.cut) {
        // out before the jump, in after it
        const half = k.dur / 2;
        o = target ? (t - k.t0 < half ? (o > 0.5 ? o : 0) : lerp(0, 1, ease((t - k.t0 - half) / half))) : lerp(o, 0, ease((t - k.t0) / half));
      } else o = lerp(o, target, ease((t - k.t0) / 0.6));
    }
    return o;
  }
  /** Is anything on the board visible at t? */
  showing(t: number) {
    if (this.recapItems.some((r) => r.t0 <= t)) return true;
    // a header is on the board: the screen is not empty while it is up
    if (this.headAt(t)) return true;
    return this.items.some((i) => i.t0 <= t && this.colOpacity(i.col, t) > 0.5);
  }
  moving(): [number, number][] {
    const out: [number, number][] = this.keys.map((k) => [k.t0 - 0.02, k.t0 + Math.max(k.dur, 0.62) + 0.02]);
    for (const r of this.recapItems) out.push([r.t0 - 0.02, r.t0 + r.dur + 0.02]);
    if (Number.isFinite(this.finale)) out.push([this.finale - 0.02, this.finale + 0.75]);
    for (const it of this.items) if (it.stack) out.push(...stackMoves(it.stack, it.t0));
    for (const h of this.heads) {
      out.push([h.t0 - 0.02, h.t0 + h.dur + 0.02]);
      if (Number.isFinite(h.t1)) out.push([h.t1 - 0.02, h.t1 + HEAD_OUT + 0.02]);
    }
    return out;
  }
  /** A figure shot is still on screen, including while it fades out, so the notes stay below it. */
  figureShowing(t: number) {
    for (let i = 0; i < this.shotMeta.length; i++) {
      const s = this.shotMeta[i]!;
      if (!s.hasFig) continue;
      const t1 = this.shotMeta[i + 1]?.t0 ?? Infinity;
      const inn = i === 0 ? ease(t / 0.7) : ease((t - s.t0) / 0.6);
      const out = t1 === Infinity ? 1 : 1 - ease((t - t1) / 0.3);
      if (inn * out > 0.04) return true;
    }
    return false;
  }
  /** Set the recap type so the steps that have started fit in `maxH`. Future steps take no space. */
  fitRecap(t: number, maxH: number) {
    const list = this.recapList;
    for (const r of this.recapItems) r.el.style.display = r.t0 <= t + 1e-4 ? "" : "none";
    const apply = (font: number) => {
      const k = font / RECAP_FONT;
      list.style.fontSize = `${font}px`;
      list.style.gap = `${Math.round(40 * k)}px`;
      list.style.padding = `${Math.round(56 * k)}px ${Math.round(52 * k)}px`;
    };
    let font = RECAP_FONT;
    apply(font);
    let h = list.offsetHeight;
    while (h > maxH && font > RECAP_FONT_MIN) {
      font -= 2;
      apply(font);
      h = list.offsetHeight;
    }
    if (h > maxH) {
      list.style.gap = "16px";
      list.style.padding = "24px 32px";
      h = list.offsetHeight;
    }
    return h;
  }
  /**
   * On a phone the figure, the notes and a card each keep their own band.
   * When a card is showing, the notes band ends above it. A long card may set
   * its type a little smaller. If it still does not fit, the card takes the
   * screen and the notes step aside.
   */
  portrait(t: number, cam: Cam): Cam {
    const L = this.L;
    const edge = 40;
    const fig = this.figureShowing(t);
    // the header's band sits at the top of the notes, above the lines' window
    const hh = cam.hh ?? 0;
    const below = fig ? L.fig.y + L.fig.h + REGION_GAP : edge;
    const floor = L.h - edge;
    const root = this.win.parentElement;
    const recapOn = this.recapItems.some((r) => r.t0 <= t + 1e-4);
    if (!recapOn) {
      if (root) delete root.dataset.cardTakeover;
      for (const r of this.recapItems) r.el.style.display = "";
      if (!fig || cam.win.y - hh >= L.fig.y + L.fig.h - 1) return cam;
      const bottom = cam.win.y + cam.win.h;
      const win: Rect = { x: cam.win.x, y: below + hh, w: cam.win.w, h: Math.max(0, bottom - below - hh) };
      const k = cam.win.h > 1 ? win.h / cam.win.h : 1;
      return { ...cam, win, s: cam.s * k };
    }
    this.recapCard.style.width = `${L.w - 2 * edge}px`;
    this.recapCard.style.height = "auto";
    const room = Math.max(0, floor - below);
    let h = this.fitRecap(t, room);
    let takeover = h > room + 1;
    if (takeover) h = this.fitRecap(t, floor - edge);
    if (root) {
      if (takeover) root.dataset.cardTakeover = "1";
      else delete root.dataset.cardTakeover;
    }
    const cardH = Math.min(h, takeover ? floor - edge : Math.max(h, 0));
    const cardTop = takeover ? edge : floor - cardH;
    this.recapCard.style.cssText = `left:${edge}px;top:${cardTop}px;width:${L.w - 2 * edge}px;height:${cardH}px`;
    if (takeover) return { ...cam, win: { x: edge, y: below, w: L.w - 2 * edge, h: 0 }, headless: true };
    const notesH = cardTop - REGION_GAP - below;
    // a header keeps its band at the top of the notes; when the notes have no room under it, it steps aside with them
    const notes: Rect = { x: edge, y: below + hh, w: L.w - 2 * edge, h: Math.max(0, notesH - hh) };
    if (notes.h < 48) return { ...cam, win: { ...notes, h: 0 }, headless: true };
    return this.pinAbove(cam, notes, t);
  }
  /** Keep the newest lines that fit, oldest dropped first, sitting just above the card. */
  pinAbove(cam: Cam, win: Rect, t: number): Cam {
    const margin = 24;
    const inner = win.h - 2 * margin;
    if (inner < 16) return { ...cam, win: { ...win, h: 0 } };
    const step = [...this.recapItems].reverse().find((r) => r.t0 <= t + 1e-4);
    let lines = step?.marks
      ? this.items.filter((i) => i.t0 <= t + 1e-4 && i.id !== undefined && step.marks!.has(i.id))
      : [];
    if (!lines.length) {
      const visH = cam.win.h / Math.max(cam.s, 1e-3);
      const visBot = cam.cy + visH / 2;
      const visTop = cam.cy - visH / 2;
      lines = this.items.filter((i) => i.t0 <= t + 1e-4 && i.bottom > visTop && i.top < visBot);
    }
    if (!lines.length) return { ...cam, win };
    const col = lines[lines.length - 1]!.col;
    lines = lines.filter((i) => i.col === col).sort((a, b) => a.top - b.top);
    let s = cam.s;
    while (lines.length > 1 && (lines[lines.length - 1]!.bottom - lines[0]!.top) * s > inner) lines.shift();
    const top = lines[0]!.top;
    const bot = lines[lines.length - 1]!.bottom;
    const span = Math.max(1, bot - top);
    if (span * s > inner) s = inner / span;
    const cy = bot - (win.h / 2 - margin) / s;
    return { cx: cam.cx, cy, s, win };
  }
  /**
   * Each header at t: fading in on its word, out as it leaves, and pinned to
   * the top of the board, in the band above the lines' window. The band is part
   * of the camera, so the header moves only when the board's window does.
   */
  drawHeads(t: number, c: Cam, fade: number) {
    for (const h of this.heads) {
      const o = (t < h.t0 ? 0 : ease((t - h.t0) / h.dur)) * (1 - ease((t - h.t1) / HEAD_OUT)) * fade * (c.headless ? 0 : 1);
      h.el.style.opacity = String(o);
      h.el.style.visibility = o < 0.002 ? "hidden" : "visible";
      if (o < 0.002) continue;
      h.el.style.left = `${c.win.x + (c.win.w - h.w) / 2}px`;
      h.el.style.top = `${c.win.y - (c.hh ?? 0)}px`;
    }
  }
  /** A line that would be sliced by the notes band is hidden whole. What remains is fully on screen. */
  concealCut(c: Cam) {
    if (c.win.h < 8) {
      for (const it of this.items) { it.el.style.opacity = "0"; it.el.style.visibility = "hidden"; }
      return;
    }
    const board = this.win.getBoundingClientRect();
    if (board.height < 2) return;
    for (const it of this.items) {
      if (it.el.style.visibility === "hidden") continue;
      if (parseFloat(it.el.style.opacity || "1") < 0.02) continue;
      const box = this.inkBox(it);
      if (!box) continue;
      const inside = box.top >= board.top - 2 && box.bottom <= board.bottom + 2 && box.left >= board.left - 2 && box.right <= board.right + 2;
      if (!inside) { it.el.style.opacity = "0"; it.el.style.visibility = "hidden"; }
    }
  }
  /** Where a line's ink is on screen, as `concealCut` judges it. */
  inkBox(it: BoardItem) {
    let top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity;
    const take = (b: { left: number; right: number; top: number; bottom: number; width: number; height: number }) => {
      if (b.width < 0.5 && b.height < 0.5) return;
      top = Math.min(top, b.top); bottom = Math.max(bottom, b.bottom); left = Math.min(left, b.left); right = Math.max(right, b.right);
    };
    // A worked line stretches to the column, wider than the band. Judge the words, not that stretch.
    const ink = [...it.el.querySelectorAll<HTMLElement>(".film-math, .film-note, .film-prose, .film-stack, .film-display, .film-choices")];
    const boxes = it.kind === "write" && ink.length ? ink : [it.el, ...ink];
    for (const el of boxes) take(el.classList.contains("film-stack") ? stackInk(el) : el.getBoundingClientRect());
    return Number.isFinite(top) ? { top, bottom, left, right } : null;
  }
  draw(t: number, fade: number) {
    let c = this.camAt(t);
    if (this.L.name === "tall") c = this.portrait(t, c);
    const w = c.win;
    this.win.style.cssText = `left:${w.x}px;top:${w.y}px;width:${w.w}px;height:${w.h}px;opacity:${fade}`;
    this.surface.style.transform = `translate(${w.w / 2 - c.cx * c.s}px, ${w.h / 2 - c.cy * c.s}px) scale(${c.s})`;
    this.cols.forEach((el, ci) => {
      const o = this.colOpacity(ci, t);
      el.style.opacity = String(o);
      el.style.visibility = o < 0.002 ? "hidden" : "inherit";
    });
    // a recap step that marks lines keeps them bright and dims the rest
    let dimFor: { t0: number; marks?: Set<string> } | undefined;
    for (const r of this.recapItems) if (t >= r.t0) dimFor = r;
    for (const it of this.items) {
      const u = ease((t - it.t0) / it.dur);
      if (t < it.t0) { it.el.style.visibility = "hidden"; continue; }
      it.el.style.visibility = "inherit";
      const prevMarks = dimFor ? [...this.recapItems].reverse().find((r) => r.t0 < dimFor!.t0)?.marks : undefined;
      const lit = (m?: Set<string>) => (!m || (it.id !== undefined && m.has(it.id)) ? 1 : 0.28);
      const k = dimFor ? ease((t - dimFor.t0) / 0.5) : 1;
      it.el.style.filter = "";
      let dim = dimFor ? lerp(lit(prevMarks), lit(dimFor.marks), k) : 1;
      if (t >= this.finale) dim = lerp(dim, 1, ease((t - this.finale) / 0.7));
      if (it.fly || it.fresh) {
        for (const f of it.fly ?? []) f.el.style.transform = u >= 1 ? "" : `translate(${f.dx * (1 - u)}px, ${f.dy * (1 - u)}px)`;
        const v = clamp((t - it.t0 - it.dur * 0.35) / (it.dur * 0.65));
        for (const f of it.fresh ?? []) f.style.opacity = String(ease(v));
        if (it.note) it.note.style.opacity = String(ease(v));
        if (it.kind === "answer") it.el.style.setProperty("--film-box", String(ease(v)));
      } else {
        it.el.style.transform = `translateY(${(1 - u) * 14}px)`;
      }
      it.el.style.opacity = String((it.fly || it.fresh ? 1 : u) * dim);
      if (it.struck?.el) {
        // the X from its word: one stroke over the first half of the strike, the other over the second, then held; the state at t, whichever way the film was sought
        const u = clamp((t - it.struck.t0) / it.struck.dur);
        it.struck.strokes!.forEach((p, i) => p.setAttribute("stroke-dashoffset", String(1 - ease(2 * u - i))));
        it.struck.el.style.visibility = u > 0 ? "inherit" : "hidden";
        it.struck.ink!.style.opacity = String(lerp(1, STRUCK, ease(u)));
      }
      if (it.stack) drawStack(it.stack, it.t0, t);
    }
    if (this.L.name === "tall") this.concealCut(c);
    this.drawHeads(t, c, fade);
    const r0 = this.recapItems[0];
    const ro = r0 ? ease((t - r0.t0) / 0.5) : 0;
    this.recapCard.style.opacity = String(ro * fade);
    this.recapCard.style.visibility = ro * fade < 0.002 ? "hidden" : "visible";
    for (const r of this.recapItems) {
      const u = ease((t - r.t0) / r.dur);
      r.el.style.opacity = String(u);
      r.el.style.transform = `translateY(${(1 - u) * 12}px)`;
    }
  }
}

// ------------------------------------------------------------------ the film
/** Actions whose middle moments a shot's frame must also hold (`lockFrames`). */
const FIT_MOTION = new Set(["move", "slide", "turn", "flip", "glide", "view", "zoom", "split", "join", "draw", "partition", "shade", "cut", "slice", "lean", "fill", "take", "walk", ...MATRIX_ACTS]);
/** An app figure mounted into a shot's card (film/example.tsx): how to draw it at t, and what its checks found. */
export type FigureMount = { seek?: (t: number) => void; issues?: string[]; notes?: string[] };
/** How long a shot takes to fade in when it dissolves over the one before, and to fade out when the next begins (see `Film.seek`). */
const DISSOLVE_IN = 0.6, FADE_OUT = 0.3;
/** Figure actions that change how a part looks, not only whether it shows. Moves and glides change points, compared by place. */
const RESHAPES = new Set(["turn", "flip", "slide", "cut", "split", "join", "zoom", "given", "partition", "shade", "copy", "grow", "tint", "dim", "slice", "lean", "fill", "take", "skip", "reverse", "walk", ...MATRIX_ACTS]);
const THING_ACTS = new Set(["arrive", "count", "send", "leave"]);
/** The ids of the parts a shot's actions, up to time t, have changed beyond showing, hiding or lighting them. */
function reshaped(g: GeoStage, list: Entry[], t: number) {
  const out = new Set<string>();
  const add = (target: string) => {
    const id = target.split(".")[0]!;
    for (const p of g.geo.parts) if (p.id === id || p.group === id) out.add(p.id);
  };
  for (const e of list) {
    if (e.t0 >= t) continue;
    const a = e.a as { do: string; target?: string | string[] };
    const targets = a.target === undefined ? [] : Array.isArray(a.target) ? a.target : [a.target];
    if (targets.some((n) => g.tapes.has(n.split(".")[0]!)) && (THING_ACTS.has(a.do) || RESHAPES.has(a.do))) targets.forEach(add);
    else if (targets.some((n) => g.cards.has(n.split(".")[0]!)) && ["send", "swap", "strike"].includes(a.do)) targets.forEach(add);
    else if (targets.some((n) => g.sets.has(n.split(".")[0]!)) && ["send", "move"].includes(a.do)) targets.forEach(add);
    else if (THING_ACTS.has(a.do)) { for (const p of g.geo.parts) if ("things" in p) out.add(p.id); }
    else if (RESHAPES.has(a.do)) targets.forEach(add);
    // a table's cell or a mosaic's slab shown or hidden: the part as a whole stays, its inside changes
    else if (a.do === "show" || a.do === "hide" || a.do === "draw") targets.filter((x) => x.includes(".")).forEach(add);
  }
  return out;
}
/**
 * Whether geometry figure b takes over from a without replacing anything, so dissolving one into
 * the other reads as parts arriving or leaving, never as two pictures printed over each other.
 * It does when b opens on the window a closes on, and from the ink a shows while it fades out to the ink
 * b shows once it has faded in, parts are only added or only taken away: every part both show is
 * the same part, untouched by either shot's actions, on points in the same places.
 * A moved point is a change: its label or line would show twice, once where it was and once where it is.
 */
function geoContinues(a: GeoStage, aList: Entry[], b: GeoStage, bList: Entry[], change: number): boolean {
  // a is still drawn, fading, from the change until it has gone
  const aLeaving = [change, change + FADE_OUT], bOpen = change + DISSOLVE_IN;
  const near = (p: readonly number[], q: readonly number[]) => p.length === q.length && p.every((x, k) => Math.abs(x - q[k]!) < 1e-6);
  if (!!a.geo.stretch !== !!b.geo.stretch || aLeaving.some((t) => !near(a.viewAt(t), b.viewAt(bOpen)))) return false;
  const shown = (g: GeoStage, ts: number[]) => new Map(g.geo.parts.filter((p) => ts.some((t) => g.opacity(p, t).o > 0.001)).map((p) => [p.id, p]));
  const inA = shown(a, aLeaving), inB = shown(b, [bOpen]);
  const aTouched = reshaped(a, aList, change + FADE_OUT), bTouched = reshaped(b, bList, bOpen);
  const names = (v: unknown, out: Set<string>): Set<string> => {
    if (typeof v === "string") out.add(v);
    else if (Array.isArray(v)) v.forEach((x) => names(x, out));
    else if (v && typeof v === "object") Object.values(v).forEach((x) => names(x, out));
    return out;
  };
  const samePart = (p: Part, q: Part) => {
    if (JSON.stringify(p) !== JSON.stringify(q) || aTouched.has(p.id) || bTouched.has(q.id)) return false;
    for (const n of names(p, new Set())) {
      const inPa = Object.hasOwn(a.geo.points, n), inPb = Object.hasOwn(b.geo.points, n);
      if (inPa !== inPb) return false;
      if (inPa && aLeaving.some((t) => !near(a.at(n, t), b.at(n, bOpen)))) return false;
    }
    return true;
  };
  let gone = false, come = false;
  for (const [id, p] of inA) {
    const q = inB.get(id);
    if (!q) gone = true;
    else if (!samePart(p, q)) return false;
  }
  for (const id of inB.keys()) if (!inA.has(id)) come = true;
  return !(gone && come);
}
/** A line of working the board holds by shot `upto`, by its id: the newest one written under that name. */
function lineTex(script: Script, upto: number, id: string): string | undefined {
  const lines = script.shots.slice(0, upto + 1).flatMap((s) => s.beats.flatMap((b) => b.do ?? []));
  const hit = lines.reverse().find((a) => a.do === "write" && a.id === id);
  return hit && "tex" in hit ? hit.tex : undefined;
}
export class Film {
  shots: { el: HTMLElement; t0: number; t1: number; geo?: GeoStage; list: Entry[]; extern?: (t: number) => void; mount?: FigureMount; hasFig: boolean; /** Fades in only after the shot before it has gone (see `seek`). */ dip?: boolean; pose: FigurePose | null; fill: number; /** Its frame is fitted (`lockFrames`); a lazy film fits each shot as it is needed. */ locked: boolean; /** Fitting under way, one drawn moment per step. */ locking?: Generator<void, void> }[] = [];
  board!: Board;
  /** A lazy film is built a step at a time (`prepare`): what is left to build. */
  private building?: Generator<void, void>;
  /** Shots are fitted when first shown, or a step at a time between frames (`step`), not all up front. */
  private lazy: boolean;
  /** Runs fitting work as it runs while the film is built: the live player
   * draws the stage unscaled for it, so a shot fitted later is fitted the same. */
  private measure: (work: () => void) => void;
  /** Entries on their way from the board to a matrix, over both cards. */
  private flights: { a: Arrival; s: Film["shots"][number]; el: HTMLElement }[] = [];
  issues: string[] = [];
  /** Worth knowing, not wrong: printed as notes, never a reason to stop. */
  notes: string[] = [];
  duration: number;
  L: Layout;
  /** Longest stretch of speech with nothing changing on screen; --dry passes a stricter limit, since its timing is estimated. */
  still = 7.5;
  constructor(root: HTMLElement, public script: Script, public timing: Timing, mountFigure?: (host: HTMLElement, shot: Shot, list: Entry[]) => FigureMount | undefined, opts: { checks?: boolean; layout?: Layout; still?: number; voices?: readonly VoiceSpec[]; lazy?: boolean; measure?: (work: () => void) => void } = {}) {
    if (opts.still) this.still = opts.still;
    this.lazy = !!opts.lazy && opts.checks === false;
    this.measure = opts.measure ?? ((work) => work());
    this.duration = timing.duration;
    const L0 = opts.layout ?? WIDE;
    root.style.width = `${L0.w}px`;
    root.style.height = `${L0.h}px`;
    root.dataset.layout = L0.name;
    // Roles still choose the recorded voice. Nothing about them is drawn.
    resolveCast(script, timing.voices, opts.voices);
    this.L = L0;
    const building = this.build(root, mountFigure, opts.checks);
    if (this.lazy) this.building = building;
    else while (!building.next().done);
  }
  /** The shots and the board: a shot, a column, a pass per step. */
  private *build(root: HTMLElement, mountFigure: ((host: HTMLElement, shot: Shot, list: Entry[]) => FigureMount | undefined) | undefined, checks: boolean | undefined): Generator<void, void> {
    const { script, timing } = this;
    const L = this.L;
    const FIG = L.fig;
    for (let i = 0; i < script.shots.length; i++) {
      const shot = script.shots[i]!;
      const times = timing.shots[i]!;
      // a shot begins to fade half a second before the next shot's first word (its t1, below)
      const next = timing.shots[i + 1]?.[0];
      const t0 = i === 0 ? 0 : times[0]!.start - 0.5;
      const list = entries(shot, times, t0, next ? next.start - 0.5 : timing.duration);
      const el = div("film-shot", root);
      const hasFig = !!shot.figure;
      let geo: GeoStage | undefined; let mount: FigureMount | undefined;
      if (hasFig) {
        const card = div("film-figure", el);
        card.style.cssText = `left:${FIG.x}px;top:${FIG.y}px;width:${FIG.w}px;height:${FIG.h}px`;
        const host = div("film-fit", card);
        if (shot.figure && "parts" in shot.figure) geo = new GeoStage(host, shot.figure, list, { x: 0, y: 0, w: FIG.w, h: FIG.h }, (id) => lineTex(script, i, id));
        else mount = mountFigure?.(host, shot, list);
        for (const m of geo?.issues ?? []) this.issues.push(`Shot ${i + 1}: ${m}`);
      }
      // Two different figures in a row (coins on a mat, then other coins; halves of a strip, then
      // thirds of it) are drawn in the same card: dissolved over each other they read as one garbled
      // picture, labels printed twice, so the second waits for the first to go. A figure carried
      // unchanged still dissolves, and so does a geometry figure that only gains or only loses
      // whole parts in place (see geoContinues): both read as no change, where a dip would blink.
      const before = i > 0 ? script.shots[i - 1]!.figure : undefined;
      const prev = this.shots[i - 1];
      const dip = hasFig && !!before && JSON.stringify(before) !== JSON.stringify(shot.figure)
        && !(prev?.geo && geo && geoContinues(prev.geo, prev.list, geo, list, t0));
      this.shots.push({ el, t0, t1: Infinity, geo, list, extern: mount?.seek, mount, hasFig, dip, pose: null, fill: 0, locked: false });
      yield;
    }
    this.shots.forEach((s, i) => { s.t1 = this.shots[i + 1]?.t0 ?? Infinity; });
    if (!this.lazy) this.lockFrames();
    const lastShot = timing.shots[timing.shots.length - 1]!;
    this.board = new Board(root, this.shots, this.duration, lastShot[lastShot.length - 1]!.end, L, this.lazy);
    if (this.board.building) yield* this.board.building;
    this.board.building = undefined;
    for (const s of this.shots) for (const a of s.geo?.arrivals ?? []) {
      const el = div("film-label film-arrival", root);
      el.innerHTML = tex(a.tex.replace(/\\frac/g, "\\dfrac"));
      this.flights.push({ a, s, el });
    }
    this.issues.push(...this.board.issues);
    // a player skips the authoring checks: they cost time and the film already passed them
    if (checks !== false) {
      this.checkFigures();
      this.checkScreen();
      this.checkRecap();
      this.checkArrivals();
    }
  }
  /**
   * An entry leaves its own coefficient on the board and lands in its place in
   * the matrix. Both ends are read off the page at time t, so it follows the
   * board's camera and the figure's frame, in either layout, forwards or back.
   */
  drawArrivals(t: number) {
    for (const { a, s, el } of this.flights) {
      const u = ease((t - a.t0) / a.dur), on = t >= a.t0 && t < a.t0 + a.dur + 0.01 && s.el.style.visibility !== "hidden";
      el.style.display = on ? "" : "none";
      if (!on) continue;
      const root = el.parentElement!, page = root.getBoundingClientRect(), k = page.width / (root.offsetWidth || 1) || 1;
      const to = s.geo!.matrixView!.entryBox(a.id, a.place), from = this.termOnBoard(a) ?? to;
      const mid = (r: { left: number; right: number; top: number; bottom: number }): P => [((r.left + r.right) / 2 - page.left) / k, ((r.top + r.bottom) / 2 - page.top) / k];
      const p = mid(from), q = mid(to), size = [from.px / k, to.px / k] as const;
      el.style.fontSize = `${(size[0] + (size[1] - size[0]) * u).toFixed(2)}px`;
      el.style.transform = `translate(${(p[0] + (q[0] - p[0]) * u).toFixed(2)}px, ${(p[1] + (q[1] - p[1]) * u - 60 * Math.sin(Math.PI * u)).toFixed(2)}px) translate(-50%, -50%)`;
      el.style.opacity = String(ease((t - a.t0) / 0.15));
    }
  }
  /** Where a coefficient or the constant is written in its line, on the page. A letter with no number stands for its own 1; a missing letter is nowhere. */
  private termOnBoard(a: Arrival) {
    const it = [...this.board.items].reverse().find((x) => x.id === a.line && x.kind === "write" && x.t0 <= a.t0 + 1e-6);
    if (!it || it.el.style.visibility === "hidden") return undefined;
    const math = it.el.querySelector<HTMLElement>(".film-math") ?? it.el, marks = leaves(math).filter((x) => !x.closest(".film-note"));
    const owner: HTMLElement[] = [];
    let text = "";
    for (const el of marks) for (const c of (el.textContent ?? "").replace(/[\u200b\s]/g, "")) { text += c === "−" ? "-" : c; owner.push(el); }
    const equals = text.indexOf("=");
    let span: [number, number] | undefined;
    if (a.letter === undefined) span = equals < 0 ? undefined : [equals + 1, text.length];
    else {
      const m = text.slice(0, equals < 0 ? undefined : equals).match(new RegExp(`([+-]?)(\\d*(?:\\.\\d+)?)${a.letter.replace(/[_{}]/g, "")}`));
      if (m) { const start = m.index! + (m[1] === "+" ? 1 : 0), end = m.index! + m[1]!.length + m[2]!.length; span = m[2] || m[1] === "-" ? [start, end] : [end, end + 1]; }
    }
    const els = span ? owner.slice(...span) : [];
    if (!els.length) return undefined;
    const rs = els.map((x) => x.getBoundingClientRect()), scale = math.getBoundingClientRect().width / (math.offsetWidth || 1);
    return { left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)), top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom)), px: (parseFloat(getComputedStyle(els[0]!).fontSize) || 60) * scale };
  }
  /** An equation must be on the board, whole, when its entries leave it. */
  checkArrivals() {
    const gone = new Set<string>();
    for (const { a, s } of this.flights) {
      if (gone.has(a.line)) continue;
      this.seek(a.t0 + 0.02);
      const win = this.board.win.getBoundingClientRect(), it = [...this.board.items].reverse().find((x) => x.id === a.line && x.kind === "write"), box = it && it.t0 + it.dur <= a.t0 + 0.05 && it.el.style.visibility !== "hidden" ? this.board.inkBox(it) : null;
      if (box && box.top >= win.top - 2 && box.bottom <= win.bottom + 2) continue;
      gone.add(a.line);
      this.issues.push(`Shot ${this.shots.indexOf(s) + 1}: the line "${a.line}" is not in view on the board when it is sent to the matrix. Write it before the word that sends it, and send it before the board moves on.`);
    }
  }
  /**
   * The 16:9 film's recap card is as tall as its steps and sits centred in its
   * place. Steps that need more than the frame's height are cut off at the top
   * and the bottom, so say so. (A phone sets the type smaller by itself.)
   */
  checkRecap() {
    if (this.L.name !== "wide" || !this.board.recapItems.length) return;
    const cut = recapCut(this.board.recapList.offsetHeight, this.L.recap, this.L.h);
    if (cut > 0) this.issues.push(`The recap card is taller than the frame: ${cut}px are cut off at its top and at its bottom. Use fewer steps, or shorter ones.`);
  }
  /**
   * Fit each figure to the union of everything the shot will draw, including
   * highlighted sizes, before the first frame. New elements then appear in
   * place. Between shots the pose eases from the previous shot's frame.
   */
  lockFrames() {
    for (const s of this.shots) this.finishFit(s);
  }
  /** Fit this shot now, or finish fitting it. */
  private finishFit(s: Film["shots"][number]) {
    if (s.locked) return;
    const fitting = (s.locking ??= this.fitSteps(s));
    while (!fitting.next().done);
  }
  /**
   * `lockFrames` for one shot, a drawn moment at a time. A lazy film fits a
   * shot while it is off screen: shown (so its parts measure as they do while
   * the film is built) but transparent, and set back as it was after.
   */
  private *fitSteps(s: Film["shots"][number]): Generator<void, void> {
    const shown = this.lazy ? { visibility: s.el.style.visibility, opacity: s.el.style.opacity } : null;
    if (shown) {
      s.el.style.visibility = "visible";
      s.el.style.opacity = "0";
    }
    try {
      yield* this.fitShot(s);
    } finally {
      s.locked = true;
      s.locking = undefined;
      if (shown) {
        s.el.style.visibility = shown.visibility;
        s.el.style.opacity = shown.opacity;
      }
    }
  }
  private *fitShot(s: Film["shots"][number]): Generator<void, void> {
      const root = s.el.querySelector<HTMLElement>(".film-fit");
      if (!root || (!s.geo && !s.extern)) return;
      const end = Math.min(s.t1 === Infinity ? this.duration : s.t1, this.duration) - 0.04;
      const start = Math.max(0, s.t0) + 0.02;
      const raw = [start, Math.max(start, end)];
      for (const e of s.list) {
        raw.push(e.t0, e.t0 + e.dur);
        if (e.a.do === "highlight") raw.push(e.highlightEnd === undefined ? e.t0 + EMPH_IN + 0.02 : highlightHeld(e.t0, e.highlightEnd), e.highlightEnd ?? e.beatEnd);
        for (const end of e.sceneEnds ?? []) if (end !== undefined) raw.push(sceneHighlightHeld(e.t0, end, e.dur), end + e.dur);
        if (FIT_MOTION.has(e.a.do)) raw.push(e.t0 + e.dur * 0.33, e.t0 + e.dur * 0.66);
      }
      // every thing this shot will show or move, including while it is in the air and while it is lit
      if (s.geo?.thingsModel) for (const t of s.geo.thingsModel.sampleTimes()) raw.push(t);
      const times = [...new Set(raw.map((t) => Math.round(Math.min(Math.max(start, end), Math.max(start, t)) * 20) / 20))].sort((a, b) => a - b);
      const drawAt = (t: number) => { s.geo?.draw(t); s.extern?.(t); };
      root.style.transform = "none";
      let bestScore = -1;
      let best = new Map<HTMLElement, { dx: number; dy: number }>();
      if (s.geo) {
        s.geo.nudgeReport = (got) => {
          let score = 0;
          for (const n of got.values()) score += Math.abs(n.dx) + Math.abs(n.dy);
          if (score >= bestScore) { bestScore = score; best = got; }
        };
        for (const t of times) {
          drawAt(t);
          yield;
        }
        s.geo.nudgeReport = null;
        s.geo.labelNudges = best;
      }
      let L = Infinity, T = Infinity, R = -Infinity, B = -Infinity;
      for (const t of times) {
        drawAt(t);
        const ink = measureInk(root);
        if (ink) {
          L = Math.min(L, ink.l); T = Math.min(T, ink.t); R = Math.max(R, ink.r); B = Math.max(B, ink.b);
        }
        yield;
      }
      const area = root.getBoundingClientRect();
      const pose = Number.isFinite(L) ? poseFrom(root, { l: L, t: T, r: R, b: B }) : null;
      s.pose = pose;
      if (pose) {
        // The fitted ink is the measured box times the pose scale. Capture it before the transform.
        s.fill = area.width > 1 ? Math.max((R - L) * pose.s / area.width, (B - T) * pose.s / area.height) : 0;
        applyPose(root, pose);
      }
  }
  /** A lazy film's shot is fitted before it is first drawn. */
  private ensureFit(i: number) {
    const s = this.shots[i];
    if (s && !s.locked) this.measure(() => this.finishFit(s));
  }
  /**
   * One step of fitting the shots a lazy film has not fitted yet, the shot at
   * `t` and those after it first. Small enough to run between frames; false
   * once every shot is fitted.
   */
  step(t: number): boolean {
    let now = 0;
    this.shots.forEach((s, i) => { if (s.t0 <= t) now = i; });
    const order = [...this.shots.keys()].sort((a, b) => (a >= now ? a - now : this.shots.length + now - a) - (b >= now ? b - now : this.shots.length + now - b));
    const next = order.map((i) => this.shots[i]!).find((s) => !s.locked);
    if (!next) return false;
    this.measure(() => {
      const fitting = (next.locking ??= this.fitSteps(next));
      fitting.next();
    });
    return this.shots.some((s) => !s.locked);
  }
  /** The shot's pose, gliding in from the previous shot's frame. Fixed after that. */
  poseAt(i: number, t: number): FigurePose | null {
    const pose = this.shots[i]!.pose;
    if (!pose) return null;
    const prev = i > 0 ? this.shots[i - 1]!.pose : null;
    if (!prev) return pose;
    const u = ease((t - this.shots[i]!.t0) / 0.48);
    if (u >= 1) return pose;
    return {
      tx: prev.tx + (pose.tx - prev.tx) * u,
      ty: prev.ty + (pose.ty - prev.ty) * u,
      s: prev.s + (pose.s - prev.s) * u,
    };
  }
  /** Labels and points must stay on their card, the picture must be big enough to see, and scene actions must name real parts. */
  checkFigures() {
    this.shots.forEach((s, i) => {
      // an app figure checks its own scene actions when it is mounted
      for (const m of s.mount?.issues ?? []) this.issues.push(`Shot ${i + 1}: ${m}`);
      for (const m of s.mount?.notes ?? []) this.notes.push(`Shot ${i + 1}: ${m}`);
      const fig = this.script.shots[i]!.figure;
      if ((!fig || "parts" in fig) && s.list.some((e) => e.a.do === "scene"))
        this.issues.push(`Shot ${i + 1}: scene actions drive an app figure, but this shot has none. Give it {"example": true} or {"scene": ...}.`);
      if (!s.geo) return;
      this.checkSize(s, i);
      const box = s.geo.box;
      for (const t of [s.t0 + 0.01, Math.min(s.t1, this.duration) - 0.05]) {
        s.geo.draw(t);
        const v = s.geo.px(t);
        for (const [n, d] of Object.entries(s.geo.geo.points)) {
          // a point on a graph may ride off; a point anchored in a table or mosaic sits inside it, and the picture may be shown later, pulled back
          if (s.geo.riders.has(n) || (!Array.isArray(d) && "anchor" in d)) continue;
          const q = v.map(s.geo.at(n, t));
          if (q[0] < -1 || q[1] < -1 || q[0] > box.w + 1 || q[1] > box.h + 1) {
            this.issues.push(`Shot ${i + 1}: point ${n} is outside the figure's view. Widen geo.view.`);
            break;
          }
        }
      }
      this.checkLit(s, i);
      // every label that is showing stays on its card, at the end of each beat: never cut by the card's edge
      const card = s.el.querySelector(".film-figure")!.getBoundingClientRect();
      const end = Math.min(s.t1, this.duration) - 0.05;
      const flagged = new Set<string>();
      for (const t of [...s.list.map((e) => e.t0 + e.dur + 0.05).filter((t) => t > s.t0 && t < end), end]) {
        s.geo.draw(t);
        for (const el of s.el.querySelectorAll<HTMLElement>(".film-label")) {
          if (parseFloat(el.style.opacity || "1") < 0.3 || el.style.visibility === "hidden" || el.style.display === "none") continue;
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          const over = Math.max(card.left - r.left, r.right - card.right, card.top - r.top, r.bottom - card.bottom);
          // a label wholly outside is clipped away and unseen; one straddling the edge is visibly cut
          const inside = Math.min(r.right, card.right) > Math.max(r.left, card.left) && Math.min(r.bottom, card.bottom) > Math.max(r.top, card.top);
          const text = (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
          if (over > 3 && inside && !flagged.has(text)) {
            flagged.add(text);
            this.issues.push(`Shot ${i + 1}: the label "${text}" is cut off by the edge of the figure card (${Math.round(over)}px over). Move it inside the card or make it smaller.`);
          }
        }
      }
    });
  }
  /**
   * A held highlight stays inside the card, off its neighbours, and off any
   * label it did not already cover. The word is the one the light is tied to.
   */
  checkLit(s: Film["shots"][number], i: number) {
    const fit = s.el.querySelector<HTMLElement>(".film-fit");
    if (!fit || !s.geo) return;
    const end = Math.min(s.t1, this.duration);
    const beats = this.timing.shots[i] ?? [];
    const flagged = new Set<string>();
    for (const e of s.list) {
      if (e.a.do !== "highlight") continue;
      const t = highlightHeld(e.t0, e.highlightEnd ?? e.beatEnd);
      if (t < s.t0 - 0.05 || t > end + 0.05) continue;
      s.geo.draw(t);
      const beat = beats.find((b) => e.t0 >= b.start - 1e-3 && e.t0 <= b.end + 1e-3);
      const word = ("at" in e.a && e.a.at) || beat?.words.find((w) => Math.abs(w.start - e.t0) < 0.05)?.text || "highlight";
      // The lit part's own box, stroke included, against what is actually painted.
      // Ink a clip throws away is not in the painted box, so the painted box cannot answer this.
      if (litCutOff(fit)) {
        const key = `clip:${word}`;
        if (!flagged.has(key)) {
          flagged.add(key);
          this.issues.push(`Shot ${i + 1}: highlighting "${word}" is cut off.`);
        }
      }
      const grown = litFaults(fit);
      if (!grown.length) continue;
      // A counter already sits on its frame before the light. Report a cover or a touch only when the growth causes it.
      const groups = [...growGroups(fit).values()].filter((members) => members.some((el) => el.dataset.hot === "1" && Number(el.dataset.em0 || 0) > 0.35));
      const saved = groups.map((members) => members.map((el) => Number(el.dataset.factor || 1)));
      for (const members of groups) for (const el of members) setFactor(el, 0);
      const atRest = new Set(litFaults(fit));
      groups.forEach((members, gi) => members.forEach((el, j) => setFactor(el, saved[gi]![j]!)));
      const faults = grown.filter((fault) => fault === "card" || !atRest.has(fault));
      for (const fault of faults) {
        const key = `${fault}:${word}`;
        if (flagged.has(key)) continue;
        flagged.add(key);
        const what = fault === "card" ? "leaves the card" : fault === "label" ? "touches a label" : "covers a neighbour";
        this.issues.push(`Shot ${i + 1}: highlighting "${word}" ${what}.`);
      }
    }
  }
  /**
   * A picture fills its card: at a few moments of the shot, what is drawn must
   * span most of the card's width or height, and grid cells must be big enough
   * to read. A graph's axes fill the view by themselves.
   */
  checkSize(s: Film["shots"][number], i: number) {
    const geo = s.geo!;
    const card = s.el.querySelector(".film-figure")!.getBoundingClientRect();
    const end = Math.min(s.t1, this.duration) - 0.05;
    const times = [0.4, 0.7, 1].map((f) => s.t0 + (end - s.t0) * f);
    let best = 0;
    const small = new Set<string>(), unread = new Set<string>();
    for (const t of times) {
      geo.draw(t);
      const { s: k } = geo.px(t);
      for (const g of geo.grids()) {
        if (geo.opacity(g, t).o < 0.5) continue;
        const [cw, ch] = cellSize(g).map((v) => v * k);
        const most = (cell: [number, number]) => { const m = largestGrid(geo.box, cell); return `${m.cols} columns by ${m.rows} rows`; };
        if (Math.max(cw!, ch!) < MIN_CELL[0] || Math.min(cw!, ch!) < MIN_CELL[1])
          small.add(`grid ${g.id} has cells ${Math.round(cw!)} by ${Math.round(ch!)} px (this card holds at most ${most(MIN_CELL)} of cells ${MIN_CELL.join(" by ")} px)`);
        // what a cell says must be read on a phone: the type as the card finally shows it
        const v = geo.parts.find((e) => e.p.id === g.id)?.cells, px = (v?.px ?? 0) * (s.pose?.s ?? 1);
        if (v && px > 0 && px < MIN_CELL_TYPE - 0.5) {
          const need = [v.wide, v.tall].map((x) => Math.ceil((x / v.px) * MIN_CELL_TYPE + 2 * cellPad(MIN_CELL_TYPE))) as [number, number];
          unread.add(`the text in grid ${g.id} is ${Math.round(px)} px type in cells ${Math.round(cw!)} by ${Math.round(ch!)} px, too small to read. Its longest text needs cells of ${need.join(" by ")} px: at most ${most(need)} on this card. Use fewer or wider cells, shorter text, or a tighter view.`);
        }
      }
      if (geo.geo.parts.some((p) => "axes" in p && p.axes === true)) { best = 1; continue; }
      let l = Infinity, top = Infinity, r = -Infinity, b = -Infinity;
      for (const e of geo.parts) {
        if (geo.opacity(e.p, t).o < 0.05) continue;
        for (const el of [e.el, e.html, ...(e.extra ?? []), ...(e.blocks || e.table || e.mosaic || e.bar || e.tape || e.solid || e.matrix || e.net || e.cards || e.sets ? (e.extraHtml ?? []) : [])]) {
          if (!el || (el as HTMLElement).style.display === "none" || Number((el as HTMLElement).style.opacity || 1) < 0.05) continue;
          const q = el.getBoundingClientRect();
          if (!q.width && !q.height) continue;
          l = Math.min(l, q.left); top = Math.min(top, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
        }
      }
      if (r > l) best = Math.max(best, Math.max((r - l) / card.width, (b - top) / card.height));
    }
    best = Math.max(best, s.fill);
    if (best > 0 && best < 0.65)
      this.issues.push(`Shot ${i + 1}: the picture fills only ${Math.round(best * 100)}% of its card. Tighten geo.view around the parts, or make them bigger, so the picture is easy to see.`);
    for (const m of small) this.issues.push(`Shot ${i + 1}: ${m}, too small to see. Use fewer, bigger cells (a taller bar, a larger size) or a tighter view.`);
    for (const m of unread) this.issues.push(`Shot ${i + 1}: ${m}`);
    // every moment a beat ends: a cell's text must fit its cell
    for (const b of this.timing.shots[i] ?? []) geo.draw(Math.min(b.end + 0.5, end));
    for (const m of geo.tableIssues) this.issues.push(`Shot ${i + 1}: ${m}`);
    if (geo.matrixView) {
      const frame = geo.matrixFrame(end, geo.px(end).map, geo.px(end).s), px = MATRIX_EM * frame.u * (s.pose?.s ?? 1);
      if (px < MIN_CELL_TYPE) this.issues.push(`Shot ${i + 1}: the matrices' entries are ${Math.round(px)} px type, too small to read. Give a larger "size", use fewer matrices or shorter names, put some on another "line", or give the work its own shot.`);
      for (const m of geo.matrixView.misfits(frame)) this.issues.push(`Shot ${i + 1}: ${m}`);
    }
  }
  /**
   * The screen must never be empty while the voice speaks, and must not sit
   * still through a long stretch of speech.
   */
  checkScreen() {
    const said = (si: number, t: number) => this.timing.shots[si]!.find((b) => t >= b.start && t <= b.end);
    this.shots.forEach((s, si) => {
      const beats = this.timing.shots[si]!;
      for (const b of beats) {
        let empty = 0;
        for (let t = b.start; t <= b.end; t += 0.25) {
          const on = s.hasFig || this.board.showing(t);
          empty = on ? 0 : empty + 0.25;
          if (empty >= 1.25) {
            this.issues.push(`Shot ${si + 1}: the screen is empty while the voice says "${b.words.map((w) => w.text).join(" ").slice(0, 70)}". Show the problem, a figure or a line of work as it starts.`);
            break;
          }
        }
      }
      // long stretches where nothing on screen changes
      const changes = [s.t0, ...s.list.flatMap((e) => [e.t0, ...Object.values(e.words ?? {})])].sort((a, b) => a - b);
      const end = Math.min(s.t1, this.duration);
      changes.push(end);
      for (let k = 0; k < changes.length - 1; k++) {
        const a = changes[k]!, b = changes[k + 1]!;
        let talk = 0;
        for (let t = a; t < b; t += 0.25) if (said(si, t)) talk += 0.25;
        if (talk > this.still) {
          const w = beats.find((x) => x.end > a + 0.5) ?? beats[0]!;
          this.issues.push(`Shot ${si + 1}: nothing changes on screen for ${talk.toFixed(0)} s of speech, from "${w.words.map((x) => x.text).join(" ").slice(0, 60)}". Write a step, show a part, or highlight what is being said.`);
        }
      }
    });
  }
  /** Frames where nothing moves are copies; only these need rendering. */
  moving(): [number, number][] {
    const out: [number, number][] = [[0, 0.75], ...this.board.moving()];
    for (const s of this.shots) {
      out.push([s.t0 - 0.05, s.t0 + 0.75]);
      for (const e of s.list) {
        out.push([e.t0 - 0.02, e.t0 + e.dur + 0.02]);
        if (e.a.do === "highlight") out.push([(e.highlightEnd ?? e.beatEnd) + 0.02, (e.highlightEnd ?? e.beatEnd) + 0.34]);
        for (const end of e.sceneEnds ?? []) if (end !== undefined) out.push([end - 0.02, end + e.dur + 0.02]);
      }
      // each thing's arrival, flight, leaving and light
      if (s.geo?.thingsModel) out.push(...s.geo.thingsModel.ranges());
    }
    out.push([this.duration - 0.05, this.duration + 0.1]);
    // a light held for its shot has no release of its own
    return out.filter(([a]) => Number.isFinite(a));
  }
  /** How present shot i is at t. */
  private shotOpacity(i: number, t: number) {
    const s = this.shots[i]!;
    // The film, and each shot, eases in. Nothing is fully present on the first frame.
    const inn = i === 0 ? ease(t / 0.7) : s.dip ? ease((t - s.t0 - 0.28) / 0.45) : ease((t - s.t0) / DISSOLVE_IN);
    // the last shot never fades: the film ends on its summary, held
    const out = s.t1 === Infinity ? 1 : 1 - ease((t - s.t1) / FADE_OUT);
    return inn * out;
  }
  /**
   * One step of making a lazy film ready to show `t`: building it, then
   * fitting the shots `seek(t)` would fit. Small enough to run between
   * frames; false once `seek(t)` has nothing left to do but draw.
   */
  prepare(t: number): boolean {
    if (this.building) {
      const building = this.building;
      this.measure(() => {
        if (building.next().done) this.building = undefined;
      });
      return true;
    }
    if (!this.lazy) return false;
    const next = this.shown(t).map((i) => this.shots[i]!).find((s) => !s.locked);
    if (!next) return false;
    this.measure(() => {
      (next.locking ??= this.fitSteps(next)).next();
    });
    return true;
  }
  /** The shots on screen at t, each after the shot it glides from. */
  private shown(t: number) {
    const out: number[] = [];
    this.shots.forEach((_, i) => {
      if (this.shotOpacity(i, t) <= 0.002) return;
      if (i > 0) out.push(i - 1);
      out.push(i);
    });
    return out;
  }
  seek(t: number) {
    // A film still being built is finished first.
    const building = this.building;
    if (building) this.measure(() => { while (!building.next().done); });
    this.building = undefined;
    // A lazy film fits every shot on screen at t, and the shot each glides from, before drawing any.
    if (this.lazy) for (const i of this.shown(t)) this.ensureFit(i);
    this.shots.forEach((s, i) => {
      const o = this.shotOpacity(i, t);
      const on = o > 0.002;
      // A shot being fitted stays transparent until its fitting is done.
      if (!on && s.locking) return;
      s.el.style.visibility = on ? "visible" : "hidden";
      if (!on) return;
      s.el.style.opacity = String(o);
      s.geo?.draw(t);
      s.extern?.(t);
      const fit = s.el.querySelector<HTMLElement>(".film-fit");
      const pose = this.poseAt(i, t);
      if (fit && pose) applyPose(fit, pose);
    });
    this.board.draw(t, ease(t / 0.7));
    if (this.flights.length) this.drawArrivals(t);
  }
}
