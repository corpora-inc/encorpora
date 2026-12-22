#!/usr/bin/env node
// Lifts beatlounge's music knowledge into `../book/`, as this part needs it.
//
//   node arcade/parts/music/bin/lift.ts            write the book again
//   node arcade/parts/music/bin/lift.ts --check    exit 1 if it is out of date
//
// beatlounge (corpan/packs/beatlounge) stays the source of truth: nothing in
// the book is edited by hand, and `book.test.ts` fails when the two differ.
// Lifted, not imported, for three reasons: its files are compiled under looser
// rules than a game's, some of its imports have no extension (Node cannot
// follow them), and its corpora are single arrays, so a game that wants one
// groove would ship all 87. Here each is a constant of its own.

import { readFileSync, writeFileSync } from "node:fs"
import { registerHooks } from "node:module"
import { fileURLToPath } from "node:url"

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))
export const SOURCE = "../../../../corpan/packs/beatlounge/src/"

// "./types" and "./modes" mean "./types.ts" and "./modes/index.ts" there.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context)
    } catch (error) {
      if (!specifier.startsWith(".") || specifier.endsWith(".ts")) throw error
      try {
        return next(`${specifier}.ts`, context)
      } catch {
        return next(`${specifier}/index.ts`, context)
      }
    }
  },
})

type SourceMode = { id: string; name: string; family: string; degrees: { cents: number; label: string; ratio?: { num: number; den: number } }[] }
type SourceHit = { cell: number; velocity?: number; accent?: boolean; ghost?: boolean; ratchet?: number }
type SourceRhythm = { id: string; name: string; origin: string; beats: number; stepsPerBeat: number; timeSig: string; bpm?: number; lanes: { role: string; signature?: boolean; velocity?: number; hits: SourceHit[] }[] }

export async function source(): Promise<{ modes: SourceMode[]; rhythms: SourceRhythm[]; hitVelocity: (lane: unknown, hit: unknown) => number }> {
  const [modes, rhythms, types] = await Promise.all([
    import(new URL(`${SOURCE}music/modes/index.ts`, import.meta.url).href),
    import(new URL(`${SOURCE}rhythm/corpus.ts`, import.meta.url).href),
    import(new URL(`${SOURCE}rhythm/types.ts`, import.meta.url).href),
  ])
  return { modes: modes.ALL_MODES, rhythms: rhythms.RHYTHMS, hitVelocity: types.hitVelocity }
}

/** "western.harmonicMinor" is `harmonicMinor`; "maqam.rast" is `maqamRast`; "son-clave-3-2" is `sonClave32`. */
export function constant(id: string): string {
  const plain = id.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^western\./, "")
  const words = plain.split(/[^A-Za-z0-9]+/).filter(Boolean)
  return words.map((w, i) => (i === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1))).join("")
}

const WARNING = (from: string) => `// Lifted from beatlounge (corpan/packs/beatlounge/src/${from}) by ../bin/lift.ts.\n// Do not edit: change it there, then run that. book.test.ts holds the two together.\n`

export async function book(): Promise<Record<string, string>> {
  const { modes, rhythms, hitVelocity } = await source()
  const tuning = `// @ts-nocheck: byte for byte beatlounge's, which is compiled under looser rules.\n/* biome-ignore-all lint: the same. */\n${WARNING("music/tuning.ts")}\n${readFileSync(here(`${SOURCE}music/tuning.ts`), "utf8")}`

  const modeLines = modes.map((m) => {
    const ratios = m.degrees.every((d) => d.ratio) && m.family !== "western" ? `, just: [${m.degrees.map((d) => `[${d.ratio?.num}, ${d.ratio?.den}]`).join(", ")}]` : ""
    return `export const ${constant(m.id)}: BookMode = { id: ${JSON.stringify(m.id)}, name: ${JSON.stringify(m.name)}, cents: [${m.degrees.map((d) => Number(d.cents.toFixed(4))).join(", ")}]${ratios} }`
  })
  const modeFile = `${WARNING("music/modes")}
/** A mode as cents above its tonic. \`just\`: the ratio of each step, where the source gives them (the shruti of a thaat). */
export type BookMode = { readonly id: string; readonly name: string; readonly cents: readonly number[]; readonly just?: readonly (readonly [number, number])[] }

${modeLines.join("\n")}
`
  const grooves = rhythms.map((r) => {
    const cells = r.beats * r.stepsPerBeat
    const lanes = r.lanes.map((lane) => {
      const row = new Array<number>(cells).fill(0)
      for (const hit of lane.hits) row[hit.cell] = Math.round(hitVelocity(lane, hit) * 100)
      return `    { role: ${JSON.stringify(lane.role)}, key: ${lane.signature === true}, hits: [${row.join(", ")}] },`
    })
    return `export const ${constant(r.id)}: Groove = {\n  id: ${JSON.stringify(r.id)}, name: ${JSON.stringify(r.name)}, origin: ${JSON.stringify(r.origin)}, time: ${JSON.stringify(r.timeSig)}, beats: ${r.beats}, div: ${r.stepsPerBeat}, bpm: ${r.bpm ?? 100},\n  lanes: [\n${lanes.join("\n")}\n  ],\n}`
  })
  const grooveFile = `${WARNING("rhythm/corpus.ts")}
/** One drum's part: \`hits\` is how hard each cell is struck, 0 to 100. \`key\`: the pattern everything else is built on. */
export type Lane = { readonly role: string; readonly key: boolean; readonly hits: readonly number[] }
/** \`beats\` times \`div\` cells. */
export type Groove = { readonly id: string; readonly name: string; readonly origin: string; readonly time: string; readonly beats: number; readonly div: number; readonly bpm: number; readonly lanes: readonly Lane[] }

${grooves.join("\n")}
`
  return { "tuning.ts": tuning, "modes.ts": modeFile, "grooves.ts": grooveFile }
}

if (import.meta.main) {
  let stale = false
  for (const [name, text] of Object.entries(await book())) {
    const path = here(`../book/${name}`)
    if (process.argv.includes("--check")) {
      let had = ""
      try {
        had = readFileSync(path, "utf8")
      } catch (error) {
        console.error(`${name}: not there`, error)
      }
      if (had !== text) {
        console.error(`book/${name} is out of date: run node arcade/parts/music/bin/lift.ts`)
        stale = true
      }
    } else {
      writeFileSync(path, text)
      console.log(`book/${name}: ${text.length} bytes`)
    }
  }
  if (stale) process.exitCode = 1
}
