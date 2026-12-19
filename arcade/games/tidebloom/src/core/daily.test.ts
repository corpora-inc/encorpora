// Today's pool: made on the device from the date alone, the same for
// everyone that day, and won by the careful player before anyone sees it.

import assert from "node:assert/strict"
import { test } from "node:test"

import { dailyShells, makeDaily } from "./daily.ts"
import { Game } from "./game.ts"
import { carefulMove } from "./players.ts"

const dates = Array.from({ length: 60 }, (_, i) => {
  const d = new Date(2027, 0, 1 + i * 6)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
})

test("every day's pool is won by the careful player in its par, and the par asks for some planning", () => {
  const pars: number[] = []
  for (const date of dates) {
    const daily = makeDaily(date)
    const game = new Game(daily.setup())
    for (let i = 0; i < 80 && !game.over; i++) {
      const m = carefulMove(game)
      assert.ok(m, `${date}: the careful player always has a move until the end`)
      game.playAhead(m[0], m[1], m[2])
    }
    assert.equal(game.over, "won", `${date} is won`)
    assert.equal(game.moves, daily.par, `${date} is won in its par`)
    assert.ok(daily.par >= 9 && daily.par <= 50, `${date}: par ${daily.par}`)
    pars.push(daily.par)
  }
  pars.sort((a, b) => a - b)
  console.log(`daily pars over ${dates.length} days: min ${pars[0]}, median ${pars[pars.length >> 1]}, max ${pars.at(-1)}`)
})

test("a date always makes the same pool, and different dates make different ones", () => {
  const a = makeDaily("2027-05-05")
  const b = makeDaily("2027-05-05")
  const c = makeDaily("2027-05-06")
  assert.equal(a.seed, b.seed)
  assert.equal(a.par, b.par)
  assert.deepEqual(new Game(a.setup()).toData(), new Game(b.setup()).toData())
  assert.notDeepEqual(new Game(a.setup()).toData(), new Game(c.setup()).toData())
})

test("shells go by moves against the par", () => {
  // par 12: three within 14, two within 21, then one; a tide costs a shell.
  assert.equal(dailyShells(12, 12), 3)
  assert.equal(dailyShells(12, 14), 3)
  assert.equal(dailyShells(12, 15), 2)
  assert.equal(dailyShells(12, 21), 2)
  assert.equal(dailyShells(12, 22), 1)
  assert.equal(dailyShells(12, 12, 1), 2)
  assert.equal(dailyShells(12, 12, 3), 1)
})
