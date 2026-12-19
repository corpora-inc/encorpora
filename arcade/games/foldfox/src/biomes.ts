// The five lands a run passes through, in order, again and again: each a set
// of paper colours and the things folded beside the track.

export const BIOME_NAMES = ["Paper Meadow", "Lantern Lane", "Folded Sea", "Snowfold Peaks", "Starfold Night"] as const

export type DecorKind = "tree" | "flower" | "windmill" | "house" | "lantern" | "boat" | "wave" | "lighthouse" | "pine" | "snowman" | "moon-tree" | "cloud" | "crystal"
export type FarKind = "hills" | "roofs" | "sea" | "peaks" | "clouds"
export type Fringe = "flags" | "lanterns" | "net" | "icicles" | "stars"
export type WallSkin = "barn" | "stall" | "crates" | "ice" | "tower"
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
      hedge: ["#4fb35a", "#79d27a", "#3a8f45"],
      bloom: "#ff7aa8",
      arch: ["#f2f2ea", "#ff6b6b", "#ffd23f"],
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
      hedge: ["#c96a3d", "#f09a5b", "#8f4a2b"],
      bloom: "#ffe36b",
      arch: ["#6b3e2e", "#3a2a4a", "#ff9f43"],
      wall: ["#3f8fbf", "#ffe9c9", "#2c6a91", "#ff6f61"],
      cart: ["#ff8f5a", "#c45c35", "#3a2433"],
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
      hedge: ["#e8d6b0", "#fff3da", "#b89f75"],
      bloom: "#ff6b5b",
      arch: ["#8a6440", "#f7f7f2", "#4a90c2"],
      wall: ["#c98d55", "#e9c79a", "#9c6a3d", "#7a4f2c"],
      cart: ["#9e6b3c", "#6e4525", "#3b2614"],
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
      hedge: ["#9fc3ec", "#e3f0ff", "#6f97cc"],
      bloom: "#ffffff",
      arch: ["#6d7fa8", "#e94e77", "#bfe6ff"],
      wall: ["#a9dcf5", "#e9f8ff", "#7dbbe0", "#ffffff"],
      cart: ["#ffffff", "#d3e2f5", "#7b8fb3"],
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
      hedge: ["#6a5acd", "#9b8cf0", "#4b3fa0"],
      bloom: "#ffe58a",
      arch: ["#c9b6ff", "#ffd86b", "#fff3b0"],
      wall: ["#5b4fbf", "#c4b8ff", "#40369a", "#ffd86b"],
      cart: ["#ffd86b", "#d4a93a", "#2a2560"],
      block: ["#ff9ad5", "#ffe0f3", "#d46fae", "#ffc2e6"],
      ambient: "#fff3b0",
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
