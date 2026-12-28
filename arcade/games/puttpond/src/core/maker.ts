// Makes a hole from a seed. A way is walked from cell to cell of a small grid,
// banks are built round it, and then the garden's own things are put in it.
// The way itself is never blocked: everything in it can be gone round, waited
// for or ridden.

import { type Rng, stream } from "../../../../parts/rng/index.ts"
import { type Frog, type Gate, type Hole, HZ, L, type Lily, type Post, R, type Sand, type Seg, size, type Spot, type Stop, type Stream, W } from "./sim.ts"

export type Thing = "stone" | "sand" | "stream" | "lily" | "frog" | "gate" | "toadstool"
export type Plan = {
  readonly cols: 2 | 3
  readonly rows: 3 | 4 | 5
  /** Cells from the tee to the cup, both counted. */
  readonly long: number
  readonly things: readonly Thing[]
  /** Of those, the one the garden is about: it lies in the way, not beside it. */
  readonly own: Thing | null
  /** How often two cells of the way that touch are one room: a shorter way for who sees it. */
  readonly rooms: number
  /** Before the cup opens: lanterns to roll through, small cups to go into. */
  readonly lamps: number
  readonly cups: number
  /** The child may lay a log. */
  readonly log: boolean
}
const EDGE = 5

type Cell = readonly [c: number, r: number]
const key = (c: Cell): string => `${c[0]},${c[1]}`
const STEPS: readonly Cell[] = [[0, -1], [1, 0], [-1, 0], [0, 1]]
const signOf = (rng: Rng): 1 | -1 => (rng.chance(0.5) ? 1 : -1)

function walk(rng: Rng, p: Plan): Cell[] {
  const from: Cell = [rng.int(p.cols), p.rows - 1]
  const path: Cell[] = [from]
  const on = new Set([key(from)])
  const go = (): boolean => {
    const end = path.at(-1) as Cell
    if (path.length === p.long) return end[1] === 0 || end[1] < p.rows - 2
    for (const s of rng.shuffle([...STEPS])) {
      const to: Cell = [end[0] + s[0], end[1] + s[1]]
      if (to[0] < 0 || to[0] >= p.cols || to[1] < 0 || to[1] >= p.rows || on.has(key(to))) continue
      path.push(to)
      on.add(key(to))
      if (go()) return true
      path.pop()
      on.delete(key(to))
    }
    return false
  }
  if (!go()) throw new Error(`no way of ${p.long} cells in ${p.cols} by ${p.rows}`)
  return path
}

/** How far a place is from a line. */
export function fromLine(w: Seg, x: number, y: number): number {
  const ex = w[2] - w[0]
  const ey = w[3] - w[1]
  const t = Math.max(0, Math.min(1, ((x - w[0]) * ex + (y - w[1]) * ey) / (ex * ex + ey * ey || 1)))
  return size(x - w[0] - ex * t, y - w[1] - ey * t)
}

export function makeHole(seed: number, plan: Plan): Hole {
  const rng = stream(seed, "puttpond hole")
  const path = walk(rng, plan)
  const cw = (W - EDGE * 2) / plan.cols
  const ch = (L - EDGE * 2) / plan.rows
  const x0 = (c: number) => EDGE + c * cw
  const y0 = (r: number) => EDGE + r * ch
  const mid = (c: Cell): Spot => [x0(c[0]) + cw / 2, y0(c[1]) + ch / 2]
  const at = new Map(path.map((c, i) => [key(c), i]))

  // Banks: every side of a cell that does not lead on.
  // A gate has a bank at both ends, or it could be walked round: no rooms where there is one.
  const rooms = plan.things.includes("gate") ? 0 : plan.rooms
  const open = new Set<string>()
  path.forEach((c, i) => {
    for (const s of STEPS) {
      const j = at.get(key([c[0] + s[0], c[1] + s[1]]))
      if (j !== undefined && j > i + 1 && rng.chance(rooms)) open.add(`${i}-${j}`)
    }
  })
  const joined = (i: number, j: number) => Math.abs(i - j) === 1 || open.has(`${Math.min(i, j)}-${Math.max(i, j)}`)
  const walls: Seg[] = []
  const slants: { at: Seg; x: number; y: number }[] = []
  path.forEach((c, i) => {
    const [l, t, r, b] = [x0(c[0]), y0(c[1]), x0(c[0]) + cw, y0(c[1]) + ch]
    const shut = (dx: number, dy: number) => {
      const j = at.get(key([c[0] + dx, c[1] + dy]))
      return j === undefined || !joined(i, j)
    }
    const side = { up: shut(0, -1), right: shut(1, 0), down: shut(0, 1), left: shut(-1, 0) }
    if (side.up) walls.push([l, t, r, t])
    if (side.left) walls.push([l, t, l, b])
    // The bank between two cells is one bank.
    if (side.right && !at.has(key([c[0] + 1, c[1]]))) walls.push([r, t, r, b])
    if (side.down && !at.has(key([c[0], c[1] + 1]))) walls.push([l, b, r, b])
    // Slanted banks in the corners: a stroke into one comes out along the next lane.
    const end = i === 0 || i === path.length - 1
    const cut = (x: number, y: number, dx: number, dy: number) => {
      if (!end && !rng.chance(0.8)) return
      const s = end ? 7 : Math.min(cw, ch) * rng.pick([0.36, 0.44, 0.5])
      const seg: Seg = [x + dx * s, y, x, y + dy * s]
      walls.push(seg)
      slants.push({ at: seg, x, y })
    }
    if (side.up && side.left) cut(l, t, 1, 1)
    if (side.up && side.right) cut(r, t, -1, 1)
    if (side.down && side.left) cut(l, b, 1, -1)
    if (side.down && side.right) cut(r, b, -1, -1)
  })

  const tee = mid(path[0] as Cell)
  const end = mid(path.at(-1) as Cell)
  const cup: Spot = [end[0] + (rng.next() - 0.5) * (cw - 24), end[1] + (rng.next() - 0.5) * (ch - 24)]
  /** The side of the cup with room. */
  const roomy = cup[0] > end[0] ? -1 : 1
  /** Sand beside it, on its own side of the bank. */
  const drift = (): Sand => {
    const rx = cw > 40 ? 7.5 : 5.5
    const most = cw / 2 - rx - 2
    return { x: end[0] + roomy * Math.min(most, roomy * (cup[0] - end[0]) + 15), y: cup[1], rx, ry: 8 }
  }

  // The garden's things, each in a cell of its own while there are cells.
  const posts: Post[] = []
  const sand: Sand[] = []
  const streams: Stream[] = []
  const lilies: Lily[] = []
  const frogs: Frog[] = []
  const gates: Gate[] = []
  const free = rng.shuffle(path.map((_, i) => i).slice(1, -1))
  /** Cells with a thing in them that nothing else may share. Sand is only ground. */
  const taken = new Set<number>()
  for (const thing of plan.things) {
    // Sand may lie beside the cup: for who comes in too hard.
    const mine = thing === plan.own
    const i = thing === "sand" && !mine && sand.length === 0 && rng.chance(0.4) ? undefined : free.pop()
    if (i === undefined) {
      if (thing === "sand") sand.push(drift())
      continue
    }
    const c = path[i] as Cell
    const to = path[i + 1] as Cell
    const [mx, my] = mid(c)
    const [l, t] = [x0(c[0]), y0(c[1])]
    // Which way the way goes out of this cell; and to one side of it.
    const ox = to[0] - c[0]
    const oy = to[1] - c[1]
    const s = signOf(rng)
    if (thing !== "sand") taken.add(i)
    const beside = (share: number): Spot => [mx + (oy !== 0 ? s * cw * share : 0), my + (ox !== 0 ? s * ch * share : 0)]
    switch (thing) {
      case "stone":
      case "toadstool": {
        const wide = thing === "stone" ? 4 + rng.next() * 1.4 : 4.6
        const half = (oy !== 0 ? cw : ch) / 2 - 2
        const r = mine ? Math.min(wide, (half - R - 0.6) / 2) : wide
        if (mine) {
          // Two of them, one to each side, and the way between: a little off, and it is met.
          const d = Math.min(half - r, r + R + 0.6 + rng.next() * 1.8)
          for (const q of [-1, 1]) posts.push({ kind: thing, x: mx + (oy !== 0 ? q * d : 0), y: my + (ox !== 0 ? q * d : 0), r })
          break
        }
        const [x, y] = beside(0.17)
        posts.push({ kind: thing, x, y, r })
        break
      }
      case "sand": {
        if (mine) {
          // From bank to bank.
          sand.push(oy !== 0 ? { x: mx, y: my, rx: cw * 0.5 - 1, ry: ch * 0.27 } : { x: mx, y: my, rx: cw * 0.27, ry: ch * 0.5 - 1 })
          break
        }
        const [x, y] = beside(0.2)
        sand.push({ x, y, rx: cw * 0.26, ry: ch * 0.24 })
        break
      }
      case "stream": {
        // Along the lane, the way the child is going; or across it.
        const v = 66
        const band = 15
        if (rng.chance(0.5)) streams.push({ x: l, y: t, w: cw, h: ch, fx: ox * v, fy: oy * v })
        else if (oy !== 0) streams.push({ x: l, y: my - band / 2, w: cw, h: band, fx: s * v * 0.8, fy: 0 })
        else streams.push({ x: mx - band / 2, y: t, w: band, h: ch, fx: 0, fy: s * v * 0.8 })
        break
      }
      case "lily":
        lilies.push({ x: mx, y: my, r: Math.min(cw, ch) * 0.36, spin: s * 2.1 })
        break
      case "frog": {
        const j = Math.min(path.length - 1, i + 2 + rng.int(2))
        // Where it sets the acorn down stays clear too.
        if (j < path.length - 1) taken.add(j)
        const [x, y] = beside(mine ? 0.03 : 0.2)
        const [tx, ty] = j === path.length - 1 ? [cup[0] + roomy * 9, cup[1]] : mid(path[j] as Cell)
        frogs.push({ x, y, tx, ty })
        break
      }
      case "gate": {
        const x = ox > 0 ? l + cw : l
        const y = oy > 0 ? t + ch : t
        const period = Math.round(3.2 * HZ)
        gates.push({ at: ox !== 0 ? [x, t, x, t + ch] : [l, y, l + cw, y], period, open: Math.round(period * 0.58), phase: rng.int(period) })
        break
      }
    }
  }
  // A frog never sets it down on a stone.
  const softly = (f: Frog): Frog => {
    let { tx, ty } = f
    for (const p of posts) {
      const d = size(tx - p.x, ty - p.y)
      const room = p.r + R + 1
      if (d >= room) continue
      tx = p.x + (d > 0.01 ? (tx - p.x) / d : 1) * room
      ty = p.y + (d > 0.01 ? (ty - p.y) / d : 0) * room
    }
    return { ...f, tx, ty }
  }
  const way: Spot[] = [...path.slice(0, -1).map(mid), cup]
  /** Whether a thing so big stands free here. */
  const roomAt = (x: number, y: number, r: number): boolean =>
    walls.every((w) => fromLine(w, x, y) > r) && posts.every((p) => size(p.x - x, p.y - y) > p.r + r) && frogs.every((f) => size(f.x - x, f.y - y) > r + 9 && size(f.tx - x, f.ty - y) > r + 3) && size(cup[0] - x, cup[1] - y) > r + 9
  const stops: Stop[] = []
  const cells = rng.shuffle(path.map((_, i) => i).slice(1, -1))
  for (const kind of [...Array<"cup">(plan.cups).fill("cup"), ...Array<"lamp">(plan.lamps).fill("lamp")]) {
    // A lantern stands out of the way, so that it must be gone for; a small cup nearer the middle.
    const share = kind === "lamp" ? 0.26 : 0.12
    search: for (const i of cells) {
      if (taken.has(i) || stops.some((s) => s.i === i)) continue
      const [mx, my] = mid(path[i] as Cell)
      for (const [dx, dy] of rng.shuffle([[1, 1], [1, -1], [-1, 1], [-1, -1]] as [number, number][])) {
        const [x, y] = [mx + dx * cw * share, my + dy * ch * share]
        if (!roomAt(x, y, 6)) continue
        stops.push({ kind, x, y, i })
        break search
      }
    }
  }
  stops.sort((a, b) => a.i - b.i)
  // Every place a log could lie, both ways round; `threeLogs` in gardens.ts keeps three of them.
  const logs: Seg[] = []
  if (plan.log) for (const i of cells) {
    if (taken.has(i) || stops.some((s) => s.i === i)) continue
    const [x, y] = mid(path[i] as Cell)
    const q = Math.min(cw, ch) * 0.24
    if (posts.every((p) => size(p.x - x, p.y - y) > p.r + q + R) && stops.every((s) => size(s.x - x, s.y - y) > q + 5) && frogs.every((f) => size(f.x - x, f.y - y) > q + 5)) logs.push([x - q, y - q, x + q, y + q], [x - q, y + q, x + q, y - q])
  }
  return { seed, way, stops, logs, cells: path.map((c) => [x0(c[0]), y0(c[1]), cw, ch] as const), tee, cup, walls, slants, posts, sand, streams, lilies, frogs: frogs.map(softly), gates }
}

/** What stands up from the ground or is drawn on it, as circles that hold all of each, whichever way the hole is turned. */
function things(hole: Hole): { readonly name: string; readonly x: number; readonly y: number; readonly r: number }[] {
  return [
    ...hole.posts.map((p) => ({ name: "post", x: p.x, y: p.y, r: p.r })),
    ...hole.lilies.map((l) => ({ name: "leaf", x: l.x, y: l.y, r: l.r + 1 })),
    ...hole.frogs.flatMap((f) => [{ name: "frog", x: f.x, y: f.y, r: 6 }, { name: "landing", x: f.tx, y: f.ty, r: 5 }]),
    ...hole.stops.map((s) => ({ name: s.kind === "cup" ? "small cup" : "lantern", x: s.x, y: s.y, r: 11 })),
    ...hole.logs.map(([a, b, c, d]) => ({ name: "log", x: (a + c) / 2, y: (b + d) / 2, r: size(c - a, d - b) / 2 + 1 })),
    { name: "cup", x: hole.cup[0], y: hole.cup[1], r: 8 },
    { name: "tee", x: hole.tee[0], y: hole.tee[1], r: 4 },
  ]
}
/** Two things drawn on one another, by name; or null. A frog may set the acorn down by the cup, and logs share a place: only one is ever offered there. */
export function crowded(hole: Hole): string | null {
  const all = things(hole)
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) {
    const d = size(a.x - b.x, a.y - b.y)
    if ((a.name === "log" && b.name === "log" && d < 0.01) || (a.name === "landing" && b.name === "cup") || (a.name === "post" && b.name === "post")) continue
    if (d < a.r + b.r) return `${a.name} and ${b.name}`
  }
  if (hole.posts.some((p) => hole.walls.some((w) => fromLine(w, p.x, p.y) < p.r + 1.4))) return "post and bank"
  for (const s of hole.stops) if (hole.streams.some((q) => s.x > q.x && s.x < q.x + q.w && s.y > q.y && s.y < q.y + q.h)) return `${s.kind} in the water`
  return null
}
