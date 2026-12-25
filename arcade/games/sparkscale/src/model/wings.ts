// The garden: one new place for each mountain the springs move to. The Tea
// House comes at Moss Hollow, the Mud Bath at Cloud Top, and so on to the
// Wishing Well at the tenth. Once found a place stays found and stands in the
// garden on every mountain after; on each mountain it is opened again with
// pearls and grown with levels, like a station. Each does something of its
// own: tips from the line, a pool with its own guests, dragons on the roof,
// dumplings for the queue, fireworks to catch, plush dragons of every kind
// met, wishes.

import { levelMilestones, steep } from "./economy.ts"

export type WingKind = "tea" | "pool" | "roof" | "kitchen" | "festival" | "shop" | "well"

export type WingDef = {
  readonly id: string
  readonly name: string
  /** The mountain (moves made) where it is found. */
  readonly at: number
  readonly kind: WingKind
  /** Pearls to open it on a mountain. */
  readonly open: number
  /** Pearls for its second level; each after costs WING_GROWTH times more. */
  readonly levelCost: number
  /** What it does, in a few words. */
  readonly text: string
}

export const WINGS: readonly WingDef[] = [
  { id: "tea", name: "Tea House", at: 2, kind: "tea", open: 1500, levelCost: 400, text: "Tea for the line: dragons tip" },
  { id: "mud", name: "Mud Bath", at: 3, kind: "pool", open: 6e4, levelCost: 2e4, text: "Marsh dragons come for the mud" },
  { id: "roof", name: "Roof Garden", at: 4, kind: "roof", open: 2e6, levelCost: 5e5, text: "Clean dragons stay and wave" },
  { id: "kitchen", name: "Kitchen", at: 5, kind: "kitchen", open: 3e5, levelCost: 8e4, text: "Dumplings: the line moves faster" },
  { id: "snow", name: "Snow Plunge", at: 6, kind: "pool", open: 5e7, levelCost: 1e7, text: "Snow dragons come to plunge" },
  { id: "festival", name: "Festival", at: 7, kind: "festival", open: 2e8, levelCost: 5e7, text: "Fireworks nights: tap to catch" },
  { id: "shop", name: "Gift Shop", at: 8, kind: "shop", open: 1e9, levelCost: 3e8, text: "Plush dragons: every kind pays" },
  { id: "star", name: "Star Pool", at: 9, kind: "pool", open: 2e10, levelCost: 5e9, text: "Star dragons come to swim" },
  { id: "well", name: "Wishing Well", at: 10, kind: "well", open: 5e10, levelCost: 1e10, text: "A wish can make a dragon sparkle" },
]

export const WING_COUNT = WINGS.length
export const WING_GROWTH = 1.17

/** Levels where a garden place looks grander. */
export const WING_TIERS = [10, 20, 35, 50] as const

/** Whether a place has been found by a mountain (moves made). */
export const found = (w: WingDef, mountain: number): boolean => mountain >= w.at

/** The places found by a mountain. */
export const foundWings = (mountain: number): WingDef[] => WINGS.filter((w) => found(w, mountain))

/** The next place to find: what the next move brings, or null after the last. */
export const nextWing = (mountain: number): WingDef | null => WINGS.find((w) => w.at > mountain) ?? null

/** Pearls to go from `level` to `level + 1` (level 0 is not open: the open price). */
export const wingCost = (w: WingDef, level: number): number => (level <= 0 ? w.open : w.levelCost * WING_GROWTH ** (level - 1) * steep(level + 10))

/**
 * A place's strength at a level: 0.2 at level 10, 0.45 at 25, 0.8 at 50, 1.5
 * at 100. Each place multiplies the whole springs, so its strength grows
 * gently: a place is worth opening and growing, and never runs away with the
 * numbers.
 */
export const wingPower = (level: number): number => (level <= 0 ? 0 : (level + 10 * levelMilestones(level)) / 100)

/** The Tea House: dragons in the line tip, the baths pay this many times as much. */
export const teaMult = (level: number): number => 1 + wingPower(level)
/** A pool: pearls a second, as a share of the baths' (its own line beside them). */
export const poolShare = (level: number): number => 0.25 * wingPower(level)
/** A pool's guests a second. */
export const poolGuests = (level: number): number => (level <= 0 ? 0 : 0.3 + 0.02 * level)
/** The Roof Garden: happy guests tell friends; everything pays this many times as much. */
export const roofMult = (level: number): number => 1 + 0.8 * wingPower(level)
/** Dragons on the roof to show. */
export const roofSeats = (level: number): number => (level <= 0 ? 0 : Math.min(12, 2 + Math.floor(level / 5)))
/** The Kitchen: the crews work this many times as fast. */
export const kitchenMult = (level: number): number => 1 + wingPower(level)
/** The Festival: seconds between festival nights, and how long one lasts. */
export const festivalEvery = (level: number): number => 150 / (1 + 0.5 * wingPower(level))
export const FESTIVAL_SECONDS = 14
/** Fireworks to catch in one festival. */
export const fireworksFor = (level: number): number => Math.min(12, 5 + Math.floor(level / 10))
/** The Gift Shop: each kind in the book (a sparkling kind counts twice) adds this share. */
export const shopMult = (level: number, collection: number): number => 1 + 0.02 * wingPower(level) * collection
/** The Wishing Well: seconds between wishes. */
export const wishEvery = (level: number): number => 240 / (1 + 0.5 * wingPower(level))
