#!/usr/bin/env node
// Builds the listening room as static files: open them from any server.
//
//   node arcade/parts/music/bin/build-room.ts [--out dir]     arcade/parts/music/room/dist

import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"

import { build } from "vite"

import { ROOT, scoresModule } from "./serve.ts"

const { values } = parseArgs({ options: { out: { type: "string", default: fileURLToPath(new URL("../room/dist", import.meta.url)) } } })
await build({
  root: fileURLToPath(new URL("../room", import.meta.url)),
  configFile: false,
  // Relative, so it can be served from any path.
  base: "./",
  build: { outDir: values.out, emptyOutDir: true, target: "es2022" },
  plugins: [{ name: "every-score", enforce: "pre", load: (id: string) => (id.endsWith("/room/scores.gen.ts") ? { code: scoresModule(ROOT), moduleType: "js" } : null) }],
})
console.log(`The listening room is in ${values.out}`)
