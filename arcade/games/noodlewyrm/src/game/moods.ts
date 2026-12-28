// What a dumpling, a bump and a guest's thanks look like. The hand does these
// again and again, so each comes in many forms, and none comes back before most
// of the others have been. Only looks and sounds: the rules know nothing of it.

/** The face for a moment after. */
export type Mood = "yum" | "wink" | "wide" | "star" | "tongue" | "puff"
export type Extra = "hic" | "puff" | "hum" | null
export type Eat = {
  readonly id: string
  readonly mood: Mood
  /** What flies, how many. */
  readonly bits: "drop" | "bit" | "spark" | "bubble" | "heart" | "note" | "leaf"
  readonly n: number
  /** Said over the head, small. */
  readonly word?: string
  /** A ring of steam from the mouth. */
  readonly ring?: true
  /** A wave down the whole body. */
  readonly wiggle?: true
  /** The head goes up and lands again. */
  readonly hop?: true
  /** A second sound, a moment after the slurp. */
  readonly after: Extra
}
export const EATS: readonly Eat[] = [
  { id: "gulp", mood: "yum", bits: "drop", n: 8, after: null },
  { id: "wink", mood: "wink", bits: "spark", n: 4, after: null },
  { id: "hiccup", mood: "wide", bits: "bubble", n: 5, hop: true, word: "Hic!", after: "hic" },
  { id: "steam", mood: "puff", bits: "drop", n: 3, ring: true, after: "puff" },
  { id: "wiggle", mood: "yum", bits: "drop", n: 4, wiggle: true, after: null },
  { id: "lick", mood: "tongue", bits: "bit", n: 5, after: null },
  { id: "stars", mood: "star", bits: "spark", n: 9, after: null },
  { id: "blop", mood: "puff", bits: "bubble", n: 8, word: "Blop!", after: "hic" },
  { id: "hum", mood: "yum", bits: "note", n: 3, after: "hum" },
  { id: "jump", mood: "wide", bits: "drop", n: 10, hop: true, after: null },
  { id: "slurp", mood: "tongue", bits: "drop", n: 5, word: "Slurp!", wiggle: true, after: null },
  { id: "crumbs", mood: "yum", bits: "bit", n: 9, after: null },
  { id: "love", mood: "star", bits: "heart", n: 4, after: "hum" },
  { id: "herbs", mood: "wink", bits: "leaf", n: 6, ring: true, after: "puff" },
]

export type Orbit = "star" | "bite" | "bubble" | "leaf" | "note" | "spark"
export type Bump = { readonly id: string; readonly eyes: "cross" | "swirl" | "odd"; readonly orbit: Orbit; readonly word: string; /** The way the head is squashed, and how much the bowl shakes. */ readonly squash: number; readonly shake: number }
export const BUMPS: readonly Bump[] = [
  { id: "bonk", eyes: "cross", orbit: "star", word: "Bonk!", squash: 0.42, shake: 0.6 },
  { id: "swirl", eyes: "swirl", orbit: "spark", word: "Boing!", squash: -0.36, shake: 0.4 },
  { id: "dream", eyes: "odd", orbit: "bite", word: "Oof!", squash: 0.36, shake: 0.5 },
  { id: "bubbles", eyes: "swirl", orbit: "bubble", word: "Blub!", squash: 0.24, shake: 0.35 },
  { id: "bells", eyes: "cross", orbit: "note", word: "Dong!", squash: 0.46, shake: 0.65 },
  { id: "salad", eyes: "odd", orbit: "leaf", word: "Splat!", squash: 0.5, shake: 0.55 },
  { id: "bop", eyes: "swirl", orbit: "star", word: "Bop!", squash: -0.28, shake: 0.45 },
  { id: "thud", eyes: "cross", orbit: "leaf", word: "Thud!", squash: 0.52, shake: 0.7 },
  { id: "dizzy", eyes: "odd", orbit: "spark", word: "Whoa!", squash: 0.3, shake: 0.4 },
  { id: "pop", eyes: "swirl", orbit: "note", word: "Pop!", squash: -0.4, shake: 0.5 },
  { id: "honk", eyes: "odd", orbit: "bubble", word: "Honk!", squash: 0.4, shake: 0.55 },
  { id: "snack", eyes: "cross", orbit: "bite", word: "Bump!", squash: 0.34, shake: 0.5 },
]

/** Where a guest is on its way over the soup, 0 to 1: of the soup's side, `turn` in quarter turns, `size` of a cell or so. */
export type At = { readonly x: number; readonly y: number; readonly turn: number; readonly size: number }
const TAU = Math.PI * 2
const on = (u: number) => u * 1.3 - 0.15
/** Each guest crosses the soup in a manner of its own, in the order of `KNOTS`. */
export const CROSSINGS: readonly ((u: number) => At)[] = [
  // Stilt flies over, up and down with each beat.
  (u) => ({ x: on(u), y: 0.5 - Math.sin(u * TAU * 1.5) * 0.12, turn: -0.12, size: 1.7 }),
  // Honka marches in, stands and calls, and marches out.
  (u) => ({ x: u < 0.35 ? on(u) * 1.4 : u < 0.7 ? 0.43 : on(u) * 1.02 - 0.34 + (u - 0.7) * 1.6, y: 0.5, turn: Math.sin(u * TAU * 5) * 0.05, size: u > 0.35 && u < 0.7 ? 2.1 : 1.6 }),
  // Bristle rolls.
  (u) => ({ x: on(u), y: 0.5, turn: u * 12, size: 1.5 }),
  // Mossback rises out of the soup, big, and goes under again.
  (u) => ({ x: 0.5, y: 0.5 + (1 - Math.sin(u * Math.PI)) * 0.1, turn: 0, size: Math.sin(u * Math.PI) * 2.6 }),
  // Dusta flutters down.
  (u) => ({ x: 0.5 + Math.sin(u * TAU * 2) * 0.16, y: on(u), turn: Math.sin(u * TAU * 2) * 0.2, size: 1.6 }),
  // Pinchy goes sideways, there and back.
  (u) => ({ x: 0.5 + Math.sin(u * TAU) * 0.55, y: 0.5 + Math.abs(Math.sin(u * TAU * 5)) * 0.03, turn: 0, size: 1.6 }),
  // Dribble swims a ring.
  (u) => ({ x: 0.5 + Math.cos(u * TAU - 1.57) * 0.28, y: 0.5 + Math.sin(u * TAU - 1.57) * 0.28, turn: u * 4, size: 1.5 }),
  // Flit swoops from corner to corner.
  (u) => ({ x: on(u), y: 1 - on(u) + Math.sin(u * Math.PI) * 0.22, turn: -0.4, size: 1.4 + u * 0.6 }),
  // Slo slides a little way, and is in no hurry.
  (u) => ({ x: 0.36 + u * 0.24, y: 0.5, turn: 0, size: Math.min(1, u * 5, (1 - u) * 5) * 2 }),
  // Grub pops up here, there and there.
  (u) => ({ x: [0.25, 0.7, 0.45][Math.min(2, Math.floor(u * 3))] as number, y: [0.35, 0.45, 0.65][Math.min(2, Math.floor(u * 3))] as number, turn: 0, size: Math.max(0, Math.sin(((u * 3) % 1) * Math.PI)) * 1.9 }),
]

// ─── The way over, clear of the stones ───────────────────────────────────────

/** Where each guest's face is, from its middle, in its own size; and how wide it is. */
const FACES: readonly (readonly [x: number, y: number, r: number])[] = [[0.3, -0.6, 0.35], [0.45, -0.4, 0.45], [0.2, 0.25, 0.45], [0.72, 0.18, 0.32], [0, -0.15, 0.3], [0, 0.15, 0.4], [0, -0.15, 0.4], [0, 0, 0.4], [0.68, -0.05, 0.3], [0, 0, 0.45]]
const SIDE = 11
/** A crossing moved aside, by so much of the soup's side, and drawn so large. */
export type Lane = { readonly dx: number; readonly dy: number; readonly size: number }
export function crossingAt(knot: number, u: number, lane: Lane): At {
  const p = (CROSSINGS[knot] as (typeof CROSSINGS)[number])(u)
  return { ...p, x: p.x + lane.dx, y: p.y + lane.dy, size: p.size * lane.size }
}
/** The guest's face at `u`, in cells of the soup. */
export function faceAt(knot: number, u: number, lane: Lane): { readonly x: number; readonly y: number; readonly r: number } {
  const p = crossingAt(knot, u, lane)
  const [fx, fy, r] = FACES[knot] as (typeof FACES)[number]
  const [c, s] = [Math.cos(p.turn), Math.sin(p.turn)]
  return { x: p.x * SIDE + (fx * c - fy * s) * p.size, y: p.y * SIDE + (fx * s + fy * c) * p.size, r: r * p.size }
}
/** Whether what lies in a cell is over any of the face. `half`: how far it reaches from the middle of its cell. */
export const hides = (f: { readonly x: number; readonly y: number; readonly r: number }, cell: number, half: number): boolean => {
  const [dx, dy] = [Math.max(0, Math.abs(f.x - (cell % SIDE) - 0.5) - half), Math.max(0, Math.abs(f.y - Math.floor(cell / SIDE) - 0.5) - half)]
  return Math.hypot(dx, dy) < f.r
}
/** Ways aside, in half cells, the nearest first. */
const ASIDE = Array.from({ length: 25 * 25 }, (_, n) => ({ i: (n % 25) - 12, j: Math.floor(n / 25) - 12 })).sort((a, b) => Math.abs(a.i) + Math.abs(a.j) - Math.abs(b.i) - Math.abs(b.j))
const TIMES = Array.from({ length: 50 }, (_, i) => (i + 0.5) / 50)
/** The way over on which nothing `hard` (stones, clay) lies on the face at any time, and little of the rest: near its own way, and as large as there is room for. It is asked for in the middle of play, so it looks no further than it must. */
export function laneFor(knot: number, hard: readonly number[], soft: readonly number[]): Lane {
  for (const size of [1, 0.85, 0.7, 0.6]) {
    let best: Lane | null = null
    let least = Number.POSITIVE_INFINITY
    let found = 0
    for (const { i, j } of ASIDE) {
      const lane = { dx: i / 2 / SIDE, dy: j / 2 / SIDE, size }
      const faces: ReturnType<typeof faceAt>[] = []
      let seen = 0
      for (const u of TIMES) {
        const f = faceAt(knot, u, lane)
        const on = f.x > 0 && f.x < SIDE && f.y > 0 && f.y < SIDE
        if (hard.some((c) => Math.abs((c % SIDE) + 0.5 - f.x) < 2 && hides(f, c, 0.45))) break
        if (on) seen += 1
        faces.push(f)
      }
      // Most of the way it is on the soup, to be seen.
      if (faces.length < TIMES.length || seen < 28) continue
      const cost = faces.reduce((n, f, k) => n + (k % 3 === 0 ? soft.filter((c) => hides(f, c, 0.4)).length : 0), 0)
      if (cost < least) {
        least = cost
        best = lane
      }
      if (cost === 0 || ++found === 12) break
    }
    if (best) return best
  }
  return { dx: 0, dy: 0, size: 0.6 }
}
