// The pieces: things that wash into a tide pool. Every piece is one thing,
// fused, made of one material: driftglass sticks, coral hooks, shell slabs,
// sea stars, kelp waves, mussel arches, bubbles. A family always looks the
// same, so a child learns "the coral hook" by sight. Pieces never turn.

/** Materials, as stored in a board cell. 0 is empty sand. */
export const GLASS = 1
export const CORAL = 2
export const SHELL = 3
export const STAR = 4
export const KELP = 5
export const MUSSEL = 6
export const BUBBLE = 7
/** A barnacle crust that was on the board from the start. */
export const CRUST = 8
export const MATERIALS = 8

export type Family = "pebble" | "twin" | "bubbles" | "stick" | "nook" | "bar" | "block" | "tee" | "hook" | "wave" | "long" | "corner" | "star" | "arch" | "slab" | "big" | "puffer"

export type Shape = {
  readonly id: number
  readonly name: string
  readonly family: Family
  readonly material: number
  readonly w: number
  readonly h: number
  /** One bit mask per row, bit x for column x. */
  readonly rows: readonly number[]
  /** The cells, as [x, y]. */
  readonly cells: readonly (readonly [number, number])[]
  /** A puffer: one cell that puffs and sweeps the 3×3 around it clean. */
  readonly special: "puffer" | null
}

type Def = readonly [string, Family, number, readonly string[]]

const DEFS: readonly Def[] = [
  ["pebble", "pebble", BUBBLE, ["x"]],
  ["twin-h", "twin", GLASS, ["xx"]],
  ["twin-v", "twin", GLASS, ["x", "x"]],
  ["bubbles-a", "bubbles", BUBBLE, ["x.", ".x"]],
  ["bubbles-b", "bubbles", BUBBLE, [".x", "x."]],
  ["stick-h", "stick", GLASS, ["xxx"]],
  ["stick-v", "stick", GLASS, ["x", "x", "x"]],
  ["nook-a", "nook", CORAL, ["xx", "x."]],
  ["nook-b", "nook", CORAL, ["xx", ".x"]],
  ["nook-c", "nook", CORAL, ["x.", "xx"]],
  ["nook-d", "nook", CORAL, [".x", "xx"]],
  ["bar-h", "bar", GLASS, ["xxxx"]],
  ["bar-v", "bar", GLASS, ["x", "x", "x", "x"]],
  ["block", "block", SHELL, ["xx", "xx"]],
  ["tee-d", "tee", STAR, ["xxx", ".x."]],
  ["tee-u", "tee", STAR, [".x.", "xxx"]],
  ["tee-r", "tee", STAR, ["x.", "xx", "x."]],
  ["tee-l", "tee", STAR, [".x", "xx", ".x"]],
  ["hook-a", "hook", CORAL, ["x.", "x.", "xx"]],
  ["hook-b", "hook", CORAL, [".x", ".x", "xx"]],
  ["hook-c", "hook", CORAL, ["xx", "x.", "x."]],
  ["hook-d", "hook", CORAL, ["xx", ".x", ".x"]],
  ["hook-e", "hook", CORAL, ["xxx", "x.."]],
  ["hook-f", "hook", CORAL, ["xxx", "..x"]],
  ["hook-g", "hook", CORAL, ["x..", "xxx"]],
  ["hook-h", "hook", CORAL, ["..x", "xxx"]],
  ["wave-a", "wave", KELP, [".xx", "xx."]],
  ["wave-b", "wave", KELP, ["xx.", ".xx"]],
  ["wave-c", "wave", KELP, ["x.", "xx", ".x"]],
  ["wave-d", "wave", KELP, [".x", "xx", "x."]],
  ["long-h", "long", GLASS, ["xxxxx"]],
  ["long-v", "long", GLASS, ["x", "x", "x", "x", "x"]],
  ["corner-a", "corner", CORAL, ["xxx", "x..", "x.."]],
  ["corner-b", "corner", CORAL, ["xxx", "..x", "..x"]],
  ["corner-c", "corner", CORAL, ["x..", "x..", "xxx"]],
  ["corner-d", "corner", CORAL, ["..x", "..x", "xxx"]],
  ["star", "star", STAR, [".x.", "xxx", ".x."]],
  ["arch-u", "arch", MUSSEL, ["x.x", "xxx"]],
  ["arch-n", "arch", MUSSEL, ["xxx", "x.x"]],
  ["arch-c", "arch", MUSSEL, ["xx", "x.", "xx"]],
  ["arch-d", "arch", MUSSEL, ["xx", ".x", "xx"]],
  ["slab-h", "slab", SHELL, ["xxx", "xxx"]],
  ["slab-v", "slab", SHELL, ["xx", "xx", "xx"]],
  ["big", "big", SHELL, ["xxx", "xxx", "xxx"]],
  ["puffer", "puffer", BUBBLE, ["x"]],
]

export const SHAPES: readonly Shape[] = DEFS.map(([name, family, material, art], id) => {
  const cells: [number, number][] = []
  const rows = art.map((line, y) => {
    let mask = 0
    for (let x = 0; x < line.length; x++) {
      if (line[x] === "x") {
        mask |= 1 << x
        cells.push([x, y])
      }
    }
    return mask
  })
  return {
    id,
    name,
    family,
    material,
    w: Math.max(...art.map((l) => l.length)),
    h: art.length,
    rows,
    cells,
    special: family === "puffer" ? "puffer" : null,
  }
})

const BY_NAME = new Map(SHAPES.map((s) => [s.name, s]))

export function shapeByName(name: string): Shape {
  const s = BY_NAME.get(name)
  if (!s) throw new Error(`tidebloom: no piece named ${name}`)
  return s
}

export const PUFFER = shapeByName("puffer").id

export const familyShapes = (family: Family): Shape[] => SHAPES.filter((s) => s.family === family)

/** A pool: how often each family washes in. Every shape of a family shares its weight. */
export type Pool = Partial<Record<Family, number>>

export const POOLS = {
  /** The first levels: small and friendly. */
  tiny: { pebble: 2, twin: 6, stick: 6, nook: 5, block: 4 },
  /** Most pieces, few big ones. */
  easy: { pebble: 1, twin: 4, bubbles: 2, stick: 5, nook: 5, bar: 3, block: 4, tee: 3, hook: 3, star: 1 },
  /** The full set. */
  full: { twin: 2, bubbles: 2, stick: 4, nook: 4, bar: 3, block: 4, tee: 3, hook: 4, wave: 3, long: 2, corner: 2, star: 2, arch: 2, slab: 2, big: 1 },
  /** Late in a long run: more big pieces. */
  deep: { twin: 1, bubbles: 2, stick: 3, nook: 3, bar: 3, block: 3, tee: 3, hook: 4, wave: 4, long: 3, corner: 3, star: 2, arch: 3, slab: 3, big: 2 },
} as const satisfies Record<string, Pool>

/** The shapes a pool can deal and each one's weight. */
export function poolShapes(pool: Pool): { shape: number; weight: number }[] {
  const out: { shape: number; weight: number }[] = []
  for (const s of SHAPES) {
    const w = pool[s.family] ?? 0
    if (w > 0) out.push({ shape: s.id, weight: w / familyShapes(s.family).length })
  }
  return out
}
