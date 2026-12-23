#!/usr/bin/env node
// Start a game on the parts: a small whole one, to be replaced piece by piece.
//
//     node arcade/parts/bin/new-game.ts <id> "<Title>"
//
// Copies ../starter to arcade/games/<id>/ under the new name. The starter
// stands at the same depth as a game, so its imports need no change.

import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { basename, extname, join } from "node:path"
import { fileURLToPath } from "node:url"

export const STARTER = fileURLToPath(new URL("../starter", import.meta.url))
const GAMES = fileURLToPath(new URL("../../games", import.meta.url))
const TEXT = new Set([".ts", ".json", ".html", ".css", ".md", ".svg"])
const SKIP = new Set(["node_modules", "dist", ".check"])

/** What is wrong with a name, or `null`. */
export function nameFault(id: string, title: string): string | null {
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id) || id.length > 40) return `"${id}" is not an id: lower-case words joined by hyphens`
  if (id === "starter") return "the starter keeps its own name"
  if (title.trim() === "" || title.length > 40) return "a title has 1 to 40 characters"
  if (/["\\<>&`$]/.test(title)) return `a title cannot have " \\ < > & \` or $`
  return null
}

export function newGame(id: string, title: string, games = GAMES): string {
  const fault = nameFault(id, title)
  if (fault) throw new Error(fault)
  const dir = join(games, id)
  if (existsSync(dir)) throw new Error(`${dir} is there already`)
  cpSync(STARTER, dir, { recursive: true, filter: (from) => !SKIP.has(basename(from)) })
  const rename = (at: string) => {
    for (const name of readdirSync(at)) {
      const path = join(at, name)
      if (statSync(path).isDirectory()) rename(path)
      else if (TEXT.has(extname(name))) writeFileSync(path, readFileSync(path, "utf8").replace(/arcade\/parts\/starter/g, () => `arcade/games/${id}`).replace(/\bStarter\b/g, () => title).replace(/\bstarter\b/g, id))
    }
  }
  rename(dir)
  return dir
}

if (import.meta.main) {
  const [id = "", title = ""] = process.argv.slice(2)
  try {
    const dir = newGame(id, title)
    console.log(`${dir}\n\n  cd ${dir}\n  npm ci            the arcade's shared tools, if they are not there yet\n  npm run dev       play it at http://127.0.0.1:4400/\n  npm run accept    the acceptance check\n\nThen README.md, "Before it is a game of its own".`)
  } catch (error) {
    console.error(`new-game: ${error instanceof Error ? error.message : String(error)}\n\n  node arcade/parts/bin/new-game.ts <id> "<Title>"`)
    process.exitCode = 1
  }
}
