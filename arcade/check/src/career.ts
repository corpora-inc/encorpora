// The `career` rule: a game's simulated career, read and judged. A game that
// has a `career` script in its package.json has said so; no other file is
// taken for one.

import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { CAREER_BEFORE, CAREER_GAP, CAREER_MARKS, type CareerReport, careerProblems, longestGap } from "../../kit/src/career.ts"
import { type Finding, isFile } from "./files.ts"

/** How long a career may take: it runs in every check. */
const CAREER_SECONDS = 300

export function judgeCareer(report: CareerReport): Finding {
  // From the news itself: what the report says of itself is for people.
  const gap = longestGap(report.news, CAREER_BEFORE)
  const by = (mark: number) => Object.entries(report.news).reduce((sum, [session, what]) => sum + (Number(session) <= mark ? what.length : 0), 0)
  return {
    ok: true,
    detail: `new things by session ${CAREER_MARKS.map((mark) => `${mark}: ${by(mark)}`).join(", ")}; longest wait before ${CAREER_BEFORE}: ${gap.sessions} sessions after session ${gap.after} (a session is ${report.session})`,
    problems: gap.sessions >= CAREER_GAP ? [`${gap.sessions} sessions in a row with nothing new, after session ${gap.after}; fewer than ${CAREER_GAP} before session ${CAREER_BEFORE}`] : [],
  }
}

export function career(gameDir: string, id: string): Finding {
  const pkg = join(gameDir, "package.json")
  const scripts = isFile(pkg) ? (JSON.parse(readFileSync(pkg, "utf8")) as { scripts?: Record<string, unknown> }).scripts : undefined
  if (typeof scripts?.["career"] !== "string") return { ok: true, detail: "not declared: no career script in package.json yet", problems: [] }
  const run = spawnSync("npm", ["run", "--silent", "career"], { cwd: gameDir, encoding: "utf8", timeout: CAREER_SECONDS * 1000, maxBuffer: 16_000_000 })
  if ((run.error as { code?: string } | undefined)?.code === "ETIMEDOUT") return { ok: false, detail: "", problems: [`npm run career had not finished after ${CAREER_SECONDS} s: measure the slow part once, keep its table, and simulate from that`] }
  if (run.error || run.status !== 0) {
    console.error("[check] the career did not run", run.error ?? run.stderr)
    return { ok: false, detail: "", problems: [`npm run career failed: ${run.error?.message ?? run.stderr.trim().split("\n").slice(-5).join("\n")}`] }
  }
  let json: unknown
  try {
    json = JSON.parse(run.stdout)
  } catch (error) {
    console.error("[check] the career is not JSON", error)
    return { ok: false, detail: "", problems: ["npm run career did not print JSON alone"] }
  }
  const problems = careerProblems(json, id)
  return problems.length > 0 ? { ok: false, detail: "", problems: problems.map((problem) => `npm run career: ${problem}`) } : judgeCareer(json as CareerReport)
}
