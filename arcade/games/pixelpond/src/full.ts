// A save with every field away from a new child's: for the tests, for the
// acceptance check (`npm run full-save`), and for the layout walk's fullest
// screens. A child who has met everyone, and has two ponds half done.

import { PICTURES } from "./core/pictures.ts"
import { type Kept, pictureFor, Round } from "./core/round.ts"
import { wildId } from "./core/wild.ts"
import { FRIENDS, SAVE, type SaveData } from "./save.ts"
import { WARDROBE } from "./wardrobe.ts"

/** A pond with a slip, a hint and a few good strokes in it. */
function half(id: string, aside: 0 | 1): Kept {
  const picture = pictureFor(id)
  if (!picture) throw new Error(`no creature is called ${id}`)
  const round = new Round(picture)
  round.start(0.1)
  round.plant(round.answer.indexOf(0))
  round.looked()
  round.shown()
  for (let k = 0; k < 4; k++) {
    const next = round.hint()
    if (next && round.take(next).kind === "pad") round.strokeWell()
  }
  return { ...round.data(), guessed: 1, aside }
}

export const fullSave = (): SaveData => ({
  ...SAVE.empty(),
  met: Object.fromEntries(PICTURES.map((p, i) => [p.id, 1 + (i % 3)])),
  wilds: 131,
  twos: 61,
  friends: Array.from({ length: FRIENDS }, (_, i) => (i % 3 === 2 ? wildId(FRIENDS + 20 - i, 8, "two") : wildId(131 - i, i % 2 ? 8 : 10, i % 5 === 0 ? "ring" : "plain"))),
  rounds: 207,
  glow: 480,
  ease: 2,
  rests: 2,
  koi: 5,
  seen: 127,
  deep: 2,
  news: ["swim:masks", "pad:ember"],
  own: ["pad-moon"],
  gifts: WARDROBE.items.filter((i) => i.id !== "lily").map((i) => `pad:${i.id}`),
  pad: "ember",
  open: [half("mandarin", 0), half("s132x10d1", 1)],
})
