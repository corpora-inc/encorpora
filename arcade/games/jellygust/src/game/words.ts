// What is said. Short, kind, and only what is so: each list stands beside what
// must be true to show it. Nothing here has to be read.

import type { Level } from "../core/levels.ts"

export const WORDS = {
  /** A chain of three links. */
  three: ["Tumble!", "And again!", "One more!", "Here they come!", "Roly-poly!", "It goes on!", "Hop, hop, hop!", "Another!", "Whoops, more!", "Still going!", "Wobble on!", "Plip, plop, plip!"],
  /** Of four or five. */
  four: ["What a tumble!", "On and on!", "Hold on tight!", "Look at them go!", "Up the ladder!", "Up another rung!", "They will not stop!", "Such a chain!", "Would you look!", "More and more!", "Jelly weather!", "Round they go!"],
  /** Of six or more. */
  six: ["Jellies everywhere!", "Oh my, oh my!", "Ever so high!", "What was that?", "The sky is wobbling!", "Did you see that?", "All the way up!", "Bowls and bowls!", "Jellies galore!", "Goodness, more!", "Tumble-umble!", "Up, up, up!"],
  /** The board had no swap left and is mixed. */
  mixed: ["All change!", "Everyone up!", "Round and round!", "Change places!", "A little twirl!", "Mix, mix, mix!", "Hop along, all!", "New neighbors!", "Up, up and about!", "Shuffle shuffle!", "Swap your seats!", "Musical jellies!"],
  /** Out of swaps. */
  out: ["The wind dropped", "Quiet now", "A rest for the wind", "The air is still", "Everyone sits down", "The breeze went home", "Hush, says the wind", "The leaves lie still", "The wind is out of puff", "All calm", "The pinwheel stopped", "Not a leaf moves"],
} as const satisfies Record<string, readonly string[]>
export type Moment = keyof typeof WORDS

const DONE = {
  mist: ["The mist is gone!", "No more mist!"],
  clear: ["All clear!", "Now we can see!"],
  kite: ["Safely down!", "Down it comes!", "Back on the grass!", "Hold the string!"],
  /** Where they go home to the sky. */
  rise: ["Safely home!", "Up and away!", "Back in the sky!", "Look at it fly!"],
  /** Dusk is not mist. */
  dusk: ["The dusk is gone!", "Light again!"],
  sleeper: ["Everyone is up!", "Good morning!", "Wide awake!", "Up they get!"],
  bell: ["Ding-dong!", "Every bell rang!", "They all rang!"],
  clock: ["Off they fly!", "The wind took them all!", "Seeds everywhere!"],
  basket: ["A full basket!", "Filled to the brim!", "That is all of them!", "In they go!"],
  any: ["Just right!", "All done here!", "You did it!", "Lovely!", "There!", "Every bit of it!", "What a garden!", "Look at it now!", "Everyone is glad!"],
} as const
/** For a level finished: what it asked, and nothing it did not. */
export const doneLines = (level: Level): readonly string[] => [
  ...DONE.any,
  ...(level.mist.some((m) => m > 0) ? [...(level.creeps ? DONE.dusk : DONE.mist), ...DONE.clear] : []),
  ...(level.kites.length > 0 ? (level.floats ? DONE.rise : DONE.kite) : []),
  ...(level.sleepers.length > 0 ? DONE.sleeper : []),
  ...(level.bells.length > 0 ? DONE.bell : []),
  ...(level.clocks.length > 0 ? DONE.clock : []),
  ...(level.basket ? DONE.basket : []),
]
export const CARDS = {
  basket: "Open the basket",
  wind: "A second wind",
  /** A problem missed: what is still so. */
  shut: "The basket stays shut",
  still: "The air stays still",
  blows: "The wind is back!",
  seeds: "Seeds for the garden!",
  end: "Good night, garden",
} as const
export const ALL_LINES: readonly string[] = [...Object.values(WORDS).flat(), ...Object.values(DONE).flat(), ...Object.values(CARDS)]
