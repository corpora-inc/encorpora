import { z } from "zod";

/**
 * What moved between two checkpoints (`learning/checkpoints.ts`), as
 * `GET /api/v1/learners/:id/checkpoints/:at` answers it: from the meter at
 * `since` to the meter at `at`, from the learner's own answers only. The
 * server decides what counts as a rise (`server/checkpoint.ts`); the screens
 * only word it.
 */
const skill = z.object({ id: z.string(), title: z.string() });
export const checkpointProgressSchema = z.object({
  at: z.number().int(),
  since: z.number().int(),
  /** Answers given in the window (skips not counted), and of them the ones
   * right without help. */
  answered: z.number().int().nonnegative(),
  independent: z.number().int().nonnegative(),
  /** Areas whose level rose, most first: the level before and after (the
   * grade axis, K = 0). */
  rises: z.array(
    z.object({
      area: z.string(),
      title: z.string(),
      from: z.number().finite(),
      to: z.number().finite(),
    }),
  ),
  /** Skills that became strong (four of the last five right without help,
   * the latest among them) in the window. */
  learned: z.array(skill),
  /** The skills practiced in the window, most practiced first. */
  practiced: z.array(skill),
});
export type CheckpointProgress = z.infer<typeof checkpointProgressSchema>;
