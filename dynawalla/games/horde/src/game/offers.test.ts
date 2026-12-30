// The arcade's two offers (the sealed cache and the one revive) against a
// host that answers `unavailable`, and against time running out while the
// host's problem is up. Read from the source, as `levelup.test.ts` does.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const GAME = readFileSync(fileURLToPath(new URL("./game.ts", import.meta.url)), "utf8")
const OVERLAY = readFileSync(fileURLToPath(new URL("../ui/overlay.ts", import.meta.url)), "utf8")

function body(src: string, name: string): string {
  const at = src.search(new RegExp(`^ {2}(?:private )?(?:async )?${name}\\(`, "m"))
  assert.notEqual(at, -1, `${name} is gone`)
  // The body's brace ends the signature's line; a return type may hold braces of its own.
  const open = src.indexOf("{\n", at)
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++
    else if (src[i] === "}" && --depth === 0) return src.slice(open + 1, i)
  }
  throw new Error(`${name} does not close`)
}

const before = (text: string, first: string, second: string) => {
  const a = text.indexOf(first)
  const b = text.indexOf(second)
  return a !== -1 && b !== -1 && a < b
}

test("an unavailable chest becomes a cache to keep, not a shut seal", () => {
  const seal = body(GAME, "takeSeal")
  assert.match(seal, /case "keep":\n(\s*\/\/[^\n]*\n)?\s*this\.seal = "carry"\s*\n\s*this\.ui\.sealAsCache\(\)/)
  assert.match(body(OVERLAY, "sealAsCache"), /hz-seal-carry/)
})

test("a closed or unshown revive stays on offer while the host can show one", () => {
  const revive = body(GAME, "askRevive")
  assert.match(revive, /if \(step === "offer-again"\) \{\s*\n(\s*\/\/[^\n]*\n)?\s*this\.ui\.releaseRevive\(\)\s*\n\s*return/)
  assert.ok(before(revive, "this.ui.releaseRevive()", "this.ui.withdrawRevive()"))
  assert.match(body(OVERLAY, "releaseRevive"), /this\.reviveBtn\.disabled = false/)
})

test("an answer that arrives after time-up reports nothing", () => {
  for (const name of ["takeSeal", "askRevive"]) {
    const text = body(GAME, name)
    const ask = text.indexOf("await this.play.offer(")
    const guard = text.indexOf("if (!this.roundOpen || this.play.over) return", ask)
    const report = text.indexOf("this.report(", ask)
    assert.ok(ask !== -1 && guard !== -1 && guard < report, `${name} can report after time-up`)
  }
})

test("a run reports its end before it ends its round, so time-up cannot cut the report off", () => {
  const close = body(GAME, "closeRun")
  assert.ok(before(close, 'this.report({ name: "run-ended"', "this.play.endRound("), "run-ended is sent after round.end")
})

test("under stress the water is full from the first frame, the diver stays, and nothing is kept", () => {
  // The whole deficit at once, but ring by ring, each ring its own kind: one
  // kind for the whole swarm made the load depend on which kind was drawn.
  const director = body(GAME, "director")
  assert.match(director, /if \(this\.stressed\) \{\s*(?:\/\/.*\s*)*for \(let left = deficit; left > 0; left -= RING\)/)
  assert.match(director, /this\.spawnRing\(Math\.min\(RING, left\), this\.pickType\(minutes\)/)
  assert.match(body(GAME, "hurt"), /if \(this\.stressed\) return/)
  assert.ok(before(body(GAME, "keepDive"), "this.stressed) return []", "recordRun("), "a stress run reaches the child's progress")
  assert.equal((GAME.match(/recordRun\(/g) ?? []).length, 1, "a run is counted somewhere that does not ask about stress")
})

test("every store hands the kept progress back to the game, merged, and logs a failure", () => {
  const stores = [...GAME.matchAll(/progress\s*\.store\(this\.progress\)([\s\S]{0,240})/g)]
  assert.ok(stores.length >= 2, "the loadout and the end of a run both store")
  for (const [, after] of stores) {
    assert.match(after ?? "", /^\s*\.then\(\(kept\) => \{\s*(?:\/\/.*\s*)?this\.progress = mergeProgress\(this\.progress, kept\)/)
    assert.match(after ?? "", /\.catch\(/)
  }
})
