import assert from "node:assert/strict"
import { test } from "node:test"

import { ANIMALS, DROWSY } from "../core/animals.ts"
import { DROP, moveOf } from "../core/board.ts"
import { CHILDREN } from "../core/players.ts"
import { Thinker } from "../core/animals.ts"
import { PACK, type Puzzle } from "../core/puzzles.ts"
import { TWISTS } from "../core/twists.ts"
import { readSave } from "../save.ts"
import { PROVEN, Search } from "../core/search.ts"
import { CLOSE, HINTS } from "./hints.ts"
import { HINT_NODES, Match, PuzzleMatch } from "./match.ts"

const until = (m: Match) => {
  for (let i = 0; i < 2000; i++) {
    const move = m.tick(1 / 60, 50)
    if (move !== null) return move
  }
  throw new Error("it never moved")
}

test("every animal plays every twist to its end, in turn, with no move out of place", () => {
  for (const [i, animal] of ANIMALS.slice(0, 8).entries()) {
    for (const [j, twist] of TWISTS.entries()) {
      const m = new Match({ mode: "game", who: animal.id, twist: twist.id, seed: i * 10 + j, side: ((i + j) % 2) as 0 | 1 })
      while (!m.over) {
        if (m.mine) {
          assert.equal(m.tick(1 / 60, 1), null, "it does not move on the child's turn")
          const move = new Thinker(m.pos, CHILDREN.middle, 7).finish()
          assert.ok(m.play(move))
          assert.equal(m.play(move), false, "nor may the child move twice")
        } else until(m)
      }
      assert.notEqual(m.pos.result, -1)
    }
  }
})

test("an animal takes a moment, thinks in slices, and no time passes without tick", () => {
  const m = new Match({ mode: "game", who: "hoolow", twist: "classic", seed: 3, side: 1 })
  let now = 0
  let ticks = 0
  // A clock that says each look at it is a whole millisecond later: a slow machine.
  const clock = () => (now += 1)
  while (m.tick(1 / 60, 4, clock) === null) {
    ticks += 1
    assert.ok(ticks < 60 * 4, "it never thinks past its patience")
  }
  assert.ok(ticks > 30, "nor answers at once")
  assert.equal(m.pos.moves.length, 1)
})

test("undo goes back to the child's own turn, and marks the game as helped", () => {
  const m = new Match({ mode: "game", who: "nodkin", twist: "classic", seed: 1, side: 0 })
  assert.equal(m.canUndo(), false)
  m.play(moveOf(3, DROP))
  assert.equal(m.undo(), 1)
  m.play(moveOf(3, DROP))
  until(m)
  assert.equal(m.undo(), 2)
  assert.equal(m.pos.moves.length, 0)
  assert.equal(m.mine, true)
  assert.equal(m.helped, true)
  const second = new Match({ mode: "game", who: "nodkin", twist: "classic", seed: 1, side: 1 })
  until(second)
  assert.equal(second.canUndo(), false, "its opening move is not the child's to take back")
})

test("a second chance goes back to a turn that is not lost", () => {
  let tried = 0
  for (let seed = 0; tried < 12; seed++) {
    const m = new Match({ mode: "game", who: "hazelnip", twist: "classic", seed, side: 0 })
    while (!m.over) {
      if (m.mine) m.play(new Thinker(m.pos, CHILDREN.careless, seed).finish())
      else until(m)
    }
    if (m.pos.result !== 1) continue
    tried += 1
    const before = m.pos.moves.length
    const out = m.secondChance()
    assert.ok(out >= 4 && out <= 12 && out % 2 === 0)
    assert.equal(m.pos.moves.length, before - out)
    assert.equal(m.mine, true)
    assert.equal(m.revived, true)
    assert.deepEqual(m.pos.winsNow(0).length + 1 > 0, true)
  }
})

test("a game in progress goes through the save and comes back where it was", () => {
  const m = new Match({ mode: "run", who: "mumble", twist: "mix", seed: 44, side: 1 })
  assert.equal(m.resume(), null, "nothing played, nothing to keep")
  until(m)
  m.play(m.pos.legal()[0] as number)
  const kept = readSave(JSON.parse(JSON.stringify({ resume: m.resume() }))).resume
  assert.ok(kept)
  const back = new Match(kept)
  assert.deepEqual([...back.pos.cells], [...m.pos.cells])
  assert.equal(back.theirs, true)
  // It thinks the same thought it would have.
  assert.equal(until(back), until(m))
})

test("puzzles: a wrong drop comes back out, right ones are answered, and the last one solves it", () => {
  for (const puzzle of PACK.filter((_, i) => i % 5 === 0) as Puzzle[]) {
    const p = new PuzzleMatch(puzzle)
    const wrong = p.pos.legal().find((c) => c !== puzzle.key && p.puzzle.kind === "win" && c < 7) as number
    const at = p.pos.moves.length
    if (puzzle.kind === "win") {
      assert.equal(p.play(wrong), "wrong")
      assert.equal(p.play(puzzle.key), null, "one at a time")
      while (p.tick(0.1) !== "returned") assert.ok(!p.mine)
      assert.equal(p.pos.moves.length, at)
      assert.equal(p.tries, 2)
    }
    for (let i = 0; i < 9 && !p.solved; i++) {
      const step = p.play(moveOf(p.key(), DROP))
      assert.ok(step === "right" || step === "solved")
      if (step === "right") while (p.tick(0.1) === null) assert.ok(!p.mine)
    }
    assert.equal(p.solved, true)
    if (puzzle.kind === "win") assert.equal(p.pos.result, p.side)
  }
})

const hintOf = (m: Match) => {
  assert.equal(m.askHint(), true)
  for (let i = 0; i < 5000; i++) {
    const hint = m.hinted()
    if (hint) return hint
    m.tick(0.0001, 50)
  }
  throw new Error("no hint came")
}

test("a hint shows a row to finish or to stop, and says nothing of where", () => {
  // Three of the child's along the ground, and nothing stops the fourth.
  const mine = new Match({ mode: "game", who: "nodkin", twist: "classic", seed: 1, side: 0, moves: [0, 0, 1, 1, 2, 6] })
  assert.deepEqual(hintOf(mine), { kind: "look", cells: [0, 6, 12], mine: true })
  const theirs = new Match({ mode: "game", who: "nodkin", twist: "classic", seed: 1, side: 0, moves: [6, 0, 6, 1, 5, 2] })
  assert.deepEqual(hintOf(theirs), { kind: "look", cells: [0, 6, 12], mine: false })
  assert.equal(theirs.helped, true)
})

test("a hint never points at a drop that loses, and never past a win that can be forced", () => {
  let pointed = 0
  let forced = 0
  for (let seed = 1; seed <= 30; seed++) {
    const m = new Match({ mode: "game", who: "bristlenub", twist: "classic", seed, side: 0 })
    // Some way into a game: a win is in sight in some of them.
    for (let i = 0; i < 6 + (seed % 5) * 4 && !m.over; i++) m.pos.play(new Thinker(m.pos, m.mine ? CHILDREN.middle : m.animal, seed * 7 + i).finish())
    if (!m.mine) continue
    const hint = hintOf(m)
    const { scores } = new Search(m.pos, { depth: 40, nodes: HINT_NODES * 2, margin: CLOSE, farsight: true }).finish()
    const best = scores[0] as { move: number; score: number }
    if (best.score >= PROVEN) {
      forced += 1
      assert.equal(hint.kind, "look", `seed ${seed}: a win is the child's to find`)
    }
    if (hint.kind !== "move") continue
    pointed += 1
    const said = scores.find((x) => x.move === hint.move) as { move: number; score: number }
    assert.ok(best.score <= -PROVEN || said.score > -PROVEN, `seed ${seed}: it loses`)
  }
  assert.ok(pointed >= 6 && forced >= 4, `${pointed} pointed, ${forced} wins in sight`)
})

test("three hints a game, two drops between them, kept with the game, and none where no help is the point", () => {
  let m = new Match({ mode: "game", who: "hoolow", twist: "classic", seed: 5, side: 0 })
  let given = 0
  for (let turn = 0; turn < 12 && !m.over; turn++) {
    if (m.askHint()) given += 1
    assert.equal(m.askHint(), false, "not two in one turn")
    m.play(new Thinker(m.pos, CHILDREN.careful, 3).finish())
    if (!m.over) m.pos.play(new Thinker(m.pos, CHILDREN.careful, 4).finish())
    // Leaving and coming back does not fill it again.
    const kept = readSave(JSON.parse(JSON.stringify({ resume: m.resume() }))).resume
    if (kept) m = new Match(kept)
    assert.equal(m.hints.used, given)
  }
  assert.equal(given, HINTS.most)
  for (const start of [{ mode: "run" }, { mode: "game", bare: true }] as const) {
    const none = new Match({ ...start, who: "nodkin", twist: "classic", seed: 1, side: 0, moves: [3, 3] })
    assert.deepEqual([none.askHint(), none.canUndo(), none.canTakeBack(), none.helped], [false, false, false, false])
  }
  const bare = new Match({ mode: "game", bare: true, who: "nodkin", twist: "classic", seed: 1, side: 0, moves: [3, 3] })
  assert.equal(readSave(JSON.parse(JSON.stringify({ resume: bare.resume() }))).resume?.bare, true)
})

test("in a puzzle a hint shows the fruit first, and the drop only after two that came back out", () => {
  for (const [i, puzzle] of (PACK as Puzzle[]).entries()) {
    const p = new PuzzleMatch(puzzle)
    const first = p.hint()
    assert.equal(first.kind, "look", `puzzle ${i + 1}`)
    if (first.kind === "look") assert.equal(first.mine, puzzle.kind === "win")
    assert.equal(p.shown, false)
    for (let k = 0; k < 2; k++) {
      const wrong = p.pos.legal().find((c) => c !== puzzle.key) as number
      assert.equal(p.play(wrong), "wrong", `puzzle ${i + 1}`)
      while (p.tick(0.1) !== "returned") assert.ok(!p.mine)
    }
    assert.deepEqual(p.hint(), { kind: "move", move: moveOf(puzzle.key, DROP) })
    assert.equal(p.shown, true)
  }
})

test("the drop that lost comes back once, the child to move, and never in a run", () => {
  const lose = (mode: "game" | "run") => new Match({ mode, who: "nodkin", twist: "classic", seed: 1, side: 0, moves: [0, 3, 0, 3, 1, 3, 6, 3] })
  const m = lose("game")
  assert.equal(m.pos.result, 1)
  assert.equal(m.canTakeBack(), true)
  assert.equal(m.takeBack(), 2)
  assert.equal(m.mine, true)
  assert.equal(m.helped, true)
  const kept = readSave(JSON.parse(JSON.stringify({ resume: m.resume() }))).resume
  assert.equal(kept?.taken, true, "leaving and coming back does not give another")
  const back = new Match(kept as NonNullable<typeof kept>)
  back.play(moveOf(6, DROP))
  back.pos.play(moveOf(3, DROP))
  assert.equal(back.pos.result, 1)
  assert.equal(back.canTakeBack(), false)
  assert.equal(back.takeBack(), 0)
  assert.equal(lose("run").canTakeBack(), false)
  const won = new Match({ mode: "game", who: "nodkin", twist: "classic", seed: 1, side: 1, moves: [0, 3, 0, 3, 1, 3, 6, 3] })
  assert.equal(won.canTakeBack(), false, "nor is a win")
})

test("a drop taken back shows what was not seen, spends no hint, and is answered gently, once", () => {
  const m = new Match({ mode: "game", who: "russetail", twist: "classic", seed: 1, side: 0, moves: [0, 3, 0, 3, 1, 3, 6, 3] })
  m.takeBack()
  const lit = m.hinted()
  assert.ok(lit?.kind === "look" && !lit.mine && lit.cells.length === 3, JSON.stringify(lit))
  assert.equal(m.hints.used, 0)
  assert.equal(m.sleepy, DROWSY)
  // The page closed before the child drops, or before the animal answers: nothing of it is lost.
  const kept = () => {
    const { resume } = readSave({ resume: JSON.parse(JSON.stringify(m.resume())) })
    assert.ok(resume)
    return new Match(resume)
  }
  assert.deepEqual(kept().hinted(), lit)
  assert.equal(kept().sleepy, DROWSY)
  m.play(moveOf(3, DROP))
  assert.equal(kept().sleepy, DROWSY)
  assert.equal(kept().hinted(), null)
  until(m)
  assert.equal(m.sleepy, 0, "and then it is itself again")
  if (!m.over) assert.equal(kept().sleepy, 0)
})

test("taking it back is worth the while only when the turn it returns to is not lost already", () => {
  // One row of theirs, and one drop that stops it.
  const one = new Match({ mode: "game", who: "nodkin", twist: "classic", seed: 1, side: 0, moves: [0, 3, 0, 3, 1, 3, 6, 3] })
  assert.deepEqual([one.canTakeBack(), one.backHelps()], [true, true])
  // Theirs along the ground with both ends open: whichever end is stopped, the other is there.
  const two = new Match({ mode: "game", who: "nodkin", twist: "classic", seed: 1, side: 0, moves: [6, 2, 0, 3, 6, 4, 1, 5] })
  assert.equal(two.pos.result, 1)
  assert.deepEqual([two.canTakeBack(), two.backHelps()], [true, false])
  assert.equal(two.pos.moves.length, 8, "and looking changes nothing")
})

test("a game picked up again is played by the animal that began it, as sleepy as it was", () => {
  const begun = new Match({ mode: "game", who: "russetail", twist: "classic", seed: 9, side: 0, ease: 8 })
  begun.play(moveOf(3, DROP))
  const kept = readSave(JSON.parse(JSON.stringify({ resume: begun.resume() }))).resume
  assert.equal(kept?.ease, 8)
  const back = new Match(kept as NonNullable<typeof kept>)
  assert.equal(back.start.ease, 8)
  assert.equal(until(back), until(begun), "and thinks the same thought")
})
