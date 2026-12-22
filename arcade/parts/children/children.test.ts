import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng, stream } from "../rng/index.ts"
import { THREE } from "../search/games.ts"
import { advise, guide, Hints, rival, type Skill } from "../search/index.ts"
import { Match } from "../turns/index.ts"
import { type ChildrenSpec, childTable, firstIsKind, hintDoesNotPlay, mindOf, ofMatch, type Play, playChildren, type Table, thinkingPays } from "./index.ts"

// ─── A turn game: three in a row ─────────────────────────────────────────────

const best = { depth: 9, nodes: 20_000 }
const finish = (t: { readonly think: (ms: number) => boolean }) => {
  while (!t.think(9)) {
    // Thinking.
  }
}
const OWL: Skill = { depth: 2, nodes: 400, blur: 2, slip: 0.35 }
const three = (hint: "best" | "teaching" | "none") => (seed: number): Play<number> => {
  const match = new Match(THREE, rival(THREE, { skill: OWL, unit: 2, pace: [0, 0] }), { seed, side: 0 })
  const hints = new Hints({ most: 2, rest: 2, wait: 9 })
  const rng = stream(seed, "hint")
  const show = (s: typeof match.state) => {
    if (hint === "best") {
      const a = advise(THREE, s, best)
      finish(a)
      return a.decide()
    }
    const lit = hints.ask()
    hints.moved()
    if (!lit) return null
    const g = guide(THREE, s, best, rng)
    finish(g)
    const { kind, move } = g.hint()
    return kind === "good" ? move : null
  }
  return ofMatch(THREE, match, {
    think: (s, by) => {
      const a = advise(THREE, s, { depth: 3, nodes: 300 })
      finish(a)
      return by.chance(0.9) ? a.decide() : by.pick(THREE.moves(s))
    },
    ...(hint === "none" ? {} : { hint: show }),
  })
}

test("turns: thinking beats every thumb, and the hint that shows the best move is found out; the one that teaches is not", () => {
  const spec = { name: "Three", games: 100, most: 20 }
  const taught = playChildren({ ...spec, start: three("teaching") })
  thinkingPays(taught, { by: 0.15, measure: "wins" })
  hintDoesNotPlay(taught, { below: 0.1, measure: "wins" })
  firstIsKind(taught, { least: 0.5, measure: "wins" })
  const played = playChildren({ ...spec, start: three("best") })
  assert.throws(() => hintDoesNotPlay(played, { below: 0, measure: "wins" }), /the hint plays the game/)
  assert.deepEqual(taught.rows.map((r) => r.child), ["tapper", "key-holder", "sweeper", "hint-taker", "careless", "careful"])
})

test("turns: the other side may begin, and a draw is a half", () => {
  const match = new Match(THREE, rival(THREE, { skill: OWL, unit: 2, pace: [0, 0] }), { seed: 1, side: 1 })
  const play = ofMatch(THREE, match, { rewards: (m) => m.moves.length })
  assert.equal(match.moves.length, 1)
  play.play(play.moves()[0] as number)
  assert.equal(match.moves.length, 3)
  assert.deepEqual(play.outcome(), { wins: 0, progress: 0, rewards: 3 })
  const drawn = Match.from(THREE, null, { seed: 0, side: 0, ease: 0, undone: 0, hints: 0, moves: [0, 1, 2, 4, 3, 5, 7, 6, 8] }) as Match<ReturnType<typeof THREE.start>, number>
  assert.equal(drawn.over, "draw")
  assert.deepEqual([ofMatch(THREE, drawn).moves(), ofMatch(THREE, drawn).outcome()], [[], { wins: 0.5, progress: 1, rewards: 0.5 }])
})

// ─── A puzzle: strokes over a row ────────────────────────────────────────────

/** Four rows of five, each with a run of pads. A stroke is a list of squares; one in the water ends it. `free`: a slip costs nothing. */
const pond = (free: boolean) => (seed: number): Play<readonly number[]> => {
  const rng = stream(seed, "pond")
  const rows = Array.from({ length: 4 }, (_, r) => {
    const n = 2 + rng.int(2)
    const from = rng.int(6 - n)
    return Array.from({ length: n }, (_, i) => r * 5 + from + i)
  })
  const pads = new Set(rows.flat())
  const shown = new Set<number>()
  let slips = 0
  const left = () => [...pads].filter((c) => !shown.has(c)).length
  return {
    // Each row from its first square not yet known to its end, then each square alone.
    moves: () => (left() === 0 ? [] : [0, 1, 2, 3].flatMap((r) => {
      const open = [0, 1, 2, 3, 4].map((i) => r * 5 + i).filter((c) => !shown.has(c))
      return open.length > 0 ? [open, ...open.map((c) => [c]), ...rows.filter((x) => x.every((c) => open.includes(c)) && x[0] !== undefined && Math.floor(x[0] / 5) === r)] : []
    })),
    play: (cells) => {
      for (const c of cells) {
        shown.add(c)
        if (pads.has(c)) continue
        if (left() > 0) slips += 1
        return
      }
    },
    think: () => rows.find((x) => x.every((c) => !shown.has(c))) ?? [[...pads].find((c) => !shown.has(c)) as number],
    outcome: () => ({ wins: left() === 0 && (free || slips <= 2) ? 1 : 0, progress: 1 - left() / pads.size, rewards: free ? 3 : Math.max(0, 3 - slips) }),
  }
}
test("a puzzle: a stroke is one move, and swiping every row is found out where a slip costs nothing", () => {
  const spec = { name: "Pond", games: 60, most: 200 }
  const fair = playChildren({ ...spec, start: pond(false) })
  thinkingPays(fair, { by: 1, measure: "rewards" })
  thinkingPays(fair, { by: 0.2, measure: "wins" })
  const cheap = playChildren({ ...spec, start: pond(true) })
  assert.throws(() => thinkingPays(cheap, { by: 0.2, measure: "wins" }), /thinking does not pay/)
  assert.ok(cheap.rows.every((r) => r.stuck === 0 && r.progress === 1))
})

// ─── An action game: three lanes, a clock ────────────────────────────────────

/** A log every ten steps, in one of three lanes. `safe`: a lane no log is ever in. */
const lanes = (safe: number | null) => (seed: number): Play<"stay" | "left" | "right"> => {
  const rng = stream(seed, "logs")
  const logs = Array.from({ length: 12 }, () => (safe === null ? rng.int(3) : (safe + 1 + rng.int(2)) % 3))
  let step = 0
  let lane = 1
  let hit = false
  return {
    moves: () => (hit || step >= 120 ? [] : ["stay", "left", "right"]),
    play: (m) => {
      if (step % 3 === 0) lane = Math.max(0, Math.min(2, lane + (m === "left" ? -1 : m === "right" ? 1 : 0)))
      step += 1
      if (step % 10 === 0 && logs[step / 10 - 1] === lane) hit = true
    },
    think: () => {
      const log = logs[Math.floor(step / 10)]
      return log !== lane ? "stay" : lane === 2 ? "left" : "right"
    },
    outcome: () => ({ wins: hit ? 0 : 1, progress: step / 120, rewards: Math.floor(step / 10) }),
  }
}
test("an action game: the chooser is called each step, and holding one thing down is found out", () => {
  const spec: Omit<ChildrenSpec<"stay" | "left" | "right">, "start"> = { name: "Lanes", games: 60, most: 500, hold: 12 }
  const fair = playChildren({ ...spec, start: lanes(null) })
  assert.deepEqual(fair.rows.filter((r) => r.mindless).map((r) => r.child), ["tapper", "key-holder", "sweeper", "holds 1", "holds 2"])
  thinkingPays(fair, { by: 0.5, measure: "progress" })
  assert.equal(fair.rows.find((r) => r.child === "careful")?.moves, 120)
  for (const lane of [0, 1, 2]) assert.throws(() => thinkingPays(playChildren({ ...spec, start: lanes(lane) }), { by: 0.2, measure: "wins" }), lane === 1 ? /the key-holder, with no thought/ : lane === 0 ? /the holds 1, with no thought/ : /the holds 2, with no thought/)
})

// ─── The children ────────────────────────────────────────────────────────────

const always: Play<number> = { moves: () => [5, 6, 7, 8], play: () => {}, outcome: () => ({ wins: 0, progress: 0, rewards: 0 }), think: () => 8 }
const first = (child: Parameters<typeof mindOf>[0], n: number, hold?: number, play = always) => {
  const mind = mindOf<number>(child, new Rng(3), hold)
  return Array.from({ length: n }, () => mind(play))
}
test("each child chooses in its own way, and a thumb keeps to one thing for as long as it is told", () => {
  assert.deepEqual(first("key-holder", 4), [5, 5, 5, 5])
  assert.deepEqual(first("sweeper", 6), [5, 6, 7, 8, 5, 6])
  assert.deepEqual(first("sweeper", 6, 2), [5, 5, 6, 6, 7, 7])
  assert.deepEqual(first("holds 2", 3), [7, 7, 7])
  assert.deepEqual(first("careful", 3), [8, 8, 8])
  const taps = first("tapper", 400)
  for (const m of [5, 6, 7, 8]) assert.ok(taps.filter((x) => x === m).length > 60)
  const held = first("tapper", 400, 10)
  for (let i = 0; i < 400; i++) assert.equal(held[i], held[i - (i % 10)])
  assert.ok(new Set(held).size === 4)
  const some = first("careless", 1000).filter((x) => x === 8).length
  assert.ok(some > 550 && some < 760, String(some))
  assert.throws(() => mindOf("tapper", new Rng(1), 0), /cannot hold/)
})
test("the hint-taker does what it is shown, and with no help left it only taps", () => {
  assert.deepEqual(first("hint-taker", 3, 1, { ...always, hint: () => 6 }), [6, 6, 6])
  const alone = first("hint-taker", 200, 1, { ...always, hint: () => null })
  assert.ok(new Set(alone).size === 4)
})

test("the same seeds give the same table, and every child has the same games", () => {
  const seen: number[] = []
  const start = (seed: number) => {
    seen.push(seed)
    return three("none")(seed)
  }
  const spec = { name: "Three", games: 5, most: 20, start }
  assert.deepEqual(playChildren(spec), playChildren(spec))
  const one = seen.slice(0, seen.length / 2)
  assert.deepEqual(one, [1, ...Array.from({ length: 5 }, () => [1, 2, 3, 4, 5]).flat()])
})

test("a trick of the game's own counts as mindless; a game that never ends says so", () => {
  const spec = { name: "Lamp", games: 4, most: 30, start: (): Play<number> => ({ ...always }) }
  const t = playChildren({ ...spec, tricks: { "both thumbs": () => () => 7 } })
  assert.equal(t.rows.find((r) => r.child === "both thumbs")?.mindless, true)
  assert.ok(t.rows.every((r) => r.stuck === 1 && r.moves === 30))
  assert.throws(() => playChildren({ ...spec, tricks: { cheat: () => () => 99 } }), /the cheat chose 99/)
  assert.throws(() => playChildren({ ...spec, start: () => ({ ...always, moves: () => [] }) }), /over before it begins/)
})

// ─── What must be so ─────────────────────────────────────────────────────────

const made = (rows: Record<string, number>, stuck = 0): Table => ({
  name: "Made",
  games: 100,
  rows: Object.entries(rows).map(([child, wins]) => ({ child, mindless: !["careless", "careful", "hint-taker"].includes(child), wins, progress: wins, rewards: wins, stuck: child === "careful" ? stuck : 0, moves: 1 })),
})
test("thinking must beat the best of the mindless, not their average, and a careless child must beat them too", () => {
  const ask = { by: 0.2, measure: "wins" } as const
  thinkingPays(made({ tapper: 0.2, "key-holder": 0.4, careless: 0.5, careful: 0.7 }), ask)
  assert.throws(() => thinkingPays(made({ tapper: 0.2, "key-holder": 0.6, careless: 0.65, careful: 0.7 }), ask), /the key-holder, with no thought at all, 0.6[\s\S]*\| careful \| 70%/)
  assert.throws(() => thinkingPays(made({ tapper: 0.4, careless: 0.4, careful: 0.7 }), ask), /careless child who is learning 0.4/)
  assert.throws(() => thinkingPays(made({ tapper: 0.2, careless: 0.5, careful: 0.7 }, 0.03), ask), /never came to the end of 3 games/)
  assert.throws(() => thinkingPays(made({ tapper: 0.2 }), ask), /no careful played/)
})
test("a margin of nothing, or one too fine for so few games, is refused", () => {
  const t = made({ tapper: 0.2, careless: 0.5, careful: 0.7 })
  assert.throws(() => thinkingPays(t, { by: 0, measure: "wins" }), /must pay something/)
  assert.throws(() => thinkingPays(t, { by: 0.05, measure: "wins" }), /play 400/)
  thinkingPays(t, { by: 0.1, measure: "wins" })
  assert.throws(() => hintDoesNotPlay(t, { below: -1, measure: "wins" }), /0 or more/)
})
test("the hint-taker is held to the careful child, less what is asked, and the first stage to a careless one", () => {
  const t = made({ "hint-taker": 0.7, careless: 0.5, careful: 0.7 })
  hintDoesNotPlay(t, { below: 0, measure: "wins" })
  assert.throws(() => hintDoesNotPlay(t, { below: 0.1, measure: "wins" }), /the hint plays the game/)
  assert.throws(() => hintDoesNotPlay(made({ careful: 1 }), { below: 0, measure: "wins" }), /give the game's `Play` a `hint`/)
  firstIsKind(t, { least: 0.5, measure: "wins" })
  assert.throws(() => firstIsKind(t, { least: 0.6, measure: "wins" }), /too hard to begin with/)
  assert.match(childTable(t), /^\| Made, 100 games \| Wins \|/)
})
