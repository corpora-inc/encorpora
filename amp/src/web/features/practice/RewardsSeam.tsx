import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { readyLazy } from "../../lib/ready-lazy";
import { usePracticeScope } from "./points";
import { practiceSettingsOptions } from "./practice-settings";

type Props = {
  learnerId: string;
  /** The answer on screen, once graded: with rewards on, the server's
   * answer carries the points it paid (`reward`). */
  outcome: { id: string; reward?: unknown } | null;
  /** The badge opens the market when it may. False: a picture only (a
   * problem over a paused game, which goes back to its game). */
  way?: boolean;
};

/** Practice's points and the way to the market (features/market): fetched
 * only for a learner whose practice-state says rewards are on, before their
 * first paint (look-first.ts), so the badge is in the bar from the first
 * frame. A learner with rewards off never downloads it. */
const points = readyLazy<Props>(
  async () => (await import("../market/PracticePoints")).PracticePoints,
  "Practice points",
);
export const preloadPracticePoints = points.preload;
export const practicePointsReady = points.ready;

/**
 * Practice's one seam for rewards (docs/rewards.md, "Practice"), rendered
 * by the practice host beside the workspace, so it outlives each problem.
 * Rewards off: nothing, and no rewards code. On: the points badge in the
 * bar. Whether it shows is settled as each problem arrives, as the Colorful
 * chip's room is (chip-room.ts): rewards turned on or off by an adult under
 * an open problem change the bar with the next problem, never under the
 * child's hand.
 */
export function RewardsSeam({
  problemId,
  outcome,
  way = true,
}: {
  problemId: string;
  outcome: Props["outcome"];
  way?: boolean;
}) {
  const scope = usePracticeScope();
  const on =
    useQuery({
      ...practiceSettingsOptions(scope ?? { identity: "", learnerId: "" }),
      enabled: !!scope,
      // The practice host keeps it fresh (as `usePoints`).
      refetchOnMount: false,
      select: (state) => state.rewards === true,
    }).data === true && !!scope;
  // Its code was asked for before paint; if it isn't here yet (rewards
  // turned on since), ask now and show it from the next problem.
  if (on && !points.ready()) void points.preload();
  const [settled, setSettled] = useState(() => ({
    problemId,
    shown: on && points.ready(),
  }));
  if (settled.problemId !== problemId)
    setSettled({ problemId, shown: on && points.ready() });
  if (!settled.shown || !scope) return null;
  return (
    <points.Component learnerId={scope.learnerId} outcome={outcome} way={way} />
  );
}
