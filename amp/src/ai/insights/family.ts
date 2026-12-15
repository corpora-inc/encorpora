import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { skills } from "../../curriculum/catalog";
import { practiceCatalog } from "../../family/dashboard";
import { familyDashboard } from "../../family/projection";
import { isEarned } from "../../learning/earned";
import { gradeName } from "../../learning/level-check";
import {
  levels,
  totals,
  type ActivityTotals,
  type LevelDay,
} from "../../schools/evidence";
import type { InsightTarget } from "./contracts";
import type { InsightTurn } from "./answer";
import type { Sheet, SheetAction, SheetFact } from "./sheet";

/** A family's records as one sheet. Ids stay the same from question to
 * question, so an earlier reply still cites what it cited: a fact's is its
 * child and its row, a skill's its place in the catalog. */
type Skill = (typeof skills)[number];
export type ChildEvidence = {
  skillId: string;
  attempts: number;
  independentCorrect: number;
  status: string | null;
  /** The last five answers, oldest first. */
  recent: readonly { correct: boolean; assisted: boolean }[] | null;
  lastPracticed: string | null;
};
export type ChildRecords = {
  learnerId: string;
  name: string;
  gradeShown: boolean;
  week: Activity;
  month: Activity;
  daily: readonly { day: string; problems: number; minutes: number }[];
  level: { level: number; low: number; high: number; answered: number } | null;
  /** The level 28 days ago. */
  before: number | null;
  areas: readonly { title: string; level: number | null }[];
  evidence: readonly ChildEvidence[];
};
type Activity = Pick<
  ActivityTotals,
  "problems" | "independent" | "activeMinutes" | "daysActive"
>;

const order = new Map(skills.map((skill, i) => [skill.id, i + 1]));
const asked = new Set(practiceCatalog.map((skill) => skill.id));
const byId = new Map(skills.map((skill) => [skill.id, skill]));
const skillSheetId = (id: string) => `s${order.get(id)}`;

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const minutes = (value: number) =>
  value > 0 && value < 1
    ? "under 1 minute"
    : count(Math.round(value), "minute");
const dayName = (day: string, style: "long" | "date") =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    ...(style === "long"
      ? { weekday: "long" }
      : { weekday: "long", month: "long", day: "numeric" }),
  }).format(new Date(`${day}T00:00:00Z`));
const gradeLabel = (band: string) =>
  /^\d$/.test(band) ? `Grade ${band}` : band;

/** In the dashboard's words and by its rule (`family/dashboard.ts`). */
const standing = (e: ChildEvidence | undefined) =>
  !e?.attempts
    ? "Not asked yet"
    : e.status === "review-ready"
      ? "Strong"
      : isEarned(e)
        ? "Earned"
        : "Tried";

/** Skills a question names: by a standard's code, or by two words of a
 * title ("comparing decimals" finds "Comparing decimals to hundredths"), or
 * by one where a child has practiced it. */
function namedSkills(text: string, practiced: ReadonlySet<string>): Skill[] {
  const codes = (text.match(/\b[A-Z\d]+[.-][A-Z\d.-]*[A-Z\d]\b/gi) ?? []).map(
    (code) => code.toUpperCase(),
  );
  const stem = (word: string) => word.toLowerCase().replace(/(?:ing|s)$/, "");
  const words = new Set((text.match(/\p{L}{5,}/gu) ?? []).map(stem));
  const score = (skill: Skill) => {
    if (
      skill.alignments.some(({ standardId }) =>
        codes.some(
          (code) =>
            standardId.toUpperCase() === code ||
            standardId.toUpperCase().startsWith(`${code}.`),
        ),
      )
    )
      return 10;
    const hits = new Set((skill.title.match(/\p{L}{5,}/gu) ?? []).map(stem));
    const shared = [...hits].filter((word) => words.has(word)).length;
    return shared >= 2 || (shared && practiced.has(skill.id))
      ? shared + (practiced.has(skill.id) ? 2 : 0)
      : 0;
  };
  return skills
    .filter((skill) => asked.has(skill.id))
    .map((skill) => ({ skill, score: score(skill) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((entry) => entry.skill);
}

export type FamilySheet = {
  sheet: Sheet;
  /** Where each action goes, by its id in the sheet. */
  targets: ReadonlyMap<string, InsightTarget>;
};
export function familySheet(
  today: string,
  children: readonly ChildRecords[],
  conversation: { question: string; earlier: readonly InsightTurn[] },
): FamilySheet {
  const facts: SheetFact[] = [];
  const actions: SheetAction[] = [];
  const targets = new Map<string, InsightTarget>();
  const people = children.map(({ name }, i) => ({
    label: `Student ${i + 1}`,
    name,
  }));

  // The skills on the sheet: each child's latest, what the questions name,
  // and what an earlier reply already cited.
  const chosen = new Set<string>();
  const [working, strong] = children.length <= 3 ? [8, 4] : [4, 2];
  for (const { evidence } of children) {
    const latest = evidence
      .filter((e) => e.attempts > 0 && order.has(e.skillId))
      .sort((a, b) =>
        (b.lastPracticed ?? "").localeCompare(a.lastPracticed ?? ""),
      );
    for (const e of [
      ...latest.filter((e) => e.status !== "review-ready").slice(0, working),
      ...latest.filter((e) => e.status === "review-ready").slice(0, strong),
    ])
      chosen.add(e.skillId);
  }
  const practiced = new Set(
    children.flatMap(({ evidence }) => evidence.map((e) => e.skillId)),
  );
  const { question, earlier } = conversation;
  for (const text of [...earlier.map((turn) => turn.question), question])
    for (const skill of namedSkills(text, practiced)) chosen.add(skill.id);
  const cited = JSON.stringify(earlier.map((turn) => turn.reply));
  for (const [, index] of cited.matchAll(/\{s(\d+)\}/g)) {
    const skill = skills[Number(index) - 1];
    if (skill) chosen.add(skill.id);
  }
  for (const [, row] of cited.matchAll(/\{f\d+?([12]\d{3})\}/g)) {
    const skill = skills[(Number(row) % 1000) - 1];
    if (skill) chosen.add(skill.id);
  }
  const listed = [...chosen]
    .map((id) => byId.get(id)!)
    .sort((a, b) => order.get(a.id)! - order.get(b.id)!);

  children.forEach((child, i) => {
    const who = people[i]!.label;
    const add = (row: number, what: string, value: string, thin = false) =>
      facts.push({
        id: `f${i + 1}${String(row).padStart(4, "0")}`,
        who,
        what,
        value,
        ...(thin ? { thin } : {}),
      });
    for (const [start, period, activity] of [
      [0, "this week", child.week],
      [10, "in the last 28 days", child.month],
    ] as const) {
      add(start, `days practiced ${period}`, count(activity.daysActive, "day"));
      add(start + 1, `time ${period}`, minutes(activity.activeMinutes));
      add(start + 2, `problems ${period}`, count(activity.problems, "problem"));
      if (activity.problems)
        add(
          start + 3,
          `right without help ${period}`,
          `${activity.independent} of ${activity.problems}`,
          activity.problems < 20,
        );
    }
    child.daily.forEach((day, at) =>
      add(
        20 + at,
        `practice on ${dayName(day.day, "long")}`,
        day.problems || day.minutes
          ? `${count(day.problems, "problem")} in ${minutes(day.minutes)}`
          : "none",
      ),
    );
    if (child.level && child.gradeShown) {
      const { level, low, high, answered } = child.level;
      const few = answered < 20;
      add(30, "likely level", gradeName(level), few);
      const range = [gradeName(low), gradeName(high)];
      if (range[0] !== range[1])
        add(31, "level could be anywhere in", range.join(" to "), few);
      if (child.before !== null) {
        const change = Math.round((level - child.before) * 10) / 10;
        add(
          32,
          "level change in 28 days",
          change
            ? `${change > 0 ? "up" : "down"} ${Math.abs(change)} of a grade`
            : "no change",
          few,
        );
      }
      child.areas.forEach((area, at) => {
        if (area.level !== null)
          add(40 + at, `level in ${area.title}`, gradeName(area.level));
      });
    }
    const standings = child.evidence.map(standing);
    for (const [row, word] of [
      [50, "Strong"],
      [51, "Earned"],
      [52, "Tried"],
    ] as const)
      add(
        row,
        `skills ${word}`,
        count(standings.filter((s) => s === word).length, "skill"),
      );
    const mine = new Map(child.evidence.map((e) => [e.skillId, e]));
    for (const skill of listed) {
      const at = order.get(skill.id)!;
      const evidence = mine.get(skill.id);
      const id = skillSheetId(skill.id);
      add(1000 + at, `${id} state`, standing(evidence));
      const recent = evidence?.recent ?? [];
      if (recent.length)
        add(
          2000 + at,
          `${id} latest answers right without help`,
          `${recent.filter((r) => r.correct && !r.assisted).length} of the last ${recent.length}`,
          recent.length < 5,
        );
    }
    const action = (id: string, label: string, target: InsightTarget) => {
      actions.push({ id, label });
      targets.set(id, target);
    };
    action(`a${i + 1}`, `Open ${who}'s progress`, {
      label: `${child.name}’s progress`,
      to: { kind: "child", learner: child.learnerId },
    });
  });
  for (const skill of listed) {
    const id = skillSheetId(skill.id);
    actions.push({ id: `a${id}`, label: `Open ${id}: its lesson, practice` });
    targets.set(`a${id}`, {
      label: skill.title,
      to: { kind: "skill", skill: skill.id },
    });
  }
  return {
    targets,
    sheet: {
      scope: "family",
      today: dayName(today, "date"),
      people,
      skills: listed.map((skill) => ({
        id: skillSheetId(skill.id),
        title: skill.title,
        standards: skill.alignments
          .map((a) => a.standardId)
          .filter((id) => !id.startsWith("SAT"))
          .slice(0, 3),
        grade: gradeLabel(skill.gradeBand),
      })),
      facts,
      actions,
    },
  };
}

/** The week in AMP's own words, when there is no AI answer. */
export const weekInWords = (children: readonly ChildRecords[]) =>
  children
    .map(({ name, week }) =>
      week.problems
        ? `${name}: ${count(week.problems, "problem")} on ${count(week.daysActive, "day")} this week, ${minutes(week.activeMinutes)} in all. ${week.independent} of ${week.problems} right without help.`
        : `${name}: no practice yet this week.`,
    )
    .join("\n");

const shiftDay = (day: string, by: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000)
    .toISOString()
    .slice(0, 10);

/** The family's records. `familyDashboard` decides who may read them: its
 * own parents, never a co-teacher. */
export async function familyRecords(
  pool: Pool,
  account: string,
  family: string,
): Promise<{ today: string; children: ChildRecords[] }> {
  const board = await familyDashboard(pool, account, family);
  const roster = board.children.map((child) => ({
    personId: randomUUID() as string,
    learnerId: child.id,
  }));
  const from = shiftDay(board.today, -27);
  const [month, before, evidence] = await Promise.all([
    totals(pool, roster, { from, to: board.today }),
    levels(pool, roster, from),
    pool.query<ChildEvidence & { learnerId: string }>(
      `SELECT learner_id AS "learnerId",skill_id AS "skillId",
         COALESCE((state->>'attempts')::int,0) AS attempts,
         COALESCE((state->>'independentCorrect')::int,0) AS "independentCorrect",
         state->>'status' AS status, state->'recentOutcomes' AS recent,
         state->>'lastPracticedAt' AS "lastPracticed"
       FROM amp_skill_evidence WHERE learner_id=ANY($1::text[])`,
      [roster.map((member) => member.learnerId)],
    ),
  ]);
  const rowOf = <T extends ActivityTotals | LevelDay>(
    rows: readonly T[],
    learner: string,
  ) =>
    rows.find(
      (row) =>
        row.personId ===
        roster.find((member) => member.learnerId === learner)!.personId,
    );
  const none = { problems: 0, independent: 0, activeMinutes: 0, daysActive: 0 };
  return {
    today: board.today,
    children: board.children.map((child) => ({
      learnerId: child.id,
      name: child.name,
      gradeShown: child.gradeLevelShown,
      week: {
        problems: child.week.problems,
        independent: child.week.independent,
        activeMinutes: child.week.minutes,
        daysActive: child.week.days,
      },
      month: rowOf(month, child.id) ?? none,
      daily: child.daily,
      level: child.level,
      before: rowOf(before, child.id)?.overall.level ?? null,
      areas: child.areas.map((area) => ({
        title: area.title,
        level: area.level?.level ?? null,
      })),
      evidence: evidence.rows.filter((row) => row.learnerId === child.id),
    })),
  };
}
