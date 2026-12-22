#!/usr/bin/env node
// A hundred sessions of a middling child, one a day, with no points and no
// problems: what is new in each, as JSON for the acceptance check.
//
//     npm run --silent career
//     node tools/career.ts --table      the README's table, all three children

import { careerReport } from "../../../kit/src/career.ts"
import { type Child, simulateCareer } from "../src/career.ts"

const SESSION = "ten minutes, about a hundred pieces placed"
const report = async (child: Child) => careerReport({ game: "tidebloom", session: SESSION, sessions: 100, news: await simulateCareer(child, 100) })

if (process.argv.includes("--table")) {
  console.log("| Session | Careless | Middle | Careful |\n|---:|---|---|---|")
  const all = await Promise.all((["careless", "middle", "careful"] as const).map(report))
  for (const [i, mark] of (all[0]?.marks ?? []).entries()) {
    const cell = (r: (typeof all)[number]) => {
      const m = r.marks[i]
      return `${m?.total}: ${m?.since.slice(-3).join(", ")}`
    }
    console.log(`| ${mark.session} | ${all.map(cell).join(" | ")} |`)
  }
  console.log(`| longest with nothing new | ${all.map((r) => `${r.longestGap.sessions} (after ${r.longestGap.after})`).join(" | ")} |`)
} else console.log(JSON.stringify(await report("middle"), null, 2))
