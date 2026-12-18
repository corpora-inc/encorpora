// The rules a game's files settle without a browser: its manifest, the size of
// what it ships, and whether it reads the safe-area insets through env().

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { basename, extname, join, relative } from "node:path"
import { gzipSync } from "node:zlib"

import { checkSource } from "../../kit/bin/rules.ts"
import { type GameManifest, parseManifest } from "../../kit/src/manifest.ts"

export type Finding = { readonly ok: boolean; readonly detail: string; readonly problems: readonly string[] }

/** Every file under `dir`, as paths relative to it. */
export function walk(dir: string, skip: ReadonlySet<string> = new Set()): string[] {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = relative(dir, join(entry.parentPath, entry.name))
    if (!entry.isFile() || path.split(/[\\/]/).some((part) => skip.has(part))) continue
    out.push(path)
  }
  return out.sort()
}

export function gzipBytes(file: string): number {
  return gzipSync(readFileSync(file), { level: 9 }).length
}

export function kb(bytes: number): string {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(2)} MB` : `${(bytes / 1000).toFixed(1)} kB`
}

export function readManifest(gameDir: string): { manifest: GameManifest | null; finding: Finding } {
  const path = join(gameDir, "game.json")
  if (!existsSync(path)) return { manifest: null, finding: { ok: false, detail: "", problems: ["there is no game.json"] } }
  let json: unknown
  try {
    json = JSON.parse(readFileSync(path, "utf8"))
  } catch (error) {
    console.error("[check] game.json is not JSON", error)
    return { manifest: null, finding: { ok: false, detail: "", problems: [`game.json is not JSON: ${String(error)}`] } }
  }
  const parsed = parseManifest(json)
  if (!parsed.ok) return { manifest: null, finding: { ok: false, detail: "", problems: parsed.problems.map((p) => `game.json: ${p}`) } }
  const manifest = parsed.manifest
  const problems: string[] = []
  if (manifest.id !== basename(gameDir)) problems.push(`game.json: id is ${manifest.id}, but the game's directory is ${basename(gameDir)}`)
  for (const media of [manifest.media.image, manifest.media.clip]) {
    if (media !== undefined && !existsSync(join(gameDir, media))) problems.push(`game.json: media ${media} is not in the game's directory`)
  }
  return { manifest, finding: { ok: problems.length === 0, detail: `${manifest.title} ${manifest.version}`, problems } }
}

/** The total the game ships, compressed, against its budget. */
export function totalSize(dist: string, budget: number): Finding & { bytes: number } {
  const bytes = walk(dist).reduce((sum, file) => sum + gzipBytes(join(dist, file)), 0)
  const ok = bytes <= budget
  return {
    ok,
    bytes,
    detail: `total ${kb(bytes)} of ${kb(budget)} (all of dist/)`,
    problems: ok ? [] : [`everything in dist/ is ${kb(bytes)} compressed, over the ${kb(budget)} budget (raise it in game.json with a reason)`],
  }
}

const TEXT = new Set([".js", ".mjs", ".css", ".html", ".svg", ".json"])
const READS_INSETS = /(?:env|constant)\(\s*safe-area-inset/

/** The env() safe-area insets are zero in a framed game: neither the source nor the build may read them. */
export function safeArea(gameDir: string): Finding {
  const problems: string[] = []
  const dist = join(gameDir, "dist")
  for (const file of walk(dist)) {
    if (TEXT.has(extname(file)) && READS_INSETS.test(readFileSync(join(dist, file), "utf8"))) {
      problems.push(`dist/${file} reads the safe-area insets through env(): use var(--arcade-safe-*) or settings.safeArea`)
    }
  }
  for (const file of walk(gameDir, new Set(["node_modules", "dist", ".check"]))) {
    if (![".ts", ".tsx", ".js", ".mjs", ".css", ".html"].includes(extname(file)) || /\.test\.[a-z]+$/.test(file)) continue
    for (const finding of checkSource(file, readFileSync(join(gameDir, file), "utf8"))) {
      if (finding.rule === "safe-area-env") problems.push(`${file}:${finding.line} reads the safe-area insets through env()`)
    }
  }
  return { ok: problems.length === 0, detail: "", problems }
}

export function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile()
}
