import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type {
  RewardClassOpen,
  RewardGame,
  RewardReport,
} from "../../../rewards/class-contracts";
import { useSession } from "../../lib/session";
import { Button, buttonClass } from "../../ui/Button";
import { Toast } from "../../ui/Toast";
import {
  rewardClassOptions,
  rewardGamesOptions,
  rewardReportOptions,
  rewardsFailure,
  useRewardSettingsWrite,
} from "../rewards/api";
import { experienceOptions } from "../school/classroom/api";
import type { FamilyChild } from "./api";
import { familyHref } from "./redirects";
import dash from "./Dashboard.module.css";
import styles from "./TodayGames.module.css";

/*
 * Games on a family's Today: each child's line (the time they have to play,
 * and what they played this week), and one block for the family that shows
 * the games themselves, says how they are earned, and turns them on where
 * they are off. Everything else about them is the family's Games page.
 */

/** The family's Games page. */
export const familyGames = (family: string) => familyHref(family, "rewards");

export type FamilyGamesState = {
  rewards: RewardClassOpen;
  games: readonly RewardGame[];
  report: RewardReport | undefined;
};

/** A family's games: null where they aren't open to it, or not read yet.
 * Today's loader reads all of it with the page (family-live-loaders.ts). */
export function useFamilyGames(
  classId: string,
  week: { from: string; to: string } | undefined,
): FamilyGamesState | null {
  const session = useSession();
  const opened = useQuery({
    ...experienceOptions(session, { kind: "class", id: classId }),
    enabled: !!classId,
  }).data?.rewards;
  const rewards = useQuery(
    rewardClassOptions(session, opened ? classId : ""),
  ).data;
  const available = rewards?.available ? rewards : null;
  const games = useQuery(
    rewardGamesOptions(session, available ? classId : ""),
  ).data;
  const on = !!available?.settings.enabled && !!week;
  const report = useQuery(
    rewardReportOptions(
      session,
      on ? classId : "",
      week ?? { from: "", to: "" },
    ),
  ).data;
  if (!available || !games?.games.length) return null;
  return { rewards: available, games: games.games, report };
}

/** How many games' pictures Today shows. */
const SHOWN = 4;

const whole = (seconds: number) => `${Math.floor(seconds / 60)} min`;

/** What the bank must hold before they can play: the family's choice, else
 * their policy's. */
const entryOf = ({ settings, dialDefaults }: RewardClassOpen) =>
  Number(
    settings.dials["bank.entrySeconds"] ??
      dialDefaults["bank.entrySeconds"] ??
      0,
  );

/** One child's games, under their row: what they have to play now, and what
 * they played this week. Nothing while games are off, or before the read. */
export function ChildGames({
  state,
  child,
  classId,
  family,
}: {
  state: FamilyGamesState | null;
  child: FamilyChild;
  classId: string | undefined;
  family: string;
}) {
  const person = child.classes.find((entry) => entry.id === classId)?.personId;
  const row = state?.report?.students.find(
    (entry) => entry.personId === person,
  );
  if (!state?.rewards.settings.enabled || !row) return null;
  const entry = entryOf(state.rewards);
  return (
    <Link
      to="/$"
      params={{ _splat: familyGames(family) }}
      className={styles.line}
      aria-label={`${child.name}’s games`}
      data-child-games={child.id}
    >
      <span className={styles.label}>Games</span>
      {row.leftOff ? (
        <span>Off</span>
      ) : (
        <span>
          {row.balanceSeconds >= entry && row.balanceSeconds > 0
            ? `${whole(row.balanceSeconds)} to play`
            : `${Math.floor(row.balanceSeconds / 60)} of ${whole(entry)} earned`}
          {row.gameMinutes >= 1 &&
            ` · played ${Math.round(row.gameMinutes)} min this week`}
        </span>
      )}
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path d="m4.5 2.5 3.5 3.5-3.5 3.5" />
      </svg>
    </Link>
  );
}

/** The games themselves, once on Today: their pictures, how they are earned,
 * and the way to all of them. Off, the parent who may turns them on here. */
export function FamilyGames({
  state,
  classId,
  family,
}: {
  state: FamilyGamesState | null;
  classId: string | undefined;
  family: string;
}) {
  const session = useSession();
  const write = useRewardSettingsWrite(session, classId ?? "");
  const [error, setError] = useState("");
  if (!state) return null;
  const { rewards, games } = state;
  const { enabled } = rewards.settings;
  const shown = games.filter((game) => game.on);
  if (!enabled && !rewards.canEdit) return null;
  if (!shown.length) return null;
  const count = `${shown.length} ${shown.length === 1 ? "game" : "games"}`;
  return (
    <section
      aria-labelledby="family-games"
      className={styles.games}
      data-family-games={enabled ? "on" : "off"}
    >
      <h2 id="family-games" className={dash.kidsTitle}>
        Games
      </h2>
      <ul className={styles.pictures} aria-hidden="true">
        {shown.slice(0, SHOWN).map((game) => (
          <li key={game.id}>
            <img
              src={game.image}
              alt=""
              width={960}
              height={540}
              // Fetched with Today's reads (family-live-loaders.ts), and
              // drawn as it lands: never a grey tile waiting on a decode.
              decoding="sync"
            />
          </li>
        ))}
      </ul>
      <p className={styles.words}>{count}. Practice earns the time to play.</p>
      <div className={styles.actions}>
        {!enabled && (
          <Button
            variant="secondary"
            aria-busy={write.isPending || undefined}
            data-games-on=""
            onClick={() => {
              if (write.isPending) return;
              write.mutate(
                { enabled: true },
                {
                  onError: (failure) =>
                    setError(
                      rewardsFailure(
                        failure,
                        "Turning games on",
                        "this family’s games",
                      ),
                    ),
                },
              );
            }}
          >
            Turn on games
          </Button>
        )}
        <Link
          to="/$"
          params={{ _splat: familyGames(family) }}
          className={buttonClass(enabled ? "secondary" : "quiet")}
          data-family-games-link=""
        >
          {enabled ? "Choose games and limits" : "See the games"}
        </Link>
      </div>
      <Toast message={error} onDismiss={() => setError("")} />
    </section>
  );
}
