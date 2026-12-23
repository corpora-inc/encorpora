// Visitors: creatures who come to the ponds one after another, the longer a
// child plays, whoever wins. They swim or fly past, by turns.

export type GuestId = "duck" | "turtle" | "ladybird" | "carp" | "bat" | "otter" | "newt" | "heron" | "hedgehog" | "swan" | "crab" | "owl" | "boat" | "goose" | "beaver" | "butterfly" | "moonfish" | "whale"
export const GUESTS: readonly { readonly id: GuestId; readonly name: string; /** Games played, however they ended. */ readonly games: number }[] = [
  { id: "duck", name: "Duck", games: 53 },
  { id: "turtle", name: "Turtle", games: 68 },
  { id: "ladybird", name: "Ladybird", games: 83 },
  { id: "carp", name: "Carp", games: 103 },
  { id: "bat", name: "Bat", games: 123 },
  { id: "otter", name: "Otter", games: 143 },
  { id: "newt", name: "Newt", games: 168 },
  { id: "heron", name: "Heron", games: 193 },
  { id: "hedgehog", name: "Hedgehog afloat", games: 218 },
  { id: "swan", name: "Swan", games: 243 },
  { id: "crab", name: "Crab", games: 273 },
  { id: "owl", name: "Owl", games: 303 },
  { id: "boat", name: "Paper boat", games: 333 },
  { id: "goose", name: "Goose in a hurry", games: 363 },
  { id: "beaver", name: "Beaver", games: 393 },
  { id: "butterfly", name: "Butterfly", games: 423 },
  { id: "moonfish", name: "Moonfish", games: 453 },
  { id: "whale", name: "A very lost whale", games: 483 },
]
export const guestsAt = (games: number): readonly GuestId[] => GUESTS.filter((g) => games >= g.games).map((g) => g.id)
