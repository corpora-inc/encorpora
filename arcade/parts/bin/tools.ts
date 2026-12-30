#!/usr/bin/env node
// Install the arcade's shared tools (arcade/package.json) if they are not
// there yet, or are older than their lock file. A game made by `new-game`
// runs this from its own `postinstall`, so `npm ci` in the game is all that
// anyone, CI or the shelf's build has to know. One install at a time: others
// wait for the one that is running.
//
//     node arcade/parts/bin/tools.ts

import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, rmdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const ARCADE = fileURLToPath(new URL("../..", import.meta.url))
const MARK = join(ARCADE, "node_modules", ".package-lock.json")
const HOLD = join(ARCADE, ".installing")
/** An install that has run this long has died. */
const STALE_MS = 10 * 60_000

const ready = () => existsSync(MARK) && statSync(MARK).mtimeMs >= statSync(join(ARCADE, "package-lock.json")).mtimeMs

function hold(): boolean {
  try {
    mkdirSync(HOLD)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
    return false
  }
}

while (!ready()) {
  if (!hold()) {
    if (existsSync(HOLD) && Date.now() - statSync(HOLD).mtimeMs > STALE_MS) rmdirSync(HOLD)
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500)
    continue
  }
  try {
    if (ready()) break
    console.log("arcade: installing the shared tools")
    // Without the variables npm sets for the script that called this one.
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^npm_(config_prefix|config_local_prefix|package_|lifecycle_)/.test(key)))
    const done = spawnSync("npm", ["ci", "--no-audit", "--no-fund"], { cwd: ARCADE, stdio: "inherit", env })
    if (done.status !== 0) {
      process.exitCode = 1
      break
    }
  } finally {
    rmdirSync(HOLD)
  }
}
