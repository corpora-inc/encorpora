// The run's rules: two alike make the next, a chain multiplies, a streak
// builds, magic gives a power, two eggs hatch a dragon that flies away, and a
// full jar overflows until it is swept.

import assert from "node:assert/strict"
import { test } from "node:test"

import { CHAIN_TICKS, Game, type GameEvent, MAGIC_FULL, OVERFLOW_TICKS, ROAR_TICKS } from "./game.ts"
import { DAILY_GOALS, dailyFor, dayBefore, TWISTS } from "./daily.ts"
import { GOALS, goalText, met, metBits } from "./goals.ts"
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

test("goals: each jar has three, each met by its own stat", () => {
  const stats = { score: 3500, drops: 0, merges: 0, bestChain: 4, bestStreak: 6, highest: DRAGON, dragons: 1, powersUsed: 0, made: [] }
  for (const jar of JARS) {
    assert.equal(GOALS[jar.id].length, 3)
    assert.equal(metBits(GOALS[jar.id], stats), 0b111, jar.id)
    for (const g of GOALS[jar.id]) assert.ok(goalText(g).length <= 18, goalText(g))
  }
  assert.equal(met({ kind: "chain", n: 5 }, stats), false)
  assert.equal(goalText({ kind: "make", tier: DRAGON }), "Hatch a dragon")
  assert.equal(goalText({ kind: "score", n: 3000 }, (n) => n.toLocaleString("en-US")), "Score 3,000")
})

test("today's jar is the same all day, for everyone, and changes the next day", () => {
  const a = dailyFor(new Date(2027, 0, 5, 8))
  const b = dailyFor(new Date(2027, 0, 5, 22))
  assert.deepEqual(a, b)
  assert.equal(a.day, "2027-01-05")
  assert.equal(dayBefore("2027-01-01"), "2026-12-31")
  const days = Array.from({ length: 60 }, (_, i) => dailyFor(new Date(2027, 0, 1 + i)))
  assert.ok(new Set(days.map((d) => d.seed)).size === 60)
  assert.ok(new Set(days.map((d) => d.jar)).size >= 3, "jars vary")
  assert.ok(new Set(days.map((d) => d.twist.id)).size >= 4, "twists vary")
  assert.ok(TWISTS.length >= 5 && DAILY_GOALS.length >= 4)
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
