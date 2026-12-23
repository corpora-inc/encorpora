// A save as it stands after about twenty sessions, for the tools that look at the game.

import { emptySave, type SaveData } from "./save.ts"

/** A save of about the twentieth session. */
export function twentieth(): SaveData {
  const s = emptySave()
  for (const k of ["little", "classic", "dash", "leaps"]) for (const b of ["dabble", "dozer", "zizz", "nibble"]) s.fl[`${k}:${b}`] = k === "little" ? 7 : b === "nibble" ? 1 : 3
  s.fl["classic:mossback"] = 5
  s.wins = 41
  s.games = 63
  s.clean = 22
  s.puz = Array.from({ length: 19 }, (_, i) => i)
  s.daily = { date: "2026-12-19", streak: 4, days: 13 }
  s.up = { best: 8, runs: 12, lost: 0 }
  s.feats = ["double", "triple", "crown", "hop-crown", "crown-hop", "dry", "quick", "bends-5", "book-16", "days-7", "own-eyes"]
  s.frogs = "sky"
  s.ponds = "lotus"
  s.crowns = "daisy"
  s.seen = 1
  s.been = ["little", "classic", "dash", "leaps"]
  s.trail = ["classic:mossback:wf", "dash:zizz:w", "leaps:nibble:w", "classic:mossback:lf"]
  s.last = { kind: "classic", bot: "mossback" }
  return s
}
