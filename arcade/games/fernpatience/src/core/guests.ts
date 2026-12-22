// Who comes to see Burr. They come one after another, soon at first and then
// as more cards are brought home, one in a deal at most. Each sits on Burr's back for a while and
// goes; after that any of them may drop in. The book keeps a page for them.

export type GuestShape = "ladybird" | "snail" | "robin" | "butterfly" | "frog" | "mouse" | "bee" | "spider" | "beetle" | "newt" | "wren" | "dragonfly" | "mole" | "bat" | "glowworm" | "owl"
export type Guest = { readonly id: number; readonly shape: GuestShape; readonly name: string; readonly fact: string; /** The first ten come one deal after another: this many deals played before the first visit. */ readonly deals: number; /** The rest take their time: this many cards home, ever. */ readonly cards: number; readonly flies: boolean }

const ROWS: readonly (readonly [GuestShape, string, string, number, boolean])[] = [
  ["ladybird", "Ladybird", "Its spots do not tell its age. It keeps the same ones for life.", 1, true],
  ["snail", "Snail", "It glides on a silver path that it makes as it goes.", 3, false],
  ["robin", "Robin", "Both mother and father robins have a red breast.", 5, true],
  ["butterfly", "Orange tip", "Only the males have orange tips to their wings.", 7, true],
  ["frog", "Frog", "A frog drinks through its skin.", 9, false],
  ["mouse", "Wood mouse", "It leaves twigs and shells to mark its way.", 11, false],
  ["bee", "Bumblebee", "She warms up by shivering before she flies.", 13, true],
  ["spider", "Garden spider", "It can spin a new web every day.", 15, false],
  ["beetle", "Stag beetle", "It spends years underground before it has wings.", 17, false],
  ["newt", "Newt", "A newt can grow back a lost toe.", 19, false],
  ["wren", "Wren", "It is tiny, and its song is one of the loudest here.", 1600, true],
  ["dragonfly", "Dragonfly", "Each of its four wings can beat by itself.", 2700, true],
  ["mole", "Mole", "Its broad front paws are made for digging.", 3900, false],
  ["bat", "Bat", "It finds its way in the dark by listening for echoes.", 5100, true],
  ["glowworm", "Glow-worm", "It is a beetle, and its light makes almost no heat.", 6400, false],
  ["owl", "Little owl", "It bobs its head up and down when it is curious.", 11000, true],
]

/** So many come in a child's first deals, one every second deal. */
const EARLY = 10
export const GUESTS: readonly Guest[] = ROWS.map(([shape, name, fact, when, flies], id) => ({ id, shape, name, fact, flies, deals: id < EARLY ? when : 0, cards: id < EARLY ? 0 : when }))

/** Who is due, or null: the first who has not come, when it is their time. `deals` counts the one in hand. */
export function guestDue(met: readonly number[], deals: number, cards: number): Guest | null {
  const next = GUESTS.find((g) => !met[g.id])
  return next && deals >= next.deals && cards >= next.cards ? next : null
}
