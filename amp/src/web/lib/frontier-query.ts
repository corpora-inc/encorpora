import { queryOptions } from "@tanstack/react-query";
import type { AuthSession } from "../auth";
import { frontierSchema } from "../features/pathways/model";
import { request } from "./api";
import { qk } from "./keys";

/** A learner's live level estimate (the frontier): what their levels page
 * draws (features/me/OwnRecordScreen.tsx) and the pause names
 * (features/continue/Recap.tsx). A leaf, so a shared widget can read it
 * without the learning view's composition. */
export const learnerFrontierOptions = (
  session: AuthSession,
  learnerId: string,
) =>
  queryOptions({
    queryKey: qk.account(session.accountId, "pathways-frontier", learnerId),
    queryFn: ({ signal }) =>
      request(
        `/learners/${encodeURIComponent(learnerId)}/frontier`,
        frontierSchema,
        { token: session.token, signal },
      ),
  });
