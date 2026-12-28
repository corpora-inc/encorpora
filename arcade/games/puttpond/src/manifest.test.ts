// game.json, as the host will read it: a title or a pitch over its limit, a
// field misspelt, a picture that is not there.

import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"
import { test } from "node:test"

import { parseManifest } from "../../../kit/src/manifest.ts"

const DIR = join(import.meta.dirname, "..")

test("game.json is valid, its id is the directory's name, and its media are there", () => {
  const parsed = parseManifest(JSON.parse(readFileSync(join(DIR, "game.json"), "utf8")))
  assert.deepEqual(parsed.ok ? [] : parsed.problems, [])
  if (!parsed.ok) return
  assert.equal(parsed.manifest.id, basename(DIR))
  for (const file of [parsed.manifest.media.image, parsed.manifest.media.clip]) if (file !== undefined) assert.ok(existsSync(join(DIR, file)), `${file} is missing`)
})
