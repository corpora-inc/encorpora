import type { AccountProgramId, SignedInMe } from "../../../account/contracts";
import type { AuthSession } from "../../auth";
import { fundedFirstRun, fundedProgramForPath } from "../../lib/funded-entry";
import { refreshMe } from "../../lib/query";
import { learnerOrigin, payOver } from "../pay/address";
import { legacyPayTarget, payableLearners } from "../pay/paths";
import { saveAccountProgram } from "../pay/program";
import { usePayStore, type LearnerChoice } from "../pay/store";

/** A funded program chosen on the way in, kept as the account's (its one
 * owner, features/pay/program.ts). A failure leaves the Program step to
 * ask. */
const keepProgram = (session: AuthSession, program: AccountProgramId) =>
  saveAccountProgram(session, program).catch((error: unknown) =>
    console.error("The program wasn’t kept for the account", error),
  );

/**
 * Paying for a learner the first run just set up: their pay overlay, over
 * their own place (features/pay/address.ts). What was chosen on the way (a
 * plan on the pitch) goes into the pay store, never into the address; a
 * funded program, to the account. `/me` is read fresh, so a learner made a
 * moment ago has their place.
 */
export async function payHref(
  session: AuthSession,
  learnerId: string,
  choice: LearnerChoice,
  program?: AccountProgramId,
) {
  if (program) await keepProgram(session, program);
  const me = await refreshMe(session);
  usePayStore.getState().choose(session.accountId, learnerId, choice);
  return payOver(
    me.signedIn ? learnerOrigin(me, learnerId) : "/account",
    learnerId,
  );
}

/** A first-run target that is a funded program's purchase: the pay
 * overlay of the account's learner on that program's tab (Billing when
 * there are several to choose from; the program's learner steps when there
 * is none yet). Null for any other target. */
export async function fundedPayHref(
  session: AuthSession,
  me: SignedInMe,
  target: string,
): Promise<string | null> {
  const program = fundedProgramForPath(target);
  if (!program) return null;
  if (!payableLearners(me).length)
    return fundedFirstRun(session.accountId, program.slug);
  const pay = legacyPayTarget(me);
  if (me.fundedProgram?.id !== program.id)
    await keepProgram(session, program.id);
  if (pay.learnerId)
    usePayStore.getState().choose(session.accountId, pay.learnerId, {
      method: "esa",
    });
  return pay.href;
}
