import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { familyDashboard } from "../../family/projection";
import {
  levels,
  totals,
  type ActivityTotals,
  type LevelDay,
} from "../../schools/evidence";
import {
  count,
  dayName,
  inOrder,
  latestSkills,
  minutes,
  peopleAskedAbout,
  personRows,
  resetSince,
  sheetRows,
  shiftDay,
  skillRecords,
  skillRows,
  skillsAskedAbout,
  type Conversation,
  type PersonRecords,
  type RecordsSheet,
} from "./records";

/** A family's records as one sheet. */
export type ChildRecords = PersonRecords;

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
    if (whole.has(who)) personRows(rows, i + 1, child, listed, asking);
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

/** The week in AMP's own words, when there is no AI answer. */
export const weekInWords = (children: readonly ChildRecords[]) =>
  children
    .map(({ name, week }) =>
      week.problems
        ? `${name}: ${count(week.problems, "problem")} on ${count(week.daysActive, "day")} this week, ${minutes(week.activeMinutes)} in all. ${week.independent} of ${week.problems} right without help.`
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
  const none = { problems: 0, independent: 0, activeMinutes: 0, daysActive: 0 };
  const month28 = (learner: string) => {
    const { problems, independent, activeMinutes, daysActive } =
      rowOf(month, learner) ?? none;
    return { problems, independent, activeMinutes, daysActive };
  };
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
      month: month28(child.id),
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
