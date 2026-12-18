#!/usr/bin/env node
// The arcade's development host.
//
//   node arcade/devhost/bin/devhost.ts <game dir> [--watch] [--port 4400] [--play] [--host 0.0.0.0]
//
// Builds the game once (or keeps building it, with --watch, reloading the page
// after each build), then serves the host page at http://127.0.0.1:<port>/.
// --play makes the player's page the default (`/?play=1`); --host listens on
// another address, 0.0.0.0 for a phone on the same network.

import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"

import { isLoopback, startDevhost } from "../src/server.ts"

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    watch: { type: "boolean", default: false },
    port: { type: "string", default: "4400" },
    play: { type: "boolean", default: false },
    host: { type: "string", default: "127.0.0.1" },
  },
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

const host = await startDevhost({ gameDir, port: Number(values.port), watch: values.watch, play: values.play, host: values.host })
const page = values.play ? "" : "?play=1"
console.log(values.play ? `devhost: ${host.url}` : `devhost: ${host.url}   (the player's page: ${host.url}?play=1)`)
for (const url of host.lanUrls) console.log(`devhost: on a phone on the same network, open ${url}${page}`)
if (!isLoopback(values.host)) {
  console.log(`devhost: listening on ${values.host}: anyone on that network can open and play this page`)
  if (host.lanUrls.length === 0) console.log("devhost: this machine has no network address to give a phone")
}

const stop = () => {
  void host.close().then(() => process.exit(0))
}
process.on("SIGINT", stop)
process.on("SIGTERM", stop)
