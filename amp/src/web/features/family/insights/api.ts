import { queryOptions } from "@tanstack/react-query";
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

const path = (family: string) =>
  `/families/${encodeURIComponent(family)}/insights`;

/** How many questions are left to this account. */
export const insightStatusOptions = (session: AuthSession, family: string) =>
  queryOptions({
    queryKey: key(session, family, "insights"),
    enabled: adult(session) && !!family,
    queryFn: ({ signal }) =>
      request(path(family), insightStatusSchema, {
        token: session.token,
        signal,
      }),
  });

/** Before the screen shows: how many questions are left. */
export async function loadInsights(session: AuthSession, family: string) {
  try {
    const { capabilities } = await queryClient.ensureQueryData(
      familyOptions(session, family),
    );
    if (capabilities.askInsights)
      await queryClient.ensureQueryData(insightStatusOptions(session, family));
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
  /** By account and family. In this tab's memory only: AMP stores none of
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
export const threadId = (session: AuthSession, family: string) =>
  `${session.accountId}:${family}`;

/** Asks, and keeps the answer whether or not the screen is still open. */
export async function askInsight(
  session: AuthSession,
  family: string,
  question: string,
) {
  const id = threadId(session, family);
  const { threads, set } = useInsightThreads.getState();
  const before = threads[id] ?? [];
  // A question tried again takes its own place.
  const kept = before.at(-1)?.state === "failed" ? before.slice(0, -1) : before;
  set(id, () => [...kept, { question, state: "waiting", answer: null }]);
  const settle = (exchange: InsightExchange) =>
    set(id, (now) => [...now.slice(0, -1), exchange]);
  try {
    const answer = await request(path(family), insightAnswerSchema, {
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
    queryClient.setQueryData(insightStatusOptions(session, family).queryKey, {
      left: answer.left,
      none: answer.none,
    });
  } catch (failure) {
    console.error("The question wasn’t answered", failure);
    settle({ question, state: "failed", answer: null });
  }
}
