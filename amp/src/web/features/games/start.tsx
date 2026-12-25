import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "../../ui/Button";
import styles from "./Game.module.css";

/*
 * How a game starts, for every player of one: a child's (GameScreen.tsx),
 * the public arcade's (public-arcade/GamePlayer.tsx) and an adult's try-out
 * (rewards/GameTry.tsx). docs/rewards.md, "A game that doesn't answer".
 *
 * A game's address names its build, and each API server has only its own
 * build of each game. While a release rolls out, two releases answer side by
 * side, so the shelf can name a build the next server answers 404 for; a page
 * left open over a release names one no server has. The frame tells it: a
 * game says it is ready while its document loads, and not at all if its
 * stylesheet did not come (arcade/kit/src/guest.ts), so a frame that has loaded
 * and said nothing has no game in it, or none a child could see. The shelf is then read again and the
 * game framed afresh, under the same cover, a few times and further apart.
 */

/** How long a game has to start, all its tries together. */
export const GIVE_UP_MS = 30_000;
/** Before each next try, then the last of them again: time for a game that
 * is slow to say it is ready, and rest for a server in trouble. */
const PAUSES_MS = [500, 1000, 2000, 3000, 4000];

export type Phase = "loading" | "playing" | "failed";

export function useGameStart<G extends { entry: string }>(
  id: string,
  first: G,
  /** Reads the shelf again, past any cache. */
  read: () => Promise<G>,
) {
  /** What to frame, and which try it is: a player's effects that frame the
   * game, or tell its session how things stand, run again for each. */
  const [framed, setFramed] = useState({ turn: 0, game: first });
  const [phase, setPhase] = useState<Phase>("loading");
  const latest = useRef(read);
  latest.current = read;
  const run = useRef<{
    /** Goes up as a run ends: a read still on its way belongs to none. */
    n: number;
    tries: number;
    end?: ReturnType<typeof setTimeout>;
    next?: ReturnType<typeof setTimeout>;
  }>({ n: 0, tries: 0 }).current;

  const stop = useCallback(() => {
    clearTimeout(run.end);
    clearTimeout(run.next);
    run.end = run.next = undefined;
    run.n += 1;
  }, [run]);
  const begin = useCallback(() => {
    stop();
    run.tries = 0;
    setPhase("loading");
    run.end = setTimeout(() => {
      stop();
      console.error(`[arcade] ${id} did not start`);
      setPhase("failed");
    }, GIVE_UP_MS);
  }, [run, stop, id]);
  const frameAgain = useCallback(async () => {
    const { n } = run;
    const game = await latest.current().catch((error: unknown) => {
      console.warn(`[arcade] ${id}'s address was not read again`, error);
      return null;
    });
    if (run.n !== n) return;
    run.next = undefined;
    // The old frame goes in this same step: a game that answers from it just
    // now is either heard above or already gone, never taken away in play.
    flushSync(() =>
      setFramed((was) => ({ turn: was.turn + 1, game: game ?? was.game })),
    );
  }, [run, id]);
  /** This try has no game in it: another, unless one is on its way. */
  const silent = useCallback(
    (why: string) => {
      if (!run.end || run.next) return;
      const pause = PAUSES_MS[Math.min(run.tries, PAUSES_MS.length - 1)]!;
      run.tries += 1;
      // Spread, so pages that met the same release don't ask as one.
      run.next = setTimeout(
        () => {
          // Not before: a game's word can come just after its frame's load.
          console.warn(`[arcade] ${id}: ${why}`);
          void frameAgain();
        },
        pause * (0.75 + Math.random() / 2),
      );
    },
    [run, id, frameAgain],
  );

  /** Watches a frame just mounted; answers how to stop watching it. */
  const watch = useCallback(
    (frame: HTMLIFrameElement) => {
      if (!run.end) begin();
      const loaded = () => silent("its frame loaded and no game answered");
      frame.addEventListener("load", loaded);
      return () => frame.removeEventListener("load", loaded);
    },
    [run, begin, silent],
  );
  /** The game answered: the cover goes. */
  const connected = useCallback(() => {
    stop();
    setPhase("playing");
  }, [stop]);
  const again = useCallback(() => {
    begin();
    void frameAgain();
  }, [begin, frameAgain]);
  useEffect(() => stop, [stop]);

  return { ...framed, phase, watch, silent, connected, again };
}

/** A game that truly can't start: another go, with the way out beside it. */
export function GameNotStarted({
  onAgain,
  out,
  onOut,
}: {
  onAgain: () => void;
  out: string;
  onOut: () => void;
}) {
  return (
    <div className={styles.cover} data-game-failed>
      <p className={styles.coverLine}>This game didn’t start.</p>
      <div className={styles.ask}>
        <Button variant="primary" onClick={onAgain}>
          Try again
        </Button>
        <Button variant="secondary" onClick={onOut}>
          {out}
        </Button>
      </div>
    </div>
  );
}
