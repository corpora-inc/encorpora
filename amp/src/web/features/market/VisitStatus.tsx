import { useEffect, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deadlineOf, secondsLeft } from "../../../games/clock";
import { useSession } from "../../lib/session";
import { closeTo, previousEntry, stepTo } from "../../lib/return-to";
import { Button, buttonClass } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { Meter } from "../../ui/Meter";
import { useErrorToast } from "../../ui/useErrorToast";
import {
  clockOptions,
  endVisit,
  invalidateRewards,
  rewardsStateOptions,
  startVisit,
  type RewardsOn,
} from "../games/api";
import { Countdown, useNow } from "../games/clock-view";
import {
  carriedPractice,
  marketPath,
  PRACTICE_FROM,
  practiceReturn,
} from "./paths";
import styles from "./Visit.module.css";

const points = (n: number) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? "point" : "points"}`;

/**
 * One market visit as every screen of it reads it (the hub, the studio, the
 * arcade): the rewards state, the server's clock counted down on this
 * device, and where practice was before the visit. The server owns every
 * number; the count only runs late, never early (src/games/clock.ts).
 */
export function useVisit(learnerId: string) {
  const router = useRouter();
  const session = useSession();
  // Each screen's loader brought both, and found rewards on.
  const state = useQuery(rewardsStateOptions(session, learnerId)).data;
  const clock = useQuery(clockOptions(session, learnerId));
  const now = useNow(true);
  const historyState = router.history.location.state;
  // Carried from screen to screen of the visit, else the entry it was
  // opened from.
  const practice =
    carriedPractice(historyState) ??
    practiceReturn(previousEntry(historyState), learnerId);
  const readAt = clock.dataUpdatedAt;
  const visit = clock.data?.visit ?? null;
  const visitLeft = visit
    ? secondsLeft(deadlineOf(visit.remainingSeconds, readAt), now)
    : 0;
  const game = clock.data?.game ?? null;
  const gameLeft = game
    ? secondsLeft(deadlineOf(game.remainingSeconds, readAt), now)
    : 0;
  return {
    learnerId,
    on: state?.enabled ? state : null,
    practice,
    visit,
    visitLeft,
    visitOpen: !!visit && visitLeft > 0,
    game,
    gameLeft,
  };
}
export type VisitView = ReturnType<typeof useVisit>;

/**
 * Moves to another screen of the visit (the hub from the studio or the
 * arcade, the arcade from a game): Back when that screen opened this one,
 * otherwise forward, carrying where practice was so the visit never loses
 * it.
 */
export function goWithinVisit(
  router: Parameters<typeof stepTo>[0],
  target: string,
  practice: string,
) {
  stepTo(router, target, { [PRACTICE_FROM]: practice });
}

/** The way from the studio or the arcade to the visit's hub. */
export function ToMarket({ view }: { view: VisitView }) {
  const router = useRouter();
  const hub = marketPath(view.learnerId);
  return (
    <Link
      to={hub as never}
      state={{ [PRACTICE_FROM]: view.practice } as never}
      className={buttonClass("secondary")}
      onClick={(event) => {
        // A modified click opens the hub in a new tab as usual.
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        goWithinVisit(router as never, hub, view.practice);
      }}
    >
      Market
    </Link>
  );
}

/**
 * The visit's one status line, in the same place on every screen of it:
 * the clock, shown once and calmly, with "Back to practice" (it ends the
 * visit now). Before a visit, what opens one. When the clock runs out while
 * a screen is open, "Time's up" returns to practice, its place kept.
 */
export function VisitStatus({ view }: { view: VisitView }) {
  const router = useRouter();
  const session = useSession();
  const queryClient = useQueryClient();
  const errors = useErrorToast();
  const { learnerId, practice } = view;
  const refresh = () => invalidateRewards(queryClient, session, learnerId);
  const open = useMutation({
    mutationFn: () => startVisit(session, learnerId),
    onSuccess: refresh,
    onError: (error) => errors.report(error, "open the market"),
  });
  const leave = useMutation({
    mutationFn: () => endVisit(session, learnerId),
    onSuccess: async () => {
      await refresh();
      closeTo(router, practice, practice);
    },
    onError: (error) => errors.report(error, "end this visit"),
  });
  // A visit that ran out while this screen was open: said once, kindly,
  // until the learner goes back to practice.
  const expired = view.visit && view.visitLeft === 0 ? view.visit.id : null;
  const [closedVisit, setClosedVisit] = useState<string | null>(null);
  useEffect(() => {
    if (!expired) return;
    setClosedVisit(expired);
    void invalidateRewards(queryClient, session, learnerId);
  }, [expired, queryClient, session, learnerId]);
  const back = () => closeTo(router, practice, practice);

  return (
    <>
      <section className={styles.status} aria-label="Market" data-visit-status>
        {view.visitOpen ? (
          <div className={styles.statusRow}>
            <Countdown seconds={view.visitLeft} label="Market visit" />
            <Button
              variant="secondary"
              aria-busy={leave.isPending || undefined}
              onClick={() => leave.mutate()}
            >
              Back to practice
            </Button>
          </div>
        ) : view.on ? (
          <Gate
            state={view.on}
            practice={practice}
            opening={open.isPending}
            onOpen={() => open.mutate()}
          />
        ) : null}
      </section>
      <Dialog
        open={closedVisit !== null}
        onOpenChange={back}
        title="Time’s up"
      >
        <div className={styles.timeUp}>
          <p>This market visit is over. Practice is right where you left it.</p>
          <div className={styles.timeUpActions}>
            <Button variant="primary" onClick={back}>
              Return to practice
            </Button>
          </div>
        </div>
      </Dialog>
      {errors.toast}
    </>
  );
}

/** Before a visit: open it, or what opens it. Each with a step that works. */
function Gate({
  state,
  practice,
  opening,
  onOpen,
}: {
  state: RewardsOn;
  practice: string;
  opening: boolean;
  onOpen: () => void;
}) {
  if (state.market.open)
    return (
      <div className={styles.statusRow}>
        <p className={styles.statusText}>The market is open for a visit.</p>
        <Button
          variant="primary"
          aria-busy={opening || undefined}
          onClick={onOpen}
        >
          Start a visit
        </Button>
      </div>
    );
  if (state.market.reason === "market-locked") {
    const left = Math.max(0, state.entryThreshold - state.earnedSinceVisit);
    return (
      <div className={styles.statusRow}>
        <div className={styles.statusText}>
          <p>{points(left)} more open the market.</p>
          <Meter
            value={state.earnedSinceVisit}
            max={state.entryThreshold}
            label="Points toward the market"
            bare
          />
        </div>
        <Link to={practice as never} className={buttonClass("primary")}>
          Practice
        </Link>
      </div>
    );
  }
  return (
    <div className={styles.statusRow}>
      <p className={styles.statusText}>The market is closed right now.</p>
      <Link to={practice as never} className={buttonClass("primary")}>
        Practice
      </Link>
    </div>
  );
}
