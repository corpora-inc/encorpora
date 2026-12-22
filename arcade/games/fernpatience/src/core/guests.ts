// Who comes to see Burr. Each comes for the first time when enough cards have
// been brought home, one in a deal at most, sits on Burr's back for a while and
// goes; after that any of them may drop in. The book keeps a page for them.

export type GuestShape = "ladybird" | "snail" | "robin" | "butterfly" | "frog" | "mouse" | "bee" | "spider" | "beetle" | "newt" | "wren" | "dragonfly" | "mole" | "bat" | "glowworm" | "owl"
export type Guest = { readonly id: number; readonly shape: GuestShape; readonly name: string; readonly fact: string; /** Cards home, ever, before the first visit. */ readonly cards: number; readonly flies: boolean }

const ROWS: readonly (readonly [GuestShape, string, string, number, boolean])[] = [
  ["ladybird", "Ladybird", "Its spots do not tell its age. It keeps the same ones for life.", 30, true],
  ["snail", "Snail", "It glides on a silver path that it makes as it goes.", 130, false],
  ["robin", "Robin", "Both mother and father robins have a red breast.", 260, true],
  ["butterfly", "Orange tip", "Only the males have orange tips to their wings.", 480, true],
  ["frog", "Frog", "A frog drinks through its skin.", 800, false],
  ["mouse", "Wood mouse", "It leaves twigs and shells to mark its way.", 1200, false],
  ["bee", "Bumblebee", "She warms up by shivering before she flies.", 1700, true],
  ["spider", "Garden spider", "It can spin a new web every day.", 2250, false],
  ["beetle", "Stag beetle", "It spends years underground before it has wings.", 2850, false],
  ["newt", "Newt", "A newt can grow back a lost toe.", 3500, false],
  ["wren", "Wren", "It is tiny, and its song is one of the loudest here.", 4200, true],
  ["dragonfly", "Dragonfly", "Each of its four wings can beat by itself.", 4900, true],
  ["mole", "Mole", "Its broad front paws are made for digging.", 5650, false],
  ["bat", "Bat", "It finds its way in the dark by listening for echoes.", 6400, true],
  ["glowworm", "Glow-worm", "It is a beetle, and its light makes almost no heat.", 7300, false],
  ["owl", "Little owl", "It bobs its head up and down when it is curious.", 8300, true],
]

export const GUESTS: readonly Guest[] = ROWS.map(([shape, name, fact, cards, flies], id) => ({ id, shape, name, fact, cards, flies }))

/** Who is due, or null: the first who has not come and for whom there are cards enough. */
export function guestDue(met: readonly number[], cards: number): Guest | null {
  return GUESTS.find((g) => !met[g.id] && cards >= g.cards) ?? null
}
