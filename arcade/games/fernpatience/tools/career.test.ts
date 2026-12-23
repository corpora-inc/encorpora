// The long game, played for real: something new all the way, and three kinds of
// child who all keep winning.

import assert from "node:assert/strict"
import { test } from "node:test"

import { longestGap } from "../../../kit/src/career.ts"
import { CHILDREN, type Child, career } from "./career-sim.ts"

const byVisit = (news: readonly { session: number; what: string }[]) => {
  const out: Record<string, string[]> = {}
  for (const { session, what } of news) out[session] = [...(out[session] ?? []), what]
  return out
}

test("something new in each of the first ten visits, and no long wait after", () => {
  for (const child of CHILDREN) for (const seed of [1, 2, 3, 4]) {
    const { news } = career(child, { seed })
    const by = byVisit(news)
    for (let s = 1; s <= 10; s++) assert.ok(by[s], `${child.name}, seed ${seed}: nothing new in visit ${s}`)
    // Real new things: a find turned to gold is an old one in a better coat, and does not count.
    const fresh = byVisit(news.filter((n) => !n.what.startsWith("gold:")))
    assert.ok(longestGap(fresh, 100).sessions < 10, `${child.name}, seed ${seed}: ${JSON.stringify(longestGap(fresh, 100))}`)
    // Even with every find left out: guests, looks, patiences, places.
    const big = byVisit(news.filter((n) => !/^(find|gold):/.test(n.what)))
    assert.ok(longestGap(big, 100).sessions < 10, `${child.name}, seed ${seed}: ${JSON.stringify(longestGap(big, 100))}`)
  }
})

test("a child who loses is dealt what they can win: careless, simple and patient all keep a fair share", () => {
  const least = { gentle: { careless: 0.4, simple: 0.5, patient: 0.75 }, kind: { careless: 0.28, simple: 0.28, patient: 0.45 } } as const
  for (const child of CHILDREN) for (const mood of ["gentle", "kind"] as const) {
    const { won } = career(child, { mood, sessions: 60 })
    const share = (a: number, b: number) => won.slice(a, b).filter(Boolean).length / (b - a)
    const want = least[mood][child.name as "simple"]
    for (const [a, b] of [[0, 40], [40, 80], [80, 120]] as const) assert.ok(share(a, b) >= want, `${child.name}, ${mood}, deals ${a} to ${b}: ${share(a, b).toFixed(2)}`)
  }
})

test("the youngest wins in the first visit, and at the hundredth something is still ahead", () => {
  for (const child of CHILDREN) assert.ok(career(child, { sessions: 1, mood: "gentle" }).wins >= 1, child.name)
  const { save } = career(CHILDREN[2] as Child, { mood: "gentle" })
  assert.ok(save.guests.includes(0) || save.book.includes(1) || save.cards < 11_000, "all found by the hundredth visit")
})
