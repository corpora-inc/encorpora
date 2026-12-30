// The mountains: twenty places, each with its own colours, landmark and deck
// dressing (../game), and one thing that is different about it, so what is
// best to buy changes with the mountain. After the twentieth they come round
// again in another light: at dawn, in snow, in bloom, then numbered. Two are
// kept for late: from the sixteenth move the Great Sleeper lies across the
// ridge behind every mountain, and once it is scrubbed clean and wakes, the
// next move is to the Moon.

export type Twist = {
  /** What a dragon pays each station: this many times as much. */
  readonly station?: readonly number[]
  readonly all?: number
  /** Prices: this many times as much. */
  readonly levelPrice?: number
  readonly otterPrice?: number
  readonly wingPrice?: number
  readonly geyserSpeed?: number
  readonly geyserLump?: number
  readonly rush?: number
  readonly splash?: number
  readonly away?: number
  readonly visitors?: number
}

/** The picture that goes with a twist: a station (0 to 4), or one of these. */
export type TwistIcon = number | "pearl" | "otter" | "geyser" | "visitor" | "rush" | "splash" | "away" | "garden"

export type Place = { readonly id: string; readonly name: string; readonly text: string; readonly icon: TwistIcon; readonly twist: Twist }

export const PLACES: readonly Place[] = [
  { id: "ember", name: "Ember Peak", text: "Warm rocks, a good first home", icon: "pearl", twist: {} },
  { id: "frost", name: "Frost Peak", text: "Geysers fill faster", icon: "geyser", twist: { geyserSpeed: 1.6 } },
  { id: "moss", name: "Moss Hollow", text: "Otters cost half", icon: "otter", twist: { otterPrice: 0.5 } },
  { id: "cloud", name: "Cloud Top", text: "Fluff Fans pay triple", icon: 3, twist: { station: [1, 1, 1, 3, 1] } },
  { id: "star", name: "Star Summit", text: "Visitors come more often", icon: "visitor", twist: { visitors: 1.6 } },
  { id: "coral", name: "Coral Cove", text: "Splashes are bigger", icon: "splash", twist: { splash: 2 } },
  { id: "dune", name: "Dune Crown", text: "Soak Pool pays triple", icon: 0, twist: { station: [3, 1, 1, 1, 1] } },
  { id: "bamboo", name: "Bamboo Bend", text: "The garden costs half", icon: "garden", twist: { wingPrice: 0.5 } },
  { id: "crag", name: "Thunder Crag", text: "Geysers burst bigger", icon: "geyser", twist: { geyserLump: 2.5 } },
  { id: "maple", name: "Maple Ridge", text: "Scrub Brushes pay triple", icon: 1, twist: { station: [1, 3, 1, 1, 1] } },
  { id: "crystal", name: "Crystal Cave", text: "Shine Bench pays double", icon: 4, twist: { station: [1, 1, 1, 1, 2] } },
  { id: "mushroom", name: "Mushroom Dell", text: "Level ups cost less", icon: "pearl", twist: { levelPrice: 0.6 } },
  { id: "lantern", name: "Lantern Valley", text: "Rushes last longer", icon: "rush", twist: { rush: 1.8 } },
  { id: "aurora", name: "Aurora Shelf", text: "More pearls while away", icon: "away", twist: { away: 1.6 } },
  { id: "rain", name: "Rainy Terrace", text: "Rinse Falls pay triple", icon: 2, twist: { station: [1, 1, 3, 1, 1] } },
  { id: "lava", name: "Lava Rim", text: "Geysers fill faster and burst bigger", icon: "geyser", twist: { geyserSpeed: 1.4, geyserLump: 1.6 } },
  { id: "ridge", name: "Sleeping Ridge", text: "Is the ridge... breathing?", icon: "pearl", twist: { all: 1.3 } },
  { id: "sunflower", name: "Sunflower Steps", text: "Level ups cost less", icon: "pearl", twist: { levelPrice: 0.6 } },
  { id: "glacier", name: "Glacier Gate", text: "Otters cost half", icon: "otter", twist: { otterPrice: 0.5 } },
  { id: "cherry", name: "Cherry Pass", text: "Visitors come more often", icon: "visitor", twist: { visitors: 1.6 } },
]

/** Where the springs go once the Great Sleeper wakes. */
export const MOON: Place = { id: "moon", name: "Moon Springs", text: "Everything floats, and pays more", icon: "pearl", twist: { all: 1.5 } }

/** The lights the places come round again in. */
export const LIGHTS = [
  { id: "", words: "" },
  { id: "dawn", words: " at dawn" },
  { id: "snow", words: " in snow" },
  { id: "bloom", words: " in bloom" },
] as const

/** The place at a mountain (moves made). `moon`: the mountain that is the Moon, or 0. */
export const placeAt = (mountain: number, moon = 0): Place => (moon > 0 && mountain === moon ? MOON : (PLACES[mountain % PLACES.length] as Place))

const round = (mountain: number) => Math.floor(mountain / PLACES.length)

/** A mountain's name: its place, in the light of this time round, numbered after the last light. */
export function mountainName(mountain: number, moon = 0): string {
  const p = placeAt(mountain, moon)
  if (p === MOON) return p.name
  const r = round(mountain)
  const light = LIGHTS[r]
  return light ? `${p.name}${light.words}` : `${p.name} ${r + 1}`
}

/** How a mountain looks: a place's id, and after a colon the light it is in. */
export function mountainLook(mountain: number, moon = 0): string {
  const p = placeAt(mountain, moon)
  if (p === MOON) return p.id
  const light = (LIGHTS[round(mountain) % LIGHTS.length] as { id: string }).id
  return light ? `${p.id}:${light}` : p.id
}

// ─── The Great Sleeper ───────────────────────────────────────────────────────

/** The first mountain with the Sleeper across its ridge. */
export const SLEEPER_AT = 16
/** Parts of it to scrub: tail, wing, back, neck, horns, face. One comes loose on each mountain. */
export const SLEEPER_PARTS = ["tail", "wing", "back", "neck", "horns", "face"] as const
/** Splashes that scrub one part clean. */
export const SCRUBS = 15

/** Parts that could be clean by a mountain. */
export const partsLoose = (mountain: number): number => Math.max(0, Math.min(SLEEPER_PARTS.length, mountain - SLEEPER_AT + 1))

// ─── The new stars ───────────────────────────────────────────────────────────

/**
 * On its way back from the Moon the Sleeper starts to hang pictures in the
 * sky: one more on each mountain after. Points from 0 to 1, joined in order.
 */
export type Stars = { readonly name: string; readonly at: readonly (readonly [number, number])[] }

export const STARS: readonly Stars[] = [
  { name: "the Teacup", at: [[0.1, 0.3], [0.2, 0.8], [0.6, 0.8], [0.7, 0.3], [0.1, 0.3], [0.7, 0.3], [0.9, 0.45], [0.65, 0.6]] },
  { name: "the Otter", at: [[0, 0.7], [0.25, 0.6], [0.5, 0.65], [0.7, 0.4], [0.85, 0.2], [1, 0.3], [0.85, 0.42], [0.72, 0.75], [0.5, 0.65]] },
  { name: "the Umbrella", at: [[0.1, 0.5], [0.3, 0.2], [0.5, 0.1], [0.7, 0.2], [0.9, 0.5], [0.5, 0.5], [0.5, 0.9], [0.62, 0.95]] },
  { name: "the Fish", at: [[0, 0.3], [0.2, 0.5], [0, 0.7], [0.2, 0.5], [0.5, 0.25], [0.95, 0.5], [0.5, 0.75], [0.2, 0.5]] },
  { name: "the Crown", at: [[0.1, 0.8], [0.05, 0.3], [0.3, 0.55], [0.5, 0.15], [0.7, 0.55], [0.95, 0.3], [0.9, 0.8], [0.1, 0.8]] },
  { name: "the Snail", at: [[0, 0.8], [0.6, 0.8], [0.8, 0.55], [0.6, 0.3], [0.35, 0.4], [0.4, 0.65], [0.6, 0.8], [0.9, 0.75], [1, 0.4]] },
  { name: "the Kite", at: [[0.5, 0], [0.8, 0.3], [0.5, 0.65], [0.2, 0.3], [0.5, 0], [0.5, 0.65], [0.4, 0.82], [0.55, 1]] },
  { name: "the Whale", at: [[0, 0.2], [0.12, 0.4], [0.25, 0.2], [0.12, 0.4], [0.3, 0.7], [0.75, 0.75], [1, 0.5], [0.8, 0.35], [0.3, 0.45]] },
  { name: "the Ladder", at: [[0.3, 1], [0.35, 0.6], [0.65, 0.6], [0.35, 0.6], [0.4, 0.2], [0.62, 0.2], [0.4, 0.2], [0.42, 0], [0.6, 0], [0.7, 1]] },
  { name: "the Butterfly", at: [[0.5, 0.8], [0.1, 0.9], [0.2, 0.5], [0.05, 0.1], [0.5, 0.4], [0.95, 0.1], [0.8, 0.5], [0.9, 0.9], [0.5, 0.8], [0.5, 0.4]] },
  { name: "the Sock", at: [[0.3, 0], [0.6, 0], [0.6, 0.55], [0.95, 0.75], [0.9, 0.95], [0.5, 0.9], [0.3, 0.7], [0.3, 0]] },
  { name: "the Drum", at: [[0.1, 0.3], [0.5, 0.15], [0.9, 0.3], [0.5, 0.45], [0.1, 0.3], [0.1, 0.8], [0.5, 0.95], [0.9, 0.8], [0.9, 0.3]] },
  { name: "the Swan", at: [[0.9, 0.1], [0.75, 0.05], [0.65, 0.3], [0.75, 0.6], [0.5, 0.85], [0.1, 0.8], [0, 0.5], [0.35, 0.55], [0.75, 0.6]] },
  { name: "the Key", at: [[0.1, 0.5], [0.25, 0.3], [0.4, 0.5], [0.25, 0.7], [0.1, 0.5], [0.4, 0.5], [0.95, 0.5], [0.95, 0.75], [0.95, 0.5], [0.78, 0.5], [0.78, 0.7]] },
  { name: "the Boot Print", at: [[0.35, 0.05], [0.65, 0.1], [0.6, 0.5], [0.4, 0.5], [0.35, 0.05], [0.4, 0.68], [0.6, 0.68], [0.55, 0.95], [0.42, 0.95], [0.4, 0.68]] },
  { name: "the Boat", at: [[0, 0.65], [0.2, 0.9], [0.8, 0.9], [1, 0.65], [0, 0.65], [0.5, 0.65], [0.5, 0], [0.85, 0.5], [0.5, 0.5]] },
  { name: "the Flower", at: [[0.5, 1], [0.5, 0.5], [0.3, 0.55], [0.2, 0.3], [0.4, 0.2], [0.5, 0], [0.6, 0.2], [0.8, 0.3], [0.7, 0.55], [0.5, 0.5]] },
  { name: "the Bell", at: [[0.1, 0.8], [0.25, 0.6], [0.3, 0.25], [0.5, 0.1], [0.7, 0.25], [0.75, 0.6], [0.9, 0.8], [0.1, 0.8], [0.5, 0.8], [0.5, 0.95]] },
  { name: "the Rabbit", at: [[0.25, 0], [0.35, 0.4], [0.2, 0.65], [0.4, 0.9], [0.7, 0.9], [0.8, 0.65], [0.6, 0.4], [0.75, 0], [0.5, 0.36], [0.25, 0]] },
  { name: "the Lamp", at: [[0.4, 0], [0.6, 0], [0.8, 0.25], [0.8, 0.7], [0.6, 0.95], [0.4, 0.95], [0.2, 0.7], [0.2, 0.25], [0.4, 0]] },
  { name: "the Mountain", at: [[0, 0.9], [0.3, 0.3], [0.42, 0.5], [0.62, 0.05], [1, 0.9], [0, 0.9]] },
  { name: "the Tortoise", at: [[0, 0.75], [0.2, 0.7], [0.35, 0.35], [0.65, 0.35], [0.8, 0.7], [1, 0.5], [0.95, 0.4], [0.8, 0.7], [0.2, 0.7], [0.25, 0.9]] },
  { name: "the Spoon", at: [[0, 1], [0.6, 0.4], [0.65, 0.15], [0.9, 0.05], [0.95, 0.3], [0.8, 0.45], [0.6, 0.4]] },
  { name: "Pip", at: [[0, 0.6], [0.2, 0.85], [0.55, 0.85], [0.6, 0.5], [0.95, 0.4], [0.7, 0.2], [0.6, 0.05], [0.55, 0.25], [0.45, 0.45], [0.2, 0.85]] },
  { name: "the Flower Pot", at: [[0.3, 1], [0.7, 1], [0.7, 0.5], [0.3, 0.5], [0.3, 1], [0.4, 0.5], [0.35, 0.1], [0.45, 0], [0.4, 0.5], [0.6, 0.5], [0.68, 0.15], [0.6, 0.05]] },
  { name: "the Snowflake", at: [[0.5, 0], [0.5, 1], [0.5, 0.5], [0.07, 0.25], [0.93, 0.75], [0.5, 0.5], [0.07, 0.75], [0.93, 0.25]] },
  { name: "the Cat", at: [[0.1, 0.9], [0.15, 0.4], [0.1, 0.1], [0.3, 0.25], [0.45, 0.25], [0.65, 0.1], [0.6, 0.4], [0.7, 0.9], [0.1, 0.9], [0.7, 0.9], [0.95, 0.7], [0.9, 0.4]] },
  { name: "the Teapot", at: [[0.2, 0.4], [0.3, 0.85], [0.7, 0.85], [0.8, 0.4], [0.2, 0.4], [0.02, 0.35], [0.12, 0.7], [0.27, 0.7], [0.3, 0.85], [0.7, 0.85], [0.98, 0.3], [0.8, 0.4], [0.5, 0.2]] },
  { name: "the Hourglass", at: [[0.2, 0], [0.8, 0], [0.5, 0.5], [0.2, 1], [0.8, 1], [0.5, 0.5], [0.2, 0]] },
  { name: "the Leaf", at: [[0.5, 1], [0.5, 0.75], [0.15, 0.55], [0.2, 0.2], [0.5, 0], [0.8, 0.2], [0.85, 0.55], [0.5, 0.75], [0.5, 0.2]] },
  { name: "the Trumpet", at: [[0, 0.45], [0.65, 0.4], [1, 0.1], [1, 0.9], [0.65, 0.6], [0, 0.55], [0, 0.45]] },
  { name: "the Envelope", at: [[0, 0.2], [1, 0.2], [1, 0.85], [0, 0.85], [0, 0.2], [0.5, 0.6], [1, 0.2]] },
  { name: "the Balloon", at: [[0.5, 0.65], [0.2, 0.45], [0.2, 0.15], [0.5, 0], [0.8, 0.15], [0.8, 0.45], [0.5, 0.65], [0.42, 0.82], [0.55, 1]] },
  { name: "the Crab", at: [[0, 0.1], [0.12, 0.35], [0.3, 0.45], [0.7, 0.45], [0.88, 0.35], [1, 0.1], [0.88, 0.35], [0.7, 0.45], [0.8, 0.7], [0.5, 0.85], [0.2, 0.7], [0.3, 0.45], [0.2, 0.7], [0.05, 0.95]] },
  { name: "the Pear", at: [[0.55, 0], [0.5, 0.15], [0.35, 0.35], [0.2, 0.7], [0.4, 0.98], [0.7, 0.95], [0.82, 0.65], [0.62, 0.35], [0.5, 0.15]] },
  { name: "the Bridge", at: [[0, 0.8], [0.25, 0.45], [0.5, 0.35], [0.75, 0.45], [1, 0.8], [0.8, 0.8], [0.5, 0.6], [0.2, 0.8], [0, 0.8]] },
  { name: "the Top Hat", at: [[0, 0.85], [1, 0.85], [0.75, 0.85], [0.7, 0.1], [0.3, 0.1], [0.25, 0.85], [0.27, 0.65], [0.73, 0.65]] },
  { name: "the Seahorse", at: [[0.2, 0.25], [0.45, 0.2], [0.55, 0], [0.7, 0.2], [0.6, 0.45], [0.75, 0.65], [0.55, 0.85], [0.35, 0.98], [0.3, 0.85], [0.42, 0.82]] },
  { name: "the Arrow", at: [[0, 1], [0.85, 0.15], [0.55, 0.1], [0.95, 0.05], [0.9, 0.45], [0.85, 0.15]] },
  { name: "the Slipper", at: [[0, 0.35], [0.1, 0.8], [0.9, 0.8], [1, 0.6], [0.6, 0.45], [0.35, 0.2], [0, 0.35]] },
]

/** The star pictures up by a mountain. */
export const starsUp = (mountain: number, moon: number): Stars[] => (moon > 0 ? STARS.slice(0, Math.max(0, mountain - moon)) : [])
