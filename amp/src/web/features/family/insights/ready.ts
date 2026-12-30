import { readyWords, type ReadyQuestion } from "../../../../ai/insights/ready";
import type { TodayTodo } from "../../../../schools/teacher-contracts";
import type { DashboardChild } from "../api";
import type { Prepared } from "./api";

type Person = { id: string; name: string };
/** A question AMP wrote: its words for the screen, and what is sent for it
 * (its kind and the child's id, never the name). */
export function about(kind: "everyone" | "plan"): Prepared;
export function about(
  kind: Exclude<ReadyQuestion["ready"], "everyone" | "plan" | "help">,
  child: Person,
): Prepared;
export function about(
  kind: Exclude<ReadyQuestion["ready"], "help">,
  child?: Person,
): Prepared {
  const ask: ReadyQuestion =
    kind === "everyone" || kind === "plan" || !child
      ? { ready: kind === "plan" ? kind : "everyone" }
      : { ready: kind, learner: child.id };
  return { words: readyWords(ask, child?.name ?? ""), ask };
}

/** The one skill a to-do is about, when it is about one. */
export function skillOf(todo: TodayTodo): string | undefined {
  if (todo.action.kind === "skill") return todo.action.skillId;
  const missed = new Set(todo.misses?.map((miss) => miss.skillId));
  return missed.size === 1 ? [...missed][0] : undefined;
}

/** Answers before there is something to ask about. */
const ENOUGH = 10;

/**
 * The questions Today and a child's page keep ready, the most useful first,
 * in words a parent would say: help with what a child keeps missing, then
 * what comes next for whoever got the fewest right this week, then how
 * things have gone for a child with no practice this week. On a Sunday
 * (`today`), with several children, the week ahead comes first. Each is one the
 * records can answer (docs/ai-help.md); none from the first few answers, which
 * settle nothing and would spend one of a new family's free questions.
 */
export function readyQuestions(
  children: readonly Pick<DashboardChild, "id" | "name" | "week" | "level">[],
  tasks: readonly TodayTodo[] = [],
  today = "",
): Prepared[] {
  const known = children.filter(
    (child) => (child.level?.answered ?? 0) >= ENOUGH,
  );
  const missed = tasks.flatMap((todo) => {
    const { title, students } = todo;
    const child =
      students.length === 1 &&
      known.find((entry) => entry.id === students[0]!.id);
    // The to-do's own words (schools/today.ts): "Wren keeps missing <skill>".
    const words = child && title.split(" keeps missing ")[1];
    const skill = words && skillOf(todo);
    if (!skill) return [];
    const ask = { ready: "help", learner: child.id, skill } as const;
    return [{ words: readyWords(ask, child.name, words), ask }];
  });
  const share = ({ week }: (typeof known)[number]) =>
    week.correct / week.problems;
  const active = known
    .filter((child) => child.week.problems > 0)
    .sort((a, b) => share(a) - share(b));
  const quiet = known.filter((child) => !child.week.problems);
  const sunday = new Date(`${today}T00:00:00Z`).getUTCDay() === 0;
  return [
    ...(sunday && known.length > 1 ? [about("plan")] : []),
    ...missed,
    ...active.map((child) => about("next", child)),
    ...quiet.map((child) => about("lately", child)),
  ];
}
