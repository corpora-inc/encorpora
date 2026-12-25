import assert from "node:assert/strict"
import { test } from "node:test"

import { SAYS_PROBLEM } from "../../devhost/src/offers.ts"
import { h } from "../shell/dom.ts"
import { type FakeElement, fakePage } from "../shell/page.ts"
import { MARK_PX, MARK_RATIO, markOffer, problemMark, problemName } from "./index.ts"

const el = (e: Element) => e as unknown as FakeElement

test("a marked button shows the mark after its words, and its name says a problem follows", () => {
  fakePage()
  const button = markOffer(h("button", { class: "offer" }, h("canvas"), h("span", { text: "Open the basket" })))
  assert.equal(button.getAttribute("aria-label"), "Open the basket: solve a problem")
  assert.equal(button.textContent, "Open the basket", "the mark adds no words of its own")
  assert.deepEqual(el(button).children.map((c) => c.tagName), ["CANVAS", "SPAN", "SVG"])
  assert.equal(el(button).children.at(-1)?.hasAttribute("data-problem-mark"), true)
  assert.equal(el(button).children.at(-1)?.getAttribute("aria-hidden"), "true")
})

test("the name comes from the words given, then the button's own name, then what it shows", () => {
  fakePage()
  const make = (label?: string) => h("button", label ? { label, text: "Shown" } : { text: "Shown" })
  assert.equal(markOffer(make("Named"), "Given").getAttribute("aria-label"), "Given: solve a problem")
  assert.equal(markOffer(make("Named")).getAttribute("aria-label"), "Named: solve a problem")
  assert.equal(markOffer(make()).getAttribute("aria-label"), "Shown: solve a problem")
  assert.throws(() => markOffer(h("button")), /no words/)
})

test("every name it makes is one the development host's watch takes", () => {
  for (const words of ["Open the gift", "Hop back in!", "One more go."]) assert.match(problemName(words), SAYS_PROBLEM)
  assert.equal(problemName("Hop back in!"), "Hop back in: solve a problem")
})

test("the mark is large enough to read unless a game says otherwise", () => {
  fakePage()
  const mark = el(problemMark())
  assert.ok(MARK_PX >= 20)
  assert.ok(MARK_RATIO < 2, "it leaves room for words at 320 px")
  assert.match(String(mark.style["cssText"]), new RegExp(`height:var\\(--problem-mark,${MARK_PX}px\\)`))
})
