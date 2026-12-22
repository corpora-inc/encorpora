import assert from "node:assert/strict"
import { test } from "node:test"

import { COLS, HITS, type Kind, KINDS, PICTURES, ROWS, SKIES, type Sky, TURNS } from "./bakes.ts"
import { CHILDREN, Follower, playOut, STILL, Sweeper } from "./players.ts"
import { CLOUD_Y, FLAT, H, HZ, R, Round, type RoundSpec, W } from "./round.ts"
import { wild, WILD_LEAST, WILD_MOST } from "./wild.ts"

const sky = (i: number) => SKIES[i] as Sky
const spec = (rows: readonly string[], at = 0, more: Partial<RoundSpec> = {}): RoundSpec => ({ rows, sky: sky(at), seed: 5, ease: 0, ...more })
const every = [...PICTURES.map((p) => ({ name: p.id, rows: p.rows, sky: p.sky })), ...SKIES.flatMap((_, s) => [1, 2, 3].map((k) => ({ name: `wild ${s}:${k}`, rows: wild(k * 71 + s, s), sky: s })))]

test("every picture is ten wide, fits the sky, and uses no kind before its sky has shown it", () => {
  const seen = new Set<string>()
  assert.equal(new Set(PICTURES.map((p) => p.id)).size, PICTURES.length)
  for (const p of PICTURES) {
    assert.ok(p.rows.length <= ROWS, p.id)
    for (const row of p.rows) assert.match(row, new RegExp(`^[.${KINDS.join("")}]{${COLS}}$`), p.id)
    for (const k of p.rows.join("").replaceAll(".", "")) seen.add(k)
    const known = new Set(SKIES.slice(0, p.sky + 1).flatMap((s) => s.kinds))
    for (const k of p.rows.join("").replaceAll(".", "")) assert.ok(known.has(k as Kind), `${p.id} has ${k}`)
  }
  assert.equal(seen.size, KINDS.length - 1, "all but the oven, which is not laid in a wall")
})

test("a made wall is the same for one seed, the same both sides, and of a size a child finishes", () => {
  const all = new Set<string>()
  for (let s = 0; s < 8; s++) for (let seed = 1; seed <= 60; seed++) {
    const rows = wild(seed, s)
    assert.deepEqual(rows, wild(seed, s))
    const n = rows.join("").replaceAll(".", "").length
    assert.ok(n >= WILD_LEAST && n <= WILD_MOST, `${n}`)
    for (const r of rows) assert.equal([...r].reverse().join(""), r)
    all.add(rows.join())
  }
  assert.ok(all.size > 330, `${all.size} of 480 differ`)
})

test("the comet is never inside a block, never through the hat, never out of the sky: every wall, at its quickest", () => {
  for (const [n, one] of every.entries()) {
    const quick = { ...sky(one.sky), speed: 118, lift: true, oven: true, sprinkles: ["two", "sticky", "wide", "slow"] as const }
    let above = new Map<object, number>()
    playOut({ rows: one.rows, sky: quick, seed: n + 1, ease: 0 }, new Follower(CHILDREN.careful, n), 90, (r) => {
      const now = new Map<object, number>()
      for (const c of r.comets) {
        if (c.how !== "fly") continue
        assert.ok(c.x >= R - 1e-6 && c.x <= W - R + 1e-6 && c.y >= R - 1e-6 && c.y <= H + R + 1, `${one.name}: at ${c.x}, ${c.y}`)
        assert.ok(Number.isFinite(c.vx + c.vy))
        for (const b of r.blocks) if (b.alive && b.vx === 0) assert.ok(c.x <= b.x || c.x >= b.x + b.w || c.y <= b.y || c.y >= b.y + b.h, `${one.name}: inside ${b.kind}`)
        // Past the hat only where the hat was not. (Two steps between looks, and the hat moves.)
        const was = above.get(c)
        if (was !== undefined && was <= CLOUD_Y - R && c.y > CLOUD_Y - R) assert.ok(Math.abs(c.x - r.cloud) > r.half - 8, `${one.name}: through the hat`)
        now.set(c, c.y)
      }
      above = now
    })
  }
})

test("a comet moves less than half its own width in a step, at any speed there is", () => {
  for (const s of SKIES) assert.ok(((Round.top(s) + 26) * 1) / HZ < R, s.id)
})

test("no rally goes nowhere: with a hat that always catches, no comet meets nothing for ten seconds, and every wall is cleared", () => {
  for (const [n, one] of every.entries()) {
    let since = 0
    let left = -1
    let hits = ""
    const round = playOut({ rows: one.rows, sky: sky(one.sky), seed: n + 3, ease: 0 }, { update: (r) => {
      r.throw()
      const c = r.comets.filter((o) => o.how === "fly").sort((a, b) => b.y - a.y)[0]
      // Always dead centre: the hand that would loop for ever.
      if (c) r.steer(c.x)
    } }, 400, (r) => {
      const now = r.hits
      if (now !== hits || r.left !== left) since = r.time
      hits = now
      left = r.left
      assert.ok(r.time - since < 10, `${one.name}: nothing for ten seconds with ${r.left} left`)
    })
    assert.equal(round.over, "clear", one.name)
  }
})

test("a comet that goes nearly flat is turned, and soon", () => {
  const r = new Round(spec(["b........."]))
  r.throw()
  const c = r.comets[0] as (typeof r.comets)[number]
  Object.assign(c, { x: 50, y: 70, vx: 58, vy: 0.4 })
  let flat = 0
  for (let i = 0; i < HZ * 1.5; i++) {
    r.step()
    if (c.how === "fly" && Math.abs(c.vy) / Math.hypot(c.vx, c.vy) < FLAT * 0.98) flat += 1
  }
  assert.ok(flat / HZ < 0.35, `${(flat / HZ).toFixed(2)} s`)
})

test("where it meets the hat is where it goes: left is left, and further is flatter", () => {
  const angle = (at: number) => {
    const r = new Round(spec(["b........."]))
    r.throw()
    const c = r.comets[0] as (typeof r.comets)[number]
    Object.assign(c, { x: 50 + at * r.half, y: CLOUD_Y - R - 0.2, vx: 0, vy: 58 })
    r.step()
    return Math.atan2(c.vx, -c.vy)
  }
  const list = [-0.9, -0.5, 0.5, 0.9].map(angle)
  assert.ok(list.every((a, i) => i === 0 || a > (list[i - 1] as number)), list.join())
  assert.ok(Math.abs(angle(0)) > 0.03, "never quite straight up")
})

test("each kind breaks its own way", () => {
  // Under a row of biscuits, so that nothing is cut off.
  const knock = (row: string, at = 0) => {
    const r = new Round(spec(["bbbbbbbbbb", row], 1))
    r.throw()
    const c = r.comets[0] as (typeof r.comets)[number]
    Object.assign(c, { x: at * 10 + 5, y: 28, vx: 3, vy: -58 })
    const told: string[] = []
    for (let i = 0; i < HZ * 1.1; i++) {
      r.step()
      for (const e of r.told.splice(0)) told.push(e.t)
      if (c.y > 60) Object.assign(c, { y: 60, vx: 1, vy: 0 })
    }
    return { told, left: r.left, of: (i: number) => r.blocks[10 + i] as (typeof r.blocks)[number] }
  }
  assert.equal(knock("bbbbb.....", 2).left, 14)
  const cracker = knock("ccccc.....", 2)
  assert.deepEqual([cracker.left, cracker.of(2).hits], [15, 1])
  // Ice slides along the row and takes what it meets.
  const ice = knock("i...bbb...")
  assert.ok(ice.told.includes("slide"))
  assert.deepEqual([ice.of(0).alive, ice.of(1).alive, ice.of(2).alive], [false, false, true])
  assert.ok(knock("jbbbbb....").told.includes("puff"))
  // Popping sugar knocks its neighbours: one each side, and one over it.
  assert.equal(knock("bbbpbbbb..", 3).left, 14)
  assert.equal(knock("bkkkb.....", 2).of(2).hits, HITS.k - 1)
})

test("a piece cut off from the rest comes away by itself, and the hat may catch it", () => {
  const r = new Round(spec(["bbbb.bbbb.", ".........."]))
  r.throw()
  const c = r.comets[0] as (typeof r.comets)[number]
  Object.assign(c, { x: 15, y: 22, vx: 2, vy: -58 })
  let loose = 0
  let bites = 0
  for (let i = 0; i < HZ * 4 && bites < 1; i++) {
    r.steer(5)
    r.step()
    for (const e of r.told.splice(0)) {
      if (e.t === "loose") loose += 1
      if (e.t === "bite") bites += 1
    }
  }
  assert.equal(r.blocks[0]?.alive, false)
  assert.ok(loose >= 1 && bites >= 1, `${loose} loose, ${bites} caught`)
})

test("each sprinkle does what its picture says", () => {
  const fresh = (at = 7) => {
    const r = new Round(spec(PICTURES[4]?.rows ?? [], at))
    r.throw()
    return r
  }
  const plain = fresh()
  const [half, speed, left] = [plain.half, plain.speed, plain.left]
  const wide = fresh()
  wide.taste("wide")
  assert.ok(wide.half > half * 1.4)
  const slow = fresh()
  slow.taste("slow")
  assert.ok(slow.speed < speed * 0.7)
  const two = fresh()
  two.taste("two")
  assert.equal(two.comets.length, 2)
  const shower = fresh()
  shower.taste("shower")
  Object.assign(shower.comets[0] as object, { x: 50, y: 90, vx: 0, vy: -1 })
  for (let i = 0; i < HZ * 0.6; i++) shower.step()
  assert.ok(shower.left <= left - 3)
  const sticky = fresh()
  sticky.taste("sticky")
  Object.assign(sticky.comets[0] as object, { x: 50, y: CLOUD_Y - R - 0.1, vx: 0, vy: 58 })
  sticky.step()
  assert.equal(sticky.comets[0]?.how, "ride")
  const hot = fresh()
  hot.taste("hot")
  const c = hot.comets[0] as (typeof hot.comets)[number]
  Object.assign(c, { x: 45, y: 60, vx: 0.1, vy: -58 })
  for (let i = 0; i < HZ * 0.7; i++) hot.step()
  assert.ok(c.y < 30 && hot.left < left - 2, "straight through")
})

test("a dropped comet costs a moment and at most three crumbs, and in the first skies never the wall", () => {
  for (const at of [0, 1, 2]) assert.equal(sky(at).spare, null)
  const r = new Round(spec(PICTURES[0]?.rows ?? []))
  r.crumbs = 10
  r.throw()
  Object.assign(r.comets[0] as object, { x: 5, y: H - 2, vx: 0, vy: 58 })
  let back = -1
  for (let i = 0; i < HZ * 3 && back < 0; i++) {
    r.step()
    for (const e of r.told.splice(0)) if (e.t === "back") back = r.time
  }
  assert.equal(r.crumbs, 7)
  assert.equal(r.fell, 1)
  assert.ok(back > 0 && back < 1.5, `${back} s`)
  assert.equal(r.riding, true)
})

test("put down and picked up, a wall is as it was", () => {
  const rows = PICTURES[20]?.rows ?? []
  const first = playOut(spec(rows, 4), new Follower(CHILDREN.middling, 4), 20)
  const again = new Round(spec(rows, 4, { left: { hits: first.hits, drops: first.fell, crumbs: first.crumbs } }))
  assert.equal(again.hits, first.hits)
  assert.equal(again.left, first.left - first.blocks.filter((b) => b.alive && b.hits === 0).length)
  assert.deepEqual([again.fell, again.crumbs], [first.fell, first.crumbs])
  // One from another build, that does not fit, is a whole wall.
  assert.equal(new Round(spec(rows, 4, { left: { hits: "12", drops: 1, crumbs: 1 } })).fell, 0)
})

test("the same seed and the same hand make the same round", () => {
  const one = () => playOut(spec(PICTURES[16]?.rows ?? [], 3), new Follower(CHILDREN.careless, 9))
  const [a, b] = [one(), one()]
  assert.deepEqual([a.time, a.fell, a.crumbs, a.hits], [b.time, b.fell, b.crumbs, b.hits])
})

test("a careless child clears a wall in about a minute most of the time; a hat left still does clearly worse", () => {
  const run = (hand: (i: number) => ConstructorParameters<typeof Object>[0] & { update: (r: Round, dt: number) => void }, places: readonly number[]) => {
    const seconds: number[] = []
    let [fell, cold] = [0, 0]
    const list = every.filter((e) => places.includes(e.sky))
    for (const [i, e] of list.entries()) {
      const r = playOut({ rows: e.rows, sky: sky(e.sky), seed: i * 13 + 1, ease: 0 }, hand(i), 400)
      fell += r.fell
      if (r.over === "clear") seconds.push(r.time)
      else cold += 1
    }
    seconds.sort((a, b) => a - b)
    return { middle: seconds[seconds.length >> 1] ?? 999, within: seconds.filter((t) => t < 100).length / list.length, fell: fell / list.length, cold: cold / list.length }
  }
  const early = [0, 1, 2]
  const late = [3, 4, 5, 6, 7]
  const careless = run((i) => new Follower(CHILDREN.careless, i), early)
  assert.ok(careless.middle < 80 && careless.within > 0.75 && careless.cold === 0, JSON.stringify(careless))
  const further = run((i) => new Follower(CHILDREN.careless, i), late)
  assert.ok(further.cold < 0.4, JSON.stringify(further))
  for (const [name, hand] of [["still", () => STILL], ["swept", () => new Sweeper()]] as const) {
    const [a, b] = [run(hand, early), run(hand, late)]
    assert.ok(a.fell > careless.fell * 4 && a.middle > careless.middle * 1.25, `${name}: ${JSON.stringify(a)}`)
    assert.ok(b.cold > further.cold + 0.4, `${name}: ${JSON.stringify(b)}`)
  }
})

test("each changed rule is one that can be seen, and its walls are cleared like any other", async () => {
  const { wallOf } = await import("../save.ts")
  for (const turn of TURNS) {
    const wall = wallOf(`wild-5-${turn.id}`, 41)
    assert.ok(wall?.turn)
    const place = { ...sky(5), ...turn.sky }
    if (turn.lay) assert.notDeepEqual(wall.rows, wallOf("wild-5", 41)?.rows)
    if (turn.id === "pair") assert.equal(new Round({ rows: wall.rows, sky: place, seed: 1, ease: 0 }).comets.length, 2)
    let clear = 0
    for (let i = 0; i < 12; i++) {
      const w = wallOf(`wild-5-${turn.id}`, i * 7 + 1)
      if (playOut({ rows: w?.rows ?? [], sky: place, seed: i, ease: 0 }, new Follower(CHILDREN.careless, i), 400).over === "clear") clear += 1
    }
    assert.ok(clear >= 7, `${turn.id}: ${clear} of 12`)
  }
})
