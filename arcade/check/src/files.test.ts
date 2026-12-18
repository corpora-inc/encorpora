import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"

import { readManifest, safeArea, totalSize } from "./files.ts"

const hello = join(import.meta.dirname, "..", "..", "games", "hello")

const scratch = mkdtempSync(join(tmpdir(), "arcade-check-"))
after(() => rmSync(scratch, { recursive: true, force: true }))

function game(id: string, files: Record<string, string>): string {
  const dir = join(mkdtempSync(join(scratch, "game-")), id)
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true })
    writeFileSync(join(dir, path), body)
  }
  return dir
}

test("the sample game's manifest is valid and names its own directory", () => {
  const { manifest, finding } = readManifest(hello)
  assert.equal(manifest?.id, "hello")
  assert.deepEqual(finding.problems, [])
})

test("a manifest whose id is not its directory, or whose media is missing, fails", () => {
  const manifest = JSON.parse(JSON.stringify(readManifest(hello).manifest)) as Record<string, unknown>
  const dir = game("elsewhere", { "game.json": JSON.stringify(manifest) })
  assert.deepEqual(readManifest(dir).finding.problems, [
    "game.json: id is hello, but the game's directory is elsewhere",
    "game.json: media media/card.svg is not in the game's directory",
  ])
})

test("no game.json, or one that is not JSON, says so", () => {
  assert.deepEqual(readManifest(game("empty", {})).finding.problems, ["there is no game.json"])
  assert.match(readManifest(game("broken", { "game.json": "{" })).finding.problems[0] ?? "", /^game\.json is not JSON/)
})

test("the total is everything in dist/, compressed", () => {
  const dir = game("sized", { "dist/a.txt": "a".repeat(10_000), "dist/b/c.txt": "b".repeat(10_000) })
  const fits = totalSize(join(dir, "dist"), 1_000)
  assert.equal(fits.ok, true)
  assert.ok(fits.bytes > 0 && fits.bytes < 200)
  const over = totalSize(join(dir, "dist"), 10)
  assert.equal(over.ok, false)
  assert.match(over.problems[0] ?? "", /over the 0\.0 kB budget/)
})

test("reading the env() safe-area insets fails in source and in the build, not in a comment or a test", () => {
  const dir = game("insets", {
    "src/a.css": "body { padding-top: env(safe-area-inset-top); }",
    "src/b.ts": "// env(safe-area-inset-top) is zero here\n",
    "src/c.test.ts": 'const bad = "env(safe-area-inset-top)"',
    "dist/assets/x.css": "body{padding:constant(safe-area-inset-top)}",
  })
  assert.deepEqual(safeArea(dir).problems, [
    "dist/assets/x.css reads the safe-area insets through env(): use var(--arcade-safe-*) or settings.safeArea",
    "src/a.css:1 reads the safe-area insets through env()",
  ])
})
