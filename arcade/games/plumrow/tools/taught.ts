// The same child against the same animal, alone and taking every hint there is.
// A place pointed at is dropped in; a row of three lit up is finished or
// stopped; what to make of any other fruit is left to the child's own thought. For taught.test.ts, and
// `node tools/taught.ts [games]` prints it.

import { ANIMALS, type AnimalId, Thinker } from "../src/core/animals.ts"
import { DROP, moveOf, other, type Side } from "../src/core/board.ts"
import { CHILDREN, type ChildId } from "../src/core/players.ts"
import { PROVEN, Search } from "../src/core/search.ts"
import type { TwistId } from "../src/core/twists.ts"
import { Match } from "../src/game/match.ts"

export type Taught = { /** Games won, a shared one a half. */ readonly alone: number; readonly hinted: number; readonly pointed: number; /** Drops pointed at that lose, and that let a sure win go, by a longer look. */ readonly loses: number; readonly lets: number }

export function taught(child: ChildId, who: AnimalId, games: number, { twist = "classic", check = 0 }: { twist?: TwistId; check?: number } = {}): Taught {
  const out = { alone: 0, hinted: 0, pointed: 0, loses: 0, lets: 0 }
  for (const hints of [false, true]) for (let seed = 1; seed <= games; seed++) {
    const m = new Match({ mode: "game", who, twist, seed, side: (seed % 2) as Side })
    while (!m.over) {
      if (m.theirs) {
        m.pos.play(new Thinker(m.pos, m.animal, seed).finish())
        continue
      }
      let move = new Thinker(m.pos, CHILDREN[child], seed * 31 + 7).finish()
      if (hints && m.askHint()) {
        let hint = m.hinted()
        while (!hint) {
          m.tick(0.0001, 1000)
          hint = m.hinted()
        }
        // Three lit up in a row are seen for what they are, here as in fair.ts; anything further off is not.
        const near = hint.kind === "look" ? m.pos.winsNow(hint.mine ? m.side : other(m.side))[0] : undefined
        if (near !== undefined) move = moveOf(near, DROP)
        if (hint.kind === "move") {
          move = hint.move
          out.pointed += 1
          if (check > 0) {
            const { scores } = new Search(m.pos, { depth: 40, nodes: check, margin: 30_000, farsight: true }).finish()
            const best = scores[0]?.score ?? 0
            const said = scores.find((x) => x.move === move)?.score ?? 0
            if (best > -PROVEN && said <= -PROVEN) out.loses += 1
            if (best >= PROVEN && said < PROVEN) out.lets += 1
          }
        }
      }
      if (!m.play(move)) throw new Error(`${move} cannot be played`)
    }
    out[hints ? "hinted" : "alone"] += m.pos.result === m.side ? 1 : m.pos.result === 2 ? 0.5 : 0
  }
  return out
}

if (process.argv[1]?.endsWith("taught.ts")) {
  const games = Number(process.argv[2] ?? 60)
  for (const child of ["careless", "middle", "careful"] as const) for (const { id } of ANIMALS.slice(0, 6)) {
    const t = taught(child, id, games, { check: 500_000 })
    console.log(`${child.padEnd(9)} v ${id.padEnd(11)} alone ${Math.round((100 * t.alone) / games)}  with hints ${Math.round((100 * t.hinted) / games)}  pointed ${t.pointed}, loses ${t.loses}, lets a win go ${t.lets}`)
  }
}
