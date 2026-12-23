// Who comes to live in the garden: thirty of them, one to a bed. The first ten
// come one with the first win of each new day of play (days need not follow
// one another, and none is ever missed), or sooner with seeds; the rest come
// with seeds, all the way to the hundredth session, for the smallest boards as
// for the largest. They are never sold and never hatched: they come because
// the garden grows.

export type Visitor = { readonly id: string; readonly name: string; /** Seeds in the garden when it comes. */ readonly seeds: number }

export const VISITORS: readonly Visitor[] = [
  { id: "snail", name: "Snail", seeds: 30 },
  { id: "hedgehog", name: "Hedgehog", seeds: 46 },
  { id: "frog", name: "Frog", seeds: 62 },
  { id: "ladybird", name: "Ladybird", seeds: 78 },
  { id: "rabbit", name: "Rabbit", seeds: 94 },
  { id: "mouse", name: "Mouse", seeds: 110 },
  { id: "tortoise", name: "Tortoise", seeds: 126 },
  { id: "bee", name: "Bumblebee", seeds: 142 },
  { id: "duckling", name: "Duckling", seeds: 158 },
  { id: "worm", name: "Earthworm", seeds: 174 },
  { id: "squirrel", name: "Squirrel", seeds: 118 },
  { id: "mole", name: "Mole", seeds: 153 },
  { id: "cat", name: "Garden cat", seeds: 195 },
  { id: "caterpillar", name: "Caterpillar", seeds: 264 },
  { id: "piglet", name: "Piglet", seeds: 298 },
  { id: "fox", name: "Fox cub", seeds: 325 },
  { id: "lamb", name: "Lamb", seeds: 365 },
  { id: "badger", name: "Badger", seeds: 401 },
  { id: "dragonfly", name: "Dragonfly", seeds: 475 },
  { id: "fawn", name: "Fawn", seeds: 531 },
  { id: "hen", name: "Hen", seeds: 579 },
  { id: "otter", name: "Otter", seeds: 638 },
  { id: "kid", name: "Kid goat", seeds: 724 },
  { id: "bat", name: "Bat", seeds: 782 },
  { id: "koala", name: "Koala", seeds: 839 },
  { id: "raccoon", name: "Raccoon", seeds: 897 },
  { id: "bear", name: "Bear cub", seeds: 1022 },
  { id: "panda", name: "Red panda", seeds: 1082 },
  { id: "moth", name: "Moon moth", seeds: 1171 },
  { id: "unicorn", name: "Small unicorn", seeds: 1275 },
]
/** So many come one to a day of play. */
export const BY_DAY = 10
/** The bed each stands by, spread about so no two are neighbours early on. */
export const bedOf = (index: number, beds: number): number => (index * 11 + 1) % beds
