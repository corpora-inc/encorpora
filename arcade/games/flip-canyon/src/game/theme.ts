// Each world's look: a small palette per light and dark scheme. Everything
// drawn takes its colours from here, so a world reads as one place.

export type Look = "canyon" | "frost" | "moon"
export type Scheme = "light" | "dark"

export type Palette = {
  readonly sky: readonly [string, string, string]
  /** Sun, moon or planet. */
  readonly orb: string
  readonly orbGlow: string
  readonly stars: boolean
  /** Far to near. */
  readonly layers: readonly [string, string, string]
  readonly layerRim: readonly [string, string, string]
  readonly ground: string
  readonly strata: readonly [string, string]
  readonly crust: string
  readonly crustLight: string
  readonly outline: string
  readonly ice: string
  readonly iceShine: string
  /** Dust kicked up by tyres, and landing chunks. */
  readonly dust: string
  readonly chunk: string
  /** Props. */
  readonly plant: string
  readonly plantDark: string
  readonly rock: string
  readonly rockDark: string
  readonly accent: string
  /** Text and controls over the scene. */
  readonly ink: string
  readonly inkSoft: string
  readonly panel: string
}

const OUTLINE = "#1f1a2e"

export const PALETTES: Record<Look, Record<Scheme, Palette>> = {
  canyon: {
    light: {
      sky: ["#6fc3e8", "#b6e0ee", "#ffe1ac"],
      orb: "#fff4cf",
      orbGlow: "rgba(255, 236, 170, 0.55)",
      stars: false,
      layers: ["#efb48a", "#df8656", "#c2603a"],
      layerRim: ["#f6caa4", "#ec9d6c", "#d7774b"],
      ground: "#c35d36",
      strata: ["#a94a2a", "#db7a48"],
      crust: "#f5bd5f",
      crustLight: "#ffe09a",
      outline: OUTLINE,
      ice: "#a9ecff",
      iceShine: "#ffffff",
      dust: "#f2c48a",
      chunk: "#b4552f",
      plant: "#4f9e58",
      plantDark: "#357441",
      rock: "#a9532f",
      rockDark: "#7d3a20",
      accent: "#ffcf3f",
      ink: "#2a1a24",
      inkSoft: "#6b4a4a",
      panel: "rgba(255, 247, 232, 0.94)",
    },
    dark: {
      sky: ["#191640", "#4a2c63", "#b05a5e"],
      orb: "#ffe8c2",
      orbGlow: "rgba(255, 196, 160, 0.35)",
      stars: true,
      layers: ["#5a2f5a", "#6e3150", "#843a45"],
      layerRim: ["#74416f", "#894262", "#a04c52"],
      ground: "#7a3226",
      strata: ["#61281f", "#93432e"],
      crust: "#d98c4c",
      crustLight: "#f2b36b",
      outline: "#140f1f",
      ice: "#8fd9f2",
      iceShine: "#e8fbff",
      dust: "#c88a62",
      chunk: "#6d2b1f",
      plant: "#3f7d4c",
      plantDark: "#2a5636",
      rock: "#6e3224",
      rockDark: "#4b2018",
      accent: "#ffc94a",
      ink: "#fff3e6",
      inkSoft: "#e0bfb4",
      panel: "rgba(36, 22, 44, 0.94)",
    },
  },
  frost: {
    light: {
      sky: ["#7fc4f2", "#c6e8fb", "#f2fbff"],
      orb: "#fffbe8",
      orbGlow: "rgba(255, 252, 230, 0.6)",
      stars: false,
      layers: ["#cfe0f2", "#a7c3e3", "#7aa2d0"],
      layerRim: ["#f5fbff", "#e6f2ff", "#d6e8fb"],
      ground: "#5d8fc6",
      strata: ["#4a77ab", "#79a9dc"],
      crust: "#ffffff",
      crustLight: "#ffffff",
      outline: "#1d2f55",
      ice: "#8ff0ff",
      iceShine: "#ffffff",
      dust: "#ffffff",
      chunk: "#dcecff",
      plant: "#2f7a6a",
      plantDark: "#1f5649",
      rock: "#6f87a8",
      rockDark: "#4f6584",
      accent: "#ff6b6b",
      ink: "#14233f",
      inkSoft: "#4c6286",
      panel: "rgba(246, 251, 255, 0.95)",
    },
    dark: {
      sky: ["#081430", "#14305a", "#25527a"],
      orb: "#f2f6ff",
      orbGlow: "rgba(190, 220, 255, 0.3)",
      stars: true,
      layers: ["#1d3557", "#24446b", "#2d5683"],
      layerRim: ["#4f7aa8", "#5d8bbd", "#6d9dcf"],
      ground: "#2f5b8c",
      strata: ["#244a75", "#3d6da0"],
      crust: "#e4f1ff",
      crustLight: "#ffffff",
      outline: "#0b1630",
      ice: "#6fe3f7",
      iceShine: "#e6fdff",
      dust: "#dceaff",
      chunk: "#a8c6e8",
      plant: "#25665a",
      plantDark: "#17463e",
      rock: "#4e6488",
      rockDark: "#354866",
      accent: "#ff7a7a",
      ink: "#eef6ff",
      inkSoft: "#aac2e2",
      panel: "rgba(14, 28, 54, 0.95)",
    },
  },
  moon: {
    light: {
      sky: ["#3b2f86", "#7a5fc4", "#e2b8f0"],
      orb: "#ffd59a",
      orbGlow: "rgba(255, 200, 150, 0.4)",
      stars: true,
      layers: ["#9d8fd6", "#8576c2", "#6c5eaa"],
      layerRim: ["#c3b8f0", "#a99de0", "#8f81c8"],
      ground: "#7b70ad",
      strata: ["#665c96", "#968cc6"],
      crust: "#d8d2f4",
      crustLight: "#f3f0ff",
      outline: "#231c48",
      ice: "#9ff6e6",
      iceShine: "#ffffff",
      dust: "#e6e0ff",
      chunk: "#a59bd6",
      plant: "#55e0c4",
      plantDark: "#2fa58f",
      rock: "#8a80bd",
      rockDark: "#665c98",
      accent: "#5cf2d0",
      ink: "#f6f2ff",
      inkSoft: "#d7cdf5",
      panel: "rgba(38, 30, 78, 0.95)",
    },
    dark: {
      sky: ["#070818", "#141235", "#2c1f57"],
      orb: "#ffcf8a",
      orbGlow: "rgba(255, 190, 120, 0.25)",
      stars: true,
      layers: ["#2b2454", "#352c66", "#41367a"],
      layerRim: ["#4b4180", "#584c93", "#6758a8"],
      ground: "#4d4580",
      strata: ["#3d366b", "#625a98"],
      crust: "#aea6dc",
      crustLight: "#d6d0f5",
      outline: "#0d0a22",
      ice: "#6fe9d6",
      iceShine: "#dafff8",
      dust: "#bdb5e6",
      chunk: "#6f66a6",
      plant: "#3fd0b2",
      plantDark: "#22917c",
      rock: "#5d5594",
      rockDark: "#433c72",
      accent: "#5cf2d0",
      ink: "#f2efff",
      inkSoft: "#bfb6e8",
      panel: "rgba(20, 16, 46, 0.95)",
    },
  },
}

export const paletteOf = (look: Look, scheme: Scheme): Palette => PALETTES[look][scheme]

/**
 * Paints for the buggy. `stripe` is drawn over the body; `trim` on the cage and
 * bumpers. Every paint is earned by play at `stars`; `sku`, where the host
 * sells it, buys it sooner.
 */
export type Paint = { readonly id: string; readonly name: string; readonly body: string; readonly shade: string; readonly stripe: string; readonly trim: string; readonly stars: number; readonly sku: string | null; readonly pattern?: "stars" | "chrome" | "flames" }

export const PAINTS: readonly Paint[] = [
  { id: "tomato", name: "Tomato", body: "#ff5a3c", shade: "#d23d25", stripe: "#fff1d6", trim: "#ffd23f", stars: 0, sku: null },
  { id: "sky", name: "Sky", body: "#3fa7ff", shade: "#2477cf", stripe: "#ffffff", trim: "#ffd23f", stars: 0, sku: null },
  { id: "lime", name: "Lime", body: "#8be04e", shade: "#5aa52c", stripe: "#1f3d16", trim: "#ffffff", stars: 4, sku: "paint-lime" },
  { id: "grape", name: "Grape", body: "#9b5cff", shade: "#6c35d1", stripe: "#ffd6ff", trim: "#5cf2d0", stars: 10, sku: "paint-grape" },
  { id: "bubblegum", name: "Bubblegum", body: "#ff7fbf", shade: "#e04b96", stripe: "#ffffff", trim: "#7fe6ff", stars: 16, sku: "paint-bubblegum" },
  { id: "midnight", name: "Midnight", body: "#2b2d5c", shade: "#181a3a", stripe: "#ffcf3f", trim: "#ff6b6b", stars: 24, sku: "paint-midnight" },
  { id: "flames", name: "Hot Rod", body: "#2a2633", shade: "#16141c", stripe: "#ff8a2a", trim: "#ffcf3f", stars: 32, sku: "paint-flames", pattern: "flames" },
  { id: "chrome", name: "Chrome", body: "#d9e1ea", shade: "#9aa7b6", stripe: "#ffffff", trim: "#3a4656", stars: 44, sku: "paint-chrome", pattern: "chrome" },
  { id: "galaxy", name: "Galaxy", body: "#3b1f7a", shade: "#22104d", stripe: "#ff8af0", trim: "#5cf2d0", stars: 60, sku: "paint-galaxy", pattern: "stars" },
]

/** Wheel sets, earned like paints: by play at `stars`, sooner with `sku` where the host sells it. */
export type WheelSet = { readonly id: string; readonly name: string; readonly hub: string; readonly tyre: string; readonly spokes: number; readonly stars: number; readonly sku: string | null; readonly style: "spokes" | "star" | "daisy" | "gold" }

export const WHEELS: readonly WheelSet[] = [
  { id: "classic", name: "Classic", hub: "#ffd23f", tyre: "#2b2734", spokes: 5, stars: 0, sku: null, style: "spokes" },
  { id: "star", name: "Star", hub: "#ffffff", tyre: "#2b2734", spokes: 5, stars: 8, sku: "wheels-star", style: "star" },
  { id: "daisy", name: "Daisy", hub: "#ff9ad5", tyre: "#2b2734", spokes: 8, stars: 20, sku: "wheels-daisy", style: "daisy" },
  { id: "gold", name: "Gold", hub: "#ffcc33", tyre: "#3a2a12", spokes: 6, stars: 52, sku: "wheels-gold", style: "gold" },
]

/**
 * Stickers are earned by play: levels finished or stunts landed. A chest (a
 * problem solved) gives the next one sooner. None is ever sold.
 */
export type Earn = { readonly levels: number } | { readonly stunts: number } | null
export type Decal = { readonly id: string; readonly name: string; readonly earn: Earn }
export const DECALS: readonly Decal[] = [
  { id: "none", name: "None", earn: null },
  { id: "bolt", name: "Bolt", earn: { levels: 2 } },
  { id: "star", name: "Star", earn: { stunts: 10 } },
  { id: "heart", name: "Heart", earn: { levels: 6 } },
  { id: "number", name: "Number 7", earn: { stunts: 40 } },
  { id: "paw", name: "Paw", earn: { levels: 12 } },
]
