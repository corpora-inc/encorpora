// The run's rules: two alike make the next, a chain multiplies, a streak
// builds, magic gives a power, two eggs hatch a dragon that flies away, and a
// full jar overflows until it is swept.

import assert from "node:assert/strict"
import { test } from "node:test"

import { CHAIN_TICKS, DROP_COOLDOWN, Game, type GameEvent, MAGIC_FULL, MATCH_MOST, MATCH_PAYS, OVERFLOW_TICKS, ROAR_TICKS, type TrickKind, TRICKS } from "./game.ts"
import { DAILY_GOALS, dailyFor, fair, TWISTS } from "./daily.ts"
import { GOALS, goalLook, goalsOf, goalText, met, metBits, PER_SET, SETS, setOf, starsIn } from "./goals.ts"
import { jarById, JARS } from "./jars.ts"
import { DRAGON, DRAGON_POINTS, EGG, KINDS, kindOf, radiusOf } from "./kinds.ts"
import { TICK_HZ } from "./physics.ts"
import { Pilot } from "./pilot.ts"

const pantry = jarById("pantry")

function run(game: Game, seconds: number): GameEvent[] {
  const seen: GameEvent[] = []
  const end = game.tick + Math.round(seconds * TICK_HZ)
  while (game.tick < end) {
    game.step()
    seen.push(...game.events)
    game.events.length = 0
  }
  return seen
}

/** Put a creature in the jar, resting on the floor at x. */
function place(game: Game, tier: number, x: number, y = pantry.depth - radiusOf(tier)) {
  const b = game.phys.add(tier, x, y, radiusOf(tier))
  b.age = TICK_HZ
  return b
}

test("the chain: ten kinds, each bigger and worth more, then a dragon", () => {
  assert.equal(KINDS.length, 10)
  assert.equal(EGG, 9)
  assert.equal(DRAGON, 10)
  for (let t = 1; t < KINDS.length; t++) {
    assert.ok(radiusOf(t) > radiusOf(t - 1))
    assert.ok(kindOf(t).points > kindOf(t - 1).points)
  }
  assert.equal(new Set(KINDS.map((k) => k.name)).size, KINDS.length)
  // Two of the biggest fit side by side in every jar, so two eggs can always meet.
  for (const jar of JARS) assert.ok(radiusOf(EGG) * 4 < jar.width, jar.id)
})

test("two alike that touch merge into the next kind, scored by the chain", () => {
  const game = new Game({ jar: pantry, seed: 1 })
  place(game, 2, 4)
  place(game, 2, 4 + radiusOf(2) * 2 + 0.01)
  const events = run(game, 1)
  const merges = events.filter((e) => e.type === "merge")
  assert.equal(merges.length, 1)
  const m = merges[0]
  assert.ok(m?.type === "merge")
  assert.equal(m.tier, 3)
  assert.equal(game.stats.made[3], 1)
  assert.equal(game.stats.highest, 3)
  assert.equal(game.phys.bodies.filter((b) => !b.dead).length, 1)
  assert.equal(game.stats.score, kindOf(3).points * m.mult)
})

test("different kinds never merge", () => {
  const game = new Game({ jar: pantry, seed: 1 })
  place(game, 2, 4)
  place(game, 3, 4 + radiusOf(2) + radiusOf(3) + 0.01)
  assert.equal(run(game, 2).filter((e) => e.type === "merge").length, 0)
})

test("one drop can set off a chain; the next drop starts a new one", () => {
  const game = new Game({ jar: pantry, seed: 4 })
  // A Bloop on the floor beside a Fuzzle: a Bloop dropped on the Bloop makes a Fuzzle, which meets the Fuzzle.
  place(game, 1, 3)
  place(game, 2, 3 + radiusOf(1) + radiusOf(2) + 0.05)
  game.current = { tier: 1 }
  game.aim(3)
  assert.ok(game.drop())
  const events = run(game, 3)
  const chain = events.filter((e) => e.type === "merge").map((e) => (e.type === "merge" ? e.chain : 0))
  assert.deepEqual(chain, [1, 2])
  assert.equal(game.stats.bestChain, 2)
  assert.equal(game.stats.highest, 3)
  run(game, 1)
  game.drop()
  assert.equal(game.chain, 0)
  assert.ok(CHAIN_TICKS > 0)
})

test("drops that each merge build a streak; a drop that merges nothing ends it", () => {
  const game = new Game({ jar: pantry, seed: 9 })
  let x = 1.2
  for (let i = 0; i < 4; i++) {
    place(game, 0, x)
    game.current = { tier: 0 }
    game.aim(x)
    game.drop()
    run(game, 1.4)
    x += 2
  }
  assert.ok(game.streak >= 2, `streak ${game.streak}`)
  assert.equal(game.stats.bestStreak, game.streak)
  game.current = { tier: 3 }
  game.aim(9)
  game.drop()
  run(game, 1.4)
  game.current = { tier: 3 }
  game.aim(1)
  game.drop()
  assert.equal(game.streak, 0)
})

test("magic fills with merges and gives one power; holding it, magic waits", () => {
  const game = new Game({ jar: pantry, seed: 2 })
  game.magic = MAGIC_FULL - 1
  place(game, 0, 4)
  place(game, 0, 4 + radiusOf(0) * 2 + 0.01)
  const events = run(game, 1)
  assert.ok(events.some((e) => e.type === "power-ready"))
  assert.ok(game.held)
  assert.equal(game.magic, 0)
})

test("an egg in the jar calls a rainbow", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const game = new Game({ jar: pantry, seed })
    place(game, EGG, pantry.width - radiusOf(EGG) - 0.1)
    game.magic = MAGIC_FULL - 1
    place(game, 0, 1)
    place(game, 0, 1 + radiusOf(0) * 2 + 0.01)
    run(game, 1)
    assert.equal(game.held, "rainbow", `seed ${seed}`)
  }
})

test("a power is put in the dropper and taken back; the creature that waited comes back", () => {
  const game = new Game({ jar: pantry, seed: 2 })
  game.held = "pop"
  game.current = { tier: 2 }
  assert.ok(game.togglePower())
  assert.deepEqual(game.current, { power: "pop" })
  assert.equal(game.held, null)
  assert.ok(game.togglePower())
  assert.deepEqual(game.current, { tier: 2 })
  assert.equal(game.held, "pop")
  game.togglePower()
  game.aim(4)
  game.drop()
  assert.deepEqual(game.current, { tier: 2 })
})

for (const [power, check] of [
  ["pop", (game: Game) => assert.equal(game.phys.bodies.filter((b) => !b.dead && b.tier >= 0).length, 0)],
  ["shrink", (game: Game) => assert.deepEqual(game.phys.bodies.filter((b) => !b.dead).map((b) => b.tier), [4])],
  ["rainbow", (game: Game) => assert.deepEqual(game.phys.bodies.filter((b) => !b.dead).map((b) => b.tier), [6])],
] as const) {
  test(`a ${power} dropped on a Prickle`, () => {
    const game = new Game({ jar: pantry, seed: 2 })
    place(game, 5, 5)
    game.held = power
    game.togglePower()
    game.aim(5)
    game.drop()
    const events = run(game, 2)
    assert.ok(events.some((e) => e.type === "power" && e.power === power))
    check(game)
  })
}

test("a power that lands on nothing fizzles", () => {
  const game = new Game({ jar: pantry, seed: 2 })
  game.held = "pop"
  game.togglePower()
  game.aim(5)
  game.drop()
  const events = run(game, 3)
  assert.ok(events.some((e) => e.type === "fizzle"))
  assert.equal(game.phys.bodies.filter((b) => !b.dead).length, 0)
})

test("two eggs hatch a dragon: big points, and it leaves the jar", () => {
  const game = new Game({ jar: pantry, seed: 3 })
  const r = radiusOf(EGG)
  place(game, EGG, r + 0.1)
  place(game, EGG, r * 3 + 0.12)
  place(game, 1, pantry.width - 1)
  const events = run(game, 1)
  const dragon = events.find((e) => e.type === "dragon")
  assert.ok(dragon && dragon.type === "dragon")
  assert.equal(game.stats.dragons, 1)
  assert.equal(game.stats.highest, DRAGON)
  assert.ok(dragon.points >= DRAGON_POINTS)
  assert.ok(game.phys.bodies.every((b) => b.dead || b.tier !== EGG), "the eggs are gone")
  assert.ok(game.phys.bodies.every((b) => b.dead || b.tier < DRAGON), "no dragon stays in the jar")
})

test("a dragon roars a moment after it hatches, or when the screen says: then what is near is thrown", () => {
  const game = new Game({ jar: pantry, seed: 3 })
  game.hatchNow()
  assert.equal(game.roarPending, true)
  const before = run(game, (ROAR_TICKS - 2) / TICK_HZ)
  assert.ok(!before.some((e) => e.type === "roar"), "no roar yet")
  const after = run(game, 4 / TICK_HZ)
  assert.ok(after.some((e) => e.type === "roar"))
  assert.equal(game.roarPending, false)
  // The screen may roar first; then it is not roared again.
  const held = new Game({ jar: pantry, seed: 3 })
  const near = place(held, 2, pantry.width / 2, pantry.depth * 0.45 - 2)
  held.hatchNow()
  assert.ok(Math.abs(near.vy) < 0.01)
  held.roarNow()
  assert.ok(near.vy < -2, "the creature near it was thrown up")
  held.events.length = 0
  assert.ok(!run(held, 1).some((e) => e.type === "roar"))
})

test("the nest's egg: on the floor at the start, and any rainbow let go flies to it and hatches it", () => {
  for (const jar of JARS) {
    const game = new Game({ jar, seed: 4, nest: true })
    const egg = game.nestEggBody()
    assert.ok(egg, jar.id)
    assert.ok(egg.y + egg.r > jar.depth - 0.6, `${jar.id}: it rests on the floor`)
    assert.ok(Math.abs(egg.x - jar.width / 2) < 0.6, `${jar.id}: in the middle`)
    // Magic calls a rainbow while the egg is there.
    game.magic = MAGIC_FULL - 1
    place(game, 0, jar.width / 2 - radiusOf(0) - 0.005, egg.y - egg.r - 1)
    place(game, 0, jar.width / 2 + radiusOf(0) + 0.005, egg.y - egg.r - 1)
    run(game, 1)
    assert.equal(game.held, "rainbow", jar.id)
    game.togglePower()
    game.aim(0)
    game.cooldown = 0
    assert.ok(game.drop())
    const events = [...game.events]
    assert.ok(events.some((e) => e.type === "seek"), jar.id)
    assert.ok(events.some((e) => e.type === "dragon"), jar.id)
    assert.equal(game.nestHatched, true)
    assert.equal(game.nestEggBody(), null)
  }
})

test("a test hook fills the jar to its line at once and overflows it", () => {
  const game = new Game({ jar: pantry, seed: 9 })
  game.overflowNow()
  assert.equal(game.over, true)
  assert.ok(game.events.some((e) => e.type === "overflow"))
  assert.ok(game.phys.bodies.filter((b) => !b.dead).length > 20)
  game.revive()
  assert.equal(game.over, false)
})

test("a jar filled to the line overflows after a moment; a sweep clears the top and play goes on", () => {
  const game = new Game({ jar: pantry, seed: 6, twist: { fill: 30 } })
  let events: GameEvent[] = []
  for (let i = 0; i < 400 && !game.over; i++) {
    game.aim(i % 2 ? 0 : pantry.width)
    game.drop()
    events = events.concat(run(game, 0.4))
  }
  assert.ok(events.some((e) => e.type === "overflow"))
  assert.equal(game.over, true)
  assert.ok(game.overflowing === 1 || OVERFLOW_TICKS > 0)
  assert.equal(game.drop(), false, "no drops once over")
  game.revive()
  assert.equal(game.over, false)
  assert.equal(game.revives, 1)
  assert.ok(game.phys.bodies.every((b) => b.dead || b.y - b.r > pantry.danger + 1), "the top is clear")
  run(game, 1)
  assert.ok(game.drop())
})

test("a stress run keeps itself going: the jar is swept instead of overflowing", () => {
  const game = new Game({ jar: jarById("storm"), seed: 1, stress: true })
  assert.ok(game.phys.bodies.length > 20, `starts full: ${game.phys.bodies.length}`)
  const pilot = new Pilot("stress", 3)
  for (let i = 0; i < 60 * 40; i++) {
    pilot.play(game, 1 / 60)
    game.update(1 / 60)
    if (i % 480 === 0) game.hatchNow()
    game.events.length = 0
  }
  assert.equal(game.over, false)
  assert.ok(game.stats.dragons >= 4)
})

test("the dropper stays inside the jar's mouth whatever it holds", () => {
  for (const jar of JARS) {
    const game = new Game({ jar, seed: 1 })
    for (const tier of [0, 3]) {
      game.current = { tier }
      game.aim(-100)
      const lo = game.aimX
      game.aim(100)
      const hi = game.aimX
      assert.ok(lo > 0 && hi < jar.width && lo < hi, `${jar.id} ${lo}..${hi}`)
    }
  }
})

test("goals: four sets of three a jar, each met by its own stat", () => {
  const stats = { score: 3500, drops: 0, merges: 0, bestChain: 4, bestStreak: 6, bestMatch: 0, highest: DRAGON, dragons: 1, powersUsed: 0, made: [] }
  for (const jar of JARS) {
    assert.equal(GOALS[jar.id].length, PER_SET * SETS)
    assert.equal(new Set(GOALS[jar.id].map((g) => goalText(g))).size, PER_SET * SETS, `${jar.id}: no goal twice`)
    for (const g of GOALS[jar.id]) assert.ok(goalText(g).length <= 20, goalText(g))
  }
  // The first sets a child had before version 2: stars won then are stars still (the Storm Bottle's move: save.test.ts).
  for (const id of ["pantry", "teacup", "moon"] as const) assert.equal(metBits(goalsOf(id, 0), stats), 0b111, id)
  assert.equal(setOf(0b011), 0)
  assert.equal(setOf(0b111), 1)
  assert.equal(setOf(0b111_111_111_111), 3, "all won: the last set stays up")
  assert.equal(starsIn(0b101_111, 1), 0b101)
  assert.equal(met({ kind: "many", tier: 7, n: 3 }, { ...stats, made: [0, 0, 0, 0, 0, 0, 0, 3] }), true)
  assert.equal(met({ kind: "match", n: 1 }, stats), false)
  assert.equal(met({ kind: "chain", n: 5 }, stats), false)
  assert.equal(goalText({ kind: "make", tier: DRAGON }), "Hatch a dragon")
  assert.equal(goalText({ kind: "score", n: 3000 }, (n) => n.toLocaleString("en-US")), "Score 3,000")
})

test("today's jar is the same all day, for everyone, and changes the next day", () => {
  const a = dailyFor(new Date(2027, 0, 5, 8))
  const b = dailyFor(new Date(2027, 0, 5, 22))
  assert.deepEqual(a, b)
  assert.equal(a.day, "2027-01-05")
  const days = Array.from({ length: 60 }, (_, i) => dailyFor(new Date(2027, 0, 1 + i)))
  assert.ok(new Set(days.map((d) => d.seed)).size === 60)
  assert.ok(new Set(days.map((d) => d.jar)).size >= 3, "jars vary")
  assert.ok(new Set(days.map((d) => d.twist.id)).size >= 4, "twists vary")
  for (let i = 1; i < days.length; i++) assert.ok(days[i]?.jar !== days[i - 1]?.jar || days[i]?.twist.id !== days[i - 1]?.twist.id, `day ${i} repeats the day before`)
  for (let i = 0; i + TWISTS.length <= 60; i++) {
    const next = days.slice(i, i + TWISTS.length).map((d) => d.twist.id)
    assert.ok(new Set(next).size >= TWISTS.length / 2, `day ${i}: twists come round too soon`)
    if (i > 0) assert.notEqual(days[i]?.twist.id, days[i - 1]?.twist.id)
  }
  assert.ok(TWISTS.length >= 12 && DAILY_GOALS.length >= 4)
})

test("the new twists do what they say", () => {
  const twist = (id: string) => TWISTS.find((t) => t.id === id)?.twist ?? null
  const two = new Game({ jar: pantry, seed: 6, twist: twist("pairs") })
  const served: number[] = []
  for (let i = 0; i < 12; i++) {
    served.push("tier" in two.current ? two.current.tier : -1)
    two.cooldown = 0
    two.drop()
  }
  for (let i = 0; i < 12; i += 2) assert.equal(served[i], served[i + 1], served.join(" "))
  assert.ok(new Set(served).size > 1)
  const egg = new Game({ jar: pantry, seed: 6, twist: twist("egg") })
  assert.ok(egg.nestEggBody())
  assert.equal(new Game({ jar: pantry, seed: 6, twist: twist("rainbow") }).held, "rainbow")
})

test("every daily twist plays: a pilot gets a while into each", () => {
  for (const t of TWISTS) {
    const game = new Game({ jar: pantry, seed: 8, twist: t.twist })
    const pilot = new Pilot("careful", 2)
    for (let i = 0; i < 60 * 45 && !game.over; i++) {
      pilot.play(game, 1 / 60)
      game.update(1 / 60)
      game.events.length = 0
    }
    assert.ok(game.stats.drops > 15, `${t.id}: ${game.stats.drops} drops`)
    if (t.twist.noPowers) assert.equal(game.held, null)
  }
})

test("a press made a moment early is kept, where it was aimed, and lets go once", () => {
  const game = new Game({ jar: pantry, seed: 4 })
  game.aim(2)
  assert.ok(game.drop())
  game.aim(7)
  assert.equal(game.drop(), false, "not ready yet")
  game.aim(5)
  const events = run(game, (DROP_COOLDOWN + 3) / TICK_HZ)
  const drops = events.filter((e) => e.type === "drop")
  assert.equal(drops.length, 2, "the first, and the one pressed early")
  assert.ok(drops[1]?.type === "drop" && Math.abs(drops[1].x - 7) < 1e-9, "where the finger was when it pressed")
  assert.equal(run(game, 1).filter((e) => e.type === "drop").length, 0, "one press, one drop")
})

test("a drop that lands first on its twin is a match; each in a row is worth more; a miss starts the row again", () => {
  const game = new Game({ jar: pantry, seed: 4 })
  const points: number[] = []
  for (let i = 0; i < 3; i++) {
    place(game, 1, 1 + i * 3)
    game.current = { tier: 1 }
    game.aim(1 + i * 3)
    assert.ok(game.drop())
    for (const e of run(game, 1.2)) if (e.type === "match") points.push(e.points)
  }
  const worth = kindOf(2).points * MATCH_PAYS
  assert.deepEqual(points, [worth, worth * 2, worth * 3])
  assert.equal(game.stats.bestMatch, 3)
  game.current = { tier: 0 }
  game.aim(1)
  game.drop()
  run(game, 2)
  assert.equal(game.match, 0, "a Drip on a Fuzzle is no match")
  assert.ok(MATCH_MOST >= 3)
})

test("each dragon's trick does what its card says, and none is wasted on a jar it cannot help", () => {
  const jar = (trick: TrickKind) => {
    const game = new Game({ jar: pantry, seed: 4, trick })
    assert.equal(game.held, trick)
    assert.equal(game.togglePower(), false, "nothing in the jar: it stays in its slot")
    return game
  }
  const use = (game: Game) => {
    assert.ok(game.togglePower())
    assert.ok(game.drop())
    assert.ok(game.events.some((e) => e.type === "trick"))
    game.events.length = 0
    return game.phys.bodies.filter((b) => !b.dead).map((b) => b.tier).sort((a, b) => a - b)
  }
  let game = jar("flame")
  for (const [t, x] of [[0, 1], [1, 3], [4, 6]] as const) place(game, t, x)
  assert.deepEqual(use(game), [4], "the smallest are puffed away")
  game = jar("petals")
  for (const [t, x] of [[0, 1], [3, 3], [0, 5], [3, 8]] as const) place(game, t, x)
  assert.deepEqual(use(game), [0, 0, 4], "the biggest twins meet")
  game = jar("honey")
  for (const [t, x] of [[0, 1], [3, 3], [0, 5], [3, 8]] as const) place(game, t, x)
  assert.deepEqual(use(game), [1, 4], "every pair of twins meets")
  game = jar("spark")
  for (const [t, x] of [[0, 1], [1, 3], [2, 5], [4, 8]] as const) place(game, t, x)
  assert.deepEqual(use(game), [1, 2, 3, 4], "three little ones grow")
  game = jar("snow")
  for (const [t, x] of [[0, 1], [6, 3], [5, 7]] as const) place(game, t, x)
  assert.deepEqual(use(game), [0, 3, 4], "the biggest shrink")
  game = jar("moonlight")
  const b = place(game, 2, 4)
  use(game)
  const from = b.y
  run(game, 0.8)
  assert.ok(b.y < from - 1, "it floats")
  run(game, 3)
  assert.ok(Math.abs(b.y + b.r - pantry.depth) < 0.1, "and comes down")
  assert.equal(TRICKS.length, JARS.length, "every jar's dragon has its own")
})

test("a jar put away and carried on is the same jar: creatures, queue, powers, score, and what comes next", () => {
  for (const jar of JARS) {
    const game = new Game({ jar, seed: 77, trick: "flame" })
    const pilot = new Pilot("middling", 5)
    for (let i = 0; i < 60 * 40; i++) {
      pilot.play(game, 1 / 60)
      game.update(1 / 60)
      game.events.length = 0
    }
    const kept = JSON.parse(JSON.stringify(game.keep()))
    const again = new Game({ jar, seed: 1 })
    again.resume(kept)
    assert.deepEqual(JSON.parse(JSON.stringify(again.keep())), kept, jar.id)
    assert.equal(again.stats.score, game.stats.score)
    // It settles where it was: nothing jumps, nothing merges by itself in a still jar.
    if (jar.id === "pantry") {
      const at = again.phys.bodies.map((b) => [b.x, b.y])
      run(again, 0.5)
      again.phys.bodies.slice(0, 5).forEach((b, i) => {
        const [x, y] = at[i] as [number, number]
        assert.ok(Math.hypot(b.x - x, b.y - y) < 0.4)
      })
    }
    // The parasol serves the same creatures as if the child had never left.
    const a = new Game({ jar, seed: 1 })
    a.resume(kept)
    const serve = (g: Game) => Array.from({ length: 6 }, () => {
      g.cooldown = 0
      g.drop()
      return g.next
    })
    const b = new Game({ jar, seed: 2 })
    b.resume(kept)
    assert.deepEqual(serve(a), serve(b))
  }
})

test("after short runs the parasol is kinder: it holds a twin of what lies open more often", () => {
  const twins = (ease: number) => {
    let n = 0
    for (let seed = 1; seed <= 40; seed++) {
      const game = new Game({ jar: pantry, seed, ease })
      place(game, 3, 4)
      game.drop()
      if (game.next === 3) n++
    }
    return n
  }
  assert.ok(twins(1) > twins(0) + 8, `${twins(1)} against ${twins(0)}`)
})

test("the Snow Globe warns, then shakes; the Honey Pot is slow", () => {
  const globe = jarById("globe")
  const game = new Game({ jar: globe, seed: 3 })
  const b = place(game, 2, 5, globe.depth - radiusOf(2))
  const events = run(game, 20.4)
  const kinds = events.map((e) => e.type)
  assert.ok(kinds.indexOf("shake-warn") >= 0 && kinds.indexOf("shake-warn") < kinds.indexOf("shake"))
  assert.ok(b.y < globe.depth - radiusOf(2) - 0.3, "it hopped")
  const fall = (id: "pantry" | "honey") => {
    const g = new Game({ jar: jarById(id), seed: 3 })
    g.drop()
    run(g, 0.6)
    return g.phys.bodies[0]?.y ?? 0
  }
  assert.ok(fall("honey") < fall("pantry") * 0.8)
})

test("a day never asks for a Wyrmling under a twist that puts it out of reach", () => {
  assert.deepEqual(fair("plain", { kind: "make", tier: 8 }), { kind: "make", tier: 7 })
  assert.deepEqual(fair("slippery", { kind: "make", tier: 8 }), { kind: "make", tier: 8 })
  for (let i = 0; i < 400; i++) {
    const { twist, goal } = dailyFor(new Date(2027, 0, 1 + i))
    assert.deepEqual(fair(twist.id, goal), goal)
  }
})

test("two by two stays two by two after a break", () => {
  const pairs = TWISTS.find((t) => t.id === "pairs")?.twist ?? null
  for (const drops of [3, 4]) {
    const serve = (g: Game) => {
      g.cooldown = 0
      const tier = "tier" in g.current ? g.current.tier : -1
      g.drop()
      return tier
    }
    const game = new Game({ jar: pantry, seed: 6, twist: pairs })
    const first = Array.from({ length: drops }, () => serve(game))
    const again = new Game({ jar: pantry, seed: 1, twist: pairs })
    again.resume(JSON.parse(JSON.stringify(game.keep())))
    const all = [...first, ...Array.from({ length: 12 - drops }, () => serve(again))]
    for (let i = 0; i < 12; i += 2) assert.equal(all[i], all[i + 1], all.join(" "))
  }
})

test("what luck sets off pays its face value and says so; what was aimed is multiplied, and says so", () => {
  let lucky = 0
  let aimed = 0
  for (let seed = 1; seed <= 6; seed++) {
    const game = new Game({ jar: jarById("pantry"), seed })
    const pilot = new Pilot("clumsy", seed)
    for (let i = 0; i < 60 * 120 && !game.over; i++) {
      pilot.play(game, 1 / 60)
      game.update(1 / 60)
      for (const e of game.events) {
        if (e.type !== "merge") continue
        assert.equal(e.points, kindOf(e.tier).points * e.mult)
        if (!e.aimed) assert.equal(e.mult, 1)
        if (e.chain < 3) continue
        if (e.aimed) aimed += 1
        else lucky += 1
      }
      game.events.length = 0
    }
  }
  assert.ok(lucky > 0 && aimed > 0, `long chains: ${lucky} lucky, ${aimed} aimed`)
})

test("a run's card shows gold only for what this run did", () => {
  assert.deepEqual([0, 1, 2].map((i) => goalLook(0b111, 0, i)), ["before", "before", "before"], "all won, and a run of nothing")
  assert.deepEqual([0, 1, 2].map((i) => goalLook(0b011, 0b010, i)), ["before", "done", "open"])
})

test("a jar is at rest only when a drop has landed and its chain has run out: kept then, it comes back as it is", () => {
  const game = new Game({ jar: pantry, seed: 4 })
  assert.equal(game.atRest, true)
  place(game, 1, 3)
  run(game, 1)
  assert.equal(game.atRest, true)
  game.current = { tier: 1 }
  game.aim(3)
  assert.ok(game.drop())
  assert.equal(game.atRest, false, "in the air")
  let landed = 0
  for (let i = 0; i < 60 && landed === 0; i++) if (run(game, 1 / 30).some((e) => e.type === "match")) landed = game.stats.score
  assert.ok(landed > 0)
  assert.equal(game.atRest, false, "its chain may go on")
  run(game, 2)
  assert.equal(game.atRest, true)
  const back = new Game({ jar: pantry, seed: 9 })
  back.resume(game.keep())
  run(back, 2)
  assert.equal(back.stats.score, game.stats.score)
})
