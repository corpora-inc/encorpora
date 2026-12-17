/**
 * A learner's first result (founder, 2026-12-02: "a first session that ends
 * on a result"): practice pauses once, after this many answers, on the level
 * by area, what comes next and a workbook made from those answers, with
 * "Keep going" as the way on. The first five of them are the warm start
 * (`learning/practice-policy.ts` `warmup`).
 *
 * The moment needs no record of its own: it happened once a learner has
 * this many answers. The web app shows it when an answer brings the count to
 * exactly this (`web/features/level/first-result.ts`); anything on the
 * server that follows it reads the same count. A school class's students
 * never see it: their practice runs in class.
 *
 * Pure data, no imports: the web app and the server share it.
 */
export const FIRST_RESULT_ANSWERS = 8;

/** Whether a learner with this many answers has reached their first result. */
export const firstResultReached = (answered: number) =>
  answered >= FIRST_RESULT_ANSWERS;
