import { FIRST_RESULT_ANSWERS } from "../../../learning/first-result";

export { FIRST_RESULT_ANSWERS };

/**
 * Who a first result is for (learning/first-result.ts): an adult reads their
 * own; a child reads theirs without grade numbers, and can turn it to a
 * grown-up. A school class's student has none (their practice runs in
 * class), nor has a practice profile (an adult practicing as someone else),
 * nor the native app, whose practice has its own screens.
 */
export type FirstResultViewer = "adult" | "child";

export function firstResultViewer({
  native,
  student,
  familyStudent,
  learner,
}: {
  native: boolean;
  /** A student's sign-in (`school:` session): a class's or a family's. */
  student: boolean;
  /** That student's home is a family (`/me` `school.family`). */
  familyStudent: boolean;
  learner:
    | { adult?: boolean | undefined; simulation?: boolean | undefined }
    | null
    | undefined;
}): FirstResultViewer | null {
  if (native || !learner || learner.simulation) return null;
  if (student) return familyStudent ? "child" : null;
  return learner.adult ? "adult" : "child";
}

/** Whether the first answers are still counting toward the first result:
 * the dots show, and each answer asks for the count. Unknown (no level
 * read yet) counts as before it. */
export const countingToFirstResult = (answered: number | undefined) =>
  (answered ?? 0) < FIRST_RESULT_ANSWERS;

/** Whether the answer that brought the count to `answered` is the one the
 * first result follows: exactly the count, once. */
export const firstResultDue = (answered: number) =>
  answered === FIRST_RESULT_ANSWERS;
