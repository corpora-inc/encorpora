// Nothing is said of a game that was not so. Each title and each line that
// claims something is checked here against the finished trellis itself, by a
// reading of its own, over a thousand games.

import assert from "node:assert/strict"
import { test } from "node:test"

import { ANIMALS, type Animal, Thinker } from "../core/animals.ts"
import { kindOf, other, type Position, Position as Trellis, type Side, WILD } from "../core/board.ts"
import { CHILDREN } from "../core/players.ts"
import { Rng } from "../core/rng.ts"
import { rulesFor, TWISTS } from "../core/twists.ts"
import { danceOf, lossOf, LOST_TITLES, SHARED_TITLES, SOLVED_TITLES, taleOf, Titles, WON_TITLES } from "./tale.ts"
import { ALL_LINES, ONLY_WHEN, Words } from "./words.ts"

/** Read off the trellis, with nothing from the game's own reckoning but the finished rows. */
function truth(p: Position, winner: Side) {
  const rows = p.linesOf(winner)
  const cells = rows.flatMap((l) => [...l.cells])
  const way = (l: readonly number[]): string => {
    const [a, b] = [l[0] as number, l[1] as number]
    return Math.floor(a / p.h) === Math.floor(b / p.h) ? "up" : a % p.h === b % p.h ? "across" : "slant"
  }
  const ways = new Set(rows.map((l) => way(l.cells)))
  const before = p.before(1)
  const drops = p.moves.filter((_, i) => i % 2 === winner).length
  return {
    ways,
    top: cells.some((c) => c % p.h === p.h - 1),
    ground: rows.some((l) => l.cells.every((c) => c % p.h === 0)),
    corner: cells.some((c) => [0, p.w - 1].includes(Math.floor(c / p.h)) && [0, p.h - 1].includes(c % p.h)),
    two: before.winsNow(winner).length >= 2,
    close: before.winsNow(other(winner)).length > 0,
    long: p.moves.length > (p.w * p.h * 2) / 3,
    quick: drops <= 6,
    second: winner === 1,
    pulled: kindOf(p.moves.at(-1) as number) === 1,
    dew: cells.some((c) => p.cells[c] === WILD),
    rows: rows.length,
  }
}
type Truth = ReturnType<typeof truth>
const just = (t: Truth, way: string) => t.ways.size === 1 && t.ways.has(way)

/** Whatever says one of these things, wherever it is said, must be true. */
const CLAIMS: readonly (readonly [RegExp, (t: Truth, helped: boolean) => boolean])[] = [
  [/^Two ways|could stop only one|had two ways|One paw here/, (t) => t.two],
  [/^Straight up|tower|^Up, up/i, (t) => just(t, "up")],
  [/right across|^Side by side/i, (t) => just(t, "across")],
  [/ladder!|on the slant/i, (t) => just(t, "slant")],
  [/slants|^Sideways AND/, (t) => t.ways.has("slant")],
  [/very top|got to the top/, (t) => t.top],
  [/the ground|^Low and steady/, (t) => t.ground],
  [/corner/i, (t) => t.corner],
  [/^Two rows/, (t) => t.rows >= 2],
  [/more than you need/, (t) => t.rows >= 2],
  [/^Quick|You were faster/, (t) => t.quick],
  [/\blong\b|filled up|in the end|at last|out-waited/i, (t) => t.long],
  [/^Just in time|one fruit away|close one|had my tail|tripped/, (t) => t.close],
  [/^They began/, (t) => t.second],
  [/own work/, (_, helped) => !helped],
  [/^Pulled/, (t) => t.pulled],
  [/\bdew\b/, (t) => t.dew],
]

test("a thousand games: every title and every line is true of the game it is said of", () => {
  const rng = new Rng(11)
  const titles = new Titles(() => rng.next())
  const words = new Words(() => rng.next())
  const heard = new Set<string>()
  const dances = new Set<string>()
  let claimed = 0
  for (let g = 0; g < 1000; g++) {
    const twist = (TWISTS[g % 6] as (typeof TWISTS)[number]).id
    const animal = ANIMALS[g % 9] as Animal
    const child = (g % 2) as Side
    const p = new Trellis(rulesFor(twist, g))
    // Any two who play quickly: what they say does not hang on how well they play.
    const pair = [CHILDREN.careless, ANIMALS[g % 4] as Animal] as const
    while (p.result === -1) p.play(new Thinker(p, p.turn === child ? pair[0] : pair[1], g * 31 + 7).finish())
    const helped = g % 3 === 0
    const tale = taleOf(p, child, { who: animal.id, twist, helped })
    if (p.result === 2) {
      const shared = titles.pick(SHARED_TITLES, tale)
      assert.ok(SHARED_TITLES.some(([text]) => text === shared), shared)
      continue
    }
    const won = p.result === child
    dances.add(won ? danceOf(tale) : lossOf(tale))
    const t = truth(p, p.result as Side)
    for (const line of [titles.pick(won ? WON_TITLES : LOST_TITLES, tale), words.say(animal.id, won ? "lost" : "won", p.rules.n, tale)]) {
      heard.add(line)
      for (const [says, so] of CLAIMS) {
        if (!says.test(line)) continue
        claimed += 1
        assert.ok(so(t, helped), `${says} game ${g}, ${twist}: "${line}" ${JSON.stringify({ ...t, ways: [...t.ways] })}`)
      }
    }
  }
  assert.ok(claimed > 700, `${claimed} claims checked`)
  assert.equal(dances.size, 6, "and a win is danced in three ways, and a loss in three of its own")
  const said = [...WON_TITLES, ...LOST_TITLES].filter(([text]) => !heard.has(text)).map(([text]) => text)
  assert.ok(said.length <= 1, `never said in a thousand games: ${said}`)
})

test("whatever claims something has a condition, and is held to it above", () => {
  for (const [line] of Object.entries(ONLY_WHEN)) {
    assert.ok(ALL_LINES.includes(line), `${line} is not a line`)
    assert.ok(CLAIMS.some(([says]) => says.test(line)), `${line} is not checked`)
  }
  for (const [text, when] of [...WON_TITLES, ...LOST_TITLES]) if (when) assert.ok(CLAIMS.some(([says]) => says.test(text)), `${text} is not checked`)
})

test("a dozen titles or more for a win, a loss and a puzzle, short, and none again soon", () => {
  for (const list of [WON_TITLES, LOST_TITLES, SOLVED_TITLES]) assert.ok(list.length >= 12)
  for (const [text] of [...WON_TITLES, ...LOST_TITLES, ...SOLVED_TITLES, ...SHARED_TITLES]) assert.ok(text.replace("~", "Bristlenub").length <= 32, text)
  const rng = new Rng(4)
  const titles = new Titles(() => rng.next())
  const solved = { kind: "win", n: 2, tries: 1, shown: false } as const
  const last: string[] = []
  for (let i = 0; i < 200; i++) {
    const text = titles.pick(SOLVED_TITLES, solved)
    assert.ok(!last.slice(-3).includes(text), text)
    last.push(text)
  }
  assert.ok(new Set(last).size >= 10)
})

test("a puzzle's title is true: no first try after a second, and nothing found that was pointed at", () => {
  const rng = new Rng(4)
  const titles = new Titles(() => rng.next())
  for (let i = 0; i < 400; i++) {
    const s = { kind: i % 2 ? "win" : "save", n: 1 + (i % 4), tries: 1 + (i % 5), shown: i % 3 === 0 } as const
    const text = titles.pick(SOLVED_TITLES, s)
    if (/First|Straight/.test(text)) assert.equal(s.tries, 1)
    if (/^You (found|saw)|First|Straight|Worked/.test(text)) assert.equal(s.shown, false)
    if (/kept at it/.test(text)) assert.ok(s.tries > 2)
    if (/Saved|holds/.test(text)) assert.equal(s.kind, "save")
    const drops = ["One", "Two", "Three", "Four"].findIndex((n) => text.startsWith(`${n} drop`))
    if (drops >= 0) assert.deepEqual([s.kind, s.n], ["win", drops + 1])
  }
})
