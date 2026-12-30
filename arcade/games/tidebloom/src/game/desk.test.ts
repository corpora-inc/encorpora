// The pool on the table, stopped at every awkward moment: time up right after
// the winning move, a run left and come back to, yesterday's pool, undo after
// a splash, a hint tapped twice.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Board, PEARL, SLEEPER } from "../core/board.ts"
import { makeDaily } from "../core/daily.ts"
import { Game } from "../core/game.ts"
import { LEVELS, type LevelRef, shellsFor } from "../core/levels.ts"
import { carefulMove, carelessMove } from "../core/players.ts"
import { Rng } from "../core/rng.ts"
import { POOLS } from "../core/shapes.ts"
import { moves } from "../core/solver.ts"
import { dealsOf, replaySetup } from "../replay.ts"
import { emptySave, friendsFreed, readSave, recordWin, treasuresOf, WASHED_MOST } from "../save.ts"
import { Desk, FIND_AFTER } from "./desk.ts"
import { fullSave } from "../full.ts"
import { fakeArcade, ready } from "./fake.ts"
import { Seam } from "./seam.ts"

const level = (n: number) => LEVELS[n - 1] as LevelRef

async function table(options: Parameters<typeof ready>[0] = {}) {
  const fake = await ready(options)
  let seed = 100
  return { ...fake, desk: new Desk(fake.seam, () => ++seed) }
}
const move = (desk: Desk) => {
  const game = desk.game as Game
  const m = carefulMove(game)
  assert.ok(m)
  desk.settle(game.play(m[0], m[1], m[2]))
}
const playOut = (desk: Desk) => {
  while (desk.game && !desk.game.over) move(desk)
}
/** The host taken away and come back: a new visit on what was stored. */
const again = async (seam: Seam) => {
  await seam.settled()
  const fake = await ready()
  fake.seam.save = readSave(JSON.parse(JSON.stringify(seam.save)))
  return { ...fake, desk: new Desk(fake.seam, () => 7) }
}

test("time up on the very move that wins: the win, its shells and its round's score are kept", async () => {
  const { desk, seam, of, state } = await table()
  desk.playNext()
  playOut(desk)
  // No card yet, no animation run: the clock ends here.
  state.over = true
  desk.timeUp()
  assert.equal(seam.save.lv["0"]?.s, 3)
  assert.equal(seam.save.pools.level, null)
  assert.equal(seam.visit.won, 1)
  assert.deepEqual(of("round.end").map((c) => c.input), [3])
  assert.equal(of("round.begin").length, 1)
})

test("leaving in the moment after a win keeps the win, and there is nothing to undo", async () => {
  const { desk, seam, of } = await table()
  desk.playNext()
  playOut(desk)
  assert.equal(desk.undo(), false)
  desk.leave()
  assert.equal(seam.save.lv["0"]?.s, 3)
  assert.deepEqual(of("round.end").map((c) => c.input), [3])
})

test("time up after any move of any mode: play comes back to exactly that move", async () => {
  for (const mode of ["level", "endless", "daily"] as const) {
    for (const stop of [1, 2, 3, 5, 8]) {
      const { desk, seam, state } = await table()
      desk.daily = makeDaily("2027-02-03")
      if (mode === "level") desk.startLevel(level(8))
      else if (mode === "endless") desk.startEndless()
      else desk.startDaily()
      for (let i = 0; i < stop && !desk.game?.over; i++) move(desk)
      if (desk.game?.over === "won") continue
      const at = desk.game?.toData()
      state.over = true
      desk.timeUp()
      const back = await again(seam)
      // Play goes on with a level. A run or a day's pool from before waits behind its own button.
      if (mode === "level") back.desk.playNext()
      else {
        assert.equal(back.desk.next.kind, "level")
        if (mode === "endless") back.desk.startEndless()
        else back.desk.startDaily()
      }
      assert.equal(back.desk.current?.kind, mode)
      assert.deepEqual(back.desk.game?.toData(), at, `${mode}, ${stop} moves in`)
    }
  }
})

test("a run left for a menu waits: Endless carries it on, and a level played meanwhile takes nothing from it", async () => {
  const { desk, seam, of } = await table()
  desk.startEndless()
  for (let i = 0; i < 30 && !desk.game?.over; i++) move(desk)
  const score = desk.game?.score as number
  desk.leave()
  assert.equal(seam.save.best, score)
  desk.startLevel(level(1))
  playOut(desk)
  desk.leave()
  desk.startEndless()
  assert.equal(desk.game?.score, score)
  assert.deepEqual(of("round.end").map((c) => c.input), [score, 3])
  assert.equal(seam.save.runs, 0, "not finished, so not counted")
})

test("time up on the No room card: the host hears the points, the best is kept, and the card comes back", async () => {
  const { desk, seam, of, state } = await table({ problems: false })
  desk.startEndless()
  const rng = new Rng(3)
  while (!desk.game?.over) {
    const m = carelessMove(desk.game as Game, rng)
    assert.ok(m)
    desk.settle((desk.game as Game).play(m[0], m[1], m[2]))
  }
  const score = desk.game.score
  assert.ok(score > 0)
  state.over = true
  desk.timeUp()
  assert.deepEqual(of("round.end").map((c) => c.input), [score])
  assert.equal(seam.save.best, score)
  const back = await again(seam)
  back.desk.startEndless()
  assert.equal(back.desk.game?.over, "stuck")
  assert.equal(back.desk.game?.score, score)
  const done = back.desk.finish()
  assert.equal(done?.score, score)
  assert.equal(back.desk.finish(), done, "finished once")
  assert.equal(back.seam.save.runs, 1)
  assert.equal(back.seam.save.pools.endless, null)
})

test("a day's pool left unfinished opens on a later day, before today's has been found", async () => {
  const { desk, seam } = await table()
  desk.daily = makeDaily("2027-02-03")
  assert.equal(desk.startDaily(), true)
  move(desk)
  move(desk)
  const at = desk.game?.toData()
  desk.leave()
  const back = await again(seam)
  assert.equal(back.desk.daily, null)
  back.desk.startDaily()
  assert.equal(back.desk.current?.kind, "daily")
  assert.deepEqual(back.desk.game?.toData(), at)
  playOut(back.desk)
  assert.equal(back.seam.save.daily.date, "2027-02-03")
  assert.equal(back.seam.save.daily.days, 1)
  // One kept before the save held its seed is made again from its date.
  const old = await again(seam)
  const kept = old.seam.save.pools.daily
  assert.equal(kept?.mode, "daily")
  if (kept?.mode === "daily") {
    delete kept.seed
    delete kept.par
  }
  old.desk.startDaily()
  assert.deepEqual(old.desk.game?.toData(), at)
})

test("undo gives back what the move brought: no pearl or friend is won twice", async () => {
  const { desk, seam } = await table()
  desk.startEndless()
  const b = new Board(8, 8)
  for (let x = 0; x < 6; x++) b.setTile(x, 3, 1, 1)
  b.setUnder(0, 3, PEARL)
  b.setUnder(1, 3, PEARL)
  b.setUnder(2, 3, SLEEPER, 0)
  desk.game = new Game({ mode: "endless", board: b, goals: [], budget: null, pool: POOLS.easy, seed: 3 })
  const start = seam.save.pearls
  const seen: number[] = []
  for (let k = 0; k < 4; k++) {
    desk.game.tray = [1, 1, 1]
    desk.settle(desk.game.play(0, 6, 3))
    seen.push(seam.save.pearls)
    assert.equal(seam.save.cove[0], 1)
    if (k < 3) assert.equal(desk.undo(), true)
  }
  assert.deepEqual(seen, [start + 2, start + 2, start + 1, start], "the first undo in a pool is free, and each after it costs its pearl")
  assert.equal(seam.visit.friends, 1)
})

test("undone to its start, a pool leaves nothing behind in the save", async () => {
  const { desk, seam } = await table()
  desk.startLevel(level(8))
  move(desk)
  assert.ok(seam.save.pools.level)
  assert.equal(desk.undo(), true)
  assert.equal(seam.save.pools.level, null)
})

test("a hint is paid for once, and only when it shows", async () => {
  const { desk, seam } = await table()
  desk.startLevel(level(9))
  let showing = false
  const show = () => (showing = true)
  const pearls = seam.save.pearls
  assert.equal(desk.hint(showing, show), true)
  assert.equal(desk.hint(showing, show), false)
  assert.equal(seam.save.pearls, pearls - 1)
  assert.equal(desk.hint(false, () => false), false)
  assert.equal(seam.save.pearls, pearls - 1)
  desk.startLevel(level(1))
  assert.equal(desk.hint(false, show), true)
  assert.equal(seam.save.pearls, pearls - 1, "free in a teaching pool")
})

test("what a wave wakes joins the cove", async () => {
  const { desk, seam } = await table()
  desk.startEndless()
  const b = new Board(8, 8)
  for (let y = 2; y < 5; y++) for (let x = 0; x < 7; x++) b.setTile(x, y, 1, 1)
  b.setUnder(1, 3, SLEEPER, 4)
  desk.game = new Game({ mode: "endless", board: b, goals: [], budget: null, pool: POOLS.easy, seed: 3 })
  desk.game.over = "stuck"
  desk.wave()
  assert.equal(seam.save.cove[4], 1)
  assert.equal(desk.game.over, null)
})

test("treasures come to the cove by friends freed, and are told once", async () => {
  const { seam } = await table()
  const told = Array.from({ length: 60 }, () => seam.bank([0], 0)).flat()
  assert.equal(friendsFreed(seam.save), 60)
  assert.deepEqual(told.map((t) => t.key), ["castle", "mirror", "anchor", "lantern"])
})

test("a pool already won is dealt anew: two dozen first hands, each won by the careful player in the pool's line", async () => {
  for (const l of LEVELS) {
    if (l.data.teach) continue
    const hands = new Set<string>()
    const deals = dealsOf(l).length
    assert.ok(deals >= 24, `level ${l.number}`)
    for (let turn = 0; turn < deals; turn++) {
      const game = new Game(replaySetup(l, turn))
      hands.add(game.tray.join())
      while (!game.over) {
        const m = carefulMove(game)
        assert.ok(m)
        game.playAhead(m[0], m[1], m[2])
      }
      assert.equal(shellsFor(l, game.moves, game.tides), 3, `level ${l.number}, deal ${turn}`)
    }
    assert.equal(hands.size, deals)
  }
  const { desk, seam } = await table()
  recordWin(seam.save, 7, 2, 20)
  const seen = Array.from({ length: 24 }, () => {
    desk.startLevel(level(8), true)
    return desk.game?.tray.join()
  })
  assert.equal(new Set(seen).size, 24, "none again until all have been")
})

test("a pool only looked at takes no other's place", async () => {
  const { desk, seam } = await table()
  desk.startLevel(level(8))
  move(desk)
  const kept = seam.save.pools.level
  desk.leave()
  desk.startLevel(level(1))
  desk.leave()
  assert.deepEqual(seam.save.pools.level, kept)
  desk.playNext()
  assert.equal(desk.current?.kind === "level" && desk.current.level.number, 8)
  // Started again on purpose, what was there is let go.
  desk.restart()
  assert.equal(seam.save.pools.level, null)
})

test("levels left part way each wait on the map; Continue opens the last, and never a run from before", async () => {
  const { desk, seam } = await table()
  desk.startEndless()
  move(desk)
  const at = new Map<number, unknown>()
  for (const n of [6, 7, 8]) {
    desk.startLevel(level(n))
    move(desk)
    at.set(n, desk.game?.toData())
  }
  desk.leave()
  for (const n of [6, 8, 7]) {
    desk.startLevel(level(n))
    assert.deepEqual(desk.game?.toData(), at.get(n), `level ${n}`)
    desk.leave()
  }
  desk.startLevel(level(8))
  playOut(desk)
  desk.leave()
  assert.deepEqual([seam.save.pools.level, ...seam.save.aside].flatMap((r) => (r?.mode === "level" ? [r.level] : [])).sort(), [6, 7])
  desk.playNext()
  desk.startLevel(level(7))
  move(desk)
  desk.startLevel(level(1))
  playOut(desk)
  assert.ok(seam.save.pools.level, "winning one in a single move lets no other go")
  desk.playNext()
  assert.equal(desk.current?.kind, "level", "the run waits behind its own button")
})

test("starting again is the same pool from its start; an endless run is finished first", async () => {
  const { desk, seam } = await table()
  desk.startLevel(level(6))
  const first = desk.game?.toData()
  move(desk)
  desk.restart()
  assert.deepEqual(desk.game?.toData(), first)
  desk.startEndless()
  for (let i = 0; i < 12; i++) move(desk)
  const score = desk.game?.score
  desk.restart()
  assert.equal(seam.save.best, score)
  assert.equal(seam.save.runs, 1)
  assert.equal(desk.game?.score, 0)
})

test("a look earned by a pool is told on its card, once", async () => {
  const { desk } = await table()
  const told: string[][] = []
  for (let n = 1; n <= 3; n++) {
    desk.startLevel(level(n))
    playOut(desk)
    told.push((desk.win?.looks ?? []).map((item) => item.id))
  }
  assert.deepEqual(told, [[], ["sparkle"], ["fish"]], "six shells, then four friends")
})

test("a treasure undone is not told; one from a run started over is told with the next", async () => {
  const { desk, seam } = await table()
  seam.save.cove[1] = 9
  desk.startEndless()
  const row = () => {
    const b = new Board(8, 8)
    for (let x = 0; x < 6; x++) b.setTile(x, 3, 1, 1)
    b.setUnder(2, 3, SLEEPER, 0)
    const g = new Game({ mode: "endless", board: b, goals: [], budget: null, pool: POOLS.easy, seed: 3 })
    g.tray = [1, 1, 1]
    return g
  }
  desk.game = row()
  desk.settle(desk.game.play(0, 6, 3))
  assert.equal(desk.undo(), true)
  assert.deepEqual(desk.finish()?.treasures, [])
  desk.startEndless()
  desk.game = row()
  desk.settle(desk.game.play(0, 6, 3))
  desk.restart()
  assert.deepEqual(desk.finish()?.treasures.map((t) => t.key), ["castle"])
})

test("a best run put away and come back to is still a new best", async () => {
  const { desk, seam } = await table()
  desk.startEndless()
  for (let i = 0; i < 12; i++) move(desk)
  desk.leave()
  const back = await again(seam)
  back.desk.startEndless()
  assert.equal(back.desk.finish()?.best, true)
})

test("a best made by a run that was started over is told on the next card, with its own number", async () => {
  const { desk } = await table()
  desk.startEndless()
  for (let i = 0; i < 12; i++) move(desk)
  const score = desk.game?.score as number
  desk.restart()
  move(desk)
  const next = desk.finish()
  assert.deepEqual([next?.best, next?.earlier], [false, score])
})

test("a full save, loaded, carried on and timed out, is stored exactly as it was; so too when the child begins before it has come", async () => {
  const kept = fullSave()
  const fresh = JSON.parse(JSON.stringify(emptySave())) as Record<string, unknown>
  for (const [field, value] of Object.entries(kept)) if (field !== "v") assert.notDeepEqual(value, fresh[field], `${field} is away from a new child's`)
  for (const early of [false, true]) {
    const fake = fakeArcade()
    fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(kept)), revision: 3 } })
    const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
    const desk = new Desk(seam, () => 5)
    if (early) desk.playNext()
    await seam.load()
    if (!early) desk.playNext()
    fake.state.over = true
    desk.timeUp()
    await seam.settled()
    assert.deepEqual((fake.of("save.store").at(-1)?.input as { data: unknown } | undefined)?.data, kept, early ? "begun early" : "carried on")
  }
})

test("a new child's visit is stored when time is up, though no piece was placed", async () => {
  const { desk, seam, of, state } = await table()
  desk.playNext()
  state.over = true
  desk.timeUp()
  await seam.settled()
  assert.equal(of("save.store").length, 1)
})

test("more new things than a card has room for: the rest are on the next cards, each once, whatever ends the visit", async () => {
  const { desk, seam } = await table()
  // Two looks and two treasures in one pool, and what the third pool opens.
  recordWin(seam.save, 0, 3, 1)
  recordWin(seam.save, 1, 3, 1)
  recordWin(seam.save, 20, 3, 1)
  desk.recount()
  seam.save.cove[1] = 20
  desk.startLevel(level(3))
  for (let i = 0; i < 6; i++) seam.save.cove[i] = 10
  playOut(desk)
  seam.tell(["treasure:castle", "treasure:mirror"])
  const all = new Set(seam.save.untold)
  assert.ok(all.has("open") && all.size >= 4, [...all].join())
  const first = desk.news()
  assert.equal(first.length, 2)
  assert.equal(first[0]?.kind, "open")
  assert.equal(desk.news(), first, "drawn again, the card says the same")
  assert.equal(seam.save.untold.length, all.size - 2)
  // The visit ends; the next one's cards tell the rest.
  let { desk: later, seam: kept } = await again(seam)
  let told = 2
  for (let n = 4; kept.save.untold.length > 0 && n < 12; n++) {
    later.startLevel(level(n))
    const before = kept.save.untold.length
    playOut(later)
    const more = kept.save.untold.length - before
    told += later.news().length - Math.max(0, more)
    later.leave()
  }
  assert.ok(told >= all.size - 2)
  assert.equal(kept.save.untold.length, 0)
})

test("time up as the winning piece lands: what the pool opened is told on the next visit's card", async () => {
  const { desk, seam, state } = await table()
  for (let n = 1; n <= 3; n++) {
    desk.startLevel(level(n))
    playOut(desk)
    if (n < 3) desk.news()
  }
  state.over = true
  desk.timeUp()
  const next = await again(seam)
  assert.ok(next.seam.save.untold.includes("open"))
  next.desk.playNext()
  assert.equal(next.desk.current?.kind, "level", "a visit begins with the levels")
  playOut(next.desk)
  assert.equal(next.desk.news()[0]?.kind, "open")
  next.desk.playNext()
  assert.equal(next.desk.current?.kind, "endless", "and then Next goes there")
})

test("a run left unfinished never takes over Play: a new visit goes on with the pools, and the run waits on its tile", async () => {
  const { desk, seam } = await table()
  for (let i = 0; i < 9; i++) recordWin(seam.save, i, 2, 9)
  desk.startEndless()
  for (let i = 0; i < 6; i++) move(desk)
  const at = desk.game?.toData()
  desk.leave()
  assert.equal(desk.kept?.mode, "endless", "in the same visit it is what Continue opens")
  const back = await again(seam)
  assert.equal(back.desk.kept, null)
  back.desk.playNext()
  assert.equal(back.desk.current?.kind === "level" && back.desk.current.level.number, 10)
  back.desk.startEndless()
  assert.deepEqual(back.desk.game?.toData(), at)
})

test("a look earned in a run is told whatever ends it: left for the menu, time up, or a pool started again", async () => {
  for (const how of ["leave", "time up", "again"] as const) {
    const { desk, seam, state } = await table()
    for (let i = 0; i < 4; i++) recordWin(seam.save, i, 1, 9)
    if (how === "again") desk.startLevel(level(8))
    else desk.startEndless()
    // Friends freed on the way: a look by friends, a treasure by how many. In a run, a look by its points too.
    if (how === "again") for (let i = 0; i < 8; i++) desk.settle({ outcome: { ...(desk.game as Game).board.sweep(new Uint16Array(8)), freed: [{ x: 0, y: 0, who: i }, { x: 1, y: 0, who: i }] }, tide: [] })
    else {
      move(desk)
      ;(desk.game as Game).score = 1600
    }
    if (how === "leave") desk.leave()
    else if (how === "again") desk.restart()
    else {
      state.over = true
      desk.timeUp()
    }
    const want = how === "again" ? ["look:splash:fish", "look:pieces:moonstone", "treasure:castle"] : ["look:pieces:ember"]
    for (const word of want) assert.ok(seam.save.untold.includes(word), `${how}: ${word} waits (${seam.save.untold.join()})`)
    const back = await again(seam)
    back.desk.startLevel(level(1))
    playOut(back.desk)
    assert.ok(back.desk.news().some((n) => n.kind === "look"), `${how}: told on the next card`)
  }
})

test("what a card has shown is not told again with the next, though the run it came in was started over", async () => {
  const { desk, seam } = await table()
  for (let i = 0; i < 4; i++) recordWin(seam.save, i, 1, 9)
  desk.startEndless()
  move(desk)
  ;(desk.game as Game).score = 1600
  desk.restart()
  assert.deepEqual(seam.save.untold, ["look:pieces:ember"])
  desk.finish()
  assert.equal(desk.news().length, 1)
  desk.startEndless()
  move(desk)
  desk.finish()
  assert.deepEqual(desk.news(), [])
})

test("a visit that has brought nothing new gets a find from the tide: once, kept at once, and never when there was something", async () => {
  const { desk, seam } = await table()
  for (let i = 0; i < 14; i++) recordWin(seam.save, i, 1, 9)
  const visit = (d: Desk, moves: number, soon = () => {}) => {
    d.startLevel(level(15), true)
    const found = []
    for (let i = 0; i < moves; i++) {
      const nothing = { outcome: (d.game as Game).board.sweep(new Uint16Array(8)), tide: [] }
      d.settle(nothing)
      if (i === 3) soon()
      const f = d.find()
      if (f) found.push(f.key)
    }
    return found
  }
  assert.deepEqual(visit(desk, FIND_AFTER - 1), [])
  const next = await again(seam)
  assert.deepEqual(visit(next.desk, 40), ["castle"], "one, and one only")
  assert.equal(next.seam.save.washed, 1)
  const third = await again(next.seam)
  assert.deepEqual(treasuresOf(third.seam.save).map((t) => t.key), ["castle"], "kept")
  // Something new came by itself: a pool won.
  assert.deepEqual(visit(third.desk, 30, () => void recordWin(third.seam.save, 14, 1, 9)), [])
  // By visits only so many.
  third.seam.save.washed = WASHED_MOST
  const last = await again(third.seam)
  assert.deepEqual(visit(last.desk, 30), [])
})

test("a find on the piece that ends a pool is told on its card; and one is due though the save came late", async () => {
  const { desk, seam } = await table()
  for (let i = 0; i < 14; i++) recordWin(seam.save, i, 3, 5)
  // Won before, and dealt anew: winning it again is nothing new.
  desk.startLevel(level(3), true)
  const g = desk.game as Game
  const nothing = { outcome: g.board.sweep(new Uint16Array(g.board.h)), tide: [] }
  for (let i = 1; i < FIND_AFTER; i++) {
    desk.settle(nothing)
    assert.equal(desk.find(), null)
  }
  g.over = "won"
  desk.settle(nothing)
  assert.equal(desk.find()?.key, "castle")
  assert.ok(desk.news().some((n) => n.kind === "treasure" && n.treasure.key === "castle"))

  // Play began on an empty save; what then came with the save was had before.
  const late = await table()
  Object.defineProperty(late.seam, "isLoaded", { value: false, configurable: true })
  late.desk.startLevel(level(1), true)
  late.desk.settle(nothing)
  for (let i = 0; i < 14; i++) recordWin(late.seam.save, i, 1, 9)
  Object.defineProperty(late.seam, "isLoaded", { value: true, configurable: true })
  late.desk.recount()
  for (let i = 1; i < FIND_AFTER; i++) late.desk.settle(nothing)
  assert.equal(late.desk.find()?.key, "castle")
})

test("a child with no pearls can take back a slip, once in each pool", async () => {
  const { desk, seam } = await table()
  seam.save.pearls = 0
  desk.startLevel(level(4), true)
  const drop = () => {
    const [m] = moves(desk.game as Game)
    assert.ok(m)
    desk.settle((desk.game as Game).play(m[0], m[1], m[2]))
  }
  drop()
  assert.ok(desk.undoFree && desk.canUndo && desk.undo())
  assert.equal(seam.save.pearls, 0)
  drop()
  assert.equal(desk.canUndo, false, "the next one is a pearl")
  // Left and come back to, it is the same pool: no second one.
  desk.leave()
  desk.startLevel(level(4))
  assert.equal(desk.game?.moves, 1)
  drop()
  assert.ok(!desk.undoFree && !desk.canUndo)
  desk.startLevel(level(5), true)
  drop()
  assert.ok(desk.canUndo)
})
