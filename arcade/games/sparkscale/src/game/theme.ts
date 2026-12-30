// Colours: each mountain's sky and stone, the roofs, lanterns and Pip.

import { WING_TIERS } from "../model/wings.ts"

export type Palette = {
  readonly skyTop: string
  readonly skyMid: string
  readonly skyLow: string
  readonly far: string
  readonly mid: string
  readonly near: string
  readonly snow: string | null
  readonly moon: string
  readonly glow: string
  readonly water: string
  readonly waterDeep: string
  readonly deck: string
  readonly deckDark: string
  readonly stone: string
  readonly stoneDark: string
  /** Something that floats in the air: snow, fireflies, petals, stars. */
  readonly drift: "embers" | "snow" | "fireflies" | "petals" | "stars"
}

export const PALETTES: Readonly<Record<string, Palette>> = {
  ember: {
    skyTop: "#2a1847",
    skyMid: "#8a3f6b",
    skyLow: "#ff9a6b",
    far: "#6a3a6e",
    mid: "#4a2a55",
    near: "#33203f",
    snow: null,
    moon: "#ffe3a8",
    glow: "#ffb35c",
    water: "#3fc6c0",
    waterDeep: "#1f8a9a",
    deck: "#b0754a",
    deckDark: "#7a4a2e",
    stone: "#8a7d8f",
    stoneDark: "#5c5266",
    drift: "embers",
  },
  frost: {
    skyTop: "#0e1a3d",
    skyMid: "#2b4f8f",
    skyLow: "#9fd3f2",
    far: "#5f7fb5",
    mid: "#3d5a8f",
    near: "#28406b",
    snow: "#f2f8ff",
    moon: "#f4f8ff",
    glow: "#ffd98a",
    water: "#5ad6e8",
    waterDeep: "#2a8fc0",
    deck: "#a07a5a",
    deckDark: "#6b4e38",
    stone: "#9aaac4",
    stoneDark: "#62728f",
    drift: "snow",
  },
  moss: {
    skyTop: "#0f2a2a",
    skyMid: "#2f6a55",
    skyLow: "#c9e88a",
    far: "#3f7a5a",
    mid: "#2c5c45",
    near: "#1d4031",
    snow: null,
    moon: "#f6f0c0",
    glow: "#ffe07a",
    water: "#4fd1b0",
    waterDeep: "#228a7a",
    deck: "#9a7048",
    deckDark: "#634528",
    stone: "#7d8f7a",
    stoneDark: "#55664f",
    drift: "fireflies",
  },
  cloud: {
    skyTop: "#5a5aa8",
    skyMid: "#d98ab8",
    skyLow: "#ffd9b8",
    far: "#b28ac0",
    mid: "#8f6aa8",
    near: "#6a4f85",
    snow: "#fff4fa",
    moon: "#fff6d8",
    glow: "#ffcf7a",
    water: "#6ad8e0",
    waterDeep: "#3aa0c0",
    deck: "#c08a5e",
    deckDark: "#86583a",
    stone: "#b5a3c4",
    stoneDark: "#7f6e95",
    drift: "petals",
  },
  star: {
    skyTop: "#070722",
    skyMid: "#2a1a5e",
    skyLow: "#6a3a9a",
    far: "#3a2a6e",
    mid: "#281d52",
    near: "#1a1238",
    snow: null,
    moon: "#e8e4ff",
    glow: "#c9a8ff",
    water: "#6ab8ff",
    waterDeep: "#3a6ad0",
    deck: "#8a6a8a",
    deckDark: "#5a4060",
    stone: "#7a74a0",
    stoneDark: "#4f4a75",
    drift: "stars",
  },
}

/** What is laid over a roof's tiles (./roofs.ts). */
export type RoofCut = "plain" | "blossom" | "scallop" | "stars" | "dome" | "waves" | "icicles" | "scales"

export const ROOFS: Readonly<Record<string, { tile: string; edge: string; trim: string; cut: RoofCut }>> = {
  cedar: { tile: "#8a4a3a", edge: "#5e2e26", trim: "#e8b86a", cut: "plain" },
  cherry: { tile: "#e88aa8", edge: "#b45a7a", trim: "#fff0f4", cut: "blossom" },
  jade: { tile: "#3fa88a", edge: "#22705c", trim: "#f4e6a8", cut: "scallop" },
  midnight: { tile: "#2c3570", edge: "#181e48", trim: "#ffe08a", cut: "stars" },
  gold: { tile: "#f2c03a", edge: "#b48416", trim: "#fff6d0", cut: "dome" },
  coral: { tile: "#ff8f7a", edge: "#c85a50", trim: "#fff0d8", cut: "waves" },
  frost: { tile: "#a8dcf4", edge: "#5a94bc", trim: "#ffffff", cut: "icicles" },
  scale: { tile: "#4fb890", edge: "#2a7a68", trim: "#f0ffd0", cut: "scales" },
}

export const LANTERNS: Readonly<Record<string, { body: string; glow: string; kind: "paper" | "jar" | "crystal" | "star" | "rainbow" }>> = {
  paper: { body: "#ff7a4a", glow: "#ffb36a", kind: "paper" },
  firefly: { body: "#d6f2a0", glow: "#e8ff8a", kind: "jar" },
  crystal: { body: "#9ff0ff", glow: "#bff6ff", kind: "crystal" },
  star: { body: "#ffe36a", glow: "#fff0a0", kind: "star" },
  rainbow: { body: "#ff8ab0", glow: "#ffd0f0", kind: "rainbow" },
  shell: { body: "#ffc8b0", glow: "#ffe0d0", kind: "crystal" },
  petal: { body: "#ffa0c8", glow: "#ffd0e8", kind: "paper" },
  moon: { body: "#dfe8ff", glow: "#c8d8ff", kind: "star" },
}

export const PIPS: Readonly<Record<string, { body: string; belly: string; wing: string }>> = {
  teal: { body: "#3cc4b4", belly: "#d8fff4", wing: "#1f9a8c" },
  rose: { body: "#ff7aa0", belly: "#ffe6ee", wing: "#d84a78" },
  sun: { body: "#ffc23a", belly: "#fff4c8", wing: "#e0901a" },
  galaxy: { body: "#4a3a9a", belly: "#b8a8ff", wing: "#2a1f6a" },
  gold: { body: "#f6d04a", belly: "#fffbe0", wing: "#d4a020" },
  mint: { body: "#9ae8b8", belly: "#f4fff0", wing: "#5ab888" },
  snow: { body: "#f0f8ff", belly: "#ffffff", wing: "#b8d4ec" },
  sunset: { body: "#ff7a5a", belly: "#ffd890", wing: "#a84a9a" },
}

export const RAINBOW = ["#ff6b6b", "#ffb36b", "#ffe36b", "#7ee08a", "#6bc8ff", "#9a8cff"] as const

/** Station tiers by level (the model's STATION_TIERS): plain wood, painted, tiled, gilded, canopied, starlit. */
export { STATION_TIERS, stationTier } from "../model/economy.ts"

export const TIER_TRIM = ["#c9915c", "#e86a5a", "#4fc6b0", "#f2c03a", "#9ff0ff", "#d8b8ff"] as const

/** Crew sizes where a station's otters get a towel rack, a bigger one, a bench, a hut. */
export const CREW_TIERS = [10, 25, 50, 100] as const
export function crewTier(otters: number): number {
  let n = 0
  for (const m of CREW_TIERS) if (otters >= m) n++
  return n
}

/** A garden place's tiers by level. */
export function wingTier(level: number): number {
  let n = 0
  for (const m of WING_TIERS) if (level >= m) n++
  return n
}
