// Why a game ended, in a few kind words: every way it can end has its own, and
// its own picture (game/pictures.ts).

import type { Over, Why } from "./match.ts"
import type { Goal } from "./rules.ts"

export type Reason = Why | "topsy"
type Told = { readonly won: readonly string[]; readonly lost: readonly string[] }
const both = (...list: string[]): Told => ({ won: list, lost: list })

/** `@` is the rival's name. */
export const REASONS: Record<Reason, Told> = {
  cleared: {
    won: ["Every toad went for a swim.", "All the toads are on the log.", "Not one toad left to hop."],
    lost: ["All your frogs went for a swim.", "Your frogs are all on the log.", "Every frog got wet this time."],
  },
  stuck: {
    won: ["The toads had no pad to hop to.", "Every toad was blocked in.", "The toads ran out of places to go."],
    lost: ["Your frogs had no pad to hop to.", "Every way on was blocked.", "Your frogs ran out of places to go."],
  },
  crown: {
    won: ["Your frog was first across!", "First to the far bank: you!", "Your frog got the crown first."],
    lost: ["@ was first across.", "@ got to the far bank first.", "@ found a crown first."],
  },
  topsy: {
    won: ["No frog of yours can move. That wins here!", "You got rid of every move. You win!", "Nothing left to hop with. That wins!"],
    lost: ["@ has no move left. That wins.", "@ got rid of its toads first.", "On this pond, the first with no move wins."],
  },
  repeat: both("The same pond three times: a tie.", "Round and round and round: a tie.", "The pond looked the same three times."),
  quiet: both("A long, long while with no hop: a tie.", "The pond went quiet: a tie.", "Nobody hopped for ages: a tie."),
  hands: both("You shook hands on it.", "A handshake makes it even.", "Friends call it even."),
}

export const reasonOf = (over: Over, goal: Goal): Reason => (goal === "lose" && (over.why === "cleared" || over.why === "stuck") ? "topsy" : over.why)
export const reasonsFor = (over: Over, goal: Goal): readonly string[] => REASONS[reasonOf(over, goal)][over.winner === -1 ? "lost" : "won"]
