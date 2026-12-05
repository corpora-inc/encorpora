import { generateProblem } from "../math/engine";
import type { GeneratedProblem, TemplateMetadata } from "../math/contracts";
import { printable } from "../workbook/compose";
import { problemLesson, type ProblemLessonView } from "../content/problem-lessons";

/** Problems a skill page offers to try (design §4.4). */
export const TRY_COUNT = 3;
/** Worked examples a skill page shows, one per problem type. */
export const EXAMPLE_COUNT = 6;

/** The problem types a page draws from: those that print legibly
 * (workbook/compose.ts `printable`), else all of them. */
function drawable(types: readonly TemplateMetadata[]) {
  const printed = types.filter(printable);
  return printed.length ? printed : [...types];
}

/** The three problems to try: the skill's problem types in catalog order,
 * one each, cycling when it has fewer than three. Each is a fresh, seeded
 * instance, so a build is stable and a page never changes between builds of
 * the same content. */
export function tryProblems(
  skillId: string,
  types: readonly TemplateMetadata[],
): GeneratedProblem[] {
  const pool = drawable(types);
  if (!pool.length) throw new Error(`${skillId} has no problem types`);
  return Array.from({ length: TRY_COUNT }, (_, i) =>
    generateProblem(pool[i % pool.length]!.id, `library-${skillId}-${i}`),
  );
}

/** One worked example per problem type, up to EXAMPLE_COUNT: the short
 * lesson's own worked instance (content/problem-lessons.ts), never one of
 * the problems to try. */
export function workedExamples(
  skillId: string,
  types: readonly TemplateMetadata[],
): ProblemLessonView[] {
  return drawable(types)
    .slice(0, EXAMPLE_COUNT)
    .map((type) => problemLesson(type.id, `library-${skillId}-example`));
}
