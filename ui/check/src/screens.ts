// A product's list of screens: a JSON file. Everything in it says where a
// screen is and how to reach its states; no rule is chosen there.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { type RuleId, SIZES } from "./rules.ts";

/** One thing done to the page, as a person would. Exactly one of the keys. */
export type Step =
  | { click: string }
  | { fill: string; text: string }
  | { press: string }
  | { wait: string }
  | { gone: string }
  | { pause: number };

export interface State {
  name: string;
  steps: Step[];
  /** Why content already on the screen is meant to move here. Without it, a shift fails. */
  moves?: string;
}

export interface Overlay {
  name: string;
  /** How to open it. The last `click` is the control focus must return to. */
  open: Step[];
  /** The dialog or sheet itself. Default: the last visible `[role=dialog]`, `dialog[open]` or `[data-ui~=sheet]`. */
  root?: string;
  /** What dims the page, when it is not a `[data-ui~=scrim]` and not outside the app's root. */
  scrim?: string;
  /** How to close it. Default: Escape. */
  close?: Step[];
  /** False for a panel that leaves the page behind in use: only its place and its turn are judged. */
  modal?: boolean;
}

export interface Excuse {
  rule: RuleId;
  /** Elements this selector matches, and what is inside them, are not judged by the rule. */
  selector: string;
  /** Why. Printed with every run. */
  why: string;
}

export interface Screen {
  name: string;
  /** Joined to the product's URL. */
  path: string;
  /** A selector that is visible once the screen can be judged. */
  ready: string;
  /** Steps after loading and before judging, such as closing a first-run notice. */
  before?: Step[];
  /** Bottom bars the page does not mark with `data-ui="bar"`. */
  bars?: string[];
  states?: State[];
  overlays?: Overlay[];
  excuse?: Excuse[];
  /** Only these sizes (`360x740`). Default: all sixteen. */
  sizes?: string[];
}

export interface Product {
  product: string;
  /** Where it runs, unless `--url` says. */
  url?: string;
  /** `localStorage` entries put in place before the page's own code runs. */
  local?: Record<string, string>;
  /** A script file, beside the list, added to every page before its own code runs. */
  init?: string;
  excuse?: Excuse[];
  screens: Screen[];
}

/** The rules an element may be excused from. A bar, an overlay and a shift are never excused here: a state says `moves`, and the rest hold everywhere. */
export const EXCUSABLE: readonly RuleId[] = ["keyboard", "touch-target", "field-text", "names", "clipping"];

const STEP_KEYS =["click", "fill", "press", "wait", "gone", "pause"] as const;

function fail(where: string, what: string): never {
  throw new Error(`${where}: ${what}`);
}

function steps(where: string, value: unknown): Step[] {
  if (!Array.isArray(value)) fail(where, "must be a list of steps");
  return value.map((step, i) => {
    const at = `${where}[${i}]`;
    if (typeof step !== "object" || step === null) fail(at, "must be an object");
    const found = STEP_KEYS.filter((key) => key in step);
    if (found.length !== 1) fail(at, `must have exactly one of ${STEP_KEYS.join(", ")}`);
    const key = found[0] as (typeof STEP_KEYS)[number];
    const arg = (step as Record<string, unknown>)[key];
    if (key === "pause" ? typeof arg !== "number" : typeof arg !== "string" || arg === "") fail(at, `${key} has the wrong kind of value`);
    if (key === "fill" && typeof (step as Record<string, unknown>)["text"] !== "string") fail(at, "fill needs text");
    return step as Step;
  });
}

function excuses(where: string, value: unknown): Excuse[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(where, "must be a list");
  return value.map((entry, i) => {
    const at = `${where}[${i}]`;
    const e = entry as Partial<Excuse>;
    if (!EXCUSABLE.includes(e.rule as RuleId)) fail(at, `rule must be one of ${EXCUSABLE.join(", ")}: the others hold everywhere`);
    if (typeof e.selector !== "string" || e.selector === "") fail(at, "needs a selector");
    if (typeof e.why !== "string" || e.why.trim().length < 8) fail(at, "needs a why that says something");
    return e as Excuse;
  });
}

function text(where: string, value: unknown): string {
  if (typeof value !== "string" || value === "") fail(where, "must be text");
  return value;
}

/** Reads and checks a list of screens. Every mistake names its place. */
export function parseProduct(source: string, file = "screens"): Product {
  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch (error) {
    fail(file, `not JSON (${(error as Error).message})`);
  }
  const p = raw as Partial<Product>;
  const product = text(`${file}: product`, p.product);
  if (!Array.isArray(p.screens) || p.screens.length === 0) fail(file, "lists no screens");
  const names = new Set<string>();
  const screens = p.screens.map((entry, i) => {
    const s = entry as Partial<Screen>;
    const name = text(`${file}: screens[${i}].name`, s.name);
    const at = `${file}: ${name}`;
    if (names.has(name)) fail(at, "is listed twice");
    names.add(name);
    const screen: Screen = { name, path: text(`${at}.path`, s.path), ready: text(`${at}.ready`, s.ready) };
    if (s.before !== undefined) screen.before = steps(`${at}.before`, s.before);
    if (s.bars !== undefined) screen.bars = (s.bars as unknown[]).map((bar, j) => text(`${at}.bars[${j}]`, bar));
    if (s.states !== undefined) {
      screen.states = (s.states as Partial<State>[]).map((state, j) => {
        const out: State = { name: text(`${at}.states[${j}].name`, state.name), steps: steps(`${at}.states[${j}].steps`, state.steps) };
        if (state.moves !== undefined) out.moves = text(`${at}.states[${j}].moves`, state.moves);
        return out;
      });
    }
    if (s.overlays !== undefined) {
      screen.overlays = (s.overlays as Partial<Overlay>[]).map((overlay, j) => {
        const where = `${at}.overlays[${j}]`;
        const out: Overlay = { name: text(`${where}.name`, overlay.name), open: steps(`${where}.open`, overlay.open) };
        if (out.open.length === 0) fail(where, "open needs a step");
        if (overlay.root !== undefined) out.root = text(`${where}.root`, overlay.root);
        if (overlay.scrim !== undefined) out.scrim = text(`${where}.scrim`, overlay.scrim);
        if (overlay.close !== undefined) out.close = steps(`${where}.close`, overlay.close);
        if (overlay.modal !== undefined) {
          if (typeof overlay.modal !== "boolean") fail(`${where}.modal`, "must be true or false");
          out.modal = overlay.modal;
        }
        return out;
      });
    }
    const excuse = excuses(`${at}.excuse`, s.excuse);
    if (excuse.length > 0) screen.excuse = excuse;
    if (s.sizes !== undefined) {
      screen.sizes = (s.sizes as unknown[]).map((size, j) => {
        const named = text(`${at}.sizes[${j}]`, size);
        if (!SIZES.some((known) => known.name === named)) fail(`${at}.sizes[${j}]`, `no size ${named}`);
        return named;
      });
    }
    return screen;
  });
  const out: Product = { product, screens };
  if (p.url !== undefined) out.url = text(`${file}: url`, p.url);
  if (p.init !== undefined) out.init = text(`${file}: init`, p.init);
  if (p.local !== undefined) {
    if (typeof p.local !== "object" || p.local === null) fail(`${file}: local`, "must be an object of text");
    for (const [key, value] of Object.entries(p.local)) if (typeof value !== "string") fail(`${file}: local.${key}`, "must be text");
    out.local = p.local;
  }
  const excuse = excuses(`${file}: excuse`, p.excuse);
  if (excuse.length > 0) out.excuse = excuse;
  return out;
}

export async function readProduct(file: string): Promise<{ product: Product; dir: string }> {
  const full = path.resolve(file);
  return { product: parseProduct(await readFile(full, "utf8"), path.basename(full)), dir: path.dirname(full) };
}
