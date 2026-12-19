import { lazy, Suspense } from "react";
import type { PracticeProblemOverlayProps } from "./types";

export type {
  PracticeOverlayContext,
  PracticeOverlayOutcome,
  PracticeProblemOverlayProps,
} from "./types";

/** The overlay's code: its own chunk, with practice's problem surface. A
 * game that may ask for a problem preloads it while it plays, so the
 * overlay opens at once; nothing else downloads it. */
const load = () => import("./PracticeProblemOverlay");
let loading: ReturnType<typeof load> | null = null;
export function preloadPracticeProblemOverlay() {
  loading ??= load().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
const Overlay = lazy(async () => ({
  default: (await preloadPracticeProblemOverlay()).PracticeProblemOverlay,
}));

/**
 * Practice's next problem over a paused game (docs/rewards.md, "A problem
 * inside a game"): the learner's own next problem at their frontier, with
 * its hint, lesson and film, answered as in practice, then one way back to
 * the game. Open from mount to `onDone`; the game's clock does not run
 * meanwhile. Until its code arrives it draws nothing (a preloaded overlay
 * opens in the same frame).
 */
export function PracticeProblemOverlay(props: PracticeProblemOverlayProps) {
  return (
    <Suspense fallback={null}>
      <Overlay {...props} />
    </Suspense>
  );
}
