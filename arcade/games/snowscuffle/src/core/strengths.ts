import { BEATS, type KidId, KIDS, Mindless, MINDLESS, type MindlessId, Player, playOut } from "./kids.ts"
import { type RivalId, RIVAL_IDS } from "./rivals.ts"
import { Scuffle } from "./sim.ts"
import { setupFor, YARDS } from "./yards.ts"

export type Who = KidId | MindlessId
const make = (who: Who, seed: number, beat?: number) => (who in KIDS ? new Player(KIDS[who as KidId], seed) : new Mindless(who as MindlessId, seed, beat))

/** Rounds won, shared and lost of `n`, and how long one lasts. */
export function record(who: Who, yard: number, wins: number, losses: number, n: number, beat?: number) {
  const out = { won: 0, shared: 0, lost: 0, seconds: 0, hits: 0, against: 0 }
  const met: readonly RivalId[] = RIVAL_IDS.slice(0, Math.max(2, Math.min(RIVAL_IDS.length, yard)))
  for (let k = 1; k <= n; k++) {
    const s = playOut(new Scuffle(setupFor(yard, wins, losses, met, k * 7919 + yard)), make(who, k * 31 + 5, beat))
    out[s.over === 1 ? "won" : s.over === 2 ? "lost" : "shared"] += 1
    out.seconds += s.time / n
    out.hits += s.score / n
    out.against += s.against / n
  }
  return out
}
/** Hands that do not look, at the pace that suits them best. */
export const best = (who: Who, yard: number, wins: number, losses: number, n: number): number => (who in KIDS ? record(who, yard, wins, losses, n).won : Math.max(...BEATS.map((beat) => record(who, yard, wins, losses, n, beat).won)))
export function strengths(n: number): (string | number)[][] {
  const who: readonly Who[] = [...(Object.keys(KIDS) as KidId[]), ...MINDLESS]
  const pct = (w: Who, y: number, wins: number) => Math.round((best(w, y, wins, 0, n) / n) * 100)
  return [["Yard", ...who, "seconds"], ["---", ...who.map(() => "---"), "---"], ...YARDS.flatMap((y, i) => [0, 20].map((wins) => [`${y.name}${wins ? ", all wins in" : ""}`, ...who.map((w) => pct(w, i, wins)), Math.round(record("middling", i, wins, 0, n).seconds)]))]
}
