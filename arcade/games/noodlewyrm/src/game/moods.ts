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
  { id: "stars", eyes: "cross", orbit: "star", word: "Bonk!", squash: 0.42, shake: 0.6 },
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
