// How long a mountain lasts. About twenty minutes of play for a middling
// child, on the first and on the fortieth, for a child who begins today and
// for one who comes back to a save from before; and never by leaning on the
// quiet help, which is for those who are stuck.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LIVE_SAVES } from "./live-saves.ts"
import { simulate } from "./players.ts"
import { emptySave, readSave, type SaveData, writeSave } from "./save.ts"
import { buy, HELP_AFTER, metSpecies, move, moveChoices, moveReady, newHelp, newState, purchases, rates, roomCount, setNest, type State, startSession, tick } from "./state.ts"

/** The longest any mountain may be for a middling child, minutes. */
const LONGEST = 25

const said = (all: readonly { mountain: number; minutes: number }[]) => all.map((m) => `${m.mountain}: ${Math.round(m.minutes)}`).join(", ")
const mean = (all: readonly { minutes: number }[]) => all.reduce((n, m) => n + m.minutes, 0) / all.length

for (const from of [5, 14, 24, 41]) {
  test(`a save from before, on mountain ${from}: this one and the next two are about twenty minutes each`, () => {
    const state = readSave(structuredClone(LIVE_SAVES[from])).state
    assert.equal(state.mountain, from)
    const { minutesOn } = simulate("middle", { from: state, sessions: 40, moves: 3 })
    assert.equal(minutesOn.length, 3, said(minutesOn))
    for (const m of minutesOn) assert.ok(m.minutes <= LONGEST, said(minutesOn))
    const on = mean(minutesOn.slice(1))
    assert.ok(on >= 14 && on <= 24, said(minutesOn))
  })
}

/** What the live rules gave the same four saves with the nests full of friends who all make everything pay more: pearls a second as shown, and minutes to the next move. */
const SIX_ALIKE: Readonly<Record<number, { shown: number; minutes: number }>> = {
  5: { shown: 1.10476e22, minutes: 10.9 },
  14: { shown: 3.23838e48, minutes: 10.8 },
  24: { shown: 3.47333e80, minutes: 8.8 },
  41: { shown: 2.05509e130, minutes: 9.4 },
}

test("a save from before, its nests full of friends of one kind: the pay it was left with, and the next move as near", () => {
  for (const from of [5, 14, 24, 41]) {
    const data = structuredClone(LIVE_SAVES[from]) as SaveData
    const six = ["golden", "rainbow", "opal", "aurora", "cloud", "nebula"]
    for (const id of six) data.state.book[id] = Math.max(data.state.book[id] ?? 0, 9)
    data.state.nests = data.state.nests.map((id, i) => six[i] ?? (six.includes(id) ? "" : id))
    const s = readSave(data).state
    const live = SIX_ALIKE[from] as { shown: number; minutes: number }
    const shown = (x: State) => rates(x).baths + rates(x).geysers
    assert.ok(shown(s) >= live.shown, `${from}: ${shown(s) / live.shown} of what it was`)
    // And still at the visit after, from a save this version wrote.
    const again = readSave(JSON.parse(JSON.stringify(writeSave({ ...emptySave(1), state: s }, 1)))).state
    assert.ok(Math.abs(shown(again) / shown(s) - 1) < 1e-9)
    const { minutesOn, state } = simulate("middle", { from: s, sessions: 10, moves: 1 })
    assert.ok((minutesOn[0]?.minutes ?? 99) <= live.minutes + 0.1, `${from}: ${minutesOn[0]?.minutes} minutes, ${live.minutes} before`)
    // The new mountain counts friends the new way.
    assert.equal(state.run.once, false)
  }
})

test("a new child's first twelve mountains: none over twenty-five minutes, and the first few quick", () => {
  assert.ok(HELP_AFTER / 60 >= LONGEST, "no middling child needs the help")
  for (const seed of [1, 2, 3]) {
    const { minutesOn } = simulate("middle", { sessions: 60, moves: 12, seed })
    assert.equal(minutesOn.length, 12, said(minutesOn))
    for (const m of minutesOn) assert.ok(m.minutes <= LONGEST, said(minutesOn))
    assert.ok(mean(minutesOn.slice(5)) >= 15, said(minutesOn))
  }
})

/** The nests as a child fills them who wants only what makes everything pay more; and one who then follows the stars in the picker. */
function fill(s: State, stars: boolean): void {
  const rooms = roomCount(s)
  const met = metSpecies(s)
  const rows = met.filter((sp) => sp.perk.kind === "all").slice(0, rooms)
  for (let room = 0; room < rooms; room++) if ((s.nests[room] ?? "") !== (rows[room]?.id ?? "")) setNest(s, room, rows[room]?.id ?? "")
  if (!stars) return
  for (let room = rows.length; room < rooms; room++) {
    const sp = met.find((x) => newHelp(s, x))
    if (sp) setNest(s, room, sp.id)
  }
}

test("friends all of one kind: with the stars followed a mountain is as short as any child's, and without them it still ends", () => {
  for (const from of [14, 24, 41]) {
    const go = (stars: boolean) => simulate("middle", { from: readSave(structuredClone(LIVE_SAVES[from])).state, sessions: 60, moves: 5, nests: (s) => fill(s, stars) }).minutesOn.slice(1)
    const following = go(true)
    const alone = go(false)
    if (process.env["TABLE"]) console.log(`from ${from}: following the stars ${said(following)}; one kind only ${said(alone)}`)
    assert.ok(mean(following) <= 25, said(following))
    assert.ok(mean(alone) <= 34, said(alone))
    for (const m of alone) assert.ok(m.minutes <= 40, said(alone))
  }
})

test("no wall for any child: the careless one is never forty minutes on a mountain", () => {
  const { minutesOn } = simulate("careless", { sessions: 120, moves: 30 })
  assert.equal(minutesOn.length, 30)
  for (const m of minutesOn) assert.ok(m.minutes < 40, said(minutesOn))
})

/** Ten visits of a child who buys only one sort of thing. The goals met. */
function onlyBuys(wants: (kind: string, station: number, s: State) => boolean, seed: number): number {
  const s: State = newState(seed)
  for (let visit = 0; visit < 10; visit++) {
    startSession(s)
    for (let t = 0; t < 480; t += 2) {
      tick(s, 2, { taps: t % 6 === 0 ? 2 : 0, crates: false })
      const can = purchases(s).find((p) => p.price <= s.run.pearls && wants(p.id.kind, "station" in p.id ? p.id.station : -1, s))
      if (can) buy(s, can.id)
      if (moveReady(s)) move(s, moveChoices(s)[0]?.id ?? "")
    }
  }
  return s.life.goals
}

test("a goal a child never does is never in the way: whoever does one thing only still meets goals at every visit", () => {
  // Which goals come is by chance, and one child's count moves by three or four with it: so two dozen children, together and each.
  const seeds = Array.from({ length: 24 }, (_, i) => i + 1)
  const avg = (all: readonly number[]) => all.reduce((a, b) => a + b, 0) / all.length
  const each = (wants: Parameters<typeof onlyBuys>[0]) => seeds.map((seed) => onlyBuys(wants, seed))
  const pool = each((kind, station) => station === 0 && (kind === "level" || kind === "otter"))
  const levels = each((kind, station, s) => kind === "level" || (kind === "otter" && station === 0 && s.run.ot[0] === 0))
  if (process.env["TABLE"]) console.log(`only the pool ${avg(pool).toFixed(1)}, only levels ${avg(levels).toFixed(1)}`)
  // Before a smooth line paid more (8e0467eb4): 12.0 and at least 10; 7.6 and at least 5.
  assert.ok(avg(pool) >= 12 && Math.min(...pool) >= 10, `only the pool: ${pool.join(" ")} goals in ten visits`)
  assert.ok(avg(levels) >= 8 && Math.min(...levels) >= 5, `only levels: ${levels.join(" ")} goals in ten visits`)
})
