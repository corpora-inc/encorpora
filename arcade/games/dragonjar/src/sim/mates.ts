// A hatched dragon can come along. It sits on the jar's rim, watches, cheers,
// and brings its own trick once a run. Every run together makes it grow.

import type { TrickKind } from "./game.ts"
import type { JarId } from "./jars.ts"

export const TRICK_OF: Readonly<Record<JarId, TrickKind>> = { pantry: "flame", teacup: "petals", moon: "moonlight", storm: "spark", honey: "honey", globe: "snow" }

/** What a trick does, in a few words. */
export const TRICK_TEXT: Readonly<Record<TrickKind, string>> = {
  flame: "Puffs away the smallest",
  petals: "Brings two twins together",
  moonlight: "Makes everyone float",
  spark: "Three little ones grow",
  honey: "Sticks twins together",
  snow: "Shrinks the three biggest",
}

/** Runs together before each age. */
export const AGES = [0, 4, 12, 28] as const
export const AGE_NAMES = ["Hatchling", "Fledgling", "Grown", "Crowned"] as const
export type Age = 0 | 1 | 2 | 3

/** How old a dragon is after so many runs together. */
export function ageOf(runs: number): Age {
  let age = 0
  AGES.forEach((need, i) => {
    if (runs >= need) age = i
  })
  return age as Age
}

/** How far it is to its next age, 0..1 (1 when it is crowned). */
export function growth(runs: number): number {
  const age = ageOf(runs)
  const next = AGES[age + 1]
  if (next === undefined) return 1
  return (runs - AGES[age]) / (next - AGES[age])
}
