import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import type {
  RewardClassOpen,
  RewardGame,
} from "../../../rewards/class-contracts";
import { useSessionOrNull } from "../../lib/session";
import { Button } from "../../ui/Button";
import { Chips } from "../../ui/Chips";
import { Dialog } from "../../ui/Dialog";
import { Reveal } from "../../ui/Reveal";
import { Segmented } from "../../ui/Segmented";
import { Switch } from "../../ui/Switch";
import experience from "../school/classroom/Experience.module.css";
import { rewardGamesOptions, rewardsFailure, useRewardGameWrite } from "./api";
import { useGameTry } from "./use-game-try";
import type { RewardWords } from "./RewardsControls";
import styles from "./Rewards.module.css";

/** Whether a game is on: for everyone, or for one child. */
const onFor = (game: RewardGame, student: string) =>
  game.on && !(student && game.leftOff.includes(student));
const howMany = (games: readonly RewardGame[], student: string) => {
  const on = games.filter((game) => onFor(game, student)).length;
  return on === games.length
    ? !student && games.some((game) => game.leftOff.length)
      ? "All on, except where one says so."
      : "All on."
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
  const titleId = useId();
  const session = useSessionOrNull();
  const query = useQuery(rewardGamesOptions(session, classId));
  const { mutate: send } = useRewardGameWrite(session, classId, (failure) =>
    onError(rewardsFailure(failure, "That change", words.rewards)),
  );
  const [shown, setShown] = useState<string | null>(null);
  /** Whose games the switches are: "" is everyone. */
  const [who, setWho] = useState("");
  const { opening, tryIt, cancel, trying } = useGameTry(classId, onError);
  useEffect(() => {
    if (query.isError)
      console.error("The arcade's games didn't load", query.error);
  }, [query.isError, query.error]);
  // The page's loader reads them ahead. Where it couldn't, the row says so.
  if (!query.data) {
    if (!query.errorUpdateCount) return null;
    return (
      <section
        className={experience.row}
        aria-labelledby={titleId}
        data-setting="games"
      >
        <div className={experience.rowText}>
          <h2 id={titleId}>{words.which}</h2>
          <p>The games didn’t load.</p>
        </div>
        <div>
          <Button
            variant="secondary"
            aria-busy={query.isFetching || undefined}
            onClick={() => {
              if (!query.isFetching) void query.refetch();
            }}
          >
            Try again
          </Button>
        </div>
      </section>
    );
  }
  const { games } = query.data;
  if (!games.length) return null;
  const { canEdit, students } = rewards;
  const game = games.find((entry) => entry.id === shown);
  // A home's few children each have their own shelf, a tap away; a class's
  // many are left off one game at a time, in its sheet.
  const each =
    words.place === "family" && students.length > 1 && students.length <= 4;
  const student = each && students.some(({ id }) => id === who) ? who : "";
  return (
    <section
      className={`${experience.row} ${styles.gamesRow}`}
      aria-labelledby={titleId}
      data-setting="games"
    >
      <div className={experience.rowText}>
        <h2 id={titleId}>{words.which}</h2>
        <p>{howMany(games, student)}</p>
      </div>
      <div className={styles.shelf}>
        {each && (
          <Segmented
            label="Whose games"
            options={[
              { value: "", label: "Everyone" },
              ...students.map(({ id, name }) => ({ value: id, label: name })),
            ]}
            value={student}
            compact
            dense
            onChange={setWho}
          />
        )}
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
                  loading="lazy"
                />
                <span className={styles.gameName}>
                  {entry.title}
                  {student && !entry.on && (
                    <small className={styles.gameNote}>Off for everyone</small>
                  )}
                  {!student && entry.on && entry.leftOff.length > 0 && (
                    <small className={styles.gameNote}>
                      {`Off for ${
                        each
                          ? students
                              .filter(({ id }) => entry.leftOff.includes(id))
                              .map(({ name }) => name)
                              .join(", ")
                          : entry.leftOff.length
                      }`}
                    </small>
                  )}
                </span>
              </button>
              <Switch
                bare
                label={entry.title}
                checked={onFor(entry, student)}
                disabled={!canEdit || (!!student && !entry.on)}
                onChange={(on) =>
                  send(
                    student
                      ? { game: entry.id, student, leftOff: !on }
                      : { game: entry.id, on },
                  )
                }
              />
            </li>
          ))}
        </ul>
      </div>
      {game && (
        <Dialog
          open={!trying}
          onOpenChange={(open) => {
            if (open || trying) return;
            cancel();
            setShown(null);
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
              aria-busy={!!opening}
              onClick={() => {
                if (!opening) void tryIt(game.id);
              }}
            >
              Try it
            </Button>
            <div className={styles.everyone}>
              <Switch
                label={words.gameOn}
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
      {trying}
    </section>
  );
}
