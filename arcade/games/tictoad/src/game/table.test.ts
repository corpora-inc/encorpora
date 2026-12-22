import assert from "node:assert/strict"
import { test } from "node:test"

import { playRooms } from "../../../../parts/shell/rooms.ts"
import { PONDS } from "../core/ponds.ts"
import { Table } from "./table.ts"

const FRAMES = [[320, 568], [390, 844], [768, 1024], [1280, 800], [1366, 768], [568, 320], [844, 390]] as const

test("every pad is big enough for a finger, in every frame, and a finger on it finds it", () => {
  for (const [w, h] of FRAMES)
    for (const p of PONDS) {
      const t = new Table(p.rules)
      t.fit(playRooms(w, h, { top: 0, right: 0, bottom: 0, left: 0 }).area)
      const boards = t.tight ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [-1]
      for (const lens of boards) {
        t.lens = lens
        const cells = lens >= 0 ? Array.from({ length: 9 }, (_, c) => lens * 9 + c) : Array.from({ length: t.across ** 2 }, (_, c) => c)
        for (const c of cells) {
          const { x, y, s } = t.at(c)
          assert.ok(s >= 44, `${p.id} at ${w}x${h}: ${s.toFixed(1)}`)
          assert.ok(x - s / 2 >= -0.5 && x + s / 2 <= w + 0.5 && y - s / 2 >= -0.5 && y + s / 2 <= h + 0.5, `${p.id} at ${w}x${h}`)
          assert.deepEqual(t.under(x, y), { cell: c })
        }
      }
      if (t.tight) {
        t.lens = -1
        const b = t.board(5)
        assert.ok(b.w >= 44)
        assert.deepEqual(t.under(b.x + 5, b.y + 5), { board: 5 })
      }
    }
})
