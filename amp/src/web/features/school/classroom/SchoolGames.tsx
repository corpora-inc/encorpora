import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Toast } from "../../../ui/Toast";
import { useStaffSession } from "../classes/api";
import { experienceOptions, say, useExperienceWrite } from "./api";
import { SettingRow } from "./ExperienceSettings";

/** How many classes stand apart from the school's own choice. */
const apart = (count: number, word: string) =>
  count === 1
    ? `1 class has them ${word}.`
    : `${count.toLocaleString("en-US")} classes have them ${word}.`;

/**
 * Games for a whole school or district: its own setting, which every class
 * follows until its teacher chooses, one added later too. A lock holds every
 * class to it. Nothing where games aren't open to this place.
 */
export function SchoolGames({ orgId }: { orgId: string }) {
  const session = useStaffSession();
  const scope = { kind: "org", id: orgId } as const;
  const experience = useQuery(experienceOptions(session, scope)).data;
  const write = useExperienceWrite(session, scope);
  const [error, setError] = useState("");
  const games = experience?.games;
  if (!experience || !games) return null;
  const send = (body: Parameters<typeof write.mutate>[0]) =>
    write.mutate(body, {
      onError: (failure) => setError(say(failure, "That change didn’t save.")),
    });
  const differ =
    games.value === "on"
      ? { count: games.classes.off, word: "off" }
      : { count: games.classes.on, word: "on" };
  // The count is of the value the server has: while a change is on its way,
  // the last one would say the wrong thing.
  const line = `${
    differ.count && !write.isPending
      ? apart(differ.count, differ.word)
      : "Practice earns the time to play."
  } Teachers set the limits.`;
  return (
    <>
      <SettingRow
        row={{
          key: "games",
          title: "Games in every class",
          options: [
            { value: "on", label: "On" },
            { value: "off", label: "Off" },
          ],
          describe: { on: line, off: line },
        }}
        setting={games}
        lockable={experience.canLock}
        experience={experience}
        disabled={false}
        onValue={(value) => send({ values: { games: value } })}
        onFollow={() => send({ values: { games: null } })}
        onLock={(locked) =>
          send({
            locks: { games: locked },
            // A lock holds this place's own choice, whatever it's showing.
            ...(locked && !games.own ? { values: { games: games.value } } : {}),
          })
        }
      />
      <Toast message={error} onDismiss={() => setError("")} />
    </>
  );
}
