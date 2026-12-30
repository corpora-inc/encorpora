import assert from "node:assert/strict"
import { test } from "node:test"

import { fakeArcade } from "../seam/fake.ts"
import { type Act, Gestures, Grace, Held, HOLD_S, listen, meaning, nearest, SAME_PX, Settle, SETTLE_MOST_MS, SETTLE_MS, type Spot } from "./index.ts"

function hands() {
  const acts: Act[] = []
  const g = new Gestures((a) => acts.push(a))
  const stroke = (to: readonly [number, number], seconds: number) => {
    g.press(1, 100, 100, "touch", 10)
    g.move(1, 100 + to[0] / 2, 100 + to[1] / 2)
    g.release(1, 100 + to[0], 100 + to[1], 10 + seconds)
    return (acts.at(-1) as { as: string }).as
  }
  return { acts, g, stroke }
}

test("the press is told at once; how it ended is told when it ends", () => {
  const { acts, g } = hands()
  g.press(1, 5, 6, "touch", 0)
  assert.deepEqual(acts, [{ kind: "press", id: 1, x: 5, y: 6, by: "touch" }])
})

test("a tap wanders a little; a swipe is quick, long and one way; anything else is a drag", () => {
  const { stroke } = hands()
  assert.equal(stroke([9, 8], 0.2), "tap")
  assert.equal(stroke([9, 8], 3), "tap", "a slow finger still taps")
  assert.equal(stroke([60, 10], 0.2), "right")
  assert.equal(stroke([-60, 10], 0.2), "left")
  assert.equal(stroke([5, 60], 0.2), "down")
  assert.equal(stroke([5, -60], 0.2), "up")
  assert.equal(stroke([60, 0], 1), "drag")
  assert.equal(stroke([60, 58], 0.2), "drag", "neither way")
  assert.equal(stroke([20, 0], 0.2), "drag", "too short to swipe, too far to tap")
})

test("out and back again is not a tap", () => {
  const { acts, g } = hands()
  g.press(1, 0, 0, "mouse", 0)
  g.move(1, 80, 0)
  g.release(1, 0, 0, 1)
  assert.equal((acts.at(-1) as { as: string }).as, "drag")
})

test("a hold is told once, in play time, and not for a finger on its way", () => {
  const { acts, g } = hands()
  g.press(1, 0, 0, "touch", 0)
  g.press(2, 50, 50, "touch", 0)
  g.move(2, 90, 50)
  for (let i = 0; i < 60; i++) g.update(HOLD_S / 20)
  assert.deepEqual(acts.filter((a) => a.kind === "hold").map((a) => (a as { id: number }).id), [1])
})

test("two fingers are two; one taken away undoes only its own", () => {
  const { acts, g } = hands()
  g.press(1, 0, 0, "touch", 0)
  g.press(2, 50, 50, "touch", 0)
  g.cancel(1)
  g.release(1, 0, 0, 1)
  assert.equal(g.down, 1)
  assert.deepEqual(acts.map((a) => a.kind), ["press", "press", "cancel"])
})

test("an element is heard only while the game may play, and a pause lets go of everything", () => {
  const heard = new Map<string, (e: unknown) => void>()
  const el = { addEventListener: (k: string, f: (e: unknown) => void) => heard.set(k, f), getBoundingClientRect: () => ({ left: 10, top: 20 }) } as unknown as HTMLElement
  const { arcade, emit } = fakeArcade()
  const acts: Act[] = []
  listen(arcade, el, (a) => acts.push(a))
  const send = (type: string, more: object = {}) => heard.get(type)?.({ pointerId: 1, pointerType: "touch", button: 0, buttons: 1, clientX: 15, clientY: 26, timeStamp: 0, ...more })
  send("pointerdown", { pointerType: "mouse", button: 2 })
  assert.equal(acts.length, 0, "only the main button")
  send("pointerdown")
  assert.deepEqual(acts[0], { kind: "press", id: 1, x: 5, y: 6, by: "touch" })
  emit("pause")
  assert.equal(acts.at(-1)?.kind, "cancel")
  send("pointerdown")
  send("pointerup")
  assert.equal(acts.length, 2)
  emit("resume")
  send("pointermove", { pointerType: "mouse", buttons: 0 })
  assert.equal(acts.at(-1)?.kind, "hover")
  // A mouse pressed, taken outside the frame and let go there.
  send("pointerdown", { pointerType: "mouse" })
  send("pointermove", { pointerType: "mouse", buttons: 1, clientX: 90 })
  send("pointermove", { pointerType: "mouse", buttons: 0 })
  assert.deepEqual(acts.slice(-3).map((a) => a.kind), ["move", "cancel", "hover"])
})

test("keys mean the same by arrow or by letter; both ways at once is neither", () => {
  assert.deepEqual(["ArrowLeft", "a", "A", "Enter", " ", "Escape", "q"].map(meaning), ["left", "left", "left", "go", "go", "back", null])
  const held = new Held()
  held.press("ArrowRight")
  held.press("w")
  assert.deepEqual(held.steer, { x: 1, y: -1 })
  held.press("a")
  assert.equal(held.steer.x, 0)
  held.release("ArrowRight")
  assert.equal(held.steer.x, -1)
  held.clear()
  assert.deepEqual(held.steer, { x: 0, y: 0 })
})

test("a press a moment early still counts, once, and not a long while after", () => {
  const early = new Grace<"jump">(0.12)
  early.press("jump")
  for (let i = 0; i < 6; i++) early.update(1 / 60)
  assert.equal(early.take("jump"), true)
  assert.equal(early.take("jump"), false)
  early.press("jump")
  for (let i = 0; i < 8; i++) early.update(1 / 60)
  assert.equal(early.has("jump"), false)
})

test("a double tap acts once: the second, in the same place as a new screen came, falls; elsewhere or later it is meant", () => {
  const s = new Settle()
  assert.equal(s.press(100, 100, 1000), false)
  s.release()
  s.turned(1010)
  assert.equal(s.click(), false, "the tap that brought it")
  assert.equal(s.press(110, 104, 1150), true)
  assert.equal(s.click(), true, "the click of a press that fell falls with it")
  s.release()
  assert.equal(s.press(100, 100, 1300), true, "a third tap falls too")
  s.release()
  assert.equal(s.press(100 + SAME_PX + 1, 100, 1310), false, "another button is another act")
  assert.equal(s.click(), false)
  s.release()
  assert.equal(s.press(100 + SAME_PX + 1, 100, 1010 + SETTLE_MS), false)
})

test("a finger that was down as the screen came does nothing on it, however late it lifts", () => {
  const s = new Settle()
  s.press(100, 100, 1000)
  s.turned(1200)
  s.release()
  assert.equal(s.click(), true)
  assert.equal(s.press(300, 300, 5000), false)
  s.release()
  assert.equal(s.click(), false)
})

test("two thumbs: each is known by itself, and the last place either pressed is the last screen's", () => {
  const s = new Settle()
  s.press(60, 500, 1000, 1)
  s.release(1)
  s.press(300, 500, 1150, 2)
  s.release(2)
  s.turned(1200)
  assert.equal(s.press(62, 500, 1300, 1), true, "the left thumb, tapping on")
  s.release(1)
  assert.equal(s.press(298, 500, 1350, 2), true)
  s.release(2)
  // One lifts, the other is still on the glass as the screen turns.
  s.press(60, 500, 3000, 1)
  s.press(300, 500, 3010, 2)
  s.release(1)
  s.turned(3100)
  s.release(2)
  assert.deepEqual([s.click(1), s.click(2)], [false, true])
})

test("as play begins only what is already down falls: the next press is the first move", () => {
  const s = new Settle()
  s.press(100, 100, 1000)
  s.key(false, 1000)
  s.began()
  assert.equal(s.click(), true)
  s.release()
  assert.equal(s.key(true, 1040), true)
  assert.equal(s.press(100, 100, 1050), false)
  assert.equal(s.key(false, 1050), false)
})

test("a held key acts once; tapped again as a screen comes up it falls; on a screen no key brought it acts at once", () => {
  const s = new Settle()
  assert.equal(s.key(false, 1000), false)
  assert.equal(s.key(true, 1500), true)
  s.turned(1510)
  assert.equal(s.key(true, 9000), true, "however long it is held")
  s.turned(10_000)
  assert.equal(s.key(false, 10_050), false)
  s.turned(10_060)
  assert.equal(s.key(false, 10_200), true)
  assert.equal(s.key(false, 10_060 + SETTLE_MS), true, "still tapping: each follows the last")
  assert.equal(s.key(false, 10_060 + 2 * SETTLE_MS), false, "a child who stops for a moment is heard")
})

test("someone tapping on and on, by key or finger, is refused for a moment and never for long", () => {
  for (const every of [100, 250, 430]) {
    const first = (press: (s: Settle, t: number) => boolean, fromPlay: boolean) => {
      const s = new Settle()
      press(s, 1000)
      s.turned(1010, fromPlay)
      for (let t = 1000 + every; t < 9000; t += every) if (!press(s, t)) return t - 1010
      return Number.POSITIVE_INFINITY
    }
    const tap = (s: Settle, t: number) => {
      const fell = s.press(100, 100, t)
      s.release()
      return fell
    }
    for (const heard of [first(tap, false), first(tap, true), first((s, t) => s.key(false, t), false)]) assert.ok(heard >= SETTLE_MS && heard < SETTLE_MOST_MS + every, `every ${every} ms: heard after ${heard}`)
  }
})

test("a first tap after a pause may fall as a card comes up; the next is heard, however quick", () => {
  const s = new Settle()
  s.press(60, 60, 1000)
  s.release()
  s.turned(10_000, true)
  assert.equal(s.press(300, 500, 10_440), true)
  s.release()
  assert.equal(s.press(300, 500, 10_840), false)
})

test("play that asked for the wait has it once: quick taps in one place are then all the child's", () => {
  const s = new Settle()
  s.press(100, 100, 1000)
  s.release()
  s.beganSettled(1010)
  assert.equal(s.press(100, 100, 1200), true)
  s.release()
  for (let t = 1010 + SETTLE_MS; t < 6000; t += 150) {
    assert.equal(s.press(100, 100, t), false, `a tap at ${t}`)
    s.release()
    assert.equal(s.key(false, t), false)
  }
})

test("out of play a tap anywhere was meant for the play: every one falls, until there is a pause", () => {
  const s = new Settle()
  s.press(60, 60, 1000)
  s.release()
  s.turned(1010, true)
  for (const [x, t] of [[300, 1200], [80, 1500], [240, 1800]] as const) {
    assert.equal(s.press(x, 500, t), true, `at ${t}`)
    assert.equal(s.click(), true)
    s.release()
  }
  assert.equal(s.press(300, 500, 1800 + SETTLE_MS), false)
  s.release()
  // A card that came by itself, no finger near: still nothing for a moment.
  s.turned(9000, true)
  assert.equal(s.press(300, 500, 9200), true)
})

test("the arrows go to the nearest that way, straight ahead before aside", () => {
  const at = (x: number, y: number): Spot => ({ left: x, top: y, width: 40, height: 40 })
  const list = [["right", at(100, 0)], ["far right", at(200, 0)], ["aside", at(60, 90)], ["below", at(0, 120)]] as const
  assert.equal(nearest(at(0, 0), list, "right"), "right")
  assert.equal(nearest(at(0, 0), list, "down"), "below")
  assert.equal(nearest(at(0, 0), list, "left"), null)
})
