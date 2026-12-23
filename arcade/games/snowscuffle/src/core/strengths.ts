import { BEATS, type Kid, type KidId, KIDS, Mindless, MINDLESS, type MindlessId, OTHERS, Player, playOut } from "./kids.ts"
import { type RivalId, RIVAL_IDS } from "./rivals.ts"
import { Scuffle } from "./sim.ts"
import { setupFor, YARDS } from "./yards.ts"

const CHILDREN: Readonly<Record<string, Kid>> = { ...KIDS, ...OTHERS }
export type Who = KidId | keyof typeof OTHERS | MindlessId
const make = (who: Who, seed: number, beat?: number) => (who in CHILDREN ? new Player(CHILDREN[who] as Kid, seed) : new Mindless(who as MindlessId, seed, beat))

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
export const best = (who: Who, yard: number, wins: number, losses: number, n: number): number => (who in CHILDREN ? record(who, yard, wins, losses, n).won : Math.max(...BEATS.map((beat) => record(who, yard, wins, losses, n, beat).won)))
/** The rest of the hands that do not look, whichever does best. */
const REST = ["taps", "pulls", "one key", "two throws", "one place"] as const satisfies readonly MindlessId[]
export function strengths(n: number): (string | number)[][] {
  const kids = Object.keys(CHILDREN) as Who[]
  const blind = MINDLESS.filter((m) => !(REST as readonly string[]).includes(m))
  const pct = (won: number) => Math.round((won / n) * 100)
  return [
    ["Yard", ...kids, ...blind, "other blind hands", "seconds"],
    ["---", ...[...kids, ...blind, "", ""].map(() => "---")],
    ...YARDS.flatMap((y, i) => [0, 12].map((wins) => [`${y.name}${wins ? ", all wins in" : ""}`, ...[...kids, ...blind].map((w) => pct(best(w, i, wins, 0, n))), pct(Math.max(...REST.map((w) => best(w, i, wins, 0, n)))), Math.round(record("middling", i, wins, 0, n).seconds)])),
  ]
}
