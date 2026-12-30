import {
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import {
  rewardClassResource,
  rewardGameResource,
  rewardGamesResource,
  rewardReportResource,
  WITH_SCHOOL,
  type RewardClass,
  type RewardGames,
} from "../../../rewards/class-contracts";
import {
  rewardSettingsSchema,
  type RewardSettings,
} from "../../../rewards/settings";
import type { AuthSession } from "../../auth";
import { AppError } from "../../lib/AppError";
import { request } from "../../lib/api";
import { logAhead } from "../../lib/ahead";
import { qk } from "../../lib/keys";
import { queryClient } from "../../lib/query-client";
import { loadRewardsSections } from "./sections-slot";

/*
 * A class's rewards (docs/rewards.md), for its teacher and, a family being a
 * class, its parent: one cache entry per class under the account's school
 * reads, so a change shows on every screen that reads it at once. An account
 * learning for itself has no class: its own rewards are read and written the
 * same way, under `OWN_REWARDS` in a class id's place.
 */

/** In place of a class id: the account's own rewards ("Your own rewards"). */
export const OWN_REWARDS = "me";

type Session = AuthSession | null;
const classKey = (session: Session, classId: string, ...rest: unknown[]) =>
  qk.account(session?.accountId ?? null, "school", "rewards", classId, ...rest);
const path = (classId: string) =>
  classId === OWN_REWARDS
    ? "/me/rewards"
    : `/school/classes/${classId}/rewards`;

/** The controls, or `{available: false}` where rewards aren't open. */
export const rewardClassOptions = (session: Session, classId: string) =>
  queryOptions({
    queryKey: classKey(session, classId, "settings"),
    enabled: !!session && !!classId,
    queryFn: ({ signal }) =>
      request(
        classId === OWN_REWARDS
          ? path(classId)
          : `${path(classId)}?${WITH_SCHOOL}=1`,
        rewardClassResource,
        { token: session?.token, signal },
      ),
  });

/** The arcade's games and what this class chose about each: a read of its
 * own, beside the controls. */
export const rewardGamesOptions = (session: Session, classId: string) =>
  queryOptions({
    queryKey: classKey(session, classId, "games"),
    enabled: !!session && !!classId,
    queryFn: ({ signal }) =>
      request(`${path(classId)}/games`, rewardGamesResource, {
        token: session?.token,
        signal,
      }),
  });

/** One game's files, to try it (GameTry.tsx). */
export const rewardGameOptions = (
  session: Session,
  classId: string,
  gameId: string,
) =>
  queryOptions({
    queryKey: classKey(session, classId, "games", gameId),
    queryFn: ({ signal }) =>
      request(`${path(classId)}/games/${gameId}`, rewardGameResource, {
        token: session?.token,
        signal,
      }),
  });

/** Per student over a range of their own days. */
export const rewardReportOptions = (
  session: Session,
  classId: string,
  range: { from: string; to: string },
) =>
  queryOptions({
    queryKey: classKey(session, classId, "report", range.from, range.to),
    enabled: !!session && !!classId,
    queryFn: ({ signal }) =>
      request(
        `${path(classId)}/students?${new URLSearchParams(range)}`,
        rewardReportResource,
        { token: session?.token, signal },
      ),
  });

/** What a failed change means, and what to do about it. `whose`: the rewards
 * it was to, in their adult's words (RewardsControls, `rewardWords`). */
export function rewardsFailure(
  error: unknown,
  doing: string,
  whose = "this class’s rewards",
): string {
  if (error instanceof AppError) {
    if (error.code === "setting_locked")
      return `${doing} didn’t save: your school just locked this.`;
    if (error.code === "market_days_required")
      return "Choose at least one day for the market, or let it open any time.";
    if (error.code === "not_found")
      return `${doing} didn’t save: ${whose} aren’t open to your account. Reload the page.`;
    if (error.kind === "network")
      return `${doing} didn’t save. Check your connection and try again.`;
  }
  return `${doing} didn’t save. Try again in a moment.`;
}

/** Everything a class's rewards show reads again: the controls and every
 * period of the report. Your own are practiced and spent in this same tab, so
 * what practice and the market read before the change is read afresh too: the
 * next problem has the badge, or has none, from its first frame. */
const refresh = (client: QueryClient, session: Session, classId: string) => {
  if (session && classId === OWN_REWARDS)
    for (const queryKey of [
      qk.practiceSettingsOf(session.accountId),
      qk.account(session.accountId, "rewards"),
    ]) {
      client.removeQueries({ queryKey, type: "inactive" });
      void client.invalidateQueries({ queryKey });
    }
  return client.invalidateQueries({ queryKey: classKey(session, classId) });
};

/** A change of the class's controls: on screen at once, back to what the
 * server has if refused. Only the named fields are sent. `enabled: null`
 * gives up the class's own choice of the switch: it follows its school's. */
export type RewardSettingsChange = Omit<Partial<RewardSettings>, "enabled"> & {
  enabled?: boolean | null;
};
export function useRewardSettingsWrite(session: Session, classId: string) {
  const client = useQueryClient();
  const queryKey = rewardClassOptions(session, classId).queryKey;
  const mutationKey = classKey(session, classId, "write");
  return useMutation({
    mutationKey,
    mutationFn: (change: RewardSettingsChange) =>
      request(path(classId), z.object({ settings: rewardSettingsSchema }), {
        token: session?.token,
        body: change,
      }),
    onMutate: async (change) => {
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData(queryKey);
      if (before?.available) {
        const next: RewardClass = {
          ...before,
          ...(before.school && change.enabled !== undefined
            ? { school: { ...before.school, own: change.enabled !== null } }
            : {}),
          // A dial change names only its own dials; the rest stay.
          settings: {
            ...before.settings,
            ...change,
            enabled:
              change.enabled === null
                ? (before.school?.on ?? before.settings.enabled)
                : (change.enabled ?? before.settings.enabled),
            dials: { ...before.settings.dials, ...change.dials },
          },
        };
        client.setQueryData(queryKey, next);
      }
      return { before };
    },
    onError: (error, _change, context) => {
      console.error("A rewards setting didn't save", error);
      // Only the last change in flight puts back what was there.
      if (context?.before && client.isMutating({ mutationKey }) <= 1)
        client.setQueryData(queryKey, context.before);
    },
    onSettled: () => {
      if (client.isMutating({ mutationKey }) <= 1)
        void refresh(client, session, classId);
    },
  });
}

/** One student left off rewards, or brought back. */
export function useRewardLeaveOff(session: Session, classId: string) {
  const client = useQueryClient();
  const queryKey = rewardClassOptions(session, classId).queryKey;
  const mutationKey = classKey(session, classId, "leave-off");
  return useMutation({
    mutationKey,
    mutationFn: ({ id, leftOff }: { id: string; leftOff: boolean }) =>
      request(
        `${path(classId)}/students/${id}`,
        z.object({ id: z.string(), leftOff: z.boolean() }),
        { token: session?.token, body: { leftOff } },
      ),
    onMutate: async ({ id, leftOff }) => {
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData(queryKey);
      if (before?.available) {
        const next: RewardClass = {
          ...before,
          students: before.students.map((student) =>
            student.id === id ? { ...student, leftOff } : student,
          ),
        };
        client.setQueryData(queryKey, next);
      }
      return { before };
    },
    onError: (error, _change, context) => {
      console.error("Leaving a student off rewards didn't save", error);
      if (context?.before && client.isMutating({ mutationKey }) <= 1)
        client.setQueryData(queryKey, context.before);
    },
    onSettled: () => {
      if (client.isMutating({ mutationKey }) <= 1)
        void refresh(client, session, classId);
    },
  });
}

/** A game turned on or off for the class, or one student (`student`) left
 * off it or brought back: on screen at once, back to what the server has if
 * refused. */
export type RewardGameChange =
  | { game: string; on: boolean }
  | { game: string; student: string; leftOff: boolean };
export function useRewardGameWrite(
  session: Session,
  classId: string,
  /** Told of every change refused: a callback given to `mutate` is dropped
   * when another change follows it. */
  onFailure: (error: unknown) => void,
) {
  const client = useQueryClient();
  const { queryKey } = rewardGamesOptions(session, classId);
  const mutationKey = classKey(session, classId, "game");
  return useMutation({
    mutationKey,
    // One at a time, in the order tapped: a quick off and on again ends on.
    scope: { id: mutationKey.join("/") },
    mutationFn: (change: RewardGameChange) =>
      request(
        `${path(classId)}/games/${change.game}${"student" in change ? `/students/${change.student}` : ""}`,
        z.object({ id: z.string() }),
        {
          token: session?.token,
          body:
            "student" in change
              ? { leftOff: change.leftOff }
              : { on: change.on },
        },
      ),
    onMutate: async (change) => {
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData(queryKey);
      if (before) {
        const next: RewardGames = {
          games: before.games.map((game) =>
            game.id !== change.game
              ? game
              : "student" in change
                ? {
                    ...game,
                    leftOff: [
                      ...game.leftOff.filter((id) => id !== change.student),
                      ...(change.leftOff ? [change.student] : []),
                    ],
                  }
                : { ...game, on: change.on },
          ),
        };
        client.setQueryData(queryKey, next);
      }
      return { before };
    },
    onError: (error, _change, context) => {
      console.error("A choice of games didn't save", error);
      onFailure(error);
      if (context?.before && client.isMutating({ mutationKey }) <= 1)
        client.setQueryData(queryKey, context.before);
    },
    onSettled: () => {
      if (client.isMutating({ mutationKey }) <= 1)
        void client.invalidateQueries({ queryKey, exact: true });
    },
  });
}

/** A Settings screen's rewards, before it paints: the class's controls and,
 * only where rewards are open to it, its choice of games and Settings →
 * Rewards' code (sections-slot.ts). A failure is logged; the page paints without them. */
export async function loadRewardClass(session: AuthSession, classId: string) {
  const rewards = (await queryClient
    .ensureQueryData(rewardClassOptions(session, classId))
    .catch((error: unknown) =>
      logAhead("This class’s rewards didn’t load ahead", error),
    )) as RewardClass | undefined;
  if (!rewards?.available) return;
  await Promise.all([
    loadRewardsSections(),
    queryClient
      .ensureQueryData(rewardGamesOptions(session, classId))
      .catch((error: unknown) =>
        logAhead("The arcade’s games didn’t load ahead", error),
      ),
  ]);
}
