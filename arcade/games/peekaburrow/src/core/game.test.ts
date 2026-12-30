import assert from "node:assert/strict"
import { test } from "node:test"

import { Game, NAP, readGame, type Setup } from "./game.ts"
import { HILLS, MOON_HILLS } from "./hills.ts"
import { choose, features, SETS, shadowKinds, sizeOf } from "./pictures.ts"
import { Rng } from "../../../../parts/rng/index.ts"

const setup = (over: Partial<Setup> = {}): Setup => ({ cells: 12, group: 2, set: "folk", near: 0, twists: {}, hello: 0, seed: 5, lanterns: null, versus: false, ...over })
const mates = (g: Game, card: number) => g.mateOf.flatMap((m, c) => (m === g.mateOf[card] ? [c] : []))
const stranger = (g: Game, card: number, seen?: boolean) => g.closed().find((c) => g.mateOf[c] !== g.mateOf[card] && (seen === undefined || g.seen[c] === seen)) as number

test("a seed deals the same hill every time, and each picture comes exactly twice, or three times", () => {
  for (const group of [2, 3] as const) {
    const a = new Game(setup({ group, seed: 42 }))
    const b = new Game(setup({ group, seed: 42 }))
    assert.deepEqual(a.at, b.at)
    assert.deepEqual(a.pics, b.pics)
    const count = new Map<string, number>()
    for (const p of a.pics) count.set(`${p.set}${p.i}`, (count.get(`${p.set}${p.i}`) ?? 0) + 1)
    assert.ok([...count.values()].every((n) => n === group))
    assert.equal(count.size, 12 / group)
  }
})

test("two pictures of one deal always differ in more than color, however near", () => {
  for (const set of SETS)
    for (const near of [0, 1, 2, 3] as const)
      for (let seed = 1; seed < 30; seed++) {
        const count = Math.min(18, sizeOf(set))
        const pics = choose(set.id, count, near, new Rng(seed))
        assert.equal(new Set(pics.map((p) => p.i)).size, count, `${set.id} near ${near}`)
      }
})

test("a hill of shadows never holds two that cast the same one", () => {
  const alike = [["mole", "badger", "bear", "beaver"], ["fox", "raccoon", "owl"], ["duckling", "robin"], ["egg", "walnut"]]
  for (const id of ["folk", "pantry", "attic"] as const)
    for (let seed = 1; seed < 60; seed++) {
      const said = choose(id, shadowKinds(id), 0, new Rng(seed), true).map((p) => SETS.find((s) => s.id === id)?.a[p.i] as string)
      for (const row of alike) assert.ok(said.filter((s) => row.includes(s)).length <= 1, said.join(" "))
    }
  for (const h of [...HILLS, ...MOON_HILLS]) if (h.setup.twists.shadow) assert.ok(h.setup.group === 2 && SETS.find((s) => s.id === h.setup.set)?.things && h.setup.cells / 2 <= shadowKinds(h.setup.set), h.name)
})

test("the wind helps more the longer a child looks, and in the end holds the doors open", () => {
  const g = new Game(setup({ cells: 24 }))
  const waits: number[] = []
  let since = 0
  for (let i = 0; i < 60 && g.held.length === 0; i++) {
    const c = g.closed()[i % g.closed().length] as number
    g.openDoor(c)
    const t = g.openDoor(stranger(g, c))
    since += 1
    if (t?.stirs.some((s) => s.kind === "gust")) {
      waits.push(since)
      since = 0
    }
  }
  assert.equal(waits.length, 3)
  assert.ok((waits[2] as number) < (waits[0] as number), waits.join(" "))
  for (const c of [...g.held]) g.openDoor(c)
  assert.equal(g.found, 1)
  assert.deepEqual(g.held, [])
})

test("nearer pictures share more: near twins are one color and few kinds", () => {
  const pics = choose("socks", 6, 3, new Rng(3))
  assert.equal(new Set(pics.map((p) => p.tone)).size, 1)
  assert.equal(new Set(pics.map((p) => features(p).a)).size, 1)
  assert.ok(new Set(choose("socks", 6, 0, new Rng(3)).map((p) => features(p).a)).size > 1)
})

test("a pair moves in; a miss closes; the hill is done when every door is home", () => {
  const g = new Game(setup())
  const [a, b] = mates(g, 0) as [number, number]
  assert.equal(g.openDoor(a)?.kind, "more")
  assert.equal(g.openDoor(a), null, "an open door is not opened again")
  assert.equal(g.openDoor(b)?.kind, "match")
  assert.equal(g.openDoor(a), null, "a home is not opened")
  const c = g.closed()[0] as number
  g.openDoor(c)
  assert.equal(g.openDoor(stranger(g, c))?.kind, "miss")
  assert.deepEqual(g.open, [])
  while (!g.over) for (const m of mates(g, g.closed()[0] as number)) g.openDoor(m)
  assert.equal(g.over, "done")
  assert.equal(g.found, 6)
})

test("looking somewhere new is never a slip; passing by a door already seen is", () => {
  const g = new Game(setup())
  const a = 0
  const b = stranger(g, a)
  g.openDoor(a)
  assert.equal(g.openDoor(b)?.slip, false, "nobody could have known")
  const [, a2] = mates(g, a) as [number, number]
  g.openDoor(a2)
  assert.equal(g.openDoor(stranger(g, a2, false))?.slip, true, "its mate had been seen")
  g.openDoor(a)
  assert.equal(g.openDoor(a2)?.slip, false)
  assert.equal(g.slips, 1)
})

test("threes: a second wrong door ends the turn; three alike move in", () => {
  const g = new Game(setup({ group: 3 }))
  const [a, b, c] = mates(g, 0) as [number, number, number]
  assert.equal(g.openDoor(a)?.kind, "more")
  assert.equal(g.openDoor(stranger(g, a))?.kind, "miss")
  assert.equal(g.openDoor(a)?.kind, "more")
  assert.equal(g.openDoor(b)?.kind, "more")
  assert.equal(g.openDoor(c)?.kind, "match")
  assert.equal(g.found, 1)
})

test("doors trade places on time, never the ones just opened, and stay a whole hill", () => {
  for (const size of [2, 3] as const) {
    const g = new Game(setup({ cells: 16, twists: { swap: { every: 2, size } } }))
    let swaps = 0
    for (let turn = 1; turn <= 12; turn++) {
      const a = g.closed()[turn % g.closed().length] as number
      g.openDoor(a)
      const before = [...g.at]
      const t = g.openDoor(stranger(g, a))
      for (const s of t?.stirs ?? []) {
        if (s.kind !== "swap") continue
        swaps += 1
        assert.equal(turn % 2, 0)
        assert.equal(s.cards.length, size)
        assert.ok(s.cards.every((c) => !t?.cards.includes(c) && g.at[c] !== before[c]))
      }
      assert.equal(new Set(g.at).size, 16)
      g.at.forEach((cell, card) => {
        assert.equal(g.cardAt[cell], card)
      })
    }
    assert.equal(swaps, 6)
  }
})

test("a slip puts out a lantern; the last one ends the walk; it can be lit again", () => {
  const g = new Game(setup({ lanterns: 1 }))
  const a = 0
  g.openDoor(a)
  g.openDoor(stranger(g, a))
  assert.equal(g.lanterns, 1)
  g.openDoor(mates(g, a)[1] as number)
  const t = g.openDoor(stranger(g, a, false))
  assert.equal(t?.over, "dark")
  assert.equal(g.openDoor(a), null)
  g.relight(3)
  assert.equal(g.over, null)
  assert.equal(g.lanterns, 3)
  assert.equal(g.openDoor(a)?.kind, "more")
})

test("with a friend: a match keeps the turn, a miss passes it, only the child's slips count", () => {
  const g = new Game(setup({ versus: true }))
  const [a, b] = mates(g, 0) as [number, number]
  g.openDoor(a)
  assert.equal(g.openDoor(b)?.turn, 0)
  const c = g.closed()[0] as number
  g.openDoor(c)
  assert.equal(g.openDoor(stranger(g, c))?.turn, 1)
  g.openDoor(mates(g, c)[1] as number)
  const t = g.openDoor(stranger(g, c, false))
  assert.equal(t?.by, 1)
  assert.equal(g.slips, 0)
  assert.equal(g.turn, 0)
  assert.deepEqual(g.scores, [1, 0])
})

test("Nod shows a whole pair, the open door's mate first, then naps for some matches", () => {
  const g = new Game(setup())
  g.openDoor(0)
  const shown = g.wake()
  assert.equal(shown.length, 4)
  assert.ok(shown.includes(mates(g, 0)[1] as number))
  assert.equal(g.canWake, false)
  assert.ok(!g.seen[mates(g, 0)[1] as number], "a glimpse is not a look")
  g.openDoor(mates(g, 0)[1] as number)
  for (let i = 1; i < NAP; i++) for (const m of mates(g, g.closed()[0] as number)) g.openDoor(m)
  assert.equal(g.canWake, true)
})

test("a long while with no match, and the wind shows a whole pair", () => {
  const g = new Game(setup({ cells: 16 }))
  let shown: readonly number[] = []
  for (let i = 0; i < 40 && shown.length === 0; i++) {
    const a = g.closed()[i % 5] as number
    g.openDoor(a)
    shown = g.openDoor(stranger(g, a))?.stirs[0]?.cards ?? []
  }
  assert.equal(shown.length, 2)
  assert.equal(g.mateOf[shown[0] as number], g.mateOf[shown[1] as number])
})

test("a hill in progress goes into the save and comes back the same; a damaged one is refused", () => {
  const s = setup({ cells: 16, twists: { swap: { every: 2, size: 3 }, gust: 3 }, lanterns: 4 })
  const g = new Game(s)
  const rng = new Rng(8)
  for (let i = 0; i < 9; i++) g.openDoor(rng.pick(g.closed()))
  if (g.open.length > 0) g.openDoor(rng.pick(g.closed()))
  const data = JSON.parse(JSON.stringify(g.toData()))
  const h = new Game(s)
  assert.equal(h.restore(data), true)
  assert.deepEqual(h.toData(), g.toData())
  for (let i = 0; i < 6; i++) {
    const c = g.closed()[i] as number
    assert.deepEqual(h.openDoor(c), g.openDoor(c), "and plays on the same")
  }
  for (const bad of [null, 5, {}, { ...data, at: [1, 2] }, { ...data, at: data.at.map(() => 0) }, { ...data, done: data.done.map((_: number, i: number) => (i === 0 ? 1 : 0)) }, { ...data, done: data.done.map(() => 1) }]) {
    assert.equal(new Game(s).restore(bad), false)
  }
})

test("coming back another day, doors seen then are not held against the child", () => {
  const g = new Game(setup())
  const b = stranger(g, 0)
  g.openDoor(0)
  g.openDoor(b)
  const back = new Game(setup())
  assert.ok(back.restore(JSON.parse(JSON.stringify(g.toData()))))
  back.forget()
  const other = back.closed().find((c) => back.mateOf[c] !== 0 && back.mateOf[c] !== back.mateOf[b]) as number
  back.openDoor(1)
  assert.equal(back.openDoor(other)?.slip, false, "its mate was seen, but on another day")
  back.openDoor(0)
  assert.equal(back.openDoor(other)?.slip, true, "what is seen now counts as ever")
})

test("a kept game that is not whole is not read", () => {
  const whole = new Game(setup()).toData()
  assert.deepEqual(readGame(JSON.parse(JSON.stringify(whole))), whole)
  for (const field of ["at", "done", "seen"] as const) {
    const { [field]: _, ...rest } = whole
    assert.equal(readGame(rest), null, `without ${field}`)
    assert.equal(readGame({ ...whole, [field]: [1, "x"] }), null)
  }
  for (const bad of [null, 3, "x", []]) assert.equal(readGame(bad), null)
  assert.equal(readGame({ ...whole, shown: [0, 0] })?.shown, undefined, "an order that is no order is dropped, the game kept")
})

test("the same doors together again: told once, and after that it costs a petal; any others never do", () => {
  const g = new Game(setup({ cells: 16 }))
  const knock = (a: number, b: number) => {
    g.openDoor(a)
    return g.openDoor(b)
  }
  assert.deepEqual([knock(0, 2)?.again, g.slips], [null, 0], "both were new")
  assert.deepEqual([knock(0, 4)?.again, g.slips], [null, 0], "one was")
  assert.deepEqual([knock(2, 4)?.again, g.slips], ["met", 0], "each met, never together: forgetting where is free")
  assert.deepEqual([knock(2, 0)?.again, g.slips], ["same", 0], "told, in whatever order")
  const kept = new Game(setup({ cells: 16 }))
  assert.ok(kept.restore(JSON.parse(JSON.stringify(g.toData()))))
  assert.deepEqual([knock(0, 2)?.slip, g.slips], [true, 1])
  kept.openDoor(0)
  assert.equal(kept.openDoor(2)?.slip, true, "and a kept hill counts on the same")
  // The match met already: a slip as ever, and no advice to look for a new door.
  knock(6, 1)
  const t = knock(0, 2)
  assert.deepEqual([t?.slip, t?.again], [true, null])
  for (const more of [{ versus: true }, { lanterns: 5 }]) {
    const other = new Game(setup({ cells: 16, ...more }))
    for (let i = 0; i < 12; i++) other.openDoor(i % 2 ? 2 : 0)
    assert.equal(other.slips, 0)
  }
})

test("doors that walked have other faces behind them: opening those two together again is not the same doors", () => {
  let checked = 0
  for (let seed = 1; seed <= 12; seed++) {
    const g = new Game(setup({ cells: 16, seed, twists: { swap: { every: 4, size: 2 } } }))
    const knock = (a: number, b: number) => {
      g.openDoor(a)
      return g.openDoor(b)
    }
    knock(0, 2)
    knock(4, 6)
    knock(8, 10)
    const walked = (knock(12, 14)?.stirs ?? []).flatMap((s) => (s.kind === "swap" ? s.cards : []))
    const walkedToo = walked.includes(0) || walked.includes(2)
    if (walkedToo) checked += 1
    assert.equal(knock(0, 2)?.again, walkedToo ? "met" : "same")
  }
  assert.ok(checked > 0 && checked < 12, String(checked))
})
