import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { Rng } from "../../../../parts/rng/index.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { CHILDREN, choose } from "../core/children.ts"
import { fullSave } from "../full.ts"
import { SAVE, type SaveData } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { BASKET_EVERY, Seam, scoreOf, SECOND_WIND, sunsFor } from "./seam.ts"
import { ALL_LINES, doneLines, WORDS } from "./words.ts"
import { BEYOND, LEVELS, levelOf, placeOf, ROUND, RULE, UNDER } from "../core/levels.ts"
import { SKIES } from "./art.ts"

async function ready(options: FakeOptions = {}) {
  const fake = fakeArcade({ skus: WARDROBE.skus, ...options })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  /** So many swaps of a level, or all of it. */
  const swap = (n: number, seed: number, most = 999) => {
    const board = seam.open(n, seed)
    const rng = new Rng(seed)
    for (let i = 0; i < most && !board.over; i++) {
      const [a, b] = choose(board, CHILDREN.careful, rng)
      board.play(a, b)
      seam.keep(board, a, b)
    }
    return board
  }
  const win = (n: number) => {
    seam.beginRound()
    for (let seed = 1; ; seed++) {
      const board = swap(n, seed)
      if (board.won) return { board, ...seam.finish(board) }
      seam.drop(board)
    }
  }
  return { ...fake, seam, swap, win }
}
const full = fullSave()

test("everything a child has is there on the next visit", async () => {
  assert.deepEqual(saveFaults(SAVE, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade)), full)
})

test("a level put down is picked up as it was, swap for swap", async () => {
  const { seam, swap } = await ready()
  const board = swap(3, 41, 4)
  const again = seam.open(3, 999)
  assert.equal(again.seed, 41)
  assert.deepEqual(again.at, board.at)
  assert.deepEqual([again.used, again.given, again.freed], [board.used, board.given, board.freed])
  // Another level in between takes nothing from it.
  swap(0, 5, 2)
  assert.deepEqual(seam.open(3, 1).at, board.at)
})
test("a level left in a save that no longer fits is dealt anew", async () => {
  const { seam } = await ready()
  seam.save.left = [{ rule: RULE, n: 0, seed: 3, extra: 0, swaps: [0, 0, 0, 0, 0, 0] }]
  assert.equal(seam.open(0, 8).seed, 8)
  assert.deepEqual(seam.save.left, [])
})

test("a level finished is kept, reported and ended with its score, and no longer in the middle", async () => {
  const { seam, of, win } = await ready()
  const { suns, board } = win(0)
  assert.equal(seam.save.suns[0], suns)
  assert.deepEqual(of("report")[0]?.input, { name: "level-over", level: 1, suns })
  assert.deepEqual(of("round.end").map((c) => c.input), [scoreOf(board)])
  assert.deepEqual(seam.save.left, [])
  assert.ok(seam.save.news.includes("find:0"), "the first level finished brings the first find")
})
test("running out loses nothing, brings seeds, and makes the next easier; finishing takes one step back", async () => {
  const { seam, swap, win } = await ready()
  const board = swap(30, 2, 1)
  const plain = board.given
  board.given = board.used
  seam.runOut(board)
  assert.deepEqual([seam.save.lost, seam.save.seeds, seam.save.suns[30]], [1, 1, 0])
  assert.equal(seam.open(30, 5).given, plain + 2)
  for (let i = 0; i < 9; i++) seam.runOut(board)
  assert.equal(seam.open(30, 6).given, plain + 8, "and no further")
  const before = seam.save.lost
  win(0)
  assert.equal(seam.save.lost, before - 1)
})
test("a second wind goes on with the same board, and is there after the page closes under the answer", async () => {
  const { seam, swap, answers, stored } = await ready()
  // One who only follows hints, until a level runs out.
  let [board, seed] = [swap(41, 1, 0), 1]
  const play = () => {
    while (!board.over) {
      const [a, b] = board.hint()
      board.play(a, b)
      seam.keep(board, a, b)
    }
    return board.won
  }
  while (play()) {
    seam.drop(board)
    seed += 1
    board = seam.open(41, seed)
  }
  const { swaps } = seam.save.left[0] ?? { swaps: [] }
  seam.runOut(board)
  await seam.settled()
  answers.ask.push({ outcome: "incorrect", secondsAdded: 0 })
  assert.equal((await seam.secondWind(board, swaps))?.given, false)
  assert.equal(board.over, true)
  // A child takes longer than this between two problems.
  await new Promise((resolve) => setImmediate(resolve))
  answers.ask.push({ outcome: "correct", secondsAdded: 0 })
  assert.equal((await seam.secondWind(board, swaps))?.given, true)
  assert.equal(board.movesLeft, SECOND_WIND)
  await seam.settled()
  const kept = stored<SaveData>()?.left[0]
  assert.deepEqual([kept?.n, kept?.swaps], [41, swaps])
  const back = seam.open(41, 77)
  assert.deepEqual(back.at, board.at)
  assert.equal(back.movesLeft, SECOND_WIND)
})

test("a basket comes every few levels, over visits, and a right answer gives the next kite", async () => {
  const { seam, win } = await ready()
  for (let i = 0; i < BASKET_EVERY; i++) win(i)
  assert.equal(seam.onOffer, true)
  assert.ok((await seam.openBasket())?.given)
  assert.equal(seam.onOffer, false)
})
test("with every kite here a basket still brings something: seeds toward the next find", async () => {
  const { seam, win } = await ready()
  seam.save.gifts = WARDROBE.items.map((i) => `kite:${i.id}`)
  for (let i = 0; i < BASKET_EVERY; i++) win(i)
  const { seeds } = seam.save
  assert.equal((await seam.openBasket())?.given, "seeds")
  assert.equal(seam.save.seeds, seeds + 9)
})
test("a level that goes on with a second wind is one level, and no jelly is counted twice", async () => {
  const { seam, swap, of } = await ready()
  const board = swap(41, 3, 2)
  seam.beginRound()
  seam.runOut(board)
  board.given = 99
  const [a, b] = board.hint()
  board.play(a, b)
  seam.beginRound()
  seam.runOut(board)
  assert.deepEqual([seam.visit.levels, seam.visit.freed, seam.save.rounds], [1, board.freed, 1])
  assert.equal(of("round.end").length, 2)
})
test("with points and problems off the game is whole", async () => {
  const { seam, of, win } = await ready({ wallet: false, problems: false })
  for (let i = 0; i < 8; i++) win(i)
  assert.equal(of("problem.ask").length, 0)
  assert.ok(seam.rack.shop("kite").some((e) => e.item.earn && e.have), "a kite earned by play")
})

test("game.json sells exactly what the wardrobe does, and the theme is whole", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  assert.deepEqual(Object.keys((JSON.parse(read("game.json")) as { skus: object }).skus).sort(), [...WARDROBE.skus].sort())
  assert.deepEqual(missingTokens(read("src/style.css")), [])
})
test("the kites are a shelf and not a shop: nothing is sold, and the page names no number", () => {
  assert.deepEqual(WARDROBE.skus, [])
})
test("a dozen of what is often said, none twice, and no line names an amount or hurries", () => {
  for (const key of ["three", "four", "out"] as const) assert.ok(WORDS[key].length >= 12, key)
  assert.equal(new Set(ALL_LINES).size, ALL_LINES.length)
  for (const line of ALL_LINES) assert.doesNotMatch(line, /\d|minute|second[s ](?!wind)|hurry|quick|point|time/i, line)
})
test("a finished level is praised only for what it asked", () => {
  assert.ok(!doneLines(levelOf(0)).some((l) => /down|basket|morning|awake/i.test(l)))
  assert.ok(!doneLines(levelOf(3)).some((l) => /mist|sky|clear/i.test(l)))
})
test("a round's score is for thought: more suns score more, fewer swaps score more, and nothing left half done scores as much", async () => {
  const { swap } = await ready()
  const boards = Array.from({ length: 60 }, (_, i) => swap(8 + (i % 20), 300 + i))
  const half = Array.from({ length: 20 }, (_, i) => swap(8 + i, 400 + i, 2)).filter((b) => !b.won)
  const won = boards.filter((b) => b.won)
  for (const a of won) for (const b of won) if (sunsFor(a) > sunsFor(b)) assert.ok(scoreOf(a) > scoreOf(b))
  assert.ok(Math.max(...half.map(scoreOf)) < Math.min(...won.map(scoreOf)))
})
test("swaps added after a loss make finishing easier, and no sun", async () => {
  const { seam, swap } = await ready()
  const plain = swap(20, 9)
  seam.save.lost = 4
  const eased = swap(20, 9)
  assert.equal(eased.given, plain.given + 8)
  assert.equal(sunsFor(eased), sunsFor(plain))
})
test("no line is said of a kite, of mist or of dusk that did not happen: under High Kites nothing comes down", () => {
  for (let n = 0; n < LEVELS + ROUND; n++) {
    const level = levelOf(n)
    const lines = doneLines(level)
    const says = (words: RegExp) => lines.some((l) => words.test(l))
    assert.equal(says(/\bdown\b|grass/i), level.kites.length > 0 && !level.floats, `level ${n + 1}`)
    assert.equal(says(/away!|the sky|fly!$/i) && !says(/they fly/i), level.kites.length > 0 && level.floats && level.clocks.length === 0, `level ${n + 1}`)
    assert.equal(says(/\bmist\b/i), level.mist.some((m) => m > 0) && !level.creeps, `level ${n + 1}`)
    assert.equal(says(/dusk/i), level.creeps, `level ${n + 1}`)
  }
})
test("the picture that announces a sky is of the place the child then gets, and no two places look alike", () => {
  const places = [...Array.from({ length: 10 }, (_, p) => p * 8), ...BEYOND.map((_, k) => LEVELS + k * UNDER)].map(placeOf)
  assert.deepEqual(places, SKIES.map((_, i) => i))
  for (const key of ["top", "near", "plot", "hedge"] as const) assert.equal(new Set(SKIES.map((s) => s[key])).size, SKIES.length, key)
})
