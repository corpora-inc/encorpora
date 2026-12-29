import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useSession } from "../../../../lib/session";
import { buttonClass } from "../../../../ui/Button";
import { rewardClassOptions } from "../../../rewards/api";
import type { FeedEntry } from "./Feed";

const read = (key: string) => {
  try {
    return localStorage.getItem(key) !== null;
  } catch (error) {
    console.warn("The games offer couldn’t be read on this device", error);
    return false;
  }
};

/**
 * A class's games on its Today. A school's class starts with them off and
 * its teacher decides, so while they are off Today offers them, last, until
 * the teacher turns them on or ticks the offer off for good. The class's
 * setting is read with the page (`classToday`, app/class-live-loaders.ts),
 * and only where games are open to it, so nothing arrives late.
 */
export function useClassGames(place: { org: string; class: string }): {
  on: boolean;
  offer: FeedEntry | null;
  dismiss: () => void;
} {
  const session = useSession();
  const key = `amp.school.games-offer.${place.class}`;
  const [put, setPut] = useState(() => ({ key, away: read(key) }));
  const away = put.key === key ? put.away : read(key);
  const data = useQuery({
    ...rewardClassOptions(session, place.class),
    enabled: false,
  }).data;
  const rewards = data?.available ? data : null;
  return {
    on: !!rewards?.settings.enabled,
    offer:
      rewards &&
      !rewards.settings.enabled &&
      rewards.canEdit &&
      // Held off by the school: not the teacher's to turn on.
      !rewards.school?.locked &&
      !away
        ? {
            id: "games",
            title: "Turn on games for the class?",
            detail:
              "Practice earns the time to play. You choose the games, the days and the most time in a day.",
            mark: "dismiss",
            actions: (
              <Link
                to="/school/$org/classes/$class/settings"
                params={place}
                className={buttonClass("secondary")}
              >
                Set up games
              </Link>
            ),
          }
        : null,
    dismiss: () => {
      setPut({ key, away: true });
      try {
        localStorage.setItem(key, "1");
      } catch (error) {
        console.warn("The games offer couldn’t be put away", error);
      }
    },
  };
}
