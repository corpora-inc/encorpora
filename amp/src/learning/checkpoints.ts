/**
 * Checkpoints (founder, 2026-12-03): after the first result, practice pauses
 * at the natural break after every tenth free problem, on what moved since
 * the last one, the workbook, and one quiet line about a plan. They count on
 * the free meter (answers and skips, `learning/free-allowance.ts`), so they
 * line up with the workbook unlocks (`trial-workbooks.ts`, every 20) and with
 * "N of 100". The pause at 100 follows the last of them.
 *
 * Like the first result, a checkpoint needs no record of its own: it happened
 * once the meter reached it. The web app shows it when an answer or a skip
 * brings the meter to it; the server reads the same numbers.
 *
 * Pure data, importing only the first result's count: the web app's entry
 * (features/ask/rule.ts) and the server share it.
 */
import { FIRST_RESULT_ANSWERS } from "./first-result.js";

/** The checkpoints after the first result, on the free meter. */
export const CHECKPOINTS = [20, 30, 40, 50, 60, 70, 80, 90] as const;
export type Checkpoint = (typeof CHECKPOINTS)[number];

/** The latest checkpoint `used` free problems have reached: none before 20,
 * and none once the free problems are used (the pause says it then). */
export function checkpointAt(used: number, total = 100): Checkpoint | null {
  if (used >= total) return null;
  const at = used - (used % 10);
  return CHECKPOINTS.includes(at as Checkpoint) ? (at as Checkpoint) : null;
}

/** Where "since the last checkpoint" starts on the meter: the first result
 * (its eighth answer) before 20, else the checkpoint before. */
export const checkpointSince = (at: Checkpoint) =>
  at === 20 ? FIRST_RESULT_ANSWERS : at - 10;
