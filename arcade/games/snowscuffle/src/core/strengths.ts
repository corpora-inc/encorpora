import { type KidId, KIDS, Mindless, Player, playOut } from "./kids.ts"
import { type RivalId, RIVAL_IDS } from "./rivals.ts"
import { Scuffle } from "./sim.ts"
import { setupFor, YARDS } from "./yards.ts"

export type Who = KidId | "taps" | "pulls" | "one key" | "two throws"
const make = (who: Who, seed: number) => (who === "taps" || who === "pulls" || who === "one key" || who === "two throws" ? new Mindless(who, seed) : new Player(KIDS[who], seed))

/** Rounds won, shared and lost of `n`, and how long one lasts. */
export function record(who: Who, yard: number, wins: number, losses: number, n: number) {
  const out = { won: 0, shared: 0, lost: 0, seconds: 0, hits: 0, against: 0 }
  const met: readonly RivalId[] = RIVAL_IDS.slice(0, Math.max(2, Math.min(RIVAL_IDS.length, yard)))
  for (let k = 1; k <= n; k++) {
    const s = playOut(new Scuffle(setupFor(yard, wins, losses, met, k * 7919 + yard)), make(who, k * 31 + 5))
    out[s.over === 1 ? "won" : s.over === 2 ? "lost" : "shared"] += 1
    out.seconds += s.time / n
    out.hits += s.score / n
    out.against += s.against / n
  }
  return out
}
export function strengths(n: number): (string | number)[][] {
  const who: readonly Who[] = ["tapper", "careless", "middling", "careful", "taps", "pulls", "one key", "two throws"]
  const pct = (w: Who, y: number, wins: number) => Math.round((record(w, y, wins, 0, n).won / n) * 100)
  return [["Yard", ...who, "seconds"], ["---", ...who.map(() => "---"), "---"], ...YARDS.flatMap((y, i) => [0, 20].map((wins) => [`${y.name}${wins ? ", all wins in" : ""}`, ...who.map((w) => pct(w, i, wins)), Math.round(record("middling", i, wins, 0, n).seconds)]))]
}
