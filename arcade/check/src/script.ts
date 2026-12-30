// A script an auditor writes to play a game by hand: a JSON list of steps,
// each a short line, or `{ "at": seconds, "do": "a line" }` to wait for a
// moment of the run first.

import { type Config, DEFAULTS } from "../../devhost/src/config.ts"
import type { Json } from "../../kit/src/contract.ts"

export type Step = { readonly at?: number; readonly line: string } & (
  | { readonly do: "tap" | "double-tap"; readonly x: number; readonly y: number }
  | { readonly do: "press"; readonly x: number; readonly y: number; readonly seconds: number }
  | { readonly do: "drag"; readonly x: number; readonly y: number; readonly toX: number; readonly toY: number; readonly seconds: number }
  | { readonly do: "key"; readonly key: string; readonly seconds: number }
  | { readonly do: "wait"; readonly seconds: number }
  | { readonly do: "tapText" | "waitText"; readonly text: string }
  | { readonly do: "screenshot" | "controls"; readonly name: string }
  | { readonly do: "resize"; readonly width: number; readonly height: number }
  | { readonly do: "set"; readonly dials: Partial<Config> }
  | { readonly do: "seedSave"; readonly data: Json }
  | { readonly do: "pause" | "resume" | "time-up" | "reload" }
)

/** Every step, as the README and an error show it. */
export const STEPS = [
  "tap <x> <y>",
  "double-tap <x> <y>",
  "press <x> <y> [seconds]",
  "drag <x> <y> <to x> <to y> [seconds]",
  "key <name> [seconds held]",
  "wait <seconds>",
  "tapText <words>",
  "waitText <words>",
  "screenshot <name>",
  "controls <name>",
  "resize <width>x<height>",
  "set <JSON of the host's dials>",
  "seedSave <JSON>",
  "pause",
  "resume",
  "time-up",
  "reload",
] as const

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/

function parseLine(line: string): Step | string {
  const [verb = "", ...words] = line.trim().split(/\s+/)
  const rest = line.trim().slice(verb.length).trim()
  const numbers = words.map(Number)
  const fractions = (count: number) => numbers.length >= count && numbers.slice(0, count).every((value) => value >= 0 && value <= 1)
  const seconds = (at: number, fallback: number) => (numbers[at] === undefined ? fallback : numbers[at])
  const bad = `"${line}": write ${STEPS.filter((step) => step.split(" ")[0] === verb).join(" or ") || `one of: ${STEPS.join("; ")}`}`
  const [x = 0, y = 0, toX = 0, toY = 0] = numbers
  switch (verb) {
    case "tap":
    case "double-tap":
      return fractions(2) && words.length === 2 ? { line, do: verb, x, y } : `${bad}, x and y from 0 to 1`
    case "press": {
      const held = seconds(2, 0.8)
      return fractions(2) && words.length <= 3 && held > 0 && held <= 30 ? { line, do: verb, x, y, seconds: held } : `${bad}, x and y from 0 to 1`
    }
    case "drag": {
      const taken = seconds(4, 0.4)
      return fractions(4) && words.length <= 5 && taken > 0 && taken <= 30 ? { line, do: verb, x, y, toX, toY, seconds: taken } : `${bad}, places from 0 to 1`
    }
    case "key": {
      const held = words[1] === undefined ? 0.06 : Number(words[1])
      return words[0] && words.length <= 2 && held > 0 && held <= 60 ? { line, do: verb, key: words[0], seconds: held } : bad
    }
    case "wait":
      return words.length === 1 && x >= 0 && x <= 3_600 ? { line, do: verb, seconds: x } : bad
    case "tapText":
    case "waitText": {
      const text = rest.replace(/^"(.*)"$/, "$1")
      return text ? { line, do: verb, text } : bad
    }
    case "screenshot":
    case "controls":
      return NAME.test(rest) ? { line, do: verb, name: rest } : `${bad}, a name of letters, digits, dots and hyphens`
    case "resize": {
      const size = /^(\d{3,4})x(\d{3,4})$/.exec(rest)
      return size ? { line, do: verb, width: Number(size[1]), height: Number(size[2]) } : bad
    }
    case "set":
    case "seedSave": {
      let value: unknown
      try {
        value = JSON.parse(rest)
      } catch (error) {
        console.warn(`[play] not JSON: ${rest}`, error)
        return bad
      }
      if (verb === "seedSave") return { line, do: verb, data: value as Json }
      if (typeof value !== "object" || value === null || Array.isArray(value)) return bad
      const unknown = Object.keys(value).filter((key) => !(key in DEFAULTS))
      return unknown.length > 0 ? `"${line}": the host has no dial ${unknown.join(", ")}; its dials are ${Object.keys(DEFAULTS).join(", ")}` : { line, do: verb, dials: value as Partial<Config> }
    }
    case "pause":
    case "resume":
    case "time-up":
    case "reload":
      return words.length === 0 ? { line, do: verb } : bad
    default:
      return bad
  }
}

export function parseScript(input: unknown): { readonly steps: readonly Step[]; readonly problems: readonly string[] } {
  if (!Array.isArray(input)) return { steps: [], problems: ["a script is a JSON list of steps"] }
  const steps: Step[] = []
  const problems: string[] = []
  input.forEach((entry: unknown, i) => {
    const timed = typeof entry === "object" && entry !== null ? (entry as { at?: unknown; do?: unknown }) : null
    const line = timed ? timed.do : entry
    if (typeof line !== "string" || (timed && typeof timed.at !== "number")) {
      problems.push(`step ${i + 1}: write a line, or { "at": seconds, "do": "a line" }`)
      return
    }
    const step = parseLine(line)
    if (typeof step === "string") problems.push(`step ${i + 1}: ${step}`)
    else steps.push(timed ? { ...step, at: timed.at as number } : step)
  })
  return { steps, problems }
}
