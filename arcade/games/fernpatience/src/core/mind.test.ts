// Burr's knowledge: a way to win, the last open path, and a certain dead end.

import assert from "node:assert/strict"
import { test } from "node:test"

import pools from "./deals.json" with { type: "json" }
import { Game } from "./game.ts"
import { Mind } from "./mind.ts"
import { apply, canMove, clone, deal, DRAW, isWon, legalMoves, type State } from "./rules.ts"
import { Rng } from "./rng.ts"
import { anythingAhead, Search } from "./solver.ts"
import { VARIANTS, variant } from "./variants.ts"
import { LINES, type Moment, Voice } from "./voice.ts"

const think = (mind: Mind) => {
  for (let i = 0; i < 20_000 && mind.thinking; i++) mind.step(20)
  assert.equal(mind.thinking, false)
}

test("the way Burr knows leads home in every patience", () => {
  for (const v of VARIANTS) {
    const game = new Game({ variant: v.id, mood: "gentle", seed: pools[v.id].gentle[3] as number })
    const mind = new Mind()
    mind.start(game)
    think(mind)
    for (let i = 0; i < 600 && !game.won; i++) {
      const m = mind.line?.[0]
      assert.ok(m !== undefined, `${v.id}: no way after ${i} moves`)
      assert.ok(game.play(m))
      mind.follow(game, m)
      assert.equal(mind.thinking, false, "a way followed needs no new search")
    }
    assert.equal(game.won, true)
  }
})

test("after a wrong turn Burr remembers the last open path, and going back opens it", () => {
  const game = new Game({ variant: "classic", mood: "kind", seed: pools.classic.kind[30] as number })
  const mind = new Mind()
  mind.start(game)
  think(mind)
  const rng = new Rng(3)
  let lost = false
  for (let i = 0; i < 250 && !lost; i++) {
    const m = rng.pick(legalMoves(game.state))
    if (!game.play(m)) break
    mind.follow(game, m)
    think(mind)
    lost = mind.lost
  }
  assert.equal(lost, true, "a careless hand loses the way in the end")
  const clear = mind.clear
  assert.ok(clear !== null && clear < game.moves.length)
  assert.ok(game.back(clear))
  mind.follow(game)
  assert.ok(mind.line)
  const s = clone(game.state)
  for (const m of mind.line) {
    assert.ok(canMove(s, m))
    apply(s, m)
  }
  assert.ok(isWon(s))
})

/**
 * Whether any order of legal moves gets nearer the end, found slowly and
 * without cleverness: every move the rules allow, cards brought back from home
 * among them. The nearer position, "none", or null when there is too much to see.
 */
function nearer(start: State, cap: number): State | "none" | null {
  const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
  const near = (s: State) => sum(s.home) > sum(start.home) || sum(s.down) < sum(start.down) || s.stock.length + s.waste.length < start.stock.length + start.waste.length
  const key = (s: State) => JSON.stringify([s.cols, s.stock.length, s.home])
  const seen = new Set([key(start)])
  const all = [start]
  for (let i = 0; i < all.length; i++) {
    if (all.length > cap) return null
    for (const m of legalMoves(all[i] as State)) {
      const n = clone(all[i] as State)
      apply(n, m)
      if (near(n)) return n
      const k = key(n)
      if (seen.has(k)) continue
      seen.add(k)
      all.push(n)
    }
  }
  return "none"
}

test("a dead end is certain: where Burr says nothing is left, a plain search of every move agrees", () => {
  let dead = 0
  let open = 0
  for (let seed = 1; seed <= 60 && dead < 12; seed++) {
    let s = deal(variant("classic"), seed)
    // Play on by whatever moves things along, until nothing does.
    for (let i = 0; i < 90 && !isWon(s); i++) {
      const next = nearer(s, 6000)
      if (next === null) break
      assert.equal(anythingAhead(s), next !== "none", `seed ${seed}`)
      if (next === "none") {
        dead++
        break
      }
      open++
      s = next
    }
  }
  assert.ok(dead >= 5 && open >= 100, `${dead} dead ends and ${open} open positions compared`)
})

test("a search may be cut short and says only that it found nothing", () => {
  const s = new Search(deal(variant("classic"), 1), 2)
  while (s.verdict === "more") s.step(1)
  assert.equal(s.verdict, "none")
  assert.equal(s.line, null)
})

test("no line comes back until the others have been said, the frequent ones are a dozen or more, and none is too long for its bubble", () => {
  const voice = new Voice(new Rng(8))
  // These stand in large letters on a small card, with a clock under them.
  for (const card of ["gift", "nogift", "dug", "notdug"] as const) for (const l of LINES[card]) assert.ok(l.length <= 24, `"${l}" is long for its card`)
  let total = 0
  for (const often of ["hello", "back", "ace", "home", "turned", "column", "king", "suit", "run", "undo", "around", "hint", "show", "calm", "stuck", "won", "tickle"] as const) assert.ok(LINES[often].length >= 12, often)
  for (const [moment, lines] of Object.entries(LINES) as [Moment, readonly string[]][]) {
    total += lines.length
    assert.equal(new Set(lines).size, lines.length)
    for (const l of lines) assert.ok(l.length <= 26, `"${l}" is long`)
    const gap = Math.floor(lines.length * 0.4)
    const said = Array.from({ length: 200 }, () => voice.pick(moment))
    for (const [i, l] of said.entries()) assert.ok(!said.slice(Math.max(0, i - gap), i).includes(l), `${moment}: "${l}" came back too soon`)
    assert.equal(new Set(said.slice(0, lines.length)).size, lines.length, `${moment}: one came back before all were said`)
  }
  assert.ok(total >= 120, `${total} lines`)
  // Burr does not chatter: small moments, one after another, stay mostly quiet.
  let spoke = 0
  for (let i = 0; i < 100; i++) if (voice.say("home")) spoke++
  assert.ok(spoke <= 1)
  assert.ok(DRAW < 0)
})
