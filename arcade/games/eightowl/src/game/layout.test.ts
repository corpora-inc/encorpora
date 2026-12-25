import assert from "node:assert/strict"
import { test } from "node:test"

import { type Box, CardTable, inside, touched } from "../card-table/index.ts"
import { SIZES } from "../../../../parts/layout-tool/index.ts"
import { WISHES } from "../core/deeds.ts"
import { HAND_MOST } from "../core/rules.ts"
import { IN_CORNER, nextMark, wishSuits, wishWide } from "./cards.ts"
import { MANNERS, WORDS, wishLine } from "./words.ts"
import { fitsPlace, introRoom, layout, type Room, sayAt, sayHalf, sayPx, spotBox, wishCard } from "./layout.ts"

const LONGEST = Math.max(...[...Object.values(WORDS).flat(), ...MANNERS.flat()].map((x) => x.length))
const NONE = { top: 0, right: 0, bottom: 0, left: 0 }
const ROOMS: Room[] = [[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [1024, 768], [1280, 720], [1440, 900], [667, 375], [844, 390], [568, 276]].map(([w, h]) => ({ w, h, inset: NONE }) as Room)
// The very frames the layout walk tries (arcade/parts/layout-tool).
ROOMS.push(...SIZES)
ROOMS.push({ w: 390, h: 844, inset: { top: 47, right: 0, bottom: 34, left: 0 } }, { w: 844, h: 390, inset: { top: 0, right: 47, bottom: 21, left: 47 } })

test("at every size, with every hand and every number of owls: all of it is in the frame, apart, and can be touched", () => {
  for (const room of ROOMS)
    for (const owls of [1, 2, 3])
      for (let n = 1; n <= HAND_MOST; n++) for (const open of [0, 2]) {
        const at = layout(room, owls, n, open)
        const where = `${room.w}x${room.h}, ${owls} owls, ${n} cards, ${open} open`
        const frame: Box = { x: room.inset.left, y: room.inset.top, w: room.w - room.inset.left - room.inset.right, h: room.h - room.inset.top - room.inset.bottom }
        const within = (b: Box, what: string) => assert.ok(b.x >= frame.x - 1 && b.y >= frame.y - 1 && b.x + b.w <= frame.x + frame.w + 1 && b.y + b.h <= frame.y + frame.h + 1, `${where}: ${what} is out: ${JSON.stringify(b)}`)
        at.hand.boxes.forEach((b, i) => {
          within(b, `card ${i}`)
          assert.ok(b.w >= 44 && b.h >= 44, `${where}: card ${i} is ${b.w}x${b.h}`)
          // The middle of what shows of a card is that card.
          assert.ok(b.y > at.bar.y + at.bar.h || b.x > at.bar.x + at.bar.w, `${where}: card ${i} is under the bar`)
          assert.equal(touched(at.hand.boxes, b.x + Math.min(b.w, 44) / 2, b.y + b.h / 2), i, where)
        })
        // As it is drawn, arc and all.
        for (const c of at.hand.spots) assert.ok(c.y + (c.w * 1.4) / 2 <= frame.y + frame.h + 3, `${where}: a card hangs out`)
        for (const b of at.names) {
          within(b, "a suit")
          assert.ok(b.w >= 60, where)
        }
        const [stock, pile] = [spotBox(at.stock), spotBox(at.pile)]
        within(stock, "the stock")
        assert.ok(stock.w >= 44 && stock.h >= 44, `${where}: the stock is ${stock.w}`)
        // The stock, what lies open, the pile, the sign: in a row, and apart.
        const row = [stock, ...at.open.map(spotBox), pile]
        for (const [i, b] of row.entries()) {
          within(b, `pile ${i}`)
          assert.ok(b.w >= 44 && b.h >= 44, `${where}: pile ${i} is ${b.w}x${b.h}`)
          if (i > 0) assert.ok((row[i - 1] as Box).x + (row[i - 1] as Box).w < b.x, `${where}: pile ${i} is over the one before`)
        }
        // What says which card it is, is never under another card.
        at.hand.boxes.forEach((b, i) => {
          const s = at.hand.spots[i] as { w: number }
          for (const m of Object.values(IN_CORNER)) {
            assert.ok((m.x + m.r) * s.w <= b.w + 0.5, `${where}: card ${i} is covered from the side`)
            assert.ok((m.y + m.r) * s.w <= b.h + 0.5, `${where}: card ${i} is covered from below`)
          }
        })
        assert.ok(pile.x + pile.w < at.sign.x - at.sign.r, where)
        within({ x: at.sign.x - at.sign.r, y: at.sign.y - at.sign.r, w: at.sign.r * 2, h: at.sign.r * 2 }, "the suit to match")
        assert.ok(Math.max(stock.y + stock.h, pile.y + pile.h) <= (at.hand.boxes[0] as Box).y + 1, `${where}: the hand is over the piles`)
        for (const o of at.owls) {
          assert.ok(o.r >= 22, `${where}: an owl of ${o.r}`)
          within({ x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 }, "an owl")
          assert.ok(!inside(at.bar, o.x - o.r, o.y), `${where}: an owl is under the bar`)
        }
      }
})

test("what an owl says is clear of its face, of the bar and of the edge, at every size, for the longest words there are", () => {
  for (const room of ROOMS)
    for (const owls of [1, 2, 3]) {
      const at = layout(room, owls, 5, 2)
      const px = sayPx(room)
      // The longest line of all, as wide as a wide serif draws it; and every wish, its cards beside its words.
      const wide = (text: string) => text.length * px * 0.56
      const bubbles = [
        { half: (LONGEST * px * 0.56) / 2 + px, tall: sayHalf(px, false), within: false },
        ...WISHES.flat().flatMap((w) => {
          const bare = wishWide(w, wishCard(px)) / 2 + px * 0.4
          const said = bare + (wide(wishLine(w)) + px * 0.6) / 2
          // Its cards always stand inside its own place; its words beside them only where they do too.
          assert.ok(nextMark(w, wishCard(px)) >= 9, `${room.w}x${room.h}: a mark of ${nextMark(w, wishCard(px))} px`)
          assert.ok(fitsPlace(at, bare), `${room.w}x${room.h}, ${owls} owls: ${wishLine(w)} is wider than its place`)
          return [{ half: bare, tall: sayHalf(px, true), within: true }, ...(fitsPlace(at, said) ? [{ half: said, tall: sayHalf(px, true), within: true }] : [])]
        }),
      ]
      // A suit's mark on a wish's card can be made out on the smallest phone.
      assert.ok(wishCard(px) * 0.72 >= 11, `${room.w}x${room.h}: a mark ${wishCard(px) * 0.72} px wide`)
      for (const { half, tall, within } of bubbles)
        at.owls.forEach((o, i) => {
          const p = sayAt(at, room, i, half, tall, within)
          const where = `${room.w}x${room.h}, owl ${i} of ${owls}`
          assert.ok(p.y + tall <= o.y - o.r * 0.7, `${where}: over its face`)
          assert.ok(p.y - tall >= room.inset.top - 1, `${where}: off the top`)
          assert.ok(p.x - half >= room.inset.left && p.x + half <= room.w - room.inset.right, `${where}: off the side`)
          // A wish reaches over nobody else's head.
          for (const [k, other] of at.owls.entries()) assert.ok(!within || k === i || Math.abs(other.x - p.x) >= half + other.r * 0.62, `${where}: over the next one's head`)
          const { bar } = at
          assert.ok(p.x - half >= bar.x + bar.w || p.y - tall >= bar.y + bar.h - 1, `${where}: over the bar`)
        })
    }
})

test("a wish shows what to lay: the suit on the pile again for the same, one unlike the last for a new one, and every suit for each", () => {
  const now = { suit: 2, lit: 3, laid: [] }
  assert.deepEqual(wishSuits({ is: "run", kind: { is: "steady" }, n: 3 }, now), [[2], [2], [2]])
  // Any suit but the one on the pile, and no one suit more than another; after that, any.
  for (const laid of [[], [1], [1, 2]]) {
    const row = wishSuits({ is: "run", kind: { is: "restless" }, n: 3 }, { ...now, laid })
    row.forEach((x, i) => {
      assert.deepEqual(x, i < laid.length ? [laid[i]] : i === laid.length ? [0, 1, 3] : [0, 1, 2, 3])
    })
  }
  assert.deepEqual(wishSuits({ is: "each", n: 4 }, now), [[0], [1], [2], [3]])
  assert.deepEqual(wishSuits({ is: "lit", n: 4 }, now), [[3], [3], [3], [3]])
  assert.deepEqual(wishSuits({ is: "lay", suit: 1, n: 3 }, now), [[1], [1], [1]])
})

test("something new is shown whole at every size: the picture, the words under it, the button under them", () => {
  for (const room of ROOMS) {
    const at = introRoom(room)
    const where = `${room.w}x${room.h}`
    assert.ok(at.u >= 60, `${where}: drawn by ${at.u}`)
    assert.ok(at.y - at.u * 1.05 >= room.inset.top, where)
    // The words clear the picture, and the button clears the words, swelling and all.
    assert.ok(at.words - at.px * 0.6 >= at.y + at.u * 1.22, where)
    assert.ok(at.button.y - at.button.r - 2 >= at.words + at.px * 0.6, where)
    assert.ok(at.button.y + at.button.r + 2 <= room.h - room.inset.bottom, `${where}: the button is out`)
  }
})

test("the hand's cards do not swell as it empties", () => {
  for (const room of ROOMS) for (let n = 2; n <= HAND_MOST; n++) assert.ok(layout(room, 1, n - 1).hand.w <= layout(room, 1, 5).hand.w || n > 6)
})

const spot = (x: number, y: number) => ({ x, y, w: 60, turn: 0, up: true })
const table = () => {
  const landed: number[] = []
  return { landed, t: new CardTable({ ratio: 1.4, stiff: 170, damp: 0.82, paint: () => {}, landed: (c) => landed.push(c) }) }
}
const run = (t: CardTable, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) t.update(1 / 60)
}
const near = (at: { x: number; y: number } | null, x: number, y: number) => at !== null && Math.hypot(at.x - x, at.y - y) < 1
test("a card glides to where it belongs, is under the finger in the same frame, and goes back when it is let go", () => {
  const { t, landed } = table()
  t.put(1, spot(100, 100), { from: spot(0, 0) })
  assert.equal(t.moving, true)
  run(t, 1)
  assert.equal(t.moving, false)
  assert.deepEqual(landed, [1])
  t.lift(1, 110, 120)
  t.drag(210, 220)
  assert.ok(near(t.where(1), 200, 200))
  run(t, 0.5)
  assert.ok(near(t.where(1), 200, 200))
  t.drop()
  run(t, 1)
  assert.ok(near(t.where(1), 100, 100))
})
test("a card given away is gone once it is there; with reduced motion all of it is at once", () => {
  const { t } = table()
  t.put(1, spot(0, 0))
  t.leave(1, spot(100, 0))
  run(t, 1)
  assert.equal(t.has(1), false)
  t.put(2, spot(50, 50), { from: spot(0, 0) })
  t.calm = true
  t.update(1 / 60)
  assert.deepEqual(t.where(2), { x: 50, y: 50 })
  assert.equal(t.moving, false)
})
