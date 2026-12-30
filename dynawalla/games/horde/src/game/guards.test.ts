// A guardian opens to a child who stays near and is not touched; it keeps up
// with one who is left behind; and a water a child knows well changes.
import assert from "node:assert/strict"
import { test } from "node:test"
import { LOOKS, HAT_COL, HEADS } from "../gfx/looks.ts"
import { DIVERS, freshDeep, HATS, hats, lampsLit, lanternsAt, LAMPS, mergeDeep, readDeep, recordDive, TRAILS } from "./deep.ts"
import { E_INDEX, ENEMIES } from "./enemies.ts"
import { headless, inside, type Insides } from "./headless.ts"
import { CHANGES_AT, HOURS, HOURS_AT, KINDS, lightAt, type Rule, Tides, WATERS } from "./waters.ts"

function met(key: string, far = 250): { g: Insides; i: number } {
  const g = inside(headless({ seed: 8 }))
  g.ui.onStart()
  g.shoaled = g.burst = true
  g.director = () => {}
  g.build.weapons.length = 0
  g.build.stats.hp = g.build.stats.maxHp = 1e7
  return { g, i: g.spawnAt(g.px + far, g.py, E_INDEX[key], 1) }
}
/** Round it, at arm's length, untouched. */
function around(g: Insides, i: number, seconds: number): void {
  for (let k = 0; k < seconds * 60; k++) {
    g.dive.still = 0
    g.dive.away = 0
    g.E.x[i] = g.px + 250
    g.E.y[i] = g.py
    g.EB.pool.reset()
    g.invuln = 1
    g.step(1 / 60)
    g.levels.clear()
  }
}

test("near a guardian and unhurt it opens, and takes more light; OLD ROLY keeps his own way", () => {
  for (const key of ["queen", "captain", "inkwell", "bellows", "sail", "oldlamp", "mooncalf"]) {
    const { g, i } = met(key)
    assert.equal(g.opened(i), false, key)
    around(g, i, 6.5)
    assert.equal(g.opened(i), true, `${key} never opened`)
    const before = g.E.hp[i]
    g.damage(i, 10, false, g.px, g.py, 0)
    assert.equal(before - g.E.hp[i], 25, key)
    around(g, i, 4)
    assert.equal(g.opened(i), false, `${key} never closed`)
  }
  const { g, i } = met("roly")
  around(g, i, 8)
  assert.equal(g.opened(i), false)
})

test("it does not open to one who is hurt, lies still, or only swims away", () => {
  const spoils: ((g: Insides) => void)[] = [(g) => { g.invuln = 0; g.hurt(1) }, (g) => { g.dive.still = 2 }, (g) => { g.dive.away = 1 }]
  for (const [n, spoil] of spoils.entries()) {
    const { g, i } = met("queen")
    g.E.x[i] = g.px + 250
    g.E.y[i] = g.py
    for (let k = 0; k < 12 * 20; k++) {
      if (n > 0 || k % 60 === 0) spoil(g)
      g.charm(1 / 20)
    }
    assert.ok(g.dive.open <= 0, `spoil ${n}`)
  }
})

test("left behind, a guardian comes back into sight", () => {
  const { g, i } = met("inkwell", 1100)
  for (let k = 0; k < 60 * 12; k++) { g.EB.pool.reset(); g.step(1 / 60); g.levels.clear() }
  assert.ok(Math.hypot(g.E.x[i] - g.px, g.E.y[i] - g.py) < 520)
})

test("THE GREAT SAIL keeps up with one who steers, and not with one who only holds a single course", () => {
  const charge = (steers: boolean) => {
    const { g, i } = met("sail", 300)
    for (let k = 0; k < 20 * 12; k++) {
      const way = steers ? Math.floor(k / 20) * 2.2 : 0
      g.pvx = Math.cos(way) * g.build.stats.speed
      g.pvy = Math.sin(way) * g.build.stats.speed
      g.charm(1 / 20)
    }
    g.E.st2[i] = 1
    g.guard(i, 4, 300, 0, 300, 1 / 60, 1)
    return Math.hypot(g.E.vx[i], g.E.vy[i])
  }
  assert.equal(Math.round(charge(true)), 620)
  assert.ok(charge(false) < 200, `${charge(false)}`)
})

test("the floor's rings do not send a guardian home", () => {
  const { g, i } = met("bellows", 60)
  const hp = g.E.hp[i]
  g.dive.tides.vents.push({ x: g.E.x[i], y: g.E.y[i], t: 0.01, r: 160 })
  for (let k = 0; k < 40; k++) g.step(1 / 60)
  assert.equal(g.E.hp[i], hp)
})

test("every water has a second way, which begins past the depth that says so, and does something", () => {
  const seen = { current: (t: Tides) => Math.hypot(t.cx, t.cy) > 20, treasure: (t: Tides) => t.chest !== null, breath: (t: Tides) => Math.abs(t.breath) > 0.5, vents: (t: Tides) => t.vents.length > 0 } as Partial<Record<Rule, (t: Tides) => boolean>>
  let a = 1
  const rng = () => { a = (a * 48271) % 2147483647; return a / 2147483647 }
  for (const [w, water] of WATERS.entries()) {
    assert.notEqual(water.also, water.rule)
    const does = seen[water.also] as (t: Tides) => boolean
    const run = (t: Tides) => { let did = false; for (let k = 0; k < 900; k++) { t.update(1 / 60, 0, 0); did ||= does(t) } return did }
    assert.equal(run(new Tides(water.rule, 5, rng)), false, water.name)
    assert.equal(run(new Tides(water.rule, 5, rng, water.also)), true, water.name)
    // In the game, by depth; and it is told on the card of the dive that brought it.
    for (const depth of [CHANGES_AT, CHANGES_AT + 1]) {
      const g = inside(headless({ seed: 2 }))
      g.progress = { ...g.progress, runs: 9, deep: { ...freshDeep(), cleared: WATERS.map((_, i) => (i === w ? depth - 1 : 9)) } }
      g.water = w
      g.ui.onStart()
      assert.equal(g.dive.tides.also, depth > CHANGES_AT ? water.also : null)
    }
    const before = { ...freshDeep(), cleared: WATERS.map((_, i) => (i === w ? CHANGES_AT - 1 : 9)) }
    const { news } = recordDive(before, { water: w, depth: CHANGES_AT, seconds: 90, cleared: true, wish: false, lit: {} })
    assert.ok(news.some((n) => n.kind === "manner" && n.says === water.changes))
  }
})

test("things to wear come with lanterns, are kept and merged, and fit every head", () => {
  const all = Object.fromEntries(KINDS.map((k) => [k.key, lanternsAt(k.key)[LAMPS - 1] as number]))
  const full = { ...freshDeep(), lit: all }
  assert.equal(hats(freshDeep()).length, 0)
  assert.equal(hats(full).length, HATS.length)
  assert.ok((HATS.at(-1)?.at as number) <= lampsLit(full))
  for (const x of HATS) assert.ok(LOOKS[x.id] && HAT_COL[x.id], x.id)
  for (const d of DIVERS) assert.ok(HEADS[d.id], d.id)
  assert.equal(readDeep({ ...full, hat: "crown" }).hat, "crown")
  assert.equal(readDeep({ hat: "crown" }).hat, "", "not earned")
  assert.equal(readDeep({ ...full, hat: "nonsense" }).hat, "")
  assert.equal(mergeDeep(freshDeep(), { ...full, hat: "bow", picks: 3 }).hat, "bow")
  const g = inside(headless())
  g.progress = { ...g.progress, deep: full }
  g.ui.onChooseHat("wizard")
  assert.equal(g.progress.deep.hat, "wizard")
  g.ui.onChooseHat("")
  assert.equal(g.progress.deep.hat, "")
  assert.equal(ENEMIES.some((e) => HATS.some((x) => x.id === e.key)), false, "one picture each")
})

test("a water known by day is met again in another light: told once, seen on the next dive, and never the same twice running", () => {
  assert.equal(HOURS.length, WATERS.length)
  for (const w of WATERS.keys()) {
    HOURS_AT.forEach((at, h) => {
      const before = { ...freshDeep(), cleared: WATERS.map((_, i) => (i === w ? at - 1 : 9)) }
      const { news } = recordDive(before, { water: w, depth: at, seconds: 90, cleared: true, wish: false, lit: {} })
      assert.ok(news.some((n) => n.says === HOURS[w]?.[h]?.says))
      assert.equal(lightAt(w, at + 1), HOURS[w]?.[h])
    })
    for (let d = HOURS_AT[0] + 1; d < 30; d++) assert.notEqual(lightAt(w, d), lightAt(w, d + 1))
    assert.equal(lightAt(w, 1), WATERS[w])
  }
})

test("every trail can be drawn", () => {
  for (const t of TRAILS) assert.ok(t.of === undefined || LOOKS[t.of], t.id)
})
