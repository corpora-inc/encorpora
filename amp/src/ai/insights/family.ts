import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { familyDashboard } from "../../family/projection";
import { gradeName } from "../../learning/level-check";
import {
  levels,
  totals,
  type ActivityTotals,
  type LevelDay,
} from "../../schools/evidence";
import {
  count,
  dayName,
  FEW,
  inOrder,
  latestSkills,
  levelChange,
  minutes,
  order,
  outOf,
  peopleAskedAbout,
  resetSince,
  rightLately,
  sheetRows,
  shiftDay,
  skillRecords,
  skillRows,
  skillsAskedAbout,
  skillSheetId,
  standing,
  standings,
  type Conversation,
  type PersonRecords,
  type RecordsSheet,
  type SheetRows,
} from "./records";

/** A family's records as one sheet. A child's right answers are counted in
 * all, as Today counts them, and without help. */
type Right = { correct: number };
export type ChildRecords = PersonRecords & {
  week: PersonRecords["week"] & Right;
  month: PersonRecords["month"] & Right;
};

/** At most this many children with all their records on one sheet, and this
 * many skills from the conversation: what a question can cost is bounded
 * whatever the browser sends and however many children there are. */
const WHOLE_CHILDREN = 20;
const ASKED_SKILLS = 16;

export function familySheet(
  today: string,
  children: readonly ChildRecords[],
  conversation: Conversation,
): RecordsSheet {
  const rows = sheetRows();
  const people = children.map(({ name }, i) => ({
    label: `Student ${i + 1}`,
    name,
  }));
  // A very large family: the children asked about and the most active have
  // all their records on the sheet, the rest one line each.
  const named = new Set(peopleAskedAbout(conversation, people));
  const whole = new Set(
    children
      .map((child, i) => ({
        label: people[i]!.label,
        first: named.has(people[i]!.label) ? 1 : 0,
        problems: child.month.problems,
      }))
      .sort((a, b) => b.first - a.first || b.problems - a.problems)
      .slice(0, WHOLE_CHILDREN)
      .map((child) => child.label),
  );
  const asking = new Set(
    skillsAskedAbout(conversation, children).slice(0, ASKED_SKILLS),
  );
  const [working, strong] =
    children.length <= 3 ? [8, 4] : children.length <= 8 ? [4, 2] : [2, 1];
  // And each child's latest.
  const listed = inOrder([
    ...asking,
    ...children
      .filter((_, i) => whole.has(people[i]!.label))
      .flatMap((child) => latestSkills(child, working, strong)),
  ]);

  children.forEach((child, i) => {
    const who = people[i]!.label;
    rows.action(`a${i + 1}`, `Open ${who}'s progress`, {
      label: `${child.name}’s progress`,
      to: { kind: "child", learner: child.learnerId },
    });
    if (whole.has(who)) childRows(rows, i + 1, child, listed, asking);
    else
      rows.fact(
        i + 1,
        12,
        "problems in the last 28 days",
        count(child.month.problems, "problem"),
      );
  });
  return {
    targets: rows.targets,
    sheet: {
      scope: "family",
      today: dayName(today, "date"),
      people,
      skills: skillRows(rows, listed),
      facts: rows.facts,
      actions: rows.actions,
    },
  };
}

/** All of one child's records. `about` are the skills the conversation is
 * about: each has a line even when it was never asked, so that can be said.
 * A row keeps its number for good: an open tab's earlier replies cite it. */
function childRows(
  rows: SheetRows,
  person: number,
  records: ChildRecords,
  listed: readonly string[],
  about: ReadonlySet<string>,
) {
  const add = (row: number, what: string, value: string, thin = false) =>
    rows.fact(person, row, what, value, thin);
  for (const [start, period, activity] of [
    [0, "this week", records.week],
    [10, "in the last 28 days", records.month],
  ] as const) {
    const { problems, correct, independent } = activity;
    add(start, `days practiced ${period}`, count(activity.daysActive, "day"));
    add(start + 1, `time ${period}`, minutes(activity.activeMinutes));
    add(start + 2, `problems ${period}`, count(problems, "problem"));
    if (problems) {
      const few = problems < FEW;
      add(
        start + 3,
        `right without help ${period}`,
        outOf(independent, problems),
        few,
      );
      add(
        start + 4,
        `right with help ${period}`,
        outOf(correct - independent, problems),
        few,
      );
      add(
        start + 5,
        `right in all, with help or without, ${period}`,
        outOf(correct, problems),
        few,
      );
    }
  }
  records.daily.forEach((day, at) =>
    add(
      20 + at,
      `practice on ${dayName(day.day, "long")}`,
      day.problems || day.minutes
        ? `${count(day.problems, "problem")} in ${minutes(day.minutes)}`
        : "none",
    ),
  );
  // The reader is the parent: the child's own "Show grade level" switch is
  // about what the child sees.
  if (records.level) {
    const { level, low, high, answered } = records.level;
    const few = answered < FEW;
    add(30, "likely level", gradeName(level), few);
    const range = [gradeName(low), gradeName(high)];
    if (range[0] !== range[1])
      add(31, "level could be anywhere in", range.join(" to "), few);
    const change = levelChange(level, records.before);
    if (change !== null)
      add(
        32,
        "level change in 28 days",
        change
          ? `${change > 0 ? "up" : "down"} ${Math.abs(change)} of a grade`
          : "no change",
        few,
      );
    records.areas.forEach((area, at) => {
      if (area.level !== null)
        add(40 + at, `level in ${area.title}`, gradeName(area.level));
    });
  }
  const mine = records.evidence.map(standing);
  standings.forEach((word, at) =>
    add(
      50 + at,
      `skills ${word}`,
      count(mine.filter((s) => s === word).length, "skill"),
    ),
  );
  const evidenceOf = new Map(records.evidence.map((e) => [e.skillId, e]));
  for (const skill of listed) {
    const at = order.get(skill)!;
    const evidence = evidenceOf.get(skill);
    if (!evidence?.attempts && !about.has(skill)) continue;
    const id = skillSheetId(skill);
    add(1000 + at, `${id} state`, standing(evidence));
    const recent = evidence?.recent ?? [];
    if (recent.length)
      add(
        2000 + at,
        `${id} latest answers right without help`,
        rightLately(recent),
        recent.length < 5,
      );
  }
}

/** The week in AMP's own words, when there is no AI answer. */
export const weekInWords = (children: readonly ChildRecords[]) =>
  children
    .map(({ name, week }) =>
      week.problems
        ? `${name}: ${count(week.problems, "problem")} on ${count(week.daysActive, "day")} this week, ${minutes(week.activeMinutes)} in all. ${week.correct} of ${week.problems} right, ${week.independent} without help.`
        : `${name}: no practice yet this week.`,
    )
    .join("\n");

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
  const learners = roster.map((member) => member.learnerId);
  const [month, before, evidence, reset] = await Promise.all([
    totals(pool, roster, { from, to: board.today }),
    levels(pool, roster, from),
    skillRecords(pool, learners),
    resetSince(pool, learners, from),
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
  const none = {
    problems: 0,
    correct: 0,
    independent: 0,
    activeMinutes: 0,
    daysActive: 0,
  };
  return {
    today: board.today,
    children: board.children.map((child) => ({
      learnerId: child.id,
      name: child.name,
      gradeShown: true,
      week: {
        problems: child.week.problems,
        correct: child.week.correct,
        independent: child.week.independent,
        activeMinutes: child.week.minutes,
        daysActive: child.week.days,
      },
      month: rowOf(month, child.id) ?? none,
      daily: child.daily,
      level: child.level,
      before: reset.has(child.id)
        ? null
        : (rowOf(before, child.id)?.overall.level ?? null),
      areas: child.areas.map((area) => ({
        title: area.title,
        level: area.level?.level ?? null,
      })),
      evidence: evidence.get(child.id) ?? [],
    })),
  };
}
