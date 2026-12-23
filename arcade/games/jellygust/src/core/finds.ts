// What the wind brings: thirty things for the garden, in this order. Every
// level played blows some seeds down, more of them for one that is finished,
// and each thing grows at so many.

export const FINDS = [
  "pinwheel", "birdhouse", "watering can", "snail", "bell", "swing", "mushroom", "beehive", "lantern", "teapot",
  "nest", "weathercock", "paper boat", "umbrella", "balloon", "drum", "ladder", "telescope", "owl", "fountain",
  "scarecrow", "hedgehog", "cake", "bridge", "swan", "moon lamp", "treehouse", "rocket", "seed clock", "rainbow",
] as const
export type Find = (typeof FINDS)[number]
export const SEEDS = { won: 3, played: 1, basket: 9 } as const
/** Seeds by which the i-th has grown: the first with the first level finished, sixteen more at an even pace, and then each a little further off. */
export const growsAt = (i: number): number => 3 + 6 * Math.min(i, 16) + (i > 16 ? 28 * (i - 16) + Math.floor(0.9 * (i - 16) ** 2) : 0)
export const grown = (seeds: number): number => FINDS.findIndex((_, i) => growsAt(i) > seeds) + (seeds >= growsAt(FINDS.length - 1) ? FINDS.length + 1 : 0)
/** The next to grow, and how far along it is; `null` when all have. */
export function growing(seeds: number): { readonly i: number; readonly share: number } | null {
  const i = grown(seeds)
  if (i >= FINDS.length) return null
  const from = i === 0 ? 0 : growsAt(i - 1)
  return { i, share: (seeds - from) / (growsAt(i) - from) }
}
