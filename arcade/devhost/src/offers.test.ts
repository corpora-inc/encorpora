// The watch on offers, run as the frame runs it, on just enough of a page.

import assert from "node:assert/strict"
import { test } from "node:test"
import { runInNewContext } from "node:vm"

import { offersShim } from "./offers.ts"

class El {
  readonly tagName: string
  readonly name: string
  readonly markPx: number
  constructor(tagName: string, name = "", markPx = 0) {
    this.tagName = tagName
    this.name = name
    this.markPx = markPx
  }
  get textContent() {
    return this.name
  }
  closest() {
    return this.tagName === "BUTTON" ? this : null
  }
  getAttribute() {
    return null
  }
  querySelector() {
    return this.markPx ? { getBoundingClientRect: () => ({ width: this.markPx * 2, height: this.markPx }) } : null
  }
}

function frame() {
  const heard = new Map<string, (event: object) => void>()
  const said: string[] = []
  let now = 0
  class MessagePort {
    postMessage(_: unknown) {}
  }
  const document = { activeElement: null as El | null }
  runInNewContext(offersShim(), {
    addEventListener: (type: string, listener: (event: object) => void) => heard.set(type, listener),
    Element: El,
    MessagePort,
    document,
    performance: { now: () => now },
    console: { error: (text: string) => said.push(text) },
  })
  const send = (type: string, target: El, more = {}) => heard.get(type)?.({ target, ...more })
  return {
    said,
    send,
    document,
    wait: (ms: number) => (now += ms),
    ask: () => new MessagePort().postMessage({ method: "problem.ask", params: { reason: "chest" } }),
    tap(el: El) {
      for (const type of ["pointerdown", "pointerup", "click"]) send(type, el)
    },
  }
}
const offer = new El("BUTTON", "Open the gift: solve a problem", 24)
const plain = new El("BUTTON", "Next")
const stage = new El("CANVAS")

test("a tap on a marked offer may ask, a moment later too, and a tap beside it takes nothing from it", () => {
  const f = frame()
  f.tap(offer)
  f.wait(1_200)
  f.tap(stage)
  f.ask()
  assert.deepEqual(f.said, [])
})

test("a key on a marked offer may ask", () => {
  const f = frame()
  f.document.activeElement = offer
  f.send("keydown", offer, { key: "Enter" })
  f.send("click", offer)
  f.ask()
  assert.deepEqual(f.said, [])
})

test("no mark, no words, a mark too small, the stage, or no press at all: each is said", () => {
  const cases: [El | null, RegExp][] = [
    [plain, /"Next": its name does not say a problem follows, and it does not wear the mark/],
    [new El("BUTTON", "Open the gift: solve a problem"), /": it does not wear the mark/],
    [new El("BUTTON", "Open the gift", 24), /": its name does not say a problem follows\./],
    [new El("BUTTON", "Open the gift: solve a problem", 12), /its mark is hidden or under 18 px \(24x12\)/],
    [stage, /a press on <canvas>, which is no button/],
    [null, /by no press at all/],
  ]
  for (const [el, says] of cases) {
    const f = frame()
    if (el) f.tap(el)
    f.ask()
    assert.equal(f.said.length, 1)
    assert.match(f.said[0] ?? "", says)
  }
})

test("one press, one problem: not a second on the click of the same press", () => {
  const f = frame()
  f.send("pointerdown", offer)
  f.ask()
  f.send("pointerup", offer)
  f.send("click", offer)
  assert.deepEqual(f.said, [])
  f.ask()
  assert.match(f.said[0] ?? "", /by no press at all/)
})

test("a press taken back, an old one, or one before another button, lets nothing else ask", () => {
  const cancelled = frame()
  cancelled.send("pointerdown", offer)
  cancelled.send("pointercancel", offer)
  cancelled.ask()
  const slid = frame()
  slid.send("pointerdown", offer)
  slid.send("pointerup", plain)
  slid.ask()
  const old = frame()
  old.tap(offer)
  old.wait(7_000)
  old.ask()
  const other = frame()
  other.tap(offer)
  other.tap(plain)
  other.ask()
  for (const f of [cancelled, slid, old, other]) assert.equal(f.said.length, 1)
})
