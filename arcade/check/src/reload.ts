// What a game keeps through being saved, started again and saved again. Pure.
//
// Two kinds of save are tried. A **full save** is the game's own: every field
// away from what a new child has, printed by `npm run full-save`. It is held to
// strictly: only what the game says may change does. The save **random play**
// left is held to loosely, since no one says which of its fields is a game in
// progress or a day that turned: a field is lost there when it goes back to a
// new child's value, or is gone.

import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { Json } from "../../kit/src/contract.ts"
import { isFile } from "./files.ts"

type Fields = ReadonlyMap<string, unknown>

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)

/** Every field by its path; a list is one field, and so is an empty box. */
export function fieldsOf(value: unknown, path = ""): Fields {
  if (!isRecord(value) || (Object.keys(value).length === 0 && path !== "")) return new Map([[path || "the save", value]])
  return new Map(Object.entries(value).flatMap(([key, entry]) => [...fieldsOf(entry, path ? `${path}.${key}` : key)]))
}

const text = (value: unknown) => JSON.stringify(value)
const short = (value: unknown) => {
  const all = text(value) ?? "nothing"
  return all.length > 40 ? `${all.slice(0, 40)}…` : all
}

/** The value at a path, or undefined. */
function at(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((within, key) => (isRecord(within) ? within[key] : undefined), value)
}

/** Whether a box that held this field was emptied whole: a game in progress that ended. */
function boxEnded(second: unknown, path: string): boolean {
  const keys = path.split(".")
  for (let depth = 1; depth < keys.length; depth++) if (at(second, keys.slice(0, depth).join(".")) === null) return true
  return false
}

/** What a list had and has no longer; a list of numbers of one length is compared place by place. */
function listLoss(was: readonly unknown[], now: readonly unknown[]): string | null {
  if (was.length === now.length && was.every((entry) => typeof entry === "number")) {
    const i = was.findIndex((entry, place) => (now[place] as number) < (entry as number))
    return i < 0 ? null : `${short(was[i])} in place ${i + 1} is ${short(now[i])}`
  }
  const left = now.map(text)
  const missing = was.filter((entry) => {
    const found = left.indexOf(text(entry))
    if (found >= 0) left.splice(found, 1)
    return found < 0
  })
  return missing.length === 0 ? null : `${missing.length} of ${was.length} gone, ${short(missing[0])} first`
}

/** What `second` lost of what random play left, given what a new child's save holds. */
export function lost(first: unknown, second: unknown, fresh: unknown): string[] {
  const after = fieldsOf(second)
  const blank = fieldsOf(fresh)
  const gone: string[] = []
  for (const [path, was] of fieldsOf(first)) {
    const now = after.get(path)
    if (text(now) === text(was)) continue
    // An empty box that filled up is no loss, and neither is a finished game cleared away.
    if (((isRecord(was) || Array.isArray(was)) && Object.keys(was).length === 0) || boxEnded(second, path)) continue
    if (now === undefined) {
      if (![...after.keys()].some((key) => key.startsWith(`${path}.`))) gone.push(`${path} was ${short(was)} and is gone`)
    } else if (text(now) === text(blank.get(path))) gone.push(`${path} was ${short(was)} and is ${short(now)} again`)
  }
  return gone
}

export type FullSave = {
  readonly save: Json
  /** Fields that change by themselves in a visit, by path; a name covers all inside it: a game in progress, a day, a seed. */
  readonly mayChange: readonly string[]
}

/** What `second` changed of a full save that it may not. A number may grow, and a list may gain. */
export function changed(full: FullSave, second: unknown): string[] {
  const after = fieldsOf(second)
  const free = (path: string) => full.mayChange.some((name) => path === name || path.startsWith(`${name}.`))
  const gone: string[] = []
  for (const [path, was] of fieldsOf(full.save)) {
    const now = after.get(path)
    if (free(path) || text(now) === text(was)) continue
    if (now === undefined) gone.push(`${path} was ${short(was)} and is gone`)
    else if (typeof was === "number" && typeof now === "number") {
      if (now < was) gone.push(`${path} was ${was} and is ${now}`)
    } else if (Array.isArray(was) && Array.isArray(now)) {
      const loss = listLoss(was, now)
      if (loss) gone.push(`${path}: ${loss}`)
    } else gone.push(`${path} was ${short(was)} and is ${short(now)}`)
  }
  return gone
}

/** The fields of a full save that hold what a new child's does, so losing them would not show. */
export function untried(full: FullSave, fresh: unknown): string[] {
  const own = fieldsOf(full.save)
  return [...fieldsOf(fresh)].filter(([path, blank]) => !/^(v|version)$/.test(path) && !full.mayChange.some((name) => path === name || path.startsWith(`${name}.`)) && own.has(path) && text(own.get(path)) === text(blank)).map(([path]) => path)
}

/** The game's full save, if its package.json has the script; or what is wrong with it. */
export function fullSave(gameDir: string): { readonly full: FullSave | null; readonly problems: readonly string[] } {
  const pkg = join(gameDir, "package.json")
  const scripts = isFile(pkg) ? (JSON.parse(readFileSync(pkg, "utf8")) as { scripts?: Record<string, unknown> }).scripts : undefined
  if (typeof scripts?.["full-save"] !== "string") return { full: null, problems: [] }
  const run = spawnSync("npm", ["run", "--silent", "full-save"], { cwd: gameDir, encoding: "utf8", timeout: 60_000 })
  if (run.error || run.status !== 0) {
    console.error("[check] the full save did not print", run.error ?? run.stderr)
    return { full: null, problems: [`npm run full-save failed: ${run.error?.message ?? run.stderr.trim().split("\n").slice(-3).join("\n")}`] }
  }
  try {
    const value = JSON.parse(run.stdout) as Partial<FullSave>
    const names = value.mayChange ?? []
    if (!isRecord(value.save) || !Array.isArray(names) || !names.every((name) => typeof name === "string")) return { full: null, problems: ['npm run full-save must print { "save": {...}, "mayChange": ["path"] }'] }
    return { full: { save: value.save as Json, mayChange: names }, problems: [] }
  } catch (error) {
    console.error("[check] the full save is not JSON", error)
    return { full: null, problems: ["npm run full-save did not print JSON alone"] }
  }
}
