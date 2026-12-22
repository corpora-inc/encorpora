#!/usr/bin/env node
// How far apart games sound.
//
//   node arcade/check/bin/sound-compare.ts <sound.json> <sound.json> ...
//   node arcade/check/bin/sound-compare.ts --games <games dir>
//
// Reads what the play probe and the acceptance check write (`sound.json`),
// prints the distance between every pair and names the pairs too alike.
// --games reads every <game>/.check/sound.json there. Exits 1 on such a pair.

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"

import { compareSounds, formatComparison, type Named } from "../src/compare.ts"
import type { SoundReport } from "../src/sound.ts"

const { values, positionals } = parseArgs({ allowPositionals: true, options: { games: { type: "string" } } })
const files = [...positionals]
if (values.games !== undefined) {
  const games = resolve(values.games)
  for (const id of readdirSync(games).sort()) {
    const file = join(games, id, ".check", "sound.json")
    if (existsSync(file)) files.push(file)
  }
}

const named: Named[] = []
for (const file of files) {
  const report = JSON.parse(readFileSync(file, "utf8")) as SoundReport
  if (!report.fingerprint) {
    console.error(`${file}: nothing was heard, so there is nothing to compare`)
    process.exitCode = 1
    continue
  }
  // Two recordings of one game keep apart by number.
  const same = named.filter((entry) => entry.name.replace(/#\d+$/, "") === report.game).length
  named.push({ name: same > 0 ? `${report.game}#${same + 1}` : report.game, fingerprint: report.fingerprint })
}
if (named.length < 2) {
  console.error("sound-compare: name two recordings or more (run the check or the play probe on each game first)")
  process.exit(values.games === undefined ? 2 : (process.exitCode ?? 0))
}
const compared = compareSounds(named)
console.log(formatComparison(named, compared))
if (compared.alike.length > 0) process.exitCode = 1
