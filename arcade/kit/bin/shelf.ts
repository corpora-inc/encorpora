// The shelf: every game fit to ship, built, in one directory a host serves.
//
//     node arcade/kit/bin/shelf.ts <games dir> <out dir> [--lean]
//     npm run shelf -- <out dir>        from arcade/kit: the arcade's own games
//
// The kit does not know where games live: it is told, as `check` and the
// development host are told which game to run. For each `<games dir>/<id>/`
// whose game.json is valid and whose stage a
// shelf carries (`onShelf`: never the sample, never a retired game), the
// command builds the game (`npm ci` first when it has no node_modules) and
// writes:
//
//     <out>/<id>/<hash>/…        the built files (dist/) and the manifest's media
//     <out>/shelf.json            { schema, games: [{ id, hash, entry, manifest }] }
//
// `hash` is the files' own content hash, so a path names one build forever:
// a host may cache it for good, and a new build is a new path, with no release
// of the host. Earlier builds in <out> are left alone (a page open on one
// keeps working); shelf.json names only the newest. A game that does not
// build stops the command: a shelf is never written with a game missing.

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import type { GameManifest } from "../src/manifest.ts"
import { isInsidePath, onShelf, parseManifest } from "../src/manifest.ts"

export const SHELF_SCHEMA = 1
/** Hex characters of the content hash a path carries. */
export const HASH_LENGTH = 20

export type ShelfGame = {
  readonly id: string
  /** The content hash of the game's directory on the shelf. */
  readonly hash: string
  /** The document to frame, relative to the shelf: `<id>/<hash>/index.html`. */
  readonly entry: string
  readonly manifest: GameManifest
}
export type Shelf = { readonly schema: typeof SHELF_SCHEMA; readonly games: readonly ShelfGame[] }

/** Every file under `dir`, as sorted paths relative to it. */
export function filesUnder(dir: string): string[] {
  const found: string[] = []
  const walk = (at: string) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const path = join(at, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile()) found.push(relative(dir, path).split(sep).join("/"))
    }
  }
  walk(dir)
  return found.sort()
}

/** The hash of a directory: every path and its bytes, in order. */
export function contentHash(dir: string): string {
  const hash = createHash("sha256")
  for (const file of filesUnder(dir)) {
    hash.update(file)
    hash.update("\0")
    hash.update(readFileSync(join(dir, file)))
    hash.update("\0")
  }
  return hash.digest("hex").slice(0, HASH_LENGTH)
}

export type Candidate = { readonly dir: string; readonly manifest: GameManifest }

/** The games under `games` a shelf carries, by id. A game.json that does not parse stops it. */
export function candidates(games: string): Candidate[] {
  const found: Candidate[] = []
  for (const entry of readdirSync(games, { withFileTypes: true })) {
    const dir = join(games, entry.name)
    if (!entry.isDirectory() || !existsSync(join(dir, "game.json"))) continue
    const parsed = parseManifest(JSON.parse(readFileSync(join(dir, "game.json"), "utf8")))
    if (!parsed.ok) throw new Error(`${entry.name}/game.json: ${parsed.problems.join("; ")}`)
    if (parsed.manifest.id !== entry.name) throw new Error(`${entry.name}/game.json: id ${parsed.manifest.id} is not the directory's name`)
    if (onShelf(parsed.manifest)) found.push({ dir, manifest: parsed.manifest })
  }
  return found.sort((a, b) => a.manifest.id.localeCompare(b.manifest.id))
}

/** Build one game into its dist/. */
export function build(dir: string): string {
  const run = (args: string[]) => {
    const done = spawnSync("npm", args, { cwd: dir, stdio: "inherit" })
    if (done.status !== 0) throw new Error(`npm ${args.join(" ")} failed in ${dir}`)
  }
  if (!existsSync(join(dir, "node_modules"))) run(["ci", "--no-audit", "--no-fund"])
  run(["run", "build"])
  return join(dir, "dist")
}

/**
 * Put one built game on the shelf: its dist/ and its media in a staging
 * directory, hashed, then moved to `<out>/<id>/<hash>/`.
 */
export function place(out: string, game: Candidate, dist: string): ShelfGame {
  const { manifest } = game
  if (!existsSync(join(dist, "index.html"))) throw new Error(`${manifest.id}: the build wrote no index.html`)
  const staging = join(out, `.staging-${manifest.id}`)
  rmSync(staging, { recursive: true, force: true })
  for (const file of filesUnder(dist)) {
    mkdirSync(dirname(join(staging, file)), { recursive: true })
    copyFileSync(join(dist, file), join(staging, file))
  }
  for (const media of [manifest.media.image, manifest.media.clip]) {
    if (media === undefined) continue
    if (!isInsidePath(media)) throw new Error(`${manifest.id}: media ${media} is outside the game`)
    const from = join(game.dir, media)
    if (!existsSync(from) || !statSync(from).isFile()) throw new Error(`${manifest.id}: media ${media} is missing`)
    if (existsSync(join(staging, media))) continue
    mkdirSync(dirname(join(staging, media)), { recursive: true })
    copyFileSync(from, join(staging, media))
  }
  const hash = contentHash(staging)
  const target = join(out, manifest.id, hash)
  if (existsSync(target)) rmSync(staging, { recursive: true })
  else {
    mkdirSync(dirname(target), { recursive: true })
    renameSync(staging, target)
  }
  return { id: manifest.id, hash, entry: `${manifest.id}/${hash}/index.html`, manifest }
}

/**
 * Build every game a shelf carries and write the shelf. `lean`: once a game is
 * placed, the dependencies this build installed for it are removed, so the
 * games' node_modules never sit on disk together (an image build, where disk
 * is short). Dependencies that were there before the build are left alone.
 */
export function writeShelf(
  out: string,
  options: { games: string; build?: (dir: string) => string; lean?: boolean },
): Shelf {
  mkdirSync(out, { recursive: true })
  const games = candidates(options.games).map((game) => {
    const modules = join(game.dir, "node_modules")
    const installedBefore = existsSync(modules)
    const placed = place(out, game, (options.build ?? build)(game.dir))
    if (options.lean && !installedBefore) rmSync(modules, { recursive: true, force: true })
    return placed
  })
  const shelf: Shelf = { schema: SHELF_SCHEMA, games }
  const temporary = join(out, ".shelf.json")
  writeFileSync(temporary, `${JSON.stringify(shelf, null, 2)}\n`)
  renameSync(temporary, join(out, "shelf.json"))
  return shelf
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const lean = args.includes("--lean")
  const [games, out] = args.filter((arg) => arg !== "--lean")
  if (!games || !out) {
    console.error("usage: node arcade/kit/bin/shelf.ts <games dir> <out dir> [--lean]")
    process.exit(2)
  }
  const shelf = writeShelf(resolve(out), { games: resolve(games), lean })
  for (const game of shelf.games) console.log(`${game.entry}  ${game.manifest.title}`)
  console.log(`${resolve(out, "shelf.json")}: ${shelf.games.length} games`)
}
