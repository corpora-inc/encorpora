#!/usr/bin/env node
// The arcade's acceptance check.
//
//   node arcade/check/bin/check.ts <game dir> [--only rule,rule]
//
// Builds the game, tries every rule, prints what failed and why, and writes
// screenshots at each viewport and a short play capture to <game dir>/.check/.
// Exits 1 when any rule fails.

import { resolve } from "node:path"
import { parseArgs } from "node:util"

import { readManifest } from "../src/files.ts"
import { formatReport, RULES, type Rule, runCheck } from "../src/check.ts"

const { values, positionals } = parseArgs({ allowPositionals: true, options: { only: { type: "string" } } })
const gameDir = resolve(positionals[0] ?? ".")
const only = (values.only ?? "").split(",").filter(Boolean)
const unknown = only.filter((rule) => !(RULES as readonly string[]).includes(rule))
if (unknown.length > 0) {
  console.error(`check: no rule ${unknown.join(", ")}; the rules are ${RULES.join(", ")}`)
  process.exit(2)
}

const report = await runCheck({ gameDir, only: only as Rule[], log: (line) => console.error(`  … ${line}`) })
console.log(formatReport(report, readManifest(gameDir).manifest))
process.exitCode = report.results.every((result) => result.ok) ? 0 : 1
