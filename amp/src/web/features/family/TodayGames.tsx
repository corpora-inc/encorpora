import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type {
  RewardClassOpen,
  RewardGame,
  RewardReport,
} from "../../../rewards/class-contracts";
import { useSession } from "../../lib/session";
import { Button, buttonClass } from "../../ui/Button";
import {
  rewardClassOptions,
  rewardGamesOptions,
  rewardReportOptions,
} from "../rewards/api";
import { GamesShelf } from "../rewards/GamesShelf";
import { useGamesNews } from "../rewards/told";
import { savedWords } from "../market/units";
import { playing } from "../school/classes/today/use-hand-over";
import { experienceOptions } from "../school/classroom/api";
import type { FamilyChild } from "./api";
import { familyHref } from "./redirects";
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

const whole = (seconds: number) => `${Math.floor(seconds / 60)} min`;

/** The most play in a day, as the first notice says it: the family's choice,
 * else their policy's. 0 and none are both no limit (RewardsControls.tsx). */
export const dayLimitOf = ({ settings, dialDefaults }: RewardClassOpen) => {
  const chosen = settings.dials["limit.dailySeconds"];
  const seconds =
    chosen !== undefined ? chosen : dialDefaults["limit.dailySeconds"];
  return typeof seconds === "number" && seconds >= 60
    ? `At most ${whole(seconds)} a day`
    : "No daily limit";
};

/** What the bank must hold before they can play: the family's choice, else
 * their policy's. */
const entryOf = ({ settings, dialDefaults }: RewardClassOpen) =>
  Number(
    settings.dials["bank.entrySeconds"] ??
      dialDefaults["bank.entrySeconds"] ??
      0,
  );

/** One child's games, under their row: what they have to play now, what they
 * played this week, and, with time to play, Play: this device in their hands,
 * already in their games. Nothing while games are off, or before the read.
 * `first`: a new family, whose own notice waits under everything, is told here
 * instead, under the child it opened to see: that games are on, the most play
 * in a day and the way to set it (rewards/told.ts, once an account). */
export function ChildGames({
  state,
  child,
  classId,
  family,
  starting,
  onPlay,
  first = false,
}: {
  state: FamilyGamesState | null;
  child: FamilyChild;
  classId: string | undefined;
  family: string;
  /** The hand-over on its way from this screen (`useHandOver`). */
  starting: string | null;
  onPlay: (learnerId: string) => void;
  /** Say here, this once, that games are on. */
  first?: boolean;
}) {
  const { news, seen } = useGamesNews(useSession(), classId ?? "");
  const person = child.classes.find((entry) => entry.id === classId)?.personId;
  const row = state?.report?.students.find(
    (entry) => entry.personId === person,
  );
  const on = !!state?.rewards.settings.enabled;
  // Turned off on this visit, the line stays and says so: nothing under it
  // moves while they decide.
  const [shown, setShown] = useState(false);
  if (on && row && !shown) setShown(true);
  if (!state || !shown || (on && !row)) return null;
  const entry = entryOf(state.rewards);
  const ready =
    on &&
    !!row &&
    !row.leftOff &&
    row.balanceSeconds >= entry &&
    // A minute at least: less is said as 0.
    row.balanceSeconds >= 60;
  const mine = starting === playing(child.id);
  const told = first && news;
  const line = (
    <Link
      ref={told ? seen : undefined}
      to="/$"
      params={{ _splat: familyGames(family) }}
      className={styles.line}
      aria-label={`${child.name}’s games`}
      data-child-games={child.id}
      data-games-told={told ? "" : undefined}
    >
      <span className={styles.label}>Games</span>
      {!on || !row || row.leftOff ? (
        <span>Off</span>
      ) : (
        <span>
          {told && "On. "}
          {ready
            ? `${whole(row.balanceSeconds)} to play`
            : `${savedWords(row.balanceSeconds, entry)} earned`}
          {row.gameMinutes >= 1 &&
            ` · played ${Math.round(row.gameMinutes)} min this week`}
          {told && (
            <span className={styles.limit}>
              {dayLimitOf(state.rewards)}. <u>Set limits</u>
            </span>
          )}
        </span>
      )}
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path d="m4.5 2.5 3.5 3.5-3.5 3.5" />
      </svg>
    </Link>
  );
  if (!ready || !child.capabilities.practiceHere || !child.access.canPractice)
    return line;
  return (
    <div className={styles.play}>
      {line}
      <Button
        variant="secondary"
        aria-label={`Play games with ${child.name}`}
        aria-busy={mine || undefined}
        disabled={starting !== null && !mine}
        data-play-here={child.id}
        onClick={() => onPlay(child.id)}
      >
        Play
      </Button>
    </div>
  );
}

/** The games themselves, once on Today (`GamesShelf`). */
export function FamilyGames({
  state,
  classId,
  family,
  lead,
}: {
  state: FamilyGamesState | null;
  classId: string | undefined;
  family: string;
  /** The first time, before the children. */
  lead: boolean;
}) {
  if (!state || !classId) return null;
  const { rewards } = state;
  const { enabled } = rewards.settings;
  const games = state.games.filter((game) => game.on);
  if (!games.length || (!enabled && !rewards.canEdit)) return null;
  return (
    <GamesShelf
      classId={classId}
      enabled={enabled}
      canEdit={rewards.canEdit}
      games={games}
      whose="this family’s games"
      lead={lead}
      limit={dayLimitOf(rewards)}
      link={(words) => (
        <Link
          to="/$"
          params={{ _splat: familyGames(family) }}
          className={buttonClass("secondary")}
          data-family-games-link=""
        >
          {words}
        </Link>
      )}
    />
  );
}
