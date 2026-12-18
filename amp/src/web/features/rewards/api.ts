import {
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import {
  rewardClassResource,
  rewardReportResource,
  type RewardClass,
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
 * reads, so a change shows on every screen that reads it at once.
 */

type Session = AuthSession | null;
const classKey = (session: Session, classId: string, ...rest: unknown[]) =>
  qk.account(session?.accountId ?? null, "school", "rewards", classId, ...rest);
const path = (classId: string) => `/school/classes/${classId}/rewards`;

/** The controls, or `{available: false}` where rewards aren't open. */
export const rewardClassOptions = (session: Session, classId: string) =>
  queryOptions({
    queryKey: classKey(session, classId, "settings"),
    enabled: !!session && !!classId,
    queryFn: ({ signal }) =>
      request(path(classId), rewardClassResource, {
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

/** What a failed change means, and what to do about it. */
export function rewardsFailure(error: unknown, doing: string): string {
  if (error instanceof AppError) {
    if (error.code === "market_days_required")
      return "Choose at least one day for the market, or let it open any time.";
    if (error.code === "not_found")
      return `${doing} didn’t save: this class’s rewards aren’t open to your account. Reload the page.`;
    if (error.kind === "network")
      return `${doing} didn’t save. Check your connection and try again.`;
  }
  return `${doing} didn’t save. Try again in a moment.`;
}

/** Everything a class's rewards show reads again: the controls and every
 * period of the report. */
const refresh = (client: QueryClient, session: Session, classId: string) =>
  client.invalidateQueries({ queryKey: classKey(session, classId) });

/** A change of the class's controls: on screen at once, back to what the
 * server has if refused. Only the named fields are sent. */
export function useRewardSettingsWrite(session: Session, classId: string) {
  const client = useQueryClient();
  const queryKey = rewardClassOptions(session, classId).queryKey;
  const mutationKey = classKey(session, classId, "write");
  return useMutation({
    mutationKey,
    mutationFn: (change: Partial<RewardSettings>) =>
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
          // A dial change names only its own dials; the rest stay.
          settings: {
            ...before.settings,
            ...change,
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

/** A Settings screen's rewards, before it paints: the class's controls and,
 * only where rewards are open to it, Settings → Rewards' code
 * (sections-slot.ts). A failure is logged; the page paints without them. */
export async function loadRewardClass(session: AuthSession, classId: string) {
  const rewards = (await queryClient
    .ensureQueryData(rewardClassOptions(session, classId))
    .catch((error: unknown) =>
      logAhead("This class’s rewards didn’t load ahead", error),
    )) as RewardClass | undefined;
  if (rewards?.available) await loadRewardsSections();
}
