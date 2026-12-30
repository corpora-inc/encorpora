import { z } from "zod";
import type { AuthSession } from "../../auth";
import { AppError } from "../../lib/AppError";
import { request } from "../../lib/api";
import { dataUse } from "../../../policy/data-use";
import { invalidateAccount, refreshMe } from "../../lib/query";
import {
  joinAnswerSchema,
  restoreAnswerSchema,
  studyStateSchema,
  type JoinRequest,
} from "../../../research/join-terms";

// The join's answers are the server's own schemas, so the two can't drift.
const studyState = studyStateSchema;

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
 * so the next screen already knows the account's study access. With every
 * place taken the answer says so (`full`) and nothing about the account
 * changed. */
export async function joinStudy(session: AuthSession, body: JoinRequest) {
  try {
    const state = await request("/research/join", joinAnswerSchema, {
      token: session.token,
      body,
    });
    if ("full" in state) return state;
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

/** Takes a lapsed study place back (src/research/place.ts): one request,
 * nothing agreed again. `/me` is read again before this returns, so the
 * card that asked is gone. With every place taken the answer says so
 * (`full`) and nothing about the account changed. */
export async function restorePlace(session: AuthSession) {
  try {
    const state = await request(
      "/research/place/restore",
      restoreAnswerSchema,
      {
        token: session.token,
        body: {},
      },
    );
    if ("full" in state) return state;
    await refreshMe(session);
    return state;
  } catch (error) {
    throw joinFailure(error, "That didn’t go through. Try again.");
  }
}

/** Says the place card is on the screen (src/research/place.ts
 * `placeShown`): for an account with no confirmed address, the notice's
 * days run from this. `/me` is read again, so the card asks once. */
export async function placeShown(session: AuthSession) {
  await request("/research/place/shown", studyState, {
    token: session.token,
    body: {},
  });
  await refreshMe(session);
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
