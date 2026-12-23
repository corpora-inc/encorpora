// The jars: six places with their own rules. Each is a convex outline, open
// at the top, so "inside the jar" is simply "on the inner side of every
// wall's line, by the creature's radius": no corner to snag on, nothing to
// tunnel through. Coordinates are jar units, x to the right and y down, with
// the jar's mouth at y = 0.

export type JarId = "pantry" | "teacup" | "moon" | "storm" | "honey" | "globe"

/** A wall's line: inside is where nx·x + ny·y >= d. (nx, ny) points inward. */
export type Plane = { readonly nx: number; readonly ny: number; readonly d: number }

/** A round bumper fixed in the jar: it gives a kick to whatever hits it. */
export type Bumper = { readonly x: number; readonly y: number; readonly r: number }

export type Gust = {
  /** Seconds between gusts. */
  readonly every: number
  /** Seconds a gust blows. */
  readonly length: number
  /** Sideways pull, jar units a second squared. */
  readonly force: number
  /** Seconds of warning before it blows. */
  readonly warn: number
}

export type Shake = {
  /** Seconds between shakes. */
  readonly every: number
  /** Seconds of warning before one. */
  readonly warn: number
  /** How hard it throws a creature of radius 1 upward, jar units a second. */
  readonly hop: number
}

export type Jar = {
  readonly id: JarId
  readonly name: string
  /** What hatches here. */
  readonly dragon: string
  readonly width: number
  /** The floor's lowest point. */
  readonly depth: number
  /** The inside, from the top of the left wall round to the top of the right. */
  readonly outline: readonly (readonly [number, number])[]
  readonly planes: readonly Plane[]
  /** Jar units a second squared. */
  readonly gravity: number
  /** 0: no bounce. */
  readonly bounce: number
  readonly friction: number
  /** The jar rocks: the most it leans (radians) and how long one rock takes (s). */
  readonly tilt: { readonly amp: number; readonly period: number } | null
  readonly bumpers: readonly Bumper[]
  readonly gust: Gust | null
  /** The jar is shaken now and then: everything in it hops. */
  readonly shake?: Shake
  /** How thick the air is; left out, ordinary air. */
  readonly air?: number
  /** A creature whose top stays above this line too long overflows the jar. */
  readonly danger: number
  /** Stars needed to open it. */
  readonly opensAt: number
}

export const GRAVITY = 40

function planesOf(outline: readonly (readonly [number, number])[], inside: readonly [number, number]): Plane[] {
  const planes: Plane[] = []
  for (let i = 0; i + 1 < outline.length; i++) {
    const [ax, ay] = outline[i] as readonly [number, number]
    const [bx, by] = outline[i + 1] as readonly [number, number]
    const len = Math.hypot(bx - ax, by - ay)
    let nx = -(by - ay) / len
    let ny = (bx - ax) / len
    if (nx * (inside[0] - ax) + ny * (inside[1] - ay) < 0) {
      nx = -nx
      ny = -ny
    }
    planes.push({ nx, ny, d: nx * ax + ny * ay })
  }
  return planes
}

/** Points along an arc, from angle a0 to a1 (radians, y down). */
function arc(cx: number, cy: number, r: number, a0: number, a1: number, steps: number): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return out
}

/** A straight jar with rounded bottom corners. */
function straight(width: number, depth: number, corner: number): [number, number][] {
  return [
    [0, -2],
    ...arc(corner, depth - corner, corner, Math.PI, Math.PI / 2, 4),
    ...arc(width - corner, depth - corner, corner, Math.PI / 2, 0, 4),
    [width, -2],
  ]
}

function make(spec: Omit<Jar, "planes">): Jar {
  return { ...spec, planes: planesOf(spec.outline, [spec.width / 2, spec.depth / 2]) }
}

// Every jar is taller than it is wide, like a phone held upright, and holds about
// as much as the others: a run lasts about as long in each.

const TEACUP_W = 10.4
const TEACUP_D = 13.2
/** The cup's wall, half of it: (x from the left rim, y down), widening to the rim. */
const TEACUP_HALF: readonly (readonly [number, number])[] = (
  [
    [0, -2],
    [0, 0],
    [0.3, 4.3],
    [0.9, 7.6],
    [1.9, 9.8],
    [3.6, 11.5],
    [5.8, 11.8],
  ] as const
).map(([x, y]) => [(x * TEACUP_W) / 11.6, y <= 0 ? y : (y * TEACUP_D) / 11.8] as const)

const MOON_W = 9.8
const MOON_SIDE = 8
const PANTRY_W = 9.2
const PANTRY_D = 14.1
const HONEY_W = 9.6
const HONEY_D = 14
const GLOBE_W = 9.4
const GLOBE_D = 13.8
const STORM_W = 9.2
const STORM_D = 14.8

export const JARS: readonly Jar[] = [
  make({
    id: "pantry",
    name: "Pantry Jar",
    dragon: "Ember Dragon",
    width: PANTRY_W,
    depth: PANTRY_D,
    outline: straight(PANTRY_W, PANTRY_D, 0.9),
    gravity: GRAVITY,
    bounce: 0.12,
    friction: 0.35,
    tilt: null,
    bumpers: [],
    gust: null,
    danger: 1.2,
    opensAt: 0,
  }),
  make({
    id: "teacup",
    name: "Rocking Teacup",
    dragon: "Jade Dragon",
    width: TEACUP_W,
    depth: TEACUP_D,
    outline: [...TEACUP_HALF, ...TEACUP_HALF.slice(0, -1).map(([x, y]) => [TEACUP_W - x, y] as [number, number]).reverse()],
    gravity: GRAVITY,
    bounce: 0.1,
    friction: 0.3,
    tilt: { amp: 0.12, period: 13 },
    bumpers: [],
    gust: null,
    danger: 1.2,
    opensAt: 2,
  }),
  make({
    id: "moon",
    name: "Moon Bowl",
    dragon: "Moon Dragon",
    width: MOON_W,
    depth: MOON_SIDE + MOON_W / 2,
    outline: [[0, -2], [0, MOON_SIDE], ...arc(MOON_W / 2, MOON_SIDE, MOON_W / 2, Math.PI, 0, 14).slice(1, -1), [MOON_W, MOON_SIDE], [MOON_W, -2]],
    gravity: GRAVITY * 0.55,
    bounce: 0.34,
    friction: 0.25,
    tilt: null,
    bumpers: [],
    gust: null,
    danger: 1.2,
    opensAt: 5,
  }),
  make({
    id: "storm",
    name: "Storm Bottle",
    dragon: "Storm Dragon",
    width: STORM_W,
    depth: STORM_D,
    outline: straight(STORM_W, STORM_D, 1.1),
    gravity: GRAVITY,
    bounce: 0.15,
    friction: 0.35,
    tilt: null,
    bumpers: [
      { x: 1.45, y: 10.3, r: 0.42 },
      { x: STORM_W - 1.45, y: 10.3, r: 0.42 },
    ],
    gust: { every: 13, length: 1.4, force: 11, warn: 1.4 },
    danger: 1.2,
    opensAt: 8,
  }),
  make({
    id: "honey",
    name: "Honey Pot",
    dragon: "Honey Dragon",
    width: HONEY_W,
    depth: HONEY_D,
    outline: straight(HONEY_W, HONEY_D, 2.2),
    gravity: GRAVITY,
    bounce: 0,
    friction: 0.7,
    tilt: null,
    bumpers: [],
    gust: null,
    air: 4.5,
    danger: 1.2,
    opensAt: 14,
  }),
  make({
    id: "globe",
    name: "Snow Globe",
    dragon: "Frost Dragon",
    width: GLOBE_W,
    depth: GLOBE_D,
    outline: straight(GLOBE_W, GLOBE_D, 3.6),
    gravity: GRAVITY * 0.8,
    bounce: 0.2,
    friction: 0.2,
    tilt: null,
    bumpers: [],
    gust: null,
    shake: { every: 21, warn: 1.3, hop: 7 },
    danger: 1.2,
    opensAt: 22,
  }),
]

export const JAR_IDS: readonly JarId[] = JARS.map((j) => j.id)

export function jarById(id: string): Jar {
  return JARS.find((j) => j.id === id) ?? (JARS[0] as Jar)
}

/** Where a circle of radius r may be, left to right, at height y. */
export function spanAt(jar: Jar, y: number, r: number): [number, number] {
  let lo = -Infinity
  let hi = Infinity
  for (const p of jar.planes) {
    if (Math.abs(p.nx) < 1e-6) continue
    const x = (p.d + r - p.ny * y) / p.nx
    if (p.nx > 0) lo = Math.max(lo, x)
    else hi = Math.min(hi, x)
  }
  return [lo, hi]
}
