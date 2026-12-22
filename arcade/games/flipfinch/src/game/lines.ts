// What is said. A bird says it, short, in its own way; each line stands with
// what must be true for it. Nothing here names time or points, and nothing
// judges the child.

import type { RivalId } from "../core/rivals.ts"

/** As it sits down. */
export const HELLO: Readonly<Record<RivalId, readonly string[]>> = {
  pud: ["Splash! Hello!", "Is this the pond?", "I like it here. And here!", "Quack! You came!"],
  crumb: ["Mine, mine, all mine!", "I can fit so many!", "Crumbs? Birds? Both!", "Quick, quick, quick!"],
  wicket: ["Corners! I love corners.", "Watch my tail go!", "Race you to the edge.", "Up and down, up and down."],
  rosehip: ["So many places to sit!", "Room for everyone.", "Hello, hello, neighbor.", "I keep my doors open."],
  bossun: ["What I have, I keep.", "Ooh. Shiny posts.", "Everything in its place.", "Hands off my corners."],
  tansy: ["No hurry, dear.", "I only want a few.", "Let me settle in.", "Slowly, slowly."],
  quill: ["...", "I have been standing here a while.", "Still water. Good.", "I see a long way."],
  soot: ["I never forget a lattice.", "Every perch has a story.", "Shall we?", "I hoped you would come."],
}
/** The child turned three or more. */
export const TURNED: readonly string[] = ["{n} at once!", "Whoosh! {n} of them!", "Hey! That was {n}!", "All {n}? Goodness.", "{n} new singers for you.", "My poor {n}!", "I saw that. {n}!", "{n}! In one hop!", "There go {n}.", "They like your song. {n}!", "Flip, flip... {n}!", "You found {n}."]
/** The bird turned three or more. */
export const TOOK: readonly string[] = ["{n} for me!", "Come along, all {n}!", "Look, {n}!", "{n} at once. Ha!", "That made {n}.", "Over they go! {n}.", "Hop! {n}.", "I had my eye on those {n}.", "{n} of them. Lovely.", "Sing with me, {n}!", "{n} more for my song.", "Turn, turn! {n}."]
/** The child took a corner or a nest. */
export const KEPT: readonly string[] = ["That one stays yours.", "Nobody can turn that one.", "Good and safe, that one.", "Hm. That bird won't budge.", "Snug!", "You will keep that.", "I can't reach that one now.", "A fine spot. It holds.", "That one is home.", "Safe as an egg.", "That bird is there to stay.", "I wanted that one."]
/** The bird has nowhere to go. */
export const STUCK: readonly string[] = ["Nowhere to land! You go again.", "I'll sit this one out.", "No perch for me. Your turn!", "Hm! Go again.", "I can't move. You can!", "I'm stuck. Go on!", "Again, you.", "Nothing for me there.", "I have to wait. Hop!", "All shut! Your turn again.", "You closed every door!", "Not one spot. Again!"]
/** The child has nowhere to go. */
export const AGAIN: readonly string[] = ["No perch for you. I go again.", "My turn again!", "You have to wait one. Hop!", "One more for me.", "Nowhere for you just now.", "I'll go again, then.", "Me again!", "Hold on, one more.", "You can't land. I can.", "Again, me.", "One more hop for me.", "Wait there. My hop."]

export const WON: readonly string[] = ["Your garden!", "They sing your song!", "What a flock!", "You won!", "Most of them sing for you!", "Sing it out!", "A garden of song!", "Well flown!", "Your feather flies!", "By beak and wing!", "Home to roost!", "Listen to them!"]
export const LOST: readonly string[] = ["Their song today", "Full of their song", "This one is theirs", "Their flock this time", "They have more birds", "Another garden waits", "They sang louder", "Their garden", "They flew it well", "More of theirs this time", "Theirs today", "Back to the branch"]
export const EVEN: readonly string[] = ["The same each!", "Half and half!", "Two songs at once", "As many as they have", "Shared garden", "Nobody blinked"]
export const EVERY_LINE = [...Object.values(HELLO).flat(), ...TURNED, ...TOOK, ...KEPT, ...STUCK, ...AGAIN, ...WON, ...LOST, ...EVEN]
