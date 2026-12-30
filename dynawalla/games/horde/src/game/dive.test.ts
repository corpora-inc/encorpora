// The arcade's sea: what lives where, what opens when, and that each water and
// guardian does what it is for. Rules first, then the real game.
import assert from "node:assert/strict"
import { test } from "node:test"
import { type Deep, DIVERS, freshDeep, LAMPS, lanternsAt, mercy, mergeDeep, readDeep, recordDive, TRAILS } from "./deep.ts"
import { E_INDEX, ENEMIES } from "./enemies.ts"
import { headless, inside } from "./headless.ts"
import { freshProgress, mergeProgress, readProgress, recordRun } from "./progress.ts"
import { isOpen, KINDS, nextStage, opensAt, Tides, WATERS } from "./waters.ts"
import { makeWish, wishAt } from "./wishes.ts"
import { LINES, type Moment, Words } from "./words.ts"
import { LOOKS } from "../gfx/looks.ts"

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

test("every kind has a page, a look and a home; every water a guardian of its own", () => {
  const living = new Set(WATERS.flatMap((w) => [...w.cast.map((c) => c.key), w.guardian]))
  living.add("sporeling") // out of a sprig
  living.add("roly") // guards every water, deep down
  assert.deepEqual([...living].sort(), KINDS.map((k) => k.key).sort())
  for (const k of KINDS) {
    assert.ok(LOOKS[k.key], `${k.key} has no look`)
    assert.ok(E_INDEX[k.key] !== undefined)
  }
  assert.equal(new Set(WATERS.map((w) => w.guardian)).size, WATERS.length)
  assert.equal(new Set(KINDS.map((k) => k.name)).size, KINDS.length)
})

test("Dynawalla never meets the arcade's creatures", () => {
  const g = inside(headless({ arcade: false }))
  for (let i = 0; i < 4000; i++) assert.ok(E_INDEX[ENEMIES[g.pickType(i / 20)]!.key]! <= E_INDEX["warden"]!)
})

test("clearing what is offered opens every water in turn, and there is always a next dive", () => {
  const cleared = WATERS.map(() => 0)
  const order: number[] = []
  for (let n = 0; n < 60; n++) {
    const s = nextStage(cleared)
    assert.ok(isOpen(cleared, s.water))
    assert.equal(s.depth, (cleared[s.water] as number) + 1)
    if (!order.includes(s.water)) {
      order.push(s.water)
      assert.equal(n, opensAt(s.water), `${WATERS[s.water]?.name} is offered as soon as it opens`)
    }
    cleared[s.water] = s.depth
  }
  assert.deepEqual(order, [0, 1, 2, 3, 4, 5, 6])
})

test("a child stuck at one depth is offered another water, then comes back", () => {
  const cleared = [1, 1, 0, 0, 0, 0]
  const offered: number[] = []
  let stuck: Deep = { ...freshDeep(), cleared }
  for (let i = 0; i < 8; i++) {
    const { water, depth } = nextStage(stuck.cleared, stuck.tries)
    offered.push(water)
    stuck = recordDive(stuck, { water, depth, seconds: 90, cleared: false, wish: false, lit: {} }).deep
  }
  assert.equal(offered[0], offered[1])
  assert.notEqual(offered[1], offered[2])
  assert.equal(new Set(offered).size, 2, "both open waters, and only those")
  let d = { ...freshDeep(), cleared }
  for (let i = 0; i < 2; i++) d = recordDive(d, { water: offered[0] as number, depth: 2, seconds: 90, cleared: false, wish: false, lit: {} }).deep as typeof d
  assert.equal(d.tries[offered[0] as number], 2)
  assert.equal(recordDive(d, { water: 0, depth: 2, seconds: 90, cleared: true, wish: false, lit: {} }).deep.tries[0], 0)
})

test("a save from before the waters loads with every number it had", () => {
  const old = { v: 1, runs: 12, slain: 2600, best: { slain: 700, seconds: 240, level: 15 }, start: "swarm" }
  const p = readProgress(old)
  assert.deepEqual(p, old)
  const g = inside(headless({ progress: p }))
  g.progress = p
  g.ui.onStart()
  assert.equal(g.dive.stage.water, 0)
  assert.ok(g.build.has("swarm"))
})

test("a broken shelf reads as what can be trusted in it, and a choice not open is not kept", () => {
  assert.deepEqual(readDeep("x"), freshDeep())
  const d = readDeep({ cleared: [2, "3", -1, Number.NaN, 1e9], lit: { drifter: 40.8, nobody: 9 }, wishes: null, diver: "curl", trail: "pearl", short: {} })
  assert.deepEqual(d.cleared, [2, 0, 0, 0, 999, 0, 0])
  assert.deepEqual(readDeep({ cleared: [4, 3, 2, 1, 1, 1] }).cleared, [4, 3, 2, 1, 1, 1, 0], "a save from when there were six waters")
  assert.deepEqual(d.lit, { drifter: 40 })
  assert.equal(d.diver, "curl", "999 depths open every diver")
  assert.equal(readDeep({ diver: "curl", trail: "pearl" }).diver, "lumi")
  assert.equal(readDeep({ diver: "curl", trail: "pearl" }).trail, "bubbles")
})

test("two devices keep the larger of everything, and the whole save stays small", () => {
  const a = { ...freshDeep(), cleared: [3, 1, 0, 0, 0, 0], lit: { drifter: 10, husk: 4 }, wishes: 2, diver: "shelly" as const }
  const b = { ...freshDeep(), cleared: [1, 2, 0, 0, 0, 0], lit: { drifter: 30 }, wishes: 5 }
  const m = mergeDeep(a, b)
  assert.deepEqual([m.cleared, m.lit, m.wishes, m.diver], [[3, 2, 0, 0, 0, 0, 0], { drifter: 30, husk: 4 }, 5, "shelly"])
  assert.deepEqual(mergeProgress({ ...freshProgress(), deep: a }, freshProgress()).deep, a)
  assert.deepEqual(recordRun({ ...freshProgress(), deep: a }, { slain: 5, seconds: 9, level: 1 }).progress.deep, a)
  const full = { ...freshDeep(), cleared: WATERS.map(() => 999), lit: Object.fromEntries(KINDS.map((k) => [k.key, 1e8])), wishes: 1e6 }
  assert.ok(JSON.stringify(full).length < 1500)
})

test("a dive's news: who was met, what was cleared, what that opened, each once", () => {
  const dive = { water: 0, depth: 1, seconds: 140, cleared: true, wish: true, lit: { drifter: 80, queen: 1 } }
  const one = recordDive(freshDeep(), dive)
  const says = one.news.map((n) => n.says)
  for (const line of ["KELP WOOD IS OPEN", "SUNNY REEF, DEPTH 1: CLEARED", "NEW TRAIL: MINT", "YOU MET BOBBLE", "YOU MET QUEEN BOBBLE", "BOBBLE: LANTERN 2"]) assert.ok(says.includes(line), line)
  assert.deepEqual(recordDive(one.deep, { ...dive, cleared: false, wish: false, lit: { drifter: 1 } }).news, [])
})

test("two short dives make the sea gentler, without a word, and one good one puts it back", () => {
  let d = freshDeep()
  const short = { water: 0, depth: 1, seconds: 30, cleared: false, wish: false, lit: {} }
  assert.deepEqual(mercy(d, 0), { harm: 1, pace: 1, guard: 1 })
  d = recordDive(d, short).deep
  assert.deepEqual(mercy(d, 0), { harm: 1, pace: 1, guard: 1 })
  d = recordDive(d, short).deep
  assert.ok(mercy(d, 0).harm < 1 && mercy(d, 0).pace < 1)
  for (let i = 0; i < 9; i++) d = recordDive(d, short).deep
  assert.ok(mercy(d, 0).harm >= 0.45, "gentle, never harmless")
  assert.deepEqual(mercy(recordDive(d, { ...short, cleared: true }).deep, 0), { harm: 1, pace: 1, guard: 1 })
})

test("a near win never makes the sea harder, and a guardian who wins always makes it gentler", () => {
  const near = { water: 0, depth: 5, seconds: 81, cleared: false, wish: false, lit: {} }
  const d = readDeep({ short: 3 })
  assert.equal(recordDive(d, near).deep.short[0], 3)
  assert.equal(recordDive(d, { ...near, lost: true }).deep.short[0], 4)
  assert.equal(recordDive(d, { ...near, seconds: 200, lost: true }).deep.short[0], 4, "a long fight lost is still lost")
  assert.equal(recordDive(d, { ...near, seconds: 200 }).deep.short[0], 0)
  // In the game: the guardian came, and the child fell.
  const g = inside(headless({ seed: 4 }))
  g.progress = { ...freshProgress(), deep: d }
  g.ui.onStart()
  g.runT = 90
  g.guardianComes(1)
  g.invuln = 0
  g.hurt(1e6)
  g.step(1 / 60)
  assert.equal(g.progress.deep.short[0], 4)
})

test("wishes are never the same kind twice running, and each can be counted to its end", () => {
  const rng = seeded(7)
  let last = null
  const kinds = new Set<string>()
  for (let i = 0; i < 400; i++) {
    const w = makeWish({ water: i % 6, depth: 1 }, i, last, rng)
    assert.notEqual(w.kind, last)
    assert.ok(w.says.length <= 28 && !/undefined/.test(w.says), w.says)
    const done = { lit: { [w.key]: 1e4 }, gems: 1e4, cores: 99, level: 99, weapons: 5, bestBurst: 999, cleared: true, bestUnhurt: 1e4 }
    assert.equal(wishAt(w, done), w.goal, w.says)
    last = w.kind
    kinds.add(w.kind)
  }
  assert.equal(kinds.size, 8)
})

test("a line is not said again until the others have been; a dozen of each; none judges or counts", () => {
  for (const [moment, lines] of Object.entries(LINES)) {
    assert.ok(lines.length >= 12 && new Set(lines).size === lines.length, moment)
    for (const l of lines) assert.doesNotMatch(l, /\b(FAIL|LOST|LOSE|WRONG|DEAD|DIE|KILL|SLAIN|RUIN|DARK TOOK|SECOND|MINUTE|HURRY|QUICK!)\b|\d/, l)
    const words = new Words(seeded(3))
    let before = ""
    for (let round = 0; round < 6; round++) {
      const said = lines.map(() => words.say(moment as Moment))
      assert.equal(new Set(said).size, said.length, moment)
      assert.notEqual(said[0], before)
      before = said.at(-1) as string
    }
  }
})

test("the current carries, the ice slides, the rings warn before they rise, the chest pays once", () => {
  const cur = new Tides("current", 1, seeded(4))
  for (let i = 0; i < 300; i++) cur.update(1 / 60, 0, 0)
  assert.ok(Math.hypot(cur.cx, cur.cy) > 30)
  assert.ok(new Tides("ice", 1, seeded(1)).grip < 0.5 && new Tides("calm", 1, seeded(1)).grip === 1)
  const vents = new Tides("vents", 4, seeded(5))
  let seen = 0
  for (let i = 0; i < 60 * 40; i++) {
    const waiting = vents.vents.length
    const rose = vents.update(1 / 60, 0, 0).filter((e) => e.kind === "vent").length
    if (rose > 0) assert.ok(waiting >= rose, "a ring rose that was never shown")
    seen += rose
  }
  assert.ok(seen > 10)
  const ship = new Tides("treasure", 1, seeded(6))
  for (let i = 0; i < 600 && !ship.chest; i++) ship.update(1 / 60, 0, 0)
  const at = ship.chest as { x: number; y: number }
  assert.deepEqual(ship.update(1 / 60, at.x, at.y).map((e) => e.kind), ["treasure"])
  assert.equal(ship.chest, null)
})

for (const [i, w] of WATERS.entries()) {
  test(`${w.name}: its own creatures come, its guardian comes, and waking it clears the depth`, () => {
    const h = headless({ seed: 11 + i })
    const g = inside(h)
    g.progress = { ...freshProgress(), deep: { ...freshDeep(), cleared: WATERS.map((_, k) => (k === i ? 0 : 5)) } }
    g.water = i
    g.ui.onStart()
    g.build.stats.hp = g.build.stats.maxHp = 1e7
    const came = new Set<string>()
    const spawnAt = g.spawnAt.bind(g)
    g.spawnAt = (...a: number[]) => { came.add(ENEMIES[a[2] as number]!.key); return spawnAt(...a) }
    let guard = -1
    for (let k = 0; k < 60 * 100 && guard < 0; k++) {
      g.step(1 / 60)
      g.deaths = []
      g.levels.clear()
      for (let e = 0; e < g.E.pool.cap; e++) if (g.E.pool.alive[e] === 1 && ENEMIES[g.E.type[e]]!.key === w.guardian) guard = e
    }
    assert.ok(guard >= 0, "no guardian")
    // Let it fight a while: whatever it does must run, and must not leave the world broken.
    for (let k = 0; k < 60 * 20 && g.E.pool.alive[guard] === 1; k++) { g.step(1 / 60); g.deaths = []; g.levels.clear() }
    assert.ok(Number.isFinite(g.px) && Number.isFinite(g.E.x[guard]))
    // Which kinds one minute draws is chance; over many draws each must come.
    for (let k = 0; k < 600; k++) came.add(ENEMIES[g.pickCast(9)]!.key)
    for (const c of w.cast) assert.ok(came.has(c.key), `${c.key} never comes`)
    for (const key of came) assert.ok(w.cast.some((c) => c.key === key) || KINDS.some((x) => x.key === key), key)
    if (g.E.pool.alive[guard] === 1) g.slay(guard)
    assert.equal(g.dive.cleared, true)
    g.hurt(1e9)
    g.wallT += 1; g.ui.onRestart()
    assert.equal(g.progress.deep.cleared[i], 1)
  })
}

test("the water hushes as a guardian comes, and is itself again soon after", () => {
  const g = inside(headless({ seed: 3 }))
  g.ui.onStart()
  g.build.stats.hp = g.build.stats.maxHp = 1e7
  g.guardianComes(1)
  // As the frame loop does it: the scale eases to its target.
  let slowest = 1
  for (let i = 0; i < 60 * 3; i++) { g.timeScale += (g.timeScaleTarget - g.timeScale) * Math.min(1, 9 / 60); g.step(1 / 60); slowest = Math.min(slowest, g.timeScale) }
  assert.ok(slowest < 0.4)
  assert.ok(g.timeScale > 0.95)
})

test("a deep dive begins gently; the first depth is always what the creatures declare", () => {
  const harmAt = (depth: number, t: number) => {
    const g = inside(headless())
    g.progress = { ...freshProgress(), deep: { ...freshDeep(), cleared: [depth - 1, 0, 0, 0, 0, 0] } }
    g.water = 0
    g.ui.onStart()
    g.runT = t
    return g.harm()
  }
  assert.equal(harmAt(1, 0), 1)
  assert.equal(harmAt(1, 60), 1)
  assert.ok(Math.abs(harmAt(6, 0) / harmAt(6, 30) - 0.5) < 1e-9)
})

test("the pool breathes in and out, evenly, and says when it turns", () => {
  const pool = new Tides("breath", 1, seeded(3))
  let turns = 0
  let sum = 0
  let most = 0
  for (let i = 0; i < 60 * 40; i++) {
    turns += pool.update(1 / 60, 0, 0).filter((e) => e.kind === "turn").length
    sum += pool.breath
    most = Math.max(most, Math.abs(pool.breath))
  }
  assert.ok(turns >= 3 && turns <= 5)
  assert.ok(most > 0.95 && Math.abs(sum / 2400) < 0.05)
})

test("in the MOON POOL a breath in brings the creatures and gems, and a breath out takes them", () => {
  const moved = (breath: number) => {
    const g = inside(headless({ seed: 5 }))
    g.progress = { ...freshProgress(), deep: { ...freshDeep(), cleared: [9, 9, 9, 9, 9, 9, 0] } }
    g.water = 6
    g.ui.onStart()
    g.shoaled = g.burst = true
    g.director = () => {}
    g.build.weapons.length = 0
    g.build.stats.magnet = 0
    g.dive.tides.update = () => { g.dive.tides.breath = breath; return [] }
    g.dive.tides.breath = breath
    const i = g.spawnAt(g.px + 260, g.py, E_INDEX["prick"], 0)
    g.dropGem(g.px + 260, g.py, 1)
    for (let k = 0; k < 60; k++) g.step(1 / 60)
    return [g.E.x[i] - g.px, g.G.x[0] - g.px]
  }
  const [inE, inG] = moved(1) as [number, number]
  const [outE, outG] = moved(-1) as [number, number]
  assert.ok(inE < outE - 40 && inG < outG - 60)
})

test("MOONCALF draws a still child in, then breathes out twelve bubbles; one who swims away gets clear", () => {
  const breath = (swim: boolean) => {
    const g = inside(headless({ seed: 5 }))
    g.ui.onStart()
    g.shoaled = g.burst = true
    g.director = () => {}
    g.build.weapons.length = 0
    g.build.stats.hp = g.build.stats.maxHp = 1e6
    const i = g.spawnAt(g.px + 330, g.py, E_INDEX["mooncalf"], 1)
    g.E.st[i] = 0.01
    const from = g.px
    g.input.stick.x = swim ? -1 : 0
    g.input.stick.mag = swim ? 1 : 0
    let bubbles = 0
    for (let k = 0; k < 60 * 2.6 && bubbles === 0; k++) { g.step(1 / 60); bubbles = g.EB.pool.n }
    return { moved: g.px - from, bubbles }
  }
  const still = breath(false)
  assert.ok(still.moved > 80, `drawn in ${still.moved.toFixed(0)}`)
  assert.equal(still.bubbles, 12)
  assert.ok(breath(true).moved < -80)
})

test("a LOP sits, then leaps; a FLUTTER never holds a line", () => {
  const path = (key: string) => {
    const g = inside(headless({ seed: 5 }))
    g.ui.onStart()
    g.shoaled = g.burst = true
    g.director = () => {}
    g.build.weapons.length = 0
    g.build.stats.hp = 1e7
    const i = g.spawnAt(g.px + 400, g.py, E_INDEX[key], 0)
    const speeds: number[] = []
    let turned = 0
    let last = 0
    for (let k = 0; k < 60 * 6; k++) {
      const x = g.E.x[i]
      const y = g.E.y[i]
      g.step(1 / 60)
      const a = Math.atan2(g.E.y[i] - y, g.E.x[i] - x)
      speeds.push(Math.hypot(g.E.x[i] - x, g.E.y[i] - y) * 60)
      turned += Math.abs(Math.atan2(Math.sin(a - last), Math.cos(a - last)))
      last = a
    }
    return { still: speeds.filter((v) => v < 12).length / speeds.length, top: Math.max(...speeds), turned }
  }
  const lop = path("lop")
  assert.ok(lop.still > 0.4 && lop.top > 180, JSON.stringify(lop))
  assert.ok(path("flutter").turned > 8)
})

test("divers trade one thing for another, and their words are true in the water", () => {
  const stats = (id: string) => {
    const g = inside(headless())
    g.progress = { ...freshProgress(), deep: { ...freshDeep(), cleared: WATERS.map(() => 9), diver: id } }
    g.reset()
    return g.build.stats
  }
  const base = stats("lumi")
  for (const d of DIVERS.slice(1)) {
    const s = stats(d.id)
    const gains = [s.maxHp - base.maxHp, s.speed - base.speed, s.magnet - base.magnet, s.critPct - base.critPct, s.areaPct - base.areaPct]
    assert.ok((d.does || gains.some((n) => n > 0)) && gains.some((n) => n < 0), `${d.name} only gains`)
  }
})

function as(id: string) {
  const g = inside(headless({ seed: 9 }))
  g.progress = { ...freshProgress(), deep: { ...freshDeep(), cleared: WATERS.map(() => 9), diver: id } }
  g.water = 0
  g.ui.onStart()
  g.shoaled = g.burst = true
  g.director = () => {}
  g.build.weapons.length = 0
  g.invuln = 0
  return g
}

test("bump PIP and he slides clear, untouched on the way; then he must rest; LUMI does not slide", () => {
  const bump = (id: string) => {
    const g = as(id)
    g.dive.tides.update = () => [] // no current: only the slide moves him
    g.build.stats.hp = g.build.stats.maxHp = 1000
    for (let k = 0; k < 6; k++) g.spawnAt(g.px + 24, g.py + k * 4 - 10, 0, 0)
    const from = g.px
    for (let k = 0; k < 42; k++) g.step(1 / 60)
    return { g, moved: g.px - from, lost: 1000 - g.build.stats.hp }
  }
  const pip = bump("pip")
  const lumi = bump("lumi")
  assert.ok(pip.moved < -100, `he slid ${pip.moved.toFixed(0)}`)
  assert.ok(Math.abs(lumi.moved) < 5)
  assert.ok(pip.lost < lumi.lost / 4)
  // Bumped again at once: no second slide yet.
  pip.g.invuln = 0
  const at = pip.g.dive.slide
  pip.g.hurt(5)
  assert.ok(pip.g.dive.slide <= at)
  for (let k = 0; k < 60 * 6; k++) { pip.g.build.stats.hp = 1000; for (let e = 0; e < pip.g.E.pool.cap; e++) pip.g.E.pool.kill(e); pip.g.step(1 / 60) }
  pip.g.hurt(5)
  assert.ok(pip.g.dive.slide > 0, "rested, he slides again")
})

test("MAM's little one wakes what comes near her, by itself, and keeps up", () => {
  const g = as("mam")
  for (let k = 0; k < 5; k++) g.spawnAt(g.px + 130, g.py + k * 24 - 48, 0, 0)
  g.build.stats.hp = 1e6
  for (let k = 0; k < 60 * 8; k++) g.step(1 / 60)
  assert.ok(g.kills >= 3, `${g.kills}`)
  g.input.stick.x = 1
  g.input.stick.mag = 1
  for (let k = 0; k < 60 * 8; k++) g.step(1 / 60)
  assert.ok(Math.hypot(g.dive.pupX - g.px, g.dive.pupY - g.py) < 180)
  const lumi = as("lumi")
  for (let k = 0; k < 5; k++) lumi.spawnAt(lumi.px + 130, lumi.py + k * 24 - 48, 0, 0)
  lumi.build.stats.hp = 1e6
  for (let k = 0; k < 60 * 8; k++) lumi.step(1 / 60)
  assert.equal(lumi.kills, 0)
})

test("what is collected keeps coming a long way out", () => {
  assert.ok((DIVERS.at(-1)?.at ?? 0) >= 20)
  // Every trail a child of the first game could earn still comes, and no later.
  const once = { bubbles: 0, mint: 1, coral: 4, lemon: 9, violet: 16, rose: 25, ember: 36, frost: 50, moss: 66, ruby: 84, pearl: 104, rainbow: 126 }
  for (const [id, at] of Object.entries(once)) assert.ok((TRAILS.find((t) => t.id === id)?.at ?? 999) <= at, id)
  assert.deepEqual(TRAILS.map((t) => t.at), TRAILS.map((t) => t.at).sort((a, b) => a - b))
  assert.ok((TRAILS.at(-1)?.at ?? 0) >= 70)
  for (const k of KINDS) {
    assert.equal(lanternsAt(k.key).length, LAMPS)
    assert.ok(lanternsAt(k.key).every((n, i, all) => i === 0 || n > (all[i - 1] as number)))
  }
})
