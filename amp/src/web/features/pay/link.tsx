import { useQuery } from "@tanstack/react-query";
import { useSessionOrNull } from "../../lib/session";
import { Link, useLocation } from "@tanstack/react-router";
import type { ComponentProps, ReactNode } from "react";
import { meOptions } from "../../lib/query";
import { useSettingsHref } from "../spaces/settings-hub";
import { isPayHost, learnerOrigin, payOver } from "./address";
import { planSheetHref } from "./paths";

/**
 * Where "Continue with AMP" opens paying for a learner: its overlay over
 * this very screen (a child's page, the family's Today, Billing), so
 * closing it returns here; anywhere else (practice's pause), over the
 * learner's own place.
 */
export function usePayHref(learnerId: string) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const session = useSessionOrNull();
  const me = useQuery({
    ...meOptions(session ?? { accountId: "", token: "" }),
    enabled: !!session,
  }).data;
  const here = pathname.replace(/\/+$/, "");
  if (isPayHost(here)) return payOver(here, learnerId);
  return payOver(
    me?.signedIn ? learnerOrigin(me, learnerId) : "/account",
    learnerId,
  );
}

/** "Continue with AMP": a link to paying for one learner, opened over this
 * screen (usePayHref). */
export function PayLink({
  learnerId,
  children,
  ...rest
}: { learnerId: string; children: ReactNode } & Omit<
  ComponentProps<"a">,
  "href" | "ref"
>) {
  return (
    <Link to={usePayHref(learnerId) as never} {...rest}>
      {children}
    </Link>
  );
}

/**
 * "Choose your plan" for the account, from wherever the person is (the
 * menu's Plans, an ask card, Settings' plan): the one pay sheet, for
 * `learnerId` or the learner it means (paths.ts `planSheetHref`). Null
 * until `/me` is read, and when no learner is waiting for a plan.
 */
export function usePlanSheetHref(learnerId?: string): string | null {
  const pathname = useLocation({ select: (location) => location.pathname });
  const session = useSessionOrNull();
  const hub = useSettingsHref();
  const me = useQuery({
    ...meOptions(session ?? { accountId: "", token: "" }),
    enabled: !!session,
  }).data;
  return me?.signedIn ? planSheetHref(me, pathname, hub, learnerId) : null;
}
