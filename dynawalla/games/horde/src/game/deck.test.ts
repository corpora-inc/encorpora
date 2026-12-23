// EVERY CARD DOES WHAT IT SAYS. The words are read off the card, the card is
// taken in the real game, and what it changed is measured there.
import assert from "node:assert/strict"
import { test } from "node:test"
import { deal, type DeckCard, treasure } from "./deck.ts"
import { headless, inside, type Insides } from "./headless.ts"
import type { WeaponKey } from "./loadout.ts"

const WEAPONS: WeaponKey[] = ["splinter", "halo", "arc", "pulse", "swarm", "lance", "spore", "comet", "wake", "splash", "chime"]
const EARNED: WeaponKey[] = ["comet", "wake", "splash", "chime"]

function game(weapon: WeaponKey | null = null): Insides {
  const g = inside(headless({ seed: 5 }))
  g.ui.onStart()
  g.director = () => {}
  g.shoaled = g.burst = true
  g.invuln = 0
  if (weapon) {
    g.build.weapons.length = 0
    g.build.stats.critPct = 0
    const card = find(g, `new-${weapon}`)
    card.apply()
  }
  return g
}

/** Deal until the card comes: chance is the game's own. */
function find(g: Insides, id: string): DeckCard {
  for (let i = 0; i < 4000; i++) {
    const card = deal(g.build, g.ranks, g.rng, 3, 9, { earned: EARNED }).find((c) => c.id === id)
    if (card) return card
  }
  throw new Error(`${id} is never dealt`)
}

/** Harm done to one unmoving creature with endless life, and to how many at once, over `seconds`. */
function work(g: Insides, seconds: number): { harm: number; shots: number; reach: number } {
  let harm = 0
  let shots = 0
  let reach = 0
  const damage = (_: number, n: number, __: boolean, x: number, y: number) => { harm += n; void x; void y }
  g.damage = damage
  const shot = g.shot.bind(g)
  g.shot = (...a: unknown[]) => { shots++; return shot(...a) }
  const arc = g.arc.bind(g)
  g.arc = (n: number, d: number, r: number) => { shots++; reach = Math.max(reach, r); return arc(n, d, r) }
  const shock = g.shock.bind(g)
  g.shock = (...a: number[]) => { if ((a[3] as number) > 0) { shots++; reach = Math.max(reach, a[2] as number) } return shock(...a) }
  const spawn = g.B.pool.spawn.bind(g.B.pool)
  let pods = 0
  g.B.pool.spawn = () => { pods++; return spawn() }
  for (let i = 0; i < seconds * 60; i++) {
    g.pvx = 100
    g.fireWeapons(1 / 60)
    for (let b = 0; b < g.B.pool.cap; b++) if (g.B.pool.alive[b] === 1) { if (g.B.kind[b] === 2) reach = Math.max(reach, g.B.tgt[b]); if (g.B.kind[b] >= 3) reach = Math.max(reach, g.B.size[b]); g.B.pool.kill(b) }
    for (let k = 0; k < g.S.pool.cap; k++) if (g.S.pool.alive[k] === 1) g.S.pool.kill(k)
  }
  return { harm, shots: Math.max(shots, pods), reach }
}

const percent = (tag: string) => Number(/^[+−](\d+)%/.exec(tag)?.[1])
const plus = (tag: string) => Number(/^\+(\d+) /.exec(tag)?.[1])
const close = (a: number, b: number, what: string, slack = 0.03) => assert.ok(Math.abs(a / b - 1) <= slack, `${what}: ${a.toFixed(3)}, and the card says ${b.toFixed(3)}`)

test("a stronger light hits as much harder as its card says", () => {
  for (const key of WEAPONS) {
    const g = game(key)
    const w = g.build.weapons[0]
    const before = g.dealt(w, g.build.stats.dmgPct)
    const card = find(g, `${key}-stronger`)
    card.apply()
    close(g.dealt(w, g.build.stats.dmgPct) / before, 1 + percent(card.tag) / 100, `${key} ${card.tag}`)
  }
})

test("a faster light fires as much more often as its card says", () => {
  for (const key of WEAPONS.filter((k) => !["halo", "lance", "chime"].includes(k))) {
    const seconds = 160
    const a = game(key)
    const b = game(key)
    const card = find(b, `${key}-faster`)
    card.apply()
    close(work(b, seconds).shots / work(a, seconds).shots, 1 + percent(card.tag) / 100, `${key} ${card.tag}`, 0.06)
  }
})

test("a halo card never offers a speed the halo does not have", () => {
  const g = game("halo")
  for (let i = 0; i < 1500; i++) assert.ok(!deal(g.build, g.ranks, g.rng, 3, 9).some((c) => c.id === "halo-faster" || c.id === "lance-faster" || c.id === "chime-faster"))
})

test("a wider light reaches as much further as its card says", () => {
  for (const key of ["arc", "pulse", "spore", "comet"] as const) {
    const a = game(key)
    const b = game(key)
    // Something for the lightning to find.
    for (const g of [a, b]) { g.spawnAt(g.px + 60, g.py, 0, 0); g.buildGrid() }
    const card = find(b, `${key}-wider`)
    card.apply()
    close(work(b, 8).reach / work(a, 8).reach, 1 + percent(card.tag) / 100, `${key} ${card.tag}`, 0.02)
  }
})

test("a card that adds, adds that many", () => {
  for (const key of WEAPONS.filter((k) => !["pulse", "wake", "chime"].includes(k))) {
    const g = game(key)
    const before = g.build.weapons[0].count
    const card = find(g, `${key}-more`)
    card.apply()
    assert.equal(g.build.weapons[0].count - before, plus(card.tag), `${key} ${card.tag}`)
  }
})

test("every new light wakes something", () => {
  for (const key of WEAPONS) {
    const g = game(key)
    for (let k = 0; k < 40; k++) g.spawnAt(g.px + Math.cos(k) * (30 + k * 6), g.py + Math.sin(k) * (30 + k * 6), 0, 0)
    g.build.stats.hp = g.build.stats.maxHp = 1e6
    for (let i = 0; i < 60 * 12; i++) {
      g.input.stick.x = Math.cos(i / 40)
      g.input.stick.y = Math.sin(i / 40)
      g.input.stick.mag = 1
      if (key === "chime" && i % 20 === 0) g.dropGem(g.px + 5, g.py, 0)
      g.step(1 / 60)
    }
    assert.ok(g.kills > 0, `${key} woke nothing in twelve seconds among forty`)
  }
})

test("the cards for all of you do what they say", () => {
  const g = game()
  const s = g.build.stats
  const over = (id: string, read: () => number) => {
    const card = find(g, id)
    const before = read()
    card.apply()
    return { card, before, after: read() }
  }
  // Read where they are felt: what a gem is worth, how far the light goes.
  const gem = () => { g.xp = 0; g.xpNeed = 1e9; for (let i = 0; i < 40; i++) g.gain(1); return g.xp }
  assert.equal(over("p-xp", gem).after, 1.25 * 40)
  g.ranks.delete("p-xp")
  for (let i = 0; i < 1500; i++) assert.ok(!deal(g.build, g.ranks, g.rng, 3, 9).some((c) => c.id === "p-area"), "BIGGER with nothing to make bigger")
  find(g, "new-pulse").apply()
  for (const [id, read] of [["p-dmg", () => g.dealt(g.build.weapons[0], s.dmgPct)], ["p-area", () => Math.round(g.build.has("pulse").radius * s.areaPct) / 100], ["p-magnet", () => s.magnet], ["p-xp", () => s.xpPct], ["p-rate", () => s.ratePct]] as const) {
    const { card, before, after } = over(id, read)
    close(after / before, 1 + percent(card.tag) / 100, `${id} ${card.tag}`)
  }
  // Swimming, in the water: a second at full stick, from speed.
  const swim = () => {
    g.input.stick.x = 1
    g.input.stick.y = 0
    for (let i = 0; i < 60; i++) g.movePlayer(1 / 60)
    const from = g.px
    for (let i = 0; i < 60; i++) g.movePlayer(1 / 60)
    return g.px - from
  }
  const fins = over("p-speed", swim)
  close(fins.after / fins.before, 1 + percent(fins.card.tag) / 100, fins.card.tag)
  const heart = over("p-hp", () => s.maxHp)
  assert.equal(heart.after - heart.before, plus(heart.card.tag))
  s.hp = 10
  const mend = find(g, "p-mend")
  mend.apply()
  for (let i = 0; i < 600; i++) g.regen(1 / 60)
  close(s.hp - 10, plus(mend.tag), mend.tag)
  s.hp = 10
  const rest = find(g, "rest")
  rest.apply()
  assert.equal(s.hp, s.maxHp)
})

test("LUCKY makes that many more lucky hits in a hundred", () => {
  const g = game("splash")
  g.build.stats.critPct = 5
  const rate = () => {
    let lucky = 0
    for (let i = 0; i < 20_000; i++) { const b = g.shot(0, 1, 1, 1, 1, 1, 1, 1, 1, 0); lucky += g.B.crit[b]; g.B.pool.kill(b) }
    return (100 * lucky) / 20_000
  }
  const before = rate()
  const card = find(g, "p-luck")
  card.apply()
  assert.ok(Math.abs(rate() - before - percent(card.tag)) < 1.2)
  // And a lucky hit is twice the harm, once.
  g.build.stats.critPct = 100
  const b = g.shot(0, 1, 10, 1, 1, 1, 1, 1, 1, 0)
  const at = g.spawnAt(g.px, g.py, 0, 0)
  g.E.hp[at] = 1000
  g.damage(at, g.B.dmg[b], g.B.crit[b] === 1, 0, 0, 0)
  assert.equal(1000 - g.E.hp[at], 20)
})

test("SHELL turns away what it says, from a touch and from a shot", () => {
  for (const how of ["touch", "shot"] as const) {
    const g = game()
    g.build.weapons.length = 0
    const s = g.build.stats
    const taken = () => {
      s.hp = s.maxHp = 1000
      if (how === "shot") for (let i = 0; i < 10; i++) { const b = g.EB.pool.spawn(); g.EB.x[b] = g.px; g.EB.y[b] = g.py; g.EB.life[b] = 5; g.EB.dmg[b] = 20; g.updateBullets(1 / 60) }
      else { if (g.E.pool.n === 0) g.spawnAt(g.px, g.py, 0, 0); for (let i = 0; i < 60; i++) { g.E.x[0] = g.px; g.E.y[0] = g.py; g.buildGrid(); g.contact(1 / 60) } }
      return 1000 - s.hp
    }
    const before = taken()
    const card = find(g, "p-shell")
    card.apply()
    close(taken() / before, 1 - percent(card.tag) / 100, `${how} ${card.tag}`)
  }
})

test("a sealed cache gives a new light, or one twice as strong", () => {
  const g = game("arc")
  for (let i = 0; i < 40; i++) {
    const card = treasure(g.build, g.ranks, g.rng, 5, EARNED)
    const lights = g.build.weapons.length
    const power = new Map(g.build.weapons.map((w: { key: string; dmg: number }) => [w.key, w.dmg]))
    card.apply()
    if (card.kind === "weapon-new") assert.equal(g.build.weapons.length, lights + 1)
    else if (card.kind === "weapon-up") {
      assert.equal(card.tag, "TWICE AS STRONG")
      assert.equal(g.build.has(card.icon).dmg, 2 * (power.get(card.icon) as number))
    }
  }
})

test("a light not yet earned is never dealt; an earned one is", () => {
  const g = game()
  for (let i = 0; i < 1500; i++) for (const c of deal(g.build, g.ranks, g.rng, 3, 9)) assert.ok(!EARNED.some((k) => c.id === `new-${k}`))
  find(g, "new-comet")
})

test("three cards, always, all different, never three for one light; and always cards to deal", () => {
  const g = game()
  for (let i = 0; i < 260; i++) {
    const cards = deal(g.build, g.ranks, g.rng, 3, i / 10, { earned: EARNED })
    assert.equal(cards.length, 3)
    assert.equal(new Set(cards.map((c) => c.id)).size, 3)
    if (cards[0]?.kind === "weapon-up") assert.ok(new Set(cards.map((c) => c.icon)).size > 1)
    for (const c of cards) assert.ok(c.title.length <= 12 && c.tag.length <= 16, `${c.title}: ${c.tag}`)
    cards[i % 3]?.apply()
  }
})
