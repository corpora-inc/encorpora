// Colours: the pieces' materials in each finish, the pool floors, and the
// four worlds around the pool. Everything is drawn in code from these.

import type { Look } from "../core/levels.ts"

/** light, base, dark, glint */
export type Tone = readonly [string, string, string, string]

export type PieceSkin = {
  readonly id: string
  readonly name: string
  /** Indexed by material: 1 glass, 2 coral, 3 shell, 4 star, 5 kelp, 6 mussel, 7 bubble. */
  readonly tones: readonly Tone[]
}

const T = (a: string, b: string, c: string, d: string): Tone => [a, b, c, d]

const CRUST_TONE: Tone = T("#d8d2c4", "#a49c8c", "#6d665a", "#f4efe4")

export const PIECE_SKINS: readonly PieceSkin[] = [
  {
    id: "seaglass",
    name: "Sea glass",
    tones: [
      CRUST_TONE,
      T("#a8fff0", "#2ec9bf", "#0f7f8a", "#e6fffb"),
      T("#ffc2b0", "#ff6f61", "#c43a46", "#fff0ea"),
      T("#fffaf0", "#f0d9bd", "#c19f80", "#ffffff"),
      T("#ffd98f", "#ffa03b", "#cf5f18", "#fff4d6"),
      T("#c9f7a3", "#5cc768", "#257f45", "#f0ffe2"),
      T("#c6c0ff", "#7069ea", "#3a33a3", "#ece9ff"),
      T("#f0fcff", "#a9e8ff", "#4aa9e0", "#ffffff"),
      CRUST_TONE,
    ],
  },
  {
    id: "candy",
    name: "Candy reef",
    tones: [
      CRUST_TONE,
      T("#ffe0f4", "#ff9ad5", "#d4549f", "#fff5fb"),
      T("#fff2b8", "#ffd84f", "#d79e12", "#fffbe6"),
      T("#e2fff4", "#9ff2d2", "#3fb894", "#f6fffb"),
      T("#ffd9c8", "#ff9e7a", "#d65a3a", "#fff3ee"),
      T("#e8dcff", "#b896ff", "#7c55d6", "#f7f2ff"),
      T("#d4f2ff", "#86d3ff", "#3a92d6", "#f2fbff"),
      T("#fff6fd", "#ffd1f0", "#e48ac8", "#ffffff"),
      CRUST_TONE,
    ],
  },
  {
    id: "moonstone",
    name: "Moonstone",
    tones: [
      CRUST_TONE,
      T("#e6f0ff", "#9fb8e8", "#566fa8", "#ffffff"),
      T("#efe6ff", "#b9a6e8", "#6f5aa8", "#ffffff"),
      T("#f4f6fa", "#d4dae6", "#8d97ad", "#ffffff"),
      T("#e0f6ff", "#93cfe8", "#4a8aa8", "#ffffff"),
      T("#e2fff6", "#9fe0cc", "#4f9c88", "#ffffff"),
      T("#e9e6ff", "#a39fe0", "#5a55a0", "#ffffff"),
      T("#f8fbff", "#d8e6ff", "#94aee0", "#ffffff"),
      CRUST_TONE,
    ],
  },
  {
    id: "ember",
    name: "Ember glass",
    tones: [
      CRUST_TONE,
      T("#ffd1a8", "#ff7a3a", "#b83a12", "#fff0e0"),
      T("#ffb0b0", "#ff4a5a", "#a81e3a", "#ffe6e6"),
      T("#fff0c4", "#ffcf5a", "#c98a18", "#fffbe8"),
      T("#ffe6a0", "#ffb52e", "#c26a0a", "#fff8de"),
      T("#ffc6d6", "#ff7aa0", "#b83a64", "#fff0f4"),
      T("#e8b8ff", "#b45cff", "#6a1fb0", "#f8eaff"),
      T("#fff2e0", "#ffd0a0", "#e08a4a", "#ffffff"),
      CRUST_TONE,
    ],
  },
  {
    id: "aurora",
    name: "Aurora",
    tones: [
      CRUST_TONE,
      T("#b8fff0", "#3ff0c0", "#1a9a8a", "#eafff9"),
      T("#e0b8ff", "#a35cff", "#5a22b0", "#f6eaff"),
      T("#c8fff0", "#7affd0", "#2ab08a", "#f0fffa"),
      T("#b8e8ff", "#4ac0ff", "#1a6ab0", "#e8f8ff"),
      T("#e8ffb8", "#b4f04a", "#6a9a1a", "#f8ffe8"),
      T("#ffb8f0", "#ff5ad4", "#b01a8a", "#ffeafa"),
      T("#eaffff", "#a0fff4", "#40c8d8", "#ffffff"),
      CRUST_TONE,
    ],
  },
  {
    id: "gold",
    name: "Golden",
    tones: [
      CRUST_TONE,
      T("#fff4c0", "#ffd04a", "#b8860b", "#fffbe8"),
      T("#ffe6b0", "#f2b03a", "#a86a0a", "#fff6e0"),
      T("#fffbe6", "#ffe8a0", "#c9a040", "#ffffff"),
      T("#fff0b0", "#ffc83a", "#b07a0a", "#fffae0"),
      T("#f8ffc0", "#e0e04a", "#9a9a1a", "#fdffe8"),
      T("#ffe8c8", "#f0b878", "#a8703a", "#fff6ea"),
      T("#fffdf0", "#fff0b8", "#e0c060", "#ffffff"),
      CRUST_TONE,
    ],
  },
  {
    id: "opal",
    name: "Opal",
    tones: [
      CRUST_TONE,
      T("#e6fff8", "#a8ece0", "#5a9fae", "#ffffff"),
      T("#ffe4ee", "#ffb0cc", "#b86a98", "#ffffff"),
      T("#fffdf6", "#f4ecdc", "#b4a4b8", "#ffffff"),
      T("#fff0d2", "#ffce94", "#b88a6a", "#ffffff"),
      T("#ecffd8", "#bfe8a0", "#6a9f7a", "#ffffff"),
      T("#ece4ff", "#bcaaf6", "#6f62b0", "#ffffff"),
      T("#f8fdff", "#d2f0ff", "#8ab4d8", "#ffffff"),
      CRUST_TONE,
    ],
  },
  {
    id: "nightsea",
    name: "Night sea",
    tones: [
      CRUST_TONE,
      T("#4af0e8", "#0f8f9c", "#06404e", "#d8fffc"),
      T("#ff7a9a", "#a8264e", "#520f2c", "#ffe0e8"),
      T("#c8d4f0", "#7484b0", "#36426a", "#ffffff"),
      T("#ffc45a", "#b06a12", "#5a3206", "#fff2d0"),
      T("#7af09a", "#1f8a4a", "#0c4426", "#e0ffe8"),
      T("#a48cff", "#4c34b8", "#221460", "#ece6ff"),
      T("#b8f0ff", "#4a9ccc", "#1c5280", "#ffffff"),
      CRUST_TONE,
    ],
  },
]

export type PoolSkin = {
  readonly id: string
  readonly name: string
  /** Sand light and dark, the water's tint over it, the groove between cells, the rim stone. */
  readonly sand: readonly [string, string]
  readonly water: string
  readonly groove: string
  readonly rim: readonly [string, string, string]
  readonly speck: string
}

export const POOL_SKINS: readonly PoolSkin[] = [
  { id: "sandy", name: "Sandy", sand: ["#f7e6bd", "#e6c88e"], water: "rgba(90, 210, 220, 0.22)", groove: "rgba(150, 110, 60, 0.18)", rim: ["#c9b9a0", "#8f7e66", "#5a4c3c"], speck: "rgba(255,255,255,0.55)" },
  { id: "twilight", name: "Twilight", sand: ["#e7d8f2", "#c6add8"], water: "rgba(120, 90, 220, 0.22)", groove: "rgba(90, 60, 130, 0.2)", rim: ["#b4a6c8", "#7d6d96", "#4a3d5e"], speck: "rgba(255,240,255,0.6)" },
  { id: "lagoon", name: "Lagoon", sand: ["#fbf7ea", "#ece0c0"], water: "rgba(30, 220, 230, 0.3)", groove: "rgba(60, 140, 150, 0.16)", rim: ["#e0d6c0", "#a89c80", "#6a604c"], speck: "rgba(255,255,255,0.7)" },
  { id: "frost", name: "Frost", sand: ["#eef8ff", "#c8e2f4"], water: "rgba(120, 190, 255, 0.24)", groove: "rgba(80, 130, 180, 0.18)", rim: ["#d0e4f2", "#8fb0c8", "#557088"], speck: "rgba(255,255,255,0.8)" },
  { id: "rosy", name: "Rosy", sand: ["#ffe6e2", "#f7bfc4"], water: "rgba(255, 140, 170, 0.16)", groove: "rgba(170, 70, 90, 0.16)", rim: ["#f0c4b8", "#b87a78", "#744a54"], speck: "rgba(255,255,255,0.75)" },
  { id: "mossy", name: "Mossy", sand: ["#e6efc0", "#b9cf8a"], water: "rgba(60, 170, 110, 0.18)", groove: "rgba(70, 100, 40, 0.18)", rim: ["#a8b88a", "#6a7d52", "#3c4a30"], speck: "rgba(255,255,230,0.6)" },
  { id: "amber", name: "Amber", sand: ["#ffe2a8", "#f2b865"], water: "rgba(255, 170, 60, 0.16)", groove: "rgba(140, 80, 20, 0.18)", rim: ["#d8a868", "#96683a", "#5a3a20"], speck: "rgba(255,250,220,0.7)" },
  { id: "starry", name: "Starry", sand: ["#2c3566", "#1c2148"], water: "rgba(80, 120, 255, 0.18)", groove: "rgba(0, 0, 20, 0.3)", rim: ["#5a6494", "#3a4270", "#1e2448"], speck: "rgba(255,250,210,0.9)" },
]

export type SplashSkin = { readonly id: string; readonly name: string }

export const SPLASH_SKINS: readonly SplashSkin[] = [
  { id: "bubbles", name: "Bubbles" },
  { id: "sparkle", name: "Sparkle" },
  { id: "fish", name: "Fish school" },
  { id: "snow", name: "Sea snow" },
  { id: "embers", name: "Glow sparks" },
  { id: "gold", name: "Gold dust" },
  { id: "petals", name: "Petals" },
  { id: "rainbow", name: "Rainbow" },
]

/** What stands along the edges of a place. */
export type Deco = "grass" | "coral" | "boulders" | "kelp" | "stars" | "wreck" | "ice" | "vents" | "whales"

export type Scenery = {
  readonly kind: Deco
  /** Sky-to-floor gradient of the water around the pool. */
  readonly water: readonly [string, string, string]
  /** Light shafts and their strength. */
  readonly rays: string
  readonly floor: string
  readonly deco: string
  readonly deco2: string
  readonly ink: string
}

export const SCENERY: Record<Look, Scenery> = {
  shallows: { kind: "grass", water: ["#7fe8ef", "#2fb5c9", "#127c9c"], rays: "rgba(255, 255, 230, 0.16)", floor: "#e9cf98", deco: "#ff9a7a", deco2: "#3fc08a", ink: "#0d3b52" },
  garden: { kind: "coral", water: ["#8fd8ff", "#3a8fe0", "#1c4fa8"], rays: "rgba(255, 220, 255, 0.14)", floor: "#e8c8d0", deco: "#ff6fa8", deco2: "#ffb347", ink: "#14234f" },
  bay: { kind: "boulders", water: ["#9cc4cc", "#4d7f94", "#24485e"], rays: "rgba(230, 245, 255, 0.12)", floor: "#a89c88", deco: "#6d665a", deco2: "#d8d2c4", ink: "#152a36" },
  kelp: { kind: "kelp", water: ["#3a3f8f", "#1f2366", "#0c0f38"], rays: "rgba(200, 210, 255, 0.10)", floor: "#2a2a58", deco: "#2f8a5a", deco2: "#7affd8", ink: "#070a24" },
  sunset: { kind: "stars", water: ["#ffc48a", "#e8788a", "#7a3f8f"], rays: "rgba(255, 240, 200, 0.16)", floor: "#e8a878", deco: "#ffe08a", deco2: "#c2477a", ink: "#3a1738" },
  wreck: { kind: "wreck", water: ["#8fc9b0", "#3c8378", "#173f48"], rays: "rgba(240, 255, 220, 0.12)", floor: "#a8936a", deco: "#6b4a30", deco2: "#a87a4a", ink: "#142a2a" },
  ice: { kind: "ice", water: ["#e2f6ff", "#8cc8ec", "#3f7fc0"], rays: "rgba(255, 255, 255, 0.18)", floor: "#dcecf6", deco: "#ffffff", deco2: "#b4e2fa", ink: "#17385e" },
  trench: { kind: "vents", water: ["#1d4a78", "#12284f", "#060d24"], rays: "rgba(140, 200, 255, 0.07)", floor: "#1f2f4a", deco: "#2c3d5c", deco2: "#7fe8ff", ink: "#040816" },
  forest: { kind: "kelp", water: ["#c6ec9a", "#4fae6e", "#14584c"], rays: "rgba(255, 255, 210, 0.16)", floor: "#8fa860", deco: "#1f7a46", deco2: "#c8f08a", ink: "#0c3226" },
  open: { kind: "whales", water: ["#a8e2ff", "#2f86d8", "#123f94"], rays: "rgba(255, 255, 255, 0.15)", floor: "#c8b890", deco: "#1d5fb0", deco2: "#ffffff", ink: "#0c2452" },
}

export const pieceSkin = (id: string): PieceSkin => PIECE_SKINS.find((s) => s.id === id) ?? (PIECE_SKINS[0] as PieceSkin)
export const poolSkin = (id: string): PoolSkin => POOL_SKINS.find((s) => s.id === id) ?? (POOL_SKINS[0] as PoolSkin)
