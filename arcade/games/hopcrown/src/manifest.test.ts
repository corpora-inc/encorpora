import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { parseManifest } from "../../../kit/src/manifest.ts"

test("game.json is one the host takes", () => {
  const result = parseManifest(JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")))
  assert.ok(result.ok, JSON.stringify(result))
})
