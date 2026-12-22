// Who plays a hole, simulated: children of three kinds of care, one who only
// flings, and the snail, who looks at every way of hitting it and knows one
// that is good. The snail's search is also the proof that a hole can be done.

import { Rng } from "../../../../parts/rng/index.ts"
import { type Hole, play, powerFor, R, type Roll, type Seg, type Shot, size, type Spot } from "./sim.ts"

export type Stroke = Shot & { readonly tick: number }

const cross = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx
/** How near two lines come. */
function apart(a: Seg, b: Seg): number {
  const d1 = cross(a[2] - a[0], a[3] - a[1], b[0] - a[0], b[1] - a[1])
  const d2 = cross(a[2] - a[0], a[3] - a[1], b[2] - a[0], b[3] - a[1])
  const d3 = cross(b[2] - b[0], b[3] - b[1], a[0] - b[0], a[1] - b[1])
  const d4 = cross(b[2] - b[0], b[3] - b[1], a[2] - b[0], a[3] - b[1])
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0
  return Math.min(off(a, b[0], b[1]), off(a, b[2], b[3]), off(b, a[0], a[1]), off(b, a[2], a[3]))
}
function off(w: Seg, x: number, y: number): number {
  const ex = w[2] - w[0]
  const ey = w[3] - w[1]
  const t = Math.max(0, Math.min(1, ((x - w[0]) * ex + (y - w[1]) * ey) / (ex * ex + ey * ey || 1)))
  return size(x - w[0] - ex * t, y - w[1] - ey * t)
}
/** Whether an acorn can roll straight from one to the other: no bank and no stone between. */
export function clear(hole: Hole, a: Spot, b: Spot): boolean {
  const line: Seg = [a[0], a[1], b[0], b[1]]
  return hole.walls.every((w) => apart(line, w) > R - 0.6) && hole.posts.every((p) => off(line, p.x, p.y) > p.r + R - 0.6)
}

/** What a person would aim at from here: the cup if it can be seen, else as far along the way as can be. */
export function target(hole: Hole, from: Spot): { readonly at: Spot; readonly cup: boolean } {
  for (let i = hole.way.length - 1; i >= 0; i--) {
    const at = hole.way[i] as Spot
    if (size(at[0] - from[0], at[1] - from[1]) > 6 && clear(hole, from, at)) return { at, cup: i === hole.way.length - 1 }
  }
  // Nothing in plain sight: round the stone, along the way.
  let near = 0
  hole.way.forEach((w, i) => {
    const best = hole.way[near] as Spot
    if (size(w[0] - from[0], w[1] - from[1]) < size(best[0] - from[0], best[1] - from[1])) near = i
  })
  return { at: hole.way[Math.min(hole.way.length - 1, near + 1)] as Spot, cup: false }
}
/** How far it still is, along the way. */
export function remaining(hole: Hole, from: Spot): number {
  let best = Number.POSITIVE_INFINITY
  let rest = 0
  for (let i = hole.way.length - 1; i >= 0; i--) {
    const at = hole.way[i] as Spot
    const next = hole.way[i + 1]
    if (next) rest += size(next[0] - at[0], next[1] - at[1])
    if (clear(hole, from, at)) best = Math.min(best, rest + size(at[0] - from[0], at[1] - from[1]))
  }
  return Number.isFinite(best) ? best : 400
}

/** How far a child's hand is from what they mean: the aim in radians, the strength as a share. */
export type Child = { readonly aim: number; readonly strength: number; /** How often they do not look at the way, and hit at the cup. */ readonly hasty: number }
export const CHILDREN = {
  careless: { aim: 0.17, strength: 0.34, hasty: 0.16 },
  middling: { aim: 0.085, strength: 0.18, hasty: 0.05 },
  careful: { aim: 0.035, strength: 0.08, hasty: 0 },
} as const satisfies Record<string, Child>
/** Looks at nothing and pulls right back. */
export const FLINGER = "flinger"

/** `stuck`: strokes running that got nowhere. Even a small child then tries another way. */
export function childShot(hole: Hole, from: Spot, child: Child | typeof FLINGER, rng: Rng, stuck = 0): Shot {
  if (child === FLINGER) return { angle: rng.next() * Math.PI * 2, power: 1 }
  const { at, cup } = rng.chance(child.hasty) ? { at: hole.cup, cup: true } : target(hole, from)
  const d = size(at[0] - from[0], at[1] - from[1]) + (cup ? 7 : 0)
  return { angle: Math.atan2(at[1] - from[1], at[0] - from[0]) + rng.normal() * (child.aim + stuck * 0.35), power: powerFor(d * (1 + rng.normal() * child.strength)) }
}

/** After this many strokes the snail offers to carry it. */
export const NUDGE_AFTER = 6
/** Played to the cup. `most`: gives up there. With `nudge`, the snail's offer is taken when it comes. */
export function playHole(hole: Hole, child: Child | typeof FLINGER, seed: number, o: { readonly ease?: number; readonly most?: number; readonly nudge?: boolean } = {}): { readonly strokes: readonly Stroke[]; readonly holed: boolean; readonly nudged: boolean } {
  const rng = new Rng(seed)
  const strokes: Stroke[] = []
  let at = hole.tee
  let tick = rng.int(400)
  let nudged = false
  let stuck = 0
  while (strokes.length < (o.most ?? 30)) {
    if (o.nudge && strokes.length === NUDGE_AFTER) {
      at = beside(hole)
      nudged = true
    }
    const shot = { ...childShot(hole, at, child, rng, stuck), tick }
    strokes.push(shot)
    const roll = play(hole, at, shot, tick, o.ease ?? 0)
    if (roll.holed) return { strokes, holed: true, nudged }
    stuck = size(roll.x - at[0], roll.y - at[1]) < 9 ? Math.min(3, stuck + 1) : 0
    at = [roll.x, roll.y]
    tick = roll.tick + 60 + rng.int(300)
  }
  return { strokes, holed: false, nudged }
}

/** Where the snail sets it down: a short clear roll from the cup. */
export function beside(hole: Hole): Spot {
  for (const far of [15, 12, 10]) {
    for (let k = 0; k < 16; k++) {
      // From the side the way comes in at, round.
      const [px, py] = hole.way.at(-2) ?? hole.tee
      const a = Math.atan2(py - hole.cup[1], px - hole.cup[0]) + ((k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / 8
      const at: Spot = [hole.cup[0] + Math.cos(a) * far, hole.cup[1] + Math.sin(a) * far]
      const inside = hole.cells.some(([x, y, w, h]) => at[0] > x + R && at[0] < x + w - R && at[1] > y + R && at[1] < y + h - R)
      if (inside && clear(hole, at, hole.cup) && play(hole, at, straight(hole, at), 0).holed) return at
    }
  }
  return [hole.cup[0] + 9, hole.cup[1]]
}
export const straight = (hole: Hole, at: Spot): Shot => ({ angle: Math.atan2(hole.cup[1] - at[1], hole.cup[0] - at[0]), power: powerFor(size(hole.cup[0] - at[0], hole.cup[1] - at[1]) + 7) })

/** Every way of hitting it, `turns` round by `powers` strong, and where each leaves it. */
function* tries(hole: Hole, from: Spot, tick: number, turns: number, powers: number, ease: number): Generator<{ readonly shot: Stroke; readonly roll: Roll }> {
  for (let a = 0; a < turns; a++) for (let p = 1; p <= powers; p++) {
    const shot = { angle: (a / turns) * Math.PI * 2, power: p / powers, tick }
    yield { shot, roll: play(hole, from, shot, tick, ease) }
  }
}

/** What the snail would do from here: in, if it can be, else what leaves the least to go. */
export function advise(hole: Hole, from: Spot, tick: number, ease = 0): Stroke {
  let best: Stroke = { ...straight(hole, from), tick }
  let least = Number.POSITIVE_INFINITY
  const see = (shot: Stroke, roll: Roll) => {
    // Of two that go in, the softer.
    const left = roll.holed ? shot.power - 10 : remaining(hole, [roll.x, roll.y])
    if (left >= least) return
    least = left
    best = shot
  }
  see(best, play(hole, from, best, tick, ease))
  const { at } = target(hole, from)
  const plain = { angle: Math.atan2(at[1] - from[1], at[0] - from[0]), power: powerFor(size(at[0] - from[0], at[1] - from[1])), tick }
  see(plain, play(hole, from, plain, tick, ease))
  for (const { shot, roll } of tries(hole, from, tick, 48, 6, ease)) see(shot, roll)
  return best
}

export type Proof = readonly Stroke[]
/** The fewest strokes the search finds, played out. `wide`: how many places it goes on from after each stroke. */
export function prove(hole: Hole, o: { readonly wide: number; readonly turns: number; readonly powers: number; readonly most: number }): Proof | null {
  type Node = { readonly at: Spot; readonly tick: number; readonly by: Proof; readonly left: number }
  let edge: Node[] = [{ at: hole.tee, tick: 0, by: [], left: 0 }]
  for (let n = 1; n <= o.most; n++) {
    const next = new Map<string, Node>()
    for (const node of edge) {
      // A child can wait for the mill: so can the snail.
      for (const wait of hole.gates.length > 0 ? [0, 130, 260] : [0]) {
        for (const { shot, roll } of tries(hole, node.at, node.tick + wait, o.turns, o.powers, 0)) {
          const by = [...node.by, shot]
          if (roll.holed) return by
          const at: Spot = [roll.x, roll.y]
          const k = `${Math.round(at[0] / 5)},${Math.round(at[1] / 5)}`
          if (!next.has(k)) next.set(k, { at, tick: roll.tick, by, left: remaining(hole, at) })
        }
      }
    }
    edge = [...next.values()].sort((a, b) => a.left - b.left).slice(0, o.wide)
  }
  return null
}
/** Quick enough for a tap: careful play from the seed, a few times over. */
export function proveQuickly(hole: Hole, times = 24): Proof | null {
  let best: Proof | null = null
  for (let i = 0; i < times; i++) {
    const { strokes, holed } = playHole(hole, CHILDREN.careful, hole.seed + i, { most: NUDGE_AFTER })
    if (holed && (!best || strokes.length < best.length)) best = strokes
  }
  return best
}
/** Whether these strokes, one after another, end in the cup. */
export function replays(hole: Hole, proof: Proof): boolean {
  let at = hole.tee
  for (const [i, s] of proof.entries()) {
    const roll = play(hole, at, s, s.tick)
    if (roll.holed) return i === proof.length - 1
    at = [roll.x, roll.y]
  }
  return false
}
