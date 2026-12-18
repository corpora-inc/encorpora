import { useState } from "react";
import { useParams, useRouter } from "@tanstack/react-router";
import { Button } from "../../ui/Button";
import { arcadePath } from "../market/paths";
import {
  goWithinMarket,
  RewardsOffNotice,
  SessionStatus,
  useMarketSession,
} from "../market/session";
import styles from "./Games.module.css";

/**
 * A game (`/learners/<learner>/arcade/<game>`, docs/rewards.md "Games"):
 * one bar with the time left and "Save time", and the stage under it,
 * edge to edge. The session's activity is the game (`game:<id>`); until
 * the game says it is ready, the page reports the learner idle, so a game
 * still loading spends nothing. When the bank reaches zero mid-round, the
 * server gives the round its grace, uncharged; then time's up says so
 * kindly and returns to practice.
 *
 * The game kit mounts a game into the stage and calls `onReady` and
 * `onRoundOver`; no game is listed until it does, so the loader finds none
 * (games/loaders.ts).
 */
export function GameScreen() {
  const { learnerId, gameId } = useParams({ strict: false }) as {
    learnerId: string;
    gameId: string;
  };
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [round, setRound] = useState(0);
  const [roundOver, setRoundOver] = useState(false);
  const view = useMarketSession(
    learnerId,
    `game:${gameId}`,
    ready && !roundOver,
  );
  const toArcade = () =>
    goWithinMarket(router as never, arcadePath(learnerId), view.practice);
  if (!view.on) return <RewardsOffNotice practice={view.practice} />;
  return (
    <div className={styles.gameRoute}>
      <div className={styles.gameBar}>
        <h1 className={styles.gameTitle}>{gameId}</h1>
        <SessionStatus view={view} compact />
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
        <GameStage
          key={round}
          gameId={gameId}
          onReady={() => setReady(true)}
          onRoundOver={() => setRoundOver(true)}
        />
        {roundOver && view.open && (
          <RoundOver
            onAgain={() => {
              setRoundOver(false);
              setRound((n) => n + 1);
            }}
            save={<SessionStatus view={view} saveOnly />}
          />
        )}
      </div>
    </div>
  );
}

/** Where the game kit mounts a game. Empty until it does. */
function GameStage(_: {
  gameId: string;
  onReady: () => void;
  onRoundOver: () => void;
}) {
  return <div className={styles.player} data-game-stage />;
}

/**
 * After a round: "Play again" and "Save time", the same size, side by
 * side: neither is the smaller choice.
 */
export function RoundOver({
  onAgain,
  save,
}: {
  onAgain: () => void;
  save: React.ReactNode;
}) {
  return (
    <div className={styles.stageNote} role="status" data-round-over>
      <p>Round over.</p>
      <div className={styles.roundActions}>
        <Button variant="primary" onClick={onAgain}>
          Play again
        </Button>
        {save}
      </div>
    </div>
  );
}
