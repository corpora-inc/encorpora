// The check, checked: the sample game and the unbroken fixture pass every
// rule, and each broken fixture fails its own rule for its own reason.
//
// These start a browser: about ten minutes in all.

import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { formatReport, LIMITS, RULES, type Rule, runCheck, statusOf } from "./check.ts"

const here = fileURLToPath(new URL(".", import.meta.url))
const fixture = (name: string) => join(here, "..", "fixtures", name)
const hello = join(here, "..", "..", "games", "hello")

const failures = (results: readonly { rule: Rule; ok: boolean; problems: readonly string[] }[]) =>
  results.filter((result) => !result.ok).map((result) => `${result.rule}: ${result.problems.join(" | ")}`)

// The sample game's acceptance, in one place: CI's per-game loop skips hello for this.
test("the sample game passes every rule", { timeout: 900_000 }, async () => {
  const report = await runCheck({ gameDir: hello })
  assert.deepEqual(report.results.map((result) => result.rule), [...RULES])
  assert.deepEqual(failures(report.results), [])
})

test("the unbroken fixture passes every rule", { timeout: 900_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("fine") })
  assert.deepEqual(failures(report.results), [])
  // The slowdown reaches the game's own frame, measured there, in play and under stress.
  const detail = report.results.find((result) => result.rule === "frame-rate")?.detail ?? ""
  const felt = [...detail.matchAll(/CPU (\d+\.\d)× slower in the game/g)].map((match) => Number(match[1]))
  assert.equal(felt.length, 2, detail)
  // The rule's own bound, and no upper one for a runner's noise to cross.
  for (const times of felt) assert.ok(times >= 3, `the game felt the CPU only ${times}× slower: ${detail}`)
  assert.match(detail, /main thread busy \d+\.\d ms a frame/)
  // Which mode ran, with the calibration figure, on whatever machine this is.
  assert.match(detail, /^whole frame (judged|not judged: this machine draws too slowly) \(calibration \d+ fps, needs 50\)/)
  // A light game sits well under the script bar.
  for (const [, loops] of detail.matchAll(/script (\d+\.\d) loops a frame/g)) {
    assert.ok(Number(loops) < LIMITS.scriptLoops / 2, `the fixture's script costs ${loops} loops a frame: ${detail}`)
  }
})

/** Long enough for each broken fixture to break; the two games above are played in full. */
const SHORT = { monkey: 30, pilot: 30 }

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
  // Twelve baseline loops of script a frame: over the bar on every machine.
  ["frame-rate", /^play: script costs 1[0-9]\.\d baseline loops a frame \(\d+\.\d ms on a CPU 4× slower\); at most 8\.3$/m],
  ["safe-area", /index\.html:\d+ reads the safe-area insets through env\(\)/],
  ["idle-life", /^nothing on the title moved in 3 s with no one touching it$/],
  ["monkey", /^a dead end: after the random play, 30 s of taps began no round/m],
  ["sound", /^silent for 100% of play; at most \d+%$/],
  ["targets", /^390x844: "Hint" answers a finger over 60×30 px; at least 44 each way[\s\S]*^320x568: "Hint"/m],
  ["offers", /a problem was asked for \(chest\) by "Open the box": its name does not say a problem follows, and it does not wear the mark/],
  ["soak", /^the heap grew by \d+(\.\d)? MB in \d+ s, from [\d.]+ MB to [\d.]+ MB; at most \d+ MB$/m],
  ["reload", /^started again: hat was "red" and is "none" again$/m],
  ["held", /^Space held for 5 s from the title did [2-9] things; one press is one act \(tapped, it did 1\)$/m],
  ["double-tap", /^"Levels" tapped twice: the second tap fell on "Level 5", and 1 more begun or asked for than one tap does$/m],
  ["pilot", /^the pilot ended 0 rounds in \d+ s; at least 1$/m],
  ["career", /^12 sessions in a row with nothing new, after session 20; fewer than 10 before session 50$/],
]

for (const [rule, says] of BROKEN) {
  test(`a game that breaks ${rule} fails it, and says why`, { timeout: 240_000 }, async () => {
    const report = await runCheck({ gameDir: fixture(rule), only: [rule], playSeconds: SHORT })
    const [result] = report.results
    assert.equal(result?.rule, rule)
    assert.equal(result?.ok, false, `${rule} passed a game built to fail it`)
    assert.match(result?.problems.join("\n") ?? "", says)
  })
}

test("a game light in play but too heavy under its declared stress load fails frame-rate", { timeout: 120_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("frame-rate-stress"), only: ["frame-rate"] })
  const [result] = report.results
  assert.equal(result?.ok, false, "frame-rate passed a game that cannot hold the rate under stress")
  assert.match(result?.problems.join("\n") ?? "", /^stress: script costs \d+\.\d baseline loops a frame/m)
  assert.doesNotMatch(result?.problems.join("\n") ?? "", /^play:/m)
})

test("a game that sends the speaker more than it can play fails sound, and only for that", { timeout: 180_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("sound-clip"), only: ["sound"], playSeconds: SHORT })
  assert.match(report.results[0]?.problems.join("\n") ?? "", /^\d+ samples clipped: more is sent to the speaker than it can play/)
  assert.doesNotMatch(report.results[0]?.problems.join("\n") ?? "", /silent/)
})

test("a loss random play could never show is caught by the game's full save", { timeout: 240_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("reload-full"), only: ["reload"], playSeconds: SHORT })
  const [result] = report.results
  assert.equal(result?.ok, false, "a hat lost at every load passed")
  assert.match(result?.problems.join("\n") ?? "", /^started again: hat was "red" and is "none"$/m)
  assert.match(result?.detail ?? "", /^the game's full save: 2 of 2 fields differ/)
})

test("a game played before its save has loaded, and stored over it, fails reload for that alone", { timeout: 240_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("reload-slow"), only: ["reload"], playSeconds: SHORT })
  const said = report.results[0]?.problems.join("\n") ?? ""
  assert.match(said, /^played before a load that took 1\.5 s: hat was "red" and is "none" again$/m)
  assert.doesNotMatch(said, /^started again/m)
})

test("a game that takes a held key as one press passes held, though its rounds last a second", { timeout: 120_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("frame-rate-idle"), only: ["held"] })
  assert.deepEqual(report.results[0]?.problems, [])
  assert.match(report.results[0]?.detail ?? "", /^Space tapped 1, held 1; Enter tapped 1, held 1$/)
})

test("a button drawn again under other words, on a screen that stayed, is tapped fast on purpose and passes double-tap", { timeout: 240_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("double-tap-again"), only: ["double-tap"] })
  assert.deepEqual(report.results[0]?.problems, [])
  // The three on the title, and the three again behind the first swap, where the button stands at its other height.
  assert.match(report.results[0]?.detail ?? "", /^6 controls tapped twice/)
  assert.equal(statusOf(report.results[0] as Parameters<typeof statusOf>[0]), "pass")
})

// The mode switch, with the calibration stubbed: a machine that draws fast
// enough judges the whole frame; one that does not judges the script alone.
const FAST = { fps: 60 }
const SLOW = { fps: 12 }

test("heavy in drawing only: fails where the machine can judge the whole frame", { timeout: 120_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("frame-rate-draw"), only: ["frame-rate"], calibration: FAST })
  const [result] = report.results
  assert.equal(result?.ok, false, "frame-rate passed a game that draws too much, on a machine that can judge it")
  assert.match(result?.problems.join("\n") ?? "", /^play: \d+ frames a second on a CPU 4× slower; at least 30$/m)
  assert.doesNotMatch(result?.problems.join("\n") ?? "", /script costs/)
  assert.match(result?.detail ?? "", /^whole frame judged \(calibration 60 fps, needs 50\)/)
})

test("heavy in drawing only: reported, not judged, where the machine draws too slowly", { timeout: 120_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("frame-rate-draw"), only: ["frame-rate"], calibration: SLOW })
  const [result] = report.results
  assert.ok(result)
  assert.equal(result.ok, true, result.problems.join("\n"))
  assert.equal(statusOf(result), "part")
  assert.match(result.partial ?? "", /whole-frame rate not judged, this machine draws too slowly \(calibration 12 fps, needs 50\); measured here: play \d+ fps/)
  assert.match(result.detail, /^whole frame not judged: this machine draws too slowly/)
})

test("heavy in script: fails even where the whole frame cannot be judged", { timeout: 120_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("frame-rate"), only: ["frame-rate"], calibration: SLOW })
  const [result] = report.results
  assert.equal(result?.ok, false)
  assert.match(result?.problems.join("\n") ?? "", /^play: script costs/m)
  assert.doesNotMatch(result?.problems.join("\n") ?? "", /frames a second/)
})

test("a game that has not taken on the bar hears what a newer rule found, and does not fail for it", { timeout: 60_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("unbarred"), only: ["idle-life"] })
  const [result] = report.results
  assert.ok(result)
  assert.equal(result.ok, true)
  assert.equal(statusOf(result), "part")
  assert.match(result.partial ?? "", /^idle-life: 1 problem reported, not failed: nothing on the title moved in 3 s .*\(game\.json has no "bar": true\)$/)
})

test("a partly judged rule is never shown as a pass", () => {
  const text = formatReport(
    {
      game: "g",
      out: "/nonexistent",
      results: [
        { rule: "manifest", ok: true, detail: "", problems: [] },
        { rule: "frame-rate", ok: true, detail: "d", problems: [], partial: "frame-rate: whole-frame rate not judged" },
      ],
    },
    null,
  )
  assert.match(text, /^ {2}part {2}frame-rate/m)
  assert.match(text, /^ {10}! frame-rate: whole-frame rate not judged$/m)
  assert.match(text, /2 rules: 1 passed, 1 partly judged \(frame-rate: see above\)\.$/)
})

test("a game timed out of play fails frame-rate: its round ended while frames were timed", { timeout: 120_000 }, async () => {
  const report = await runCheck({ gameDir: fixture("frame-rate-idle"), only: ["frame-rate"] })
  const [result] = report.results
  assert.equal(result?.ok, false, "frame-rate timed a game that was not in play")
  assert.match(result?.problems.join("\n") ?? "", /^play: (a round ended while frames were timed|no round was open at the end of the timed window)$/m)
})

test("every rule has a broken fixture", () => {
  assert.deepEqual(BROKEN.map(([rule]) => rule).sort(), [...RULES].sort())
})
