// A save with every field away from what a new child has: a child well along,
// a hill half done. The acceptance check starts the game from it and looks
// for anything lost (`npm run full-save`).

import { FRIENDS } from "./core/friends.ts"
import { Game } from "./core/game.ts"
import { dealt, type Hill, hillAt } from "./core/hills.ts"
import { FOLK } from "./core/pictures.ts"
import { emptySave, keepGame, type SaveData } from "./save.ts"

export function fullSave(): SaveData {
  const s = emptySave()
  s.day.fill(2, 0, 30)
  s.moon.fill(1, 0, 6)
  s.gold.fill(1, 0, 9)
  s.plays = 61
  s.rests = 2
  s.village = FOLK.map((_, i) => 3 + i * 4)
  s.book = { folk: "3ffff", pantry: "ff0f", snails: "1f3" }
  s.friends = Object.fromEntries(FRIENDS.slice(0, 4).map((f, i) => [f.id, { w: 5 - i, l: 1 + i, y: 1, run: 1 }]))
  s.walk = { best: 37, walks: 4 }
  s.daily = { date: "2026-12-01", daisies: 2, streak: 3, days: 8 }
  s.errands = [
    { k: "pairs", need: 40, have: 11, who: 0 },
    { k: "folk", need: 5, have: 2, who: 6 },
    { k: "clean", need: 2, have: 1, who: 0 },
  ]
  s.errandsDone = 21
  s.flowers = 52
  s.garden[0] = 3
  s.garden[4] = 1
  s.things = 7
  s.pairs = 430
  s.own = ["doors-oak", "hill-snow"]
  s.gifts = ["welcome:bubbles"]
  s.parcels = 3
  s.seen = 3
  s.doors = "oak"
  s.hill = "snow"
  s.welcome = "bubbles"
  const ref = { mode: "hill", index: 30, moon: false, seed: 77 } as const
  const game = new Game(dealt((hillAt(30, false) as Hill).setup, ref.seed))
  for (const card of [0, 1, 2, 5]) game.openDoor(card)
  keepGame(s, { ref, game: game.toData(), mind: null })
  return s
}
