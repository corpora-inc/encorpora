// The lands a run passes through (five, and three that join the road later), in order, again and again: each a set
// of paper colours and the things folded beside the track.

export const BIOME_NAMES = ["Paper Meadow", "Lantern Lane", "Folded Sea", "Snowfold Peaks", "Starfold Night", "Cherry Canyon", "Coral Deep", "Cloud Kingdom"] as const

export type DecorKind = "tree" | "flower" | "windmill" | "house" | "lantern" | "boat" | "wave" | "lighthouse" | "pine" | "snowman" | "moon-tree" | "cloud" | "crystal" | "blossom" | "mesa" | "coral" | "weed" | "castle" | "balloon"
export type FarKind = "hills" | "roofs" | "sea" | "peaks" | "clouds" | "mesas" | "reef"
export type Fringe = "flags" | "lanterns" | "net" | "icicles" | "stars"
export type WallSkin = "barn" | "stall" | "crates" | "ice" | "tower" | "screen" | "coral" | "keep"
export type Ambient = "petals" | "sparks" | "spray" | "snow" | "glints"

export type Palette = {
  readonly sky: readonly [string, string, string]
  readonly sun: string
  readonly sunGlow: string
  /** The far haze everything fades into. */
  readonly haze: string
  readonly ground: readonly [string, string]
  readonly crease: string
  readonly edge: string
  readonly side: readonly [string, string]
  readonly far: readonly [string, string]
  readonly hedge: readonly [string, string, string]
  readonly bloom: string
  readonly arch: readonly [string, string, string]
  readonly wall: readonly [string, string, string, string]
  readonly cart: readonly [string, string, string]
  readonly block: readonly [string, string, string, string]
  readonly ambient: string
}

export type Biome = {
  readonly name: string
  readonly palette: Palette
  readonly decor: readonly DecorKind[]
  readonly farKind: FarKind
  readonly fringe: Fringe
  readonly wallSkin: WallSkin
  readonly ambient: Ambient
  /** The sky holds stars and a moon. */
  readonly night: boolean
}

export const BIOMES: readonly Biome[] = [
  {
    name: BIOME_NAMES[0],
    night: false,
    decor: ["tree", "tree", "flower", "flower", "windmill"],
    farKind: "hills",
    fringe: "flags",
    wallSkin: "barn",
    ambient: "petals",
    palette: {
      sky: ["#7ccff5", "#bfe9f7", "#fff3d6"],
      sun: "#fff2b3",
      sunGlow: "rgba(255,240,180,0.55)",
      haze: "#e9f4e4",
      ground: ["#f6e7c8", "#efdcb7"],
      crease: "rgba(150,110,60,0.22)",
      edge: "#d9b98a",
      side: ["#8fd16a", "#82c75e"],
      far: ["#a8dc8a", "#7fc36a"],
      hedge: ["#3f9f4c", "#69c56c", "#2f7d3a"],
      bloom: "#ff7aa8",
      arch: ["#f2f2ea", "#e85252", "#ffd23f"],
      wall: ["#e4574c", "#f6f1e7", "#b83f37", "#fff6ea"],
      cart: ["#f2c14e", "#c4882b", "#5b3a1e"],
      block: ["#7ab8f5", "#d6ecff", "#5a8fd0", "#a6d3ff"],
      ambient: "#ffd1e3",
    },
  },
  {
    name: BIOME_NAMES[1],
    night: false,
    decor: ["house", "house", "lantern", "tree"],
    farKind: "roofs",
    fringe: "lanterns",
    wallSkin: "stall",
    ambient: "sparks",
    palette: {
      sky: ["#4b3d8f", "#d9739b", "#ffc07a"],
      sun: "#ffd9a0",
      sunGlow: "rgba(255,190,120,0.55)",
      haze: "#f0b694",
      ground: ["#e9c9a4", "#dfb990"],
      crease: "rgba(110,60,40,0.25)",
      edge: "#b98767",
      side: ["#a7788f", "#9a6c84"],
      far: ["#7a5a95", "#5e4580"],
      hedge: ["#b4522a", "#e0803f", "#7d3b1e"],
      bloom: "#ffe36b",
      arch: ["#6b3e2e", "#3a2a4a", "#ff9f43"],
      wall: ["#2f7bab", "#ffe9c9", "#205a80", "#ff6f61"],
      cart: ["#a8324a", "#7a2034", "#3a2433"],
      block: ["#ffb35c", "#ffe2b8", "#d9853a", "#ffcf8f"],
      ambient: "#ffd27a",
    },
  },
  {
    name: BIOME_NAMES[2],
    night: false,
    decor: ["wave", "boat", "wave", "boat", "wave", "boat", "wave", "lighthouse"],
    farKind: "sea",
    fringe: "net",
    wallSkin: "crates",
    ambient: "spray",
    palette: {
      sky: ["#3fb3e6", "#9fe0f5", "#e9fbff"],
      sun: "#ffffff",
      sunGlow: "rgba(255,255,255,0.6)",
      haze: "#d6f3fb",
      ground: ["#d8b48a", "#cda67c"],
      crease: "rgba(90,60,30,0.3)",
      edge: "#a67c52",
      side: ["#3aa6d8", "#2f97c9"],
      far: ["#64c3e8", "#2e8fc2"],
      hedge: ["#24707f", "#4faab4", "#175260"],
      bloom: "#ff6b5b",
      arch: ["#8a6440", "#1f5a8a", "#f7f7f2"],
      wall: ["#7b4a2a", "#a8703f", "#573318", "#7a4f2c"],
      cart: ["#8a4f2a", "#5e3619", "#3b2614"],
      block: ["#f25f5c", "#ffe1d6", "#c4433f", "#ff9b87"],
      ambient: "#ffffff",
    },
  },
  {
    name: BIOME_NAMES[3],
    night: false,
    decor: ["pine", "pine", "pine", "snowman", "crystal"],
    farKind: "peaks",
    fringe: "icicles",
    wallSkin: "ice",
    ambient: "snow",
    palette: {
      sky: ["#8fb8ff", "#cfe0ff", "#f4f8ff"],
      sun: "#ffffff",
      sunGlow: "rgba(230,240,255,0.6)",
      haze: "#eef3fb",
      ground: ["#d6e2f4", "#cad8ee"],
      crease: "rgba(70,100,160,0.28)",
      edge: "#8fa9d6",
      side: ["#ffffff", "#eef4fd"],
      far: ["#c9d8f2", "#9fb6dd"],
      hedge: ["#4d7fc4", "#8db6ec", "#355f9e"],
      bloom: "#ffffff",
      arch: ["#6d7fa8", "#e94e77", "#bfe6ff"],
      wall: ["#3f86bd", "#9fd6f2", "#2b6695", "#ffffff"],
      cart: ["#ffffff", "#b9cdea", "#4a6796"],
      block: ["#7ea6e0", "#e7f0ff", "#5c84c2", "#b9d0f2"],
      ambient: "#ffffff",
    },
  },
  {
    name: BIOME_NAMES[4],
    night: true,
    decor: ["moon-tree", "cloud", "crystal", "moon-tree"],
    farKind: "clouds",
    fringe: "stars",
    wallSkin: "tower",
    ambient: "glints",
    palette: {
      sky: ["#0f1240", "#2b2d7a", "#5a4fa3"],
      sun: "#fff6c9",
      sunGlow: "rgba(255,240,190,0.35)",
      haze: "#4a4596",
      ground: ["#3c3a8f", "#34327f"],
      crease: "rgba(255,230,150,0.18)",
      edge: "#6d64c4",
      side: ["#262463", "#2c2a6e"],
      far: ["#3a3888", "#2a2870"],
      hedge: ["#b49cff", "#dccfff", "#8a72d8"],
      bloom: "#ffe58a",
      arch: ["#c9b6ff", "#ffd86b", "#fff3b0"],
      wall: ["#9a86ec", "#d3c8ff", "#6d5bc4", "#ffd86b"],
      cart: ["#ffd86b", "#d4a93a", "#2a2560"],
      block: ["#ff9ad5", "#ffe0f3", "#d46fae", "#ffc2e6"],
      ambient: "#fff3b0",
    },
  },
  {
    name: BIOME_NAMES[5],
    night: false,
    decor: ["blossom", "blossom", "mesa", "blossom", "flower"],
    farKind: "mesas",
    fringe: "flags",
    wallSkin: "screen",
    ambient: "petals",
    palette: {
      sky: ["#f7a6b8", "#ffd0c2", "#fff0d8"],
      sun: "#fff4d0",
      sunGlow: "rgba(255,236,200,0.6)",
      haze: "#ffdcc8",
      ground: ["#f3c9a6", "#ebbb94"],
      crease: "rgba(140,70,50,0.25)",
      edge: "#c9815c",
      side: ["#d9845f", "#cf7753"],
      far: ["#e59a7a", "#c4694c"],
      hedge: ["#a83c5c", "#e07a98", "#7d2a43"],
      bloom: "#fff0f4",
      arch: ["#7a3b2e", "#5b2f6b", "#ffb3cf"],
      wall: ["#6d2238", "#a84a60", "#4a1526", "#ffd86b"],
      cart: ["#b02a37", "#7d1c27", "#40200f"],
      block: ["#5fa8a0", "#d9f2ea", "#3f7f78", "#93d0c6"],
      ambient: "#ffd1e0",
    },
  },
  {
    name: BIOME_NAMES[6],
    night: false,
    decor: ["coral", "weed", "coral", "weed", "coral"],
    farKind: "reef",
    fringe: "net",
    wallSkin: "coral",
    ambient: "spray",
    palette: {
      sky: ["#0c6a86", "#1f9aa8", "#8fe0d0"],
      sun: "#eafff2",
      sunGlow: "rgba(210,255,235,0.4)",
      haze: "#7fd6cb",
      ground: ["#f0e2b8", "#e4d3a2"],
      crease: "rgba(90,100,70,0.25)",
      edge: "#c2a86a",
      side: ["#1f8f9c", "#1a8290"],
      far: ["#2aa3a8", "#14707f"],
      hedge: ["#d1495b", "#ff8a80", "#9c2f40"],
      bloom: "#ffe36b",
      arch: ["#3c5a78", "#6a3d9a", "#ffd23f"],
      wall: ["#8a2f5c", "#d1678f", "#61203f", "#ffb347"],
      cart: ["#7a4fb0", "#573585", "#2c1a48"],
      block: ["#ff9f5a", "#ffe3c4", "#d47632", "#ffc48f"],
      ambient: "#e6fff8",
    },
  },
  {
    name: BIOME_NAMES[7],
    night: false,
    decor: ["cloud", "castle", "cloud", "balloon", "cloud"],
    farKind: "clouds",
    fringe: "stars",
    wallSkin: "keep",
    ambient: "glints",
    palette: {
      sky: ["#8e9bf0", "#c9b8f7", "#ffe3ef"],
      sun: "#fff7dc",
      sunGlow: "rgba(255,246,220,0.6)",
      haze: "#f6e4f4",
      ground: ["#f7f1ff", "#ebe2fa"],
      crease: "rgba(120,90,170,0.22)",
      edge: "#c3aee6",
      side: ["#dcd6fb", "#d1caf7"],
      far: ["#efe3fb", "#c9bbf0"],
      hedge: ["#7d62c9", "#b7a0f2", "#5a439c"],
      bloom: "#ffd86b",
      arch: ["#8a6fd0", "#d9487d", "#ffe58a"],
      wall: ["#6a7fd6", "#d9e0ff", "#4a5cae", "#ff9ac0"],
      cart: ["#5b5f9e", "#41457c", "#2c2f58"],
      block: ["#ff9ac0", "#ffe6ef", "#d56b95", "#ffc4da"],
      ambient: "#fffbe6",
    },
  },
]

// ─── Dusk for a dark scheme ──────────────────────────────────────────────────

function hex(c: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(c)
  if (!m) return null
  const n = Number.parseInt(m[1] as string, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Mix a colour towards another. Non-hex colours pass through. */
export function mix(a: string, b: string, t: number): string {
  const x = hex(a)
  const y = hex(b)
  if (!x || !y) return t < 0.5 ? a : b
  const c = x.map((v, i) => Math.round(v + ((y[i] as number) - v) * t))
  return `#${((1 << 24) | ((c[0] as number) << 16) | ((c[1] as number) << 8) | (c[2] as number)).toString(16).slice(1)}`
}

const DUSK = "#1d1a45"

function duskOf(p: Palette, t: number): Palette {
  const d = (c: string) => mix(c, DUSK, t)
  const all = <T extends readonly string[]>(list: T) => list.map(d) as unknown as T
  return {
    sky: all(p.sky),
    sun: p.sun,
    sunGlow: p.sunGlow,
    haze: d(p.haze),
    ground: all(p.ground),
    crease: p.crease,
    edge: d(p.edge),
    side: all(p.side),
    far: all(p.far),
    hedge: all(p.hedge),
    bloom: p.bloom,
    arch: all(p.arch),
    wall: all(p.wall),
    cart: all(p.cart),
    block: all(p.block),
    ambient: p.ambient,
  }
}

const cache = new Map<string, Palette>()

/** A biome's palette in the host's scheme: the dark scheme is the same land at dusk. */
export function paletteOf(biome: number, scheme: "light" | "dark"): Palette {
  const key = `${biome}:${scheme}`
  let p = cache.get(key)
  if (!p) {
    const b = BIOMES[biome] as Biome
    p = scheme === "dark" && !b.night ? duskOf(b.palette, 0.28) : b.palette
    cache.set(key, p)
  }
  return p
}
