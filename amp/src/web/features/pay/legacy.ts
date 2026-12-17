import { isCancelledError } from "@tanstack/react-query";
import type { SignedInMe } from "../../../account/contracts";
import type { AuthSession } from "../../auth";
import {
  fundedFirstRun,
  fundedProgramForPath,
  fundedPrograms,
} from "../../lib/funded-entry";
import { requireSignedIn, toOwnPlace } from "../../app/sign-in-gate";
import { meOptions, queryClient, sessionOptions } from "../../lib/query";
import { isProgramChoice } from "../../lib/program-choice";
import { studentSession } from "../../lib/student-device";
import { studentPracticeHref } from "../profiles/practice-mode";
import { nativeRuntime } from "../../native-runtime";
import { fundingOffersOptions, offerInterval } from "./api";
import { legacyPayTarget, payableLearners, planSheetHref } from "./paths";
import { saveAccountProgram } from "./program";
import { usePayStore, type LearnerChoice, type PayInterval } from "./store";
import { stripeReturnTarget } from "./stripe-return";
import { loadSettingsHub } from "../spaces/settings-hub";

/* The one hop from each older pay address (app/legacy-aliases.ts), loaded
   only when one is opened. Each computes its target once from canonical
   state, seeds the pay store with what the address carried (a program goes
   to the account, its one owner: program.ts), and the address is never
   read again. */

export type LegacyHop = "continue" | "card" | "choose" | "funds" | "program";
type Input = {
  params: Record<string, string>;
  search: Record<string, unknown>;
  searchStr: string;
  pathname: string;
};

/** The account an old pay address is for: signed out, the sign-in gate's
 * one hop (it comes back with the address's continuation); an account the
 * server no longer knows, its own place. */
async function signedIn(
  input: Input,
): Promise<{ session: AuthSession; me: SignedInMe }> {
  const session = await requireSignedIn(input);
  const me = await accountOf(session);
  if (!me.signedIn) return toOwnPlace();
  return { session, me };
}

/** The account's `/me`. A read that a newer one replaced while this hop
 * waited on it (a sign-in that just finished refreshes `/me` as it opens
 * its continuation here: Query's `CancelledError`) says nothing went
 * wrong, so it is read again instead of failing the screen. */
async function accountOf(session: AuthSession) {
  for (let attempt = 1; ; attempt++)
    try {
      return await queryClient.ensureQueryData(meOptions(session));
    } catch (error) {
      if (attempt >= READ_ATTEMPTS || !isCancelledError(error)) throw error;
      console.warn("The account was read again after a newer read", error);
    }
}
/** How many times a replaced read is read again before it fails. */
const READ_ATTEMPTS = 4;

const interval = (value: unknown): PayInterval | undefined =>
  value === "year" || value === "month" ? value : undefined;
const text = (value: unknown) =>
  typeof value === "string" ? value : undefined;

/** Writes what an old address carried into the store for its learner,
 * once; the address is never read again. */
export function carry(
  session: AuthSession,
  learnerId: string | undefined,
  choice: LearnerChoice,
) {
  const given = Object.fromEntries(
    Object.entries(choice).filter(([, value]) => value !== undefined),
  ) as LearnerChoice;
  if (learnerId && Object.keys(given).length)
    usePayStore.getState().choose(session.accountId, learnerId, given);
}

/** An old link's education-funds offer, as the program and plan it is. */
export async function offerChoice(offerId: string) {
  const { offers } = await queryClient
    .ensureQueryData(fundingOffersOptions)
    .catch((error) => {
      console.error("Education-funds offers didn't load", error);
      return { offers: [] };
    });
  const offer = offers.find((entry) => entry.id === offerId);
  return offer
    ? { program: offer.programId, interval: offerInterval(offer) }
    : null;
}

/** An education-funds address: signed out, the public invoice form for its
 * program; signed in, the learner's pay screen on the education-funds tab,
 * or, with no learner yet, the program's first run (`fundedFirstRun`: a
 * sign-up from the finished invoice comes back here). Its campaign labels
 * are the tab's arrival (lib/program-choice.ts, kept by the root before
 * this hop), never carried to the next address. */
async function fundsTarget(input: Input, programId?: string) {
  const { search } = input;
  const named = Object.values(fundedPrograms).find(
    (entry) => entry.id === programId,
  );
  const session = await queryClient.ensureQueryData(sessionOptions);
  if (!session) return named ? `/invoice/${named.slug}` : "/sign-in";
  const { me } = await signedIn(input);
  const offered = text(search.offer)
    ? await offerChoice(text(search.offer)!)
    : null;
  const target = legacyPayTarget(me, text(search.learner));
  if (named && !payableLearners(me).length)
    return fundedFirstRun(session.accountId, named.slug);
  // The program this address was for is the account's choice now.
  const program = offered?.program ?? named?.id;
  if (isProgramChoice(program) && me.fundedProgram?.id !== program)
    await saveAccountProgram(session, program).catch((error: unknown) =>
      console.error("The address's program wasn’t kept for the account", error),
    );
  carry(session, target.learnerId, {
    method: "esa",
    interval: offered?.interval ?? interval(search.interval),
  });
  return target.href;
}

/** Where an older pay address goes, in one hop. */
export async function legacyHop(hop: LegacyHop, input: Input): Promise<string> {
  // A school student's device never pays: its own practice, where every
  // adult's screen sends it (app/sign-in-gate.ts `admit`). The store apps
  // never pay: their home.
  if (studentSession()) return studentPracticeHref();
  if (nativeRuntime) return "/";
  const { search } = input;
  if (hop === "program")
    return fundsTarget(input, fundedProgramForPath(input.pathname)?.id);
  if (hop === "funds") {
    // An old invoice link: its record, status and PDF are in Billing.
    if (text(search.invoice)) {
      await signedIn(input);
      return "/account/billing";
    }
    return fundsTarget(input, text(search.program));
  }
  const { session, me } = await signedIn(input);
  if (hop === "card" && (text(search.purchase) || text(search.billing)))
    return (
      (await stripeReturnTarget(session, search, "learner")) ??
      (await loadSettingsHub(session, "billing").catch((error: unknown) => {
        console.error("The account's settings hub didn't load", error);
        return "/account/billing";
      }))
    );
  const target = legacyPayTarget(
    me,
    hop === "continue" ? input.params.learnerId : text(search.learner),
  );
  if (hop !== "choose")
    carry(session, target.learnerId, {
      method: "card",
      interval: interval(search.interval),
    });
  return target.href;
}

/** An older Plans address (`<screen>/plans`): "Choose your plan" over the
 * same screen, for the learner it means (paths.ts `planSheetHref`); the
 * screen alone when no learner is waiting for a plan. */
export async function plansHop(input: Input): Promise<string> {
  if (studentSession()) return studentPracticeHref();
  if (nativeRuntime) return "/";
  const { me } = await signedIn(input);
  const screen =
    input.pathname.replace(/\/+$/, "").replace(/\/plans$/, "") || "/";
  return planSheetHref(me, screen, screen) ?? screen;
}
