// Every word a child can read in a game, read against what is not said to
// children (list.ts). For tests only: it reads the source from the disk.
//
// It finds words. It cannot find an innuendo made of plain words, a name that
// only sounds like something, a word in another language, or one drawn in a
// picture: a person still reads new lines aloud.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { extname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { NOT_SAID, NOT_SAID_TOGETHER } from "./list.ts"

export type Said = { readonly at: string; readonly text: string }

/** The words of a line that are not said, in small letters. */
export function unsaid(line: string): string[] {
  const plain = line.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'")
  // "He'll" is one word, and not the other one.
  const all = (plain.match(/[a-z]+(?:'[a-z]+)*/g) ?? []).map((w) => w.replace(/'s$/, ""))
  const found = all.filter((w) => NOT_SAID.has(w) || (w.endsWith("s") && NOT_SAID.has(w.slice(0, -1))))
  const joined = ` ${all.join(" ")} `
  return [...found, ...NOT_SAID_TOGETHER.filter((p) => joined.includes(` ${p} `))]
}

/** Every string and template in a TypeScript source, and the text between tags. What a template fills in is left as a gap. */
export function strings(source: string, tags = false): { readonly line: number; readonly text: string }[] {
  const out: { line: number; text: string }[] = []
  let line = 1
  let i = 0
  /** The last thing that was code: after a value a slash divides, after anything else it begins a pattern. */
  let last = ""
  /** For each round bracket still open: does it follow `if`, `for` or `while`? After such a one a slash begins a pattern. */
  const heads: boolean[] = []
  const decoded = (raw: string) =>
    raw.replace(/\\(?:u\{([0-9a-fA-F]+)\}|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|([\s\S]))/g, (_, a?: string, b?: string, c?: string, d?: string) => {
      const hex = a ?? b ?? c
      if (hex !== undefined) return String.fromCodePoint(Math.min(0x10ffff, Number.parseInt(hex, 16)))
      return d === undefined || /[ntr\n]/.test(d) ? " " : d
    })
  const template = () => {
    const from = line
    let text = ""
    i++
    while (i < source.length && source[i] !== "`") {
      if (source[i] === "\\") {
        text += source.slice(i, i + 2)
        i += 2
      } else if (source[i] === "$" && source[i + 1] === "{") {
        text += " … "
        i += 2
        code("}")
      } else {
        if (source[i] === "\n") line++
        text += source[i++]
      }
    }
    i++
    out.push({ line: from, text: decoded(text) })
  }
  const code = (until: string) => {
    let depth = 0
    while (i < source.length) {
      const c = source[i] as string
      if (c === until && depth === 0) {
        i++
        last = ")"
        return
      }
      if (c === "\n") {
        line++
        i++
      } else if (c === " " || c === "\t" || c === "\r") i++
      else if (c === "/" && source[i + 1] === "/") while (i < source.length && source[i] !== "\n") i++
      else if (c === "/" && source[i + 1] === "*") {
        const end = source.indexOf("*/", i + 2)
        const stop = end < 0 ? source.length : end + 2
        for (; i < stop; i++) if (source[i] === "\n") line++
      } else if (c === '"' || c === "'") {
        // In markup an apostrophe is only an apostrophe.
        const end = closing(c)
        if (end < 0) {
          i++
          continue
        }
        out.push({ line, text: decoded(source.slice(i + 1, end)) })
        i = end + 1
        last = ")"
      } else if (c === "`") {
        template()
        last = ")"
      } else if (c === "/" && !/[\w$)\]]/.test(last) && !(tags && (last === "<" || source[i + 1] === ">"))) {
        let inSet = false
        for (i++; i < source.length && source[i] !== "\n" && (inSet || source[i] !== "/"); i++) {
          if (source[i] === "\\") i++
          else if (source[i] === "[") inSet = true
          else if (source[i] === "]") inSet = false
        }
        i++
        last = ")"
      } else if (/[\w$]/.test(c)) {
        const word = /^[\w$]+/.exec(source.slice(i, i + 200))?.[0] ?? c
        i += word.length
        last = /^(if|for|while)$/.test(word) ? "head" : /^(return|case|typeof|in|of|else|do|void|delete)$/.test(word) ? "(" : "a"
      } else {
        if (c === "{") depth++
        if (c === "}") depth--
        if (c === "(") heads.push(last === "head")
        last = c === ")" && heads.pop() ? "(" : c
        i++
      }
    }
  }
  const closing = (quote: string): number => {
    for (let k = i + 1; k < source.length && source[k] !== "\n"; k++) {
      if (source[k] === "\\") k++
      else if (source[k] === quote) return k
    }
    return -1
  }
  code("")
  if (tags) {
    // Text follows a tag or a filled-in part. What is code between braces is read too, and does no harm.
    const plain = source.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, (c) => c.replace(/[^\n]/g, " "))
    for (const m of plain.matchAll(/[>}]([^<>{}]*[A-Za-z][^<>{}]*)(?=[<{])/g)) out.push({ line: source.slice(0, m.index).split("\n").length, text: m[1] as string })
  }
  return out
}

const SKIP = new Set(["node_modules", "dist", ".check", "tools"])

function* sources(path: string): Generator<string> {
  if (!statSync(path).isDirectory()) {
    if (!/\.test\.\w+$/.test(path) && [".ts", ".tsx", ".html", ".json"].includes(extname(path))) yield path
    return
  }
  for (const name of readdirSync(path)) if (!SKIP.has(name)) yield* sources(join(path, name))
}

/** A child sees words with a capital, or several together: a small word alone is a key in the code. */
const seen = (text: string) => /[A-Za-z]/.test(text) && /[A-Z]|\s/.test(text.trim())

/** Every line that can be shown, from the source under these places. Markup in a line is not read; `label="…"` in it is. */
export function shown(...places: readonly string[]): Said[] {
  const said: Said[] = []
  const add = (at: string, text: string) => {
    const labels = [...text.matchAll(/(?:aria-label|alt|title|placeholder)="([^"]*)"/g)].map((m) => m[1] as string)
    for (const t of [text.replace(/<[^>]*>/g, " "), ...labels]) if (seen(t)) said.push({ at, text: t.replace(/\s+/g, " ").trim() })
  }
  for (const place of places) {
    for (const file of sources(place)) {
      const source = readFileSync(file, "utf8")
      if (file.endsWith(".json")) {
        const walk = (v: unknown) => {
          if (typeof v === "string") add(file, v)
          else if (v !== null && typeof v === "object") Object.values(v).forEach(walk)
        }
        walk(JSON.parse(source))
      } else if (file.endsWith(".html")) add(file, source.replace(/<!--[\s\S]*?-->|<(script|style)[\s\S]*?<\/\1>/g, " "))
      else for (const s of strings(source, file.endsWith(".tsx"))) add(`${file}:${s.line}`, s.text)
    }
  }
  return said
}

export type Reading = {
  /** Words this game says all the same, each with its reason: `{ beaver: "the animal, drawn as one" }`. */
  readonly allow?: Readonly<Record<string, string>>
  /** Lines the game puts together from parts ("The Beavers"): read as a child reads them. */
  readonly also?: readonly string[]
  /** Fewer lines than this and the reader has lost its way. */
  readonly least?: number
}

export type Read = { readonly lines: number; readonly faults: readonly string[] }

/** Reads every shown line. A fault is a line with a word that is not said, or a leave that nothing needs. */
export function readWords(places: readonly string[], reading: Reading = {}): Read {
  const { allow = {}, also = [], least = 20 } = reading
  const lines = [...shown(...places), ...also.map((text) => ({ at: "put together", text }))]
  const used = new Set<string>()
  const faults: string[] = []
  for (const { at, text } of lines) {
    for (const word of unsaid(text)) {
      const name = word in allow ? word : word.replace(/s$/, "")
      if (name in allow) used.add(name)
      else faults.push(`"${word}" is not said to children: ${at}: ${text}`)
    }
  }
  for (const [word, why] of Object.entries(allow)) {
    if (why.trim() === "") faults.push(`"${word}" is allowed without a reason`)
    if (!used.has(word)) faults.push(`"${word}" is allowed and said nowhere: take the leave away`)
  }
  if (lines.length < least) faults.push(`${lines.length} lines read: a game says more`)
  return { lines: lines.length, faults }
}

/** The places of a game's own words, from its test: `gameWords(import.meta.url)` in `src/words.test.ts`. */
export function gameWords(test: string): string[] {
  const src = fileURLToPath(new URL(".", test))
  return [src, join(src, "..", "game.json"), join(src, "..", "index.html")].filter((p) => existsSync(p))
}
