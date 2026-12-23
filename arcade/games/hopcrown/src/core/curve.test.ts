// What a game rewards, against simulated children: easing really eases, for
// every rival; thinking beats tapping; the lamp does not play the game; and
// every bend of the river can be passed. `src/core/players.ts` has the children.

import assert from "node:assert/strict"
import { test } from "node:test"

import { hintDoesNotPlay, type Play, playChildren, thinkingPays, firstIsKind } from "../../../../parts/children/index.ts"
import { BOTS, type Bot, EASE_MOST } from "./bots.ts"
import { hintSearch, HINT_REST, HINTS, HINTS_LOSING, hintReady, hintsLeft, Lamp, shownOf, spendHint } from "./hints.ts"
import { type Kind, kindOf } from "./kinds.ts"
import { Match } from "./match.ts"
import { botPlayer, childPlayer, series } from "./players.ts"
import { hashSeed, Rng } from "./rng.ts"
import type { Move } from "./rules.ts"
import { bendAt, bendEase, friendsAt } from "./upstream.ts"

const kind = (id: string) => kindOf(id) as Kind

test("every rival, eased as far as it goes, loses at least four in ten to a child of middling care", () => {
  for (const id of ["classic", "little"]) {
    for (const bot of BOTS) {
      const r = series(kind(id).rules, childPlayer("eager"), botPlayer(bot, EASE_MOST), 40, 11)
      assert.ok(r.won >= 16, `${id}, ${bot.name}: ${r.won} won of 40`)
    }
  }
})

test("easing goes by steps: each two make the turtle and the otter easier", () => {
  for (const id of ["mossback", "tumble"]) {
    const bot = BOTS.find((b) => b.id === id) as Bot
    const won = [0, 2, 4, 6].map((ease) => series(kind("classic").rules, childPlayer("eager"), botPlayer(bot, ease), 60, 5).won)
    for (let i = 1; i < won.length; i++) assert.ok((won[i] as number) > (won[i - 1] as number), `${id}: ${won.join(" ")}`)
  }
})

/** A game as the shared children play it. `losing`: the lamp has what a child who has been losing gets. */
function game(k: Kind, bot: Bot, ease: number): (seed: number) => Play<Move> {
  return (seed) => {
    const rng = new Rng(hashSeed(`${k.id} ${bot.id} ${seed}`))
    const match = new Match(k.rules, seed % 2 === 0 ? 1 : -1)
    const rival = botPlayer(bot, ease)
    const answer = () => {
      while (!match.over && match.turn === -1) match.play(rival(match, -1, rng))
    }
    answer()
    const think = childPlayer("thinking")
    return {
      moves: () => match.moves(),
      play: (m) => {
        const same = match.moves().find((x) => x.from === m.from && x.path.join() === m.path.join())
        match.play(same as Move)
        answer()
      },
      outcome: () => ({ wins: match.over?.winner === 1 ? 1 : match.over?.winner === 0 ? 0.5 : 0, progress: match.hopped(-1) / 12, rewards: 0 }),
      think: () => think(match, 1, rng),
      hint: () => {
        if (!spendHint(match, ease > 0)) return null
        const shown = shownOf(hintSearch(match).finish().roots, rng)
        if (!shown) return null
        // Only the frog is lit: the hand goes anywhere it can.
        return shown.pad ? shown.move : rng.pick(match.moves().filter((m) => m.from === shown.move.from))
      },
    }
  }
}

test("whoever takes every hint, and thinks of nothing, does not do better than a child who thinks: every rival, at full strength and eased", () => {
  for (const bot of BOTS) {
    const games = botGames(bot)
    for (const ease of [0, EASE_MOST]) {
      const table = playChildren({ name: `Little Pond, ${bot.name}, eased ${ease}`, games, start: game(kind("little"), bot, ease), most: 400 })
      hintDoesNotPlay(table, { below: 0, measure: "wins" })
    }
  }
  const mossback = BOTS[4] as Bot
  hintDoesNotPlay(playChildren({ name: "Big Pond, Mossback, eased two steps", games: 24, start: game(kind("classic"), mossback, 2), most: 400 }), { below: 0.2, measure: "wins" })
})
const botGames = (bot: Bot) => (bot.nodes > 5000 ? 6 : 24)

test("thinking pays, against the first rivals as they are and the others as far as they ease", () => {
  for (const [id, ease] of [["dozer", 0], ["zizz", 0], ["nibble", EASE_MOST], ["mossback", EASE_MOST], ["tumble", EASE_MOST], ["duskwing", EASE_MOST]] as const) {
    const bot = BOTS.find((b) => b.id === id) as Bot
    thinkingPays(playChildren({ name: `Little Pond, ${bot.name}, eased ${ease}`, games: 100, start: game(kind("little"), bot, ease), most: 400 }), { by: 0.15, measure: "wins" })
  }
})

test("the first game is kind", () => {
  firstIsKind(playChildren({ name: "Little Pond, Dabble", games: 60, start: game(kind("little"), BOTS[0] as Bot, 0), most: 400 }), { least: 0.6, measure: "wins" })
})

test("the lamp has so many in a game, rests between them, and the save remembers", () => {
  const match = new Match(kind("little").rules, 1)
  const rng = new Rng(4)
  let shown = 0
  while (!match.over) {
    if (match.turn === 1 && spendHint(match, false)) {
      shown += 1
      assert.equal(hintReady(match, false), false, "a rest first")
      const back = Match.from(match.rules, JSON.parse(JSON.stringify(match.toData()))) as Match
      assert.equal(hintReady(back, false), false, "leaving and coming back does not fill it")
      assert.equal(hintsLeft(back, false), HINTS - shown)
    }
    match.play(rng.pick(match.moves()))
  }
  assert.ok(shown <= HINTS && shown > 0)
  assert.ok(HINTS_LOSING > HINTS && HINT_REST >= 1)
})

test("a hint shows a move that is safe and not the best, or only the frog where no other move will do", () => {
  const move = (from: number): Move => ({ from, path: [from - 4], caps: [] })
  const roots = (...scores: number[]) => scores.map((score, i) => ({ move: move(20 + i), score, exact: true }))
  const rng = new Rng(1)
  assert.deepEqual(shownOf(roots(50, 30, -80), rng), { move: move(21), pad: true })
  assert.deepEqual(shownOf(roots(50, -80, -90), rng), { move: move(20), pad: false })
  assert.deepEqual(shownOf(roots(-300), rng), { move: move(20), pad: true })
  assert.equal(shownOf([], rng), null)
})

test("in a puzzle the lamp lights the frog first, and shows the pad once in the whole of it", () => {
  const lamp = new Lamp()
  assert.equal(lamp.ask(), "frog")
  lamp.moved()
  assert.equal(lamp.ask(), "frog")
  assert.equal(lamp.told, false)
  assert.equal(lamp.ask(), "pad")
  assert.equal(lamp.told, true)
  for (let i = 0; i < 6; i++) assert.equal(lamp.ask(i % 2 === 0), "frog")
})

test("a child of middling care passes any bend up to the tenth within six tries, nine times in ten", () => {
  for (let n = 1; n <= 10; n++) {
    let passed = 0
    const runs = 60
    for (let s = 1; s <= runs; s++) {
      for (let lost = 0; lost < 6; lost++) {
        const b = bendAt(s * 7919, n, friendsAt(lost))
        const match = new Match(b.rules, 1, b.start)
        const rng = new Rng(hashSeed(`${s} ${n} ${lost}`))
        const me = childPlayer("eager")
        const rival = botPlayer(b.bot, bendEase(lost))
        while (!match.over) match.play((match.turn === 1 ? me : rival)(match, match.turn, rng))
        if (match.over.winner !== -1) {
          passed += 1
          break
        }
      }
    }
    assert.ok(passed >= runs * 0.9, `bend ${n}: ${passed} of ${runs}`)
  }
})
