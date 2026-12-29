import { useId, useState, type ReactNode } from "react";
import type { RewardGame } from "../../../rewards/class-contracts";
import { useSession } from "../../lib/session";
import { Button } from "../../ui/Button";
import { Toast } from "../../ui/Toast";
import { rewardsFailure, useRewardSettingsWrite } from "./api";
import styles from "./GamesShelf.module.css";
import { useGamesNews } from "./told";
import { useGameTry } from "./use-game-try";

/** How many games' pictures it shows until a grown-up asks for them all. */
const SHOWN = 4;

/**
 * The games in one block, on the screen a grown-up opens first: a few
 * pictures, how play is earned, and what to do about them. The first time
 * (`told.ts`) it says that games are on and offers both ways to change that;
 * after that it is the way to them. Off, the one thing that works is turning
 * them on. The block keeps its shape through all of it. With more games
 * than it shows, "All 13 games" opens the rest in place, each to try as the
 * first four are (founder, 2026-12-29: "there should be some way to expand
 * or go to see them all from there").
 */
export function GamesShelf({
  classId,
  enabled,
  canEdit = true,
  games,
  whose,
  lead = false,
  limit,
  link,
}: {
  classId: string;
  enabled: boolean;
  /** Whoever may turn them on and off. */
  canEdit?: boolean;
  /** The ones that are on. */
  games: readonly RewardGame[];
  /** "this family’s games", as a failure names them. */
  whose: string;
  /** The first time, it comes before what the screen is about. */
  lead?: boolean;
  /** The most play in a day, in words ("No daily limit"): said the first
   * time, beside the way to set one. */
  limit?: string;
  /** The way to every control. The first time it is named for what a
   * grown-up wants then, beside "Turn off". */
  link: (words: string) => ReactNode;
}) {
  const session = useSession();
  const titleId = useId();
  const { news, seen, done } = useGamesNews(session, classId);
  const write = useRewardSettingsWrite(session, classId);
  const [error, setError] = useState("");
  // Every game, in place; back to the first few the same way.
  const [all, setAll] = useState(false);
  const picturesId = useId();
  const { opening, tryIt, trying } = useGameTry(classId, setError);
  const turn = (on: boolean) => {
    if (write.isPending) return;
    done();
    write.mutate(
      { enabled: on },
      {
        onError: (failure) =>
          setError(
            rewardsFailure(
              failure,
              `Turning games ${on ? "on" : "off"}`,
              whose,
            ),
          ),
      },
    );
  };
  const count = `${games.length} ${games.length === 1 ? "game" : "games"}`;
  return (
    <section
      ref={seen}
      aria-labelledby={titleId}
      className={styles.games}
      data-games-shelf={enabled ? "on" : "off"}
      data-games-news={news ? (lead ? "lead" : "here") : undefined}
    >
      <h2 id={titleId}>
        {!news ? "Games" : enabled ? "Games are on" : "Games are off"}
      </h2>
      <ul
        id={picturesId}
        className={styles.pictures}
        aria-label="Try a game"
        data-games-all={all ? "" : undefined}
      >
        {(all ? games : games.slice(0, SHOWN)).map((game, index) => (
          <li key={game.id}>
            {/* Play it now, as the kids will: nothing is earned or spent. */}
            <button
              type="button"
              className={styles.picture}
              aria-label={`Try ${game.title}`}
              aria-busy={opening === game.id || undefined}
              data-try-game={game.id}
              onClick={() => {
                if (!opening) void tryIt(game.id);
              }}
            >
              <img
                src={game.image}
                alt=""
                width={960}
                height={540}
                // The first few are fetched with the screen's reads, and
                // drawn as they land: never a grey tile waiting on a
                // decode. The rest come when they are asked for.
                decoding={index < SHOWN ? "sync" : "async"}
              />
              <span className={styles.play}>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4.5 2.8v10.4L13 8 4.5 2.8Z" />
                </svg>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className={styles.words}>
        {count}. Practice earns the time to play.
        {news && enabled && limit ? ` ${limit}.` : ""}
      </p>
      <div className={styles.actions}>
        {enabled ? (
          <>
            <span className={styles.link} onClickCapture={done}>
              {link(news ? "Set limits" : "Choose games and limits")}
            </span>
            {!news && games.length > SHOWN && (
              <Button
                variant="quiet"
                aria-expanded={all}
                aria-controls={picturesId}
                data-games-show-all=""
                onClick={() => setAll(!all)}
              >
                {all ? "Show fewer" : `All ${count}`}
              </Button>
            )}
            {news && canEdit && (
              <Button
                variant="quiet"
                data-games-off=""
                onClick={() => turn(false)}
              >
                Turn off
              </Button>
            )}
          </>
        ) : (
          <Button
            variant="secondary"
            aria-busy={write.isPending || undefined}
            data-games-on=""
            onClick={() => turn(true)}
          >
            Turn on games
          </Button>
        )}
      </div>
      {trying}
      <Toast message={error} onDismiss={() => setError("")} />
    </section>
  );
}
