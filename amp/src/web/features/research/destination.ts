import type { SignedInMe } from "../../../account/contracts";
import type { JoinRole } from "../../../research/join-terms";
import type { AuthSession } from "../../auth";
import { keepsVisit } from "../onboarding/guard";

/** Where a person goes once joined: a new account that answered a visit
 * before signing up keeps those answers first ("Who answered these?", as
 * any new account does; the study's access covers the learner it makes);
 * otherwise a new account's first step for who they said they are (a parent
 * adds their children, a learner gives their birth year, a teacher or tutor
 * chooses), exactly where any new account starts; an account already set
 * up, its own place. */
export async function joinedDestination(
  session: AuthSession,
  me: SignedInMe,
  role: JoinRole,
) {
  if (keepsVisit(me)) return "/start/keep";
  if (me.next === "start" || me.setup?.done === false)
    return role === "parent"
      ? "/start/parent"
      : role === "learner"
        ? "/start/myself"
        : "/start";
  const { homeDestination } = await import("../home/destination");
  return homeDestination(session, me);
}
