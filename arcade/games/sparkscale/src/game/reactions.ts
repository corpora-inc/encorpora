// How a dragon takes a splash. Sixteen ways, dealt so that all are seen before
// one comes again; and the first splash a dragon gets, it answers in the way
// of its own kind. Pip is glad in the same ways, and clean dragons have a
// dozen ways to take off.

import { Bag, stream } from "../../../../parts/rng/index.ts"

export const REACTIONS = ["wriggle", "sneeze", "shake", "duck", "giggle", "splashback", "spin", "hiccup", "puff", "flap", "hop", "suds", "shiver", "yawn", "sway", "somersault"] as const
export type Reaction = (typeof REACTIONS)[number]

/** Each kind's own way, by species id. */
export const MANNERS: Readonly<Record<string, Reaction>> = {
  ember: "puff",
  moss: "shake",
  sand: "sneeze",
  coral: "splashback",
  frost: "shiver",
  storm: "flap",
  night: "yawn",
  bloom: "sway",
  cloud: "suds",
  star: "somersault",
  lava: "puff",
  jade: "sway",
  aurora: "spin",
  sunbeam: "giggle",
  shadow: "duck",
  opal: "spin",
  golden: "hop",
  granny: "sneeze",
  snowball: "somersault",
  moon: "yawn",
  prince: "giggle",
  crystal: "shiver",
  rainbow: "flap",
  thunder: "shake",
  bog: "duck",
  puddle: "splashback",
  snowpuff: "suds",
  icicle: "shiver",
  comet: "hop",
  nebula: "hiccup",
}

/** Seconds one lasts. */
export const REACTION_SECONDS = 1

export type ReactionPose = {
  /** Moved, in dragon heights: along, and up (negative). */
  dx: number
  dy: number
  /** Turned, radians. */
  turn: number
  squash: number
  /** Whether it faces the other way. */
  back: boolean
  flap: number
  mood: "calm" | "happy" | "wow" | "sleep"
  /** Suds heaped on its head, 0 to 1. */
  suds: number
}

const REST: ReactionPose = { dx: 0, dy: 0, turn: 0, squash: 1, back: false, flap: 0, mood: "happy", suds: 0 }
const { sin, abs, PI } = Math

/** The pose `k` of the way through (0 as the splash lands, 1 at rest again). */
export function reactionPose(what: Reaction, k: number): ReactionPose {
  const fade = 1 - k
  const arch = sin(k * PI)
  switch (what) {
    case "wriggle":
      return { ...REST, squash: 1 + sin(k * 26) * fade * 0.16 }
    case "sneeze":
      // Back, back, and then all at once.
      return k < 0.35 ? { ...REST, turn: -k * 0.8, squash: 1 + k * 0.3, mood: "sleep" } : { ...REST, turn: 0.32 * fade, dx: -0.12 * fade, squash: 1 - 0.2 * fade, mood: "wow" }
    case "shake":
      return { ...REST, turn: sin(k * 44) * 0.2 * fade, mood: "sleep" }
    case "duck":
      return { ...REST, squash: 1 - 0.62 * arch, mood: k < 0.6 ? "sleep" : "wow" }
    case "giggle":
      return { ...REST, dy: -abs(sin(k * PI * 4)) * 0.1 * fade, turn: sin(k * 20) * 0.06 }
    case "splashback":
      return { ...REST, turn: k < 0.3 ? k * 0.9 : 0.27 - (k - 0.3) * 0.38, dx: arch * 0.1, squash: 1 - arch * 0.12, mood: "wow" }
    case "spin":
      return { ...REST, back: sin(k * PI * 5) < 0, dy: -arch * 0.06 }
    case "hiccup":
      return { ...REST, dy: k < 0.25 ? -sin(k * 4 * PI) * 0.18 : 0, squash: k < 0.25 ? 1.12 : 1, mood: "wow" }
    case "puff":
      return { ...REST, squash: 1 + arch * 0.2, turn: -arch * 0.12, mood: "calm" }
    case "flap":
      return { ...REST, dy: -arch * 0.22, flap: 1, mood: "wow" }
    case "hop":
      return { ...REST, dy: -abs(sin(k * PI * 2)) * 0.26, squash: 1 + abs(sin(k * PI * 2)) * 0.08 }
    case "suds":
      return { ...REST, suds: Math.min(1, fade * 3), turn: sin(k * 6) * 0.05, mood: "calm" }
    case "shiver":
      return { ...REST, dx: sin(k * 80) * 0.035 * fade, squash: 0.95, mood: "sleep" }
    case "yawn":
      return k < 0.7 ? { ...REST, squash: 1 + arch * 0.12, turn: -arch * 0.2, mood: "wow" } : { ...REST, mood: "sleep" }
    case "sway":
      return { ...REST, turn: sin(k * PI * 3) * 0.24 * fade, dx: sin(k * PI * 3) * 0.08 * fade }
    case "somersault":
      return { ...REST, dy: -arch * 0.4, turn: -k * PI * 2, flap: 0.6, mood: "wow" }
  }
}

/** A dozen ways a clean dragon takes off. */
export const EXITS = ["straight", "loop", "swoop", "spin", "bounce", "zigzag", "backwards", "corkscrew", "low", "rocket", "wave", "somersault"] as const
export type Exit = (typeof EXITS)[number]

/** What a tap makes of the water where there is no dragon under it. */
export const SPLASHES = ["crown", "bubbles", "arc", "rings", "fountain", "patter"] as const
export type Splash = (typeof SPLASHES)[number]

/** Deals from a list: all are dealt before one comes again, never the same twice running, and one can be asked for out of turn. */
export class Deal<T> {
  private readonly bag: Bag<T>
  private last: T | null = null

  constructor(all: readonly T[], seed: number, name: string) {
    this.bag = new Bag(all, stream(seed, name))
  }

  next(): T {
    let it = this.bag.draw()
    // One asked for just before may be next in the bag.
    if (it === this.last) it = this.bag.draw()
    this.last = it
    return it
  }

  /** This one now; or the next in turn, if it would be the same twice running. */
  take(it: T): T {
    if (it === this.last) return this.next()
    this.last = it
    return it
  }
}
