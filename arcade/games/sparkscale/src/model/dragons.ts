// The guests: dragons who fly in sooty from their adventures and leave
// sparkling. Common kinds come to bathe every day; rare ones come now and then
// as special visitors and wait at the gate to be greeted. Every kind met goes in
// the Dragon Book, and from the second mountain a dragon friend can live in a
// nest at the springs, where it helps in its own way.

export type Feature = "flame" | "leaf" | "sand" | "fin" | "crystal" | "bolt" | "stars" | "flower" | "cloud" | "star" | "crown" | "glasses" | "fluff" | "halo" | "gem" | "rainbow" | "storm"

/** What a dragon friend in a nest does. `k` is the friendship level, 0 and up. */
export type Perk =
  | { readonly kind: "value"; readonly stations: readonly number[]; readonly base: number; readonly step: number }
  | { readonly kind: "otters"; readonly base: number; readonly step: number }
  | { readonly kind: "geyserSpeed"; readonly base: number; readonly step: number }
  | { readonly kind: "geyserLump"; readonly base: number; readonly step: number }
  | { readonly kind: "rush"; readonly base: number; readonly step: number }
  | { readonly kind: "splash"; readonly base: number; readonly step: number }
  | { readonly kind: "away"; readonly base: number; readonly step: number }
  | { readonly kind: "all"; readonly base: number; readonly step: number }
  | { readonly kind: "visitors"; readonly base: number; readonly step: number }

export type Species = {
  readonly id: string
  readonly name: string
  readonly rare: boolean
  /** The first mountain (moves made) where it comes. */
  readonly from: number
  /** How often it comes among the commons of its mountain. */
  readonly weight: number
  readonly body: string
  readonly belly: string
  readonly wing: string
  readonly horn: string
  readonly feature: Feature
  readonly perk: Perk
  /** The perk in a few words, for the nest card. */
  readonly perkText: string
}

export const SPECIES: readonly Species[] = [
  { id: "ember", name: "Ember Drake", rare: false, from: 0, weight: 4, body: "#f26a3d", belly: "#ffd08a", wing: "#c8402a", horn: "#fff1c9", feature: "flame", perk: { kind: "value", stations: [0, 1], base: 2, step: 0.5 }, perkText: "Soak and Scrub pay more" },
  { id: "moss", name: "Moss Dragon", rare: false, from: 0, weight: 3, body: "#5cbf6a", belly: "#d9f2b4", wing: "#3d8f55", horn: "#f4ecc2", feature: "leaf", perk: { kind: "otters", base: 1.5, step: 0.15 }, perkText: "Otters work faster" },
  { id: "sand", name: "Dune Dragon", rare: false, from: 0, weight: 3, body: "#e8b54d", belly: "#fff0c4", wing: "#c78a2f", horn: "#fffbe8", feature: "sand", perk: { kind: "value", stations: [2, 3], base: 2, step: 0.5 }, perkText: "Rinse and Fluff pay more" },
  { id: "coral", name: "Coral Dragon", rare: false, from: 0, weight: 2, body: "#ff8fb1", belly: "#ffe1ea", wing: "#e0628c", horn: "#fff6fa", feature: "fin", perk: { kind: "splash", base: 2, step: 0.25 }, perkText: "Taps splash bigger" },
  { id: "frost", name: "Frost Wyrm", rare: false, from: 1, weight: 3, body: "#7fd3f5", belly: "#e9fbff", wing: "#4aa4d6", horn: "#ffffff", feature: "crystal", perk: { kind: "geyserSpeed", base: 1.5, step: 0.1 }, perkText: "Geysers fill faster" },
  { id: "storm", name: "Storm Dragon", rare: false, from: 1, weight: 2, body: "#8f7cf0", belly: "#e4ddff", wing: "#6650c8", horn: "#fff4a8", feature: "bolt", perk: { kind: "rush", base: 1.5, step: 0.1 }, perkText: "Rushes last longer" },
  { id: "night", name: "Night Dragon", rare: false, from: 2, weight: 2, body: "#3c4f9a", belly: "#aebdf0", wing: "#28366e", horn: "#ffe9a8", feature: "stars", perk: { kind: "away", base: 1.5, step: 0.1 }, perkText: "More pearls while away" },
  { id: "bloom", name: "Bloom Dragon", rare: false, from: 2, weight: 2, body: "#e98ad8", belly: "#fff0fb", wing: "#b95fb0", horn: "#fffbe0", feature: "flower", perk: { kind: "value", stations: [4], base: 2.5, step: 0.5 }, perkText: "Shine Bench pays more" },
  { id: "cloud", name: "Cloud Dragon", rare: false, from: 3, weight: 2, body: "#f4f6ff", belly: "#ffffff", wing: "#c9d2f0", horn: "#ffd9a0", feature: "cloud", perk: { kind: "all", base: 1.25, step: 0.05 }, perkText: "Everything pays more" },
  { id: "star", name: "Star Dragon", rare: false, from: 4, weight: 2, body: "#2b2160", belly: "#7f6fd0", wing: "#1b1440", horn: "#ffe36a", feature: "star", perk: { kind: "visitors", base: 2, step: 0.2 }, perkText: "Visitors come more often" },
  { id: "golden", name: "Golden Dragon", rare: true, from: 0, weight: 3, body: "#ffcc33", belly: "#fff2b0", wing: "#e6a400", horn: "#ffffff", feature: "gem", perk: { kind: "all", base: 1.5, step: 0.1 }, perkText: "Everything pays more" },
  { id: "granny", name: "Granny Smoke", rare: true, from: 0, weight: 3, body: "#a3a8c4", belly: "#eceef8", wing: "#7d83a3", horn: "#fff8e0", feature: "glasses", perk: { kind: "away", base: 2, step: 0.2 }, perkText: "More pearls while away" },
  { id: "snowball", name: "Snowball", rare: true, from: 0, weight: 3, body: "#ffffff", belly: "#eaf6ff", wing: "#cfe6f7", horn: "#ffc9dc", feature: "fluff", perk: { kind: "splash", base: 3, step: 0.3 }, perkText: "Taps splash bigger" },
  { id: "moon", name: "Moon Dragon", rare: true, from: 1, weight: 2, body: "#cfd8f2", belly: "#ffffff", wing: "#9aa6cf", horn: "#fff3b0", feature: "halo", perk: { kind: "visitors", base: 2.5, step: 0.25 }, perkText: "Visitors come more often" },
  { id: "prince", name: "Little Prince", rare: true, from: 1, weight: 2, body: "#5aa0ff", belly: "#dcecff", wing: "#2f6fd0", horn: "#ffe066", feature: "crown", perk: { kind: "otters", base: 2, step: 0.2 }, perkText: "Otters work faster" },
  { id: "crystal", name: "Crystal Dragon", rare: true, from: 2, weight: 2, body: "#9ff2e4", belly: "#effffb", wing: "#5fcbbb", horn: "#ffffff", feature: "crystal", perk: { kind: "geyserLump", base: 3, step: 0.5 }, perkText: "Geysers burst bigger" },
  { id: "rainbow", name: "Rainbow Dragon", rare: true, from: 3, weight: 1, body: "#ff7a7a", belly: "#fff6c8", wing: "#7a8cff", horn: "#ffffff", feature: "rainbow", perk: { kind: "all", base: 2, step: 0.15 }, perkText: "Everything pays more" },
  { id: "thunder", name: "Thunder King", rare: true, from: 4, weight: 1, body: "#3d3470", belly: "#b9aef5", wing: "#251e4d", horn: "#ffe36a", feature: "storm", perk: { kind: "rush", base: 2.5, step: 0.2 }, perkText: "Rushes last longer" },
]

export const COMMONS: readonly Species[] = SPECIES.filter((s) => !s.rare)
export const RARES: readonly Species[] = SPECIES.filter((s) => s.rare)

export function speciesById(id: string): Species | null {
  return SPECIES.find((s) => s.id === id) ?? null
}

/** The commons that come to a mountain (moves made). */
export const commonsAt = (mountain: number): readonly Species[] => COMMONS.filter((s) => s.from <= mountain)
/** The rare visitors that may come at a mountain. */
export const raresAt = (mountain: number): readonly Species[] => RARES.filter((s) => s.from <= mountain)

/**
 * How good friends a dragon is, from its visits: commons count every bath
 * (a level each time the visits double past 25), rares every greeting.
 */
export function friendship(species: Species, visits: number): number {
  if (visits < 1) return -1
  if (species.rare) return Math.min(10, Math.floor(visits) - 1)
  return Math.min(10, Math.floor(Math.log2(1 + visits / 25)))
}

/** The perk's strength at a friendship level. */
export const perkPower = (perk: Perk, k: number): number => perk.base + perk.step * Math.max(0, k)
