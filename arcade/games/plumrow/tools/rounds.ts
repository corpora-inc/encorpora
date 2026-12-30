// A child who only taps: Play on the title, and the big button on every card.
// Every game is really played, by a simulated child against the animal as the
// game sets it up; the save is stored and loaded between sessions. No points,
// no problems, nothing chosen from a menu.
//
//     node tools/rounds.ts [careless|middle|careful] [sessions] [seed]   what each session was, and what it brought

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { ANIMALS, type Animal, Thinker } from "../src/core/animals.ts"
import { DROP, moveOf, other, type Side } from "../src/core/board.ts"
import { factsOf, JARS } from "../src/core/jars.ts"
import { CHILDREN, type ChildId } from "../src/core/players.ts"
import { Rng } from "../src/core/rng.ts"
import { PACK } from "../src/core/puzzles.ts"
import { TWISTS, twistOf } from "../src/core/twists.ts"
import { basketOpen, dayBefore, goldLids, packSolved, puzzlesSolved, runOpen, type SaveData, twistOpen, WON, WON_ALONE, WON_SECOND } from "../src/save.ts"
import { Match, type MatchStart } from "../src/game/match.ts"
import { greenShows } from "../src/game/marks.ts"
import { runStep, Seam } from "../src/game/seam.ts"
import { type Big, bigButton, easeOf, nextUp, type Plan } from "../src/tour.ts"
import { ITEMS } from "../src/wardrobe.ts"

/** `solves`: how often this child sees a puzzle through; it leaves the rest. */
/** Things finished in a session: about ten minutes. */
export const A_SESSION = 6

export type Told = { readonly session: number; readonly what: string; readonly who: string | null; readonly result: string; /** The drop that lost was taken back so often. */ readonly backs: number }

/** Everything there is to have and to have met, by name. */
const had = (seam: Seam) => {
  const { save } = seam
  const each = (bits: Record<string, number>) => TWISTS.filter((t) => t.id !== "classic").flatMap((t) => ANIMALS.flatMap((a, i) => ((bits[t.id] ?? 0) & (1 << i) ? [`${t.name}, ${a.name}`] : [])))
  return {
    animal: ANIMALS.filter((_, i) => i === 0 ? save.games > 0 : (save.animals[(ANIMALS[i - 1] as Animal).id].b & WON) !== 0).map((a) => a.name),
    way: [...TWISTS.filter((t) => t.id !== "classic" && twistOpen(save, t.id)).map((t) => t.name), ...(runOpen(save) ? ["Harvest run"] : []), ...(packSolved(save) > 0 ? ["Puzzles"] : []), ...(save.daily.days > 0 ? ["Today's puzzle"] : [])],
    blossom: ANIMALS.flatMap((a) => ([[WON, "a win"], [WON_SECOND, "a win second"], [WON_ALONE, "no help"]] as const).filter(([bit]) => save.animals[a.id].b & bit).map(([, name]) => `${a.name}, ${name}`)),
    jar: JARS.filter((_, i) => (save.jars[i] ?? 0) > 0).map((j) => j.name),
    ribbon: each(save.twists),
    "gold ribbon": each(save.alone),
    look: ITEMS.filter((i) => seam.has(i)).map((i) => i.name),
    basket: [0, 1, 2, 3, 4].filter((b) => b > 0 && basketOpen(save, b)).map((b) => `of puzzles ${b + 1}`),
    // Counts of what has been seen before: in the table, and never news.
    lids: goldLids(save),
    puzzles: puzzlesSolved(save),
    run: save.run.best,
  }
}

const days = (sessions: number): string[] => {
  const out = ["2030-06-01"]
  while (out.length < sessions) out.unshift(dayBefore(out[0] as string))
  return out
}

/** One game as the app plays it, the drop that lost taken back when the card offers it. */
function game(seam: Seam, start: MatchStart, child: Animal, touring: true): { big: Big; result: string; backs: number } {
  let backs = 0
  const m = new Match(start)
  if (start.mode === "game" && !start.bare && seam.save.ladybirds) m.helped = true
  for (;;) {
    while (!m.over) {
      if (!m.mine) {
        m.answer()
        continue
      }
      // Three lit up after a drop was taken back are seen for what they are.
      const lit = m.hinted()
      const near = lit?.kind === "look" ? m.pos.winsNow(lit.mine ? m.side : other(m.side))[0] : undefined
      m.play(near === undefined ? new Thinker(m.pos, child, (start.seed ^ 0x55) + backs * 7919).finish() : moveOf(near, DROP))
    }
    const facts = factsOf(m.pos, m.side, { who: start.who, twist: start.twist, helped: m.helped, winsOver: seam.save.animals[start.who].w + (m.pos.result === m.side ? 1 : 0) })
    const news = seam.finishGame(facts, start.mode)
    const result = facts.won ? "won" : facts.shared ? "shared" : "lost"
    const big = bigButton({ result, mode: start.mode, who: start.who, twist: start.twist, backHelps: m.backHelps(), touring, opened: news.twist, met: news.met }, seam.save, NOW)
    if (big !== "back") return { big, result, backs }
    seam.takeBackLoss(start.who)
    m.takeBack()
    backs += 1
  }
}
let NOW = { day: "", daily: true }

export async function rounds(child: ChildId, sessions: number, seed: number, solves = 1): Promise<{ career: Career; told: Told[]; save: SaveData }> {
  const told: Told[] = []
  const dates = days(sessions)
  const me = CHILDREN[child]
  const luck = new Rng(seed * 31)
  let salt = seed * 100_003
  let kept: SaveData | null = null
  const career = await simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade, { wait: () => Promise.resolve() }),
    had,
    notNews: ["lids", "puzzles", "run"],
    play: (seam, session) => {
      NOW = { day: dates[session - 1] as string, daily: true }
      const { save } = seam
      let next: Plan | "on" | null = null
      let last: MatchStart | null = null
      for (let n = 0; n < A_SESSION; n++) {
        const plan: Plan | "again" | "on" = next ?? nextUp(save, NOW)
        salt += 7919
        const s = salt % 0x3fffffff
        let start: MatchStart
        if (plan === "on" || (typeof plan === "object" && plan.kind === "run")) {
          if (save.run.lost) seam.endRun()
          if (save.run.seed === 0) seam.startRun(s)
          start = { mode: "run", ...runStep(save, save.run.at, save.run.seed), seed: (save.run.seed + save.run.at) % 0x7fffffff, side: (save.run.at % 2) as Side }
        } else if (typeof plan === "object" && plan.kind === "game") {
          const t = save.animals[plan.who]
          start = { mode: "game", who: plan.who, twist: plan.twist, seed: s, side: plan.second ? 1 : (((t.w + t.l + t.s) % 2) as Side), ease: easeOf(save, plan.who, true), ...(plan.bare ? { bare: true } : {}) }
        } else {
          const index = typeof plan === "object" && plan.kind === "puzzle" ? plan.index : null
          seam.tryPuzzle(index, NOW.day)
          const solved = luck.next() < solves
          if (solved && index === null) seam.finishDaily(NOW.day, 2)
          else if (solved && index !== null) seam.finishPuzzle(index, (PACK[index] ?? PACK[0])?.kind ?? "win", 2)
          told.push({ session, what: index === null ? `daily ${NOW.day}` : `puzzle ${index + 1}`, who: null, result: solved ? "solved" : "left", backs: 0 })
          next = null
          continue
        }
        const { big, result, backs } = game(seam, start, me, true)
        told.push({ session, what: start.mode === "run" ? "run" : `${twistOf(start.twist)?.name}${start.bare ? ", no help" : ""}`, who: start.who, result, backs })
        last = start
        next = big === "again" ? { kind: "game", who: last.who, twist: last.twist, ...(last.bare ? { bare: true as const } : {}) } : big === "on" ? "on" : typeof big === "object" ? big : null
        if (save.run.lost) seam.endRun()
      }
      kept = save
    },
  })
  return { career, told, save: kept as unknown as SaveData }
}

/** The most sessions in a row in which every game was with one and the same animal. */
export function sameAnimal(told: readonly Told[]): number {
  let most = 0
  let run = 0
  let last: string | null = null
  for (let s = 1; s <= (told.at(-1)?.session ?? 0); s++) {
    const met = new Set(told.filter((t) => t.session === s).map((t) => t.who ?? "a puzzle"))
    const only = met.size === 1 ? ([...met][0] as string) : null
    run = only !== null ? (only === last ? run + 1 : 1) : 0
    last = only
    most = Math.max(most, run)
  }
  return most
}

/** How it went for the child: the share of games won between two sessions, the most games in a row with neither a win nor a puzzle solved, and the sessions with neither. */
export function mood(told: readonly Told[]) {
  const good = (t: Told) => t.result === "won" || t.result === "solved"
  let run = 0
  let longest = 0
  for (const t of told) {
    run = good(t) ? 0 : run + 1
    longest = Math.max(longest, run)
  }
  const last = told.at(-1)?.session ?? 0
  const bleak = Array.from({ length: last }, (_, i) => i + 1).filter((s) => !told.some((t) => t.session === s && good(t))).length
  const wins = (from: number, to: number) => {
    const games = told.filter((t) => t.who !== null && t.session >= from && t.session <= to)
    return games.filter((t) => t.result === "won").length / Math.max(1, games.length)
  }
  const puzzles = told.filter((t) => t.who === null)
  const again = puzzles.filter((t, i) => i > 0 && t.what === puzzles[i - 1]?.what).length
  const back = told.filter((t) => t.backs > 0)
  return { longest, bleak, wins, games: told.length - puzzles.length, /** Led to one and the same puzzle twice running. */ again, backs: back.length, backsWon: back.filter((t) => t.result === "won").length }
}

if (process.argv[1]?.endsWith("rounds.ts")) {
  const [child = "careless", sessions = "50", seed = "1", solves = "1"] = process.argv.slice(2)
  const started = performance.now()
  const { career, told, save } = await rounds(child as ChildId, Number(sessions), Number(seed), Number(solves))
  for (const s of career.sessions) console.log(`${String(s.n).padStart(3)}  ${told.filter((t) => t.session === s.n).map((t) => `${t.who ?? ""} ${t.what}:${t.result}`).join(" | ")}\n       NEW ${s.new.join("; ") || "-"}`)
  const m = mood(told)
  const pct = (n: number) => `${Math.round(n * 100)}%`
  console.log(`won ${pct(m.wins(1, 999))}: ${pct(m.wins(1, 10))} to session 10, ${pct(m.wins(11, 20))} to 20, ${pct(m.wins(21, 50))} to 50; dry ${m.longest}, bleak ${m.bleak}, games ${m.games}, same puzzle again ${m.again}, taken back ${m.backs}, won ${m.backsWon}`)
  console.log(`longest wait ${career.longestDry}, one animal ${sameAnimal(told)} sessions, green ${greenShows(save)}, ${Math.round((performance.now() - started) / 1000)} s`)
}
