// How each kind of dragon is built: a body plan (upright, a long wyrm, a round
// puff, tall and thin, small with great wings, low on four legs, old and
// stooped, and Pip's own), and then its horns, tail, back, eyes and snout. No
// two kinds are built alike, so a dragon is known by its shadow, with no
// colour. Lengths are parts of the dragon's height; the feet are at 0 and up
// is negative.

export type Plan = "drake" | "wyrm" | "puff" | "tall" | "bat" | "tank" | "old" | "pip"
export type Horns = "two" | "ram" | "one" | "antlers" | "swept" | "nubs" | "none"
export type Ears = "none" | "bat" | "frill" | "long" | "tuft"
export type Tail = "curl" | "long" | "club" | "fork" | "fan" | "fluff" | "none"
export type Back = "none" | "spikes" | "plates" | "sail" | "mane" | "cape"
export type Eyes = "round" | "sleepy" | "dot" | "big" | "slit" | "top"
export type Snout = "short" | "long" | "broad" | "button"

export type Shape = {
  readonly plan: Plan
  readonly horns: Horns
  readonly ears: Ears
  readonly tail: Tail
  readonly back: Back
  readonly eyes: Eyes
  readonly snout: Snout
  /** Wings, as a share of the plan's own. */
  readonly wings: number
  /** A long beard, or whiskers. */
  readonly chin?: "beard" | "whiskers"
  /** How broad and how tall for its plan: 1 and 1 when left out. */
  readonly build?: readonly [number, number]
}

type Pt = readonly [number, number]

export type Frame = {
  /** The body: its middle, and how wide and high. */
  readonly body: readonly [number, number, number, number]
  readonly belly: readonly [number, number, number, number]
  /** The head: its middle and how big round. */
  readonly head: readonly [number, number, number]
  /** Where the neck leaves the body and how thick it is, for a plan that has one. */
  readonly neck?: readonly [number, number, number]
  readonly tail: Pt
  readonly wing: readonly [number, number, number]
  readonly legs: "two" | "four" | "long" | "coil"
  /** Points down the back, from the head to the tail, for spikes, plates and manes. */
  readonly spine: readonly Pt[]
  readonly shadow: number
}

export const FRAMES: Readonly<Record<Plan, Frame>> = {
  drake: { body: [0, -0.36, 0.35, 0.33], belly: [0.1, -0.31, 0.21, 0.23], head: [0.2, -0.8, 0.29], tail: [-0.2, -0.28], wing: [-0.06, -0.58, 0.8], legs: "two", spine: [[-0.06, -0.98], [-0.13, -0.78], [-0.26, -0.6], [-0.35, -0.4]], shadow: 0.36 },
  wyrm: { body: [-0.02, -0.13, 0.46, 0.13], belly: [0.12, -0.12, 0.28, 0.07], head: [0.2, -0.86, 0.2], neck: [-0.1, -0.3, 0.2], tail: [-0.4, -0.12], wing: [-0.2, -0.58, 0.42], legs: "coil", spine: [[0.02, -1.0], [-0.17, -0.9], [-0.31, -0.7], [-0.34, -0.48]], shadow: 0.46 },
  puff: { body: [0, -0.45, 0.45, 0.42], belly: [0.12, -0.32, 0.27, 0.24], head: [0.14, -0.56, 0.27], tail: [-0.38, -0.3], wing: [-0.24, -0.56, 0.4], legs: "two", spine: [[-0.08, -0.88], [-0.26, -0.8], [-0.4, -0.62], [-0.45, -0.42]], shadow: 0.4 },
  tall: { body: [-0.08, -0.45, 0.25, 0.19], belly: [0, -0.41, 0.15, 0.13], head: [0.26, -1.02, 0.18], neck: [0.02, -0.52, 0.13], tail: [-0.26, -0.46], wing: [-0.14, -0.56, 0.95], legs: "long", spine: [[0.13, -1.14], [0.05, -0.96], [-0.03, -0.76], [-0.18, -0.62]], shadow: 0.28 },
  bat: { body: [0, -0.3, 0.2, 0.22], belly: [0.05, -0.27, 0.13, 0.15], head: [0.07, -0.67, 0.27], tail: [-0.12, -0.22], wing: [-0.06, -0.46, 1.35], legs: "two", spine: [[-0.13, -0.86], [-0.2, -0.7], [-0.17, -0.44]], shadow: 0.26 },
  tank: { body: [-0.1, -0.34, 0.46, 0.25], belly: [-0.04, -0.23, 0.34, 0.13], head: [0.42, -0.48, 0.23], tail: [-0.48, -0.3], wing: [-0.14, -0.5, 0.45], legs: "four", spine: [[0.2, -0.54], [0.02, -0.59], [-0.18, -0.58], [-0.37, -0.5]], shadow: 0.5 },
  old: { body: [-0.1, -0.4, 0.33, 0.36], belly: [0.04, -0.33, 0.19, 0.24], head: [0.3, -0.64, 0.24], tail: [-0.34, -0.2], wing: [-0.2, -0.6, 0.6], legs: "two", spine: [[0.14, -0.78], [-0.04, -0.79], [-0.24, -0.72], [-0.4, -0.52]], shadow: 0.38 },
  pip: { body: [-0.04, -0.23, 0.24, 0.22], belly: [0.03, -0.2, 0.15, 0.15], head: [0.06, -0.66, 0.37], tail: [-0.2, -0.18], wing: [-0.2, -0.36, 0.5], legs: "two", spine: [[-0.2, -0.95], [-0.32, -0.7], [-0.26, -0.34]], shadow: 0.28 },
}

const shape = (plan: Plan, horns: Horns, ears: Ears, tail: Tail, back: Back, eyes: Eyes, snout: Snout, wings = 1, chin?: "beard" | "whiskers"): Shape => ({ plan, horns, ears, tail, back, eyes, snout, wings, ...(chin ? { chin } : {}) })

/** The same, broader or taller than its plan. */
const built = (wide: number, tall: number, s: Shape): Shape => ({ ...s, build: [wide, tall] })

export const PLAIN: Shape = shape("drake", "two", "none", "curl", "none", "round", "short")
export const PIP_SHAPE: Shape = shape("pip", "nubs", "tuft", "curl", "none", "big", "button")

/** By species id. */
export const SHAPES: Readonly<Record<string, Shape>> = {
  ember: shape("drake", "two", "none", "curl", "spikes", "round", "short"),
  moss: built(1.08, 0.86, shape("tank", "antlers", "none", "club", "none", "round", "broad", 0)),
  sand: shape("tank", "none", "none", "long", "sail", "sleepy", "long", 0),
  coral: built(0.88, 1.08, shape("drake", "none", "frill", "fan", "sail", "big", "button", 0.6)),
  frost: shape("wyrm", "two", "none", "long", "spikes", "round", "long", 0),
  storm: built(1.08, 0.92, shape("tall", "swept", "none", "fork", "mane", "round", "long", 1)),
  night: built(0.94, 1.1, shape("bat", "none", "bat", "curl", "none", "sleepy", "button", 1)),
  bloom: shape("puff", "none", "long", "fan", "none", "big", "button", 0.8),
  cloud: built(1.22, 0.86, shape("puff", "ram", "none", "fluff", "mane", "round", "short", 1)),
  star: shape("bat", "one", "tuft", "long", "none", "big", "short", 0.85),
  lava: built(1, 1.34, shape("tank", "ram", "none", "club", "spikes", "slit", "broad", 0)),
  jade: built(0.94, 1.14, shape("wyrm", "antlers", "none", "fluff", "mane", "round", "long", 0, "whiskers")),
  aurora: shape("wyrm", "none", "frill", "fan", "sail", "big", "short", 1),
  sunbeam: built(1.16, 1.02, shape("drake", "none", "tuft", "fork", "mane", "round", "broad", 0.9)),
  shadow: shape("tall", "two", "bat", "long", "none", "slit", "long", 1.15),
  opal: built(0.84, 1.14, shape("tall", "one", "none", "fluff", "mane", "sleepy", "short", 0.6)),
  golden: built(1, 1.08, shape("tall", "antlers", "none", "fan", "sail", "big", "short", 0.8)),
  granny: shape("old", "ram", "none", "curl", "cape", "dot", "long", 0, "beard"),
  snowball: built(0.84, 0.76, shape("puff", "nubs", "tuft", "none", "none", "dot", "button", 0.5)),
  moon: built(0.84, 1.02, shape("wyrm", "nubs", "long", "curl", "none", "sleepy", "button", 0)),
  prince: built(0.8, 0.82, shape("pip", "none", "bat", "fork", "cape", "round", "short", 0)),
  crystal: built(1.2, 1.06, shape("tank", "one", "none", "fork", "plates", "round", "short", 0)),
  rainbow: shape("bat", "two", "frill", "fluff", "none", "big", "button", 1.25),
  thunder: built(1.14, 1.12, shape("old", "swept", "none", "club", "mane", "slit", "broad", 1.7, "beard")),
  bog: built(0.86, 0.94, shape("tank", "nubs", "none", "none", "none", "top", "broad", 0)),
  puddle: built(1.16, 0.76, shape("wyrm", "none", "frill", "fork", "none", "top", "broad", 0, "whiskers")),
  snowpuff: built(0.82, 1.1, shape("puff", "two", "bat", "curl", "none", "sleepy", "short", 0.6)),
  icicle: shape("tall", "two", "none", "club", "plates", "dot", "long", 0),
  comet: built(1.14, 0.84, shape("bat", "swept", "none", "fork", "spikes", "round", "short", 1.05)),
  nebula: built(1.12, 0.9, shape("wyrm", "ram", "none", "club", "plates", "big", "short", 1.3)),
}

/** How far a shape reaches from its feet: behind, before and up, in its own heights. For pictures that must hold all of it. */
export function reachOf(s: Shape): { back: number; front: number; up: number } {
  const F = FRAMES[s.plan]
  const [hx, hy, hr] = F.head
  const k = hr / 0.29
  const horns = { two: 0.46, ram: 0.32, one: 0.63, antlers: 0.7, swept: 0.52, nubs: 0.34, none: 0.29 }[s.horns]
  const ears = { none: 0.29, bat: 0.64, frill: 0.58, long: 0.74, tuft: 0.66 }[s.ears]
  const tail = { curl: 0.42, long: 0.64, club: 0.5, fork: 0.54, fan: 0.55, fluff: 0.44, none: 0 }[s.tail]
  const mane = s.back === "sail" ? 0.24 : s.back === "none" || s.back === "cape" ? 0 : 0.14
  const [wide, tall] = s.build ?? [1, 1]
  return {
    back: wide * Math.max(F.body[2] - F.body[0], tail - F.tail[0], F.wing[2] * s.wings * 0.46 - F.wing[0] + 0.08),
    front: wide * Math.max(F.body[0] + F.body[2], hx + (s.chin === "whiskers" ? 0.68 : s.snout === "long" ? 0.5 : 0.4) * k),
    up: tall * Math.max(-hy + Math.max(horns, ears, 0.45) * k, -Math.min(...F.spine.map((p) => p[1])) + mane),
  }
}

export const shapeOf = (id: string): Shape => SHAPES[id] ?? PLAIN
