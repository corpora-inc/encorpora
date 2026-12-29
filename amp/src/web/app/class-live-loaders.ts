import type { AuthSession } from "../auth";
import { meOptions, queryClient } from "../lib/query";
import { approvalsOptions } from "../features/family-approval/api";
import { secondParentOptions } from "../features/second-parent/api";
import { classYearOptions, preload } from "../features/school/core-api";
import { logAhead } from "../lib/ahead";
import { rewardsAhead } from "./settings-rewards";

type Place = { org: string; class: string };
const watches = async (session: AuthSession, place: Place) =>
  (
    (await preload(classYearOptions(session, place.class))) as
      { can?: readonly string[] } | undefined
  )?.can?.includes("session.read");

/** A class's live snapshot, for someone who may watch its sessions. */
export async function classLive(session: AuthSession, place: Place) {
  const [watching, { liveOptions }] = await Promise.all([
    watches(session, place),
    import("../features/live/api"),
  ]);
  if (watching) await preload(liveOptions(session, place));
}

/** Today paints the feed, week and live session together. Only a family's
 * own class needs the children from other families before its first paint. */
export async function classToday(session: AuthSession, place: Place) {
  const me = await queryClient
    .ensureQueryData(meOptions(session))
    .catch((error: unknown) =>
      logAhead("The account didn’t load ahead", error),
    );
  await Promise.all([
    me?.signedIn &&
      me.familyClass?.classId === place.class &&
      Promise.all([
        preload(approvalsOptions(session)),
        preload(secondParentOptions(session)),
      ]),
    import("../features/school/classes/teacher-api").then(({ todayOptions }) =>
      preload(todayOptions(session, place)),
    ),
    classLive(session, place),
    // Whether the class's games are on: Today offers them while they aren't.
    // Never a request where they aren't open to the class (rewardsAhead).
    import("../features/school/classroom/api").then(({ experienceOptions }) =>
      rewardsAhead(
        session,
        place.class,
        preload(experienceOptions(session, { kind: "class", id: place.class })),
      ),
    ),
  ]);
}

/** The class's sessions, at the Time report's foot. */
export async function classSessions(session: AuthSession, place: Place) {
  const [watching, { sessionsOptions }] = await Promise.all([
    watches(session, place),
    import("../features/live/api"),
  ]);
  if (watching) await preload(sessionsOptions(session, place));
}

/** One session's stored report: a session still running answers 409, which
 * the screen shows as the way back to the live view. */
export async function sessionReport(
  session: AuthSession,
  place: Place,
  id: string,
) {
  const { sessionReportOptions } = await import("../features/live/api");
  await queryClient
    .ensureQueryData(sessionReportOptions(session, place, id))
    .catch((error: unknown) =>
      logAhead("The session's report didn’t load ahead", error),
    );
}
