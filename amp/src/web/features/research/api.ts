import { z } from "zod";
import type { AuthSession } from "../../auth";
import { AppError } from "../../lib/AppError";
import { request } from "../../lib/api";
import { dataUse } from "../../../policy/data-use";
import { invalidateAccount, refreshMe } from "../../lib/query";
import type { PilotInterest } from "../../../research/pilot";
import type { JoinRequest } from "../../../research/join-terms";

const messages: Record<string, string> = {
  too_many_requests: "Too many sign-ups from here just now. Try again later.",
  invalid_pilot_signup: "Check the details and try again.",
  pilot_signup_unavailable: "That didn’t save. Try again in a minute.",
  request_origin_invalid: "Reload the page and try again.",
};

/** The pilot interest list on `/research/pilot`, for a page loaded before
 * joining replaced it. */
export async function joinPilotList(signup: PilotInterest) {
  try {
    await request("/research/pilot", z.unknown(), { body: signup });
  } catch (error) {
    const code = error instanceof AppError ? (error.code ?? "") : "";
    throw new AppError(
      error instanceof AppError ? error.kind : "network",
      messages[code] ??
        (error instanceof AppError
          ? error.message
          : "That didn’t send. Check your connection and try again."),
      true,
    );
  }
}

const studyState = z.object({
  study: z.string(),
  sharing: z.boolean(),
  since: z.string(),
  stoppedAt: z.string().nullable(),
  access: z.boolean(),
});

const dataUseState = z.object({
  on: z.boolean(),
  ask: z.boolean(),
  childrenWait: z.boolean(),
});

const joinMessages: Record<string, string> = {
  adult_required: "A parent or guardian agrees for learners under 18.",
  consent_version_stale:
    "These words changed. Reload the page and agree again.",
  join_unavailable: "This account can’t join. Sign in with a family account.",
  invalid_join: "Check the application and try again.",
  too_many_requests: "Too many tries just now. Try again later.",
};

/** A failure in the words the page shows, with the server's code kept. */
function joinFailure(error: unknown, fallback: string) {
  const code = error instanceof AppError ? (error.code ?? "") : "";
  return new AppError(
    error instanceof AppError ? error.kind : "network",
    joinMessages[code] ?? fallback,
    true,
  );
}

/** Joins the study: the application and the data-sharing choice, as one
 * request (src/research/join.ts). `/me` is read again before this returns,
 * so the next screen already knows the account's study access. */
export async function joinStudy(session: AuthSession, body: JoinRequest) {
  try {
    const state = await request("/research/join", studyState, {
      token: session.token,
      body,
    });
    await refreshMe(session);
    return state;
  } catch (error) {
    throw joinFailure(error, "That didn’t go through. Try again.");
  }
}

/** Stops sharing: the account's learners leave the study. Access stays. */
export async function stopSharing(session: AuthSession) {
  try {
    const state = await request("/research/join/stop", studyState, {
      token: session.token,
      body: {},
    });
    await invalidateAccount(session.accountId);
    return state;
  } catch (error) {
    throw joinFailure(error, "Sharing didn’t stop. Try again.");
  }
}

/** Turns research use of the account's practice records on or off
 * (docs/data-use.md). A yes names the words it was given to. The pilot is
 * its own choice and doesn't change. */
export async function saveDataUse(session: AuthSession, on: boolean) {
  try {
    const state = await request("/research/data-use", dataUseState, {
      token: session.token,
      body: on ? { on, version: dataUse.version } : { on },
    });
    await refreshMe(session);
    return state;
  } catch (error) {
    throw joinFailure(error, "That didn’t save. Try again.");
  }
}
