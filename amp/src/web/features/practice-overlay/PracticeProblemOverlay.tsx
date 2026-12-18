import { useEffect } from "react";

/**
 * One practice problem over another screen: a game that asked for one
 * (features/games). The overlay shows a problem of the learner's own
 * practice, records the answer and pays for it as practice does; the screen
 * under it only hears the outcome. A game is told the outcome and the
 * seconds practice added, never the problem.
 *
 * This is the interface's placeholder, until the overlay lands in its own
 * change: it shows nothing and answers `unavailable` at once, so a game
 * plays on as if no problem were ready. The real overlay replaces this
 * file and keeps the props.
 */
export type PracticeOutcome =
  "correct" | "incorrect" | "declined" | "unavailable";

/** Where the overlay was opened from: a game, by id and its session. */
export type PracticeOverlayContext = {
  readonly kind: "game";
  readonly gameId: string;
  readonly sessionId: string;
};

export type PracticeProblemOverlayProps = {
  readonly learnerId: string;
  readonly context: PracticeOverlayContext;
  /** Called once, when the learner is done with the problem (or none was
   * ready). */
  readonly onDone: (outcome: PracticeOutcome) => void;
};

export function PracticeProblemOverlay({
  onDone,
}: PracticeProblemOverlayProps) {
  useEffect(() => {
    onDone("unavailable");
  }, [onDone]);
  return null;
}
