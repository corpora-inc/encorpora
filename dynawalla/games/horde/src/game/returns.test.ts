// Coming back from the host's problem: every ask, every outcome, every state.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import type { OfferReason, Offered } from "../play.ts"
import { gainText, momentFor, planReturn, type Step } from "./returns.ts"

const REASONS: OfferReason[] = ["chest", "revive"]
const OUTCOMES: Offered["outcome"][] = ["opened", "shut", "declined", "unavailable"]
const STATES = [
  { offersOpen: true, carrying: false },
  { offersOpen: true, carrying: true },
  { offersOpen: false, carrying: false },
  { offersOpen: false, carrying: true },
]

const every = function* () {
  for (const reason of REASONS)
    for (const outcome of OUTCOMES)
      for (const state of STATES)
        for (const secondsAdded of [0, 60]) yield { reason, outcome, state, secondsAdded, step: planReturn(reason, { outcome, secondsAdded }, state) }
}

test("an answered problem (right or wrong) is always a moment of the game's own, then play goes on", () => {
  for (const { reason, outcome, step, secondsAdded } of every()) {
    if (outcome !== "opened" && outcome !== "shut") continue
    const moment = momentFor(step, secondsAdded, { title: "HALO", tag: "+1 ORBIT" })
    assert.ok(moment, `${reason} ${outcome} goes back with no moment`)
    assert.ok(moment.seconds >= 0.8 && moment.seconds <= 1.4, `${reason} ${outcome}: ${moment.seconds} s is not about a second`)
  }
})

test("a closed or unshown problem goes straight back, and only to an offer that can still be answered", () => {
  for (const { reason, outcome, state, step } of every()) {
    if (outcome === "opened" || outcome === "shut") continue
    assert.equal(momentFor(step, 0), null, `${reason} ${outcome} holds the child for nothing`)
    if (step === "offer-again") assert.ok(state.offersOpen, `${reason} ${outcome} offers again what the host cannot show`)
  }
})

test("what each ask means in the water", () => {
  const plan = (reason: OfferReason, outcome: Offered["outcome"], offersOpen = true, carrying = false) =>
    planReturn(reason, { outcome, secondsAdded: 0 }, { offersOpen, carrying })
  const expect: [OfferReason, Offered["outcome"], boolean, boolean, Step][] = [
    ["chest", "opened", true, false, "opened"],
    ["chest", "shut", true, false, "stays-sealed"],
    ["chest", "declined", true, false, "offer-again"],
    ["chest", "declined", false, false, "keep"],
    ["chest", "declined", false, true, "withdrawn"],
    ["chest", "unavailable", true, false, "keep"],
    ["chest", "unavailable", true, true, "withdrawn"],
    ["revive", "opened", true, false, "risen"],
    ["revive", "shut", true, false, "dark-holds"],
    ["revive", "declined", true, false, "offer-again"],
    ["revive", "declined", false, false, "withdrawn"],
    ["revive", "unavailable", true, false, "offer-again"],
    ["revive", "unavailable", false, false, "withdrawn"],
  ]
  for (const [reason, outcome, open, carrying, step] of expect) assert.equal(plan(reason, outcome, open, carrying), step, `${reason} ${outcome}`)
})

test("the time the host added is shown as a clock reads it, and only when there is some", () => {
  assert.equal(gainText(60), "+1:00")
  assert.equal(gainText(30), "+0:30")
  assert.equal(gainText(125), "+2:05")
  assert.equal(gainText(0), "")
  assert.equal(gainText(-5), "")
  assert.equal(gainText(Number.NaN), "")
  assert.equal(momentFor("opened", 60)?.time, "+1:00")
  assert.equal(momentFor("risen", 0)?.time, "")
})

test("no moment judges the child", () => {
  const words = /\b(WRONG|INCORRECT|FAIL|FAILED|OOPS|BAD|MISSED|TRY HARDER|NOPE)\b/i
  for (const step of ["opened", "stays-sealed", "risen", "dark-holds"] as const) {
    const m = momentFor(step, 60, { title: "HALO", tag: "+1 ORBIT" })
    assert.ok(m)
    assert.doesNotMatch(`${m.kicker} ${m.title} ${m.sub}`, words)
  }
})

// The game itself, read from the source as `offers.test.ts` does: both asks
// go through the plan, and every moment opens with the screen asked from
// already gone.
const GAME = readFileSync(fileURLToPath(new URL("./game.ts", import.meta.url)), "utf8")

function method(name: string): string {
  const at = GAME.search(new RegExp(`^ {2}(?:private )?(?:async )?${name}\\(`, "m"))
  assert.notEqual(at, -1, `${name} is gone`)
  return GAME.slice(at, GAME.indexOf("\n  }\n", at))
}

const between = (text: string, from: string, to: string) => text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)))

test("both asks plan their return, and no moment opens over the screen asked from", () => {
  const seal = method("takeSeal")
  const revive = method("askRevive")
  assert.match(seal, /planReturn\("chest", result/)
  assert.match(revive, /planReturn\("revive", result/)
  // The chest: the wrong answer's moment, after the cards are hidden.
  assert.match(between(seal, 'case "stays-sealed":', "this.showMoment("), /this\.ui\.hideCards\(\)/)
  // The right answer's moment, in `openSeal`, after the cards are hidden.
  assert.match(between(method("openSeal"), "openSeal(", "this.showMoment("), /this\.ui\.hideCards\(\)/)
  // The revive: the fallen card goes before either moment.
  assert.match(between(revive, "// Answered", "this.showMoment("), /this\.ui\.hideOver\(\)/)
  assert.equal((revive.match(/this\.showMoment\(/g) ?? []).length, 2)
  assert.ok(revive.indexOf("this.ui.hideOver()") < revive.indexOf("this.showMoment("))
})

test("a moment ends by itself on the game's clock, a tap or a key ends it sooner, and time-up or a new run drops it", () => {
  assert.match(method("showMoment"), /this\.after\(moment\.seconds, \(\) => this\.endMoment\(id\)\)/)
  assert.match(method("skipMoment"), /MOMENT_GUARD_SECONDS/)
  assert.match(GAME, /this\.ui\.onMomentSkip = \(\) => this\.skipMoment\(\)/)
  assert.match(method("keyboard"), /if \(this\.moment\) \{[\s\S]*?this\.skipMoment\(\)[\s\S]*?return\s*\n\s*\}/)
  for (const name of ["timeUp", "startFinale", "reset"]) assert.match(method(name), /this\.dropMoment\(\)/, `${name} leaves a moment up`)
})

test("a panel that follows a moment is up before the moment goes, with its dim at once", () => {
  const end = method("endMoment")
  assert.ok(end.indexOf("moment.then()") < end.indexOf("this.ui.hideMoment()"), "the moment goes before what follows it is up")
  const OVERLAY = readFileSync(fileURLToPath(new URL("../ui/overlay.ts", import.meta.url)), "utf8")
  assert.match(OVERLAY, /reopenCards\(\): void \{\s*this\.cardModal\.classList\.add\("hz-open", "hz-swap"\)/)
  assert.match(method("askRevive"), /again: "DIVE AGAIN", swap: true/)
  const CSS = readFileSync(fileURLToPath(new URL("../style.css", import.meta.url)), "utf8")
  assert.match(CSS, /\.hz-modal\.hz-open\.hz-swap \{ animation: none; \}/)
})
