import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ComponentType } from "react";
import type {
  RewardClassOpen,
  RewardGame,
} from "../../../rewards/class-contracts";
import { useSessionOrNull } from "../../lib/session";
import { Button } from "../../ui/Button";
import { Chips } from "../../ui/Chips";
import { Dialog } from "../../ui/Dialog";
import { Reveal } from "../../ui/Reveal";
import { Switch } from "../../ui/Switch";
import experience from "../school/classroom/Experience.module.css";
import {
  rewardGameOptions,
  rewardGamesOptions,
  rewardsFailure,
  useRewardGameWrite,
  type RewardGameChange,
} from "./api";
import type { GameTryProps } from "./GameTry";
import type { RewardWords } from "./RewardsControls";
import styles from "./Rewards.module.css";

const howMany = (games: readonly RewardGame[]) => {
  const on = games.filter((game) => game.on).length;
  return on === games.length
    ? "All on."
    : on === 0
      ? "All off."
      : `${on} of ${games.length} on.`;
};

/**
 * The arcade's games, each on until its adult turns it off (docs/rewards.md,
 * "Adults choose the games"): its picture and name, and its switch at the
 * row's end. A tap on the game says what it is, lets the adult try it, and
 * leaves one child off it. Nothing at all with no games to choose from.
 */
export function RewardsGames({
  classId,
  rewards,
  words,
  onError,
}: {
  classId: string;
  rewards: RewardClassOpen;
  words: RewardWords;
  onError: (message: string) => void;
}) {
  const session = useSessionOrNull();
  const client = useQueryClient();
  const query = useQuery(rewardGamesOptions(session, classId));
  const write = useRewardGameWrite(session, classId);
  const [shown, setShown] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [trying, setTrying] = useState<{
    Try: ComponentType<GameTryProps>;
    game: GameTryProps["game"];
  } | null>(null);
  useEffect(() => {
    if (query.isError)
      console.error("The arcade's games didn't load", query.error);
  }, [query.isError, query.error]);
  const games = query.data?.games ?? [];
  if (!games.length) return null;
  const { canEdit, students } = rewards;
  const send = (change: RewardGameChange) =>
    write.mutate(change, {
      onError: (failure) => onError(rewardsFailure(failure, "That change")),
    });
  const game = games.find((entry) => entry.id === shown);
  /** The game's files and the code that plays them, then the game: it opens
   * whole, or says why it didn't. */
  const tryIt = async (id: string) => {
    setOpening(true);
    try {
      const [{ GameTry }, files] = await Promise.all([
        import("./GameTry"),
        client.fetchQuery(rewardGameOptions(session, classId, id)),
      ]);
      setTrying({ Try: GameTry, game: files });
    } catch (error) {
      console.error(`The game ${id} didn't open to try`, error);
      onError("That game didn’t open. Try again in a moment.");
    } finally {
      setOpening(false);
    }
  };
  return (
    <section
      className={experience.row}
      aria-labelledby="rewards-games"
      data-setting="games"
    >
      <div className={experience.rowText}>
        <h2 id="rewards-games">Games</h2>
        <p>{howMany(games)}</p>
      </div>
      <ul className={styles.games} aria-label="Games">
        {games.map((entry) => (
          <li
            key={entry.id}
            className={styles.game}
            data-reward-game={entry.id}
          >
            <button
              type="button"
              className={styles.about}
              aria-haspopup="dialog"
              onClick={() => setShown(entry.id)}
            >
              <img
                className={styles.thumb}
                src={entry.image}
                alt=""
                width={960}
                height={540}
                decoding="async"
              />
              <span className={styles.gameName}>
                {entry.title}
                {entry.on && entry.leftOff.length > 0 && (
                  <small className={styles.gameNote}>
                    Off for {entry.leftOff.length}
                  </small>
                )}
              </span>
            </button>
            <Switch
              bare
              label={entry.title}
              checked={entry.on}
              disabled={!canEdit}
              onChange={(on) => send({ game: entry.id, on })}
            />
          </li>
        ))}
      </ul>
      {game && (
        <Dialog
          open={!trying}
          onOpenChange={(open) => {
            if (!open && !trying) setShown(null);
          }}
          title={game.title}
          compactHeader
        >
          <div className={styles.sheet} data-reward-game-sheet={game.id}>
            <img
              className={styles.picture}
              src={game.image}
              alt=""
              width={960}
              height={540}
              decoding="async"
            />
            <p>{game.line}</p>
            <Button
              variant="secondary"
              aria-busy={opening}
              onClick={() => {
                if (!opening) void tryIt(game.id);
              }}
            >
              Try it
            </Button>
            <div className={styles.everyone}>
              <Switch
                label={`On for the ${words.place}`}
                checked={game.on}
                disabled={!canEdit}
                onChange={(on) => send({ game: game.id, on })}
              />
            </div>
            {(students.length > 1 || game.leftOff.length > 0) && (
              <Reveal open={game.on}>
                <div className={styles.gameLeftOff}>
                  <h3>Left off</h3>
                  <Chips
                    label={`Left off ${game.title}`}
                    disabled={!canEdit}
                    options={students.map((student) => ({
                      value: student.id,
                      label: student.name,
                    }))}
                    value={game.leftOff}
                    onChange={(next) => {
                      const changed = students.find(
                        ({ id }) =>
                          next.includes(id) !== game.leftOff.includes(id),
                      );
                      if (changed)
                        send({
                          game: game.id,
                          student: changed.id,
                          leftOff: next.includes(changed.id),
                        });
                    }}
                  />
                </div>
              </Reveal>
            )}
          </div>
        </Dialog>
      )}
      {trying && (
        <trying.Try game={trying.game} onClose={() => setTrying(null)} />
      )}
    </section>
  );
}
