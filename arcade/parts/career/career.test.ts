import assert from "node:assert/strict"
import { test } from "node:test"

import { careerProblems } from "../../kit/src/career.ts"
import type { Arcade } from "../../kit/src/index.ts"
import { defineSave, flags, keys, tally } from "../save/index.ts"
import { Seam } from "../seam/index.ts"
import { type Career, careerFaults, careerTable, simulate, simulateVisits, toReport } from "./index.ts"

/** A look every `every` sessions, a level a session until `levels`. */
async function career(every: number, levels: number, sessions = 100): Promise<Career> {
  const looks: string[] = []
  let level = 0
  let coins = 0
  return simulate({
    sessions,
    play: (n) => {
      if (n % every === 0) looks.push(`coat:${n}`)
      level = Math.min(levels, level + 1)
      coins += 5
    },
    had: () => ({ look: looks, level, coins }),
    notNews: ["coins"],
  })
}

test("each session says what it brought, by kind and name, and what there is by then", async () => {
  const c = await career(3, 2)
  assert.deepEqual(c.sessions.slice(0, 4), [
    { n: 1, new: ["level 1"], totals: { look: 0, level: 1, coins: 5 } },
    { n: 2, new: ["level 2"], totals: { look: 0, level: 2, coins: 10 } },
    { n: 3, new: ["look coat:3"], totals: { look: 1, level: 2, coins: 15 } },
    { n: 4, new: [], totals: { look: 1, level: 2, coins: 20 } },
  ])
  assert.equal(c.longestDry, 2)
  assert.deepEqual(JSON.parse(JSON.stringify(c)), c, "plain JSON")
})

test("the bar: something in each of the first ten, and no ten in a row with nothing to the fiftieth", async () => {
  assert.deepEqual(careerFaults(await career(5, 40)), [])
  assert.deepEqual(careerFaults(await career(5, 8)), ["session 9 brought nothing new"])
  assert.deepEqual(careerFaults(await career(12, 11)), ["10 sessions with nothing new, to session 22", "10 sessions with nothing new, to session 34", "10 sessions with nothing new, to session 46"])
})

test("printed, it is what the acceptance check reads", async () => {
  const report = toReport(await career(5, 40), { game: "pond", session: "ten minutes" })
  assert.deepEqual(careerProblems(JSON.parse(JSON.stringify(report)), "pond"), [])
  assert.deepEqual(report.marks.map((m) => m.session), [1, 5, 10, 20, 50, 100])
  assert.equal(report.longestGap.sessions, 4)
})

test("the table has a row for each mark, and says the longest wait", async () => {
  const table = careerTable(await career(5, 40, 20)).split("\n")
  assert.deepEqual(table.slice(0, 3), ["| Session | look | level | coins | New since |", "| --- | --- | --- | --- | --- |", "| 1 | 0 | 1 | 5 | 1 |"])
  assert.equal(table[5], "| 20 | 4 | 20 | 100 | 12 |")
  assert.equal(table.at(-1), "The longest wait for something new: 0 sessions.")
})

const pond = defineSave({ version: 1, fields: { level: tally(4), own: keys(), seen: flags(), note: keys(100_000) } })
const open = (arcade: Arcade) => new Seam(arcade, { game: "pond", save: pond, offers: {}, offerEvent: null })

test("every session loads what the last one stored: what is not stored, or not read back whole, is not something new", async () => {
  const found: number[] = []
  const career = await simulateVisits({
    sessions: 8,
    open,
    play: (seam, n) => {
      found.push(seam.save.level)
      seam.save.level += 1
      // On the sixth day the game forgets to store.
      if (n !== 6) void seam.store()
    },
    had: (seam) => ({ level: seam.save.level }),
  })
  // The reader stops at 4, however far the round went.
  assert.deepEqual(found, [0, 1, 2, 3, 4, 4, 4, 4])
  assert.deepEqual(career.sessions.map((s) => s.new.length), [1, 1, 1, 1, 0, 0, 0, 0])
  assert.equal(career.longestDry, 4)
  const lost = await simulateVisits({ sessions: 2, open, play: (seam) => { seam.save.level += 1 }, had: (seam) => ({ level: seam.save.level }) })
  assert.equal(lost.longestDry, 2)
})

test("a save that outgrows the host stops the career, and says when", async () => {
  const play = (seam: ReturnType<typeof open>, n: number) => {
    for (let i = 0; i < 400; i++) seam.save.note.push(`${"x".repeat(30)}-${n}-${i}`)
    void seam.store()
  }
  await assert.rejects(simulateVisits({ sessions: 9, open, play, had: () => ({}) }), /after session \d the save is \d+ bytes/)
})
