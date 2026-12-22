import assert from "node:assert/strict"
import { test } from "node:test"

import { dayBefore } from "../rng/index.ts"
import { book, bookAdd, bookCount, bookHas, choice, defineSave, field, fitSave, flags, kept, keys, playedToday, readInt, reconcile, record, saveFaults, streak, table, tallies, tally } from "./index.ts"

type Game = { level: number; seed: number }
const games = kept<Game>({
  max: 3,
  same: (a, b) => a.level === b.level,
  read: (v) => (typeof v === "object" && v !== null && "level" in v ? { level: readInt((v as Game).level), seed: readInt((v as Game).seed) } : null),
})
const save = defineSave({
  version: 1,
  fields: {
    stars: tallies(4, 3),
    best: tally(1000),
    seen: flags(),
    own: keys(),
    coat: choice("plain"),
    book: book(["fish", "birds"]),
    friends: table(["otter", "heron"], record({ w: tally(), y: flags(7) })),
    today: streak(3),
    kept: games,
    errands: field<string[]>({ empty: () => ["one"], read: (v) => (Array.isArray(v) ? v.map(String) : ["one"]), merge: (mine) => mine }),
    errandsDone: tally(),
  },
  join: (out, mine, theirs) => {
    if (theirs.errandsDone > mine.errandsDone) out.errands = theirs.errands
  },
})

/** Silence the logs a test means to cause, and count them. */
function quietly<T>(run: () => T): { value: T; logged: number } {
  const before = console.error
  let logged = 0
  console.error = () => {
    logged += 1
  }
  try {
    return { value: run(), logged }
  } finally {
    console.error = before
  }
}

test("a save read back is the save", () => {
  const s = save.empty()
  s.stars[1] = 3
  s.own.push("coat-gold")
  s.friends["heron"] = { w: 4, y: 5 }
  bookAdd(s.book, "fish", 9)
  s.kept = games.put(s.kept, { level: 2, seed: 8 })
  playedToday(s.today, "2027-01-02", "2027-01-01", 2)
  assert.deepEqual(save.read(JSON.parse(JSON.stringify(s))), s)
})

test("anything damaged is dropped, never thrown on", () => {
  for (const bad of [null, undefined, 7, "x", [], { stars: "no", best: -4, own: [1, "Ü", "ok"], coat: "<b>", book: { fish: "zz", birds: 4, cats: "1" }, friends: { otter: 3, wolf: { w: 1 } }, today: 9, kept: [null, 3, { level: "a" }], seen: Number.NaN }]) {
    const s = save.read(bad)
    assert.deepEqual(s.stars, [0, 0, 0, 0])
    assert.equal(s.best, 0)
    assert.equal(s.coat, "plain")
    assert.deepEqual(s.book, {})
    assert.ok(!("wolf" in s.friends))
    assert.ok(s.own.every((k) => k === "ok"))
  }
})

test("a number outside its bounds is brought inside", () => {
  const s = save.read({ stars: [9, -1, 2.7, 1, 3, 3], best: 5000 })
  assert.deepEqual(s.stars, [3, 0, 2, 1])
  assert.equal(s.best, 1000)
})

test("a newer build's save is read for what this one knows", () => {
  const s = save.read({ v: 9, best: 40, wings: true })
  assert.equal(s.best, 40)
  assert.equal(s.v, 1)
  assert.ok(!("wings" in s))
})

test("two devices: the better of each, this one's choices, and what hangs together stays together", () => {
  const a = save.empty()
  const b = save.empty()
  a.stars = [3, 0, 1, 0]
  b.stars = [1, 2, 1, 0]
  a.seen = 1
  b.seen = 4
  b.coat = "gold"
  b.own = ["coat-gold"]
  a.friends["otter"] = { w: 2, y: 1 }
  b.friends["otter"] = { w: 1, y: 4 }
  b.friends["heron"] = { w: 1, y: 0 }
  bookAdd(a.book, "fish", 0)
  bookAdd(b.book, "fish", 33)
  b.errands = ["two"]
  b.errandsDone = 5
  a.kept = [{ level: 1, seed: 1 }, { level: 2, seed: 1 }]
  b.kept = [{ level: 2, seed: 9 }, { level: 3, seed: 9 }, { level: 4, seed: 9 }]
  const m = save.merge(a, b)
  assert.deepEqual(m.stars, [3, 2, 1, 0])
  assert.equal(m.seen, 5)
  assert.equal(m.coat, "plain")
  assert.deepEqual(m.own, ["coat-gold"])
  assert.deepEqual(m.friends, { otter: { w: 2, y: 5 }, heron: { w: 1, y: 0 } })
  assert.equal(bookCount(m.book, "fish"), 2)
  assert.deepEqual(m.errands, ["two"])
  assert.deepEqual(m.kept, [{ level: 1, seed: 1 }, { level: 2, seed: 1 }, { level: 3, seed: 9 }])
  assert.deepEqual(a.kept.length, 2, "neither side is changed")
})

test("games in progress: one of each, the newest first, no more than the most", () => {
  let list: Game[] = []
  for (const level of [1, 2, 3, 2, 4]) list = games.put(list, { level, seed: level * 10 })
  assert.deepEqual(list.map((g) => g.level), [4, 2, 3])
  assert.deepEqual(games.drop(list, { level: 2, seed: 0 }).map((g) => g.level), [4, 3])
})

test("a book holds sixty-four to a page, each once", () => {
  const b: Record<string, string> = {}
  for (let i = 0; i < 64; i++) {
    assert.ok(!bookHas(b, "fish", i))
    assert.ok(bookAdd(b, "fish", i))
    assert.ok(!bookAdd(b, "fish", i))
  }
  assert.equal(bookCount(b, "fish"), 64)
  assert.deepEqual(book(["fish"]).read(b), b)
})

test("days in a row: grows by yesterday's, once a day, and starts again after a gap", () => {
  const s = streak(3).empty()
  const play = (day: string, score: number) => playedToday(s, day, dayBefore(day), score)
  assert.equal(play("2027-02-28", 2), true)
  assert.equal(play("2027-02-28", 3), false)
  assert.equal(play("2027-03-01", 1), true)
  assert.deepEqual(s, { date: "2027-03-01", best: 1, streak: 2, days: 2 })
  play("2027-03-05", 1)
  assert.equal(s.streak, 1)
  assert.equal(s.days, 3)
})

test("two devices' days: the later day stands, the most days are kept", () => {
  const f = streak(3)
  const a = { date: "2027-03-01", best: 3, streak: 2, days: 9 }
  const b = { date: "2027-03-02", best: 1, streak: 1, days: 4 }
  // Two days running, whoever played them: one run of three, and a tenth day.
  for (const both of [f.merge(a, b), f.merge(b, a)]) assert.deepEqual(both, { ...b, streak: 3, days: 10 })
  assert.deepEqual(f.merge(a, { ...a, best: 1, streak: 5 }), { ...a, streak: 5 })
})

test("an old shape is brought up to date a version at a time, and a step that fails is logged and passed over", () => {
  const third = (broken: boolean) =>
    defineSave({
      version: 3,
      fields: { stars: tallies(2, 3), best: tally() },
      migrate: {
        1: (old) => ({ ...old, stars: old["levels"] }),
        2: (old) => {
          if (broken) throw new Error("no")
          return { ...old, best: (old["best"] as number) * 10 }
        },
      },
    })
  assert.deepEqual(third(false).read({ levels: [1, 2], best: 4 }), { v: 3, stars: [1, 2], best: 40 }, "a save with no version is version 1")
  assert.deepEqual(third(false).read({ v: 2, stars: [3, 3], best: 4 }), { v: 3, stars: [3, 3], best: 40 })
  assert.deepEqual(third(false).read({ v: 3, stars: [3, 3], best: 4 }), { v: 3, stars: [3, 3], best: 4 })
  const { value, logged } = quietly(() => third(true).read({ levels: [1, 2], best: 4 }))
  assert.deepEqual(value, { v: 3, stars: [1, 2], best: 4 })
  assert.equal(logged, 1)
  assert.throws(() => defineSave({ version: 2, fields: {} }), /version 1 becomes 2/)
})

/** Every kind of field, none at its default. */
function everyField() {
  const s = save.empty()
  s.stars = [3, 0, 2, 1]
  s.best = 40
  s.seen = 5
  s.own = ["coat-gold"]
  s.coat = "gold"
  s.book = { fish: "3" }
  s.friends = { otter: { w: 2, y: 4 } }
  s.today = { date: "2027-03-01", best: 2, streak: 4, days: 9 }
  s.kept = [{ level: 2, seed: 77 }]
  s.errands = ["seven"]
  s.errandsDone = 6
  return s
}

test("every kind of field comes through a load, and through a load after changes to others", () => {
  const theirs = everyField()
  assert.deepEqual(saveFaults(save, theirs), [])
  const mine = save.empty()
  assert.deepEqual(reconcile(save, save.empty(), mine, theirs), theirs)
  mine.best = 90
  mine.coat = "red"
  assert.deepEqual(reconcile(save, save.empty(), mine, theirs), { ...theirs, best: 90, coat: "red" }, "what was touched before the load is this visit's")
})

test("a newer save from another device: its choices where this one has made none, the better of each count", () => {
  const base = everyField()
  const mine = { ...everyField(), stars: [3, 3, 2, 1] }
  const theirs = { ...everyField(), coat: "blue", stars: [3, 0, 3, 1] }
  assert.deepEqual(reconcile(save, base, mine, theirs), { ...base, coat: "blue", stars: [3, 3, 3, 1] })
  assert.equal(reconcile(save, base, { ...mine, coat: "red" }, theirs).coat, "red")
})

/** `mine` and `theirs` as they are after each has changed what they had. */
function apart(change: { base?: (s: ReturnType<typeof everyField>) => void; here?: (s: ReturnType<typeof everyField>) => void; there?: (s: ReturnType<typeof everyField>) => void }) {
  const make = (...changes: (((s: ReturnType<typeof everyField>) => void) | undefined)[]) => {
    const s = everyField()
    for (const c of changes) c?.(s)
    return s
  }
  return (["mine", "theirs"] as const).map((side) => {
    const [mine, theirs] = side === "mine" ? [change.here, change.there] : [change.there, change.here]
    return reconcile(save, make(change.base), make(change.base, mine), make(change.base, theirs))
  }) as [ReturnType<typeof everyField>, ReturnType<typeof everyField>]
}

test("a game finished on either device does not come back; one begun or played on since does", () => {
  const two = (s: ReturnType<typeof everyField>) => {
    s.kept = [{ level: 2, seed: 77 }, { level: 5, seed: 1 }]
  }
  for (const s of apart({ base: two, here: (m) => { m.kept = [{ level: 5, seed: 1 }] }, there: (m) => { m.kept = [{ level: 7, seed: 3 }, ...m.kept] } })) assert.deepEqual(s.kept.map((k) => k.level).sort(), [5, 7])
  for (const s of apart({ base: two, here: (m) => { m.kept = [{ level: 5, seed: 1 }] }, there: (m) => { m.kept = [{ level: 2, seed: 99 }] } })) assert.deepEqual(s.kept, [{ level: 2, seed: 99 }])
  // The child's own last store was kept and its answer lost: the game was won, and it begins the same level again.
  for (const s of apart({ here: (m) => { m.kept = [] }, there: (m) => { m.kept = []; m.best = 41 } })) assert.deepEqual(s.kept, [])
})

test("what was spent stays spent, on whichever device, and what was struck off a list stays off", () => {
  const due = (s: ReturnType<typeof everyField>) => {
    s.best = 3
    s.own = ["a", "b"]
    s.seen = 7
  }
  for (const s of apart({ base: due, here: (m) => { m.best = 0; m.own = ["b", "c"]; m.seen = 6 }, there: (m) => { m.best = 4; m.own = ["a", "b", "d"]; m.seen = 15 } })) {
    assert.equal(s.best, 0)
    assert.deepEqual([...s.own].sort(), ["b", "c", "d"])
    assert.equal(s.seen, 14)
  }
  for (const s of apart({ base: due, here: (m) => { m.best = 9 }, there: (m) => { m.best = 12 } })) assert.equal(s.best, 12)
})

test("days in a row are one run when they meet, whichever device played which day", () => {
  const f = streak(3)
  const phone = { date: "2027-03-01", best: 3, streak: 9, days: 20 }
  const tablet = (date: string, run: number, days = 12) => ({ date, best: 1, streak: run, days })
  for (const [other, run, days] of [[tablet("2027-03-02", 1), 10, 21], [tablet("2027-03-04", 3), 12, 21], [tablet("2027-03-03", 1), 1, 21], [tablet("2027-03-02", 14, 40), 14, 40]] as const)
    for (const s of [f.merge(phone, other), f.merge(other, phone)]) assert.deepEqual([s.date, s.streak, s.days], [other.date, run, days])
  assert.deepEqual(f.merge(f.empty(), phone), phone)
})

const nested = defineSave({ version: 1, fields: { looks: record({ coat: choice("plain"), hat: choice("none") }), rivals: table(["owl", "vole"], record({ w: tally(), run: field<number>({ empty: () => 0, read: (v) => readInt(v, 9), merge: (mine) => mine }) })), songs: table(["a", "b"], choice("low")), lists: table(["a", "b"], keys()) } })
test("inside a record or a table each part is its own: no old choice, and no default, wins by standing beside a new one", () => {
  const base = nested.empty()
  base.rivals["owl"] = { w: 1, run: 2 }
  const copy = () => JSON.parse(JSON.stringify(base)) as typeof base
  const here = copy()
  here.looks.hat = "crown"
  here.rivals["owl"] = { w: 2, run: 2 }
  const there = copy()
  there.looks.coat = "gold"
  there.rivals["owl"] = { w: 1, run: 5 }
  there.rivals["vole"] = { w: 0, run: 3 }
  for (const [mine, theirs] of [[here, there], [there, here]] as const) {
    const s = reconcile(nested, base, mine, theirs)
    assert.deepEqual(s.looks, { coat: "gold", hat: "crown" })
    assert.deepEqual(s.rivals, { owl: { w: 2, run: 5 }, vole: { w: 0, run: 3 } })
  }
  assert.deepEqual(nested.merge(here, there).rivals["vole"], { w: 0, run: 3 }, "nor against a row never had")
})

test("a table of choices or of lists reads back whole; bits a newer build added do not cost the old ones; a full purse of skus is all kept", () => {
  const full = { v: 1, looks: { coat: "gold", hat: "crown" }, rivals: { owl: { w: 1, run: 2 } }, songs: { a: "high" }, lists: { b: ["x"] } }
  assert.deepEqual(saveFaults(nested, full), [])
  assert.deepEqual([flags(7).read(8), flags(7).read(13), flags().read(2 ** 30 + 1)], [0, 5, 2 ** 30 + 1])
  const many = Array.from({ length: 200 }, (_, i) => `sku-${i}`)
  assert.deepEqual(keys().read(many), many)
})

test("the test helper finds a merge that loses to the default, a reader that drops, and a field no one set", () => {
  const bad = defineSave({ version: 1, fields: { run: field<number>({ empty: () => 0, read: (v) => readInt(v, 9), merge: (a, b) => a - b }), shy: tally() } })
  // The load is whole all the same: a merge has no say in what only one of them has touched.
  assert.deepEqual(saveFaults(bad, { v: 1, run: 3, shy: 0 }), ["shy: the test leaves it at its default", "run: merged with itself: 3 became 0"])
  // A kind with a hand-written merge and no way to see the last save both had: what a stale store does to it.
  const old = { ...save, join: undefined } as unknown as typeof save
  const faults = saveFaults(old, everyField())
  for (const lost of ["coat: loaded into a new visit", "kept: set back here", "best: set back elsewhere"]) assert.ok(faults.some((f) => f.startsWith(lost)), `${lost}: ${faults.join("; ")}`)
  assert.match(saveFaults(bad, { v: 1, run: 30, shy: 1 })[0] ?? "", /run: read back: 30 became 9/)
})

test("a save too big for the host sheds what it can spare, and the one in hand is not touched", () => {
  const big = { best: 5, tapes: Array.from({ length: 10 }, () => "x".repeat(5000)) }
  const small = fitSave(big, (copy) => copy.tapes.pop() !== undefined)
  assert.ok(JSON.stringify(small).length <= 30_000)
  assert.equal(small.best, 5)
  assert.equal(big.tapes.length, 10)
  assert.equal(fitSave(small, () => assert.fail("nothing to shed")), small)
  const accents = { best: 5, tapes: Array.from({ length: 10 }, () => "é".repeat(2000)) }
  assert.ok(new TextEncoder().encode(JSON.stringify(fitSave(accents, (copy) => copy.tapes.pop() !== undefined))).length <= 30_000, "bytes, as the host counts")
})
