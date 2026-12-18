#!/usr/bin/env node
// Rewrite src/levels/*.json in the house layout: a few pieces per line, so a
// level reads left to right like the track itself.
//
//     node tools/format-levels.ts

import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const DIR = fileURLToPath(new URL("../src/levels/", import.meta.url))
const WIDTH = 110

const piece = (value: unknown) => JSON.stringify(value).replaceAll(",", ", ").replaceAll('":', '": ')

export function formatWorld(world: { id: string; name: string; look: string; gravity: number; levels: { name: string; stars: number[]; gravity?: number; track: unknown[] }[] }): string {
  const out = ["{", `  "id": ${JSON.stringify(world.id)},`, `  "name": ${JSON.stringify(world.name)},`, `  "look": ${JSON.stringify(world.look)},`, `  "gravity": ${world.gravity},`, '  "levels": [']
  world.levels.forEach((level, i) => {
    out.push("    {", `      "name": ${JSON.stringify(level.name)},`, `      "stars": ${piece(level.stars)},`)
    if (level.gravity !== undefined) out.push(`      "gravity": ${level.gravity},`)
    const lines: string[] = []
    let line: string[] = []
    for (const p of level.track.map(piece)) {
      if (line.length > 0 && [...line, p].join(", ").length > WIDTH) {
        lines.push(line.join(", "))
        line = []
      }
      line.push(p)
    }
    lines.push(line.join(", "))
    out.push('      "track": [', lines.map((l) => `        ${l}`).join(",\n"), "      ]", `    }${i < world.levels.length - 1 ? "," : ""}`)
  })
  out.push("  ]", "}")
  return `${out.join("\n")}\n`
}

if (import.meta.main) {
  for (const name of ["canyon", "frost", "moon"]) {
    const path = join(DIR, `${name}.json`)
    writeFileSync(path, formatWorld(JSON.parse(readFileSync(path, "utf8"))))
  }
}
