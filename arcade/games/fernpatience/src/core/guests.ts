// Who comes to see Burr. They come one after another, soon at first and then
// now and again, one in a deal at most. Each sits on Burr's back for a while and
// goes; after that any of them may drop in. The book keeps a page for them.

export type GuestShape = "ladybird" | "snail" | "robin" | "butterfly" | "frog" | "mouse" | "bee" | "spider" | "beetle" | "newt" | "wren" | "dragonfly" | "mole" | "bat" | "glowworm" | "owl" | "squirrel" | "caterpillar" | "duckling" | "grasshopper" | "leveret" | "woodlouse" | "jackdaw" | "fox"
export type Guest = { readonly id: number; readonly shape: GuestShape; readonly name: string; readonly fact: string; /** Deals played, with the one in hand, when it first comes: every second one at first, then every sixteenth. */ readonly deals: number; readonly flies: boolean }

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
  ["wren", "Wren", "It is tiny, and its song is one of the loudest here.", 31, true],
  ["dragonfly", "Dragonfly", "Each of its four wings can beat by itself.", 47, true],
  ["mole", "Mole", "Its broad front paws are made for digging.", 63, false],
  ["bat", "Bat", "It finds its way in the dark by listening for echoes.", 79, true],
  ["glowworm", "Glow-worm", "It is a beetle, and its light makes almost no heat.", 95, false],
  ["owl", "Little owl", "It bobs its head up and down when it is curious.", 111, true],
  ["squirrel", "Red squirrel", "It hides nuts one by one, and finds many by smell.", 127, false],
  ["caterpillar", "Caterpillar", "It has six true legs. The soft ones behind are extra.", 143, false],
  ["duckling", "Duckling", "Most ducklings can swim the day after they hatch.", 159, false],
  ["grasshopper", "Grasshopper", "It sings by rubbing its back legs on its wings.", 175, false],
  ["leveret", "Leveret", "A baby hare is born with fur and with open eyes.", 191, false],
  ["woodlouse", "Woodlouse", "It is no insect. Its cousins are crabs and shrimps.", 207, false],
  ["jackdaw", "Jackdaw", "Jackdaws can follow where another bird is looking.", 223, true],
  ["fox", "Fox cub", "Fox cubs are born dark brown and turn red later.", 239, false],
]

export const GUESTS: readonly Guest[] = ROWS.map(([shape, name, fact, deals, flies], id) => ({ id, shape, name, fact, flies, deals }))

/** Who is due, or null: the first who has not come, when it is their time. `deals` counts the one in hand. */
export function guestDue(met: readonly number[], deals: number): Guest | null {
  const next = GUESTS.find((g) => !met[g.id])
  return next && deals >= next.deals ? next : null
}
