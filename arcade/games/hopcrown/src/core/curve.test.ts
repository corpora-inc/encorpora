// What a game rewards, against simulated children: easing really eases, for
// every rival; thinking beats tapping; the lamp does not play the game; and
// every bend of the river can be passed. `src/core/players.ts` has the children.

import assert from "node:assert/strict"
import { test } from "node:test"

import { hintDoesNotPlay, type Play, playChildren, thinkingPays, firstIsKind } from "../../../../parts/children/index.ts"
import { BOTS, type Bot, EASE_MOST, HEAVY, softened, stepsFor } from "./bots.ts"
import { checkHints, lampHelps } from "../../tools/hint-check.ts"
import { HINT_REST, hintFor, HINTS, HINTS_LOSING, hintReady, hintsLeft, Lamp, spendHint } from "./hints.ts"
import { type Kind, kindOf, KINDS } from "./kinds.ts"
import { Match } from "./match.ts"
import { botPlayer, childPlayer, playOut, series } from "./players.ts"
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

test("easing goes by steps: the further, the easier are the turtle and the otter", () => {
  for (const id of ["mossback", "tumble"]) {
    const bot = BOTS.find((b) => b.id === id) as Bot
    const won = [0, 3, 5, 6].map((step) => series(kind("classic").rules, childPlayer("eager"), botPlayer(bot, softened(bot, step)), 60, 5).won)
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
        if (!hintReady(match, ease > 0)) return null
        const shown = hintFor(match, rng).finish().shown
        if (!shown || (!shown.free && !spendHint(match, ease > 0))) return null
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
  hintDoesNotPlay(playChildren({ name: "Big Pond, Mossback, eased four steps", games: 12, start: game(kind("classic"), mossback, softened(mossback, 4)), most: 400 }), { below: 0.2, measure: "wins" })
})
const botGames = (bot: Bot) => (bot.nodes > 5000 ? 5 : 10)

test("thinking pays, against the first rivals as they are and the others as far as they ease", () => {
  for (const [id, ease] of [["dozer", 0], ["zizz", 0], ["nibble", EASE_MOST], ["mossback", EASE_MOST], ["tumble", EASE_MOST], ["duskwing", EASE_MOST]] as const) {
    const bot = BOTS.find((b) => b.id === id) as Bot
    thinkingPays(playChildren({ name: `Little Pond, ${bot.name}, eased ${ease}`, games: 100, start: game(kind("little"), bot, ease), most: 400 }), { by: 0.15, measure: "wins" })
  }
})

test("the first game is kind", () => {
  firstIsKind(playChildren({ name: "Little Pond, Dabble", games: 60, start: game(kind("little"), BOTS[0] as Bot, 0), most: 400 }), { least: 0.6, measure: "wins" })
})

test("on a turned pond the first games are won by a child who plays as everywhere else, and by whoever sees what it is about", () => {
  for (const id of ["topsy", "puddle"] as const) {
    for (const child of ["careless", "eager", "thinking"] as const) {
      const r = series(kind(id).rules, childPlayer(child), botPlayer(BOTS[0] as Bot, 0, 1), 40, 50)
      assert.ok(r.won >= 28, `${id}, ${child}: ${r.won} of 40`)
    }
    // And once the rival remembers, looking pays.
    const remembers = botPlayer(BOTS[1] as Bot)
    const thinks = series(kind(id).rules, childPlayer("thinking"), remembers, 20, 50).won
    const moves = series(kind(id).rules, childPlayer("eager"), remembers, 20, 50).won
    assert.ok(thinks > moves + 8, `${id}: ${thinks} and ${moves}`)
  }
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

test("a hint never leads into a loss another move avoids, nor gives a frog away, nor lets go of a win: on every pond, against a referee who looks further", () => {
  let checked = 0
  let drops = 0
  for (const k of KINDS) {
    // `node tools/hints.ts 110` does the same to thousands.
    const c = checkHints(k, k.rules.size === 6 ? 16 : 5, 21)
    assert.deepEqual([c.loses, c.away], [0, 0], `${k.id}: ${c.told.join("; ")}`)
    checked += c.pad
    drops += c.drops
  }
  assert.ok(checked > 50, `${checked} pads`)
  // A frog, by the count of a referee who sees more than twice as much, is a matter of opinion now and then: two in a hundred.
  assert.ok(drops <= checked * 0.02, `${drops} of ${checked}`)
})

test("the lamp helps: a child who takes every hint does no worse than the same child alone", () => {
  // `node tools/hints.ts --lamp` has the numbers, rival by rival, over more games.
  let alone = 0
  let lamp = 0
  for (const [id, ease] of [["nibble", 0], ["mossback", 3]] as const) {
    const bot = BOTS.find((b) => b.id === id) as Bot
    for (const child of ["eager", "thinking"] as const) {
      const r = lampHelps(kind("little"), bot, softened(bot, ease), child, 24)
      alone += r.alone
      lamp += r.lamp
      // So few games: chance alone moves one of these by fifteen or so.
      assert.ok(r.lamp >= r.alone - 15, `${child} v ${bot.name}, eased ${ease}: ${r.alone} alone, ${r.lamp} with the lamp`)
    }
  }
  assert.ok(lamp >= alone, `over all: ${Math.round(alone / 4)} alone, ${Math.round(lamp / 4)} with the lamp`)
})

test("the only move there is costs no hint, and where only one will do the pad is left to find", () => {
  const rng = new Rng(3)
  const lone = Match.from(kind("classic").rules, { b: ".................r...m..........", f: 1, m: [], h: 0, t: 0 }) as Match
  assert.equal(lone.moves().length, 1)
  assert.deepEqual([hintFor(lone, rng).finish().shown?.free, hintFor(lone, rng).finish().shown?.pad], [true, true])
  let frogs = 0
  for (const id of ["little", "puddle"]) frogs += checkHints(kind(id), 20, 5).frog
  assert.ok(frogs > 0)
})

test("easing goes by degrees for a child who thinks: no step brings more than thirty wins in a hundred", () => {
  for (const id of ["mossback", "tumble"]) {
    const bot = BOTS.find((b) => b.id === id) as Bot
    const won = [0, 1, 2, 3, 4, 5, 6].map((step) => (series(kind("classic").rules, childPlayer("thinking"), botPlayer(bot, softened(bot, step)), 60, 9).won / 60) * 100)
    // Sixty games: chance alone moves it by six or so.
    for (let i = 1; i < won.length; i++) assert.ok((won[i] as number) - (won[i - 1] as number) <= 36, `${id}: ${won.map(Math.round).join(" ")}`)
    assert.ok(won.filter((w) => w >= 15 && w <= 85).length >= 2, `${id}, a game that is a game: ${won.map(Math.round).join(" ")}`)
  }
})

/** So many losses in a row to one of the sharp ones, by so much: how far it has eased. */
const after = (bot: Bot, losses: number, by: number): number => softened(bot, Math.min(EASE_MOST + 1, losses * stepsFor(bot, by)) - 1)
test("a child who loses by a lot gets there sooner than by equal steps, whatever the count; who loses by a little goes slowly", () => {
  for (const bot of BOTS) {
    for (let losses = 1; losses <= 8; losses++) {
      const equal = Math.min(EASE_MOST, losses - 1)
      assert.ok(after(bot, losses, HEAVY) >= equal, `${bot.name}, ${losses}: ${after(bot, losses, HEAVY)}`)
      if (bot.depth <= 3) assert.equal(after(bot, losses, HEAVY), equal, bot.name)
    }
  }
  assert.ok(after(BOTS[4] as Bot, 3, HEAVY / 2) < 1)
})

test("what a loss is by tells the child who moves by eye from the one who looks ahead", () => {
  const by = (child: "eager" | "thinking") => {
    const rival = botPlayer(BOTS[4] as Bot)
    let lost = 0
    let heavy = 0
    for (let g = 0; g < 40; g++) {
      const m = playOut(kind("classic").rules, childPlayer(child), rival, g % 2 === 0 ? 1 : -1, 300 + g)
      if (m.over?.winner !== -1) continue
      lost += 1
      if ((m.lostBy ?? 0) >= HEAVY) heavy += 1
    }
    return heavy / lost
  }
  const [eager, thinking] = [by("eager"), by("thinking")]
  assert.ok(eager > 0.8 && thinking < 0.5, `${eager} ${thinking}`)
})

test("in a puzzle the lamp lights the frog first, and shows the pad once in the whole of it", () => {
  const lamp = new Lamp()
  assert.equal(lamp.ask(), "frog")
  lamp.moved()
  assert.equal(lamp.ask(), "frog")
  assert.equal(lamp.told, false)
  assert.equal(lamp.used, true, "a frog lit is help too")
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
