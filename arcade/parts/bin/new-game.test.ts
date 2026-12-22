import assert from "node:assert/strict"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { parseManifest } from "../../kit/src/manifest.ts"
import { nameFault, newGame } from "./new-game.ts"

test("a new game has its own name everywhere, a valid manifest, and nothing left of the starter", () => {
  const games = mkdtempSync(join(tmpdir(), "arcade-new-game-"))
  try {
    const dir = newGame("moss-lamp", "Moss & Lamp".replace("&", "and"), games)
    const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name))
    assert.ok(files.length > 20)
    for (const f of files) assert.doesNotMatch(readFileSync(f, "utf8"), /\bstarter\b/i, f)
    const parsed = parseManifest(JSON.parse(readFileSync(join(dir, "game.json"), "utf8")))
    assert.ok(parsed.ok, parsed.ok ? "" : parsed.problems.join("; "))
    assert.equal(parsed.manifest.id, "moss-lamp")
    assert.equal(parsed.manifest.title, "Moss and Lamp")
    assert.equal(parsed.manifest.bar, true, "held to the whole bar from its first day")
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { name: string; devDependencies?: object }
    assert.equal(pkg.name, "@corpora/arcade-moss-lamp")
    assert.equal(pkg.devDependencies, undefined, "the tools are the arcade's")
    assert.throws(() => newGame("moss-lamp", "Again", games), /already/)
  } finally {
    rmSync(games, { recursive: true, force: true })
  }
})

test("a name that would not work is refused, and says why", () => {
  for (const [id, title] of [["Moss", "Moss"], ["moss_lamp", "Moss"], ["-moss", "Moss"], ["starter", "Moss"], ["moss", ""], ["moss", "<Moss>"], ["moss", "x".repeat(41)]] as const) assert.ok(nameFault(id, title), `${id} ${title}`)
  assert.equal(nameFault("moss-lamp-2", "Moss’s Lamp!"), null)
})
