// A child's career, simulated: a hundred sessions of the game's own rules,
// with no points and no problems, and what each one brought that was new
// (QUALITY.md, line 6). The game plays; this part watches what the child has
// before and after each session, and works out the rest.
//
//   `simulateVisits`  runs it as a child lives it: every session is a new
//                   visit that loads the save the last one stored
//   `simulate`      the same without a host, for rules with no seam. Both give
//                   { sessions: [{ n, new, totals }], longestDry }
//   `careerFaults`  what falls short of the bar, for the game's own test
//   `printCareer`   what `npm run career` prints: the kit's `CareerReport`,
//                   which the acceptance check's `career` rule reads
//   `careerTable`   the table for the game's README

import { CAREER_BEFORE, CAREER_GAP, CAREER_MARKS, type CareerReport, careerReport } from "../../kit/src/career.ts"
import { type Arcade, type Json, SAVE_MAX_BYTES } from "../../kit/src/index.ts"
import { fakeArcade } from "../seam/fake.ts"

/**
 * What the child has now, by kind. Things with names are a list ("coat:oak"):
 * each is new once. Things only counted are a number, and new when it grows:
 * levels done, wins over a new friend. A higher score is not something new:
 * list a best in `notNews`.
 */
export type Had = Readonly<Record<string, number | readonly string[]>>
export type Session = {
  /** From 1. */
  readonly n: number
  /** "look coat:oak", "level 12": the kind, and which. */
  readonly new: readonly string[]
  /** How many of each kind by the end of it. */
  readonly totals: Readonly<Record<string, number>>
}
export type Career = {
  readonly sessions: readonly Session[]
  /** The most sessions in a row with nothing new. */
  readonly longestDry: number
}

export async function simulate(spec: {
  readonly sessions: number
  /** Everything a child does in session `n` (from 1), through the game's own rules and save. */
  readonly play: (n: number) => void | Promise<void>
  readonly had: () => Had
  /** Kinds in `had` that are counted in the totals and are not news: coins, flowers. */
  readonly notNews?: readonly string[]
}): Promise<Career> {
  const sessions: Session[] = []
  let before = spec.had()
  let dry = 0
  let longestDry = 0
  for (let n = 1; n <= spec.sessions; n++) {
    await spec.play(n)
    // A copy: the lists may be the save's own.
    const after: Had = Object.fromEntries(Object.entries(spec.had()).map(([k, v]) => [k, typeof v === "number" ? v : [...v]]))
    const news = Object.entries(after).flatMap(([kind, now]) => {
      if (spec.notNews?.includes(kind)) return []
      const was = before[kind]
      if (typeof now === "number") return now > (typeof was === "number" ? was : 0) ? [`${kind} ${now}`] : []
      return now.filter((x) => !(Array.isArray(was) && was.includes(x))).map((x) => `${kind} ${x}`)
    })
    dry = news.length > 0 ? 0 : dry + 1
    longestDry = Math.max(longestDry, dry)
    sessions.push({ n, new: news, totals: Object.fromEntries(Object.entries(after).map(([k, v]) => [k, typeof v === "number" ? v : v.length])) })
    before = after
  }
  return { sessions, longestDry }
}

/** What `simulateVisits` needs of a seam (../seam has all of it). */
export type Visitor = { load(): Promise<boolean>; settled(): Promise<void> }

/**
 * A career through the real save. Each session opens the game again: a new
 * seam, the save loaded from the host, play, the save stored. What the child
 * has is then read by opening it once more, so a thing that is won and not
 * kept is not something new. No points, no problems. It throws if the save
 * outgrows the host.
 */
export async function simulateVisits<V extends Visitor>(spec: {
  readonly sessions: number
  /** Open the game: `(arcade) => new Seam(arcade)`. */
  readonly open: (arcade: Arcade) => V
  /** Everything a child does in session `n` (from 1). Take everything from `seam`: nothing else is there from the last session. */
  readonly play: (seam: V, n: number) => void | Promise<void>
  readonly had: (seam: V) => Had
  readonly notNews?: readonly string[]
}): Promise<Career> {
  let kept: Json | null = null
  const visit = async () => {
    const fake = fakeArcade({ wallet: false, problems: false })
    // A copy: nothing passes from one visit to the next but what a save can carry.
    fake.answers.load.push({ ok: true, save: kept === null ? null : { data: JSON.parse(JSON.stringify(kept)) as Json, revision: 1 } })
    const seam = spec.open(fake.arcade)
    await seam.load()
    return { seam, fake }
  }
  let next = (await visit()).seam
  return simulate({
    sessions: spec.sessions,
    play: async (n) => {
      const { seam, fake } = await visit()
      await spec.play(seam, n)
      await seam.settled()
      // Only what the game stored by itself: a game that forgets to is found out here.
      kept = fake.stored<Json>() ?? kept
      const bytes = new TextEncoder().encode(JSON.stringify(kept)).length
      if (bytes > SAVE_MAX_BYTES) throw new Error(`career: after session ${n} the save is ${bytes} bytes, and the host keeps ${SAVE_MAX_BYTES}`)
      next = (await visit()).seam
    },
    had: () => spec.had(next),
    ...(spec.notNews ? { notNews: spec.notNews } : {}),
  })
}

/** Something new in each of the first ten sessions, and never ten in a row with nothing before the fiftieth. */
export function careerFaults(career: Career): string[] {
  const faults: string[] = []
  for (const s of career.sessions.slice(0, 10)) if (s.new.length === 0) faults.push(`session ${s.n} brought nothing new`)
  let dry = 0
  for (const s of career.sessions.slice(0, CAREER_BEFORE)) {
    dry = s.new.length > 0 ? 0 : dry + 1
    if (dry === CAREER_GAP) faults.push(`${CAREER_GAP} sessions with nothing new, to session ${s.n}`)
  }
  return faults
}

/** `session`: what one is here, in words: "ten minutes, about four rounds". */
export const toReport = (career: Career, of: { readonly game: string; readonly session: string }): CareerReport =>
  careerReport({ ...of, sessions: career.sessions.length, news: career.sessions.flatMap((s) => s.new.map((what) => ({ session: s.n, what }))) })

/** The whole of a game's `tools/career.ts`, after `simulate`. With `--table`, for people. */
export function printCareer(career: Career, of: { readonly game: string; readonly session: string }, args: readonly string[] = process.argv): void {
  console.log(args.includes("--table") ? careerTable(career) : JSON.stringify(toReport(career, of), null, 2))
}

/** Markdown: what there is at sessions 1, 5, 10, 20, 50 and 100, and what is new since the mark before. */
export function careerTable(career: Career): string {
  const kinds = Object.keys(career.sessions[0]?.totals ?? {})
  const row = (cells: readonly (string | number)[]) => `| ${cells.join(" | ")} |`
  const rows = CAREER_MARKS.flatMap((mark, i) => {
    const s = career.sessions[mark - 1]
    if (!s) return []
    const since = career.sessions.slice(CAREER_MARKS[i - 1] ?? 0, mark).reduce((n, x) => n + x.new.length, 0)
    return [row([mark, ...kinds.map((k) => s.totals[k] ?? 0), since])]
  })
  return [row(["Session", ...kinds, "New since"]), row(["---", ...kinds.map(() => "---"), "---"]), ...rows, "", `The longest wait for something new: ${career.longestDry} session${career.longestDry === 1 ? "" : "s"}.`].join("\n")
}
