// What the card says under a creature's name. Each list goes with what must be
// true to say it (`said`), and a line does not come back until the others have.

import type { Round } from "../core/round.ts"

/** Nothing sank, nothing was asked, and no pad was there at the start (`Round.alone`). */
export const CLEAN = [
  "You read every number right.",
  "Not one pad sank.",
  "Every pad grew where you put it.",
  "You found it without a single splash.",
  "The numbers told you, and you listened.",
  "The water had nothing to give back.",
  "Pad after pad, all of them right.",
  "Quiet water the whole way.",
  "That took real looking.",
  "Straight through, and every line right.",
  "No pad out of its place.",
  "Every number got just what it asked for.",
] as const
/** That, and the game did not show a thing. */
export const UNAIDED = [
  "All by yourself, start to finish.",
  "You worked it out, square by square.",
] as const
/** All three fireflies are lit: none has gone to sleep. */
export const LIT = [
  "All three fireflies stayed to see.",
  "The fireflies never went to sleep.",
  "Look who your pads were hiding.",
  "Three lights over the water.",
  "It liked the light. Off it swims.",
  "You brought it up with every light on.",
  "The whole pond is lit for this one.",
  "Three fireflies are following it home.",
  "Nobody nodded off. Look at them glow.",
  "All three saw it wake.",
  "Three little lamps, lit to the last.",
  "Bright enough to count its toes.",
] as const
/** All three are lit, and one had been asleep: the child woke it. */
export const WOKEN = [
  "You woke the firefly up again.",
  "One dozed off, and your pads brought it back.",
  "It went dim, and you lit it again.",
  "All three are up, and one of them had been asleep.",
  "A slip, and then pad after pad. All lit.",
  "The sleepy one would not miss this.",
  "Three lights again. That was good reading.",
  "You found the way back.",
  "It opened one eye, then flew.",
  "The water got tricky, and you got it back.",
  "One little nap, and all three to see it out.",
  "Good pads wake fireflies. You showed it.",
] as const
/** Always true: the picture is whole. */
export const FOUND = [
  "There it is. You found it.",
  "It was under there all along.",
  "You kept going, and here it is.",
  "Out it comes, and off it swims.",
  "Every line of it is planted.",
  "It is glad you came.",
  "The picture is whole.",
  "It was hiding. You found it anyway.",
  "That was a tricky bit of water.",
  "It waited for you.",
  "Hello down there!",
  "The pond gave it up at last.",
] as const
/** It has never been met before. */
export const NEW = [
  "One more friend in the water.",
  "You two have not met before.",
  "Somebody new. Hello!",
  "A face this pond has not shown you.",
] as const
/** It has. */
export const BACK = [
  "Back again, and glad of it.",
  "You two know each other.",
  "An old friend comes up for air.",
  "It remembers this pond.",
] as const

/** `first`: never met before. What the child did is said first; who came is said where there is less to say of that. */
export const said = (r: Pick<Round, "alone" | "glow" | "tipped" | "woken">, first: boolean): readonly string[] => (r.alone ? (r.tipped ? CLEAN : [...CLEAN, ...UNAIDED]) : r.glow === 3 ? (r.woken > 0 ? WOKEN : LIT) : [...FOUND, ...(first ? NEW : BACK)])
