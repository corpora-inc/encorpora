import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { meOptions } from "../../lib/query";
import { useSession } from "../../lib/session";
import { buttonClass } from "../../ui/Button";
import {
  OWN_REWARDS,
  rewardClassOptions,
  rewardGamesOptions,
} from "../rewards/api";
import { GamesShelf } from "../rewards/GamesShelf";
import { gamesTold, stillSaying } from "../rewards/told";

/** Your own games, once: they start on, and the first visit after says so
 * (rewards/told.ts). From then on they are in practice, and their controls
 * in your settings. The page's loader reads both ahead
 * (app/own-rewards-ahead.ts), so nothing below moves. */
export function OwnGamesNews() {
  const session = useSession();
  const [told] = useState(
    () => gamesTold(session.accountId) && !stillSaying(session.accountId),
  );
  const me = useQuery(meOptions(session)).data;
  const practice = me?.signedIn ? me.adultPractice : undefined;
  const id = !told && practice?.learner && practice.rewards ? OWN_REWARDS : "";
  const rewards = useQuery(rewardClassOptions(session, id)).data;
  const games = useQuery(rewardGamesOptions(session, id)).data?.games.filter(
    (game) => game.on,
  );
  // Turned on or off by them already: nothing to tell.
  const [offered] = useState(
    () => !!rewards?.available && rewards.settings.enabled,
  );
  if (!id || !offered || !rewards?.available || !games?.length) return null;
  return (
    <GamesShelf
      classId={OWN_REWARDS}
      enabled={rewards.settings.enabled}
      games={games}
      whose="your games"
      lead
      link={(words) => (
        <Link
          to="/account"
          hash="own-rewards"
          className={buttonClass("secondary")}
        >
          {words}
        </Link>
      )}
    />
  );
}
