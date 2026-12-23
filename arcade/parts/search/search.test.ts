// Held to the truth, worked out the slow way beside it.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng, stream } from "../rng/index.ts"
import { EASE_MOST, Match, type Result, type Side } from "../turns/index.ts"
import { type Board, FOUR, THREE } from "./games.ts"
import { advise, choose, eased, PROVEN, rival, Search, type SearchGame, type Skill, skillAt } from "./index.ts"

/** What a position comes to with nobody erring, for the side to move: 1, 0 or -1. No pruning, nothing shared with the search. */
function truth<S, M extends number | string>(game: SearchGame<S, M>) {
  const known = new Map<string | number, number>()
  const of = (s: S): number => {
    const over = game.over(s)
    const me = game.turn(s)
    if (over !== null) return over === "draw" ? 0 : over === me ? 1 : -1
    const key = game.key(s)
    const had = known.get(key)
    if (had !== undefined) return had
    let best = -1
    for (const m of game.moves(s)) {
      const next = game.play(s, m)
      best = Math.max(best, game.turn(next) === me ? of(next) : -of(next))
    }
    known.set(key, best + 0)
    return best + 0
  }
  return of
}
const sign = (score: number) => (score >= PROVEN ? 1 : score <= -PROVEN ? -1 : 0)
/** Every position of three in a row that can come up and is not over. */
function everyThree(): Board[] {
  const seen = new Map<string | number, Board>()
  const walk = (s: Board) => {
    if (THREE.over(s) !== null || seen.has(THREE.key(s))) return
    seen.set(THREE.key(s), s)
    for (const m of THREE.moves(s)) walk(THREE.play(s, m))
  }
  walk(THREE.start(0))
  return [...seen.values()]
}
/** Positions of four in a row with `n` played at random, not over. */
function lateFours(count: number, n: number): Board[] {
  const rng = new Rng(5)
  const out: Board[] = []
  while (out.length < count) {
    let s = FOUR.start(0)
    for (let i = 0; i < n && FOUR.over(s) === null; i++) s = FOUR.play(s, rng.pick(FOUR.moves(s)))
    if (FOUR.over(s) === null) out.push(s)
  }
  return out
}
const deep = { depth: 40, nodes: 1e6 }

test("three in a row: every move of every position is worth what the truth says", () => {
  const of = truth(THREE)
  for (const s of everyThree()) {
    const search = new Search(THREE, s, { ...deep, margin: Number.POSITIVE_INFINITY }).finish()
    // Proven early, or followed to the end: either way it is certain of the best.
    assert.equal(sign(search.scores[0]?.score ?? 0), of(s), String(THREE.key(s)))
    if (search.solved) for (const { move, score } of search.scores) assert.equal(sign(score), 0 - of(THREE.play(s, move)), `${THREE.key(s)} ${move}`)
  }
})

test("four in a row, half played: the best move is as good as the truth, with every move weighed or only the best", () => {
  const of = truth(FOUR)
  for (const s of lateFours(60, 9)) {
    for (const margin of [0, 5, Number.POSITIVE_INFINITY]) {
      const [first] = new Search(FOUR, s, { ...deep, margin }).finish().scores
      assert.equal(sign(first?.score ?? 0), of(s))
      assert.equal(0 - of(FOUR.play(s, first?.move as number)), of(s))
    }
  }
})

test("a win is taken the short way, and a loss put off as long as it can be", () => {
  const board = (text: string, turn: Side): Board => ({ cells: [...text].map((c) => (c === "-" ? null : (Number(c) as Side))), turn, won: null })
  assert.equal(new Search(THREE, board("00-11----", 0), { ...deep, margin: 0 }).finish().scores[0]?.move, 2)
  // Lost whatever is played, and one move makes the other side work for it.
  const lost = board("0-01-----", 1)
  const [first] = new Search(THREE, lost, { ...deep, margin: 0 }).finish().scores
  assert.equal(first?.move, 1)
})

/** Take one or two from a pile, the last wins; whoever takes one goes again, but not three times running. */
type Pile = { readonly left: number; readonly turn: Side; readonly run: number; readonly took: Side }
const PILE: SearchGame<Pile, number> = {
  start: (seed) => ({ left: seed, turn: 0, run: 0, took: 0 }),
  turn: (s) => s.turn,
  moves: (s) => (s.left >= 2 ? [1, 2] : [1]),
  play: (s, m) => {
    const again = m === 1 && s.run < 2
    return { left: s.left - m, turn: again ? s.turn : s.turn === 0 ? 1 : 0, run: again ? s.run + 1 : 0, took: s.turn }
  },
  over: (s) => (s.left <= 0 ? s.took : null),
  key: (s) => `${s.left} ${s.turn} ${s.run}`,
  judge: () => 0,
}
test("a side that moves twice running is followed on its own side", () => {
  const of = truth(PILE)
  const values = new Set<number>()
  for (let n = 1; n <= 16; n++) {
    const s = PILE.start(n)
    const [first] = new Search(PILE, s, { ...deep, margin: 0 }).finish().scores
    assert.equal(sign(first?.score ?? 0), of(s), String(n))
    values.add(of(s))
  }
  assert.ok(values.size > 1, "both a win and a loss among them")
})

test("a capture half done is followed to its end before it is judged", () => {
  // "a" looks good and is answered by a taking; "b" is plain.
  const tree: Record<string, { to: string[]; worth: number; hot?: true }> = { "": { to: ["a", "b"], worth: 0 }, a: { to: ["ax", "ay"], worth: 50, hot: true }, ax: { to: ["axz"], worth: -90 }, ay: { to: ["ayz"], worth: 50 }, b: { to: ["bz"], worth: 10 }, axz: { to: [], worth: 0 }, ayz: { to: [], worth: 0 }, bz: { to: [], worth: 0 } }
  const node = (s: string) => tree[s] as (typeof tree)[string]
  const game: SearchGame<string, string> = {
    start: () => "",
    turn: (s) => (s.length % 2) as Side,
    moves: (s) => node(s).to,
    play: (_, m) => m,
    over: (s) => (node(s).to.length === 0 ? "draw" : null),
    key: (s) => s,
    judge: (s, side) => (side === 0 ? node(s).worth : -node(s).worth),
  }
  const best = (g: typeof game) => new Search(g, "", { depth: 1, nodes: 100, margin: 0 }).finish().scores[0]?.move
  assert.equal(best(game), "a")
  assert.equal(best({ ...game, restless: (s) => node(s).hot === true }), "b")
})

// ─── A frame is never missed ─────────────────────────────────────────────────

test("thinking stops within a slice of its time, whatever a position costs, and comes to the same answer as at once", () => {
  let now = 0
  const slow: typeof FOUR = {
    ...FOUR,
    play: (s, m) => {
      now += 0.05
      return FOUR.play(s, m)
    },
  }
  const limits = { depth: 10, nodes: 20_000, margin: 8 }
  const search = new Search(slow, slow.start(0), limits)
  let frames = 0
  let longest = 0
  for (let done = false; !done; frames++) {
    const from = now
    done = search.think(4, () => now)
    longest = Math.max(longest, now - from)
  }
  assert.ok(frames > 20, String(frames))
  assert.ok(longest <= 4 + 24 * 0.05 + 1e-6, `${longest} ms`)
  const once = new Search(FOUR, FOUR.start(0), limits).finish()
  assert.deepEqual([search.scores, search.nodes, search.reached], [once.scores, once.nodes, once.reached])
})

test("the budget of positions is kept to, and even none at all looks at every move once", () => {
  const search = new Search(FOUR, FOUR.start(0), { depth: 40, nodes: 5000, margin: 0 }).finish()
  assert.ok(search.nodes <= 5000 && search.reached > 3)
  // A row of three to finish: seen with no budget.
  let s = FOUR.start(0)
  for (const m of [0, 0, 1, 1, 2, 2]) s = FOUR.play(s, m)
  assert.equal(new Search(FOUR, s, { depth: 9, nodes: 0, margin: 0 }).finish().scores[0]?.move, 3)
})

// ─── The dial ────────────────────────────────────────────────────────────────

const best = { depth: 7, nodes: 2500 }
const UNIT = 6
const at = (dial: number) => skillAt(dial, best, UNIT)

/** One game between two characters; who won. */
function game(a: Skill, b: Skill, seed: number): Result {
  let s = FOUR.start(0)
  for (let n = 0; ; n++) {
    const over = FOUR.over(s)
    if (over !== null) return over
    const skill = s.turn === 0 ? a : b
    const search = new Search(FOUR, s, { depth: skill.depth, nodes: skill.nodes, margin: skill.blur * 3 }).finish()
    s = FOUR.play(s, choose(search.scores, skill, stream(seed, `move ${n}`)))
  }
}
/** The share of the points `a` takes from `b`, each going first by turns. */
function share(a: Skill, b: Skill, games: number): number {
  let points = 0
  for (let i = 0; i < games; i++) {
    const r = i % 2 === 0 ? game(a, b, i) : game(b, a, i)
    points += r === "draw" ? 0.5 : r === (i % 2 === 0 ? 0 : 1) ? 1 : 0
  }
  return points / games
}

test("each step of the dial beats the one below", () => {
  const dials = [0, 0.35, 0.7, 1]
  for (let i = 1; i < dials.length; i++) {
    const won = share(at(dials[i] as number), at(dials[i - 1] as number), 60)
    assert.ok(won > 0.58, `${dials[i]} against ${dials[i - 1]}: ${won}`)
  }
})

test("at the bottom of the dial a child wins; eased, one who kept losing wins more", () => {
  const child: Skill = { depth: 2, nodes: 200, blur: 4, slip: 0.15 }
  assert.ok(share(child, at(0), 60) > 0.6)
  const hard = share(child, at(0.8), 60)
  const kinder = share(child, eased(at(0.8), EASE_MOST, UNIT), 60)
  assert.ok(kinder > hard + 0.15, `${hard} then ${kinder}`)
  assert.equal(eased(at(0.8), 0, UNIT).blur, at(0.8).blur)
})

test("mistakes come from the seed: some at the bottom, the same again for the same match, none at the top", () => {
  const { scores } = new Search(FOUR, FOUR.play(FOUR.play(FOUR.start(0), 2), 2), { depth: 5, nodes: 4000, margin: Number.POSITIVE_INFINITY }).finish()
  const picks = (skill: Skill, from: number) => Array.from({ length: 40 }, (_, i) => choose(scores, skill, new Rng(from + i)))
  assert.deepEqual(picks(at(0), 1), picks(at(0), 1))
  const top = scores.filter((x) => x.score === scores[0]?.score).map((x) => x.move)
  assert.ok(picks(at(0), 1).some((m) => !top.includes(m)))
  assert.ok(picks(at(1), 1).every((m) => top.includes(m)))
})

// ─── A hint ──────────────────────────────────────────────────────────────────

test("a hint never loses: three in a row, from either side, against everything there is to answer", () => {
  const cache = new Map<string | number, number>()
  const hint = (s: Board) => {
    const key = THREE.key(s)
    const had = cache.get(key)
    if (had !== undefined) return had
    const a = advise(THREE, s, deep)
    while (!a.think(1)) {
      // Thinking.
    }
    cache.set(key, a.decide())
    return a.decide()
  }
  let ends = 0
  const follow = (s: Board, child: Side) => {
    const over = THREE.over(s)
    if (over !== null) {
      ends += 1
      assert.ok(over === child || over === "draw", String(THREE.key(s)))
      return
    }
    for (const m of s.turn === child ? [hint(s)] : THREE.moves(s)) follow(THREE.play(s, m), child)
  }
  follow(THREE.start(0), 0)
  follow(THREE.start(0), 1)
  assert.ok(ends > 100, String(ends))
})

test("a hint never throws a game away, says no more of itself than is so, and never loses to the best there is", () => {
  const of = truth(FOUR)
  const said = new Set<string>()
  for (const s of lateFours(80, 8)) {
    const a = advise(FOUR, s, deep)
    while (!a.think(5)) {
      // Thinking.
    }
    const after = 0 - of(FOUR.play(s, a.decide()))
    assert.equal(after, of(s))
    if (a.sure() === "wins") assert.equal(after, 1)
    if (a.sure() === "holds") assert.equal(after, 0)
    said.add(a.sure())
  }
  assert.ok(said.has("wins") && said.has("holds") && said.has("best"))
  // From an empty board, too far to follow to the end: every move a hint, on a budget a child would wait for.
  for (let seed = 1; seed <= 12; seed++) {
    let s = FOUR.start(0)
    const child = (seed % 2) as Side
    for (let n = 0; FOUR.over(s) === null; n++) {
      if (s.turn === child) {
        const a = advise(FOUR, s, { depth: 20, nodes: 6000 })
        while (!a.think(5)) {
          // Thinking.
        }
        s = FOUR.play(s, a.decide())
      } else {
        const search = new Search(FOUR, s, { depth: 7, nodes: 2500, margin: 0 }).finish()
        s = FOUR.play(s, choose(search.scores, seed < 7 ? at(1) : at(0.3), stream(seed, `move ${n}`)))
      }
    }
    assert.notEqual(FOUR.over(s), child === 0 ? 1 : 0, `seed ${seed}`)
  }
})

// ─── In a match ──────────────────────────────────────────────────────────────

test("a rival plays a whole match over frames, is put down in the middle of a thought, and plays on the same", () => {
  const owl = rival(FOUR, { skill: at(0.6), unit: UNIT, pace: [0.4, 0.3] })
  const play = (closing: boolean) => {
    let match = new Match(FOUR, owl, { seed: 21, side: 0, ease: 2 })
    const child = new Rng(3)
    while (match.over === null) {
      if (match.mine) match.play(child.pick(FOUR.moves(match.state)))
      else {
        if (closing) {
          match.tick(1 / 60, 0.05)
          assert.equal(typeof match.looking, "number")
          match = Match.from(FOUR, owl, match.data()) as typeof match
        }
        // Time enough to finish the thought: patience is for a slow device.
        while (match.tick(1 / 60, 50) === null) {
          // A frame.
        }
      }
    }
    return match.data()
  }
  assert.deepEqual(play(true), play(false))
})

test("a position with no move that is not over is a mistake said at once", () => {
  const stuck: typeof PILE = { ...PILE, moves: (s) => (s.left === 3 ? [] : PILE.moves(s)) }
  assert.throws(() => new Search(stuck, stuck.start(5), { ...deep, margin: 0 }).finish(), /passes/)
})
