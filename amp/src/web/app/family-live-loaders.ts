import type { AuthSession } from "../auth";
import { meOptions, queryClient } from "../lib/query";
import { classYearOptions, preload } from "../features/school/core-api";
import { childProgressOptions, familyOptions } from "../features/family/api";
import { sessionReport } from "./class-live-loaders";
import { ownClassOf } from "../features/spaces/resolve";
import { logAhead } from "../lib/ahead";
import { ownRewardsAhead } from "./own-rewards-ahead";
import { rewardsAhead } from "./settings-rewards";

const orNull =
  (what: string) =>
  (error: unknown): null => {
    logAhead(`${what} didn’t load ahead`, error);
    return null;
  };

/**
 * A family's practice sessions, with the Today that shows them: the class's
 * `can`, the live snapshot (a session already running paints with the
 * cockpit in place, its chunk loaded with it) and the first page of past
 * sessions, for a parent who may watch them. Nothing is asked of a family
 * that may not (a co-teacher, say), and a family with nothing running loads
 * none of the cockpit's code.
 */
export async function familySessions(session: AuthSession, familyId: string) {
  const [data, me] = await Promise.all([
    queryClient
      .ensureQueryData(familyOptions(session, familyId))
      .catch(orNull("The family")),
    queryClient
      .ensureQueryData(meOptions(session))
      .catch(orNull("Your account")),
  ]);
  const own = ownClassOf(me?.signedIn ? me : null, familyId, data);
  if (!own) return null;
  const [year, { liveOptions, sessionsOptions }] = await Promise.all([
    preload(classYearOptions(session, own.id)) as Promise<
      { can?: readonly string[] } | undefined
    >,
    import("../features/live/api"),
  ]);
  if (!year?.can?.includes("session.read")) return null;
  const place = { org: own.org, class: own.id };
  const [snapshot] = await Promise.all([
    preload(liveOptions(session, place)) as Promise<
      { session: unknown; signals: unknown[] } | undefined
    >,
    preload(sessionsOptions(session, place)),
  ]);
  // Running, or a child asking: the cockpit is there on first paint.
  if (snapshot && (snapshot.session || snapshot.signals.length > 0))
    await import("../features/family/cockpit-chunk").then(
      ({ loadFamilyCockpit }) => loadFamilyCockpit(),
    );
  return own;
}

/** Today's reads: the dashboard, and the family's sessions. */
export async function todayLoader(session: AuthSession, id: string) {
  const { familyDashboardOptions } =
    await import("../features/family/dashboard-api");
  const board = preload(familyDashboardOptions(session, id));
  await Promise.all([
    board,
    familySessions(session, id),
    familyGames(session, id, board),
    firstWorkbook(session, id),
  ]);
}

/** Whether an only child has a workbook yet: until they do, Today offers
 * their first one in their block, over the links and the games. Read with the
 * page, so the offer never arrives late and pushes them down. */
async function firstWorkbook(session: AuthSession, id: string) {
  const data = await queryClient
    .ensureQueryData(familyOptions(session, id))
    .catch(orNull("The family"));
  const only = data?.children.length === 1 ? data.children[0] : undefined;
  if (
    !only?.week.lastPracticed ||
    !only.capabilities.createWorkbook ||
    !only.capabilities.readWorkbooks
  )
    return;
  const { workbookHistoryOptions } = await import("../features/workbooks/api");
  await preload(workbookHistoryOptions(session, only.id));
}

/** A child's page: its record (levels, and whether there is anything to
 * report yet), its workbooks and its report card's term arrive with it, once
 * the family's own projection says this reader may read them. */
export async function childLoader(
  session: AuthSession,
  id: string,
  learner: string,
) {
  const data = await queryClient
    .ensureQueryData(familyOptions(session, id))
    .catch(orNull("The family"));
  const child = data?.children.find((entry) => entry.id === learner);
  if (!child) return;
  // What AMP is working on with them, and what it has checked: the same
  // read as Today's, there already when the page opens from it.
  const board = child.capabilities.readProgress
    ? import("../features/family/dashboard-api").then((m) =>
        preload(m.familyDashboardOptions(session, id)),
      )
    : undefined;
  // Its workbooks and report card arrive with it too, so no part
  // lands late and pushes the page down.
  const me = child.capabilities.readGrades
    ? await queryClient
        .ensureQueryData(meOptions(session))
        .catch(orNull("Your account"))
    : null;
  const own = ownClassOf(me?.signedIn ? me : null, id, data);
  const [{ workbookHistoryOptions }, { gradebookOptions }] = await Promise.all([
    import("../features/workbooks/api"),
    import("../features/school/classes/teacher-api"),
  ]);
  await Promise.all([
    child.capabilities.readProgress
      ? preload(childProgressOptions(session, id, learner))
      : null,
    child.capabilities.readWorkbooks
      ? preload(workbookHistoryOptions(session, learner))
      : null,
    own
      ? preload(
          gradebookOptions(session, { org: own.org, class: own.id }, undefined),
        )
      : null,
    board,
    board && familyGames(session, id, board),
  ]);
}

/** Today's games, so their lines paint with the children: asked only where
 * the family's class says they are open to it (settings-rewards.ts), and the
 * week's figures only where they are on. */
export async function familyGames(
  session: AuthSession,
  id: string,
  dashboard: Promise<unknown>,
) {
  const [data, me] = await Promise.all([
    queryClient
      .ensureQueryData(familyOptions(session, id))
      .catch(orNull("The family")),
    queryClient
      .ensureQueryData(meOptions(session))
      .catch(orNull("Your account")),
  ]);
  const own = ownClassOf(me?.signedIn ? me : null, id, data);
  if (!own) return;
  const { experienceOptions } =
    await import("../features/school/classroom/api");
  const experience = (await preload(
    experienceOptions(session, { kind: "class", id: own.id }),
  )) as { rewards?: unknown } | undefined;
  if (experience?.rewards !== true) return;
  const { rewardClassOptions, rewardGamesOptions, rewardReportOptions } =
    await import("../features/rewards/api");
  const [rewards, board, shelf] = (await Promise.all([
    preload(rewardClassOptions(session, own.id)),
    dashboard,
    preload(rewardGamesOptions(session, own.id)),
  ])) as [
    { available: boolean; settings?: { enabled: boolean } } | undefined,
    { week: { from: string; to: string } } | undefined,
    { games?: { on: boolean; image: string }[] } | undefined,
  ];
  // The pictures Today shows start now, not once it has drawn.
  for (const game of (shelf?.games ?? []).filter(({ on }) => on).slice(0, 4))
    new Image().src = game.image;
  if (rewards?.available && rewards.settings?.enabled && board)
    await preload(rewardReportOptions(session, own.id, board.week));
}

/** A session's report, with the dashboard's per-child settings. */
export async function reportLoader(input: {
  context: unknown;
  params: unknown;
}) {
  const { session } = input.context as { session: AuthSession };
  const { family: id, session: sessionId } = input.params as {
    family: string;
    session: string;
  };
  const [own] = await Promise.all([
    familySessions(session, id),
    todayLoader(session, id).catch(orNull("The family's dashboard")),
  ]);
  if (own)
    await sessionReport(session, { org: own.org, class: own.id }, sessionId);
}

/** The other settings hub, every other adult's `/account`: your own rewards,
 * so the page paints with their section in its place. */
export const accountLoader = () => ownRewardsAhead();

/** Settings paints whole: the school year, the family code, the practice
 * defaults and the second parent are read before the screen shows. */
export async function settingsLoader(session: AuthSession, id: string) {
  const [data, me] = await Promise.all([
    queryClient
      .ensureQueryData(familyOptions(session, id))
      .catch(orNull("The family")),
    queryClient
      .ensureQueryData(meOptions(session))
      .catch(orNull("Your account")),
  ]);
  const own = ownClassOf(me?.signedIn ? me : null, id, data);
  if (!own) return;
  const [
    { orgOptions, calendarOptions, classesOptions },
    { presenceOptions },
    { experienceOptions },
    { secondParentOptions },
  ] = await Promise.all([
    import("../features/school/api"),
    import("../features/school/classes/api"),
    import("../features/school/classroom/api"),
    import("../features/second-parent/api"),
  ]);
  const org = await queryClient
    .ensureQueryData(orgOptions(session, own.org))
    .catch(orNull("The family"));
  // Every section's data, so the page paints whole (no section arrives
  // late and pushes the next down): the school year, the devices, the
  // second parent.
  await Promise.all([
    org?.can?.includes("calendar.read")
      ? preload(calendarOptions(session, own.org))
      : null,
    org?.can?.includes("calendar.read")
      ? preload(classesOptions(session, own.org))
      : null,
    preload(presenceOptions(session, { org: own.org, class: own.id })),
    // The class's experience, which says whether rewards are open to the
    // family: only then do Settings → Rewards' code and controls load.
    rewardsAhead(
      session,
      own.id,
      preload(experienceOptions(session, { kind: "class", id: own.id })),
    ),
    ownRewardsAhead(session),
    data?.capabilities.manageSecondParent
      ? preload(secondParentOptions(session))
      : null,
  ]);
}
