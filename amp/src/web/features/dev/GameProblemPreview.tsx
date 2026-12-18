import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import {
  PracticeProblemOverlay,
  preloadPracticeProblemOverlay,
  type PracticeOverlayOutcome,
} from "../practice-overlay";
import { Button } from "../../ui/Button";
import { Page } from "../../ui/Page";
import styles from "./GameProblemPreview.module.css";

/** The game the development server's gate lets ask (src/rewards/
 * game-problems.ts, `standInGate`). */
const STAND_IN = "stand-in";

/**
 * Development only (`/learners/<learner>/dev/game-problem`, router.tsx):
 * practice's problem over a stand-in paused game, for the learner in the
 * address, as a game asks for it, and how it ended. Sign in as a persona on
 * `/dev/personas` first. Not in a production build.
 */
export function GameProblemPreview() {
  const { learnerId } = useParams({ strict: false }) as { learnerId: string };
  const [session, setSession] = useState(() => crypto.randomUUID());
  const [open, setOpen] = useState(false);
  const [ended, setEnded] = useState<PracticeOverlayOutcome[]>([]);
  return (
    <Page width="wide" data-game-problem-preview="">
      <section
        className={styles.game}
        aria-label="A stand-in game, paused"
        data-paused={open || undefined}
      >
        <div className={styles.field} aria-hidden="true">
          <span className={styles.ship} />
          <span className={styles.rock} />
          <span className={styles.rock} />
          <span className={styles.rock} />
        </div>
        <p className={styles.state}>{open ? "Paused" : "Playing"}</p>
      </section>
      <div className={styles.controls}>
        <Button
          variant="primary"
          onPointerEnter={() => void preloadPracticeProblemOverlay()}
          onClick={() => setOpen(true)}
          data-ask-problem=""
        >
          Ask for a problem
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setSession(crypto.randomUUID());
            setEnded([]);
          }}
        >
          New game session
        </Button>
      </div>
      <p className={styles.session}>
        Game “{STAND_IN}”, session <code>{session}</code>
      </p>
      <p role="status" className={styles.ended} data-outcomes={ended.join(",")}>
        {ended.length ? `Ended: ${ended.join(", ")}` : "No problem asked yet"}
      </p>
      {open && (
        <PracticeProblemOverlay
          learnerId={learnerId}
          context={{ kind: "game", gameId: STAND_IN, sessionId: session }}
          onDone={(outcome) => {
            setOpen(false);
            setEnded((before) => [...before, outcome]);
          }}
        />
      )}
    </Page>
  );
}
