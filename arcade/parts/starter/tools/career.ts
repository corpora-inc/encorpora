#!/usr/bin/env node
// A child's hundred sessions, with no points and no problems: what is new, and
// when (arcade/parts/career).
//
//     node tools/career.ts            JSON, as the acceptance check reads it
//     node tools/career.ts --table    the table for the README

import { printCareer, simulate } from "../../../parts/career/index.ts"
import { fakeArcade } from "../../../parts/seam/fake.ts"
import { CHILDREN, playRound } from "../src/core/rules.ts"
import { Seam } from "../src/game/seam.ts"
import { nextLevel } from "../src/save.ts"
import { WARDROBE } from "../src/wardrobe.ts"

const seam = new Seam(fakeArcade({ wallet: false, problems: false, saves: false }).arcade)
let seed = 1
const career = await simulate({
  sessions: 100,
  play: () => {
    for (let i = 0; i < 3; i++) seam.finish(playRound(nextLevel(seam.save) + 1, seed++, CHILDREN.middling))
  },
  had: () => ({ level: seam.save.stars.filter((n) => n > 0).length, look: [...WARDROBE.keys(seam.save, new Set())] }),
})
printCareer(career, { game: "starter", session: "about five minutes, three rounds" })
