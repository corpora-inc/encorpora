// What happens most often, in many forms: how a creature comes up, how it goes
// home, how a pad sinks and how a finished line answers. Pure: where a thing
// is and how it lies at a moment. The drawing is app.ts's.

import { Vary } from "../../../../parts/audio/index.ts"
import { type Plan, planOf } from "../core/grow.ts"
import type { Picture } from "../core/pictures.ts"
import { readWild } from "../core/wild.ts"

/** Moved by x, y; turned; stretched; seen through. */
export type Pose = { readonly x: number; readonly y: number; readonly turn: number; readonly wide: number; readonly tall: number; readonly alpha: number }
const REST: Pose = { x: 0, y: 0, turn: 0, wide: 1, tall: 1, alpha: 1 }
const pose = (p: Partial<Pose>): Pose => ({ ...REST, ...p })
const TAU = Math.PI * 2
const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** 0 to 1 between two moments of k. */
const part = (k: number, from: number, to: number) => Math.max(0, Math.min(1, (k - from) / (to - from)))
const soft = (k: number) => k * k * (3 - 2 * k)

/** The room it has: `off`, how far until it is out of sight the way it goes; `up` and `down` the same; `size`, its width. */
export type Room = { readonly way: 1 | -1; readonly off: number; readonly up: number; readonly down: number; readonly size: number }

// ─── Coming up ───────────────────────────────────────────────────────────────

/** `k` from 0, under the pads, to 1, awake. */
export const ENTRANCES = {
  swell: (k) => pose({ alpha: k, wide: 1 + Math.sin(k * Math.PI) * 0.08, tall: 1 + Math.sin(k * Math.PI) * 0.08 }),
  pop: (k) => {
    const s = 0.5 + 0.5 * soft(k) + Math.sin(k * Math.PI) * 0.22
    return pose({ alpha: Math.min(1, k * 2.4), wide: s, tall: s })
  },
  surface: (k, { size }) => pose({ alpha: Math.min(1, k * 1.6), y: (1 - soft(k)) * size * 0.24 - Math.sin(k * Math.PI) * size * 0.07 }),
  unfold: (k) => pose({ alpha: Math.min(1, k * 2), wide: 0.12 + 0.88 * soft(k) + Math.sin(k * Math.PI) * 0.12, tall: 1.12 - 0.12 * k }),
  shiver: (k, { size }) => pose({ alpha: Math.min(1, k * 1.5), x: Math.sin(k * 34) * (1 - k) * size * 0.045, turn: Math.sin(k * 27) * (1 - k) * 0.07 }),
} as const satisfies Record<string, (k: number, room: Room) => Pose>
export type Entrance = keyof typeof ENTRANCES

// ─── Going home ──────────────────────────────────────────────────────────────

/** `k` from 0, at rest, to 1, out of sight. */
export const EXITS = {
  /** Off, the way it looks. */
  glide: (k, { way, off, size }) => pose({ x: way * off * k * k, y: -Math.sin(k * 3) * size * 0.16 }),
  /** Three leaps, each longer. */
  hop: (k, { way, off, size }) => {
    const at = k * 3
    const leap = at % 1
    const land = Math.max(0, 1 - leap * 6) * (at > 0.2 ? 1 : 0)
    return pose({ x: way * off * (Math.floor(at) + soft(leap)) * (0.2 + k * 0.8) * 0.334, y: -Math.sin(leap * Math.PI) * size * 0.42, wide: 1 + land * 0.2, tall: 1 - land * 0.22, turn: way * (leap - 0.5) * 0.2 })
  },
  /** Sideways, against the way it looks, in quick steps. */
  sidle: (k, { way, off, size }) => pose({ x: -way * off * k ** 1.6, y: -Math.abs(Math.sin(k * 22)) * size * 0.06, turn: Math.sin(k * 22) * 0.09 }),
  /** Round and up, smaller and smaller. */
  spiral: (k, { up, size }) => pose({ x: Math.sin(k * TAU * 1.75) * size * 0.5 * Math.sin(k * Math.PI), y: -up * k ** 1.7, wide: 1 - k * 0.45, tall: 1 - k * 0.45, turn: Math.sin(k * TAU * 1.75) * 0.24 }),
  /** Down until only its top shows, a last look, and under. */
  sink: (k, { size }) => pose({ y: size * (0.3 * soft(part(k, 0, 0.4)) + 0.5 * soft(part(k, 0.68, 1))), tall: 1 - 0.16 * part(k, 0, 0.4), alpha: 1 - part(k, 0.72, 1) }),
  /** Along the water, bobbing, with rings behind it. */
  paddle: (k, { way, off, size }) => pose({ x: way * off * k ** 1.3, y: Math.sin(k * 15) * size * 0.045, turn: Math.sin(k * 15 + 1) * 0.07 }),
  /** It draws back, and is gone. */
  dart: (k, { way, off, size }) => {
    const back = Math.sin(Math.min(1, k / 0.5) * Math.PI) * size * 0.2
    const go = part(k, 0.42, 1)
    return pose({ x: way * (off * go * go - back), wide: 1 + go * 0.24 - Math.sin(Math.min(1, k / 0.45) * Math.PI) * 0.14, tall: 1 - go * 0.16 })
  },
  /** Once round for joy, then off. */
  loop: (k, { way, off, size }) => {
    const round = soft(part(k, 0, 0.62)) * TAU
    return pose({ x: way * (Math.sin(round) * size * 0.32 + off * part(k, 0.5, 1) ** 2), y: -(1 - Math.cos(round)) * size * 0.24, turn: -way * round })
  },
  /** Here, there, and up out of sight. */
  zigzag: (k, { way, off, up }) => {
    const stops = [[0, 0], [0.3, 0.16], [-0.16, 0.38], [0.5, 0.6], [0.3, 1.05]] as const
    const at = Math.min(3.999, k * 4)
    const [a, b] = [stops[Math.floor(at)] as readonly [number, number], stops[Math.floor(at) + 1] as readonly [number, number]]
    const go = soft(Math.min(1, (at % 1) * 1.35))
    return pose({ x: way * mix(a[0], b[0], go) * off * 0.6, y: -mix(a[1], b[1], go) * up, turn: way * (b[0] - a[0]) * 0.42 * Math.sin(go * Math.PI) })
  },
  /** Up a little, over, and nose first. */
  dive: (k, { way, down, size }) => {
    const over = soft(part(k, 0.12, 0.5))
    return pose({ x: way * k * size * 0.5, y: -Math.sin(Math.min(1, k * 2.4) * Math.PI) * size * 0.26 + down * part(k, 0.4, 1) ** 2, turn: way * over * 1.35 })
  },
  /** Backwards, a flick of the tail at a time. */
  flick: (k, { way, off, size }) => {
    const at = k * 4
    const go = 1 - (1 - (at % 1)) ** 3
    return pose({ x: (-way * off * (Math.floor(at) + go)) / 4, y: -Math.sin(go * Math.PI) * size * 0.1, wide: 1 - Math.sin(go * Math.PI) * 0.16, tall: 1 + Math.sin(go * Math.PI) * 0.1 })
  },
  /** Up in pulses: it draws in, and shoots. */
  pulse: (k, { up, size }) => {
    const at = k * 4
    const beat = at % 1
    const go = beat < 0.35 ? 0 : soft((beat - 0.35) / 0.65)
    return pose({ x: Math.sin(k * 5) * size * 0.1, y: (-up * (Math.floor(at) + go)) / 4, wide: 1 - Math.sin(beat * TAU) * 0.13, tall: 1 + Math.sin(beat * TAU) * 0.13 })
  },
  /** Spinning, away into the deep. */
  twirl: (k, { size }) => pose({ y: -Math.sin(k * Math.PI) * size * 0.3, turn: k * k * TAU * 2, wide: 1 - 0.9 * k * k, tall: 1 - 0.9 * k * k, alpha: 1 - part(k, 0.86, 1) }),
  /** Head over heels. */
  roll: (k, { way, off, size }) => pose({ x: way * off * k ** 1.5, y: Math.abs(Math.sin(k * 9)) * -size * 0.05, turn: way * k ** 1.5 * (off / size) * 2 }),
  /** Long and short, long and short. */
  creep: (k, { way, off }) => {
    const beat = Math.sin(k * TAU * 4)
    return pose({ x: way * off * (k ** 1.35 + beat * 0.015 * Math.sin(k * Math.PI)), wide: 1 + beat * 0.13, tall: 1 - beat * 0.09 })
  },
} as const satisfies Record<string, (k: number, room: Room) => Pose>
export type Exit = keyof typeof EXITS

const BY_PLAN: Readonly<Record<Plan, readonly Exit[]>> = {
  long: ["dart", "loop", "glide", "dive"],
  winged: ["spiral", "zigzag", "twirl"],
  shelled: ["sink", "creep", "roll"],
  legged: ["sidle", "flick", "hop"],
  tailed: ["glide", "creep", "dive"],
  belled: ["pulse", "twirl", "sink"],
  necked: ["paddle", "dive", "zigzag"],
  eared: ["hop", "roll", "sink"],
}
const OF: Readonly<Record<string, Plan>> = {
  minnow: "long", koi: "long", stickle: "long", catfish: "long", carp: "long", pike: "long", tigerkoi: "long", dragonkoi: "long",
  dragonfly: "winged", moth: "winged", darter: "winged", luna: "winged", emperor: "winged", firefly: "winged", bee: "winged", mantis: "winged",
  snail: "shelled", turtle: "shelled", clam: "shelled", pondturtle: "shelled", ramshorn: "shelled", oldturtle: "shelled", terrapin: "shelled",
  crab: "legged", beetle: "legged", shrimp: "legged", crayfish: "legged", kingcrab: "legged", ladybird: "legged",
  tadpole: "tailed", newt: "tailed", axolotl: "tailed", salamander: "tailed", vole: "tailed", otter: "tailed", beaver: "tailed",
  spark: "belled", shell: "belled", jelly: "belled",
  swan: "necked", duckling: "necked", duck: "necked", grebe: "necked", heron: "necked", mandarin: "necked", kingfisher: "necked", crested: "necked", harlequin: "necked",
  frog: "eared", treefrog: "eared", toad: "eared", paintedfrog: "eared",
}
/** How it is made, and so how it moves. */
export const mannerOf = (p: Picture): Plan => {
  const wild = readWild(p.id)
  return OF[p.id] ?? (wild?.grown ? planOf(wild.seed) : "eared")
}

/** The next ones: each belongs to its creature, and none is what the child has just seen. */
export class Manners {
  private lately: string[] = []
  private readonly sinks: Vary
  private readonly lines: Vary
  private readonly random: () => number
  constructor(random: () => number = Math.random) {
    this.random = random
    this.sinks = new Vary(random)
    this.lines = new Vary(random)
  }
  private pick<T extends string>(list: readonly T[]): T {
    const fresh = list.filter((x) => !this.lately.includes(x))
    const pool = fresh.length > 0 ? fresh : [...list].sort((a, b) => this.lately.indexOf(a) - this.lately.indexOf(b)).slice(0, 1)
    const one = pool[Math.floor(this.random() * pool.length)] as T
    this.lately = [...this.lately.filter((x) => x !== one), one].slice(-6)
    return one
  }
  reveal(p: Picture): { readonly entrance: Entrance; readonly exit: Exit } {
    return { entrance: this.pick(Object.keys(ENTRANCES) as Entrance[]), exit: this.pick(BY_PLAN[mannerOf(p)]) }
  }
  sink(): number {
    return this.sinks.of(SINKS.length)
  }
  line(): (typeof LINES)[number] {
    return LINES[this.lines.of(LINES.length)] as (typeof LINES)[number]
  }
}

// ─── A pad that sinks ────────────────────────────────────────────────────────

/** `k` from 0, on the water, to 1, gone. In squares. */
export const SINKS: readonly ((k: number) => Pose)[] = [
  // Rocks, and goes under.
  (k) => pose({ y: k * 0.16, turn: Math.sin(k * 12) * 0.35, wide: 1 - k * 0.65, tall: 1 - k * 0.65 }),
  // Tips up on its edge.
  (k) => pose({ x: k * 0.12, y: k * 0.2, turn: k * 0.8, wide: 1 - k * 0.3, tall: Math.max(0.06, 1 - k * 1.05) }),
  // Round and round and down.
  (k) => pose({ turn: k * k * 7, wide: 1 - k * 0.85, tall: 1 - k * 0.85 }),
  // Up once, as if it might stay.
  (k) => pose({ y: -Math.sin(Math.min(1, k * 2) * Math.PI) * 0.16 + part(k, 0.5, 1) * 0.2, wide: 1 - part(k, 0.45, 1) * 0.7, tall: 1 - part(k, 0.45, 1) * 0.7 }),
  // Slides from side to side like a leaf.
  (k) => pose({ x: Math.sin(k * 9) * 0.15 * (1 - k * 0.4), y: k * 0.22, turn: Math.cos(k * 9) * 0.3, wide: 1 - k * 0.55, tall: 1 - k * 0.55 }),
  // Folds.
  (k) => pose({ y: k * 0.1, wide: Math.max(0.05, 1 - k * 1.05), tall: 1 - k * 0.25, turn: k * 0.25 }),
]

// ─── A line that is finished ─────────────────────────────────────────────────

/** A light that fades; one that runs along it; its pads that bow one after another; sparks from both its ends; drops along it. */
export const LINES = ["glow", "runner", "bow", "ends", "rain"] as const
export type LineForm = (typeof LINES)[number]
