import { queryOptions, type QueryKey } from "@tanstack/react-query";
import { create } from "zustand";
import {
  insightAnswerSchema,
  insightStatusSchema,
  type InsightAnswer,
  type InsightAsk,
  type InsightPart,
} from "../../../../ai/insights/contracts";
import type { AuthSession } from "../../../auth";
import { request } from "../../../lib/api";
import { readAnswer } from "../../../lib/event-stream";
import { queryClient } from "../../../lib/query";
import { adult, familyOptions, key } from "../api";

/** Whose records a conversation is about: a family's, or a class's. */
export type InsightPlace = {
  /** Its thread in this tab, by account and place. */
  id: string;
  path: string;
  /** Where how many questions are left is kept. */
  status: QueryKey;
};
export const familyInsights = (
  session: AuthSession,
  family: string,
): InsightPlace => ({
  id: `${session.accountId}:${family}`,
  path: `/families/${encodeURIComponent(family)}/insights`,
  status: key(session, family, "insights"),
});

/** How many questions are left to this account. */
export const insightStatusOptions = (
  session: AuthSession,
  { path, status }: InsightPlace,
) =>
  queryOptions({
    queryKey: status,
    enabled: adult(session),
    queryFn: ({ signal }) =>
      request(path, insightStatusSchema, { token: session.token, signal }),
  });

/** Before the screen shows: how many questions are left. */
export async function loadInsights(session: AuthSession, family: string) {
  try {
    const { capabilities } = await queryClient.ensureQueryData(
      familyOptions(session, family),
    );
    if (capabilities.askInsights)
      await queryClient.ensureQueryData(
        insightStatusOptions(session, familyInsights(session, family)),
      );
  } catch (error) {
    // The screen asks again and shows what failed.
    console.error("Questions not loaded", error);
  }
}

export type InsightExchange = {
  question: string;
  state: "waiting" | "failed" | "done";
  answer: InsightAnswer | null;
  /** What has been written so far, while waiting. */
  part?: InsightPart;
};
type Store = {
  /** By `InsightPlace`. In this tab's memory only: AMP stores none of
   * it, and closing the tab ends it. */
  threads: Record<string, readonly InsightExchange[]>;
  set: (
    id: string,
    change: (before: readonly InsightExchange[]) => readonly InsightExchange[],
  ) => void;
};
export const useInsightThreads = create<Store>()((set) => ({
  threads: {},
  set: (id, change) =>
    set(({ threads }) => ({
      threads: { ...threads, [id]: change(threads[id] ?? []) },
    })),
}));

/** Whose page a parent came to Ask AMP from, so its first questions are about
 * that child; everyone, from anywhere else. */
export const useAskAbout = create<{
  child: string | null;
  set: (child: string | null) => void;
}>()((set) => ({ child: null, set: (child) => set({ child }) }));

/** Asks, and keeps the answer whether or not the screen is still open. */
export async function askInsight(
  session: AuthSession,
  place: InsightPlace,
  question: string,
) {
  const { id, path } = place;
  const { threads, set } = useInsightThreads.getState();
  const before = threads[id] ?? [];
  // A question tried again takes its own place.
  const kept = before.at(-1)?.state === "failed" ? before.slice(0, -1) : before;
  set(id, () => [...kept, { question, state: "waiting", answer: null }]);
  const settle = (exchange: InsightExchange) =>
    set(id, (now) => [...now.slice(0, -1), exchange]);
  try {
    const answer = await request(path, insightAnswerSchema, {
      token: session.token,
      headers: { Accept: "text/event-stream" },
      read: (response) =>
        readAnswer(response, (part: InsightPart) =>
          settle({ question, state: "waiting", answer: null, part }),
        ),
      body: {
        question,
        earlier: kept.flatMap((e) =>
          e.answer?.reply
            ? [
                {
                  question: e.question,
                  reply: e.answer.reply,
                  people: e.answer.people,
                },
              ]
            : [],
        ),
      } satisfies InsightAsk,
    });
    settle({ question, state: "done", answer });
    queryClient.setQueryData(insightStatusOptions(session, place).queryKey, {
      left: answer.left,
      none: answer.none,
    });
  } catch (failure) {
    console.error("The question wasn’t answered", failure);
    settle({ question, state: "failed", answer: null });
  }
}
