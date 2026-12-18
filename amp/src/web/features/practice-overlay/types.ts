/** Where a problem is asked for: a game, paused, in one session of play
 * (docs/rewards.md, "A problem inside a game"). */
export type PracticeOverlayContext = {
  kind: "game";
  gameId: string;
  /** The play session, a UUID: the game's own, the same for each problem
   * it asks for while it runs. */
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
