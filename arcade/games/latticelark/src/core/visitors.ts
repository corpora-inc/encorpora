// Who comes to live in the garden: thirty of them, one to a bed. The first ten
// come one on each new day of play, for a few squares found (days need not
// follow one another, and none is ever missed); the rest at least one in every
// five such days, all the way to the hundredth; and any of them sooner with
// seeds. So it is the same for a child on the smallest boards and one who
// takes three visits over a large one. They are never sold and never hatched: they come because
// the garden grows.

export type Visitor = { readonly id: string; readonly name: string; /** Seeds in the garden when it comes. */ readonly seeds: number }

export const VISITORS: readonly Visitor[] = [
  { id: "snail", name: "Snail", seeds: 70 },
  { id: "hedgehog", name: "Hedgehog", seeds: 92 },
  { id: "frog", name: "Frog", seeds: 114 },
  { id: "ladybird", name: "Ladybird", seeds: 136 },
  { id: "rabbit", name: "Rabbit", seeds: 158 },
  { id: "mouse", name: "Mouse", seeds: 180 },
  { id: "tortoise", name: "Tortoise", seeds: 202 },
  { id: "bee", name: "Bumblebee", seeds: 224 },
  { id: "duckling", name: "Duckling", seeds: 246 },
  { id: "worm", name: "Earthworm", seeds: 268 },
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
/** The first ten come one to a day of play; the others at least one in every five. */
export const BY_DAY = 10
export const callOf = (i: number): number => (i < BY_DAY ? i + 1 : BY_DAY + Math.ceil((i - BY_DAY + 1) * 4.5))
/** The bed each stands by, spread about so no two are neighbours early on. */
export const bedOf = (index: number, beds: number): number => (index * 11 + 1) % beds
