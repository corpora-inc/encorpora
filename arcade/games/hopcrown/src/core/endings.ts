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
    won: ["Every toad went for a swim.", "All the toads are on the log.", "Not one toad left to hop.", "The toads are drying off on the log.", "The pond is all frogs now.", "Splash, splash: no toads left.", "Your frogs have the pond to themselves.", "The last toad has gone for a swim.", "Every toad is wet to the ears.", "No more toads on the pads.", "The toads are all in the bath.", "You hopped the lot of them."],
    lost: ["All your frogs went for a swim.", "Your frogs are all on the log.", "Every frog got wet this time.", "The last frog went for a swim.", "All your frogs are drying off.", "No frogs left on the pads.", "Your frogs are all in the bath.", "Splash, splash: no frogs left.", "The pond is all toads now.", "Your frogs are warming up on the log.", "Every frog has gone swimming.", "The frogs are all wrapped in towels."],
  },
  stuck: {
    won: ["The toads had no pad to hop to.", "Every toad was blocked in.", "The toads ran out of places to go.", "Your frogs closed every way on.", "No toad could move a toe.", "The toads are stuck fast.", "You left the toads no pad.", "Not one hop left for the toads."],
    lost: ["Your frogs had no pad to hop to.", "Every way on was blocked.", "Your frogs ran out of places to go.", "The toads closed every way on.", "No frog could move a toe.", "Your frogs are stuck fast.", "There was no pad left to hop to.", "Not one hop left for your frogs."],
  },
  crown: {
    won: ["Your frog was first across!", "First to the far bank: you!", "Your frog got the crown first.", "Over the pond before anyone!", "Your frog touched the far bank first!", "The first crown is yours!", "Straight across to a crown!", "The race to the bank was yours!"],
    lost: ["@ was first across.", "@ got to the far bank first.", "@ found a crown first.", "@ touched the far bank first.", "The first crown went to @.", "@ got over the pond first.", "@ won the race to the bank.", "@ was crowned first."],
  },
  topsy: {
    won: ["No frog of yours can move. That wins here!", "You got rid of every move. You win!", "Nothing left to hop with. That wins!", "You gave them all away. That wins!", "No moves left for you. Hooray!", "Out of moves first: you win here!"],
    lost: ["@ has no move left. That wins.", "@ got rid of its toads first.", "On this pond, the first with no move wins.", "@ gave the toads away faster.", "@ ran out of moves first. That wins.", "Fewest is best here, and @ got there."],
  },
  repeat: both("The same pond three times: a tie.", "Round and round and round: a tie.", "The pond looked the same three times.", "Here again, and again, and again: a tie.", "The frogs went round in a ring: a tie.", "Same pads, three times: call it even."),
  quiet: both("A long, long while with no hop: a tie.", "The pond went quiet: a tie.", "Nobody hopped for ages: a tie.", "Too calm for a winner: a tie.", "Even the ripples stopped: a tie.", "All crowns and no hops: a tie."),
  hands: both("You shook hands on it.", "A handshake makes it even.", "Friends call it even.", "Wet hands, shaken: a tie.", "You both said: let us call it even.", "One handshake, no loser."),
}

export const reasonOf = (over: Over, goal: Goal): Reason => (goal === "lose" && (over.why === "cleared" || over.why === "stuck") ? "topsy" : over.why)
export const reasonsFor = (over: Over, goal: Goal): readonly string[] => REASONS[reasonOf(over, goal)][over.winner === -1 ? "lost" : "won"]
