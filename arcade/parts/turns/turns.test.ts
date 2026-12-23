import assert from "node:assert/strict"
import { test } from "node:test"

import type { Rng } from "../rng/index.ts"
import { defineSave, reconcile, saveFaults, tally } from "../save/index.ts"
import { type Board, THREE } from "../search/games.ts"
import { afterMatch, EASE_MOST, easeOf, losses, Match, type MatchData, type Opponent, readMatch, type Side, type TurnRules } from "./index.ts"

/** Plays at random, after `slices` calls to think. */
const idler = (slices = 1, more: Partial<Opponent<Board, number>> = {}): Opponent<Board, number> => ({
  pace: [0.4, 0.3],
  patience: 3,
  mind: (s, { rng }: { rng: Rng }) => {
    const m = rng.pick(THREE.moves(s))
    let left = slices
    return { think: () => --left <= 0, decide: () => m, looking: () => m }
  },
  ...more,
})
const fresh = (opponent: Opponent<Board, number> | null = idler(), side: Side = 0, seed = 7) => new Match(THREE, opponent, { seed, side })
/** Time until the opponent moves, or `most` seconds. */
function reply(match: Match<Board, number>, most = 5) {
  let t = 0
  while (t < most) {
    t += 1 / 60
    const m = match.tick(1 / 60, 4)
    if (m !== null) return { m, t }
  }
  return null
}
const picked = (match: Match<Board, number>, opponent = idler()) => Match.from(THREE, opponent, readMatch<number>(JSON.parse(JSON.stringify(match.data()))) as MatchData<number>) as Match<Board, number>

test("a move is made only by whoever's turn it is, only where it can be, and a refused one changes nothing", () => {
  const match = fresh()
  assert.equal(match.play(4), true)
  assert.deepEqual([match.mine, match.theirs], [false, true])
  assert.equal(match.play(5), false, "not the child's turn")
  assert.ok(reply(match))
  const before = match.data()
  assert.equal(match.play(4), false, "taken")
  assert.equal(match.play(99), false)
  assert.deepEqual(match.data(), before)
})

test("the opponent takes its time, never the same twice, and moves once", () => {
  const times = [1, 2, 3, 4, 5, 6].map((seed) => {
    const match = fresh(idler(), 1, seed)
    const r = reply(match)
    assert.equal(match.tick(1, 4), null, "then it is the child's turn")
    return r?.t ?? 0
  })
  for (const t of times) assert.ok(t >= 0.4 && t <= 0.75, String(t))
  assert.ok(new Set(times.map((t) => t.toFixed(2))).size > 3)
})

test("a slow device does not leave the child waiting: after its patience it plays what it has", () => {
  const r = reply(fresh(idler(1e9), 1))
  assert.ok(r && Math.abs(r.t - 3) < 0.05, String(r?.t))
})

test("no time passes, no thought: a pause holds the opponent", () => {
  const match = fresh(idler(), 1)
  for (let i = 0; i < 500; i++) assert.equal(match.tick(0, 4), null)
})

test("an opponent that chooses what cannot be played is a mistake said at once", () => {
  const match = fresh({ ...idler(), mind: () => ({ think: () => true, decide: () => 42 }) }, 1)
  assert.throws(() => reply(match), /42/)
})

test("take back gives the child their last turn, with the answer; and before any move there is nothing to take", () => {
  const match = fresh(idler(), 1)
  assert.equal(match.canUndo, false)
  reply(match)
  assert.equal(match.canUndo, false, "the opponent's opening is not the child's to take")
  const before = match.state
  match.play(THREE.moves(match.state)[0] as number)
  assert.equal(match.undo(), 1, "while it is still thinking")
  assert.equal(match.state, before)
  const mine = THREE.moves(match.state)[0] as number
  match.play(mine)
  const first = reply(match)?.m
  assert.equal(match.undo(), 2)
  assert.deepEqual([match.state, match.mine, match.undone], [before, true, 2])
  match.play(mine)
  assert.equal(reply(match)?.m, first, "the same move meets the same answer: taking back does not fish for a mistake")
})

test("a lost game can give back the move that lost it", () => {
  // The child leaves a row open; the opponent takes the first free cell.
  const first: Opponent<Board, number> = { ...idler(), mind: (s) => ({ think: () => true, decide: () => THREE.moves(s)[0] as number }) }
  const match = new Match(THREE, first, { seed: 1, side: 0 })
  for (const m of [8, 7, 4]) {
    match.play(m)
    reply(match)
  }
  // 8, 0, 7, 1, 4, 2: the top row.
  assert.equal(match.over, 1)
  assert.equal(match.undo(), 2)
  assert.deepEqual([match.over, match.mine], [null, true])
})

test("put down at any moment and picked up, it goes on exactly as it would have", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const straight = fresh(idler(), (seed % 2) as Side, seed)
    let kept = fresh(idler(), (seed % 2) as Side, seed)
    while (straight.over === null) {
      if (straight.mine) {
        const m = THREE.moves(straight.state)[seed % THREE.moves(straight.state).length] as number
        straight.play(m)
        kept.play(m)
      } else {
        // Closed in the middle of the thought.
        kept.tick(0.1, 4)
        kept = picked(kept)
        assert.equal(reply(kept)?.m, reply(straight)?.m)
      }
      kept = picked(kept)
      assert.deepEqual(kept.data(), straight.data())
      assert.deepEqual(kept.state, straight.state)
    }
    assert.equal(kept.over, straight.over)
  }
})

test("a damaged match is refused, not played on", () => {
  for (const bad of [null, 3, {}, { moves: "4" }, { moves: [{}] }, { moves: [Number.NaN] }, { moves: new Array(500).fill(1) }]) assert.equal(readMatch(bad), null)
  for (const moves of [[4, 4], [77], [0, 3, 1, 4, 2, 5]]) assert.equal(Match.from(THREE, idler(), { seed: 1, side: 0, ease: 0, moves, undone: 0, hints: 0 }), null, String(moves))
})

/** Three in a row on a board with a stone on it, and either side may begin. */
const STONE: Record<string, number> = { mill: 4, pond: 0 }
const VARIED: typeof THREE = {
  ...THREE,
  start: (seed, about) => {
    const s = THREE.start(seed)
    return { ...s, turn: about?.begins ?? 0, cells: s.cells.map((c, i) => (i === STONE[about?.board ?? ""] ? 1 : c)) }
  },
}
test("who began and on which board are in the save, and it goes on there", () => {
  const match = new Match(VARIED, null, { seed: 3, side: 0, begins: 1, board: "mill" })
  assert.equal(match.play(4), false)
  match.play(8)
  const kept = readMatch<number>(JSON.parse(JSON.stringify(match.data())), 400, ["mill", "pond"])
  assert.deepEqual(kept, { seed: 3, side: 0, ease: 0, begins: 1, board: "mill", moves: [8], undone: 0, hints: 0 })
  const again = Match.from(VARIED, null, kept as MatchData<number>) as Match<Board, number>
  assert.deepEqual(again.state, match.state)
  assert.deepEqual(again.about, { begins: 1, board: "mill" })
  again.undo()
  assert.equal(again.state.turn, 1)
  assert.equal(readMatch({ ...kept, board: "moon" }, 400, ["mill", "pond"]), null, "a board there is none of")
  assert.equal(readMatch({ ...kept, board: undefined }, 400, ["mill"]), null)
  assert.deepEqual(readMatch({ ...kept, begins: 7, board: 9 }), { seed: 3, side: 0, ease: 0, moves: [8], undone: 0, hints: 0 })
})
test("a match of one board says nothing of it, and every position of it can be told afterwards", () => {
  const match = fresh(null)
  for (const m of [0, 4, 8]) match.play(m)
  assert.deepEqual(Object.keys(match.data()).sort(), ["ease", "hints", "moves", "seed", "side", "undone"])
  assert.equal(match.history.length, 4)
  assert.deepEqual([match.history[0], match.history.at(-1)], [THREE.start(7), match.state])
})

test("two children at one screen take turns, and take back one move at a time", () => {
  const match = fresh(null)
  assert.ok(match.play(0) && match.play(1) && match.play(2))
  assert.equal(match.tick(9, 4), null)
  assert.equal(match.undo(), 1)
  assert.deepEqual(match.moves, [0, 1])
})

test("a side may move twice running: whose turn it is is the rules' to say", () => {
  // Count to ten by one or two; a one goes again.
  type Count = { readonly n: number; readonly turn: Side }
  const again: TurnRules<Count, number> = {
    start: () => ({ n: 0, turn: 0 }),
    turn: (s) => s.turn,
    moves: () => [1, 2],
    play: (s, m) => ({ n: s.n + m, turn: m === 1 ? s.turn : s.turn === 0 ? 1 : 0 }),
    over: (s) => (s.n >= 10 ? s.turn : null),
  }
  let n = 0
  const match = new Match(again, { pace: [0, 0], patience: 1, mind: () => ({ think: () => true, decide: () => (n++ % 2 === 0 ? 1 : 2) }) }, { seed: 1, side: 0 })
  match.play(1)
  assert.equal(match.mine, true)
  match.play(2)
  assert.deepEqual([match.tick(1, 1), match.tick(1, 1), match.tick(1, 1)], [1, 2, null])
  assert.equal(match.undo(), 3, "back past both of theirs")
})

test("a hint is found over frames, told once, counted, and let go by any move", () => {
  const match = fresh()
  const adviser = () => {
    let left = 5
    return { think: (ms: number) => (ms > 0 ? --left <= 0 : left <= 0), decide: () => 4 }
  }
  match.askHint(adviser)
  assert.equal(match.hinted(), null)
  for (let i = 0; i < 5; i++) match.tick(1 / 60, 4)
  assert.equal(match.hinted(), 4)
  assert.deepEqual([match.hinted(), match.hints, match.hinting], [null, 1, false])
  match.askHint(adviser)
  match.play(0)
  assert.equal(match.hinting, false)
})

// ─── Easing ──────────────────────────────────────────────────────────────────

const save = defineSave({ version: 1, fields: { lost: losses(["owl", "vole"]), wins: tally() } })

test("an opponent eases from the second loss, a step at a time, and a win takes back one step", () => {
  const lost: Record<string, number> = {}
  const steps = ["lost", "lost", "lost", "draw", "won", "lost"].map((r) => {
    afterMatch(lost, "owl", r as "won" | "lost" | "draw")
    return easeOf(lost, "owl")
  })
  assert.deepEqual(steps, [0, 1, 2, 2, 1, 2])
  assert.equal(easeOf(lost, "vole"), 0, "only the one who keeps winning")
  for (let i = 0; i < 20; i++) afterMatch(lost, "owl", "lost")
  assert.equal(easeOf(lost, "owl"), EASE_MOST)
  afterMatch(lost, "vole", "won")
  assert.equal(easeOf(lost, "vole"), 0)
})

test("it is still easing tomorrow, and after another device has played", () => {
  const today = save.empty()
  for (let i = 0; i < 4; i++) afterMatch(today.lost, "owl", "lost")
  today.wins = 1
  assert.deepEqual(saveFaults(save, today), [])
  const tomorrow = reconcile(save, save.empty(), save.empty(), save.read(JSON.parse(JSON.stringify(today))))
  assert.equal(easeOf(tomorrow.lost, "owl"), 3)
  const phone = save.empty()
  phone.lost = { vole: 3 }
  assert.deepEqual(save.merge(tomorrow, phone).lost, { vole: 3, owl: 4 })
  // Both changed since they last agreed: a loss to one here does not undo a win over another there.
  const base = { ...save.empty(), lost: { owl: 4, vole: 2 } }
  const joined = reconcile(save, base, { ...base, lost: { owl: 5, vole: 2 } }, { ...base, lost: { owl: 4, vole: 1 } })
  assert.deepEqual(joined.lost, { owl: 5, vole: 1 })
})
