import assert from "node:assert/strict"
import { test } from "node:test"

import { FINGER } from "../grid/index.ts"
import type { Act } from "../input/index.ts"
import { type Insets, playRooms, type Rect } from "../shell/rooms.ts"
import { cardAt, cardMarks, Fingers, type FingersSpec, fitBacks, fitHand, type Hand, type HandAct, handTouch, pointOn, sayCard } from "./index.ts"

const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
const FRAMES: readonly (readonly [number, number, Insets])[] = [
  ...([[320, 568], [390, 844], [768, 1024], [1280, 800], [1366, 768]] as const).flatMap(([w, h]) => [[w, h, none], [h, w, none]] as const),
  [390, 844, { top: 47, right: 0, bottom: 34, left: 0 }],
  [844, 390, { top: 0, right: 47, bottom: 21, left: 47 }],
]
/** A hand in the lower half of the play: what a card game gives it. */
const everywhere = (run: (hand: Hand, name: string, area: Rect, count: number) => void, most = 20) => {
  for (const [w, h, inset] of FRAMES)
    for (let count = 1; count <= most; count++)
      for (const fan of [0, 0.12]) {
        const room = playRooms(w, h, inset).area
        const tall = Math.max(room.h * 0.5, Math.min(room.h, 190))
        const area = { x: room.x, y: room.y + room.h - tall, w: room.w, h: tall }
        run(fitHand({ count, area, ratio: 1.4, most: 110, fan }), `${count} cards, fan ${fan}, in ${w}x${h}`, area, count)
      }
}

test("on every screen up to twenty cards are whole, in their room and never tight, with room to stand up", () => {
  everywhere((hand, name, area, count) => {
    assert.equal(hand.spots.length, count)
    assert.equal(hand.tight, false, name)
    assert.ok(hand.w >= FINGER, name)
    hand.spots.forEach((_, i) => {
      for (const [u, v, up] of [[0, 0, hand.lift * 2], [1, 0, hand.lift * 2], [0, 1, 0], [1, 1, 0]] as const) {
        const p = pointOn(hand, i, u, v, up)
        assert.ok(p.x >= area.x - 0.5 && p.x <= area.x + area.w + 0.5 && p.y >= area.y - 0.5 && p.y <= area.y + area.h + 0.5, `${name}: card ${i} at ${p.x},${p.y}`)
      }
    })
  })
})

test("on every screen each card has a place of 44 px by 44 that is its own, even beside cards that stand up", () => {
  everywhere((hand, name) => {
    hand.spots.forEach((_, i) => {
      // Its neighbors may be playable, or under the cursor; it lies flat: the worst there is.
      const up = (k: number) => (k === i ? 0 : hand.lift * 2)
      const [px, py] = [(FINGER / 2 - 0.6) / hand.w, (FINGER / 2 - 0.6) / hand.h]
      const free = [0, 0.02, 0.1, 0.3, 0.5].some((down) =>
        [0, 0.03].some((across) => [[0, 0], [0, 1], [1, 0], [1, 1], [0.5, 0.5]].every(([a, b]) => {
          const p = pointOn(hand, i, px * 2 * (a as number) + across + 0.004, py * 2 * (b as number) + down + 0.004)
          return cardAt(hand, p.x, p.y, up) === i
        })),
      )
      assert.ok(free, `${name}: card ${i}`)
    })
    for (const t of handTouch(hand)) assert.ok(t.w >= FINGER - 1e-6 && t.h >= FINGER - 1e-6, `${name}: ${t.w}x${t.h}`)
  })
})

test("a card stands in its place, left to right, in the fewest rows that keep it large", () => {
  everywhere((hand, name) => {
    hand.spots.forEach((s, i) => {
      const next = hand.spots[i + 1]
      if (next) assert.ok(next.row > s.row ? next.y > s.y : next.x > s.x, name)
    })
  })
  const phone = { x: 0, y: 300, w: 320, h: 260 }
  assert.deepEqual([5, 7, 14, 20].map((count) => fitHand({ count, area: phone, ratio: 1.4, most: 110, fan: 0 }).rows), [1, 2, 3, 3])
  assert.equal(fitHand({ count: 12, area: { x: 0, y: 0, w: 1280, h: 200 }, ratio: 1.4, most: 110, fan: 0 }).rows, 1)
  // Two cards lie side by side, and not at the two ends of the table.
  const [a, b] = fitHand({ count: 2, area: { x: 0, y: 0, w: 1280, h: 200 }, ratio: 1.4, most: 100, fan: 0 }).spots
  assert.ok((b?.x ?? 0) - (a?.x ?? 0) < 130)
})

test("a fan leans out from the middle, which is highest; a straight hand and one of rows do not lean", () => {
  const { spots } = fitHand({ count: 5, area: { x: 0, y: 0, w: 700, h: 200 }, ratio: 1.4, most: 100, fan: 0.12 })
  assert.deepEqual(spots.map((s) => Math.round(s.lean * 100)), [-12, -6, 0, 6, 12])
  assert.ok((spots[2]?.y ?? 0) < (spots[1]?.y ?? 0) && (spots[1]?.y ?? 0) < (spots[0]?.y ?? 0))
  assert.ok(fitHand({ count: 14, area: { x: 0, y: 0, w: 320, h: 260 }, ratio: 1.4, most: 100, fan: 0.12 }).spots.every((s) => s.lean === 0))
})

test("more cards than fingers fit: the hand is tight and says so; with no room at all it is refused", () => {
  const hand = fitHand({ count: 16, area: { x: 0, y: 0, w: 320, h: 90 }, ratio: 1.4, most: 100, fan: 0 })
  assert.equal(hand.tight, true)
  assert.deepEqual(handTouch(hand).map((t) => t.name), ["the hand"])
  assert.throws(() => fitHand({ count: 60, area: { x: 0, y: 0, w: 100, h: 40 }, ratio: 1.4, most: 100, fan: 0 }), /no room for 60/)
  assert.throws(() => fitHand({ count: 2.5, area: { x: 0, y: 0, w: 100, h: 90 }, ratio: 1.4, most: 100, fan: 0 }), /a hand of 2.5/)
  assert.throws(() => fitHand({ count: 2, area: { x: 0, y: 0, w: 100, h: 90 }, ratio: 1.4, most: 100, fan: 7 }), /0 to 0.3/)
  const empty = fitHand({ count: 0, area: { x: 0, y: 0, w: 320, h: 90 }, ratio: 1.4, most: 100, fan: 0 })
  assert.deepEqual([empty.spots, handTouch(empty), cardAt(empty, 160, 60)], [[], [], -1])
})

test("the card on top answers, a card that stands up still answers where it stood, and so does a finger just off", () => {
  const hand = fitHand({ count: 6, area: { x: 0, y: 0, w: 320, h: 120 }, ratio: 1.4, most: 100, fan: 0 })
  const s = hand.spots[1] as { x: number; y: number }
  assert.equal(cardAt(hand, s.x + 1, s.y + 5), 1)
  assert.equal(cardAt(hand, s.x - 1, s.y + 5), 0)
  assert.equal(cardAt(hand, s.x + 5, s.y - 4), -1)
  assert.equal(cardAt(hand, s.x + 5, s.y - 4, (i) => (i === 1 ? 10 : 0)), 1)
  assert.equal(cardAt(hand, s.x + 5, s.y + hand.h - 1, (i) => (i === 1 ? 10 : 0)), 1)
  assert.equal(cardAt(hand, s.x + 5, s.y - 4, () => 0, 8), 1)
})

test("another's hand is so many backs, inside any room", () => {
  for (const area of [{ x: 10, y: 5, w: 90, h: 40 }, { x: 0, y: 0, w: 30, h: 60 }, { x: 0, y: 0, w: 400, h: 50 }])
    for (const count of [0, 1, 2, 7, 20]) {
      const { spots, w, h } = fitBacks(count, area, 1.4)
      assert.equal(spots.length, count)
      for (const s of spots) assert.ok(s.x >= area.x - 1e-6 && s.x + w <= area.x + area.w + 1e-6 && s.y >= area.y - 1e-6 && s.y + h <= area.y + area.h + 1e-6)
      for (let i = 1; i < count; i++) assert.ok((spots[i]?.x ?? 0) > (spots[i - 1]?.x ?? 0))
    }
})

// ─── Fingers ─────────────────────────────────────────────────────────────────

type Place = "pile" | "nest"
/** Six cards, 10 to 15; even ones may be played. The table is over the hand: the pile to the left. */
function table(over: Partial<FingersSpec<Place>> & { count?: number; area?: Rect } = {}) {
  const said: HandAct<Place>[] = []
  const cards = Array.from({ length: over.count ?? 6 }, (_, i) => 10 + i)
  const area = over.area ?? { x: 0, y: 300, w: 360, h: 120 }
  const at = { live: true }
  const fingers = new Fingers<Place>({
    hand: () => fitHand({ count: cards.length, area, ratio: 1.4, most: 100, fan: 0 }),
    cards: () => cards,
    live: () => at.live,
    allowed: (card, to) => card % 2 === 0 && to !== "nest",
    over: (x, y) => (y > 250 ? null : x < 180 ? "pile" : "nest"),
    tell: (act) => said.push(act),
    ...over,
  })
  const hand = () => fitHand({ count: cards.length, area, ratio: 1.4, most: 100, fan: 0 })
  const spot = (card: number) => {
    const s = hand().spots[cards.indexOf(card)] as { x: number; y: number }
    return [s.x + 8, s.y + 30] as const
  }
  let id = 0
  const press = (x: number, y: number, by: "touch" | "mouse" = "touch") => fingers.hand({ kind: "press", id: ++id, x, y, by })
  const move = (x: number, y: number) => fingers.hand({ kind: "move", id, x, y, dx: 0, dy: 0, by: "touch" })
  const lift = (x: number, y: number) => fingers.hand({ kind: "release", id, x, y, dx: 0, dy: 0, by: "touch", as: "tap" } as Act)
  const tap = (card: number, by: "touch" | "mouse" = "touch") => {
    press(...spot(card), by)
    lift(...spot(card))
  }
  const key = (k: string, repeat = false) => fingers.key({ key: k, repeat })
  const kinds = () => said.splice(0).map((a) => `${a.kind} ${a.card}`)
  return { said, cards, fingers, spot, press, move, lift, tap, key, kinds, at, hand }
}

test("one tap plays a card once; one that cannot be played says so; while others play it is only a look", () => {
  const t = table()
  t.tap(12)
  assert.deepEqual(t.kinds(), ["look 12", "play 12"])
  t.tap(13)
  assert.deepEqual(t.kinds(), ["look 13", "no 13"])
  t.at.live = false
  t.tap(12)
  assert.deepEqual(t.kinds(), ["look 12"])
  assert.equal(t.press(100, 20), false, "a press on the table is the game's")
})

test("a second finger does nothing while the first is down", () => {
  const t = table()
  t.press(...t.spot(12))
  assert.equal(t.fingers.hand({ kind: "press", id: 99, x: t.spot(14)[0], y: t.spot(14)[1], by: "touch" }), false)
  assert.equal(t.fingers.hand({ kind: "release", id: 99, x: t.spot(14)[0], y: t.spot(14)[1], dx: 0, dy: 0, by: "touch", as: "tap" }), false)
  t.lift(...t.spot(12))
  assert.deepEqual(t.kinds(), ["look 12", "play 12"])
})

test("lifted off the hand, a tap is a change of mind", () => {
  const t = table()
  t.press(...t.spot(12))
  t.lift(t.spot(12)[0], 440 + 30)
  assert.deepEqual(t.kinds(), ["look 12"])
  assert.equal(t.fingers.shown, false)
})

test("a finger that slides along the hand looks from card to card and plays none; a tap on that one then does", () => {
  const t = table()
  t.press(...t.spot(10))
  for (const c of [11, 12, 13, 14]) t.move(...t.spot(c))
  t.lift(...t.spot(14))
  assert.deepEqual(t.kinds(), ["look 10", "look 11", "look 12", "look 13", "look 14", "look 14"])
  t.tap(14)
  assert.deepEqual(t.kinds(), ["play 14"])
})

test("a card is dragged to where it may go; anywhere else it goes back", () => {
  const t = table()
  const drag = (card: number, x: number, y: number) => {
    t.press(...t.spot(card))
    t.move(t.spot(card)[0], 270)
    assert.equal(t.fingers.carrying, card)
    t.move(x, y)
    t.lift(x, y)
    assert.equal(t.fingers.carrying, null)
  }
  drag(12, 90, 100)
  assert.deepEqual(t.said.at(-2), { kind: "carry", card: 12, x: 90, y: 100, over: "pile" })
  assert.deepEqual(t.said.at(-1), { kind: "drop", card: 12, to: "pile" })
  assert.deepEqual(t.said.filter((a) => a.kind === "grab").length, 1)
  for (const [card, x] of [[12, 300], [13, 90]] as const) {
    drag(card, x, 100)
    assert.deepEqual(t.said.at(-2), { kind: "carry", card, x, y: 100, over: null })
    assert.deepEqual(t.said.at(-1), { kind: "back", card })
  }
  drag(12, 90, 280)
  assert.deepEqual(t.said.at(-1), { kind: "back", card: 12 })
})

test("nothing is picked up while others play, and a turn that ends in mid-carry drops nothing", () => {
  const t = table()
  t.at.live = false
  t.press(...t.spot(12))
  t.move(90, 100)
  t.lift(90, 100)
  assert.deepEqual(t.kinds(), ["look 12"])
  t.at.live = true
  t.press(...t.spot(12))
  t.move(90, 100)
  t.at.live = false
  t.lift(90, 100)
  assert.equal(t.kinds().at(-1), "back 12")
})

test("a pause or another's move puts a carried card back, and the lift after it does nothing", () => {
  for (const stop of [(t: ReturnType<typeof table>) => t.fingers.letGo(), (t: ReturnType<typeof table>) => void t.fingers.hand({ kind: "cancel", id: 1 })]) {
    const t = table()
    t.press(...t.spot(12))
    t.move(90, 100)
    t.kinds()
    stop(t)
    assert.deepEqual(t.kinds(), ["back 12"])
    assert.equal(t.fingers.carrying, null)
    t.lift(90, 100)
    assert.deepEqual(t.kinds(), [])
  }
})

test("in a tight hand the first touch looks and asks, the second plays; a mouse, which has looked already, plays at once", () => {
  const t = table({ count: 16, area: { x: 0, y: 300, w: 320, h: 90 } })
  assert.equal(t.hand().tight, true)
  t.tap(14)
  assert.deepEqual(t.said.splice(0), [{ kind: "look", card: 14, asks: false }, { kind: "look", card: 14, asks: true }])
  assert.equal(t.fingers.chosen, 14)
  t.tap(16)
  assert.deepEqual(t.kinds(), ["look 16", "look 16"])
  t.tap(16)
  assert.deepEqual(t.kinds(), ["play 16"])
  assert.equal(t.fingers.chosen, null)
  t.tap(18, "mouse")
  assert.deepEqual(t.kinds(), ["look 18", "play 18"])
})

test("keys: the first shows the cursor, the arrows move it and stop at the ends, Enter and Space play once", () => {
  const t = table()
  t.key("Enter")
  assert.deepEqual(t.kinds(), ["look 10"])
  t.key("Enter")
  t.key("Enter", true)
  t.key(" ", true)
  assert.deepEqual(t.kinds(), ["play 10"])
  t.key("ArrowLeft")
  assert.deepEqual(t.kinds(), [])
  for (let i = 0; i < 9; i++) t.key("ArrowRight", i > 0)
  assert.deepEqual(t.kinds(), ["look 11", "look 12", "look 13", "look 14", "look 15"])
  t.key("ArrowLeft")
  t.key(" ")
  assert.deepEqual(t.kinds(), ["look 14", "play 14"])
  assert.equal(t.key("ArrowUp"), false, "one row: up is the game's")
  assert.equal(t.key("Escape"), false)
})

test("keys in rows: up and down go to the nearest card of the next row", () => {
  const t = table({ count: 14, area: { x: 0, y: 300, w: 320, h: 260 } })
  assert.equal(t.hand().rows, 3)
  t.key("ArrowRight")
  t.key("ArrowRight")
  t.key("ArrowDown")
  t.key("ArrowDown")
  t.key("ArrowDown")
  const rows = t.kinds().map((k) => t.hand().spots[t.cards.indexOf(Number(k.split(" ")[1]))]?.row)
  assert.deepEqual(rows, [0, 0, 1, 2])
  t.key("ArrowUp")
  assert.equal(t.hand().spots[t.cards.indexOf(t.fingers.cursor as number)]?.row, 1)
})

test("a key does nothing while a finger holds a card, and in an empty hand", () => {
  const t = table()
  t.press(...t.spot(12))
  t.key("Enter")
  assert.deepEqual(t.kinds(), ["look 12"])
  t.lift(...t.spot(12))
  t.cards.length = 0
  assert.equal(t.key("Enter"), false)
})

test("the cursor stays with its card as others come and go; when its card is gone, the one in its place is shown before it can be played", () => {
  const t = table()
  for (const k of ["Enter", "ArrowRight", "ArrowRight"]) t.key(k)
  t.cards.splice(0, 1)
  t.kinds()
  t.key("ArrowRight")
  assert.deepEqual(t.kinds(), ["look 13"])
  t.key("ArrowLeft")
  t.cards.splice(t.cards.indexOf(12), 1)
  t.kinds()
  t.key("Enter")
  assert.deepEqual(t.kinds(), ["look 13"])
  t.cards.splice(t.cards.indexOf(13), 1)
  t.key("ArrowRight")
  assert.deepEqual(t.kinds(), ["look 14"])
  t.cards.length = 1
  t.key("Enter")
  assert.deepEqual(t.kinds(), ["look 11"])
})

test("what may be played stands up, and further under the cursor; while others play nothing does", () => {
  const t = table()
  const { lift } = t.hand()
  assert.deepEqual(t.cards.map((c) => t.fingers.up(c)), [lift, 0, lift, 0, lift, 0])
  t.key("Enter")
  assert.deepEqual([10, 11, 12].map((c) => t.fingers.up(c)), [lift * 2, 0, lift])
  t.at.live = false
  t.fingers.letGo()
  assert.ok(t.cards.every((c) => t.fingers.up(c) === 0))
})

test("a mouse over the hand looks, and leaves nothing standing when it goes", () => {
  const t = table()
  const hover = (x: number, y: number) => t.fingers.hand({ kind: "hover", x, y })
  assert.equal(hover(...t.spot(13)), true)
  hover(...t.spot(13))
  assert.deepEqual(t.kinds(), ["look 13"])
  assert.equal(hover(5, 5), false)
  assert.equal(t.fingers.shown, false)
})

test("the marks are three shapes in two tones, inside the hand's room, and refuse two tones too near", () => {
  assert.throws(() => cardMarks({ ink: "#777777", edge: "#888888" }), /3 to 1/)
  const area = { x: 0, y: 0, w: 320, h: 130 }
  const hand = fitHand({ count: 5, area, ratio: 1.4, most: 100, fan: 0.12 })
  const marks = cardMarks({ ink: "#ffffff", edge: "#102030" })
  const shape = (name: "playable" | "chosen" | "cursor") => {
    const points: number[][] = []
    const tones: unknown[] = []
    const pen = { save() {}, restore() {}, beginPath() {}, moveTo: (x: number, y: number) => points.push([x, y]), lineTo: (x: number, y: number) => points.push([x, y]), stroke() { tones.push(this.strokeStyle) }, strokeStyle: "" }
    marks[name](pen as never, hand, 2, hand.lift * 2)
    assert.ok(tones.includes("#ffffff") && tones[0] === "#102030", name)
    assert.ok(points.every(([, y]) => (y as number) >= area.y), name)
    return points
  }
  assert.equal(new Set([shape("playable"), shape("chosen"), shape("cursor")].map((p) => p.length)).size, 3)
  // Over what shows of the card, so the next one never hides it.
  const s = hand.spots[2] as { x: number }
  assert.ok(shape("playable").every(([x]) => (x as number) >= s.x && (x as number) <= s.x + hand.step))
})

test("a card says what it is, where it is and whether it can be played", () => {
  assert.equal(sayCard("7 of moons", 2, 8, true), "7 of moons, card 3 of 8, can be played")
  assert.equal(sayCard("storm", 0, 1, false), "storm, card 1 of 1")
})
