#!/usr/bin/env node
// Serves the arcade's own source to a browser with the types taken out as it
// goes: no build. The render (`render.ts`) runs on it, and it is the quick way
// into the listening room while writing a score.
//
//   node arcade/parts/music/bin/serve.ts [--port 4520] [--host 127.0.0.1]

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { stripTypeScriptTypes } from "node:module"
import { basename, extname, join, normalize, relative } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"

/** arcade/ */
export const ROOT = fileURLToPath(new URL("../../../", import.meta.url))
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".ts": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" }

/** Every score there is, as paths from arcade/: the ones here, and each game's `src/music.ts` (or `src/game/music.ts`), if it exports SCORE. */
export function scoreFiles(): string[] {
  const here = "parts/music/scores"
  const own = readdirSync(join(ROOT, here)).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts")).map((f) => `${here}/${f}`)
  const games = readdirSync(join(ROOT, "games")).flatMap((g) => [`games/${g}/src/music.ts`, `games/${g}/src/game/music.ts`]).filter((f) => existsSync(join(ROOT, f)) && /export const SCORE\b/.test(readFileSync(join(ROOT, f), "utf8")))
  return [...own, ...games].sort()
}
/** A module that has them all, for the room, with every one of a file that holds several (`ALL`). Read afresh at each load; one with a mistake in it is named in the console and does not keep the others from being heard. */
export const scoresModule = (from: string): string =>
  `const read = (file, of, get) => get().then((m) => (m.ALL ?? (m.SCORE ? [m.SCORE] : [])).map((score, i, all) => ({ of: all.length > 1 ? \`\${of}, \${i + 1} of \${all.length}\` : of, score }))).catch((error) => { console.error(file, error); return [] })
export const SCORES = (await Promise.all([
${scoreFiles().map((f) => `  read(${JSON.stringify(f)}, ${JSON.stringify(f.startsWith("games/") ? f.split("/")[1] : basename(f, ".ts"))}, () => import(${JSON.stringify(from + f)})),`).join("\n")}
])).flat()\n`

export function serve(port: number, host = "127.0.0.1"): Promise<{ readonly server: Server; readonly port: number }> {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname))
    const say = (code: number, type: string, body: string | Buffer) => {
      res.writeHead(code, { "content-type": type, "cache-control": "no-store" })
      res.end(body)
    }
    if (path === "/") {
      res.writeHead(302, { location: "/parts/music/room/" })
      return res.end()
    }
    if (path === "/parts/music/room/scores.gen.ts") return say(200, "text/javascript", scoresModule("/"))
    let file = join(ROOT, path)
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html")
    if (relative(ROOT, file).startsWith("..") || !existsSync(file)) return say(404, "text/plain", "not here")
    const ext = extname(file)
    const body = readFileSync(file)
    if (ext !== ".ts") return say(200, TYPES[ext] ?? "application/octet-stream", body)
    try {
      say(200, "text/javascript", stripTypeScriptTypes(body.toString("utf8")))
    } catch (error) {
      console.error(path, error)
      say(500, "text/plain", String(error))
    }
  })
  return new Promise((done) => {
    server.listen(port, host, () => {
      const at = server.address()
      done({ server, port: typeof at === "object" && at ? at.port : port })
    })
  })
}

if (import.meta.main) {
  // Node says once that taking types out is new; that is all this file does.
  process.removeAllListeners("warning")
  const { values } = parseArgs({ options: { port: { type: "string", default: "4520" }, host: { type: "string", default: "127.0.0.1" } } })
  const { port } = await serve(Number(values.port), values.host)
  console.log(`The listening room: http://${values.host}:${port}/parts/music/room/`)
}
