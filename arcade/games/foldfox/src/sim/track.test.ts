// The generator: every hand-made piece can be run from any lane, at the
// slowest and the fastest speed it is laid at, with a child's timing; and the
// whole endless track can be run, over many seeds, into the fastest stretch.

import assert from "node:assert/strict"
import { test } from "node:test"

import { autopilot } from "./autopilot.ts"
import { type Obstacle, speedAt } from "./physics.ts"
import { PIECES, readPiece, tierAt } from "./pieces.ts"
import { solve } from "./solver.ts"
import { BIOME_LEN, biomeAt, gapTime, PAL_INTO, RUNWAY, Track } from "./track.ts"
import { World } from "./world.ts"

const TIER_START = [0, 260, 720, 1400, 2400]
const TIER_END = [259, 719, 1399, 2399, 4000]

test("every piece reads, and its tiers are real", () => {
  const ids = new Set<string>()
  for (const p of PIECES) {
    assert.ok(!ids.has(p.id), `${p.id} is unique`)
    ids.add(p.id)
    assert.ok(readPiece(p).length > 0, p.id)
    assert.ok(p.tiers[0] <= p.tiers[1] && p.tiers[1] < TIER_START.length, p.id)
  }
  for (let tier = 0; tier < TIER_START.length; tier++) {
    const n = PIECES.filter((p) => p.tiers[0] <= tier && tier <= p.tiers[1]).length
    assert.ok(n >= 6, `tier ${tier} has ${n} pieces to choose from`)
  }
})

test("every piece can be run from every lane, mirrored or not, slowest and fastest, on a child's timing", () => {
  const fails: string[] = []
  for (const p of PIECES) {
    for (const from of [TIER_START[p.tiers[0]] as number, TIER_END[p.tiers[1]] as number]) {
      for (const [mirror, ease] of [
        [false, 0],
        [true, 0],
        [false, 1],
      ] as const) {
        const track = new Track(1, { only: [p], from, noItems: true, mirror, ease })
        track.extend(from + RUNWAY + 0.5)
        const pieceEnd = track.end
        track.extend(pieceEnd + 100)
        for (const lane of [0, 1, 2]) {
          // Choices a tenth of a second apart, then the same shifted by half: no frame-perfect press.
          for (const offsetTicks of [0, 6]) {
            const r = solve({ near: track.near, from: from + RUNWAY - 0.5, to: pieceEnd + 2, step: 0.1, offsetTicks, lanes: [lane], ease })
            if (!r.ok) fails.push(`${p.id} at ${from} m${mirror ? " mirrored" : ""}${ease ? " eased" : ""} from lane ${lane} (offset ${offsetTicks}): stuck ${(r.reached - from - RUNWAY).toFixed(1)} m in`)
          }
        }
      }
    }
  }
  assert.deepEqual(fails, [])
})

test("the solver is not fooled: a full row of walls, a closing corridor, three carts", () => {
  const impossible = ["0  w  w  w", "0  w  w  .\n4  .  w  w", "0  c  c  c", "0  h  h  h\n3  w  w  w"]
  for (const rows of impossible) {
    const track = new Track(1, { only: [{ id: `x${rows}`, tiers: [0, 4], weight: 1, rows }], noItems: true, mirror: false })
    track.extend(RUNWAY + 0.5)
    const end = track.end
    const r = solve({ near: track.near, from: 0, to: end + 2, step: 0.1 })
    assert.equal(r.ok, false, rows)
  }
})

test("the whole track runs, over many seeds, from the start into the fastest stretch", () => {
  for (let seed = 1; seed <= 8; seed++) {
    const track = new Track(seed)
    track.extend(3200)
    const r = solve({ near: track.near, from: 0, to: 3100, step: 0.1, lanes: [1], offsetTicks: seed % 2 === 0 ? 6 : 0 })
    assert.ok(r.ok, `seed ${seed}: stuck at ${r.reached.toFixed(0)} m`)
  }
})

test("a seed lays the same track every time", () => {
  const a = new Track(42)
  const b = new Track(42)
  a.extend(1500)
  b.extend(1500)
  const shape = (t: Track) => t.obstacles.map((o: Obstacle) => `${o.kind}${o.lane}@${o.z.toFixed(2)}`).join()
  assert.equal(shape(a), shape(b))
  assert.equal(a.stars.length, b.stars.length)
  const c = new Track(43)
  c.extend(1500)
  assert.notEqual(shape(a), shape(c))
})

test("the curve: kind at the start, thrilling later", () => {
  assert.equal(tierAt(0), 0)
  assert.equal(tierAt(5000), 4)
  assert.ok(gapTime(0) > gapTime(3000))
  const track = new Track(5)
  track.extend(4000)
  const density = (from: number, to: number) => track.obstacles.filter((o) => o.z >= from && o.z < to).length / (to - from)
  // Obstacles per second of running, early against late.
  const perSecond = (from: number, to: number) => density(from, to) * speedAt((from + to) / 2)
  assert.ok(perSecond(RUNWAY, 400) < perSecond(2600, 3400), "more to do each second later on")
  // Nothing in the runway.
  assert.equal(track.obstacles.filter((o) => o.z < RUNWAY).length, 0)
})

test("power-ups are laid along the way, and the first comes early", () => {
  const track = new Track(9)
  track.extend(3000)
  assert.ok(track.items.length >= 5, `${track.items.length} power-ups in 3 km`)
  assert.ok((track.items[0]?.z ?? 1e9) < 500, "the first by 500 m")
  assert.ok(new Set(track.items.map((i) => i.kind)).size >= 3, "more than one kind")
})

test("stars sit where a runner can take them: never inside an obstacle", () => {
  const track = new Track(3)
  track.extend(3000)
  for (const s of track.stars) {
    for (const o of track.near(s.z - 0.2, s.z + 0.2)) {
      if (o.lane !== s.lane || o.kind === "block" || o.kind === "cart") continue
      if (o.kind === "hedge") assert.ok(s.y > 0.85, `star over a hedge at ${s.z.toFixed(1)}`)
      if (o.kind === "arch") assert.ok(s.y < 1.0, `star under an arch at ${s.z.toFixed(1)}`)
      if (o.kind === "wall") assert.fail(`star in a wall at ${s.z.toFixed(1)}`)
    }
  }
})

test("the autopilot (title screen and stress load) runs a long way untouched", () => {
  let far = 0
  for (const seed of [1, 2, 3]) {
    const world = new World({ seed, learned: ["jump", "slide", "lane"] })
    for (let i = 0; i < 60 * 120 && world.status === "running"; i++) {
      const a = autopilot(world)
      if (a) world.input(a)
      world.update(1 / 60)
    }
    far = Math.max(far, world.distance)
  }
  assert.ok(far > 600, `best autopilot run ${far.toFixed(0)} m`)
})

test("each land holds at most one pal piece, on a risky line, and most lands hold one", () => {
  let lands = 0
  let found = 0
  for (let seed = 1; seed <= 8; seed++) {
    const track = new Track(seed)
    track.extend(5 * BIOME_LEN + 200)
    const pals = track.stars.filter((s) => s.pal)
    const per = new Map<number, number>()
    for (const p of pals) {
      const land = biomeAt(p.z)
      per.set(land, (per.get(land) ?? 0) + 1)
      assert.ok(p.z >= land * BIOME_LEN + PAL_INTO, `seed ${seed}: a pal at ${p.z.toFixed(0)} m comes after the land's first stretch`)
      // Risky: up in a jump's arc, or along a rooftop.
      assert.ok(p.y > 1.4, `seed ${seed}: a pal at ${p.z.toFixed(0)} m is ${p.y.toFixed(2)} m up`)
    }
    for (const [land, n] of per) assert.equal(n, 1, `seed ${seed}: land ${land} has ${n}`)
    lands += 5
    found += per.size
  }
  assert.ok(found >= lands * 0.8, `${found} of ${lands} lands hold a pal piece`)
})

test("the stress load and the title's runner lay no pal pieces", () => {
  const track = new Track(4, { noPals: true })
  track.extend(3000)
  assert.equal(track.stars.filter((s) => s.pal).length, 0)
})
