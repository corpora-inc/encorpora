// The arenas: their shape, their edge (a wall to be pinned on, or water and
// cloud to be bumped into), what stands in them, and the rule each one adds.
// Pure data and geometry; no drawing.

export type ArenaId = "green" | "bloom" | "pond" | "clouds" | "factory"

export type Edge = "wall" | "water" | "cloud"

export type Obstacle = { readonly x: number; readonly y: number; readonly r: number; readonly kind: "stump" | "bumper" }

export type Belt = { readonly x: number; readonly y: number; readonly w: number; readonly d: number; readonly vx: number; readonly vy: number }

export type Arena = {
  readonly id: ArenaId
  readonly name: string
  /** Width (x) and depth (y), centred on 0, 0. Every arena is wider than deep. */
  readonly w: number
  readonly d: number
  readonly shape: "rect" | "oval"
  /** A rect's corner radius. */
  readonly corner: number
  readonly edge: Edge
  /** Slippery footing: slow to start, slow to stop. */
  readonly ice: boolean
  readonly obstacles: readonly Obstacle[]
  readonly belts: readonly Belt[]
  /** A big spoon turning about the middle, this long. */
  readonly spoon: number
  /** Gusts that push everything one way, after a tell. */
  readonly wind: boolean
  /** Where each critter starts and comes back, in order. */
  readonly homes: readonly (readonly [number, number])[]
}

const ring = (a: number, b: number, n = 8, turn = 0): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const t = turn + (i / n) * Math.PI * 2
    return [Math.round(Math.cos(t) * a * 100) / 100, Math.round(Math.sin(t) * b * 100) / 100] as [number, number]
  })

export const ARENAS: Record<ArenaId, Arena> = {
  green: {
    id: "green",
    name: "Picnic Green",
    w: 22,
    d: 15,
    shape: "rect",
    corner: 2.6,
    edge: "wall",
    ice: false,
    obstacles: [
      { x: -5.6, y: -2.4, r: 0.95, kind: "stump" },
      { x: 5.6, y: 2.4, r: 0.95, kind: "stump" },
    ],
    belts: [],
    spoon: 0,
    wind: false,
    homes: ring(7.6, 4.6, 8, Math.PI),
  },
  bloom: {
    id: "bloom",
    name: "Bumper Bloom",
    w: 22,
    d: 16,
    shape: "rect",
    corner: 3.2,
    edge: "wall",
    ice: false,
    obstacles: [
      { x: 0, y: 0, r: 1.05, kind: "bumper" },
      { x: -6.2, y: -3.6, r: 0.8, kind: "bumper" },
      { x: 6.2, y: -3.6, r: 0.8, kind: "bumper" },
      { x: -6.2, y: 3.6, r: 0.8, kind: "bumper" },
      { x: 6.2, y: 3.6, r: 0.8, kind: "bumper" },
    ],
    belts: [],
    spoon: 0,
    wind: false,
    homes: ring(8, 5.4, 8, Math.PI + Math.PI / 8),
  },
  pond: {
    id: "pond",
    name: "Frosty Pond",
    w: 23,
    d: 16,
    shape: "oval",
    corner: 0,
    edge: "water",
    ice: true,
    obstacles: [],
    belts: [],
    spoon: 0,
    wind: false,
    homes: ring(7.2, 4.8, 8, Math.PI),
  },
  clouds: {
    id: "clouds",
    name: "Breezy Clouds",
    w: 22,
    d: 15,
    shape: "rect",
    corner: 4.2,
    edge: "cloud",
    ice: false,
    obstacles: [{ x: 0, y: 0, r: 0.9, kind: "stump" }],
    belts: [],
    spoon: 0,
    wind: true,
    homes: ring(6.8, 4.3, 8, Math.PI),
  },
  factory: {
    id: "factory",
    name: "Jam Factory",
    w: 23,
    d: 16,
    shape: "rect",
    corner: 1.6,
    edge: "wall",
    ice: false,
    obstacles: [],
    belts: [
      { x: 0, y: -5.2, w: 15, d: 2.2, vx: 2.6, vy: 0 },
      { x: 0, y: 5.2, w: 15, d: 2.2, vx: -2.6, vy: 0 },
    ],
    spoon: 3.7,
    wind: false,
    homes: ring(8.2, 3.4, 8, Math.PI),
  },
}

export const ARENA_ORDER: readonly ArenaId[] = ["green", "bloom", "pond", "clouds", "factory"]

/** Each arena's second layout: what changes from the first. Same edge, same rule, a new shape to play. */
const SECOND: Record<ArenaId, Partial<Arena>> = {
  // Four stumps in a diamond: more to be pinned on, in the middle of the field.
  green: {
    obstacles: [
      { x: -3.8, y: 0, r: 0.85, kind: "stump" },
      { x: 3.8, y: 0, r: 0.85, kind: "stump" },
      { x: 0, y: -3.6, r: 0.85, kind: "stump" },
      { x: 0, y: 3.6, r: 0.85, kind: "stump" },
    ],
  },
  // A ring of mushrooms round an open middle.
  bloom: {
    obstacles: [
      { x: -3.4, y: 0, r: 0.85, kind: "bumper" },
      { x: 3.4, y: 0, r: 0.85, kind: "bumper" },
      { x: 0, y: -3.2, r: 0.85, kind: "bumper" },
      { x: 0, y: 3.2, r: 0.85, kind: "bumper" },
      { x: -7.6, y: 0, r: 0.7, kind: "bumper" },
      { x: 7.6, y: 0, r: 0.7, kind: "bumper" },
    ],
  },
  // Two snowmen out on the ice: something to be pinned on, on a pond.
  pond: {
    obstacles: [
      { x: -4.6, y: 0.6, r: 0.8, kind: "stump" },
      { x: 4.6, y: -0.6, r: 0.8, kind: "stump" },
    ],
  },
  // Three posts in a triangle.
  clouds: {
    obstacles: [
      { x: -4, y: -2.4, r: 0.7, kind: "stump" },
      { x: 4, y: -2.4, r: 0.7, kind: "stump" },
      { x: 0, y: 3.4, r: 0.7, kind: "stump" },
    ],
  },
  // The belts run the other way, along the short sides, and the spoon is shorter.
  factory: {
    belts: [
      { x: -7.2, y: 0, w: 2.2, d: 10, vx: 0, vy: 2.6 },
      { x: 7.2, y: 0, w: 2.2, d: 10, vx: 0, vy: -2.6 },
    ],
    spoon: 3,
  },
}

/** The third layouts, late in the career: the middle of each arena becomes a place of its own. */
const THIRD: Record<ArenaId, Partial<Arena>> = {
  // A square of stumps with a clearing inside.
  green: {
    obstacles: [
      { x: -2.6, y: -2.2, r: 0.8, kind: "stump" },
      { x: 2.6, y: -2.2, r: 0.8, kind: "stump" },
      { x: -2.6, y: 2.2, r: 0.8, kind: "stump" },
      { x: 2.6, y: 2.2, r: 0.8, kind: "stump" },
    ],
  },
  // Two giant mushrooms and two small ones: a pinball table.
  bloom: {
    obstacles: [
      { x: -4, y: 0, r: 1.5, kind: "bumper" },
      { x: 4, y: 0, r: 1.5, kind: "bumper" },
      { x: 0, y: -4.2, r: 0.7, kind: "bumper" },
      { x: 0, y: 4.2, r: 0.7, kind: "bumper" },
    ],
  },
  // A snowman family: one big in the middle, four round it.
  pond: {
    obstacles: [
      { x: 0, y: 0, r: 1.1, kind: "stump" },
      { x: -3.4, y: -2.6, r: 0.7, kind: "stump" },
      { x: 3.4, y: -2.6, r: 0.7, kind: "stump" },
      { x: -3.4, y: 2.6, r: 0.7, kind: "stump" },
      { x: 3.4, y: 2.6, r: 0.7, kind: "stump" },
    ],
  },
  // A cross of posts: always something to hold you, always an edge behind.
  clouds: {
    obstacles: [
      { x: -4.6, y: 0, r: 0.7, kind: "stump" },
      { x: 4.6, y: 0, r: 0.7, kind: "stump" },
      { x: 0, y: -2.2, r: 0.7, kind: "stump" },
      { x: 0, y: 2.2, r: 0.7, kind: "stump" },
    ],
  },
  // The belts join into a ring that carries everything round.
  factory: {
    belts: [
      { x: 0, y: -6.2, w: 14, d: 1.8, vx: 2.6, vy: 0 },
      { x: 9.6, y: 0, w: 1.8, d: 8, vx: 0, vy: 2.6 },
      { x: 0, y: 6.2, w: 14, d: 1.8, vx: -2.6, vy: 0 },
      { x: -9.6, y: 0, w: 1.8, d: 8, vx: 0, vy: -2.6 },
    ],
    spoon: 2.6,
  },
}

export type Layout = 0 | 1 | 2
const LAYOUTS = new Map<string, Arena>()

/** An arena in one of its layouts (0 the first). */
export function arenaFor(id: ArenaId, layout: Layout = 0): Arena {
  const first = ARENAS[id]
  if (layout === 0) return first
  const key = `${id}:${layout}`
  let arena = LAYOUTS.get(key)
  if (!arena) {
    arena = { ...first, ...(layout === 1 ? SECOND : THIRD)[id] }
    LAYOUTS.set(key, arena)
  }
  return arena
}

/**
 * Signed distance from the arena's edge: negative inside, positive outside.
 * `scale` shrinks the arena about its middle (Splash Out closes in).
 */
export function edgeDistance(arena: Arena, x: number, y: number, scale = 1): number {
  const px = x / scale
  const py = y / scale
  if (arena.shape === "oval") {
    const a = arena.w / 2
    const b = arena.d / 2
    return (Math.hypot(px / a, py / b) - 1) * Math.min(a, b) * scale
  }
  const c = arena.corner
  const qx = Math.abs(px) - (arena.w / 2 - c)
  const qy = Math.abs(py) - (arena.d / 2 - c)
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
  const inside = Math.min(Math.max(qx, qy), 0)
  return (outside + inside - c) * scale
}

/** The outward direction of the edge nearest a point (unit vector). */
export function edgeNormal(arena: Arena, x: number, y: number, scale = 1): [number, number] {
  const e = 0.01
  const gx = edgeDistance(arena, x + e, y, scale) - edgeDistance(arena, x - e, y, scale)
  const gy = edgeDistance(arena, x, y + e, scale) - edgeDistance(arena, x, y - e, scale)
  const len = Math.hypot(gx, gy)
  if (len < 1e-9) return [x >= 0 ? 1 : -1, 0]
  return [gx / len, gy / len]
}

/** Where the spoon's blade is: from the middle out to `length`, at `angle`. */
export function spoonDistance(length: number, angle: number, x: number, y: number): { dist: number; t: number; nx: number; ny: number } {
  const ux = Math.cos(angle)
  const uy = Math.sin(angle)
  // The blade runs both ways from the middle.
  const along = Math.max(-length, Math.min(length, x * ux + y * uy))
  const cx = ux * along
  const cy = uy * along
  const dx = x - cx
  const dy = y - cy
  const dist = Math.hypot(dx, dy)
  return { dist, t: along, nx: dist > 1e-9 ? dx / dist : -uy, ny: dist > 1e-9 ? dy / dist : ux }
}
