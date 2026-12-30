#!/usr/bin/env node
// The play probe: plays a game headless and brings back stills, sound, every
// message and a summary, for someone who cannot watch a live screen.
//
//   node arcade/check/bin/play.ts <game dir> [--mode monkey|idle|script|pilot] [--seconds 90] ...
//
// See "Playing a game without a screen" in the README.

import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"

import { configFrom } from "../../devhost/src/config.ts"
import { readManifest } from "../src/files.ts"
import { formatSummary, MODES, type Mode, play, viewportOf } from "../src/play.ts"
import { parseScript, type Step } from "../src/script.ts"
import { buildAside, startStand } from "../src/stand.ts"

const USAGE = `play <game dir>
  --mode <mode>               monkey: random input (the default); idle: none; script: --script's
                              steps; pilot: the game plays itself, if its game.json says it can
  --script <file.json>        the steps (implies --mode script)
  --seconds <n>               how long to play: 90; a script runs to its last step, 600 at most
  --viewport <w>x<h>          390x844; under 1000 px wide it is touched, over it is clicked
  --seed <n>                  1; the same seed makes the same choices
  --every <n>                 seconds between stills: 2
  --sound on|off              on; off also turns the game's sound off
  --reduced-motion            the child asked for less motion
  --set <dial>=<value>        any dial of the development host, as often as needed: --set scheme=light
  --list-controls             print the controls on screen at the end, as JSON, and nothing else on stdout
  --out <dir>                 <game dir>/.check/play/<mode>-<seed>/`

const fail = (message: string): never => {
  console.error(`play: ${message}\n\n${USAGE}`)
  process.exit(2)
}

const { values, positionals } = (() => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        mode: { type: "string" },
        script: { type: "string" },
        seconds: { type: "string" },
        viewport: { type: "string", default: "390x844" },
        seed: { type: "string", default: "1" },
        every: { type: "string", default: "2" },
        sound: { type: "string", default: "on" },
        "reduced-motion": { type: "boolean", default: false },
        set: { type: "string", multiple: true, default: [] },
        "list-controls": { type: "boolean", default: false },
        out: { type: "string" },
        help: { type: "boolean", default: false },
      },
    })
  } catch (error) {
    console.error("play: the arguments could not be read", error instanceof Error ? error.message : error)
    return fail("bad arguments")
  }
})()
if (values.help) {
  console.log(USAGE)
  process.exit(0)
}
const [first, ...extra] = positionals
if (!first || extra.length > 0) fail("name one game's directory")
const gameDir = resolve(first ?? ".")
const listing = values["list-controls"]
const mode = (values.mode ?? (values.script ? "script" : listing ? "idle" : "monkey")) as Mode
if (!MODES.includes(mode)) fail(`no mode ${mode}`)
if ((mode === "script") !== (values.script !== undefined)) fail("--mode script and --script <file> go together")
const seconds = Number(values.seconds ?? (mode === "script" ? 600 : listing ? 3 : 90))
const seed = Number(values.seed)
const every = Number(values.every)
if (!(seconds > 0 && seconds <= 7_200)) fail("--seconds is 1 to 7200")
if (!Number.isSafeInteger(seed)) fail("--seed is a whole number")
if (!(every >= 0.5)) fail("--every is half a second or more")
const size = /^(\d{3,4})x(\d{3,4})$/.exec(values.viewport)
if (!size) fail("--viewport is <width>x<height>")
if (values.sound !== "on" && values.sound !== "off") fail("--sound is on or off")

let steps: readonly Step[] = []
if (values.script !== undefined) {
  let json: unknown
  try {
    json = JSON.parse(readFileSync(values.script, "utf8"))
  } catch (error) {
    console.error("play: the script could not be read", error)
    fail(`${values.script} is not a JSON file`)
  }
  const parsed = parseScript(json)
  if (parsed.problems.length > 0) fail(`the script has mistakes:\n${parsed.problems.join("\n")}`)
  steps = parsed.steps
}

const params: Record<string, string> = {
  ...(values.sound === "off" ? { sound: "0" } : {}),
  ...(values["reduced-motion"] ? { reducedMotion: "1" } : {}),
  ...Object.fromEntries(
    values.set.map((pair) => {
      const at = pair.indexOf("=")
      if (at < 1) fail(`--set takes <dial>=<value>, not ${pair}`)
      return [pair.slice(0, at), pair.slice(at + 1)]
    }),
  ),
}
const dials = configFrom({ params: new URLSearchParams(params) })
if (dials.problems.length > 0) fail(dials.problems.join("\n"))

const { manifest, finding } = readManifest(gameDir)
if (!manifest) {
  console.error(finding.problems.join("\n"))
  process.exit(1)
}

if (mode === "pilot" && manifest.pilot !== true) {
  console.error(`play: ${manifest.id} cannot play itself: its game.json does not declare "pilot": true`)
  process.exit(1)
}

const say = (line: string) => console.error(`  … ${line}`)
say("building")
const built = await buildAside(gameDir)
try {
  if (built.problems.length > 0) {
    console.error(built.problems.join("\n"))
    process.exitCode = 1
  } else {
    say(`playing: ${mode}`)
    const stand = await startStand(built.dir)
    try {
      const played = await play({
        stand,
        game: manifest.id,
        mode,
        seconds,
        seed,
        viewport: viewportOf(Number(size?.[1]), Number(size?.[2])),
        steps,
        params,
        record: values.sound === "on",
        every,
        out: resolve(values.out ?? join(gameDir, ".check", "play", `${mode}-${seed}`)),
        say,
      })
      const text = `${formatSummary(played.summary)}\n  kept in     ${played.out}`
      if (listing) {
        console.error(text)
        console.log(JSON.stringify(played.controls, null, 2))
      } else console.log(text)
      for (const problem of new Set(stand.network)) console.error(`  network: ${problem}`)
    } finally {
      await stand.shut()
    }
  }
} finally {
  built.remove()
}
