// The card after a win says something this child did, and only what is so.

import assert from "node:assert/strict"
import { test } from "node:test"

import pools from "./deals.json" with { type: "json" }
import { Game } from "./game.ts"
import proofs from "./proofs.json" with { type: "json" }
import { apply, clone, faceDown, readMoves } from "./rules.ts"
import { type Deed, inOrder, LONG, story, tell } from "./story.ts"
import { VARIANTS, type VariantId } from "./variants.ts"

const lines = proofs as unknown as Record<VariantId, Record<string, string>>
function won(v: VariantId, i: number, change: Partial<Game> = {}): Game {
  const seed = pools[v].gentle[i] as number
  const g = new Game({ variant: v, mood: "gentle", seed })
  for (const m of readMoves(lines[v][String(seed)] as string) ?? []) g.play(m)
  return Object.assign(g, change)
}
const deeds = (g: Game) => story(g).map((f) => f.deed)

test("each line is there when it is true, and only then", () => {
  for (const v of VARIANTS) for (let i = 0; i < 12; i++) {
    const g = won(v.id, i)
    assert.ok(g.won)
    const facts = story(g)
    const text = (d: Deed) => facts.find((f) => f.deed === d)?.text
    assert.deepEqual([deeds(g).includes("alone"), deeds(g).includes("straight"), deeds(g).includes("opened")], [true, true, false])
    // Played again beside it, a card at a time.
    const s = clone(new Game(g.deal).state)
    let longest = 0
    let up = 0
    let first = -1
    for (const [k, m] of g.moves.entries()) {
      const before = s.cols.map((c) => c.length)
      apply(s, m)
      for (const c of s.cols.keys()) if ((s.cols[c] as number[]).length > (before[c] as number)) longest = Math.max(longest, inOrder(s, c))
      if (up === 0 && faceDown(s) === 0) up = k + 1
      if (first < 0 && s.v.family !== "spider") first = s.home.indexOf(13)
    }
    assert.equal(text("run"), longest >= LONG ? `${longest} cards in a row` : undefined)
    assert.equal(text("up"), v.family === "freecell" ? undefined : `All turned up by move ${up}`)
    assert.equal(text("first"), first < 0 ? undefined : `${["Berries", "Ferns", "Maples", "Mushrooms"][first]} home first`)
    assert.equal(text("moves"), `Home in ${g.moves.length} moves`)
  }
  assert.deepEqual(deeds(won("classic", 1, { asked: 1 })).includes("alone"), false)
  assert.deepEqual(deeds(won("classic", 1, { undos: 2 })).includes("straight"), false)
  assert.equal(deeds(won("classic", 1, { jammed: true }))[0], "opened")
  assert.deepEqual(story(new Game({ variant: "classic", mood: "gentle", seed: 116 })), [], "nothing to tell of a deal not won")
})

test("no kind of line comes back before the others have had a turn, and none is long for its chip", () => {
  let told: readonly Deed[] = []
  const said: (Deed | undefined)[] = []
  for (let i = 0; i < 12; i++) {
    const t = tell(story(won("classic", i)), told)
    told = t.told
    said.push(t.fact?.deed)
    assert.ok(t.fact && t.fact.text.length <= 26, t.fact?.text)
  }
  for (const [i, d] of said.entries()) assert.ok(d && !said.slice(Math.max(0, i - 2), i).includes(d), said.join(" "))
})
