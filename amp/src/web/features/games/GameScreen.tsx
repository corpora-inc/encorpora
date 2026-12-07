import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deadlineOf,
  gameClock,
  secondsLeft,
} from "../../../games/clock";
import { connectPlayer, type PlayerHost } from "../../../games/host";
import { useSession } from "../../lib/session";
import { goWithinVisit } from "../market/VisitStatus";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { clockOptions, invalidateRewards } from "./api";
import { Countdown, useNow } from "./clock-view";
import {
  arcadePath,
  carriedPractice,
  playerPath,
  shelfGame,
  startGameFor,
} from "./model";
import { practicePath } from "../spaces/identity";
import styles from "./Games.module.css";

/**
 * A game in play (`/learners/<learner>/arcade/<game>`): the game's player
 * framed edge to edge under one bar, with the time left on the server's
 * clock. Refreshing reopens the same game while its time runs.
 *
 * When the time is up the game pauses where it is and a short note says so;
 * the learner returns to practice, at the place they left it, or to the
 * arcade while the market visit has time. Closing the game returns to the
 * arcade, and the minutes bought keep running there.
 */
export function GameScreen() {
  const { learnerId, gameId } = useParams({ strict: false }) as {
    learnerId: string;
    gameId: string;
  };
  const router = useRouter();
  const session = useSession();
  const queryClient = useQueryClient();
  const game = shelfGame(gameId);
  const start = useMemo(() => (game ? startGameFor(game) : null), [game]);
  const clock = useQuery(clockOptions(session, learnerId));
  const now = useNow(true);
  const reading = clock.data
    ? { game: clock.data.game, readAt: clock.dataUpdatedAt }
    : null;
  const status = reading
    ? gameClock(reading, gameId, now)
    : ({ state: "over" } as const);
  const over = status.state === "over";
  const gameLeft =
    status.state === "running" ? secondsLeft(status.deadline, now) : 0;
  const visit = clock.data?.visit ?? null;
  const visitLeft =
    visit && reading
      ? secondsLeft(deadlineOf(visit.remainingSeconds, reading.readAt), now)
      : 0;
  // Where practice was before the arcade (carried in this entry's history
  // state, so a refresh keeps it), else the learner's practice.
  const practice =
    carriedPractice(router.history.location.state) ?? practicePath(learnerId);
  // Mounted only while the game runs: a game whose time is over never loads.
  const playing = !!start && !over;
  // The game is mounted once and kept: a later "over" pauses it in place.
  const [mounted] = useState(playing);
  const frame = useRef<HTMLIFrameElement>(null);
  const host = useRef<PlayerHost | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = frame.current;
    if (!mounted || !start || !element) return;
    const player = connectPlayer({
      target: window,
      frame: () => element.contentWindow,
      game: start,
      settings: {
        reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
      },
      events: { onFailed: () => setFailed(true) },
    });
    host.current = player;
    // Listening first, then loading: the player's first word is never missed.
    element.src = playerPath;
    return () => {
      player.dispose();
      host.current = null;
      element.src = "about:blank";
    };
  }, [mounted, start, attempt]);

  // Time's up: the game stops for good, and the screens that show points
  // and time read the server again.
  useEffect(() => {
    if (!over) return;
    host.current?.timeUp();
    void invalidateRewards(queryClient, session, learnerId);
  }, [over, queryClient, session, learnerId]);

  const toPractice = () => void router.navigate({ href: practice, replace: true });
  // Back to the arcade, carrying where practice was.
  const toArcade = () =>
    goWithinVisit(router as never, arcadePath(learnerId), practice);
  const marketOpen = visitLeft >= 60;

  return (
    <div className={styles.gameRoute}>
      <div className={styles.gameBar}>
        <h1 className={styles.gameTitle}>{game?.title ?? "Game"}</h1>
        <Countdown seconds={gameLeft} label="Game time" />
        <button
          type="button"
          className={styles.closeGame}
          aria-label="Close the game"
          onClick={toArcade}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <div className={styles.stage}>
        {mounted && start && (
          <iframe
            key={attempt}
            ref={frame}
            className={styles.player}
            title={start.title}
            sandbox="allow-scripts"
            allow="autoplay"
            referrerPolicy="no-referrer"
          />
        )}
        {failed && !over && (
          <div className={styles.stageNote} role="alert">
            <p>This game didn’t open. Its time keeps running.</p>
            <Button
              variant="primary"
              onClick={() => {
                setFailed(false);
                setAttempt((value) => value + 1);
              }}
            >
              Try again
            </Button>
          </div>
        )}
      </div>
      <Dialog open={over} onOpenChange={() => toPractice()} title="Time’s up">
        <div className={styles.timeUp}>
          <p>
            {mounted
              ? "The game is paused. Practice is right where you left it."
              : "This game’s time is over. Practice is right where you left it."}
          </p>
          <div className={styles.timeUpActions}>
            <Button variant="primary" onClick={toPractice}>
              Return to practice
            </Button>
            {marketOpen && (
              <Button variant="secondary" onClick={toArcade}>
                Return to the arcade
              </Button>
            )}
          </div>
        </div>
      </Dialog>
    </div>
  );
}
