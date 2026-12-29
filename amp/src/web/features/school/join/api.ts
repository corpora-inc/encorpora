import { setFinishingSignIn } from "./finishing";
import { applyDeferredIdentity, deferIdentity } from "./deferred-identity";
import { familyPracticeState } from "../../../lib/family-practice-history";
import type { PracticeFilter } from "../../practice/curriculum-filter";
import { requestFetch } from "../../../lib/request-transport";
import { queryOptions } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import type { z } from "zod";
import {
  joinRosterResource,
  studentGrantResource,
  type SchoolPicture,
  type StudentGrant,
} from "../../../../schools/contracts";
import {
  forgotPictureResponse,
  raiseForgotPictureResponse,
} from "../../../../schools/live/contracts";
import { notifyDeviceSessionChanged } from "../../../auth";
import { AppError } from "../../../lib/AppError";
import { qk } from "../../../lib/keys";
import { meOptions, queryClient } from "../../../lib/query";
import { rememberStudentSession } from "../../../lib/student-device";
import { practiceParams } from "../../spaces/identity";
import { logAhead } from "../../../lib/ahead";
import type { HandOver } from "../../../lib/hand-over";
import { lookFirst } from "../../practice/look-ahead";
import { arcadePath } from "../../market/paths";

/** In a child's words: what happened, and what to do. */
const messages: Record<string, string> = {
  class_not_found: "That code didn’t work. Look at the board and try again.",
  class_locked:
    "Sign-in is paused for a few minutes. Ask your parent or teacher for help.",
  student_locked: "Ask your parent or teacher to reset your sign-in pictures.",
  wrong_pictures: "Try again",
  card_expired:
    "This card doesn’t work anymore. Ask your parent or teacher for a new one.",
  too_many_requests: "Too many tries right now. Wait a minute, then try again.",
  request_origin_invalid:
    "AMP can’t sign in from this address. Ask a grown-up for the link.",
};
const OFFLINE = "AMP can’t connect. Check the Wi-Fi, then try again.";
const UNAVAILABLE = "AMP isn’t answering right now. Try again in a minute.";
/** AMP answered and said no, for a reason this screen has no words for. */
const REFUSED = "AMP couldn’t open this. Ask a grown-up for help.";

/** What a failed answer means here: AMP answered, so only a 5xx (or a
 * garbled answer) is "isn't answering"; any other refusal says so. */
export const joinMessage = (status: number, code: string | null) =>
  (code && messages[code]) ?? (status >= 500 ? UNAVAILABLE : REFUSED);

export class JoinError extends AppError {
  constructor(
    message: string,
    retry: boolean,
    code: string | null,
    status: number | null,
    requestId: string | null,
    /** Seconds until this is worth trying again. */
    readonly retryAfter: number | null,
  ) {
    super(
      status === null
        ? "network"
        : status >= 500
          ? "unavailable"
          : "validation",
      message,
      retry,
      requestId,
      code,
      status,
    );
  }
}

/** Keep the child-specific error contract without sign-out recovery,
 * using the shared transport boundary for the request itself. */
async function post<T>(
  path: string,
  body: object | null,
  schema: z.ZodType<T>,
): Promise<T> {
  let response: Response;
  try {
    response = await requestFetch(`/api/v1/school/join/${path}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    const failure = new JoinError(OFFLINE, true, null, null, null, null);
    failure.log();
    throw failure;
  }
  const data = (await response.json().catch((error) => {
    // In the entry bundle: logs itself (no lib/report-error chunk).
    console.warn("A join answer wasn’t JSON", error);
    return null;
  })) as {
    error?: unknown;
    retryAfter?: unknown;
  } | null;
  const requestId = response.headers.get("x-request-id");
  if (!response.ok) {
    const code = typeof data?.error === "string" ? data.error : null;
    const failure = new JoinError(
      joinMessage(response.status, code),
      response.status >= 500 || response.status === 429,
      code,
      response.status,
      requestId,
      typeof data?.retryAfter === "number" ? data.retryAfter : null,
    );
    failure.log();
    throw failure;
  }
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  const failure = new JoinError(UNAVAILABLE, true, null, 200, requestId, null);
  failure.log();
  throw failure;
}

export const joinRosterOptions = (code: string) =>
  queryOptions({
    // A class's names read the same before any sign-in: under no account.
    queryKey: qk.account(null, "school", "join", code),
    queryFn: () => post("lookup", { code }, joinRosterResource),
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  });

export const signInWithPictures = (input: {
  code: string;
  personId: string;
  pictures: SchoolPicture[];
  set: boolean;
}) => post("picture", input, studentGrantResource);

/** "I forgot my pictures": asks the class's adult (`POST …/forgot-picture`). */
export const askForgotPicture = (input: { code: string; personId: string }) =>
  post("forgot-picture", input, raiseForgotPictureResponse);

/** The student remembered: takes the request back (`POST …/forgot-picture/withdraw`). */
export const withdrawForgotPicture = (input: {
  code: string;
  personId: string;
}) => post("forgot-picture/withdraw", input, forgotPictureResponse);

/** Where that request stands (`GET …/forgot-picture`): waiting, reset, or none. */
export const readForgotPicture = (input: { code: string; personId: string }) =>
  post(
    `forgot-picture?${new URLSearchParams(input)}`,
    null,
    forgotPictureResponse,
  );

export const signInWithCard = (token: string) =>
  post("card", { token }, studentGrantResource);

/** The app remounts for a new identity, including whichever sign-in screen is
 * up. A remounted screen checks this and keeps the wave going until practice
 * replaces it, rather than starting over. */
export { finishingSignIn } from "./finishing";

export type HandOverTo = "practice" | "games";

/** Straight to the first problem. A class sign-in replaces the pictures.
 * A parent handoff preserves the curriculum entry for browser Back; the
 * child hands the parent's account back by signing out. */
export function useFinishSignIn() {
  const navigate = useNavigate();
  return useCallback(
    async (
      grant: StudentGrant,
      /** The hand-over this finishes (lib/hand-over.ts `handingOver`); none
       * for a student's own sign-in. */
      handed: HandOver | null = null,
      returnTo?: string,
      filter?: PracticeFilter,
      learnerId?: string,
      /** The place's name, for its way back ("Back to Grade 5 Math"). */
      returnName?: string,
      /** Where a hand-over goes once the device is the child's: practice, or
       * straight into their games. It changes nothing before that. */
      to: HandOverTo = "practice",
    ) => {
      const session = { accountId: grant.accountId, token: grant.token };
      // What practice opens with, in hand first. The raised hand's code too,
      // and whether a session runs (the hand is in the bar only then): a
      // student's practice bar is whole from its first frame, and fetched
      // here they never slow the route's loader (app/router.tsx, `/$`) past
      // the moment practice mounts.
      const ahead = async () => {
        const [me] = await Promise.all([
          queryClient.fetchQuery(meOptions(session)).catch((error) => {
            logAhead("Practice will load `/me` itself", error);
            return null;
          }),
          import("../../live/RaiseHandSlot")
            .then((slot) => slot.preloadStudentHand(queryClient, session))
            .catch((error: unknown) =>
              logAhead("The raised hand will load with practice", error),
            ),
        ]);
        return learnerId ?? (me?.signedIn ? me.learners[0]?.id : undefined);
      };
      let learner: string | undefined;
      // A device handed to a child: everything that waits comes before
      // anything changes hands, so a failure leaves the grown-up's screen as
      // it was, and one they have moved on from changes nothing.
      if (handed) {
        handed.check();
        [learner] = await Promise.all([
          ahead(),
          // A family's plain Practice is mixed practice, whatever the child
          // was held to last (practice/start-mixed.ts).
          learnerId && !Object.values(filter ?? {}).some(Boolean)
            ? import("../../practice/start-mixed").then(({ startMixed }) =>
                startMixed(
                  {
                    identity: session.accountId,
                    learnerId,
                    token: session.token,
                  },
                  handed.check,
                ),
              )
            : null,
        ]);
        // The child's look and points badge, as the child reads them.
        if (learner)
          await lookFirst({
            identity: session.accountId,
            learnerId: learner,
            token: session.token,
          });
        handed.commit(learnerId);
      }
      setFinishingSignIn(true);
      rememberStudentSession(
        session,
        grant.mode,
        !!handed,
        returnTo,
        returnName,
      );
      // A parent's device handed to their child from a screen of theirs
      // (Practice on a skill): the screen holds, its button busy, until
      // practice replaces it. The child's identity arrives in the same
      // render as practice (app/router.tsx, `onBeforeRouteMount`), never on
      // the parent's screen first, which would redraw it for the child and
      // jerk it around. The route guards read the child's sign-in from this
      // device's storage, so practice loads for them. A parent who goes
      // elsewhere first stays the parent there.
      const deferred = !!handed && !!learnerId && !!returnTo;
      if (deferred) deferIdentity(session, handed);
      else notifyDeviceSessionChanged(session, { handoff: !!handed });
      // The app remounts for a class sign-in's new identity, and that would
      // cancel a `/me` started during the move. Wait here, so practice opens
      // with it in hand.
      if (!handed) learner = await ahead();
      // Straight to the student's practice, at its own address: one entry.
      try {
        await navigate({
          to: "/$",
          // Its filter is the practice address's own focus.
          params:
            to === "games" && learnerId
              ? { _splat: arcadePath(learnerId).slice(1) }
              : learner
                ? practiceParams(learner, filter)
                : { _splat: "practice" },
          // Only a hand-over (which always names its learner) has a filter.
          search: {},
          replace: !handed,
          state:
            learnerId && returnTo
              ? familyPracticeState({ learnerId, returnTo })
              : undefined,
        });
      } finally {
        // A navigation that never mounted practice still switches: the
        // device is the child's now.
        if (deferred) applyDeferredIdentity();
        setFinishingSignIn(false);
      }
    },
    [navigate],
  );
}
