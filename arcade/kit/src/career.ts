// A simulated career, in one shape for every game: what a child who plays a
// session a day finds new, and when. A game simulates its own sessions (its
// real save and rules, no points, no problems) and hands what each one brought
// to `careerReport`; its `npm run career` prints the result as JSON, and the
// acceptance check's `career` rule reads it. Not used by a running game.

/** The sessions a career is looked at. */
export const CAREER_MARKS = [1, 5, 10, 20, 50, 100] as const
/** This many sessions in a row with nothing new, before session `CAREER_BEFORE`, is too many. */
export const CAREER_GAP = 10
export const CAREER_BEFORE = 50

export type CareerReport = {
  readonly career: 1
  readonly game: string
  /** What one session is here, in words: "ten minutes, about four rounds". */
  readonly session: string
  readonly sessions: number
  /** By session, what was new in it: a way to play, an opponent, a place, a look, a goal. Sessions with nothing new are left out. */
  readonly news: Readonly<Record<string, readonly string[]>>
  /** At each mark reached, how many new things so far, and what came since the mark before. */
  readonly marks: readonly { readonly session: number; readonly total: number; readonly since: readonly string[] }[]
  /** The most sessions in a row with nothing new, and the session they came after. */
  readonly longestGap: { readonly sessions: number; readonly after: number }
}

/** The longest run of sessions from 1 to `last` that `news` says nothing about. */
export function longestGap(news: Readonly<Record<string, readonly string[]>>, last: number): { sessions: number; after: number } {
  let longest = { sessions: 0, after: 0 }
  let after = 0
  for (let session = 1; session <= last; session++) {
    if ((news[String(session)]?.length ?? 0) > 0) after = session
    else if (session - after > longest.sessions) longest = { sessions: session - after, after }
  }
  return longest
}

export function careerReport(input: {
  readonly game: string
  readonly session: string
  readonly sessions: number
  /** In any order. The same thing named twice counts once, the first time. */
  readonly news: readonly { readonly session: number; readonly what: string }[]
}): CareerReport {
  const news: Record<string, string[]> = {}
  const seen = new Set<string>()
  for (const { session, what } of [...input.news].sort((a, b) => a.session - b.session)) {
    if (!Number.isInteger(session) || session < 1 || session > input.sessions) throw new Error(`career: session ${session} is not one of 1 to ${input.sessions}`)
    if (seen.has(what)) continue
    seen.add(what)
    news[String(session)] = [...(news[String(session)] ?? []), what]
  }
  const upTo = (from: number, to: number) => Object.entries(news).flatMap(([session, what]) => (Number(session) > from && Number(session) <= to ? what : []))
  return {
    career: 1,
    game: input.game,
    session: input.session,
    sessions: input.sessions,
    news,
    marks: CAREER_MARKS.filter((mark) => mark <= input.sessions).map((mark, i) => ({ session: mark, total: upTo(0, mark).length, since: upTo(CAREER_MARKS[i - 1] ?? 0, mark) })),
    longestGap: longestGap(news, input.sessions),
  }
}

/** What is wrong with a career's JSON, as text for the check; empty when it is a `CareerReport`. */
export function careerProblems(value: unknown, game: string): string[] {
  const report = value as Partial<Record<keyof CareerReport, unknown>> | null
  if (typeof report !== "object" || report === null || report.career !== 1) return ["it is not a career report: print what careerReport (arcade/kit/src/career.ts) returns"]
  const problems: string[] = []
  if (report.game !== game) problems.push(`it is for ${String(report.game)}, not ${game}`)
  if (typeof report.session !== "string" || report.session.trim() === "") problems.push("it does not say what one session is")
  if (typeof report.sessions !== "number" || report.sessions < 100) problems.push("it is shorter than 100 sessions")
  const news = report.news
  const listed = typeof news === "object" && news !== null && Object.entries(news).every(([session, what]) => /^\d+$/.test(session) && Array.isArray(what) && what.every((name) => typeof name === "string"))
  if (!listed) problems.push("its news is not lists of names by session")
  return problems
}
