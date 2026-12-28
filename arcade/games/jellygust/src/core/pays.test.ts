// What the game rewards, played by the children every game is tried with
// (arcade/parts/children): one who taps, one who holds a key, one who sweeps,
// one who takes every hint, and two who think.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { sunsFor } from "../game/seam.ts"
import { Board, type Swap } from "./board.ts"
import { CHILDREN, type ChildName, choose, HANDS, playHand, playLevel } from "./children.ts"
import { LEAST, LEAST_BEYOND } from "./least.ts"
import { BEYOND, EACH, LEVELS, levelOf, PLACES, ROUND, UNDER } from "./levels.ts"

/** One of `many` levels from `first`, a new deal for each seed. */
const from = (first: number, many: number) => (seed: number): Play<Swap> => {
  const board = new Board(levelOf(first + (seed % many)), seed)
  return {
    moves: () => (board.over ? [] : board.moves()),
    play: (s) => void board.play(...s),
    outcome: () => ({ wins: Number(board.won), progress: Math.min(1, board.used / board.given), rewards: sunsFor(board) }),
    think: (rng) => choose(board, CHILDREN.careful, rng),
    hint: () => board.hint(),
  }
}

test("the first level is kind to a child who thinks half the time", () => {
  firstIsKind(playChildren({ name: "the first level", games: 100, start: from(0, 1), most: 200 }), { least: 0.9, measure: "wins" })
})
test("in the first garden, level by level, thinking does better than any hand with no thought in it", () => {
  for (let n = 0; n < EACH; n++) {
    const table = playChildren({ name: `level ${n + 1}`, games: 150, start: from(n, 1), most: 200 })
    thinkingPays(table, { by: 0.15, measure: "wins" })
    hintDoesNotPlay(table, { below: 0.5, measure: "wins" })
  }
})
test("in every garden and under every sky thinking pays, and whoever takes every hint finishes far less", () => {
  const places = [...PLACES.map(({ name }, i) => ({ name, first: i * EACH, many: EACH })), ...BEYOND.map(({ name }, i) => ({ name, first: LEVELS + i * UNDER, many: UNDER }))]
  for (const { name, first, many } of places) {
    const table = playChildren({ name, games: 110, start: from(first, many), most: 200 })
    thinkingPays(table, { by: 0.2, measure: "wins" })
    thinkingPays(table, { by: 0.6, measure: "rewards" })
    hintDoesNotPlay(table, { below: 0.4, measure: "wins" })
  }
})

/** How many in a hundred finish, on deals that the search for the levels never saw. */
const rate = (n: number, who: ChildName, games: number) => {
  let won = 0
  for (let s = 0; s < games; s++) won += Number(playLevel(n, 90_000 + s, CHILDREN[who]).won)
  return (won * 100) / games
}
test("level by level: a younger child finishes as often as ever, no thought at all hardly oftener, and thinking ahead far more", () => {
  const faults: string[] = []
  const gain: number[] = []
  for (let n = 0; n < LEVELS + ROUND; n++) {
    // Of so many levels chance alone puts a few far out in sixty games: one that looks bad is played five times as long, and judged by that.
    const sure = (who: ChildName, few: number, bad: (r: number) => boolean) => {
      const first = rate(n, who, few)
      return bad(first) ? rate(n, who, few * 5) : first
    }
    const least = LEAST[n] ?? LEAST_BEYOND
    // Where a younger child must finish often, any swap that matches will too: suns tell those apart, below.
    const most = Math.max(n < 3 ? 80 : 55, least + 6)
    const young = sure("young", 60, (r) => r < least + 5)
    const blind = sure("blind", 60, (r) => r > most - 5)
    let careless = rate(n, "careless", 40)
    const careful = sure("careful", 24, (r) => r < careless || r < blind + 25)
    if (careful < careless) careless = rate(n, "careless", 240)
    gain.push(careful - careless)
    if (young < least - 3 || blind > most || careful < blind + 15 || careful < careless) faults.push(`level ${n + 1}: blind ${blind}, young ${young} of ${least}, careless ${careless}, careful ${careful}`)
  }
  assert.deepEqual(faults, [])
  const mean = gain.reduce((a, b) => a + b, 0) / gain.length
  assert.ok(mean > 7, `thinking ahead is worth ${mean} in a hundred`)
})
test("suns reward care and starve nobody who tries: every band of levels, by every kind of child and every hand with no thought in it", () => {
  /** Of a hundred games of these levels, how many end with so many suns or more. */
  const suns = (from: number, to: number, least: number, play: (n: number, seed: number) => Board, games: number) => {
    let got = 0
    for (let n = from; n < to; n++) for (let s = 0; s < games; s++) got += Number(sunsFor(play(n, 80_000 + s)) >= least)
    return (got * 100) / ((to - from) * games)
  }
  const child = (who: ChildName) => (n: number, seed: number) => playLevel(n, seed, CHILDREN[who])
  const hand = (how: string) => (n: number, seed: number) => playHand(levelOf(n), seed, how)
  // The first card a child ever sees is a happy one.
  assert.ok(suns(0, 1, 3, child("careless"), 300) >= 74, "as it was before suns were ever measured")
  assert.ok(suns(0, 1, 2, child("young"), 300) >= 55)
  // On each of the first eight, one who is trying usually has two or three, and chance clearly less often.
  for (let n = 0; n < EACH; n++) {
    const [tries, luck] = [suns(n, n + 1, 2, child("careless"), 200), suns(n, n + 1, 2, hand("any"), 200)]
    assert.ok(tries >= 70 && luck <= tries - 15, `level ${n + 1}: ${tries}, and by chance ${luck}`)
  }
  const bands = [
    { name: "the first garden", from: 0, to: 8, games: 100, careful: 90, careless: 50, two: 75, luck: 33 },
    { name: "the next two", from: 8, to: 24, games: 50, careful: 75, careless: 30, two: 58, luck: 22 },
    { name: "the other gardens", from: 24, to: LEVELS, games: 24, careful: 60, careless: 25, two: 50, luck: 20 },
    { name: "the skies", from: LEVELS, to: LEVELS + ROUND, games: 10, careful: 60, careless: 25, two: 50, luck: 20 },
  ]
  for (const b of bands) {
    const got = {
      careful: suns(b.from, b.to, 3, child("careful"), Math.max(6, b.games / 4)),
      careless: suns(b.from, b.to, 3, child("careless"), b.games),
      two: suns(b.from, b.to, 2, child("careless"), b.games),
      ...Object.fromEntries(Object.keys(HANDS).map((how) => [how, suns(b.from, b.to, 3, hand(how), b.games)])),
    } as Record<string, number>
    const said = `${b.name}: ${JSON.stringify(got)}`
    for (const who of ["careful", "careless", "two"] as const) assert.ok((got[who] as number) >= b[who], `${who} in ${said}`)
    for (const how of Object.keys(HANDS)) assert.ok((got[how] as number) <= b.luck, `${how} in ${said}`)
  }
})
test("no level of the first sixteen asks a younger child for more than about two tries", () => {
  for (let n = 0; n < 16; n++) {
    let tries = 0
    for (let k = 0; k < 120; k++) for (let lost = 0; ; lost++) {
      tries += 1
      if (playLevel(n, 60_000 + k * 97 + lost, CHILDREN.young, Math.min(4, lost) * 2).won) break
    }
    assert.ok(tries / 120 <= 2.2, `level ${n + 1}: ${tries / 120}`)
  }
})
