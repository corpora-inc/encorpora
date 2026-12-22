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
