// Who plays a hole, simulated: children of three kinds of care, one who only
// flings, and the snail, who looks at every way of hitting it and knows one
// that is good. The snail's search is also the proof that a hole can be done.

import { Rng } from "../../../../parts/rng/index.ts"
import { fromLine } from "./maker.ts"
import type { Thing } from "./maker.ts"
import { allDone, type Hole, play, powerFor, R, Roll, type Seg, type Shot, size, type Spot, toward } from "./sim.ts"

export type Stroke = Shot & { readonly tick: number }

const cross = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx
/** How near two lines come. */
function apart(a: Seg, b: Seg): number {
  const d1 = cross(a[2] - a[0], a[3] - a[1], b[0] - a[0], b[1] - a[1])
  const d2 = cross(a[2] - a[0], a[3] - a[1], b[2] - a[0], b[3] - a[1])
  const d3 = cross(b[2] - b[0], b[3] - b[1], a[0] - b[0], a[1] - b[1])
  const d4 = cross(b[2] - b[0], b[3] - b[1], a[2] - b[0], a[3] - b[1])
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0
  return Math.min(fromLine(a, b[0], b[1]), fromLine(a, b[2], b[3]), fromLine(b, a[0], a[1]), fromLine(b, a[2], a[3]))
}
/** Whether an acorn can roll straight from one to the other: no bank and no stone between. */
export function clear(hole: Hole, a: Spot, b: Spot): boolean {
  const line: Seg = [a[0], a[1], b[0], b[1]]
  return hole.walls.every((w) => apart(line, w) > R - 0.6) && hole.posts.every((p) => fromLine(line, p.x, p.y) > p.r + R - 0.6)
}

/** What is to do next, and where on the way it is: the first stop not done, or the cup. */
function goals(hole: Hole, did: number): { readonly at: Spot; readonly i: number; readonly cup: boolean }[] {
  return [...hole.stops.flatMap((s, k) => (did & (1 << k) ? [] : [{ at: [s.x, s.y] as Spot, i: s.i, cup: s.kind === "cup" }])), { at: hole.cup, i: hole.way.length - 1, cup: true }]
}
/** What a person would aim at from here: the next thing to do if it can be seen, else as far along the way to it as can be. */
export function target(hole: Hole, from: Spot, did = 0): { readonly at: Spot; readonly cup: boolean; readonly lamp: boolean } {
  const next = goals(hole, did)[0] as ReturnType<typeof goals>[number]
  if (clear(hole, from, next.at)) return { at: next.at, cup: next.cup, lamp: !next.cup }
  let best: Spot | null = null
  let least = Number.POSITIVE_INFINITY
  let near = 0
  hole.way.forEach((w, i) => {
    const at = hole.way[near] as Spot
    if (size(w[0] - from[0], w[1] - from[1]) < size(at[0] - from[0], at[1] - from[1])) near = i
    if (Math.abs(i - next.i) >= least || size(w[0] - from[0], w[1] - from[1]) <= 6 || !clear(hole, from, w)) return
    least = Math.abs(i - next.i)
    best = w
  })
  // Nothing in plain sight: round the stone, along the way.
  const on = Math.max(0, Math.min(hole.way.length - 1, near + (Math.sign(next.i - near) || 1)))
  return { at: best ?? (hole.way[on] as Spot), cup: false, lamp: false }
}
/** How far it still is, along the way, by everything that is to do. */
export function remaining(hole: Hole, from: Spot, did = 0): number {
  const along: number[] = [0]
  for (let i = 1; i < hole.way.length; i++) {
    const [a, b] = [hole.way[i - 1] as Spot, hole.way[i] as Spot]
    along.push((along[i - 1] as number) + size(b[0] - a[0], b[1] - a[1]))
  }
  const list = goals(hole, did)
  const first = list[0] as (typeof list)[number]
  const gap = (i: number, j: number) => Math.abs((along[i] as number) - (along[j] as number))
  let rest = 0
  for (let k = 1; k < list.length; k++) rest += gap((list[k - 1] as (typeof list)[number]).i, (list[k] as (typeof list)[number]).i) + 20
  let best = clear(hole, from, first.at) ? size(first.at[0] - from[0], first.at[1] - from[1]) : 400
  hole.way.forEach((w, i) => {
    const far = size(w[0] - from[0], w[1] - from[1]) + gap(i, first.i)
    if (far < best && clear(hole, from, w)) best = far
  })
  return best + rest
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
/** Presses Space and Space again: the keys' own first aim, always. */
export const PRESSER = "presser"
/** The same, but takes the snail's line whenever it is to be had. */
export const ASKER = "asker"
export type Player = Child | typeof FLINGER | typeof PRESSER | typeof ASKER
/** Where the keys begin: up the garden, or as it was hit last, and softly. It is for the child to aim. */
export const keysFrom = (last: Shot | null): Shot => ({ angle: last?.angle ?? -Math.PI / 2, power: 0.12 })

/** `stuck`: strokes running that got nowhere. Even a small child then tries another way. */
export function childShot(hole: Hole, from: Spot, child: Player, rng: Rng, stuck = 0, did = 0): Shot {
  if (child === PRESSER || child === ASKER) return keysFrom(null)
  if (child === FLINGER) return { angle: rng.next() * Math.PI * 2, power: 1 }
  const { at, cup, lamp } = rng.chance(child.hasty) ? { at: hole.cup, cup: true, lamp: false } : target(hole, from, did)
  const d = size(at[0] - from[0], at[1] - from[1]) + (cup ? 7 : lamp ? 12 : 0)
  return { angle: toward(at[1] - from[1], at[0] - from[0]) + rng.normal() * (child.aim + stuck * 0.35), power: powerFor(d * (1 + rng.normal() * child.strength)) }
}

const handled = (shot: Shot, child: Child, rng: Rng): Shot => ({ angle: shot.angle + rng.normal() * child.aim * 0.5, power: Math.max(0, Math.min(1, shot.power * (1 + rng.normal() * child.strength))) })

/** After this many strokes the snail offers to carry it. */
export const NUDGE_AFTER = 6
/** Two more for each small cup: it is that much longer. */
export const nudgeAfter = (hole: Hole): number => NUDGE_AFTER + 2 * hole.stops.length
/** Played to the cup. `most`: gives up there. With `nudge`, the snail's offer is taken when it comes. */
export function playHole(hole: Hole, child: Player, seed: number, o: { readonly ease?: number; readonly most?: number; readonly nudge?: boolean; /** Takes the snail's line whenever it is to be had, with a hand of their own. */ readonly asks?: boolean } = {}): { readonly strokes: readonly Stroke[]; readonly holed: boolean; readonly nudged: boolean } {
  const rng = new Rng(seed)
  const strokes: Stroke[] = []
  let at = hole.tee
  let tick = rng.int(400)
  let nudged = false
  let stuck = 0
  let did = 0
  while (strokes.length < (o.most ?? 30)) {
    if (o.nudge && strokes.length >= nudgeAfter(hole) && (strokes.length - nudgeAfter(hole)) % 2 === 0) {
      // The snail goes on offering.
      did = allDone(hole)
      at = beside(hole)
      nudged = true
    }
    const line = child !== ASKER && o.asks && strokes.length >= LINE_AFTER && typeof child !== "string" ? handled(wayOn(hole, at, did), child, rng) : child === ASKER && strokes.length >= LINE_AFTER ? { ...wayOn(hole, at, did), power: 0.12 } : null
    const shot = { ...(line ?? childShot(hole, at, child, rng, stuck, did)), tick }
    strokes.push(shot)
    const roll = play(hole, at, shot, tick, o.ease ?? 0, did)
    if (roll.holed) return { strokes, holed: true, nudged }
    did = roll.did
    stuck = size(roll.x - at[0], roll.y - at[1]) < 9 ? Math.min(3, stuck + 1) : 0
    at = [roll.x, roll.y]
    tick = roll.tick + 60 + rng.int(300)
  }
  return { strokes, holed: false, nudged }
}

/** Where the snail sets it down: a short clear roll from the cup, and of those the one that forgives a crooked aim best. */
export function beside(hole: Hole): Spot {
  let best: Spot = [hole.cup[0] + 9, hole.cup[1]]
  let most = 0
  for (const far of [13, 11, 9.5]) {
    for (let k = 0; k < 16; k++) {
      // From the side the way comes in at, round.
      const [px, py] = hole.way.at(-2) ?? hole.tee
      const a = toward(py - hole.cup[1], px - hole.cup[0]) + ((k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / 8
      const at: Spot = [hole.cup[0] + Math.cos(a) * far, hole.cup[1] + Math.sin(a) * far]
      const inside = hole.cells.some(([x, y, w, h]) => at[0] > x + R && at[0] < x + w - R && at[1] > y + R && at[1] < y + h - R)
      if (!inside || !clear(hole, at, hole.cup)) continue
      const { angle, power } = straight(hole, at)
      const goes = (turn: number, hard: number) => play(hole, at, { angle: angle + turn, power: Math.max(0, power + hard) }, 0, 0, allDone(hole)).holed
      if (!goes(0, 0)) continue
      let n = 1
      for (const turn of [-0.3, 0.3]) for (const hard of [-0.03, 0, 0.12]) n += Number(goes(turn, hard))
      if (n <= most) continue
      most = n
      best = at
      if (n === 7) return best
    }
  }
  return best
}
export const straight = (hole: Hole, at: Spot): Shot => ({ angle: toward(hole.cup[1] - at[1], hole.cup[0] - at[0]), power: powerFor(size(hole.cup[0] - at[0], hole.cup[1] - at[1]) + 7) })

/** Every way of hitting it, `turns` round by `powers` strong, and where each leaves it. */
function* tries(hole: Hole, from: Spot, tick: number, turns: number, powers: number, ease: number, did: number): Generator<{ readonly shot: Stroke; readonly roll: Roll }> {
  for (let a = 0; a < turns; a++) for (let p = 1; p <= powers; p++) {
    const shot = { angle: (a / turns) * Math.PI * 2, power: p / powers, tick }
    yield { shot, roll: play(hole, from, shot, tick, ease, did) }
  }
}

/** Whether a stroke this way, hit now, a little softer or a little harder, goes by without meeting a gate that is down. */
export function opensNow(hole: Hole, from: Spot, shot: Shot, tick: number, did = 0): boolean {
  if (hole.gates.length === 0) return true
  return [0.88, 1, 1.12].every((k) => {
    let met = false
    const roll = new Roll(hole, from, { ...shot, power: Math.min(1, shot.power * k) }, tick, 0, did)
    while (!roll.done && !met) roll.step((what) => {
      if (what.kind === "gate") met = true
    })
    return !met
  })
}
/** Strokes at a hole before the snail will say anything: it helps who has missed. */
export const LINE_AFTER = 2
/**
 * The snail's line: along the lane to the next thing in sight, as anyone could
 * see it. Nothing is searched, so it knows of no bank shot and no short cut,
 * and costs a tap nothing.
 */
export function wayOn(hole: Hole, from: Spot, did = 0): Shot {
  const { at, cup, lamp } = target(hole, from, did)
  const [dx, dy] = [at[0] - from[0], at[1] - from[1]]
  return { angle: toward(dy, dx), power: powerFor(size(dx, dy) + (cup ? 7 : lamp ? 12 : 0)) }
}

export type Proof = readonly Stroke[]
/** The fewest strokes the search finds, played out. `wide`: how many places it goes on from after each stroke. */
export function prove(hole: Hole, o: { readonly wide: number; readonly turns: number; readonly powers: number; readonly most: number }): Proof | null {
  type Node = { readonly at: Spot; readonly tick: number; readonly by: Proof; readonly left: number; readonly did: number }
  let edge: Node[] = [{ at: hole.tee, tick: 0, by: [], left: 0, did: 0 }]
  for (let n = 1; n <= o.most; n++) {
    const next = new Map<string, Node>()
    for (const node of edge) {
      // A child can wait for the mill: so can the snail.
      for (const wait of hole.gates.length > 0 ? [0, 130, 260] : [0]) {
        for (const { shot, roll } of tries(hole, node.at, node.tick + wait, o.turns, o.powers, 0, node.did)) {
          const by = [...node.by, shot]
          if (roll.holed) return by
          const at: Spot = [roll.x, roll.y]
          const k = `${Math.round(at[0] / 5)},${Math.round(at[1] / 5)},${roll.did}`
          if (!next.has(k)) next.set(k, { at, tick: roll.tick, by, left: remaining(hole, at, roll.did), did: roll.did })
        }
      }
    }
    edge = [...next.values()].sort((a, b) => a.left - b.left).slice(0, o.wide)
  }
  return null
}
/** Careful play from the seed, a few times over; it rests after each. */
export function* proving(hole: Hole, times = 24): Generator<void, Proof | null> {
  let best: Proof | null = null
  for (let i = 0; i < times; i++) {
    const { strokes, holed } = playHole(hole, CHILDREN.careful, hole.seed + i, { most: nudgeAfter(hole) })
    if (holed && (!best || strokes.length < best.length)) best = strokes
    yield
  }
  return best
}
export function proveQuickly(hole: Hole, times?: number): Proof | null {
  const on = proving(hole, times)
  for (;;) {
    const next = on.next()
    if (next.done) return next.value
  }
}
/** What a careful child does here, many times over: the strokes of each try. It rests after each. */
export function* carefully(hole: Hole, times = PAR_TRIES): Generator<void, readonly number[]> {
  const took: number[] = []
  for (let i = 0; i < times; i++) {
    took.push(playHole(hole, CHILDREN.careful, hole.seed + 1000 + i, { most: 24 }).strokes.length)
    yield
  }
  return took
}
export const PAR_TRIES = 30
/** Made by a careful child about two times in three: neither a gift nor out of reach. Never under two. */
const PAR_SHARE = 0.68
export function parFrom(took: readonly number[]): number {
  const share = (p: number) => took.filter((n) => n <= p).length / took.length
  let best = 2
  for (let p = 3; p <= 24; p++) if (Math.abs(share(p) - PAR_SHARE) < Math.abs(share(best) - PAR_SHARE)) best = p
  return best
}
/** Whether these strokes, one after another, ever met a thing of this kind. A gate is met by going through it, too. */
export function meets(hole: Hole, thing: Thing, strokes: readonly Stroke[]): boolean {
  const kind = thing === "frog" ? "hop" : thing
  let at = hole.tee
  let did = 0
  let met = false
  for (const s of strokes) {
    const roll = new Roll(hole, at, s, s.tick, 0, did)
    while (!roll.done && !met) {
      const [x, y] = [roll.x, roll.y]
      roll.step((what) => {
        if (what.kind === kind) met = true
      })
      if (thing === "gate" && roll.hop < 0 && hole.gates.some((g) => apart(g.at, [x, y, roll.x, roll.y]) === 0)) met = true
    }
    if (met) return true
    did = roll.did
    at = [roll.x, roll.y]
  }
  return false
}
/** How often a middling child meets it, on the way to the cup. */
export function metBy(hole: Hole, thing: Thing, times: number): number {
  let n = 0
  for (let i = 0; i < times; i++) n += Number(meets(hole, thing, playHole(hole, CHILDREN.middling, i * 53 + 11).strokes))
  return n / times
}
/** Whether these strokes, one after another, end in the cup. */
export function replays(hole: Hole, proof: Proof): boolean {
  let at = hole.tee
  let did = 0
  for (const [i, s] of proof.entries()) {
    const roll = play(hole, at, s, s.tick, 0, did)
    if (roll.holed) return i === proof.length - 1
    did = roll.did
    at = [roll.x, roll.y]
  }
  return false
}
