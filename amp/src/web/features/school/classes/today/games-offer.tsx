import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useSession } from "../../../../lib/session";
import { reportError } from "../../../../lib/report-error";
import { Button, buttonClass } from "../../../../ui/Button";
import {
  rewardClassOptions,
  useRewardSettingsWrite,
} from "../../../rewards/api";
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
 * the teacher turns them on, here in one tap, or ticks the offer off for good.
 * Turned on, the row stays where it is for this visit, its button now the way
 * to choose the games, so nothing under the hand moves. The class's
 * setting is read with the page (`classToday`, app/class-live-loaders.ts),
 * and only where games are open to it, so nothing arrives late.
 */
export function useClassGames(place: { org: string; class: string }): {
  on: boolean;
  offer: FeedEntry | null;
  dismiss: () => void;
  /** What went wrong turning them on, for the screen's one toast. */
  error: string;
  clearError: () => void;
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
  const write = useRewardSettingsWrite(session, place.class);
  const [turnedOn, setTurnedOn] = useState(false);
  const [error, setError] = useState("");
  const turnOn = () => {
    setTurnedOn(true);
    write.mutate(
      { enabled: true },
      {
        onError: (failure) => {
          setTurnedOn(false);
          setError(
            reportError(failure, {
              doing: "turn on the class's games",
              fallback: "Games didn’t turn on. Try again.",
            }),
          );
        },
      },
    );
  };
  return {
    on: !!rewards?.settings.enabled,
    offer:
      rewards &&
      (!rewards.settings.enabled || turnedOn) &&
      rewards.canEdit &&
      // Held off by the school: not the teacher's to turn on.
      !rewards.school?.locked &&
      !away
        ? {
            id: "games",
            title: turnedOn
              ? "Games are on for the class"
              : "Turn on games for the class?",
            detail:
              "Practice earns the time to play. Settings has the games, the days and a daily limit.",
            mark: "dismiss",
            actions: !turnedOn ? (
              <Button variant="secondary" onClick={turnOn}>
                Turn on games
              </Button>
            ) : (
              <Link
                to="/school/$org/classes/$class/settings"
                params={place}
                className={buttonClass("secondary")}
              >
                Choose games
              </Link>
            ),
          }
        : null,
    error,
    clearError: () => setError(""),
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
