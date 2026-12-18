#!/usr/bin/env node
// The arcade's development host.
//
//   node arcade/devhost/bin/devhost.ts <game dir> [--watch] [--port 4400]
//
// Builds the game once (or keeps building it, with --watch, reloading the page
// after each build), then serves the host page at http://127.0.0.1:<port>/.

import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"

import { startDevhost } from "../src/server.ts"

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { watch: { type: "boolean", default: false }, port: { type: "string", default: "4400" } },
})
const gameDir = resolve(positionals[0] ?? ".")
if (!existsSync(join(gameDir, "game.json"))) {
  console.error(`devhost: ${gameDir} has no game.json`)
  process.exit(2)
}

if (!values.watch) {
  const build = spawnSync("npm", ["run", "build"], { cwd: gameDir, stdio: "inherit" })
  if (build.status !== 0) {
    console.error("devhost: the game did not build")
    process.exit(1)
  }
}

const host = await startDevhost({ gameDir, port: Number(values.port), watch: values.watch })
console.log(`devhost: ${host.url}`)

const stop = () => {
  void host.close().then(() => process.exit(0))
}
process.on("SIGINT", stop)
process.on("SIGTERM", stop)
