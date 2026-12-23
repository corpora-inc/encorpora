// A hundred sessions of a child who picks from the menus, simulated, with no
// points and no problems. (One who only taps Play: rounds.ts.) How often each
// game is won comes from the measured ladder (src/core/measured.json): as good
// at the hundredth session as at the first, with each animal easing only as it
// does in play. What each game was like comes from real games played out here.

import type { Arcade } from "../../../kit/src/index.ts"
import { ANIMALS, type AnimalId } from "../src/core/animals.ts"
import { Position } from "../src/core/board.ts"
import { type Facts, factsOf, JARS } from "../src/core/jars.ts"
import measured from "../src/core/measured.json" with { type: "json" }
import { CHILDREN, type ChildId as AnyChild, playOut } from "../src/core/players.ts"
import { Rng } from "../src/core/rng.ts"
import { rulesFor, TWISTS, type TwistId } from "../src/core/twists.ts"
import { blossoms, dayBefore, emptySave, goldLids, goldRibbons, jarsFilled, nextAnimal, nextPuzzle, puzzlesSolved, readSave, ribbons, runOpen, takeUp, twistOpen, WON, WON_ALONE, WON_SECOND } from "../src/save.ts"
import { ITEMS } from "../src/wardrobe.ts"
import { type News, Seam } from "../src/game/seam.ts"

/** The three the ladder has measured. */
type ChildId = Exclude<AnyChild, "young">

/** An Arcade with nothing: no points, no problems, no saves. All of it must come from play. */
const bare = (): Arcade => ({
  game: "plumrow",
  settings: { sound: false, reducedMotion: false, scheme: "light", locale: "en-US", safeArea: { top: 0, right: 0, bottom: 0, left: 0 }, stress: false, hostClock: true },
  avatar: null,
  clock: { remaining: 600, rate: 1, grace: false },
  paused: false,
  over: false,
  on: () => () => {},
  round: { begin: () => {}, end: () => {} },
  problems: { available: false, remaining: null, ask: async () => ({ outcome: "unavailable", secondsAdded: 0 }) },
  wallet: { balance: null, price: () => null, owned: [], ownedKnown: false, spend: async () => ({ ok: false, code: "unavailable" }), award: async () => ({ ok: false, code: "unavailable" }) },
  saves: { available: false, load: async () => ({ ok: true, save: null }), store: async () => ({ ok: false, code: "unavailable" }) },
  report: () => {},
  rooms: { scopes: [], join: async () => null },
  end: () => {},
  loop: () => () => {},
  audio: () => null,
})

/** Real games won, by twist: what they were like. */
function wins(twist: TwistId, count: number): Facts[] {
  const out: Facts[] = []
  for (let g = 0; out.length < count; g++) {
    const p = new Position(rulesFor(twist, g))
    const side = (g % 2) as 0 | 1
    const foe = ANIMALS[1 + (g % 3)] as (typeof ANIMALS)[number]
    const me = CHILDREN.middle
    const r = side === 0 ? playOut(p, me, foe, g) : playOut(p, foe, me, g)
    if (r === side) out.push(factsOf(p, side, { who: foe.id, twist, helped: g % 3 !== 0, winsOver: 1 }))
  }
  return out
}
const POOL = Object.fromEntries(TWISTS.map((t) => [t.id, wins(t.id, 40)])) as Record<TwistId, Facts[]>

export type Stage = { looks: number; jars: number; blossoms: number; puzzles: number; run: number; ribbons: number; lids: number; beaten: number; golds: number }

/** Sessions of five or six things: a game or two with the next animal, a twist, puzzles, the day's, a run. */
export function career(child: ChildId, sessions: number, seed: number): { at: Map<number, Stage>; news: number[]; named: { session: number; what: string }[] } {
  const rng = new Rng(seed)
  const seam = new Seam(bare(), { wait: () => Promise.resolve() })
  const { save } = seam
  const rate = measured.children[child] as number[]
  const at = new Map<number, Stage>()
  const news: number[] = []
  const named: { session: number; what: string }[] = []
  let day = "2030-06-01"
  const days: string[] = []
  for (let i = 0; i < sessions; i++) {
    days.unshift(day)
    day = dayBefore(day)
  }
  const eased = measured.eased as Record<"4" | "8", Record<ChildId, number[]>>
  /** The measured rate after as many losses in a row as this child has had, between the measured points. */
  const inTwist = measured.twists as Partial<Record<TwistId, Record<ChildId, number[]>>>
  const chance = (i: number, twist: TwistId, mode: "game" | "run") => {
    // The owl is not measured in the twists: it is taken to be as strong as in the plain game.
    const now = inTwist[twist]?.[child][i] ?? (rate[i] as number)
    if (mode === "run") return now / 100
    const lost = Math.min(8, save.animals[(ANIMALS[i] as { id: AnimalId }).id].r)
    const four = Math.max(now, eased["4"][child][i] as number)
    const eight = Math.max(four, eased["8"][child][i] as number)
    return (lost <= 4 ? now + ((four - now) * lost) / 4 : four + ((eight - four) * (lost - 4)) / 4) / 100
  }
  for (let s = 1; s <= sessions; s++) {
    // Another day: the save as the host kept it, read back.
    Object.assign(save, takeUp(emptySave(), readSave(JSON.parse(JSON.stringify(save)))))
    let fresh = 0
    const count = (n: News, i: number) => {
      const who = ANIMALS[i]?.name ?? ""
      const what = [
        ...[WON, WON_SECOND, WON_ALONE].filter((bit) => n.blossoms & bit).map((bit) => `${who}'s blossom: ${bit === WON ? "a win" : bit === WON_SECOND ? "a win second" : "no help"}`),
        ...n.jars.map((j) => `jar: ${JARS[j]?.name}`),
        ...n.gold.map((j) => `gold lid: ${JARS[j]?.name}`),
        ...n.looks.map((l) => `look: ${l.name}`),
        ...(n.goldRibbon ? [`${who}'s gold ribbon: ${n.goldRibbon}`] : []),
        ...(n.ribbon ? [`${who}'s ribbon: ${n.ribbon}`] : []),
        ...(n.twist ? [`a way to play: ${n.twist}`] : []),
        ...(n.runOpened ? ["a way to play: Harvest run"] : []),
        ...(n.met ? [`an animal: ${n.met}`] : []),
        ...(n.lantern ? [`lantern ${save.lanterns}`] : []),
      ]
      for (const w of what) named.push({ session: s, what: w.startsWith("lantern") ? "a lantern" : w })
      // One more lantern is a thing seen before.
      if (what.some((w) => !w.startsWith("lantern"))) fresh += 1
    }
    const game = (i: number, twist: TwistId, mode: "game" | "run", alone = false): boolean => {
      const animal = ANIMALS[i] as (typeof ANIMALS)[number]
      const won = rng.next() < chance(i, twist, mode)
      const like = rng.pick(POOL[twist])
      const facts: Facts = won ? { ...like, who: animal.id, winsOver: save.animals[animal.id].w + 1, helped: alone ? false : like.helped } : { ...like, who: animal.id, won: false, shared: rng.next() < 0.04 }
      count(seam.finishGame(facts, mode), i)
      return won
    }
    const next = ANIMALS.findIndex((a) => a.id === nextAnimal(save))
    // On the first day there is one animal and nothing else: it is played until it is beaten, or the time is up.
    if (s === 1) for (let n = 0; n < 3 && !(save.animals.nodkin.b & WON); n++) game(next, "classic", "game")
    game(next, "classic", "game")
    if (rng.next() < 0.6) game(next, "classic", "game")
    // An old friend, for the blossoms it still has.
    const old = ANIMALS.findIndex((a, i) => i < next && (save.animals[a.id].b & (WON_SECOND | WON_ALONE)) !== (WON_SECOND | WON_ALONE))
    if (old >= 0) game(old, "classic", "game")
    const open = TWISTS.filter((t) => t.id !== "classic" && twistOpen(save, t.id))
    if (open.length > 0) {
      // One of the animals met, in a twist, where a ribbon is still to be had if there is one.
      const pairs = open.flatMap((t) => ANIMALS.slice(0, next + 1).flatMap((_, i) => (save.twists[t.id] & (1 << i) ? [] : [[i, t.id] as const])))
      // Now and then one it has a ribbon from, with no help, for the gold one.
      const golds = open.flatMap((t) => ANIMALS.slice(0, next + 1).flatMap((_, i) => (save.twists[t.id] & ~save.alone[t.id] & (1 << i) ? [[i, t.id] as const] : [])))
      const roll = rng.next()
      const forGold = golds.length > 0 && (pairs.length === 0 || roll >= 0.7)
      const [i, twist] = forGold ? rng.pick(golds) : pairs.length > 0 ? rng.pick(pairs) : [rng.int(next + 1), rng.pick(open).id]
      game(i, twist, "game", forGold)
    }
    const index = nextPuzzle(save)
    if (rng.next() < 0.75) count(seam.finishPuzzle(index, "win", 1), -1)
    if (s > 1 && rng.next() < 0.7) count(seam.finishDaily(days[s - 1] as string, 1), -1)
    if (runOpen(save) && s % 3 === 0) {
      seam.startRun(s)
      while (game(Math.min(8, save.run.at), "classic", "run") && save.run.at < 60) {
        // On to the next.
      }
      seam.endRun()
    }
    news.push(fresh)
    at.set(s, {
      looks: ITEMS.filter((i) => seam.has(i)).length,
      jars: jarsFilled(save),
      blossoms: blossoms(save),
      puzzles: puzzlesSolved(save),
      run: save.run.best,
      ribbons: ribbons(save),
      lids: goldLids(save),
      golds: goldRibbons(save),
      beaten: ANIMALS.filter((a) => save.animals[a.id].b & WON).length,
    })
  }
  return { at, news, named }
}

