// The look of each world, and of Bobbin's wardrobe. Colours only: what is
// owned and how it is earned is in ../wardrobe.ts.

export type Look = "meadow" | "falls" | "peaks" | "moor" | "dell" | "canyon" | "frost" | "comet"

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
  /** The hills furthest away, nearly sky. */
  readonly dim: string
  /** The light that catches the edge of things, and of brambles. */
  readonly rim: string
}

export const PALETTES: Record<Look, Palette> = {
  meadow: {
    sky: ["#2d2160", "#b4507c", "#ffb27a"],
    far: "#74407c",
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
    thornTip: "#e3a0c8",
    berry: "#ff4f8b",
    drop: "#bfefff",
    stars: 0.35,
    moon: "#fff3d6",
    aurora: false,
    firefly: "#ffe9a0",
    dim: "#a3517f",
    rim: "#ffc6a0",
  },
  falls: {
    sky: ["#081733", "#174a78", "#3ea5a3"],
    far: "#174a6e",
    near: "#0f3050",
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
    thornTip: "#a994ea",
    berry: "#ffb347",
    drop: "#fff4b8",
    stars: 0.8,
    moon: "#e8f6ff",
    aurora: false,
    firefly: "#b8fff0",
    dim: "#25648c",
    rim: "#a6fff0",
  },
  peaks: {
    sky: ["#0f0726", "#3a1a6a", "#8a5ac8"],
    far: "#432378",
    near: "#2a1458",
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
    thornTip: "#c79bf5",
    berry: "#7cf5c4",
    drop: "#ffe28a",
    stars: 1,
    moon: null,
    aurora: true,
    firefly: "#ffd6f6",
    dim: "#5a3494",
    rim: "#e2b8ff",
  },
  moor: {
    sky: ["#152a5e", "#4c6db0", "#f3b9a8"],
    dim: "#6d7fb8",
    far: "#4a5c98",
    near: "#2c3b70",
    mist: "#fdeae0",
    mistGlow: "#ffd0b8",
    cap: "#f58a4b",
    capSpot: "#fff5e0",
    capUnder: "#c25f33",
    stem: "#f3e6d8",
    petal: "#ffe07a",
    petalDeep: "#ff9c5a",
    core: "#fffbe0",
    thorn: "#1c2450",
    thornTip: "#c9d6ff",
    berry: "#ff5f7e",
    drop: "#dff4ff",
    stars: 0.4,
    moon: "#fff4e0",
    aurora: false,
    firefly: "#fff2c0",
    rim: "#ffd9c0",
  },
  dell: {
    sky: ["#0d2b33", "#1f6b5c", "#d8d97a"],
    dim: "#3d8a6c",
    far: "#22664f",
    near: "#12402f",
    mist: "#f1f7c9",
    mistGlow: "#dcea9a",
    cap: "#d45fb8",
    capSpot: "#fff0fb",
    capUnder: "#9a3a86",
    stem: "#eaf3d8",
    petal: "#ff8fa8",
    petalDeep: "#e8456f",
    core: "#fff0c8",
    thorn: "#1d1030",
    thornTip: "#e0b0e8",
    berry: "#ffa23f",
    drop: "#e3f8ff",
    stars: 0.5,
    moon: "#f8ffd8",
    aurora: false,
    firefly: "#e8ff9a",
    rim: "#e4f59a",
  },
  canyon: {
    sky: ["#2a1038", "#a83a4a", "#ffb458"],
    dim: "#b8504e",
    far: "#86344a",
    near: "#541f3c",
    mist: "#ffe6c0",
    mistGlow: "#ffc88a",
    cap: "#4fb8b0",
    capSpot: "#f2fffa",
    capUnder: "#2f8580",
    stem: "#ffe8cc",
    petal: "#ffd76a",
    petalDeep: "#ff7d4a",
    core: "#fff8d8",
    thorn: "#2a0c28",
    thornTip: "#ffb0a0",
    berry: "#7ae0ff",
    drop: "#e0f6ff",
    stars: 0.45,
    moon: "#ffe0b0",
    aurora: false,
    firefly: "#ffe0a0",
    rim: "#ffcf9a",
  },
  frost: {
    sky: ["#0c1840", "#3a5fa8", "#c9e2f5"],
    dim: "#7196c8",
    far: "#4a6ea6",
    near: "#2a477c",
    mist: "#ffffff",
    mistGlow: "#dff0ff",
    cap: "#e86a8a",
    capSpot: "#ffffff",
    capUnder: "#b0456a",
    stem: "#eef6ff",
    petal: "#c8b0ff",
    petalDeep: "#8f7af0",
    core: "#ffffff",
    thorn: "#17204a",
    thornTip: "#cfe2ff",
    berry: "#ff6f8f",
    drop: "#fff0b0",
    stars: 0.9,
    moon: "#ffffff",
    aurora: true,
    firefly: "#ffffff",
    rim: "#eaf6ff",
  },
  comet: {
    sky: ["#090a2c", "#33206e", "#c04a8c"],
    dim: "#6e3890",
    far: "#4a2672",
    near: "#2a164e",
    mist: "#ffd9f2",
    mistGlow: "#ff9ed8",
    cap: "#58c8ff",
    capSpot: "#f0fbff",
    capUnder: "#3088c8",
    stem: "#f4e6ff",
    petal: "#ffe36a",
    petalDeep: "#ffa03a",
    core: "#fffbe0",
    thorn: "#120828",
    thornTip: "#f0a8e0",
    berry: "#8cf59a",
    drop: "#d0f4ff",
    stars: 1,
    moon: null,
    aurora: true,
    firefly: "#ffd0f0",
    rim: "#ffb8e8",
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
  { id: "moss", name: "Moss", body: "#b5cf6b", belly: "#f0f8cc", ear: "#7fa83e", freckles: "#6b8f34" },
  { id: "coral", name: "Coral", body: "#ff8f7a", belly: "#ffe6dc", ear: "#e8604f", freckles: null },
  { id: "snow", name: "Snow", body: "#f4faff", belly: "#ffffff", ear: "#b9dcf5", freckles: "#9cc8ea" },
  { id: "storm", name: "Storm", body: "#7d8fb0", belly: "#d6e0f0", ear: "#546688", freckles: "#ffe45c" },
  { id: "comet", name: "Comet", body: "#b06cf0", belly: "#ffd9f6", ear: "#ff7fc4", freckles: "#fff6a8" },
  { id: "twilight", name: "Twilight", body: "#6f7fe0", belly: "#ffc9e8", ear: "#4a4fae", freckles: "#ffe9b0" },
  { id: "peach", name: "Peach", body: "#ffc09a", belly: "#fff0e2", ear: "#ff8f8f", freckles: "#ff8f8f" },
  { id: "opal", name: "Opal", body: "#d9f5f0", belly: "#ffe6fb", ear: "#a9c8ff", freckles: "#ffb0dc" },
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
  { id: "feather", name: "Night feather" },
  { id: "bell", name: "Bellflower" },
  { id: "mushroom", name: "Red cap" },
  { id: "earmuffs", name: "Earmuffs" },
  { id: "snap", name: "Snapdragon" },
  { id: "halo", name: "Halo" },
  { id: "lantern", name: "Lantern" },
  { id: "comet", name: "Comet" },
]

export const GLOWS: readonly Glow[] = [
  { id: "honey", name: "Honey", colors: ["#ffd86b"] },
  { id: "rose", name: "Rose", colors: ["#ff7fb0"] },
  { id: "aqua", name: "Aqua", colors: ["#6ff3ff"] },
  { id: "lilac", name: "Lilac", colors: ["#c9a2ff"] },
  { id: "ember", name: "Ember", colors: ["#ff8a3d", "#ffd23f"] },
  { id: "rainbow", name: "Rainbow", colors: ["#ff6b6b", "#ffb84d", "#ffe45c", "#6bf09a", "#5cc8ff", "#b48cff"] },
  { id: "moss", name: "Moss", colors: ["#a8e05a"] },
  { id: "frost", name: "Frost", colors: ["#dff4ff", "#9ccfff"] },
  { id: "sunset", name: "Sunset", colors: ["#ff6f91", "#ffb35c", "#ffe08a"] },
  { id: "galaxy", name: "Galaxy", colors: ["#7a5cff", "#ff6fd8", "#6fd8ff"] },
  { id: "candy", name: "Candy", colors: ["#ff8fc8", "#fff0fa", "#8fe8ff"] },
  { id: "ocean", name: "Ocean", colors: ["#2f8fff", "#5cf0e0", "#e0fbff"] },
  { id: "firework", name: "Firework", colors: ["#ff5c7a", "#ffe45c", "#5cf0ff", "#ffffff"] },
  { id: "aurora", name: "Aurora", colors: ["#6bffb8", "#5cc8ff", "#c98cff"] },
]

/** What Bobbin leaves behind in the air. `null` colours: the vine's glow. */
export type Trail = { readonly id: string; readonly name: string; readonly shape: "dust" | "petal" | "star" | "bubble" | "leaf" | "note" | "snow" | "heart" | "spark" | "comet" | "moon"; readonly colors: readonly string[] | null }
export const TRAILS: readonly Trail[] = [
  { id: "dust", name: "Glow dust", shape: "dust", colors: null },
  { id: "petals", name: "Petals", shape: "petal", colors: ["#ffb0cc", "#ff8fb4", "#ffd9e6"] },
  { id: "stars", name: "Stars", shape: "star", colors: ["#fff0a0", "#ffd25c"] },
  { id: "bubbles", name: "Bubbles", shape: "bubble", colors: ["#d8f8ff", "#a8e8ff"] },
  { id: "leaves", name: "Leaves", shape: "leaf", colors: ["#a6e07a", "#f0c95c", "#ff9a5c"] },
  { id: "notes", name: "Notes", shape: "note", colors: ["#fff6d6", "#ffc6e0", "#c6f4ff"] },
  { id: "snow", name: "Snow", shape: "snow", colors: ["#ffffff", "#dff2ff"] },
  { id: "hearts", name: "Hearts", shape: "heart", colors: ["#ff7fa8", "#ffb0c8"] },
  { id: "sparks", name: "Sparks", shape: "spark", colors: ["#ffb03a", "#fff0a0", "#ff6f3a"] },
  { id: "comets", name: "Comets", shape: "comet", colors: ["#9ce8ff", "#ffffff", "#c8a0ff"] },
  { id: "moons", name: "Little moons", shape: "moon", colors: ["#e8fbff", "#fff4c0"] },
  { id: "confetti", name: "Confetti", shape: "leaf", colors: ["#ff7fb0", "#ffd25c", "#6ff3ff", "#b48cff", "#7cf5c4"] },
  { id: "rainbow", name: "Rainbow", shape: "dust", colors: ["#ff6b6b", "#ffb84d", "#ffe45c", "#6bf09a", "#5cc8ff", "#b48cff"] },
]

export const trailById = (id: string): Trail => TRAILS.find((t) => t.id === id) ?? (TRAILS[0] as Trail)
export const furById = (id: string): Fur => FURS.find((f) => f.id === id) ?? (FURS[0] as Fur)
export const hatById = (id: string): Hat => HATS.find((h) => h.id === id) ?? (HATS[0] as Hat)
export const glowById = (id: string): Glow => GLOWS.find((g) => g.id === id) ?? (GLOWS[0] as Glow)

/** How a friend flies: behind, round about, on Bobbin's head, darting, ahead, up and down. */
export type Manner = "follow" | "circle" | "ride" | "dash" | "lead" | "bob"
/** What it does for Bobbin: flies out to a moon drop ahead, sings with each catch, or lights the way. */
export type Gift = "point" | "sing" | "glow"
/** A little one that flies along with Bobbin. Each came to the lantern of a night's garden. */
export type Friend = { readonly id: string; readonly name: string; /** Its drawing (`friend.ts`). */ readonly kind: string | null; readonly light: string; readonly dark: string; readonly manner: Manner; readonly does: Gift }
export const FRIENDS: readonly Friend[] = [
  { id: "none", name: "On my own", kind: null, light: "#ffffff", dark: "#ffffff", manner: "follow", does: "glow" },
  { id: "pim", name: "Pim the moth", kind: "moth", light: "#e8dcff", dark: "#a58be0", manner: "follow", does: "glow" },
  { id: "dot", name: "Dot the ladybird", kind: "ladybird", light: "#ff6a5e", dark: "#3a2440", manner: "ride", does: "sing" },
  { id: "zizz", name: "Zing the bee", kind: "bee", light: "#ffd25c", dark: "#4a3226", manner: "circle", does: "sing" },
  { id: "skim", name: "Skim the dragonfly", kind: "dragonfly", light: "#8fe8ff", dark: "#3f7fd0", manner: "dash", does: "point" },
  { id: "lum", name: "Lum the lantern", kind: "lamp", light: "#ffd98a", dark: "#b8542a", manner: "bob", does: "glow" },
  { id: "flit", name: "Dusk the bat", kind: "bat", light: "#b79be8", dark: "#4a2f7a", manner: "circle", does: "point" },
  { id: "hoot", name: "Hoot the owl chick", kind: "owl", light: "#f4e2c4", dark: "#9a6a3f", manner: "follow", does: "point" },
  { id: "wobble", name: "Wobble the jellyfish", kind: "jellyfish", light: "#ffb0dc", dark: "#b45ac0", manner: "bob", does: "glow" },
  { id: "trundle", name: "Trundle the snail", kind: "snail", light: "#ffcf7a", dark: "#8a5a3a", manner: "bob", does: "sing" },
  { id: "pip", name: "Pip the mouse", kind: "mouse", light: "#d9d4e6", dark: "#8a82a8", manner: "ride", does: "point" },
  { id: "fold", name: "Fold the paper crane", kind: "crane", light: "#ffffff", dark: "#a8c4f0", manner: "lead", does: "point" },
  { id: "mizzle", name: "Mizzle the cloud", kind: "cloud", light: "#eaf4ff", dark: "#7fb0ff", manner: "follow", does: "sing" },
  { id: "whirr", name: "Whirr the hummingbird", kind: "hummingbird", light: "#6fe0a8", dark: "#1f8f7a", manner: "dash", does: "sing" },
  { id: "curl", name: "Curl the seahorse", kind: "seahorse", light: "#ffb45c", dark: "#e0603a", manner: "lead", does: "glow" },
  { id: "bristle", name: "Bristle the hedgehog", kind: "hedgehog", light: "#f4dcc0", dark: "#7a5238", manner: "bob", does: "point" },
  { id: "twink", name: "Twinkle the star", kind: "star", light: "#ffe96a", dark: "#ff9d3a", manner: "circle", does: "glow" },
]
export const friendById = (id: string): Friend => FRIENDS.find((f) => f.id === id) ?? (FRIENDS[0] as Friend)
