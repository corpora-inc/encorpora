import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, ofMatch, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { Board } from "./board.ts"
import { childMove, FLIES, levelFor, NINE_PACE, playGame, PondGame, PONDS, rulesFor, toadPlays } from "./ponds.ts"
import { adviser, CHILDREN, type ChildName, hintFor, lostAlready, mindOf, MOST_WITS, turnRules, witsOf } from "./toad.ts"

/** The share of games a child wins, and loses, half of them begun by each side. */
function share(pond: number, flies: number, child: ChildName, games = 80, ease = 0) {
  let won = 0
  let lost = 0
  for (let seed = 1; seed <= games; seed++) {
    const { over } = playGame(PondGame.open(pond, seed % 2 ? 1 : 2, flies, { seed: seed * 7919, ease }), CHILDREN[child]).match
    if (over === 0) won += 1
    if (over === 1) lost += 1
  }
  return { won: won / games, lost: lost / games }
}

test("a careless child beats the first toad more often than not; a full lantern is hard for a careful one", () => {
  assert.ok(share(0, 0, "careless").won > 0.6)
  assert.ok(share(0, FLIES, "careful").won < 0.6)
  assert.ok(share(5, FLIES, "careful").won < 0.6)
})

test("more care wins more, pressing pads without a thought wins least, and more fireflies make it harder, at every pond", () => {
  for (const [i, p] of PONDS.entries()) {
    const fresh = (["mindless", "careless", "middling", "careful"] as const).map((c) => share(i, 0, c, 200).won)
    for (let k = 1; k < fresh.length; k++) assert.ok((fresh[k - 1] as number) < (fresh[k] as number), `${p.id}: ${fresh.join()}`)
    assert.ok(share(i, FLIES, "middling", 60).won < (fresh[2] as number), p.id)
    assert.ok(share(i, FLIES, "careful", 60).won > 0.1, `${p.id} can be beaten`)
  }
})

test("one key held, pads pressed in order, or every hand followed: thinking beats them all, at every pond", () => {
  for (const [i, p] of PONDS.entries()) {
    const table = playChildren({
      name: p.name,
      games: 100,
      most: 120,
      start: (seed) => {
        const m = PondGame.open(i, seed % 2 ? 1 : 2, 0, { seed: seed * 7919, ease: 0 })
        // The hand as the page gives it: twice a game.
        let hands = 0
        return ofMatch(turnRules(rulesFor(i, m.seed), m.first), m.match, {
          think: (b, rng) => {
            const mind = mindOf(b, CHILDREN.careful, rng)
            mind.think(Number.POSITIVE_INFINITY)
            return mind.decide()
          },
          hint: (b) => {
            const cell = hands < 2 ? hintFor(b, false) : null
            if (cell !== null) hands += 1
            return cell
          },
        })
      },
    })
    thinkingPays(table, { by: 0.2, measure: "wins" })
    hintDoesNotPlay(table, { below: 0.2, measure: "wins" })
    if (i === 0) firstIsKind(table, { least: 0.7, measure: "wins" })
  }
})

test("a row is stopped as often whichever way it lies and whichever end it is begun from", () => {
  // Not Dollop: half asleep, it likes the first empty pad there is, whoever wants it.
  for (const [pond, ways] of [
    [1, [[0, 1, 2], [2, 1, 0], [3, 4, 5], [8, 7, 6], [0, 3, 6], [8, 5, 2], [0, 4, 8], [6, 4, 2]]],
    [3, [[0, 1, 2], [3, 2, 1], [4, 5, 6], [15, 14, 13], [0, 4, 8], [12, 8, 4], [0, 5, 10], [15, 10, 5]]],
  ] as const) {
    const shares = ways.map(([one, two, three]) => {
      let [sat, all] = [0, 0]
      for (let seed = 1; seed <= 600; seed++) {
        const m = PondGame.open(pond, 1, 0, { seed: seed * 7919, ease: 0 })
        if (!m.board.can(one)) continue
        m.match.play(one)
        toadPlays(m)
        if (!m.board.can(two) || !m.board.can(three) || m.board.fly === two || m.board.fly === three) continue
        m.match.play(two)
        if (m.board.turn !== 2 || m.board.winner !== 0) continue
        all += 1
        if (toadPlays(m) === three) sat += 1
      }
      return sat / all
    })
    assert.ok(Math.max(...shares) - Math.min(...shares) <= 0.1, `${PONDS[pond]?.id}: ${shares.map((x) => x.toFixed(2)).join()}`)
  }
})

test("a toad whose row was stopped loses its thread, and one whose row was left open goes for it", () => {
  const after = (moves: readonly number[]) => moves.reduce((b, m) => b.after(m), new Board({ size: 4, need: 3 }, 1))
  /** How often a toad so awake makes a row it could. */
  const takes = (b: Board, level: number) => {
    let n = 0
    for (let k = 0; k < 400; k++) if (b.finishes(mindOf(b, witsOf(level), new Rng(k)).decide(), 2)) n += 1
    return n / 400
  }
  // Its snails at 0 and 1 want 2. The child leaves it.
  const open = after([15, 0, 14, 1, 7])
  assert.deepEqual([open.open, open.startled], [true, 0])
  assert.ok(takes(open, 2.6) > 0.85, "its eyes did not lie")
  // The child stops that one, and the toad has another.
  const stopped = after([15, 0, 14, 1, 7, 5, 2])
  assert.deepEqual([stopped.startled, stopped.finishes(9, 2)], [1, true])
  assert.ok(takes(stopped, 2.6) < 0.1)
  assert.ok(takes(stopped, MOST_WITS) > 0.7, "a bright toad has its wits about it again at once")
})

test("Nine Ponds is over in two minutes at a child's pace", () => {
  let seconds = 0
  for (let seed = 1; seed <= 60; seed++) {
    const { match } = playGame(PondGame.open(6, seed % 2 ? 1 : 2, 0, { seed: seed * 7919, ease: 0 }), CHILDREN.middling)
    const mine = match.history.slice(0, -1).filter((b) => b.turn === 1).length
    // Four seconds to look and press; the toad's own pace, and its tongue out and back.
    seconds += mine * 4 + (match.moves.length - mine) * (NINE_PACE[0] + NINE_PACE[1] / 2 + 0.36)
  }
  assert.ok(seconds / 60 < 120, String(seconds / 60))
})

test("a toad who has won and won grows sleepy", () => {
  const hard = share(4, FLIES, "careless", 60)
  const eased = share(4, FLIES, "careless", 60, 5)
  assert.ok(eased.won > hard.won + 0.3, `${hard.won} to ${eased.won}`)
  assert.equal(levelFor(4, FLIES, 6), 0)
})

test("in the first games the toad never leaves a child with no way out while it has another move", () => {
  let turns = 0
  let stuck = 0
  for (const child of ["careless", "middling", "careful"] as const)
    for (let seed = 1; seed <= 120; seed++) {
      const m = PondGame.open(0, seed % 2 ? 1 : 2, 0, { seed, ease: 0 })
      while (m.match.over === null) {
        if (m.match.mine) {
          turns += 1
          if (lostAlready(m.board)) {
            stuck += 1
            const b = m.match.moves.slice(0, -1).reduce((x, c) => x.after(c), new Board({ size: 3, need: 3 }, seed, m.first))
            assert.ok(b.legal().every((c) => b.after(c).winner !== 0 || lostAlready(b.after(c))), `${child} ${seed}: ${m.match.moves.join()}`)
          }
          m.match.play(childMove(m, CHILDREN[child]))
        } else toadPlays(m)
      }
    }
  assert.ok(turns > 900)
  // Then it was the child's own last move that did it, and it is rare.
  assert.ok(stuck / turns < 0.02, `${stuck} of ${turns}`)
})

test("not thinking does not win: pads pressed at random lose to a toad half awake", () => {
  let won = 0
  for (let seed = 1; seed <= 150; seed++) {
    const rng = new Rng(seed)
    const m = PondGame.open(0, seed % 2 ? 1 : 2, 2, { seed, ease: 0 })
    while (m.match.over === null) {
      if (m.match.mine) m.match.play(rng.pick(m.board.legal()))
      else toadPlays(m)
    }
    if (m.match.over === 0) won += 1
  }
  assert.ok(won / 150 < 0.35, String(won / 150))
})

test("the hand shows a pad that does not lose, and not the best one where there is a choice", () => {
  let shown = 0
  let best = 0
  for (const [i, p] of PONDS.entries())
    for (let seed = 1; seed <= 25; seed++) {
      const rng = new Rng(seed)
      const m = PondGame.open(i, 1, 0, { seed, ease: 0 })
      let b = m.board
      while (b.winner === 0 && b.count < 14) {
        if (b.turn === 1) {
          const cell = hintFor(b, false)
          const win = b.legal().find((c) => b.finishes(c, 1))
          if (win !== undefined) assert.equal(cell, null, "a win is the child's to find")
          else if (cell !== null) {
            const next = b.after(cell)
            const loses = (x: Board) => x.turn === 2 && x.legal().some((c) => x.finishes(c, 2) && !p.rules.nine)
            if (loses(next)) assert.ok(b.legal().every((c) => loses(b.after(c))), `${p.id} ${seed}`)
            const mind = adviser(b)
            mind.think(Number.POSITIVE_INFINITY)
            if (b.threats(2).length === 0) {
              shown += 1
              if (mind.decide() === cell) best += 1
            }
          }
        }
        b = b.after(rng.pick(b.legal()))
      }
    }
  assert.ok(shown > 300 && best / shown < 0.25, `${best} of ${shown}`)
})

test("a child who only waits for the hand wins less than one who thinks", () => {
  let waits = 0
  for (let seed = 1; seed <= 120; seed++) {
    const rng = new Rng(seed)
    const m = PondGame.open(3, 1, 1, { seed: seed * 31, ease: 1 })
    let hints = 0
    while (m.match.over === null) {
      if (!m.match.mine) toadPlays(m)
      else {
        const cell = hints < 2 ? hintFor(m.board, false) : null
        if (cell !== null) hints += 1
        m.match.play(cell ?? rng.pick(m.board.legal()))
      }
    }
    if (m.match.over === 0) waits += 1
  }
  const thinks = share(3, 1, "middling", 120, 1).won
  assert.ok(waits / 120 < thinks - 0.1, `${waits / 120} and ${thinks}`)
})

test("each toad plays in its own way", () => {
  const quiet = { ...witsOf(0), see: 0, guard: 0, gentle: false }
  /** How often a toad playing where it likes picks such a pad. */
  const often = (pond: number, moves: readonly number[], is: (b: Board, c: number) => boolean, seed = 4) => {
    const p = PONDS[pond] as (typeof PONDS)[number]
    const b = moves.reduce((x, m) => x.after(m), new Board(p.rules, seed, moves.length % 2 === 0 ? 2 : 1))
    let n = 0
    for (let k = 0; k < 300; k++) if (is(b, mindOf(b, quiet, new Rng(k), p.manner).decide())) n += 1
    return n / 300
  }
  assert.ok(often(1, [4, 0], (b, c) => c === b.fly) > 0.45, "Skitter after the dragonfly")
  assert.ok(often(3, [], (_, c) => [5, 6, 9, 10].includes(c)) > 0.4, "Wallow in the middle")
  assert.ok(often(6, [40], (_, c) => c % 2 === 0 && c % 9 !== 4) > 0.6, "Ninepence in the corners")
})

test("the same game is answered the same way, and the brightest still overlooks something", () => {
  const moves = () => playGame(PondGame.open(4, 2, 3, { seed: 99, ease: 0 }), CHILDREN.middling).match.moves
  assert.deepEqual(moves(), moves())
  const wits = witsOf(MOST_WITS)
  assert.ok(wits.see < 1 && wits.guard < 1 && wits.plan < 1)
  let missed = 0
  const b = [0, 4, 1].reduce((x, m) => x.after(m), new Board({ size: 3, need: 3 }, 1))
  for (let seed = 0; seed < 400; seed++) {
    const mind = mindOf(b, { ...wits, plan: 0 }, new Rng(seed))
    if (mind.decide() !== 2) missed += 1
  }
  assert.ok(missed > 5 && missed < 60, String(missed))
})
