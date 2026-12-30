import type { RewardClass } from "../../../rewards/class-contracts";
import type { AuthSession } from "../../auth";
import { logAhead } from "../../lib/ahead";
import { meOptions } from "../../lib/query";
import { queryClient } from "../../lib/query-client";
import { familyOptions } from "../family/api";
import { useViewStore, viewScope } from "../school/view-store";
import { ownClassOf } from "../spaces/resolve";
import {
  rewardClassOptions,
  rewardGamesOptions,
  rewardReportOptions,
} from "./api";
import { periodOf, rewardRange } from "./period";

/*
 * The rewards report's routes (`/school/<org>/classes/<class>/rewards`,
 * `/family/<family>/rewards`): their reads and their screens. The router
 * names only this module, so the screens' chunks are listed here and never
 * in the app's entry (scripts/check-bundle-budget.ts). The screens load
 * beside the reads, once this module is here.
 */

export const rewardsScreens = () => import("./RewardsScreens");

/** A report screen's reads, before it paints: the controls (whether rewards
 * are open here, and who is in the class) and the period this screen was
 * left on. A failure is logged and is the screen's to show. */
export async function loadRewardsReport(
  session: AuthSession,
  classId: string,
  pathname: string,
) {
  const period = periodOf(
    useViewStore.getState().views[viewScope(session.accountId, pathname)]
      ?.period,
  );
  const ahead = (options: { queryKey: readonly unknown[] }) =>
    queryClient
      .ensureQueryData(options as never)
      .catch((error: unknown) =>
        logAhead("The rewards report didn’t load ahead", error),
      );
  const rewards = (await ahead(rewardClassOptions(session, classId))) as
    RewardClass | undefined;
  if (rewards?.available)
    await ahead(rewardReportOptions(session, classId, rewardRange(period)));
}

/** The family's report (`/family/<family>/rewards`): its own class's, the
 * one Settings → Rewards controls. */
export async function loadFamilyRewardsReport(
  session: AuthSession,
  familyId: string,
  pathname: string,
) {
  const ahead = (what: string) => (error: unknown) => {
    logAhead(`${what} didn’t load ahead`, error);
    return null;
  };
  const [data, me] = await Promise.all([
    queryClient
      .ensureQueryData(familyOptions(session, familyId))
      .catch(ahead("The family")),
    queryClient
      .ensureQueryData(meOptions(session))
      .catch(ahead("Your account")),
  ]);
  const own = ownClassOf(me?.signedIn ? me : null, familyId, data);
  if (own)
    await Promise.all([
      loadRewardsReport(session, own.id, pathname),
      queryClient
        .ensureQueryData(rewardGamesOptions(session, own.id))
        .catch(ahead("The games")),
    ]);
}
