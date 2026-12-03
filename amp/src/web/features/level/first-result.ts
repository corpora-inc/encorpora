import { FIRST_RESULT_ANSWERS } from "../../../learning/first-result";
import { useSheet } from "../../nav/sheet";

export { FIRST_RESULT_ANSWERS };

/** The first result's sheet, named in the history entry (nav/sheet.ts): a
 * reload keeps it open, and Back closes it to practice. */
export const FIRST_RESULT_SHEET = "first-result";
export const useFirstResultSheet = () => useSheet(FIRST_RESULT_SHEET);
/** A checkpoint's sheet (learning/checkpoints.ts), the same way: which
 * checkpoint it is follows from the free problems used. */
export const CHECKPOINT_SHEET = "checkpoint";
export const useCheckpointSheet = () => useSheet(CHECKPOINT_SHEET);

/** The sheets themselves, loaded once practice may need them, never with
 * practice (scripts/check-bundle-budget.ts): practice asks for them as the
 * answer that brings one is given, and opens one once they are here. */
let sheets: Promise<typeof import("./FirstResult")> | null = null;
export const loadResultSheets = () => {
  sheets ??= import("./FirstResult").catch((error: unknown) => {
    sheets = null;
    throw error;
  });
  return sheets;
};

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
