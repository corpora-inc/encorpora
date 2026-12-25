// Which purchase is best now: the one that pays itself back soonest,
// counting the wait to afford it. The game points at it (a glow on the button,
// a bouncing arrow on the station) in the first steps, and after that only when
// a child has bought nothing for a while; the choosing is the child's. The
// careful simulated player buys by it.

import { type BuyId, buy, playPay, priceOf, purchases, rates, type Run, type State } from "./state.ts"

/** Seconds with something within reach and nothing bought, after which the game points at the best of it. (On a first visit's first steps it points at once.) */
export const POINT_AFTER = 25

export type Advice = { id: BuyId; price: number; gain: number; score: number }

function copyRun(r: Run): Run {
  return { ...r, lv: [...r.lv], ot: [...r.ot], bought: [...r.bought], gl: [...r.gl], gf: [...r.gf], wl: [...r.wl] }
}

/** How much more a second (on average, nobody tapping) a purchase would earn. */
export function gainOf(s: State, id: BuyId, before = playPay(rates(s))): number {
  const saved = s.run
  const counts = { ...s.counts }
  s.run = copyRun(saved)
  s.run.pearls = saved.pearls
  const price = priceOf(s, id)
  if (price !== null && saved.pearls < price) s.run.pearls = price
  let after = before
  if (buy(s, id)) after = playPay(rates(s))
  s.run = saved
  s.counts = counts
  return after - before
}

/**
 * Every purchase with its gain and a score: seconds to afford it plus seconds
 * for it to pay itself back. Lower is better.
 */
export function advise(s: State): Advice[] {
  const before = playPay(rates(s))
  const income = Math.max(before, 1e-9)
  const out: Advice[] = []
  for (const { id, price } of purchases(s)) {
    let gain = gainOf(s, id, before)
    // A garden place that pays in its own way (fireworks to catch, wishes) is worth opening, and growing, when cheap.
    if (gain <= 0 && id.kind === "wing") gain = before * ((s.run.wl[id.wing] ?? 0) <= 0 ? 0.05 : 0.005)
    const wait = Math.max(0, price - s.run.pearls) / income
    const score = gain > 0 ? wait + price / gain : Number.POSITIVE_INFINITY
    out.push({ id, price, gain, score })
  }
  out.sort((a, b) => a.score - b.score || a.price - b.price)
  return out
}

/** The best purchase now, or null. */
export function best(s: State): Advice | null {
  const all = advise(s)
  const top = all[0]
  return top && Number.isFinite(top.score) ? top : null
}
