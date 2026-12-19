/** Where a problem is asked for: a game, paused, in one session of play
 * (docs/rewards.md, "A problem inside a game"). */
export type PracticeOverlayContext = {
  kind: "game";
  gameId: string;
  /** The visit, a UUID: the reward session the arcade opened the problem
   * in (`POST …/rewards/games/:gameId/problem` names it), the same for each problem
   * asked while it lasts. */
  sessionId: string;
};

/** How the problem ended, said once, as the overlay closes:
 * - `correct`, `incorrect`: answered; the answer counts as practice's.
 * - `declined`: closed without an answer (✕, Escape) or skipped.
 * - `unavailable`: no problem could be offered (rewards off, the game or
 *   its session at its limit, or a failure, which is logged). */
export type PracticeOverlayOutcome =
  "correct" | "incorrect" | "declined" | "unavailable";

export type PracticeProblemOverlayProps = {
  learnerId: string;
  context: PracticeOverlayContext;
  onDone: (outcome: PracticeOverlayOutcome) => void;
};
