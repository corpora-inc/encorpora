#!/usr/bin/env node
// The arcade's own lint rules, the ones a general linter does not know:
//
//   no-dialog       no window.alert, confirm or prompt: the host draws every dialog.
//   catch-logs      every catch logs (console.error or console.warn) or rethrows.
//   safe-area-env   never read env(safe-area-inset-*): it is zero in a framed game.
//                   Use --arcade-safe-* or settings.safeArea.
//   manifest        a game.json in the directory itself is valid (src/manifest.ts).
//
//     node arcade/kit/bin/rules.ts <dir>
//     node arcade/kit/bin/rules.ts --host <dir>
//
// --host is for a host's own page, outside every game's frame (the development
// host): safe-area-env does not apply there, since reading the device's insets
// and passing them to the game is the host's job. The other rules do.
//
// Skips node_modules, dist, .check, fixtures (the check's deliberately broken
// games) and test files, which hold the bad examples their tests need.

import { existsSync, readFileSync, readdirSync } from "node:fs"
import { extname, join, relative } from "node:path"

import { parseManifest } from "../src/manifest.ts"

export type Finding = { readonly file: string; readonly line: number; readonly rule: string; readonly message: string }

const SKIP = new Set(["node_modules", "dist", ".check", "fixtures"])
const EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".html", ".css"])

/** The source with comments blanked out, line breaks kept so positions still match. */
function withoutComments(source: string, file: string): string {
  const blank = (text: string) => text.replace(/[^\n]/g, " ")
  let out = source.replace(/\/\*[\s\S]*?\*\//g, blank)
  if (extname(file) === ".html") out = out.replace(/<!--[\s\S]*?-->/g, blank)
  if (extname(file) !== ".css") out = out.replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (_, lead: string) => `${lead} `)
  return out
}

/** The text between the bracket at `open` and its partner, or null. */
function enclosed(source: string, open: number): string | null {
  const pairs: Record<string, string> = { "{": "}", "(": ")" }
  const start = source[open]
  if (start === undefined || !(start in pairs)) return null
  const stack: string[] = [pairs[start] as string]
  let quote: string | null = null
  for (let i = open + 1; i < source.length; i++) {
    const c = source[i] as string
    if (quote) {
      if (c === "\\") i++
      else if (c === quote) quote = null
      continue
    }
    if (c === '"' || c === "'" || c === "`") quote = c
    else if (c in pairs) stack.push(pairs[c] as string)
    else if (c === stack[stack.length - 1]) {
      stack.pop()
      if (stack.length === 0) return source.slice(open + 1, i)
    }
  }
  return null
}

const LOGS = /console\.(error|warn)\s*\(|\bthrow\b/

/** Where the code runs: in a game's frame (every rule), or a host's own page. */
export type Place = "game" | "host"

export function checkSource(file: string, source: string, place: Place = "game"): Finding[] {
  const findings: Finding[] = []
  const code = withoutComments(source, file)
  const lineOf = (index: number) => code.slice(0, index).split("\n").length
  const add = (index: number, rule: string, message: string) => findings.push({ file, line: lineOf(index), rule, message })

  for (const match of code.matchAll(/(?<![.\w$])(?:(?:window|globalThis|self)\.)?(alert|confirm|prompt)\s*\(/g)) {
    add(match.index, "no-dialog", `${match[1]}() is a browser dialog: the host draws every dialog`)
  }

  if (extname(file) !== ".css" && extname(file) !== ".html") {
    for (const match of code.matchAll(/\bcatch\s*(\([^)]*\))?\s*\{/g)) {
      const body = enclosed(code, match.index + match[0].length - 1)
      if (body !== null && !LOGS.test(body)) add(match.index, "catch-logs", "this catch neither logs nor rethrows")
    }
    for (const match of code.matchAll(/\.catch\s*\(/g)) {
      const body = enclosed(code, match.index + match[0].length - 1)
      if (body !== null && !LOGS.test(body)) add(match.index, "catch-logs", "this .catch neither logs nor rethrows")
    }
  }

  if (place === "game") for (const match of code.matchAll(/env\(\s*safe-area-inset/g)) {
    add(match.index, "safe-area-env", "the env() safe-area insets are zero in a framed game: use var(--arcade-safe-*) or settings.safeArea")
  }
  return findings
}

function* files(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* files(path)
    else if (EXTENSIONS.has(extname(entry.name)) && !/\.test\.[a-z]+$/.test(entry.name)) yield path
  }
}

/** A game's own game.json, so that a pitch too long is found by the first `npm run lint` and not by CI. */
export function checkManifest(dir: string): Finding[] {
  const path = join(dir, "game.json")
  if (!existsSync(path)) return []
  const bad = (message: string): Finding => ({ file: "game.json", line: 1, rule: "manifest", message })
  try {
    const parsed = parseManifest(JSON.parse(readFileSync(path, "utf8")))
    return parsed.ok ? [] : parsed.problems.map(bad)
  } catch (error) {
    console.error("[rules] game.json is not JSON", error)
    return [bad("game.json is not JSON")]
  }
}

export function checkDirectory(dir: string, place: Place = "game"): Finding[] {
  const findings: Finding[] = checkManifest(dir)
  for (const file of files(dir)) findings.push(...checkSource(relative(dir, file), readFileSync(file, "utf8"), place))
  return findings
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const place: Place = args.includes("--host") ? "host" : "game"
  const dir = args.find((arg) => arg !== "--host") ?? "."
  const findings = checkDirectory(dir, place)
  for (const finding of findings) console.error(`${finding.file}:${finding.line}  ${finding.rule}  ${finding.message}`)
  if (findings.length > 0) process.exitCode = 1
}
