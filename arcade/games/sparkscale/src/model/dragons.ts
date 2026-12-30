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
  /** A guest of one of the garden's pools (its wing id): it bathes there, not in the main line. */
  readonly pool?: string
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
  // Kinds that come only to the high mountains, one every mountain or two past the tenth.
  { id: "lava", name: "Lava Drake", rare: false, from: 11, weight: 2, body: "#d8432a", belly: "#ffb35a", wing: "#8a2418", horn: "#ffe9b0", feature: "flame", perk: { kind: "value", stations: [0, 1, 2], base: 2, step: 0.4 }, perkText: "Soak, Scrub and Rinse pay more" },
  { id: "jade", name: "Jade Dragon", rare: false, from: 12, weight: 2, body: "#2fa88a", belly: "#c8f5e2", wing: "#1d7a62", horn: "#fff6d0", feature: "gem", perk: { kind: "otters", base: 1.6, step: 0.15 }, perkText: "Otters work faster" },
  { id: "aurora", name: "Aurora Wyrm", rare: false, from: 13, weight: 2, body: "#5ae0c8", belly: "#e8f0ff", wing: "#8a6ae0", horn: "#ffffff", feature: "rainbow", perk: { kind: "all", base: 1.3, step: 0.05 }, perkText: "Everything pays more" },
  { id: "sunbeam", name: "Sunbeam Dragon", rare: false, from: 14, weight: 2, body: "#ffb020", belly: "#fff4c0", wing: "#ff7a20", horn: "#ffffff", feature: "star", perk: { kind: "visitors", base: 2, step: 0.2 }, perkText: "Visitors come more often" },
  { id: "shadow", name: "Shadow Dragon", rare: false, from: 16, weight: 2, body: "#3a3a52", belly: "#9a9ab8", wing: "#202030", horn: "#c8f0ff", feature: "stars", perk: { kind: "away", base: 1.6, step: 0.1 }, perkText: "More pearls while away" },
  { id: "opal", name: "Opal Dragon", rare: false, from: 18, weight: 2, body: "#f4e8f4", belly: "#ffffff", wing: "#d8b8e8", horn: "#9ff0ff", feature: "gem", perk: { kind: "all", base: 1.35, step: 0.05 }, perkText: "Everything pays more" },
  { id: "golden", name: "Golden Dragon", rare: true, from: 0, weight: 3, body: "#ffcc33", belly: "#fff2b0", wing: "#e6a400", horn: "#ffffff", feature: "gem", perk: { kind: "all", base: 1.5, step: 0.1 }, perkText: "Everything pays more" },
  { id: "granny", name: "Granny Smoke", rare: true, from: 0, weight: 3, body: "#a3a8c4", belly: "#eceef8", wing: "#7d83a3", horn: "#fff8e0", feature: "glasses", perk: { kind: "away", base: 2, step: 0.2 }, perkText: "More pearls while away" },
  { id: "snowball", name: "Snowball", rare: true, from: 0, weight: 3, body: "#ffffff", belly: "#eaf6ff", wing: "#cfe6f7", horn: "#ffc9dc", feature: "fluff", perk: { kind: "splash", base: 3, step: 0.3 }, perkText: "Taps splash bigger" },
  { id: "moon", name: "Moon Dragon", rare: true, from: 1, weight: 2, body: "#cfd8f2", belly: "#ffffff", wing: "#9aa6cf", horn: "#fff3b0", feature: "halo", perk: { kind: "visitors", base: 2.5, step: 0.25 }, perkText: "Visitors come more often" },
  { id: "prince", name: "Little Prince", rare: true, from: 1, weight: 2, body: "#5aa0ff", belly: "#dcecff", wing: "#2f6fd0", horn: "#ffe066", feature: "crown", perk: { kind: "otters", base: 2, step: 0.2 }, perkText: "Otters work faster" },
  { id: "crystal", name: "Crystal Dragon", rare: true, from: 2, weight: 2, body: "#9ff2e4", belly: "#effffb", wing: "#5fcbbb", horn: "#ffffff", feature: "crystal", perk: { kind: "geyserLump", base: 3, step: 0.5 }, perkText: "Geysers burst bigger" },
  { id: "rainbow", name: "Rainbow Dragon", rare: true, from: 3, weight: 1, body: "#ff7a7a", belly: "#fff6c8", wing: "#7a8cff", horn: "#ffffff", feature: "rainbow", perk: { kind: "all", base: 2, step: 0.15 }, perkText: "Everything pays more" },
  { id: "thunder", name: "Thunder King", rare: true, from: 4, weight: 1, body: "#3d3470", belly: "#b9aef5", wing: "#251e4d", horn: "#ffe36a", feature: "storm", perk: { kind: "rush", base: 2.5, step: 0.2 }, perkText: "Rushes last longer" },
  { id: "bog", name: "Marsh Dragon", rare: false, from: 3, weight: 3, body: "#8a6a44", belly: "#d8c08a", wing: "#5e4528", horn: "#f2e6c8", feature: "leaf", perk: { kind: "geyserLump", base: 1.5, step: 0.15 }, perkText: "Geysers burst bigger", pool: "mud" },
  { id: "puddle", name: "Puddle Wyrm", rare: false, from: 3, weight: 2, body: "#a08a5a", belly: "#efe0b0", wing: "#77663e", horn: "#ffffff", feature: "fin", perk: { kind: "splash", base: 1.5, step: 0.15 }, perkText: "Taps splash bigger", pool: "mud" },
  { id: "snowpuff", name: "Snow Puff", rare: false, from: 6, weight: 3, body: "#eef6ff", belly: "#ffffff", wing: "#c4dcf2", horn: "#9fd8ff", feature: "fluff", perk: { kind: "away", base: 1.5, step: 0.1 }, perkText: "More pearls while away", pool: "snow" },
  { id: "icicle", name: "Icicle Drake", rare: false, from: 6, weight: 2, body: "#9fd8ff", belly: "#e9fbff", wing: "#5fa8d8", horn: "#ffffff", feature: "crystal", perk: { kind: "geyserSpeed", base: 1.5, step: 0.1 }, perkText: "Geysers fill faster", pool: "snow" },
  { id: "comet", name: "Comet Dragon", rare: false, from: 9, weight: 3, body: "#ff9a5a", belly: "#fff0c8", wing: "#e0603a", horn: "#fff6a0", feature: "star", perk: { kind: "rush", base: 1.5, step: 0.1 }, perkText: "Rushes last longer", pool: "star" },
  { id: "nebula", name: "Nebula Wyrm", rare: false, from: 9, weight: 2, body: "#7a5ad0", belly: "#e0d4ff", wing: "#4a3a98", horn: "#ffe36a", feature: "stars", perk: { kind: "all", base: 1.2, step: 0.05 }, perkText: "Everything pays more", pool: "star" },
]

/** The kinds that bathe in the main line. */
export const COMMONS: readonly Species[] = SPECIES.filter((s) => !s.rare && s.pool === undefined)
/** The kinds that bathe in a garden pool. */
export const POOL_GUESTS: readonly Species[] = SPECIES.filter((s) => s.pool !== undefined)
export const RARES: readonly Species[] = SPECIES.filter((s) => s.rare)

export function speciesById(id: string): Species | null {
  return SPECIES.find((s) => s.id === id) ?? null
}

/** A pool's guests. */
export const guestsOf = (pool: string): readonly Species[] => POOL_GUESTS.filter((s) => s.pool === pool)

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

/**
 * The collection's second layer: a kind met often enough sparkles for good,
 * and leaves a keepsake (its statue) at the springs. Rares count greetings;
 * the others count baths, so the first kinds sparkle first and the last ones
 * take a long time.
 */
export function sparkleAt(species: Species): number {
  if (species.rare) return SPARKLE_GREETS
  if (species.pool !== undefined) return SPARKLE_POOL * 3 ** (POOL_GUESTS.indexOf(species) % 2)
  // The kinds of the high mountains come late and sparkle sooner after.
  const i = COMMONS.indexOf(species)
  return SPARKLE_BATHS * SPARKLE_STEP ** (species.from > 10 ? i - 9 : i)
}

/**
 * Baths for the first common kind to sparkle (each next one half as many
 * again), dips for a pool guest, greetings for a visitor. Simulated, the
 * kinds come to sparkle one by one from about the sixth visit to the
 * hundredth.
 */
export const SPARKLE_BATHS = 2.5e4
export const SPARKLE_STEP = 1.75
export const SPARKLE_POOL = 2500
export const SPARKLE_GREETS = 15

export const sparkling = (species: Species, visits: number): boolean => visits >= sparkleAt(species)

/** How far a kind is to sparkling, 0..1. */
export const sparkleProgress = (species: Species, visits: number): number => Math.min(1, Math.log1p(Math.max(0, visits)) / Math.log1p(sparkleAt(species)))
