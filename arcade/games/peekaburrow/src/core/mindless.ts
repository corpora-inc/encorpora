// Players with no memory at all, for the tests: whatever they do, a child who
// tries to remember must come out ahead. A hill as the shared children play it
// (arcade/parts/children).

import type { Mind as Way, Play } from "../../../../parts/children/index.ts"
import { type Rng, stream } from "../../../../parts/rng/index.ts"
import { Game, type Setup, type Turned } from "./game.ts"
import { daisiesFor } from "./hills.ts"
import { Mind, type Traits } from "./mind.ts"

/** A hill alone. `careful`: how the thinking child remembers. `asks`: Nod is woken as a door is opened, whenever he can be. `greeted`: the good morning, every door open at the start, is looked at as a gust is. */
export function hillPlay(setup: Setup, seed: number, careful: Traits, asks = false, greeted = false): Play<number> & { readonly game: Game; readonly last: () => Turned | null } {
  const game = new Game(setup)
  const mind = new Mind(careful, seed)
  const nod = stream(seed, "nod")
  if (greeted && setup.hello > 0) for (const c of nod.shuffle(game.closed())) mind.saw(c)
  let last: Turned | null = null
  return {
    game,
    last: () => last,
    // In the order the arrows come to them: by place, not by picture.
    moves: () => (game.over ? [] : game.closed().sort((a, b) => (game.at[a] as number) - (game.at[b] as number))),
    play: (card) => {
      const t = game.openDoor(card)
      if (!t) throw new Error("a door that cannot open")
      last = t
      mind.saw(card)
      for (const s of t.stirs) {
        if (s.kind === "swap") mind.stirred(s.cards)
        else if (!s.stay) for (const c of s.cards) mind.saw(c)
      }
    },
    outcome: () => ({ wins: Number(game.over === "done"), progress: game.found / game.groups, rewards: game.over === "done" ? daisiesFor(setup, game.slips) : 0 }),
    think: () => game.held.find((c) => game.canOpen(c)) ?? mind.pick(game),
    ...(asks
      ? {
          // Open a door, wake him, and open the match he shows: with nothing else in mind.
          hint: () => {
            const first = game.open[0]
            if (first === undefined || !game.canWake) return null
            const shown = game.wake()
            return shown.find((c) => game.mateOf[c] === game.mateOf[first]) ?? nod.pick(game.closed())
          },
        }
      : {}),
  }
}

/** The wind holds a pair open: anyone sees that. */
const taking = (then: Way<number>): Way<number> => (p) => {
  const { game } = p as ReturnType<typeof hillPlay>
  return game.held.find((c) => game.canOpen(c)) ?? then(p)
}
/** The cheapest tricks there are: none keeps a picture in mind. */
export const TRICKS: Readonly<Record<string, (rng: Rng) => Way<number>>> = {
  "same two doors": () => taking((p) => p.moves()[0] as number),
  "any door": (rng) => taking((p) => rng.pick(p.moves())),
  "along the rows": () => {
    let i = 0
    return taking((p) => p.moves()[i++ % p.moves().length] as number)
  },
  // The first door, with each of the others in turn.
  "one with all": () => {
    let i = 0
    return taking((p) => {
      const can = p.moves()
      const { game } = p as ReturnType<typeof hillPlay>
      return (game.open.length === 0 ? can[0] : can[i++ % can.length]) as number
    })
  },
  // The same two, until Nod says so (or a petal falls): then a new one beside the first.
  "a new one when told": () => {
    let second = 0
    return taking((p) => {
      const { game, last } = p as ReturnType<typeof hillPlay>
      const can = p.moves()
      if (game.open.length > 0) return (can.includes(second) ? second : can[0]) as number
      const t = last()
      if (t?.kind === "miss" && (t.again !== null || t.slip)) second = can.find((c, i) => i > 0 && !game.seen[c]) ?? (can[1] as number)
      return can.find((c) => c !== second) as number
    })
  },
  // Never beyond the first few doors: the wind does the rest.
  "a few doors": (rng) => taking((p) => rng.pick(p.moves().slice(0, 5))),
}
