// The chain: ten creatures that grow into one another, and the dragon that
// hatches when two eggs meet. Two of a kind that touch become the next kind.
// Sizes are in jar units (a jar is about ten wide).

export type Kind = {
  readonly name: string
  /** Radius in jar units. */
  readonly r: number
  /** Points for making one. */
  readonly points: number
}

export const KINDS: readonly Kind[] = [
  { name: "Drip", r: 0.4, points: 2 },
  { name: "Bloop", r: 0.54, points: 4 },
  { name: "Fuzzle", r: 0.7, points: 7 },
  { name: "Bean", r: 0.87, points: 11 },
  { name: "Hoppit", r: 1.05, points: 17 },
  { name: "Prickle", r: 1.25, points: 24 },
  { name: "Snuffle", r: 1.47, points: 32 },
  { name: "Batling", r: 1.71, points: 42 },
  { name: "Wyrmling", r: 1.97, points: 54 },
  { name: "Dragon Egg", r: 2.26, points: 68 },
]

/** The last kind that lives in a jar: two of them hatch a dragon. */
export const EGG = KINDS.length - 1
/** The dragon's tier: it never stays in the jar; it flies out. */
export const DRAGON = KINDS.length
export const DRAGON_POINTS = 500

/** The kinds a dropper serves, and how often (smaller is more common). */
export const DROP_WEIGHTS: readonly number[] = [5, 4, 3, 2]

export const kindOf = (tier: number): Kind => KINDS[Math.max(0, Math.min(EGG, tier))] as Kind
export const radiusOf = (tier: number): number => kindOf(tier).r

/** The name a child sees, the dragon included. */
export const nameOf = (tier: number): string => (tier >= DRAGON ? "Dragon" : kindOf(tier).name)
