// The game itself, on a page with no browser: what a quick child, a held key,
// a double tap and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { fakeArcade, type FakeOptions } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import { deedsOf } from "../core/deeds.ts"
import type { Round } from "../core/round.ts"
import { DECK, isOwl, playable, POWER_LIST, WAYS } from "../core/rules.ts"
import { begunAt, fullSave } from "../full.ts"
import { SAVE, type SaveData } from "../save.ts"
import { startGame } from "./app.ts"
import { spotBox } from "./layout.ts"
import type { Table } from "./table.ts"

type Hook = { win: () => void; round: () => Round; table: Table; full: () => void; crowd: () => void }

/** Drawing goes nowhere, and is refused as a browser refuses it: a circle of less than nothing throws. */
function strictCanvas(): unknown {
  const finite = (name: string, args: readonly unknown[]) => {
    for (const a of args) if (typeof a === "number" && !Number.isFinite(a)) throw new TypeError(`${name}(${args.join(", ")}): not a number`)
  }
  const least = (name: string, ...radii: readonly unknown[]) => {
    for (const r of radii) if ((r as number) < 0) throw new RangeError(`IndexSizeError: ${name} was given the radius ${r}`)
  }
  const radii: Readonly<Record<string, (a: readonly unknown[]) => readonly unknown[]>> = { arc: (a) => [a[2]], arcTo: (a) => [a[4]], ellipse: (a) => [a[2], a[3]], createRadialGradient: (a) => [a[2], a[5]] }
  return new Proxy(() => {}, {
    get: (_, name) => name === "globalAlpha" ? 1 : (...args: unknown[]) => {
      finite(String(name), args)
      least(String(name), ...(radii[String(name)]?.(args) ?? []))
      return { width: 10, addColorStop: (at: number) => assert.ok(at >= 0 && at <= 1, `a color at ${at}`) }
    },
    set: (_, name, value) => {
      assert.doesNotMatch(String(value), /NaN|Infinity|undefined/, String(name))
      return true
    },
  })
}

function open(load?: Promise<LoadResult>, options: FakeOptions = {}) {
  const page = fakePage()
  const g = strictCanvas()
  FakeElement.prototype.getContext = () => g as null
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  // The page's clock goes with the frames, not with how quick this machine is.
  let now = 10_000
  Object.defineProperty(globalThis, "performance", { configurable: true, value: { now: () => now } })
  const fake = fakeArcade(options)
  const frames = (seconds: number, dt = 1 / 60) => {
    fake.frames(seconds, dt)
    now += seconds * 1000
  }
  if (load) fake.arcade.saves.load = () => load
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const hook = () => (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
  /** Past the lesson and every card that is new. */
  const start = async () => {
    await settle()
    page.one(".play")?.click()
    frames(3)
    return hook()
  }
  return { ...fake, frames, page, settle, start, title: () => page.one(".hud-title")?.textContent, hook }
}
/** Let the owls play until it is the child's turn, or it is over. */
function untilMine(frames: (s: number) => void, round: Round): void {
  for (let i = 0; i < 400 && !round.mine && round.over === null; i++) frames(0.1)
}

test("Play tapped before the save has come goes on with the child's own round, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const { page, of, settle, title, stored, hook } = open(new Promise((resolve) => (release = resolve)))
  page.one(".play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 0)
  const save = { ...SAVE.empty(), played: [7, 3, 1], won: [3, 1, 0], back: "moss" }
  release({ ok: true, save: { data: save as unknown as Json, revision: 3 } })
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.equal(title(), "The Jetty")
  assert.equal(hook().table.looks.back, "moss")
  assert.ok(!stored<SaveData>() || stored<SaveData>()?.back === "moss")
})

test("the last card down and time up a moment later: the win is kept", async () => {
  for (const wait of [0, 0.1, 0.4, 0.8, 1.6]) {
    const { page, of, settle, stored, emit, frames, start } = open()
    const hook = await start()
    hook.win()
    frames(wait)
    emit("time-up")
    await settle()
    assert.equal(stored<SaveData>()?.won[0], 1, `${wait} s`)
    assert.equal(of("round.end").length, 1)
    assert.ok(page.one(".end-card"))
  }
})

test("time up under the answer's card: the look is kept", async () => {
  const { page, settle, stored, emit, frames, start } = open()
  let hook = await start()
  for (let i = 0; i < 4; i++) {
    hook.win()
    frames(2)
    if (i < 3) {
      page.one(".primary")?.click()
      frames(3)
      hook = (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
    }
  }
  const offer = page.one(".offer")
  assert.ok(offer, "the nest is on the fourth card")
  offer.click()
  await settle()
  emit("time-up")
  await settle()
  assert.deepEqual(stored<SaveData>()?.gifts.length, 1)
})

test("time up in the middle: the round is there next time, card for card", async () => {
  const first = open()
  const hook = await first.start()
  const round = hook.round()
  const can = playable(round.state, 0).find((c) => !isOwl(c))
  if (hook.table.mustTake) hook.table.takeOne()
  else if (can === undefined) {
    // Only an eight fits.
    hook.table.picking = playable(round.state, 0)[0] as number
    hook.table.name(0)
  }
  else {
    hook.table.focus = [...(round.state.hands[0] as number[])].sort((a, b) => a - b).indexOf(can)
    hook.table.key("go")
  }
  assert.ok(round.moves.length > 0)
  first.emit("time-up")
  await first.settle()
  const kept = first.stored<SaveData>()
  assert.equal(kept?.going.length, 1)
  const second = open(Promise.resolve({ ok: true, save: { data: kept as unknown as Json, revision: 1 } }))
  await second.settle()
  assert.match(second.page.one(".play")?.textContent ?? "", /Go on/)
  second.page.one(".play")?.click()
  assert.deepEqual(second.hook().round().moves, round.moves)
})

test("when a round ends no card is left lying where it is not", async () => {
  for (let i = 0; i < 6; i++) {
    const { frames, start } = open()
    const hook = await start()
    hook.win()
    frames(1.2)
    const { hands, pile, open: lies } = hook.round().state
    const on = DECK.all.filter((c) => hook.table.shows(c))
    assert.ok(on.every((c) => (hands[0] as number[]).includes(c) || pile.slice(-4).includes(c) || lies.includes(c)), String(on))
  }
})

test("Enter held from the title starts one round, and lays nothing", async () => {
  const { page, of, settle, frames, hook } = open()
  await settle()
  const held = () => {
    for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  }
  page.press("Enter", { held: true })
  held()
  frames(2)
  held()
  assert.equal(hook().round().moves.length, 0)
  hook().win()
  frames(2)
  held()
  assert.ok(page.one(".round-card"), "the card is still up")
  assert.equal(of("round.begin").length, 1)
})

test("a tap lays a card that fits, a second tap of a double tap lays nothing, and one that does not fit stays", async () => {
  let tried = 0
  for (let i = 0; i < 12 && tried < 4; i++) {
    const { frames, start } = open()
    const { table, round } = await start()
    const at = () => {
      const hand = [...(round().state.hands[0] as number[])].sort((a, b) => a - b)
      return { hand, middle: (k: number) => { const b = table.at.hand.boxes[k] as { x: number; y: number; w: number; h: number }; return [b.x + Math.min(b.w, 44) / 2, b.y + b.h / 2] as const } }
    }
    const { hand, middle } = at()
    const can = new Set(playable(round().state, 0))
    const no = hand.findIndex((c) => !can.has(c))
    const yes = hand.findIndex((c) => can.has(c) && !isOwl(c))
    if (no < 0 || yes < 0) continue
    tried += 1
    const [stays, goes] = [middle(no), middle(yes)]
    table.press(...stays)
    table.release(stays[1], true, false)
    assert.equal(round().moves.length, 0)
    table.press(...goes)
    table.release(goes[1], true, false)
    assert.deepEqual(round().moves, [`c${hand[yes]}`])
    table.press(...goes)
    table.release(goes[1], true, false)
    assert.equal(round().moves.length, 1)
    frames(0.1)
  }
  assert.ok(tried > 0)
})

test("a card tapped a moment early is laid when the turn comes, and an eager child does not stop the owls", async () => {
  let laid = 0
  for (let i = 0; i < 40 && laid < 5; i++) {
    const { frames, start } = open()
    const { table, round } = await start()
    const s = round().state
    // One that goes now, and another that goes on it.
    const hand = [...(s.hands[0] as number[])].sort((a, b) => a - b)
    const first = playable(s, 0).find((c) => !isOwl(c))
    if (first === undefined) continue
    table.focus = hand.indexOf(first)
    table.key("go")
    frames(0.5)
    const early = [...(round().state.hands[0] as number[])].sort((a, b) => a - b)
    // Tapped five times a second for as long as the owl thinks, and it still gets to.
    for (let k = 0; k < 60 && !round().mine; k++) {
      const b = table.at.hand.boxes[0] as { x: number; y: number; w: number; h: number }
      table.press(b.x + 20, b.y + b.h / 2)
      table.release(b.y + b.h / 2, true, false)
      frames(0.2)
    }
    // The owl's own card lands first.
    frames(0.8)
    if (round().over !== null) continue
    const fitted = round().moves.includes(`c${early[0]}`)
    if (fitted) laid += 1
    else if (round().mine) assert.ok(!playable(round().state, 0).includes(early[0] as number) || table.picking !== null || isOwl(early[0] as number), "it fitted, and was not laid")
  }
  assert.ok(laid >= 5, String(laid))
})

test("what is new is shown until it is touched, then never again", async () => {
  const save = { ...SAVE.empty(), played: [4], won: [2], seen: 1 | (2 << (POWER_LIST.length + WAYS.indexOf("open"))) }
  const { page, settle, frames, hook, stored } = open(Promise.resolve({ ok: true, save: { data: save as unknown as Json, revision: 1 } }))
  await settle()
  page.one(".play")?.click()
  frames(20)
  assert.equal(hook().table.intro, "pairs")
  assert.equal(hook().round().moves.length, 0)
  hook().table.press(10, 10)
  frames(1)
  assert.equal(hook().table.intro, null)
  await settle()
  assert.ok(((stored<SaveData>()?.seen ?? 0) & (2 << (POWER_LIST.length + WAYS.indexOf("pairs")))) !== 0)
})

test("every new thing is drawn from its very first frame, moving or still, on any phone", async () => {
  for (const reducedMotion of [false, true])
    for (const [innerWidth, innerHeight] of [[390, 844], [320, 568], [568, 276]]) {
      const { frames, start } = open(undefined, { settings: { reducedMotion } })
      Object.assign(globalThis.window, { innerWidth, innerHeight })
      const { table } = await start()
      for (const what of [...POWER_LIST, ...WAYS]) {
        table.introduce(what)
        // The frame in which it is shown first has no time gone by at all.
        table.draw(strictCanvas() as CanvasRenderingContext2D)
        frames(3.2)
        assert.equal(table.intro, what)
      }
    }
  Object.assign(globalThis.window, { innerWidth: 390, innerHeight: 844 })
})

test("a place on the page goes on with the round half played there", async () => {
  const { page, frames, start, hook } = open()
  await start()
  const { round, table } = hook()
  if (table.mustTake) table.takeOne()
  else {
    table.key("go")
    if (table.picking !== null) table.name(0)
  }
  frames(0.5)
  const { moves } = round()
  assert.ok(moves.length > 0)
  const before = [...moves]
  page.one(".menu-btn")?.click()
  page.all("button").find((b) => b.textContent === "Home")?.click()
  page.one(".tile.places")?.click()
  assert.ok(page.one(".place-going"))
  page.one(".place")?.click()
  assert.deepEqual(hook().round().moves, before)
})

test("a drag up lays it, a drag that goes nowhere puts it back", async () => {
  for (let i = 0; i < 12; i++) {
    const { start } = open()
    const { table, round } = await start()
    const hand = [...(round().state.hands[0] as number[])].sort((a, b) => a - b)
    const k = hand.findIndex((c) => playable(round().state, 0).includes(c) && !isOwl(c))
    if (k < 0) continue
    const b = table.at.hand.boxes[k] as { x: number; y: number; w: number; h: number }
    const [x, y] = [b.x + 20, b.y + b.h / 2]
    table.press(x, y)
    table.move(x + 30, y + 10)
    table.release(y + 10, false, false)
    assert.equal(round().moves.length, 0)
    table.press(x, y)
    table.move(table.at.pile.x, table.at.pile.y)
    table.release(table.at.pile.y, false, false)
    assert.equal(round().moves.length, 1)
    return
  }
  assert.fail("no hand to try")
})

test("an eight asks for a suit; Escape or a tap beside puts it back; the keys choose one", async () => {
  for (let tries = 0; tries < 20; tries++) if (await namesOne()) return
  assert.fail("no eight came")
})
async function namesOne(): Promise<boolean> {
  const { page, frames, start } = open()
  const { table, round } = await start()
  // Until the child holds an eight on their own turn with cards to spare.
  for (let i = 0; i < 300; i++) {
    const s = round().state
    if (round().over !== null) break
    if (round().mine) {
      const hand = [...(s.hands[0] as number[])].sort((a, b) => a - b)
      const k = hand.findIndex(isOwl)
      if (k >= 0 && hand.length > 1) {
        const before = round().moves.length
        table.focus = k
        frames(0.5)
        page.press("Enter")
        assert.notEqual(table.picking, null)
        page.press("Escape")
        assert.equal(table.picking, null)
        assert.equal(round().moves.length, before)
        table.focus = k
        page.press("Enter")
        frames(0.5)
        table.press(table.at.table.x + 2, table.at.table.y - 30)
        assert.equal(table.picking, null)
        table.focus = k
        page.press("Enter")
        frames(0.5)
        page.press("ArrowRight")
        page.press("ArrowRight")
        page.press("Enter")
        assert.equal(round().moves[before], `c${hand[k]}>2`)
        assert.equal(round().state.suit, 2)
        return true
      }
      // Never the last but one: take what comes.
      round().play(playable(s, 0).length > 0 && hand.length > 3 ? `c${playable(s, 0)[0]}` : s.took ? `c${playable(s, 0)[0]}` : "take")
      table.show(round().state.happened)
    }
    untilMine(frames, round())
  }
  return false
}

test("nothing fits: the stock is the thing to touch, and it can be touched; when something fits it gives nothing", async () => {
  let took = false
  let kept = false
  for (let i = 0; i < 60 && !(took && kept); i++) {
    const { start } = open()
    const { table, round } = await start()
    const b = spotBox(table.at.stock)
    const must = playable(round().state, 0).length === 0
    assert.equal(table.mustTake, must)
    table.press(b.x + b.w / 2, b.y + b.h / 2)
    assert.equal(round().moves.length, must ? 1 : 0)
    if (must) took = true
    else kept = true
  }
  assert.ok(kept)
})

test("the eye shows three in a round and not every turn, lays nothing, remembers over a visit, and is never a dead button", async () => {
  const { page, frames, start, hook, settle, stored } = open()
  const { table, round } = await start()
  const eye = () => page.one(".hint-btn")?.click()
  eye()
  frames(0.1)
  assert.equal(round().hints, 1)
  assert.equal(round().moves.length, 0)
  frames(3)
  eye()
  assert.equal(round().hints, 1, "one more would be the next one running")
  for (let i = 0; i < 400 && round().over === null; i++) {
    if (round().mine) {
      eye()
      frames(0.2)
      table.key("go")
      if (table.picking !== null) table.name(0)
    }
    frames(0.5)
    assert.ok(round().hints <= 3)
  }
  assert.ok(round().over !== null || hook().round().hints > 0)
  await settle()
  const going = stored<SaveData>()?.going ?? []
  assert.ok(going.every((g) => g.match.hints <= 3))
})

test("Deal again from the menu: the menu goes, and the new round can be played by the keys alone to its end", async () => {
  const { page, of, frames, start } = open()
  await start()
  page.one(".menu-btn")?.click()
  page.all("button").find((b) => b.textContent === "Deal again")?.click()
  assert.equal(of("round.begin").length, 2)
  frames(2)
  const { round, table } = (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
  for (let i = 0; i < 3000 && round().over === null; i++) {
    page.press("Enter")
    frames(0.25)
  }
  assert.notEqual(round().over, null)
  frames(2)
  assert.ok(page.one(".round-card"))
  assert.equal(table.picking, null)
})

test("every page opens and closes, in both schemes, with a full save, and turning the frame harms nothing", async () => {
  const data = { ...SAVE.empty(), played: Array(12).fill(20), won: Array(12).fill(9), beat: Array(12).fill(9), seen: 0 }
  const { page, settle, frames, emit, state, hook } = open(Promise.resolve({ ok: true, save: { data: data as unknown as Json, revision: 1 } }), { settings: { scheme: "light" } })
  await settle()
  for (const name of ["places", "keeps", "looks"]) {
    page.one(`.tile.${name}`)?.click()
    assert.ok(page.one(".topbar"), name)
    if (name === "keeps") page.one(".nxt")?.click()
    if (name === "looks") page.all(".tab")[1]?.click()
    page.press("Escape")
    assert.ok(page.one(".play"))
  }
  page.one(".play")?.click()
  frames(12)
  hook().full()
  assert.equal(hook().round().state.hands[0]?.length, 12)
  Object.assign(globalThis.window, { innerWidth: 568, innerHeight: 276 })
  state.settings = { ...state.settings, scheme: "dark", reducedMotion: true }
  emit("settings")
  frames(3)
  assert.ok(hook().table.touch().every((b) => b.w >= 44 && b.h >= 44))
  assert.ok(DECK.all.length === 36)
})

test("left to play itself for twenty minutes, at every kind of table: no error, no standstill", async () => {
  const errors: unknown[] = []
  const { error } = console
  console.error = (...x: unknown[]) => errors.push(x)
  try {
    const data = { ...SAVE.empty(), played: Array(12).fill(3), won: Array(12).fill(3) }
    const { settle, frames, of } = open(undefined, { settings: { pilot: true } })
    await settle()
    frames(600, 1 / 20)
    const later = open(Promise.resolve({ ok: true, save: { data: data as unknown as Json, revision: 0 } }), { settings: { pilot: true } })
    await later.settle()
    later.frames(600, 1 / 20)
    assert.ok(of("round.end").length >= 5, String(of("round.end").length))
    assert.ok(later.of("round.end").length >= 5, String(later.of("round.end").length))
    assert.deepEqual(errors, [])
  } finally {
    console.error = error
  }
})

test("time up in a visit where no card was laid: the save is kept all the same", async () => {
  for (const save of [null, fullSave()]) {
    const { settle, stored, emit, frames, page } = open(save ? Promise.resolve({ ok: true, save: { data: save as unknown as Json, revision: 0 } }) : undefined)
    await settle()
    page.one(".play")?.click()
    frames(1)
    emit("time-up")
    await settle()
    assert.ok(stored<SaveData>())
    if (save) assert.deepEqual({ ...stored<SaveData>(), seen: 0 }, { ...save, seen: 0 })
  }
})

test("what the layout walk asks for is what it gets: the fullest card, its nest, and the fullest table", async () => {
  const save = { ...SAVE.empty(), played: [6, 4, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0], won: [3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], seen: 4095 }
  const { settle, page, frames, hook } = open(Promise.resolve({ ok: true, save: { data: save as unknown as Json, revision: 1 } }))
  await settle()
  hook().crowd()
  assert.equal(page.all(".found").length, 3)
  assert.equal(page.all(".seat").length, 4)
  assert.ok(page.one(".way"))
  page.one(".offer")?.click()
  await settle()
  assert.ok(page.one(".moment-card"))
  frames(2)
  assert.ok(page.one(".round-card"))
  assert.ok(!page.one(".offer"))
  const all = open(Promise.resolve({ ok: true, save: { data: { ...fullSave(), won: Array(12).fill(4), played: Array(12).fill(14), going: [begunAt(11)], seen: 4095 } as unknown as Json, revision: 1 } }))
  await all.settle()
  assert.match(all.page.one(".play")?.textContent ?? "", /Go on/)
  all.page.one(".play")?.click()
  all.frames(1)
  assert.equal(all.hook().table.intro, null)
  assert.equal(all.page.all(".power").length, POWER_LIST.length)
  all.hook().full()
  assert.equal(all.hook().round().state.hands[0]?.length, 12)
  all.hook().win()
  all.frames(2)
  assert.ok(all.page.one(".offer"), "a nest on the card")
})

test("a card tapped early that does not fit when the turn comes is answered: a shake, and nothing is laid", async () => {
  let shaken = 0
  for (let i = 0; i < 60 && shaken < 3; i++) {
    const { frames, start } = open()
    const { table, round } = await start()
    const first = playable(round().state, 0).find((c) => !isOwl(c))
    if (first === undefined) continue
    const sorted = () => [...(round().state.hands[0] as number[])].sort((a, b) => a - b)
    table.focus = sorted().indexOf(first)
    table.key("go")
    frames(0.5)
    if (round().mine || round().over !== null) continue
    const shakes: number[] = []
    const cards = (table as unknown as { cards: { shake: (card: number, by: number) => void } }).cards
    const shake = cards.shake.bind(cards)
    cards.shake = (card, by) => {
      shakes.push(card)
      shake(card, by)
    }
    table.focus = 0
    const early = sorted()[0] as number
    table.key("go")
    const before = round().moves.filter((m) => m.startsWith("c")).length
    for (let k = 0; k < 60 && !round().mine && round().over === null; k++) frames(0.1)
    if (!round().mine || playable(round().state, 0).includes(early)) continue
    frames(1.2)
    assert.ok(shakes.includes(early), "no answer")
    assert.ok(round().moves.filter((m) => m.startsWith("c")).length >= before && !round().moves.includes(`c${early}`))
    shaken += 1
  }
  assert.ok(shaken >= 3, String(shaken))
})

test("while an owl plays the hand lies lower than on the child's turn, and nothing in it is lifted", async () => {
  const { frames, start } = open()
  const { table, round } = await start()
  const cards = (table as unknown as { cards: { where: (card: number) => { y: number } | null } }).cards
  const [, , third] = round().state.hands[0] as number[]
  const heights = () => (round().state.hands[0] as number[]).map((c) => (cards.where(c)?.y ?? 0) - (table.at.hand.spots[[...(round().state.hands[0] as number[])].sort((a, b) => a - b).indexOf(c)]?.y ?? 0))
  assert.ok(third !== undefined && heights().some((y) => y < -5), "something is lifted")
  for (let i = 0; i < 40 && round().mine; i++) {
    if (table.mustTake) table.takeOne()
    else table.key("go")
    if (table.picking !== null) table.name(0)
    frames(0.45)
  }
  assert.ok(table.waiting)
  assert.ok(heights().every((y) => y > 3), String(heights()))
})

test("on every page something is painted again as time goes by; with reduced motion nothing is", async () => {
  for (const reducedMotion of [false, true]) {
    const { settle, page, frames } = open(Promise.resolve({ ok: true, save: { data: fullSave() as unknown as Json, revision: 1 } }), { settings: { reducedMotion } })
    await settle()
    for (const [name, picture] of [["places", ".place-art"], ["keeps", ".who-art"], ["looks", ".swatch-art"]] as const) {
      page.one(`.tile.${name}`)?.click()
      let painted = 0
      for (const el of page.all(picture)) {
        const canvas = el as unknown as { getContext: () => unknown }
        const g = canvas.getContext()
        canvas.getContext = () => {
          painted += 1
          return g
        }
      }
      frames(3)
      assert.equal(painted > 20, !reducedMotion, `${name}: ${painted}`)
      page.press("Escape")
    }
  }
})

test("a keepsake can be touched, and its owl is glad; one granted a wish is gold", async () => {
  const { settle, page, frames } = open(Promise.resolve({ ok: true, save: { data: fullSave() as unknown as Json, revision: 1 } }))
  await settle()
  page.one(".tile.keeps")?.click()
  assert.ok(page.all("button.gave").length > 0)
  assert.ok(page.all(".gave.gold").length > 0)
  page.one("button.gave")?.click()
  frames(1)
  assert.ok(page.one(".keepers"), "still on the page")
})

test("an owl who has given everything asks for something; given it, its keepsake turns to gold, and the thought with it", async () => {
  const save = { ...SAVE.empty(), played: Array(12).fill(20), won: Array(12).fill(4), beat: Array(12).fill(6), seen: 4095 }
  let golds = 0
  for (let i = 0; i < 80 && golds === 0; i++) {
    const { settle, page, frames, hook, stored } = open(Promise.resolve({ ok: true, save: { data: save as unknown as Json, revision: 0 } }))
    await settle()
    page.one(".play")?.click()
    frames(2)
    assert.ok(hook().table.wish)
    hook().win()
    frames(2.5)
    await settle()
    const gilt = (stored<SaveData>()?.gilt ?? []).reduce((a, b) => a + b, 0)
    assert.equal(hook().table.wishDone, gilt === 1)
    golds += gilt
  }
  assert.equal(golds, 1)
})

test("what the last card told is remembered to the next visit, and the next card tells something else where it can", async () => {
  let turned = 0
  for (let i = 0; i < 12; i++) {
    const first = open()
    ;(await first.start()).win()
    first.frames(2)
    await first.settle()
    const kept = first.stored<SaveData>() as SaveData
    assert.notEqual(kept.told, "nothing")
    const second = open(Promise.resolve({ ok: true, save: { data: kept as unknown as Json, revision: 0 } }))
    ;(await second.start()).win()
    second.frames(2)
    await second.settle()
    const others = deedsOf(second.hook().round()).filter((d) => d.is !== kept.told)
    if (others.length === 0) continue
    turned += 1
    assert.notEqual(second.stored<SaveData>()?.told, kept.told)
  }
  assert.ok(turned > 0)
})

test("the first time nothing goes, where to take one is shown, and only that once", async () => {
  for (let i = 0; i < 30; i++) {
    const { frames, start, hook } = open()
    const { table, round } = await start()
    assert.notEqual(table.intro, "open")
    for (let k = 0; k < 200 && round().over === null && table.intro === null; k++) {
      if (round().mine && !table.mustTake) {
        table.key("go")
        if (table.picking !== null) table.name(0)
      }
      frames(0.4)
    }
    if (table.intro === null) continue
    assert.equal(hook().table.intro, "open")
    assert.ok(table.mustTake)
    frames(1)
    table.press(10, 10)
    frames(2)
    assert.equal(table.intro, null)
    return
  }
  assert.fail("something always went")
})

test("after a loss the card is there within a second, and what the child did is on it", async () => {
  const { frames, page, start } = open()
  const { round } = await start()
  // The child only takes, or lays when made to: an owl gets out first, sooner or later.
  const r = round()
  for (let i = 0; i < 2000 && r.over === null; i++) {
    if (!r.mine) r.tick(9, 4)
    else {
      const s = r.state
      const can = playable(s, 0)
      r.play(can.length > 0 && s.took ? (isOwl(can[0] as number) ? `c${can[0]}>0` : `c${can[0]}`) : s.hands[0]?.length === 12 && can.length === 0 ? "rest" : s.took ? "rest" : (s.hands[0]?.length ?? 0) < 12 ? "take" : isOwl(can[0] as number) ? `c${can[0]}>0` : `c${can[0]}`)
    }
  }
  assert.notEqual(r.over, 0)
  ;(globalThis as unknown as { arcadeTest: { moved: () => void } }).arcadeTest.moved()
  frames(0.9)
  assert.ok(page.one(".round-card"))
  assert.equal(page.one(".primary")?.textContent, "Again")
})
