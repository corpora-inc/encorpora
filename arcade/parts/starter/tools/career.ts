#!/usr/bin/env node
// A child's hundred sessions, with no points and no problems: what is new, and
// when. Each session loads the save the last one stored (arcade/parts/career).
//
//     node tools/career.ts            JSON, as the acceptance check reads it
//     node tools/career.ts --table    the table for the README

import { printCareer, simulateVisits } from "../../../parts/career/index.ts"
import { CHILDREN, playRound } from "../src/core/rules.ts"
import { Seam } from "../src/game/seam.ts"
import { nextLevel } from "../src/save.ts"
import { WARDROBE } from "../src/wardrobe.ts"

const ROUNDS = 3

const career = await simulateVisits({
  sessions: 100,
  open: (arcade) => new Seam(arcade),
  // What Play leads to, and nothing a child would have to look for.
  play: (seam, n) => {
    for (let i = 0; i < ROUNDS; i++) seam.finish(playRound(nextLevel(seam.save) + 1, n * ROUNDS + i, CHILDREN.middling))
  },
  had: ({ save }) => ({ level: save.stars.filter((s) => s > 0).length, look: [...WARDROBE.keys(save, new Set())] }),
})
printCareer(career, { game: "starter", session: "about five minutes, three rounds" })
