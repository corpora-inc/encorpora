import type { TodayTodo } from "../../../../schools/teacher-contracts";
import type { DashboardChild } from "../api";

/** Answers before there is something to ask about. */
const ENOUGH = 10;

/**
 * The questions Today and a child's page keep ready, the most useful first,
 * in words a parent would say: help with what a child keeps missing, then
 * what comes next for whoever got the fewest right this week, then how
 * things have gone for a child with no practice this week. Each is one the
 * records can answer (docs/ai-help.md); none from the first few answers, which
 * settle nothing and would spend one of a new family's free questions.
 */
export function readyQuestions(
  children: readonly Pick<DashboardChild, "id" | "name" | "week" | "level">[],
  tasks: readonly Pick<TodayTodo, "title" | "students">[] = [],
): string[] {
  const known = children.filter(
    (child) => (child.level?.answered ?? 0) >= ENOUGH,
  );
  const missed = tasks.flatMap(({ title, students }) => {
    const child =
      students.length === 1 &&
      known.find((entry) => entry.id === students[0]!.id);
    // The to-do's own words (schools/today.ts): "Wren keeps missing <skill>".
    const skill = child && title.split(" keeps missing ")[1];
    return skill ? [`How can I help ${child.name} with ${skill}?`] : [];
  });
  const share = ({ week }: (typeof known)[number]) =>
    week.correct / week.problems;
  const active = known
    .filter((child) => child.week.problems > 0)
    .sort((a, b) => share(a) - share(b));
  const quiet = known.filter((child) => !child.week.problems);
  return [
    ...missed,
    ...active.map((child) => `What should ${child.name} work on next?`),
    ...quiet.map((child) => `How has ${child.name} been doing lately?`),
  ];
}
