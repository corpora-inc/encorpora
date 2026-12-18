#!/usr/bin/env node
// The host page as plain static files in dist/: every module it loads, with
// its types stripped and its imports pointed at .js. The server strips types
// as it serves, so nothing needs this to run the host; building it proves each
// module the page loads strips cleanly, and leaves a copy any static server
// can serve (without a game: /game/ and /game.json are the server's).

import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { stripTypeScriptTypes } from "node:module"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import { MODULE_DIRS, ROOT } from "../src/server.ts"

const dist = fileURLToPath(new URL("../dist", import.meta.url))
const NODE_ONLY = new Set(["arcade/devhost/src/server.ts"])

rmSync(dist, { recursive: true, force: true })
let count = 0
for (const dir of MODULE_DIRS) {
  for (const entry of readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })) {
    const file = join(entry.parentPath, entry.name)
    const path = relative(ROOT, file)
    if (!entry.isFile() || !file.endsWith(".ts") || file.endsWith(".test.ts") || NODE_ONLY.has(path)) continue
    const code = stripTypeScriptTypes(readFileSync(file, "utf8"), { mode: "strip" }).replace(
      /((?:from|import)\s*["'][^"']+)\.ts(["'])/g,
      "$1.js$2",
    )
    const out = join(dist, "src", path.replace(/\.ts$/, ".js"))
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, code)
    count++
  }
}
const page = readFileSync(fileURLToPath(new URL("../src/page.html", import.meta.url)), "utf8")
writeFileSync(join(dist, "index.html"), page.replace("/src/arcade/devhost/src/page.ts", "/src/arcade/devhost/src/page.js"))
console.log(`devhost: ${count} modules and the page in dist/`)
