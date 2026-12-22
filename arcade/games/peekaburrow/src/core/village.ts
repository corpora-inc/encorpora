// The village: twenty families, one of each of the hill's folk. Every pair
// matched helps one of them, and a family's house grows as they are helped.

import { FOLK, type Folk } from "./pictures.ts"

/** Pairs matched to reach each, and what the house gets. */
export const TIERS = [1, 8, 25, 60, 110, 170, 250, 400] as const
export const TIER_NAMES = ["Moved in", "A warm chimney", "A garden", "An upstairs", "Bunting", "Garden lanterns", "A tower", "A golden weathercock"] as const

export function tierOf(pairs: number): number {
  let t = 0
  for (const need of TIERS) if (pairs >= need) t += 1
  return t
}
/** Pairs to the next tier: how many now, how many needed. `null` at the last. */
export function nextTier(pairs: number): { from: number; need: number } | null {
  const t = tierOf(pairs)
  const need = TIERS[t]
  return need === undefined ? null : { from: t === 0 ? 0 : (TIERS[t - 1] as number), need }
}

const ABOUT: Record<Folk, string> = {
  mole: "Digs a new room for every birthday.",
  rabbit: "Has forty cousins and knows each one’s name.",
  hedgehog: "Rolls down the hill to post a letter.",
  fox: "Plays the horn at dusk. Quite well.",
  badger: "Sweeps the doorstep twice a day.",
  mouse: "Keeps a cheese for every day of the week.",
  frog: "Sings best when it rains.",
  owl: "Reads by moonlight, one book a night.",
  squirrel: "Buried an acorn. Will remember where.",
  bear: "Naps from first frost to first flower.",
  duckling: "Sails the puddle by the gate.",
  skunk: "Grows the sweetest roses on the hill.",
  raccoon: "Bakes at midnight.",
  turtle: "Brought the house along.",
  bat: "Hangs the washing upside down.",
  beaver: "Built the bridge, then built it again.",
  robin: "First up, first to sing.",
  newt: "Swims in the rain barrel.",
  ladybird: "Paints a new spot each spring.",
  lamb: "Knits in one long piece.",
}
export const aboutFolk = (i: number) => ABOUT[FOLK[i] as Folk]
const cap = (s: string) => s[0]?.toUpperCase() + s.slice(1)
export const folkName = (i: number) => cap(FOLK[i] as string)
export const familyName = (i: number) => (FOLK[i] === "mouse" ? "The Mice" : FOLK[i] === "fox" ? "The Foxes" : `The ${folkName(i)}s`)
