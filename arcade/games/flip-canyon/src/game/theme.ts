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

/** Hue, saturation, lightness. */
const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`
type Wash = {
  /** Hue and saturation of the rock, and of what lies on it. */
  readonly rock: readonly [number, number]
  readonly crust: readonly [number, number]
  /** The sky from top to horizon, by hue. */
  readonly sky: readonly [number, number, number]
  readonly plant: number
  readonly accent: string
}
/** A place in its own colours: the light and the dark of it from a few hues, at the same steps as the worlds'. */
function washed({ rock: [r, rs], crust: [c, cs], sky, plant, accent }: Wash): Record<Scheme, Partial<Palette>> {
  return {
    light: {
      sky: [hsl(sky[0], 72, 66), hsl(sky[1], 78, 80), hsl(sky[2], 92, 87)],
      layers: [hsl(r, rs * 0.7, 76), hsl(r, rs * 0.75, 65), hsl(r, rs * 0.8, 53)],
      layerRim: [hsl(r, rs * 0.7, 85), hsl(r, rs * 0.75, 74), hsl(r, rs * 0.8, 62)],
      ground: hsl(r, rs, 41),
      strata: [hsl(r, rs, 33), hsl(r, rs, 51)],
      crust: hsl(c, cs, 72),
      crustLight: hsl(c, cs, 86),
      dust: hsl(c, cs, 84),
      chunk: hsl(r, rs, 36),
      plant: hsl(plant, 48, 45),
      plantDark: hsl(plant, 50, 31),
      rock: hsl(r, rs * 0.8, 37),
      rockDark: hsl(r, rs * 0.8, 26),
      accent,
    },
    dark: {
      sky: [hsl(sky[0], 55, 14), hsl(sky[1], 45, 27), hsl(sky[2], 50, 48)],
      layers: [hsl(r, rs * 0.55, 27), hsl(r, rs * 0.6, 32), hsl(r, rs * 0.65, 38)],
      layerRim: [hsl(r, rs * 0.55, 39), hsl(r, rs * 0.6, 44), hsl(r, rs * 0.65, 50)],
      ground: hsl(r, rs * 0.85, 26),
      strata: [hsl(r, rs * 0.85, 19), hsl(r, rs * 0.85, 35)],
      crust: hsl(c, cs * 0.8, 64),
      crustLight: hsl(c, cs * 0.8, 78),
      dust: hsl(c, cs * 0.6, 72),
      chunk: hsl(r, rs * 0.85, 24),
      plant: hsl(plant, 45, 38),
      plantDark: hsl(plant, 48, 25),
      rock: hsl(r, rs * 0.7, 29),
      rockDark: hsl(r, rs * 0.7, 18),
      accent,
    },
  }
}
/** The places the wild canyons find (`FINDS` in wild.ts), over the world each belongs to. */
export const PLACES: Readonly<Record<string, Record<Scheme, Partial<Palette>>>> = {
  blossom: washed({ rock: [318, 38], crust: [338, 95], sky: [200, 300, 340], plant: 335, accent: "#ff6f9f" }),
  jungle: washed({ rock: [150, 42], crust: [88, 72], sky: [168, 140, 62], plant: 104, accent: "#ffcf3f" }),
  lagoon: washed({ rock: [186, 58], crust: [44, 85], sky: [222, 196, 168], plant: 14, accent: "#ff8a5c" }),
  ember: washed({ rock: [352, 34], crust: [18, 96], sky: [352, 14, 38], plant: 28, accent: "#ff6b2c" }),
  candy: washed({ rock: [282, 52], crust: [168, 72], sky: [262, 320, 48], plant: 345, accent: "#ffd23f" }),
  golden: washed({ rock: [32, 62], crust: [50, 96], sky: [212, 40, 46], plant: 22, accent: "#d9483a" }),
  nightgarden: washed({ rock: [258, 46], crust: [132, 66], sky: [242, 268, 300], plant: 152, accent: "#c6ff6b" }),
  lavender: washed({ rock: [262, 36], crust: [274, 82], sky: [232, 262, 24], plant: 96, accent: "#ffb347" }),
}
const placed = new Map<string, Palette>()

export function paletteOf(look: Look, scheme: Scheme, place?: string): Palette {
  const base = PALETTES[look][scheme]
  if (place === undefined || !PLACES[place]) return base
  const key = `${look}:${scheme}:${place}`
  const known = placed.get(key) ?? { ...base, ...PLACES[place][scheme] }
  placed.set(key, known)
  return known
}

/**
 * Paints for the buggy. `stripe` is drawn over the body; `trim` on the cage and
 * bumpers. Every paint is earned by play at `stars`; `sku`, where the host
 * sells it, buys it sooner. `wilds` ones are earned by stars won in the wild canyons.
 */
export type Paint = { readonly id: string; readonly name: string; readonly body: string; readonly shade: string; readonly stripe: string; readonly trim: string; readonly stars: number; readonly sku: string | null; readonly wilds?: number; readonly pattern?: "stars" | "chrome" | "flames" }

export const PAINTS: Paint[] = [
  { id: "tomato", name: "Tomato", body: "#ff5a3c", shade: "#d23d25", stripe: "#fff1d6", trim: "#ffd23f", stars: 0, sku: null },
  { id: "sky", name: "Sky", body: "#3fa7ff", shade: "#2477cf", stripe: "#ffffff", trim: "#ffd23f", stars: 0, sku: null },
  { id: "lime", name: "Lime", body: "#8be04e", shade: "#5aa52c", stripe: "#1f3d16", trim: "#ffffff", stars: 4, sku: "paint-lime" },
  { id: "grape", name: "Grape", body: "#9b5cff", shade: "#6c35d1", stripe: "#ffd6ff", trim: "#5cf2d0", stars: 10, sku: "paint-grape" },
  { id: "bubblegum", name: "Bubblegum", body: "#ff7fbf", shade: "#e04b96", stripe: "#ffffff", trim: "#7fe6ff", stars: 16, sku: "paint-bubblegum" },
  { id: "midnight", name: "Midnight", body: "#2b2d5c", shade: "#181a3a", stripe: "#ffcf3f", trim: "#ff6b6b", stars: 24, sku: "paint-midnight" },
  { id: "flames", name: "Hot Rod", body: "#2a2633", shade: "#16141c", stripe: "#ff8a2a", trim: "#ffcf3f", stars: 32, sku: "paint-flames", pattern: "flames" },
  { id: "chrome", name: "Chrome", body: "#d9e1ea", shade: "#9aa7b6", stripe: "#ffffff", trim: "#3a4656", stars: 44, sku: "paint-chrome", pattern: "chrome" },
  { id: "galaxy", name: "Galaxy", body: "#3b1f7a", shade: "#22104d", stripe: "#ff8af0", trim: "#5cf2d0", stars: 60, sku: "paint-galaxy", pattern: "stars" },
  // Earned in the wild canyons, one after another.
  { id: "sunset", name: "Sunset", body: "#ff8a5c", shade: "#d9603a", stripe: "#ffe08a", trim: "#7a3cff", stars: 0, sku: null, wilds: 2 },
  { id: "mint", name: "Mint", body: "#8ff0c8", shade: "#4fbf96", stripe: "#ffffff", trim: "#ff7fbf", stars: 0, sku: null, wilds: 5 },
  { id: "bee", name: "Bee", body: "#ffd23f", shade: "#d9a21a", stripe: "#2b2734", trim: "#2b2734", stars: 0, sku: null, wilds: 9 },
  { id: "ocean", name: "Ocean", body: "#1fb5c9", shade: "#127f94", stripe: "#e6fdff", trim: "#ffcf3f", stars: 0, sku: null, wilds: 14 },
  { id: "cocoa", name: "Cocoa", body: "#8a5a3c", shade: "#5f3a24", stripe: "#ffe1c4", trim: "#ff9ad5", stars: 0, sku: null, wilds: 20 },
  { id: "cherry", name: "Cherry", body: "#d81e4a", shade: "#9c0f31", stripe: "#ffffff", trim: "#8be04e", stars: 0, sku: null, wilds: 28 },
  { id: "cloud", name: "Cloud", body: "#f4f8ff", shade: "#b9c8de", stripe: "#7fc4f2", trim: "#ff6b6b", stars: 0, sku: null, wilds: 38 },
  { id: "forest", name: "Forest", body: "#2f7a4a", shade: "#1c5231", stripe: "#ffe14d", trim: "#e8c08a", stars: 0, sku: null, wilds: 50 },
  { id: "lava", name: "Lava", body: "#5a1420", shade: "#370a12", stripe: "#ff6b2c", trim: "#ffcf3f", stars: 0, sku: null, wilds: 64 },
  { id: "ice", name: "Ice", body: "#a9ecff", shade: "#63bfe0", stripe: "#ffffff", trim: "#3b5bdb", stars: 0, sku: null, wilds: 80 },
  { id: "peacock", name: "Peacock", body: "#1d6fa8", shade: "#114a75", stripe: "#5cf2d0", trim: "#9b5cff", stars: 0, sku: null, wilds: 100 },
  { id: "melon", name: "Melon", body: "#ff6f7d", shade: "#d5475a", stripe: "#2f7a4a", trim: "#8be04e", stars: 0, sku: null, wilds: 125 },
  { id: "royal", name: "Royal", body: "#4b2fd6", shade: "#2f1b96", stripe: "#ffcf3f", trim: "#ffffff", stars: 0, sku: null, wilds: 150 },
  { id: "storm", name: "Storm", body: "#5b6780", shade: "#3c465c", stripe: "#ffe14d", trim: "#9ff6e6", stars: 0, sku: null, wilds: 180 },
  { id: "coral", name: "Coral", body: "#ff9a8a", shade: "#dc6a5c", stripe: "#fff1d6", trim: "#1fb5c9", stars: 0, sku: null, wilds: 210 },
  { id: "aurora", name: "Aurora", body: "#145a5a", shade: "#0b3a3c", stripe: "#7dffb0", trim: "#c08aff", stars: 0, sku: null, wilds: 240 },
  { id: "legend", name: "Legend", body: "#1b1730", shade: "#0e0b1d", stripe: "#ffd23f", trim: "#ff5a7a", stars: 0, sku: null, wilds: 270 },
]

/** Past the named ones the wild canyons go on winning paints, each a new colour. */
const FIRST = ["Dusk", "Moss", "Plum", "Sand", "Berry", "Teal"]
const SECOND = ["Comet", "Meadow", "Ember", "River", "Candy"]
const LAST_NAMED = 270
for (let k = 0; k < FIRST.length * SECOND.length; k++) {
  const hue = Math.round(k * 137.5 + 20) % 360
  PAINTS.push({
    id: `wild-${k + 1}`,
    name: `${FIRST[k % FIRST.length]} ${SECOND[k % SECOND.length]}`,
    body: `hsl(${hue} 72% ${k % 3 === 0 ? 38 : 58}%)`,
    shade: `hsl(${hue} 70% ${k % 3 === 0 ? 24 : 42}%)`,
    stripe: `hsl(${(hue + 150) % 360} 90% 82%)`,
    trim: `hsl(${(hue + 210) % 360} 80% 62%)`,
    stars: 0,
    sku: null,
    wilds: LAST_NAMED + 45 * (k + 1),
  })
}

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
