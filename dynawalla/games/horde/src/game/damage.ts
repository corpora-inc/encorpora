/**
 * What a touch and a shot take from the diver.
 *
 * Contact is a rate: a creature that declares 9 takes 9 a second for as long as
 * it overlaps. It used to pass through the floor meant for a single shot (at
 * least 1), sixty times a second, so every creature took 60 whatever it
 * declared, and armour did nothing against any of them.
 */

/** The most harm PLATING can turn away, per cent. The card is not dealt past it. */
export const MAX_ARMOR = 60

/** Life lost to `dps` of touching creatures over `dt` seconds. */
export function contactHarm(dps: number, dt: number, armor: number): number {
  return dps * dt * (1 - Math.min(MAX_ARMOR, armor) / 100)
}

/** Life lost to one shot. Never nothing: a shot that lands is felt. */
export function shotHarm(amount: number, armor: number): number {
  return Math.max(1, amount * (1 - Math.min(MAX_ARMOR, armor) / 100))
}
