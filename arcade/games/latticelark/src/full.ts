// A save with every field away from what a new child has, for the tests and for
// the acceptance check's `reload` (`npm run full-save`). The game never loads it.

import { Play } from "./core/play.ts"
import { deal } from "./core/scramble.ts"
import { emptySave, recordWin, type SaveData } from "./save.ts"

/** What one short visit may alter in any way: the board in play, and what a card has just named. */
export const MAY_CHANGE: readonly string[] = ["open", "unnamed"]

export function fullSave(): SaveData {
  const save = emptySave(5)
  const small = { size: 4, pattern: "plain", tier: 1 } as const
  const large = { size: 9, pattern: "plain", tier: 4 } as const
  for (let i = 0; i < 6; i++) recordWin(save, small, i % 2 === 0, i < 2 ? "2027-01-05" : "")
  recordWin(save, { size: 6, pattern: "cross", tier: 2 }, true, "")
  const half = (turn: number) => {
    const d = deal(large, turn, save.salt)
    const p = new Play(d.shape, d.givens, d.solution)
    for (let i = 0; i < 9; i++) p.put(p.val.indexOf(0), d.solution[p.val.indexOf(0)] as number)
    p.pencil(p.val.indexOf(0), 3)
    p.seconds = 70
    return { kind: large, turn, salt: save.salt, date: "", at: 9, game: p.toData() }
  }
  return {
    ...save,
    turn: { 4: 6, 6: 1, 9: 2 },
    own: ["bird-owl"],
    gifts: ["bird:wren", "garden:orchard", "pics:fruit"],
    eggs: 3,
    seen: 1,
    bird: "wren",
    garden: "orchard",
    pics: "fruit",
    prefs: { size: 9, tier: { 4: 2, 6: 2, 9: 4 }, pattern: { 4: "cross", 6: "cross", 9: "plain" }, pics: false, tell: true, auto: true },
    open: { 9: half(2) },
    aside: [{ ...half(1), late: true }],
    gone: ["9-5-0"],
    unnamed: ["bird:owl"],
    toEgg: 5,
    met: { date: "2027-01-05", n: 4 },
    guests: ["snail", "hedgehog", "frog", "ladybird", "unicorn"],
    clover: { "4-plain-1": 2 },
    shared: "2027-01-05",
    ease: { size: 6, n: 1 },
    lean: 2,
  }
}
