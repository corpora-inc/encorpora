import { measureAuth } from "../../lib/auth-measurement";
import { requestFetch } from "../../lib/request-transport";
import {
  arrivalCampaignSchema,
  quietSignupNotice,
  signupNotice,
  type SignupIntent,
} from "../../../parent-followup/contracts";
import {
  fundedAttribution,
  measurementOptOut,
  type FundedSearch,
} from "../../lib/funded-entry";
import type { ArrivalLabels } from "../../lib/program-choice";

/*
 * The sign-up intent (`POST /api/v1/parent-followup/intent`): what a new
 * account was made for (the pitch's Try it free or Buy, a program, the ad's
 * campaign) and the browser's ad journey, recorded with the account. Every
 * sign-up records one, whatever page sent the person (`signupRecord`). It
 * never stands in the way of signing up:
 *
 * - Before a sign-up, it is asked for briefly (its cookie must exist before
 *   a provider's redirect). A failure or a slow answer is logged and the
 *   sign-up goes ahead.
 * - The intent that didn't land is kept for this tab and recorded once the
 *   account is signed in (`recordPendingIntent`): the intent again, then
 *   `/complete`, which attaches it to the signed-in account.
 */
const PENDING = "amp.signup-intent-pending";
/** How long a sign-up waits on the intent before it goes ahead. */
const WAIT_MS = 2500;

type Body = Omit<SignupIntent, "late">;

/** Ways to the sign-up screen that record nothing: approving a child's
 * class, a school's invitation, and a fresh sign-in for Security. */
const UNRECORDED: ReadonlySet<FundedSearch["return"]> = new Set([
  "family-approval",
  "school-invite",
  "security",
] as const);

/** The notice and the newsletter choice this screen's sign-up records, or
 * null when it records none (docs/signup-conversions.md, "Which sign-ups are
 * recorded"). The opt-in goes only with the email line the screen showed. */
export function signupRecord(screen: {
  /** The sign-up shows "We’ll email you about AMP. Unsubscribe anytime." */
  emailLine: boolean;
  creating: boolean;
  back: FundedSearch["return"];
}): Pick<Body, "notice" | "newsletter"> | null {
  // Opted in by default; every email carries a one-click unsubscribe.
  if (screen.emailLine) return { notice: signupNotice, newsletter: true };
  return screen.creating && !UNRECORDED.has(screen.back)
    ? { notice: quietSignupNotice, newsletter: false }
    : null;
}

/** The arrival's campaign: a funded one with its labels, else one tied to no
 * program with the labels it has. None under Global Privacy Control. */
export function signupCampaign(
  labels: ArrivalLabels,
): SignupIntent["campaign"] {
  const funded = fundedAttribution(labels);
  if (funded || measurementOptOut()) return funded;
  const known = arrivalCampaignSchema.shape;
  return arrivalCampaignSchema.safeParse({
    campaign: labels.utm_campaign,
    source: known.source.safeParse(labels.utm_source).data,
    medium: known.medium.safeParse(labels.utm_medium).data,
  }).data;
}

function post(path: string, body: unknown, timeout: number) {
  return requestFetch(path, {
    method: "POST",
    credentials: "same-origin",
    signal: AbortSignal.timeout(timeout),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((response) => {
    if (!response.ok)
      throw new Error(`${path} answered ${response.status}`, {
        cause: response.status,
      });
  });
}

function keepPending(body: Body | null) {
  try {
    if (body) sessionStorage.setItem(PENDING, JSON.stringify(body));
    else sessionStorage.removeItem(PENDING);
  } catch (error) {
    console.warn("The sign-up intent's retry lasts for this page only", error);
    memory = body;
  }
}
let memory: Body | null = null;

function pending(): Body | null {
  try {
    const raw = sessionStorage.getItem(PENDING);
    return raw && raw.length < 4096 ? (JSON.parse(raw) as Body) : memory;
  } catch (error) {
    console.warn("The sign-up intent's retry couldn't be read", error);
    return memory;
  }
}

/** Before a sign-up: records the intent, waiting at most a moment. Never
 * throws; what didn't land is recorded after sign-in instead. */
export async function recordSignupIntent(
  body: Body,
  before: Promise<unknown> = Promise.resolve(),
) {
  keepPending(body);
  try {
    await measureAuth("prepare", async () => {
      await Promise.race([
        before,
        new Promise<void>((resolve) => setTimeout(resolve, 1800)),
      ]);
      await post("/api/v1/parent-followup/intent", body, WAIT_MS);
    });
    keepPending(null);
  } catch (error) {
    console.warn(
      "The sign-up intent didn't record first; it records after sign-in",
      error,
    );
  }
}

/** Signed in: records an intent that didn't land before the sign-up, once.
 * Never throws; a failure is logged and kept for the next try. */
export function recordPendingIntent(): Promise<void> {
  // Several screens may ask at once (a provider's return, the first run):
  // one recording.
  return (inflight ??= recordPending().finally(() => {
    inflight = null;
  }));
}
let inflight: Promise<void> | null = null;

async function recordPending() {
  const body = pending();
  if (!body) return;
  try {
    await post(
      "/api/v1/parent-followup/intent",
      { ...body, late: true },
      10_000,
    );
    await post("/api/v1/parent-followup/complete", {}, 10_000);
    keepPending(null);
  } catch (error) {
    console.error("The sign-up intent wasn't recorded after sign-in", error);
  }
}

/** Forgets the kept intent (tests). */
export function resetSignupIntentForTests() {
  memory = null;
  keepPending(null);
}
