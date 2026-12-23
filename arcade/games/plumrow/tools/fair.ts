// A game against an animal as `playChildren` (arcade/parts/children) wants it:
// the real match, the real animal, the help the game itself gives. For
// fair.test.ts, and `node tools/fair.ts` prints the tables.

import type { Mind, Play } from "../../../parts/children/index.ts"
import { ANIMALS, type Animal, type AnimalId, Thinker } from "../src/core/animals.ts"
import { DROP, moveOf, other, type Side } from "../src/core/board.ts"
import { CHILDREN } from "../src/core/players.ts"
import { Match } from "../src/game/match.ts"
import { marksOf } from "../src/game/marks.ts"

export type FairSpec = { readonly who: AnimalId; readonly losses: number; /** Take the help there is: the hint, then the ladybirds, green ones too in the first games. */ readonly help?: "all" | "first" }

/** The animal answers at once: what it plays is what it would have played after its pause. */
const answer = (m: Match, seed: number, losses: number) => {
  if (m.theirs) m.pos.play(new Thinker(m.pos, m.animal, seed, losses).finish())
}

/**
 * What a child who takes all help and thinks of nothing is shown. Fruit lit up
 * in a row of three counts as pointing at its end: some children will see it.
 */
function helped(m: Match, green: boolean): number | null {
  if (m.askHint()) {
    for (let h = m.hinted(); ; h = m.hinted()) {
      if (h?.kind === "move") return h.move
      if (h) break
      m.tick(0.001, 1000)
    }
    const near = [...m.pos.winsNow(m.side), ...m.pos.winsNow(other(m.side))]
    return near.length > 0 ? moveOf(near[0] as number, DROP) : null
  }
  const [bird] = marksOf(m.pos, m.side, green)
  return bird ? moveOf(Math.floor(bird.cell / m.pos.h), DROP) : null
}

export function fairPlay({ who, losses, help }: FairSpec): (seed: number) => Play<number> & { readonly match: Match } {
  return (seed) => {
    const match = new Match({ mode: "game", who, twist: "classic", seed, side: (seed % 2) as Side, ease: losses })
    answer(match, seed, losses)
    return {
      match,
      moves: () => (match.over ? [] : match.pos.legal()),
      play: (move) => {
        if (!match.play(move)) throw new Error(`${move} cannot be played`)
        answer(match, seed, losses)
      },
      ...(help ? { hint: () => helped(match, help === "first") } : {}),
      think: (rng) => new Thinker(match.pos, CHILDREN.careful, rng.int(1 << 30)).finish(),
      outcome: () => {
        const won = match.pos.result === match.side
        // Not won: how long it was held, as a share of the trellis.
        return { wins: won ? 1 : match.pos.result === 2 ? 0.5 : 0, progress: won ? 1 : match.pos.moves.length / (match.pos.w * match.pos.h), rewards: won ? 3 : match.pos.result === 2 ? 1 : 0 }
      },
    }
  }
}

/** Taps the ladybirds there are, and anywhere else when there is none. */
export const birds = (green: boolean) => (rng: { pick<T>(list: readonly T[]): T }): Mind<number> => (play) => {
  const { match } = play as Play<number> & { readonly match: Match }
  const [bird] = marksOf(match.pos, match.side, green)
  return bird ? moveOf(Math.floor(bird.cell / match.pos.h), DROP) : rng.pick(match.pos.legal())
}

export const animals = ANIMALS as readonly Animal[]

if (process.argv[1]?.endsWith("fair.ts")) {
  // node tools/fair.ts [games]: every animal, at 0, 3 and 8 losses. The owl wide awake with fewer games.
  const { playChildren } = await import("../../../parts/children/index.ts")
  const games = Number(process.argv[2] ?? 100)
  const shown = ["tapper", "key-holder", "sweeper", "taps the ladybirds", "hint-taker", "careless", "careful"]
  console.log(`| Animal, losses | ${shown.join(" | ")} |\n|${"---|".repeat(shown.length + 1)}`)
  for (const losses of [0, 3, 8]) for (const a of animals) {
    const n = losses === 0 && a.mind.nodes > 20_000 ? Math.min(games, a.mind.nodes > 200_000 ? 10 : 40) : games
    const t = playChildren({ name: a.name, games: n, most: 60, start: fairPlay({ who: a.id, losses, help: "all" }), tricks: { "taps the ladybirds": birds(false) } })
    const of = (child: string) => t.rows.find((r) => r.child === child)
    console.log(`| ${a.name}, ${losses} | ${shown.map((c) => `${Math.round((of(c)?.wins ?? 0) * 100)} (${Math.round((of(c)?.progress ?? 0) * 100)})`).join(" | ")} |`)
  }
}
