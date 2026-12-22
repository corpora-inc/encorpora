// What Play plays: a child who only ever taps Play meets every arena, every
// way to play, every trick and twist and duel, and never waits long for
// something new. Through the real model, with the simulated middle child.

import assert from "node:assert/strict"
import { test } from "node:test"

import { report } from "../tools/career.ts"
import { career, longestGap, PROFILES } from "../tools/players.ts"
import { ARENA_AFTER, duelsOpen, LATER, MODE_AFTER } from "./career.ts"
import { CUP_PENNANT, cupPlan, pennantOf } from "./cup.ts"
import { buildLineup } from "./lineup.ts"
import { emptySave, MODE_ORDER } from "./save.ts"
import { ARENA_ORDER, ARENAS } from "./sim/arenas.ts"
import { suggest } from "./tour.ts"

test("tapping only Play for a hundred rounds: every arena and way to play, and something new at least every nine rounds", () => {
  for (const [name, seed] of [
    ["middle", 7],
    ["clumsy", 101],
  ] as const) {
    const save = emptySave()
    const rounds = career(PROFILES[name], 100, seed, save)
    assert.ok(longestGap(rounds) < 10, `${name}: ${longestGap(rounds)} rounds with nothing new`)
    const met = new Set(rounds.flatMap((r) => r.news))
    for (const a of ARENA_ORDER) assert.ok(met.has(`arena ${a}`), `${name} never saw ${a}`)
    for (const m of MODE_ORDER) assert.ok(met.has(`way ${m}`), `${name} never played ${m}`)
    for (const l of LATER.filter((x) => x.id.startsWith("duel-"))) assert.ok(met.has(`duel ${l.id.slice(5)}`), `${name} never met ${l.id}`)
    // No one arena takes over: the last stretch goes round all five.
    const late = rounds.slice(20)
    for (const a of ARENA_ORDER) {
      const n = late.filter((r) => r.arena === a).length
      assert.ok(n >= 8 && n <= late.length * 0.4, `${name}: ${n} of the last ${late.length} rounds in ${a}`)
    }
    for (let i = 1; i < late.length; i++) if (late[i]?.mode === "scramble") assert.notEqual(late[i]?.arena, late[i - 1]?.arena, "never two scrambles running in one place")
    const wins = rounds.filter((r) => r.won).length
    assert.ok(wins >= 18 && wins <= 70, `${name} won ${wins} of 100`)
    assert.ok(save.friends > 0, `${name} made a friend`)
  }
})

test("whatever opens is in the round that follows", () => {
  for (const l of LATER) {
    const save = emptySave()
    save.rounds = l.after
    save.mode = "scramble"
    for (const a of ARENA_ORDER) save.arenas[a] = { r: 5, w: 1, best: 9 }
    for (const m of MODE_ORDER) save.modes[m] = { r: 3, w: 1 }
    const { cfg, choice } = buildLineup(save, suggest(save, "2027-01-01"), 5)
    const { id } = l
    const shown = id.startsWith("duel-")
      ? choice.mode === "duel" && choice.rival === id.slice(5) && cfg.critters.length === 2
      : id.startsWith("trick-")
        ? cfg.critters.some((c) => c.cast === id.slice(6) && c.trick)
        : id.startsWith("golden-")
          ? cfg.critters.some((c) => c.cast === id.slice(7) && c.gold)
          : id.startsWith("twist-")
          ? cfg.modifiers.includes(id.slice(6) as never)
          : {
              rain: cfg.happenings?.some((h) => h.kind === "rain"),
              star: cfg.happenings?.some((h) => h.kind === "star"),
              squeeze: cfg.happenings?.some((h) => h.kind === "squeeze"),
              night: cfg.night,
              layouts: cfg.layout === 1,
              layouts3: cfg.layout === 2,
              breezy: cfg.modifiers.includes("breezy"),
              wob2: cfg.wob2,
              wob3: cfg.critters.some((c) => c.gold),
              head: cfg.critters.every((c) => (c.start ?? 0) >= 4),
              full: cfg.critters.length === 8,
              shower: cfg.happenings?.filter((h) => h.kind === "star").length === 3,
              pairs: cfg.modifiers.length >= 2,
            }[id as string]
    assert.ok(shown, `${id} in the round after it opens: ${JSON.stringify(cfg).slice(0, 300)}`)
  }
  for (const m of ["buddies", "boss", "splash", "cup"] as const) {
    const save = emptySave()
    save.rounds = MODE_AFTER[m]
    for (const a of ARENA_ORDER) if (ARENA_AFTER[a] <= save.rounds) save.arenas[a] = { r: 1, w: 0, best: 0 }
    for (const o of MODE_ORDER) if (o !== m) save.modes[o] = { r: 1, w: 0 }
    assert.equal(suggest(save).mode, m, `${m} is played once it opens`)
  }
})

test("a hundred sessions: something new in each of the first ten, and never ten in a row without, to the fiftieth", () => {
  const r = report(100, 7, 40)
  for (let s = 1; s <= 10; s++) assert.ok((r.news[String(s)]?.length ?? 0) > 0, `session ${s} brought nothing new`)
  let dry = 0
  for (let s = 1; s <= 50; s++) {
    dry = (r.news[String(s)]?.length ?? 0) > 0 ? 0 : dry + 1
    assert.ok(dry < 10, `ten sessions with nothing new, to session ${s}`)
  }
  assert.deepEqual(r.marks.map((m) => m.session), [1, 5, 10, 20, 50, 100])
})

test("a lost duel comes back, kinder each time; a won one makes a friend for good", () => {
  const save = emptySave()
  save.rounds = 40
  assert.deepEqual(duelsOpen(save), ["gobbo", "fizz"])
  const choice = { mode: "duel", arena: "green", perk: null, rival: "gobbo" } as const
  const first = buildLineup(save, choice, 3)
  save.duels = { gobbo: { t: 2, at: 34 } }
  const third = buildLineup(save, choice, 3)
  assert.ok(third.assist > first.assist)
  assert.ok((third.seats[1]?.rank ?? 9) < (first.seats[1]?.rank ?? 0))
  assert.ok((third.cfg.critters[0]?.start ?? 0) > 0)
  save.friends = 1
  assert.deepEqual(duelsOpen(save), ["fizz"])
})

test("the Jam Cup: every rung is a round of its own, playable, and climbs; no two early pennants alike", () => {
  const plans = Array.from({ length: 60 }, (_, i) => cupPlan(i + 1))
  const look = plans.map((p) => JSON.stringify({ ...p, rung: 0 }))
  assert.ok(new Set(look).size >= 58)
  for (let i = 1; i < look.length; i++) assert.ok(!look.slice(Math.max(0, i - 5), i).includes(look[i] as string), `rung ${i + 1} is like one just before`)
  for (const p of plans) {
    if (p.mode === "splash") assert.notEqual(ARENAS[p.arena].edge, "wall")
    assert.ok(!(p.modifiers.includes("giant") && p.modifiers.includes("tiny")))
  }
  assert.ok((plans[30]?.rivals ?? 0) > (plans[0]?.rivals ?? 9) && plans[30]?.rank === 3)
  assert.deepEqual(cupPlan(12), cupPlan(12))
  assert.equal(new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(pennantOf(i + 1)))).size, 30)
  assert.equal(CUP_PENNANT, 3)
})
