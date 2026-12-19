// The look of each world, and of Bobbin's wardrobe. Colours only: what is
// owned and how it is earned is in ../wardrobe.ts.

export type Look = "meadow" | "falls" | "peaks"

export type Palette = {
  /** The sky, top to horizon. */
  readonly sky: readonly [string, string, string]
  /** Far hills, then near ones. */
  readonly far: string
  readonly near: string
  readonly mist: string
  readonly mistGlow: string
  readonly cap: string
  readonly capSpot: string
  readonly capUnder: string
  readonly stem: string
  readonly petal: string
  readonly petalDeep: string
  readonly core: string
  readonly thorn: string
  readonly thornTip: string
  readonly berry: string
  readonly drop: string
  /** Stars in the sky, 0..1. */
  readonly stars: number
  readonly moon: string | null
  readonly aurora: boolean
  readonly firefly: string
}

export const PALETTES: Record<Look, Palette> = {
  meadow: {
    sky: ["#2d2160", "#b4507c", "#ffb27a"],
    far: "#6b3d78",
    near: "#41275a",
    mist: "#ffd9ea",
    mistGlow: "#ffb8d6",
    cap: "#ff6b5e",
    capSpot: "#fff1dc",
    capUnder: "#c9465a",
    stem: "#f6e3cc",
    petal: "#ffcf4a",
    petalDeep: "#ff9b3d",
    core: "#fff6c4",
    thorn: "#3b1b40",
    thornTip: "#7d3c79",
    berry: "#ff4f8b",
    drop: "#bfefff",
    stars: 0.35,
    moon: "#fff3d6",
    aurora: false,
    firefly: "#ffe9a0",
  },
  falls: {
    sky: ["#081733", "#174a78", "#3ea5a3"],
    far: "#123657",
    near: "#0b2440",
    mist: "#c4f3ff",
    mistGlow: "#7fe3ff",
    cap: "#3fd6b8",
    capSpot: "#e9fff8",
    capUnder: "#1f9c8c",
    stem: "#d9f3ee",
    petal: "#8ff3ff",
    petalDeep: "#3cc4f0",
    core: "#f2ffff",
    thorn: "#1d1435",
    thornTip: "#4b3a7d",
    berry: "#ffb347",
    drop: "#fff4b8",
    stars: 0.8,
    moon: "#e8f6ff",
    aurora: false,
    firefly: "#b8fff0",
  },
  peaks: {
    sky: ["#0f0726", "#3a1a6a", "#8a5ac8"],
    far: "#2b1352",
    near: "#1a0b37",
    mist: "#e7dcff",
    mistGlow: "#c3a8ff",
    cap: "#ff86cf",
    capSpot: "#fff0fa",
    capUnder: "#c8559f",
    stem: "#f1e4ff",
    petal: "#ffb3f1",
    petalDeep: "#e070d8",
    core: "#fff2fd",
    thorn: "#120a26",
    thornTip: "#55307f",
    berry: "#7cf5c4",
    drop: "#ffe28a",
    stars: 1,
    moon: null,
    aurora: true,
    firefly: "#ffd6f6",
  },
}

// ─── Bobbin's wardrobe: how each item looks ─────────────────────────────────

export type Fur = { readonly id: string; readonly name: string; readonly body: string; readonly belly: string; readonly ear: string; readonly freckles: string | null }
export type Hat = { readonly id: string; readonly name: string }
export type Glow = { readonly id: string; readonly name: string; readonly colors: readonly string[] }

export const FURS: readonly Fur[] = [
  { id: "cream", name: "Cream", body: "#fff0d4", belly: "#fffaf0", ear: "#ffc7a8", freckles: null },
  { id: "mint", name: "Mint", body: "#a9f0d1", belly: "#e8fff4", ear: "#6fd8b5", freckles: null },
  { id: "berry", name: "Berry", body: "#ff9cc2", belly: "#ffe3ef", ear: "#ff6fa3", freckles: null },
  { id: "sky", name: "Sky", body: "#9fd3ff", belly: "#e6f4ff", ear: "#6fb1ff", freckles: null },
  { id: "ember", name: "Ember", body: "#ffad66", belly: "#fff0dc", ear: "#ff7f4d", freckles: "#e8663a" },
  { id: "night", name: "Night", body: "#4a3f8f", belly: "#8f86d6", ear: "#322a6b", freckles: "#fff3b0" },
  { id: "gold", name: "Gold", body: "#ffd45c", belly: "#fff4c2", ear: "#f0a92e", freckles: "#fff9e0" },
]

export const HATS: readonly Hat[] = [
  { id: "none", name: "None" },
  { id: "sprout", name: "Sprout" },
  { id: "acorn", name: "Acorn" },
  { id: "flowers", name: "Flowers" },
  { id: "beanie", name: "Beanie" },
  { id: "wizard", name: "Wizard" },
  { id: "crown", name: "Crown" },
]

export const GLOWS: readonly Glow[] = [
  { id: "honey", name: "Honey", colors: ["#ffd86b"] },
  { id: "rose", name: "Rose", colors: ["#ff7fb0"] },
  { id: "aqua", name: "Aqua", colors: ["#6ff3ff"] },
  { id: "lilac", name: "Lilac", colors: ["#c9a2ff"] },
  { id: "ember", name: "Ember", colors: ["#ff8a3d", "#ffd23f"] },
  { id: "rainbow", name: "Rainbow", colors: ["#ff6b6b", "#ffb84d", "#ffe45c", "#6bf09a", "#5cc8ff", "#b48cff"] },
]

export const furById = (id: string): Fur => FURS.find((f) => f.id === id) ?? (FURS[0] as Fur)
export const hatById = (id: string): Hat => HATS.find((h) => h.id === id) ?? (HATS[0] as Hat)
export const glowById = (id: string): Glow => GLOWS.find((g) => g.id === id) ?? (GLOWS[0] as Glow)
