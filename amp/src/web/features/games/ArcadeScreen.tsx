import { useEffect, useState } from "react";
import { Link, useParams, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deadlineOf,
  playableMinutes,
  secondsLeft,
  type PlayLimit,
} from "../../../games/clock";
import type { ShelfGame } from "../../../games/shelf";
import { useSession } from "../../lib/session";
import { closeTo, previousEntry } from "../../lib/return-to";
import { Button, buttonClass } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { Meter } from "../../ui/Meter";
import { Page } from "../../ui/Page";
import { PageHeader } from "../../ui/PageHeader";
import { Sheet } from "../../ui/Sheet";
import { Stepper } from "../../ui/Stepper";
import { useErrorToast } from "../../ui/useErrorToast";
import {
  clockOptions,
  endGame,
  invalidateRewards,
  rewardsCatalogOptions,
  rewardsStateOptions,
  startGame,
  startVisit,
  type Clock,
  type RewardsOn,
} from "./api";
import { Countdown, useNow } from "./clock-view";
import {
  arcadeGames,
  carriedPractice,
  gamePath,
  PRACTICE_FROM,
  practiceReturn,
} from "./model";
import { studioPath } from "../avatar/model";
import styles from "./Games.module.css";

const points = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "point" : "points"}`;
const minutesText = (n: number) => `${n} ${n === 1 ? "minute" : "minutes"}`;

/** Why a game can't be bought now, said as what happens next. */
const LIMIT_WORDS: Record<PlayLimit, string> = {
  points: "Practice earns the points for a minute of play.",
  visit: "This visit has less than a minute left.",
  today: "Today’s play time is used up. It starts again tomorrow.",
};

/**
 * The arcade (`/learners/<learner>/arcade`): the games a market visit can
 * buy time for (docs/rewards.md, "Games"). The server decides everything it
 * shows: the points, whether the market is open, each price and every
 * clock. A game is offered only when its time can be bought; otherwise the
 * screen says what opens it.
 */
export function ArcadeScreen() {
  const { learnerId } = useParams({ strict: false }) as { learnerId: string };
  const router = useRouter();
  const session = useSession();
  const queryClient = useQueryClient();
  const errors = useErrorToast();
  // The loader brought all three, and found rewards on.
  const state = useQuery(rewardsStateOptions(session, learnerId)).data;
  const clock = useQuery(clockOptions(session, learnerId));
  const catalog = useQuery(rewardsCatalogOptions(session, learnerId)).data;
  const now = useNow(true);
  // Where practice was, before the arcade: closing the visit returns there.
  // Where practice was, before the market: carried from the studio, or the
  // entry the arcade was opened from.
  const practice =
    carriedPractice(router.history.location.state) ??
    practiceReturn(previousEntry(router.history.location.state), learnerId);
  const reading: Clock | undefined = clock.data;
  const readAt = clock.dataUpdatedAt;
  const visit = reading?.visit ?? null;
  const visitLeft = visit
    ? secondsLeft(deadlineOf(visit.remainingSeconds, readAt), now)
    : 0;
  const running = reading?.game ?? null;
  const runningLeft = running
    ? secondsLeft(deadlineOf(running.remainingSeconds, readAt), now)
    : 0;
  // A visit that ran out while this screen was open: said once, kindly,
  // until the learner goes back to practice.
  const expired = visit && visitLeft === 0 ? visit.id : null;
  const [closedVisit, setClosedVisit] = useState<string | null>(null);
  useEffect(() => {
    if (!expired) return;
    setClosedVisit(expired);
    void invalidateRewards(queryClient, session, learnerId);
  }, [expired, queryClient, session, learnerId]);

  const refresh = () => invalidateRewards(queryClient, session, learnerId);
  const open = useMutation({
    mutationFn: () => startVisit(session, learnerId),
    onSuccess: refresh,
    onError: (error) => errors.report(error, "open the market"),
  });
  const end = useMutation({
    mutationFn: () => endGame(session, learnerId),
    onSuccess: refresh,
    onError: (error) => errors.report(error, "end the game"),
  });
  const [choosing, setChoosing] = useState<ShelfGame | null>(null);

  if (!state || !state.enabled) return null;
  const visitOpen = !!visit && visitLeft > 0;
  const pointsPerMinute = (id: string) =>
    catalog?.games.find((game) => game.id === id)?.pointsPerMinute ?? null;
  const playable = (id: string) => {
    const price = pointsPerMinute(id);
    return visitOpen && price !== null
      ? playableMinutes({
          balance: state.balance,
          pointsPerMinute: price,
          visitSeconds: visitLeft,
          minutesToday: state.play.minutesToday,
          capMinutes: state.play.capMinutes,
        })
      : null;
  };

  return (
    <Page width="standard" className={styles.arcade}>
      <PageHeader
        title="Arcade"
        subtitle={points(state.balance)}
        actions={
          <Link
            to={studioPath(learnerId) as never}
            state={{ [PRACTICE_FROM]: practice } as never}
            className={buttonClass("secondary")}
          >
            Studio
          </Link>
        }
      />
      <section className={styles.status} aria-label="Market">
        {visitOpen ? (
          <div className={styles.statusRow}>
            <Countdown seconds={visitLeft} label="Market visit" />
          </div>
        ) : (
          <Gate
            state={state}
            practice={practice}
            opening={open.isPending}
            onOpen={() => open.mutate()}
          />
        )}
      </section>
      <ul className={styles.shelf} aria-label="Games">
        {arcadeGames.map((game) => {
          const price = pointsPerMinute(game.id);
          const mine = running?.gameId === game.id && runningLeft > 0;
          const limit = playable(game.id);
          return (
            <li key={game.id} className={styles.tile}>
              <div className={styles.tileText}>
                <h2 className={styles.tileTitle}>{game.title}</h2>
                <p className={styles.tileLine}>{game.line}</p>
                <p className={styles.tilePrice}>
                  {price === null
                    ? " "
                    : price === 0
                      ? "Free to play"
                      : `${points(price)} a minute`}
                </p>
              </div>
              <div className={styles.tileAction}>
                {mine ? (
                  <>
                    <Countdown seconds={runningLeft} label="Game time" />
                    <Link
                      to={gamePath(learnerId, game.id) as never}
                      state={{ [PRACTICE_FROM]: practice } as never}
                      className={buttonClass("primary")}
                    >
                      Return to game
                    </Link>
                    <Button
                      variant="quiet"
                      aria-busy={end.isPending || undefined}
                      onClick={() => end.mutate()}
                    >
                      End game
                    </Button>
                  </>
                ) : !visitOpen ? (
                  <p className={styles.tileNote}>Opens with a market visit.</p>
                ) : running && runningLeft > 0 ? (
                  <p className={styles.tileNote}>
                    Another game is running. End it to start this one.
                  </p>
                ) : limit && limit.max >= 1 ? (
                  <Button variant="primary" onClick={() => setChoosing(game)}>
                    Play
                  </Button>
                ) : limit?.limit ? (
                  <p className={styles.tileNote}>{LIMIT_WORDS[limit.limit]}</p>
                ) : (
                  <p className={styles.tileNote}>{" "}</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {/* Only while minutes can still be bought: a visit running down
          below a minute puts the choice away rather than offer a refusal. */}
      {choosing && (playable(choosing.id)?.max ?? 0) >= 1 && (
        <ChooseMinutes
          game={choosing}
          state={state}
          pointsPerMinute={pointsPerMinute(choosing.id) ?? 0}
          visitSeconds={visitLeft}
          learnerId={learnerId}
          practice={practice}
          onClose={() => setChoosing(null)}
        />
      )}
      <Dialog
        open={closedVisit !== null}
        onOpenChange={() => closeTo(router, practice, practice)}
        title="Time’s up"
      >
        <div className={styles.timeUp}>
          <p>This market visit is over. Practice is right where you left it.</p>
          <div className={styles.timeUpActions}>
            <Button variant="primary" onClick={() => closeTo(router, practice, practice)}>
              Return to practice
            </Button>
          </div>
        </div>
      </Dialog>
      {errors.toast}
    </Page>
  );
}

/** Before a visit: open it, or what opens it. Each with a step that works. */
export function Gate({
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

/** How many minutes to play: a stepper within what can be bought now, the
 * price, and one action. */
function ChooseMinutes({
  game,
  state,
  pointsPerMinute,
  visitSeconds,
  learnerId,
  practice,
  onClose,
}: {
  game: ShelfGame;
  state: RewardsOn;
  pointsPerMinute: number;
  visitSeconds: number;
  learnerId: string;
  practice: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const session = useSession();
  const queryClient = useQueryClient();
  const errors = useErrorToast();
  const { max } = playableMinutes({
    balance: state.balance,
    pointsPerMinute,
    visitSeconds,
    minutesToday: state.play.minutesToday,
    capMinutes: state.play.capMinutes,
  });
  const [wanted, setWanted] = useState(() => Math.min(5, Math.max(1, max)));
  const minutes = Math.max(1, Math.min(wanted, max));
  // One request id per choice: a retry of the same choice is the same
  // purchase, never a second one.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const play = useMutation({
    mutationFn: () =>
      startGame(session, learnerId, { requestId, gameId: game.id, minutes }),
    onSuccess: async ({ game: started }) => {
      queryClient.setQueryData(
        clockOptions(session, learnerId).queryKey,
        (before: Clock | undefined) => ({
          visit: before?.visit ?? null,
          game: started,
        }),
      );
      void invalidateRewards(queryClient, session, learnerId);
      await router.navigate({
        to: gamePath(learnerId, game.id) as never,
        state: { [PRACTICE_FROM]: practice } as never,
      });
    },
    onError: (error) => errors.report(error, "start the game"),
  });
  const cost = minutes * pointsPerMinute;
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={game.title}
    >
      <div className={styles.choose}>
        <Stepper
          label="Minutes"
          value={minutes}
          min={1}
          max={Math.max(1, max)}
          onChange={(value) => {
            setWanted(value);
            setRequestId(crypto.randomUUID());
          }}
        />
        <p className={styles.chooseCost}>
          {cost === 0 ? "Free" : points(cost)} of your{" "}
          {points(state.balance)}
        </p>
        <Button
          variant="primary"
          aria-busy={play.isPending || undefined}
          onClick={() => play.mutate()}
        >
          Play {minutesText(minutes)}
        </Button>
      </div>
      {errors.toast}
    </Sheet>
  );
}
