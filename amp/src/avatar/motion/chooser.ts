/**
 * Choosing a reaction (docs/avatar.md, "Motion"): never the one just played
 * and none of the last several; weighted by the slot that changed, the
 * item's rarity and whether it was a try-on, wearing something owned or a
 * purchase. A seed replays any choice exactly. Pure.
 */
import type { Rarity } from "../../rewards/catalog";
import { env, ramp, random, weighted } from "./curves";
import { expressionNames, type Expression } from "./faces";
import {
  Draw,
  flourishById,
  flourishes,
  gestureById,
  gestures,
  slotFocus,
  type Accent,
  type Flourish,
  type Gesture,
  type Knobs,
  type Pool,
} from "./library";
import type { AccentKind, AnchorName, Cue, Focus, Frame, Side, SoundCue } from "./types";

/** How many recent gestures a choice avoids. */
export const AVOID_RECENT = 6;

export const rarityEnergy: Readonly<Record<Rarity, number>> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
};

/** 0 (a common try-on) to 5 (a legendary purchase). A purchase is a step
 * bigger than a try-on or wearing what is owned. */
export function energyOf(cue: Cue): number {
  switch (cue.kind) {
    case "idle":
      return 0;
    case "tap":
      return 1;
    case "spin":
      return 2;
    default: {
      const base = rarityEnergy[cue.rarity ?? "common"];
      return Math.min(5, base + (cue.kind === "buy" ? 1 : 0));
    }
  }
}

export type Reaction = {
  readonly cue: Cue;
  readonly seed: number;
  readonly energy: number;
  readonly gesture: Gesture;
  readonly flourish: Flourish;
  readonly face: Expression;
  readonly accents: readonly Accent[];
  readonly focus: Focus;
  /** Radians the camera swings round while it plays. */
  readonly orbit: number;
  /** 0..1: how far the camera pushes in. */
  readonly push: number;
  readonly side: Side;
  readonly v: number;
  /** Seconds from the start. */
  readonly gestureAt: number;
  readonly flourishAt: number;
  readonly dur: number;
  /** Reduced motion: the face only. */
  readonly calm: boolean;
};

export type ChooseOptions = {
  /** Gesture ids played before, oldest first. */
  history: readonly string[];
  /** Flourish ids played before, oldest first. */
  flourishes?: readonly string[];
  reduced?: boolean;
  /** A companion is worn. */
  friend?: boolean;
  /** Seconds into the visit (idle moments wait for their time). */
  visit?: number;
  /** Something was put on recently (an idle glance at it). */
  recent?: boolean;
};

const kindFaces: Record<Cue["kind"], readonly Expression[]> = {
  try: ["curious", "delight", "wow", "proud"],
  wear: ["proud", "delight", "cool", "smug"],
  buy: ["beam", "delight", "love", "wow"],
  tap: ["giggle", "beam", "delight"],
  spin: ["tongue", "beam"],
  idle: ["calm"],
};

/** The gestures a cue can draw from, and how much each is wanted. */
function candidates(cue: Cue, energy: number, options: ChooseOptions) {
  const pools: Pool[] =
    cue.kind === "tap" || cue.kind === "spin" || cue.kind === "idle" ? [cue.kind] : cue.slot ? [cue.slot, "any"] : ["any"];
  const fits = (g: Gesture) => {
    if (!g.pools.some((p) => pools.includes(p))) return false;
    if (g.shapes && (!cue.shape || !g.shapes.includes(cue.shape))) return false;
    if (g.needs === "friend" && !options.friend) return false;
    if (g.needs === "recent" && !options.recent) return false;
    if (g.after && (options.visit ?? 0) < g.after) return false;
    return true;
  };
  const all = gestures.filter(fits);
  const inRange = all.filter((g) => energy >= g.energy[0] && energy <= g.energy[1]);
  const pool = inRange.length ? inRange : all;
  const weight = (g: Gesture) => {
    let w = g.weight ?? 1;
    // What changed matters most: a slot's own gestures far outweigh
    // "anything new".
    if (cue.slot && g.pools.includes(cue.slot)) w *= g.shapes ? 10 : 7;
    // A tap on the head favours face play; on the feet, moving about.
    if (cue.kind === "tap" && cue.zone === "head" && /boop|peekaboo|giggle/.test(g.id)) w *= 2.5;
    if (cue.kind === "tap" && cue.zone === "feet" && /spin|dance|startle|ticklish/.test(g.id)) w *= 2.5;
    // Higher energy prefers gestures made for it.
    if (energy >= 3 && g.energy[0] >= 1) w *= 1.6;
    if (energy <= 1 && g.energy[1] <= 3) w *= 1.3;
    return w;
  };
  return { pool, weight };
}

function pickFlourish(energy: number, cue: Cue, r: () => number, history: readonly string[]): Flourish {
  if (cue.kind === "idle") return flourishById.get("none")!;
  if (cue.kind === "buy" && energy >= 5) return flourishById.get("show")!;
  const options = flourishes.filter((f) => f.from <= energy && f.id !== "show");
  const last = history.at(-1);
  const weight = (f: Flourish) => {
    if (f.id === last && f.id !== "none") return 0;
    // Each energy has its favourites: a nod for a common try-on, a show
    // for a legendary purchase.
    const centre = f.id === "none" ? 0 : f.from;
    const near = Math.max(0.15, 1 - Math.abs(energy - 1 - centre) * 0.35);
    return (f.id === "none" ? (energy <= 1 ? 2 : 0.3) : 1) * near;
  };
  return weighted(options, weight, r()) ?? flourishById.get("none")!;
}

function pickAccents(energy: number, cue: Cue, r: () => number): Accent[] {
  if (cue.kind === "idle") return [];
  const list: Accent[] = [];
  const add = (kind: AccentKind, at: number) => list.push({ kind, at });
  if (cue.kind === "tap" || cue.kind === "spin") {
    if (r() < 0.4) add("hearts", 0.15);
    return list;
  }
  if (energy === 0) {
    if (r() < 0.5) add("puff", 0.05);
  } else if (energy === 1) add("puff", 0.05);
  else if (energy === 2) add(r() < 0.5 ? "sweep" : "puff", 0.05);
  else if (energy === 3) {
    add("sweep", 0.02);
    add("burst", 0.35);
  } else if (energy === 4) {
    add("burst", 0.1);
    add(cue.kind === "buy" ? "confetti" : "rise", 0.3);
  } else {
    add("flash", 0.0);
    add("spotlight", 0.0);
    add("burst", 0.15);
    add("confetti", 0.35);
    add("rise", 0.2);
  }
  if (cue.kind === "buy" && energy < 5 && !list.some((a) => a.kind === "confetti")) add("confetti", 0.4);
  return list;
}

/** The reaction to a cue. */
export function choose(cue: Cue, options: ChooseOptions): Reaction {
  const seed = (cue.seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
  const r = random(seed);
  const energy = energyOf(cue);
  const side: Side = r() < 0.5 ? "L" : "R";
  const v = r();
  if (options.reduced) {
    const gesture = gestureById.get("calm.smile")!;
    return {
      cue,
      seed,
      energy,
      gesture,
      flourish: flourishById.get("none")!,
      face: "calm",
      accents: [],
      focus: "full",
      orbit: 0,
      push: 0,
      side,
      v,
      gestureAt: 0,
      flourishAt: 0,
      dur: gesture.dur,
      calm: true,
    };
  }
  let gesture = cue.gesture ? gestureById.get(cue.gesture) : undefined;
  if (!gesture) {
    const { pool, weight } = candidates(cue, energy, options);
    const recent = new Set(options.history.slice(-AVOID_RECENT));
    let open = pool.filter((g) => !recent.has(g.id));
    // A small pool can't avoid six: then only the last one.
    if (!open.length) open = pool.filter((g) => g.id !== options.history.at(-1));
    if (!open.length) open = pool;
    gesture = weighted(open, weight, r()) ?? gestures[0]!;
  }
  const flourish = cue.gesture && cue.kind === "idle" ? flourishById.get("none")! : pickFlourish(energy, cue, r, options.flourishes ?? []);
  const faces = gesture.faces?.length ? gesture.faces : kindFaces[cue.kind];
  const kindLike = faces.filter((f) => kindFaces[cue.kind].includes(f));
  const face =
    (r() < 0.6 && kindLike.length ? kindLike[Math.floor(r() * kindLike.length)] : faces[Math.floor(r() * faces.length)]) ??
    expressionNames[0]!;
  const accents = pickAccents(energy, cue, r);
  // The camera frames what changed; a slot's own gesture may frame itself.
  const own = !!cue.slot && gesture.pools.includes(cue.slot) && !!gesture.focus;
  const focus = own ? gesture.focus! : cue.slot ? slotFocus(cue.slot, cue.shape) : (gesture.focus ?? "full");
  const big = energy >= 4 && cue.kind !== "tap" && cue.kind !== "idle";
  const orbit = big ? (r() < 0.5 ? -1 : 1) * (energy >= 5 ? 0.55 : 0.35) : 0;
  const push = cue.kind === "buy" ? 0.12 + 0.04 * energy : cue.kind === "idle" ? 0 : 0.04;
  let gestureAt = 0;
  let flourishAt = 0;
  if (flourish.dur > 0) {
    if (flourish.at === "lead") gestureAt = flourish.dur * 0.7;
    else flourishAt = Math.max(0.4, gesture.dur - 0.35);
  }
  const dur = Math.max(gestureAt + gesture.dur, flourishAt + flourish.dur);
  return {
    cue,
    seed,
    energy,
    gesture,
    flourish,
    face,
    accents,
    focus: cue.kind === "idle" || cue.kind === "tap" || cue.kind === "spin" ? "full" : focus,
    orbit,
    push,
    side,
    v,
    gestureAt,
    flourishAt,
    dur,
    calm: false,
  };
}

/** A name that says what a reaction is made of. */
export const reactionKey = (r: Reaction) =>
  [r.gesture.id, r.flourish.id, r.face, ...r.accents.map((a) => a.kind)].join("+");

/** Its knobs for drawing. */
export const knobsOf = (r: Reaction, friend: Side, recent: AnchorName | null): Knobs => ({
  s: r.side,
  o: r.side === "L" ? "R" : "L",
  energy: r.energy,
  v: r.v,
  friend,
  recent,
});

/**
 * A reaction `t` seconds in, written into `f`. Returns how much it holds
 * the body (for the idle under it), 0 once it's over.
 */
export function evaluate(r: Reaction, t: number, f: Frame, k: Knobs, draw = new Draw(f, k)): number {
  if (t < 0 || t > r.dur) return 0;
  draw.f = f;
  draw.k = k;
  const hold = env(t, -0.01, 0.18, r.dur - 0.32, r.dur);
  // The expression comes up fast and lets go at the end.
  draw.face(r.face, env(t, 0, 0.12, r.dur - 0.45, r.dur));
  if (r.calm) return 0;
  const gp = (t - r.gestureAt) / r.gesture.dur;
  if (gp >= 0 && gp <= 1) {
    draw.p = gp;
    r.gesture.play(draw);
  }
  if (r.flourish.dur > 0) {
    const fp = (t - r.flourishAt) / r.flourish.dur;
    if (fp >= 0 && fp <= 1) {
      draw.p = fp;
      r.flourish.play(draw);
    }
  }
  return hold * (1 - 0.3 * ramp(t, r.dur - 0.5, r.dur));
}

/** Every sound cue with its time in seconds. */
export function soundsOf(r: Reaction): [number, SoundCue][] {
  if (r.calm) return [];
  const out: [number, SoundCue][] = [];
  for (const [at, cue] of r.gesture.cues ?? []) out.push([r.gestureAt + at * r.gesture.dur, cue]);
  for (const [at, cue] of r.flourish.cues ?? []) out.push([r.flourishAt + at * r.flourish.dur, cue]);
  if (r.accents.length) out.push([0, r.energy >= 4 ? "fanfare" : "sparkle"]);
  return out.sort((a, b) => a[0] - b[0]);
}
