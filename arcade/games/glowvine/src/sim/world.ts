// The things in a level: blooms to swing from, mushrooms to bounce on,
// brambles to miss, berries and moon drops to collect, perches to start
// from, and the lantern gate at the end. Units are metres, y up; the mist
// lies under y = 0. No DOM here.

/** A bloom: `still` hangs in place, `drift` moves on a loop, `puff` pops soon after it is grabbed and grows back, `fling` is a snapdragon that throws Bobbin on. */
export type AnchorKind = "still" | "drift" | "puff" | "fling"

/** A loop of motion: `ax`, `ay` the reach each way, `period` seconds, `phase` 0..1. */
export type Motion = { readonly ax: number; readonly ay: number; readonly period: number; readonly phase: number }

export type Anchor = {
  readonly kind: AnchorKind
  readonly bx: number
  readonly by: number
  readonly motion: Motion | null
  /** Where it is now. */
  x: number
  y: number
  /** Seconds until a popped puff grows back; 0 when it is there. */
  gone: number
  /** Seconds held, for a puff's countdown and the bloom's glow. */
  held: number
  /** Seconds since it was last grabbed: the bloom flares. */
  flare: number
}

/** A mushroom cap: an ellipse you bounce on, on a stem down into the mist. */
export type Cap = { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number; squash: number }

/** A bramble: a thorny ball (`r`) or a thorny bar from (x, y) to (x2, y2), maybe moving. */
export type Thorn = {
  readonly bx: number
  readonly by: number
  readonly x2: number | null
  readonly y2: number | null
  readonly r: number
  readonly motion: Motion | null
  x: number
  y: number
  /** Folded up and harmless: a kindness after falls. */
  asleep: boolean
}

/** Air that is not plain air: an updraft (a column that lifts) or moonlight (an oval where Bobbin floats). Half-sizes. */
export type Zone = { readonly kind: "draft" | "moon"; readonly x: number; readonly y: number; readonly rx: number; readonly ry: number }
/** A ring of light: flying through it gives a push. Once, until a fall. */
export type Hoop = { readonly x: number; readonly y: number; readonly r: number; used: boolean }

export type Berry = { readonly x: number; readonly y: number; taken: boolean }
/** `owned`: the child has it from an earlier flight. It hangs there pale, and can be taken again. */
export type Drop = { x: number; y: number; readonly index: number; taken: boolean; owned?: boolean; /** Woken by a full swing on the vine before it: asleep, it cannot be taken. */ awake?: boolean }
export type Perch = { readonly x: number; readonly y: number; lit: boolean }

export type World = {
  readonly anchors: Anchor[]
  readonly caps: Cap[]
  readonly thorns: Thorn[]
  readonly berries: Berry[]
  readonly drops: Drop[]
  readonly perches: Perch[]
  readonly zones: Zone[]
  readonly hoops: Hoop[]
  /** The lantern gate: crossing x = finish ends the level. `null` in endless. */
  readonly finish: { readonly x: number; readonly y: number } | null
}

// ─── Level data ──────────────────────────────────────────────────────────────

/** Level data, compact: every list optional but the start. */
export type LevelData = {
  readonly name: string
  /** [x, y] or [x, y, kind] or [x, y, "drift", ax, ay, period, phase]. */
  readonly anchors: readonly AnchorSpec[]
  /** [x, y, rx, ry?]. */
  readonly caps?: readonly (readonly number[])[]
  /** [x, y, r] a ball; [x, y, r, x2, y2] a bar; ball with motion: [x, y, r, "drift", ax, ay, period, phase]. */
  readonly thorns?: readonly ThornSpec[]
  /** Single berries [x, y] and arcs ["arc", x1, y1, x2, y2, lift, count]. */
  readonly berries?: readonly BerrySpec[]
  /** The three moon drops. */
  readonly drops: readonly (readonly [number, number])[]
  /** Perches: the first is the start, the rest checkpoints. */
  readonly perches: readonly (readonly [number, number])[]
  readonly finish: readonly [number, number]
  readonly zones?: readonly (readonly ["draft" | "moon", number, number, number, number])[]
  /** [x, y, r]. */
  readonly hoops?: readonly (readonly [number, number, number])[]
}

export type AnchorSpec =
  | readonly [number, number]
  | readonly [number, number, "still" | "puff" | "fling"]
  | readonly [number, number, "drift" | "puff", number, number, number, number?]
export type ThornSpec = readonly [number, number, number] | readonly [number, number, number, number, number] | readonly [number, number, number, "drift", number, number, number, number?]
export type BerrySpec = readonly [number, number] | readonly ["arc", number, number, number, number, number, number]

export function makeAnchor(x: number, y: number, kind: AnchorKind = "still", motion: Motion | null = null): Anchor {
  return { kind, bx: x, by: y, motion, x, y, gone: 0, held: 0, flare: 9 }
}

export function makeThorn(x: number, y: number, r: number, x2: number | null = null, y2: number | null = null, motion: Motion | null = null): Thorn {
  return { bx: x, by: y, x2, y2, r, motion, x, y, asleep: false }
}

/** Berries along a gentle arc from one point to another, lifted in the middle. */
export function arcBerries(x1: number, y1: number, x2: number, y2: number, lift: number, count: number): Berry[] {
  const out: Berry[] = []
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1)
    out.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t + lift * 4 * t * (1 - t), taken: false })
  }
  return out
}

export function buildWorld(data: LevelData): World {
  const anchors = data.anchors.map((a) => {
    const kind = (a[2] ?? "still") as AnchorKind
    if (a.length >= 6) {
      const m = a as readonly [number, number, string, number, number, number, number?]
      return makeAnchor(m[0], m[1], kind, { ax: m[3], ay: m[4], period: m[5], phase: m[6] ?? 0 })
    }
    return makeAnchor(a[0], a[1], kind)
  })
  const caps = (data.caps ?? []).map((c) => ({ x: c[0] as number, y: c[1] as number, rx: c[2] as number, ry: (c[3] ?? (c[2] as number) * 0.55) as number, squash: 0 }))
  const thorns = (data.thorns ?? []).map((t) => {
    if (t[3] === "drift") {
      const m = t as readonly [number, number, number, "drift", number, number, number, number?]
      return makeThorn(m[0], m[1], m[2], null, null, { ax: m[4], ay: m[5], period: m[6], phase: m[7] ?? 0 })
    }
    if (t.length === 5) return makeThorn(t[0], t[1], t[2], t[3] as number, t[4] as number)
    return makeThorn(t[0], t[1], t[2])
  })
  const berries: Berry[] = []
  for (const b of data.berries ?? []) {
    if (b[0] === "arc") berries.push(...arcBerries(b[1], b[2], b[3], b[4], b[5], b[6]))
    else berries.push({ x: b[0], y: b[1] as number, taken: false })
  }
  return {
    anchors,
    caps,
    thorns,
    berries,
    drops: data.drops.map(([x, y], index) => ({ x, y, index, taken: false })),
    perches: data.perches.map(([x, y], i) => ({ x, y, lit: i === 0 })),
    zones: (data.zones ?? []).map(([kind, x, y, rx, ry]) => ({ kind, x, y, rx, ry })),
    hoops: (data.hoops ?? []).map(([x, y, r]) => ({ x, y, r, used: false })),
    finish: { x: data.finish[0], y: data.finish[1] },
  }
}

/** Where a moving thing is at time `t` seconds: back and forth on one axis, or round an ellipse when it moves on both. */
export function moveX(bx: number, motion: Motion | null, t: number): number {
  if (!motion) return bx
  return bx + motion.ax * Math.sin((t / motion.period + motion.phase) * Math.PI * 2)
}

export function moveY(by: number, motion: Motion | null, t: number): number {
  if (!motion) return by
  const a = (t / motion.period + motion.phase) * Math.PI * 2
  return by + motion.ay * (motion.ax !== 0 ? Math.cos(a) : Math.sin(a))
}
