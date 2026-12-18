// The check, checked: the sample game and the unbroken fixture pass every
// rule, and each broken fixture fails its own rule for its own reason.
//
// These start a browser: about three minutes in all.

import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { RULES, type Rule, runCheck } from "./check.ts"

const here = fileURLToPath(new URL(".", import.meta.url))
const fixture = (name: string) => join(here, "..", "fixtures", name)
const hello = join(here, "..", "..", "games", "hello")

const failures = (results: readonly { rule: Rule; ok: boolean; problems: readonly string[] }[]) =>
  results.filter((result) => !result.ok).map((result) => `${result.rule}: ${result.problems.join(" | ")}`)

test("the sample game passes every rule", { timeout: 300_000 }, async () => {
  const report = await runCheck({ gameDir: hello })
  assert.deepEqual(report.results.map((result) => result.rule), [...RULES])
  assert.deepEqual(failures(report.results), [])
})

test("the unbroken fixture passes every rule", { timeout: 300_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("fine") })
  assert.deepEqual(failures(report.results), [])
})

/** Each broken fixture, the rule it breaks, and what the check must say. */
const BROKEN: readonly (readonly [Rule, RegExp])[] = [
  ["manifest", /game\.json: pitch must be \{ child, adult \}/],
  ["size", /what loads before the first frame is .* over the 2\.0 kB budget/],
  ["network", /policy blocked: connect-src https:\/\/example\.invalid\/score/],
  ["first-frame", /the first frame took [6-9]\.\d s; the limit is 5 s/],
  ["pause", /kept changing while paused/],
  ["time-up", /never reported its round \(no round\.end\)/],
  ["sound-off", /sound played with sound turned off/],
  ["reduced-motion", /the game threw: this game cannot draw without motion/],
  ["viewports", /320x568: <button> "Settings" at 340,12 .* reaches outside the safe area/],
  ["inputs", /a tap in the middle of the screen did not start play[\s\S]*a click in the middle/],
  ["frame-rate", /\d+ frames a second on a CPU 4× slower; at least 30/],
  ["safe-area", /index\.html:\d+ reads the safe-area insets through env\(\)/],
]

for (const [rule, says] of BROKEN) {
  test(`a game that breaks ${rule} fails it, and says why`, { timeout: 120_000 }, async () => {
    const report = await runCheck({ gameDir: fixture(rule), only: [rule] })
    const [result] = report.results
    assert.equal(result?.rule, rule)
    assert.equal(result?.ok, false, `${rule} passed a game built to fail it`)
    assert.match(result?.problems.join("\n") ?? "", says)
  })
}

test("every rule has a broken fixture", () => {
  assert.deepEqual(BROKEN.map(([rule]) => rule).sort(), [...RULES].sort())
})
