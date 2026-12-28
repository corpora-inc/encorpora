import assert from "node:assert/strict"
import { test } from "node:test"

import { COLS, freePieces, HITS, type Kind, KINDS, PICTURES, ROWS, SKIES, type Sky, TURNS } from "./bakes.ts"
import { CHILDREN, Follower, playOut, STILL, Sweeper } from "./players.ts"
import { CLOUD_Y, FLAT, H, HZ, R, Round, type RoundSpec, W } from "./round.ts"
import { wild, WILD_LEAST, WILD_MOST } from "./wild.ts"

const sky = (i: number) => SKIES[i] as Sky
const spec = (rows: readonly string[], at = 0, more: Partial<RoundSpec> = {}): RoundSpec => ({ rows, sky: sky(at), seed: 5, ease: 0, ...more })
const every = [...PICTURES.map((p) => ({ name: p.id, rows: p.rows, sky: p.sky })), ...SKIES.slice(0, 8).flatMap((_, s) => [1, 2, 3].map((k) => ({ name: `wild ${s}:${k}`, rows: wild(k * 71 + s, s), sky: s })))]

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

test("no two pictures are near twins", () => {
  // Where there are blocks, and tin alone where a cutter has it: what is seen at the end.
  const cells = (rows: readonly string[]) => Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x) => {
    const k = rows[y]?.[x] ?? "."
    return rows.some((r) => r.includes("T")) ? k === "T" : k !== "."
  })).flat()
  for (const [i, p] of PICTURES.entries()) for (const q of PICTURES.slice(i + 1)) {
    const [a, b] = [cells(p.rows), cells(q.rows)]
    const apart = a.filter((on, k) => on !== b[k]).length
    assert.ok(apart >= 8, `${p.id} and ${q.id}: ${apart}`)
  }
  assert.equal(new Set(PICTURES.map((p) => p.name)).size, PICTURES.length)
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

test("the comet is never into a block by its edge, never past the hat, never out of the sky: every wall, every step, at twice its speed", () => {
  for (const [n, one] of every.entries()) {
    const quick = { ...sky(one.sky), speed: 118, lift: true, oven: true, sprinkles: ["two", "sticky", "wide", "slow"] as const }
    const r = new Round({ rows: one.rows, sky: quick, seed: n + 1, ease: 0 })
    const hand = new Follower(CHILDREN.careful, n)
    const was = new Map<object, number>()
    for (let i = 0; i < 60 * HZ && !r.over; i++) {
      if (i % 2 === 0) hand.update(r, 2 / HZ)
      r.step()
      r.told.length = 0
      for (const c of r.comets) {
        const before = was.get(c)
        was.set(c, c.y)
        if (c.how !== "fly") continue
        assert.ok(c.x >= R - 1e-6 && c.x <= W - R + 1e-6 && c.y >= R - 1e-6 && Number.isFinite(c.vx + c.vy), `${one.name}: at ${c.x}, ${c.y}`)
        for (const b of r.blocks) {
          if (!b.alive) continue
          const [x, y] = [Math.max(b.x, Math.min(b.x + b.w, c.x)), Math.max(b.y, Math.min(b.y + b.h, c.y))]
          assert.ok(Math.hypot(c.x - x, c.y - y) > R - 0.3, `${one.name}: ${(R - Math.hypot(c.x - x, c.y - y)).toFixed(2)} into ${b.kind}`)
        }
        // On the step it goes past, the hat, edge and all, is not there.
        const line = CLOUD_Y - R
        if (before !== undefined && before < line && c.y >= line && c.vy > 0) assert.ok(Math.abs(c.x - r.cloud) > r.half + R, `${one.name}: past the hat`)
      }
    }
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

test("a dropped comet costs a moment and never a crumb, and in the first skies never the wall", () => {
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
  assert.deepEqual([r.crumbs, r.fell, r.riding], [10, 1, true])
  assert.ok(back > 0 && back < 1.5, `${back} s`)
})

test("one of two comets lost is told and counted, and brings no bird", () => {
  const r = new Round(spec(PICTURES[0]?.rows ?? []))
  r.throw()
  r.taste("two")
  Object.assign(r.comets[0] as object, { x: 5, y: H + 1.9, vx: 0, vy: 58 })
  Object.assign(r.comets[1] as object, { x: 60, y: 90, vx: 0, vy: -58 })
  r.told.length = 0
  for (let i = 0; i < 5; i++) r.step()
  assert.deepEqual([r.twins, r.fell, r.comets.length], [1, 0, 1])
  assert.ok(r.told.some((e) => e.t === "fell" && e.twin))
})

test("no wall ends with a piece in the air: the last one falls, may be caught, and then it is over", () => {
  let bitesAfter = 0
  for (const [n, one] of every.entries()) {
    let at = -1
    const r = playOut({ rows: one.rows, sky: sky(one.sky), seed: n, ease: 0 }, new Follower(CHILDREN.middling, n), 400, (q) => {
      if (q.won && at < 0) at = q.bites
    })
    if (r.over !== "clear") continue
    assert.equal(r.loose.length, 0, one.name)
    bitesAfter += r.bites - at
  }
  assert.ok(bitesAfter > 0, "some of the last pieces are caught")
})

test("only a piece of three or fewer comes away, by cutting or by ice, early or late, and none stands free at the start", () => {
  for (const one of every) assert.equal(freePieces(one.rows), 0, one.name)
  for (let s = 0; s < 8; s++) for (let seed = 1; seed < 40; seed++) assert.equal(freePieces(wild(seed, s)), 0)
  // The same post, of biscuit and of ice: what it held up falls with either.
  for (const post of ["b", "i"]) {
    const r = new Round(spec(["b.........", `${post}.........`, "bbbbb....."], 2))
    r.throw()
    Object.assign(r.comets[0] as object, { x: 16, y: 19.6, vx: -58, vy: 0.1 })
    let fell = false
    for (let i = 0; i < HZ && !fell; i++) {
      r.step()
      for (const e of r.told.splice(0)) if (e.t === "loose" && e.block.i === 0) fell = true
    }
    assert.ok(fell, post)
  }
  // However long it takes, the size does not grow.
  for (const [n, one] of every.entries()) {
    let run = 0
    playOut({ rows: one.rows, sky: sky(one.sky), seed: n + 9, ease: 0 }, new Follower(CHILDREN.careless, n), 400, (q) => {
      for (const e of q.told) if (e.t === "loose") {
        run = e.of + 1
        assert.ok(run <= 3, one.name)
      }
    })
  }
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

test("a wish is never lost: when a comet with no shine has it, she wants what is left of it or the one nearest, at once", () => {
  let hops = 0
  for (const [n, one] of every.entries()) playOut({ rows: one.rows, sky: sky(one.sky), seed: n, ease: 0 }, new Follower(CHILDREN.careless, n), 400, (r) => {
    for (const e of r.told) if (e.t === "spoiled") {
      hops += 1
      // Met in the same step it may be; else it is up.
      if (r.told.some((o) => o.t === "met")) continue
      assert.ok(r.wish.length > 0 || r.left <= 4, `${one.name}: none, ${r.left} left`)
      if (r.wish.length === 0) continue
      // The nearest there is.
      const far = (b: (typeof r.blocks)[number]) => Math.hypot(b.x + b.w / 2 - e.x, b.y + b.h / 2 - e.y)
      const open = r.blocks.filter((b) => b.alive && b.vx === 0 && b.kind !== "O" && b.kind !== "T" && !r.blocks.some((o) => o.alive && o.kind !== "O" && o.y > b.y && Math.abs(o.x - b.x) < 9))
      assert.ok(Math.min(...r.wish.map(far)) <= Math.min(...open.map(far)) + 25, one.name)
    }
  })
  assert.ok(hops > 60, `${hops}`)
})

test("in the tin walls it is the comet that does the work: a bird pecks away under one block in twenty", () => {
  let [pecks, blocks] = [0, 0]
  for (const [n, p] of PICTURES.filter((q) => q.sky === 9).entries()) for (let k = 0; k < 6; k++) playOut(spec(p.rows, 9, { seed: n * 31 + k }), new Follower(CHILDREN.careless, n * 17 + k), 400, (r) => {
    for (const e of r.told) {
      if (e.t === "peck") pecks += 1
      if (e.t === "break" || e.t === "loose") blocks += 1
    }
  })
  assert.ok(pecks / blocks < 0.05, `${pecks} of ${blocks}`)
})

test("a wall put down with a wide hat on, a twin lost and two pieces in the basket is picked up with all three", () => {
  const rows = PICTURES[20]?.rows ?? []
  const first = playOut(spec(rows, 4), new Follower(CHILDREN.careful, 4), 15)
  first.taste("wide")
  first.taste("sticky")
  Object.assign(first, { twins: 1, gold: 2, bites: 3, missed: 1 })
  const again = new Round(spec(rows, 4, { left: first.kept }))
  assert.deepEqual(again.kept, first.kept)
  assert.ok(again.half > new Round(spec(rows, 4)).half * 1.4)
})

test("a full basket is thrown back up, once, and each piece knocks one block", () => {
  const r = new Round(spec(PICTURES[0]?.rows ?? []))
  r.throw()
  Object.assign(r.comets[0] as object, { x: 5, y: 100, vx: 0, vy: -1 })
  r.gold = r.basket - 1
  r.loose.push({ gold: true, block: r.blocks[0] as (typeof r.blocks)[number], x: r.cloud, y: CLOUD_Y - 4, vy: 40 })
  const told: string[] = []
  const left = r.left
  for (let i = 0; i < HZ * 2.5; i++) {
    Object.assign(r.comets[0] as object, { x: 5, y: 100, vx: 0, vy: -1 })
    r.step()
    for (const e of r.told.splice(0)) told.push(e.t)
  }
  assert.deepEqual([told.filter((t) => t === "full").length, told.filter((t) => t === "toss").length], [1, r.basket])
  assert.ok(r.full && r.left <= left - r.basket + 1, `${left} to ${r.left}`)
})

test("only a comet straight off the hat brings her what she wished for, and then all of it, never more than three", () => {
  let [met, spoiled] = [0, 0]
  for (const [n, one] of every.entries()) {
    const r = new Round({ rows: one.rows, sky: sky(one.sky), seed: n, ease: 0 })
    const hand = new Follower(CHILDREN.careful, n)
    let fresh = false
    while (!r.over && r.time < 60) {
      if (Math.round(r.time * HZ) % 2 === 0) hand.update(r, 2 / HZ)
      const wish = r.wish
      assert.ok(wish.length <= 3 && wish.every((b) => b.kind !== "T"))
      r.step()
      for (const e of r.told.splice(0)) {
        if (e.t === "met") {
          assert.ok(fresh, one.name)
          assert.ok(wish.every((b) => !b.alive), one.name)
          met += 1
        }
        if (e.t === "cloud" || e.t === "throw") fresh = true
        else if ((e.t === "break" || e.t === "crack" || e.t === "slide" || e.t === "ting") && r.comets.every((c) => !c.shines)) {
          if (e.block.kind !== "T" && wish.includes(e.block)) spoiled += 1
          fresh = false
        }
      }
    }
  }
  assert.ok(met > 150 && spoiled > 20, `${met} met, ${spoiled} spoiled`)
})

test("the comet bounces only on the hat, and when the wall is down it is off over the top", () => {
  for (const [n, one] of every.entries()) playOut({ rows: one.rows, sky: sky(one.sky), seed: n, ease: 0 }, new Follower(CHILDREN.careless, n), 400, (r) => {
    for (const e of r.told) if (e.t === "cloud") assert.ok(!r.won && Math.abs(e.x - r.cloud) <= r.half + R + 8, one.name)
    if (r.won) assert.ok(r.comets.every((c) => c.how === "away" || c.how === "fetch"), one.name)
  })
})

test("a comet on the hat rolls from side to side, and goes the way it points when it is thrown", () => {
  const ways = [0.2, 0.7, 1.2, 1.7, 2.2, 2.7].map((t) => {
    const r = new Round(spec(PICTURES[0]?.rows ?? []))
    for (let i = 0; i < t * HZ; i++) r.step()
    const at = r.comets[0]?.at ?? 0
    r.throw()
    assert.equal(Math.sign(r.comets[0]?.vx ?? 0), Math.sign(at))
    return at
  })
  assert.ok(Math.min(...ways) < -0.4 && Math.max(...ways) > 0.4, ways.join())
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
    // Six rounds of each: one alone is luck.
    const list = Array.from({ length: 6 }, () => every.filter((e) => places.includes(e.sky))).flat()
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
  const swept = [run(() => new Sweeper(), early), run(() => new Sweeper(), late)] as const
  assert.ok(swept[0].fell > careless.fell * 4 && swept[1].cold > further.cold + 0.4, JSON.stringify(swept))
  // Nobody there: two throws, and the wall waits for a hand.
  for (const e of every) {
    const r = playOut({ rows: e.rows, sky: sky(e.sky), seed: 3, ease: 0 }, STILL, 120)
    assert.ok(r.waiting && r.riding && r.over === null && r.fell <= 2, `${e.name}: ${r.over} after ${r.fell}`)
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

test("the hands of real children too: no ten seconds with nothing knocked, falls and fetches counted", () => {
  for (const child of [CHILDREN.careless, CHILDREN.middling, CHILDREN.careful]) for (const [n, one] of every.entries()) for (let k = 0; k < 3; k++) {
    let hits = ""
    let since = 0
    playOut({ rows: one.rows, sky: sky(one.sky), seed: n * 31 + k, ease: 0 }, new Follower(child, n * 17 + k), 400, (r) => {
      if (r.hits !== hits) since = r.time
      hits = r.hits
      assert.ok(r.time - since < 10, `${one.name}: ${r.left} left`)
    })
  }
})

test("nineteen walls in twenty of the first sky take a careless child under seventy-five seconds, and none much more", () => {
  const seconds = PICTURES.filter((p) => p.sky === 0).flatMap((p, i) => Array.from({ length: 24 }, (_, k) => playOut(spec(p.rows, 0, { seed: i * 41 + k }), new Follower(CHILDREN.careless, i * 7 + k)).time)).sort((a, b) => a - b)
  assert.ok((seconds[Math.floor(seconds.length * 0.95)] as number) < 75, `${seconds[Math.floor(seconds.length * 0.95)]}`)
  assert.ok((seconds.at(-1) as number) < 82, `${seconds.at(-1)}`)
})

test("a cutter's wall: tin is all that is left, it was never knocked down, and no dough is shut in", () => {
  for (const p of PICTURES.filter((q) => q.sky === 9)) {
    const open = new Set<string>()
    const go = [[-1, -1]]
    for (const [x = 0, y = 0] of go) {
      if (x < -1 || y < -1 || x > COLS || y > p.rows.length || p.rows[y]?.[x] === "T" || open.has(`${x},${y}`)) continue
      open.add(`${x},${y}`)
      go.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
    }
    p.rows.forEach((row, y) => {
      ;[...row].forEach((k, x) => {
        assert.ok(k === "." || k === "T" || open.has(`${x},${y}`), `${p.id} at ${x},${y}`)
      })
    })
    const r = playOut(spec(p.rows, 9), new Follower(CHILDREN.careful, 3))
    assert.equal(r.over, "clear", p.id)
    assert.ok(r.blocks.every((b) => b.alive === (b.kind === "T")), p.id)
  }
})

test("a drifting wall goes to and fro as one, and always leaves room for a comet at the sides", () => {
  const rows = PICTURES.find((p) => p.sky === 8)?.rows ?? []
  let [lo, hi] = [W, 0]
  playOut(spec(rows, 8), new Follower(CHILDREN.middling, 2), 30, (r) => {
    for (const b of r.blocks) if (b.alive && b.vx === 0) {
      assert.ok(b.x > 2 * R && b.x + b.w < W - 2 * R, `${b.x}`)
      lo = Math.min(lo, b.x)
      hi = Math.max(hi, b.x)
    }
  })
  assert.ok(hi - lo > 65, `${lo} to ${hi}`)
})
