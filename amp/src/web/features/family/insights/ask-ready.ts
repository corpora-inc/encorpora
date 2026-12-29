import { MAX_INSIGHT_TURNS } from "../../../../ai/insights/contracts";
import type { AuthSession } from "../../../auth";
import { queryClient } from "../../../lib/query";
import {
  askInsight,
  familyInsights,
  insightStatusOptions,
  loadInsights,
  useInsightThreads,
  type Prepared,
} from "./api";

/** Sends a ready question, where one can be asked now. Where none can (none
 * left, an answer still coming), Ask AMP says so when it opens. */
export async function askReady(
  session: AuthSession,
  family: string,
  question: Prepared,
) {
  await loadInsights(session, family);
  const place = familyInsights(session, family);
  const status = queryClient.getQueryData(
    insightStatusOptions(session, place).queryKey,
  );
  const thread = useInsightThreads.getState().threads[place.id] ?? [];
  if (!status || status.none || thread.length >= MAX_INSIGHT_TURNS) return;
  if (thread.at(-1)?.state === "waiting") return;
  void askInsight(session, place, question);
}
