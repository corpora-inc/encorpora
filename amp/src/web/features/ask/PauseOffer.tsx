import { useQuery } from "@tanstack/react-query";
import { meOptions } from "../../lib/query";
import { useSessionOrNull } from "../../lib/session";
import { GUARANTEE_SHORT, REFUND_POLICY_URL } from "../billing/guarantee";
import {
  programRefundTerms,
  usePlanPrices,
  useProgramOnSale,
} from "../plans/offers";
import { SUPPORT_EMAIL } from "../support/support-email";
import { askOffer, useAskShown } from "./words";
import styles from "./Ask.module.css";

/*
 * What the allowance pause adds for the adult who can pay (features/continue
 * /AllowancePause.tsx, moment "100"): what a plan gives and costs, the
 * guarantee (or the program's refund terms), then, under Continue with AMP
 * (which opens "Choose your plan"), the scholarship line without a program.
 * A child's own sign-in never sees it. Accounts the asks leave out
 * (`account.asks`) keep the pause's one action and nothing more.
 */

type Viewer = "parent" | "adult" | "profile";

function usePauseOffer(viewer: Viewer) {
  const session = useSessionOrNull();
  const me = useQuery({
    ...meOptions(session ?? { accountId: "", token: "" }),
    enabled: !!session,
  }).data;
  const account = me?.signedIn && !me.account.asks ? me : null;
  const prices = usePlanPrices();
  const funds = useProgramOnSale(account);
  const persona = viewer === "parent" ? "parent" : "adult";
  return {
    account,
    persona,
    funds,
    waiting: prices.pending || funds.pending,
    offer: askOffer(persona, prices.offers, funds.program),
  } as const;
}

/** The offer and its guarantee, above the pause's action. */
export function PauseOffer({ viewer }: { viewer: Viewer }) {
  const { account, persona, funds, waiting, offer } = usePauseOffer(viewer);
  useAskShown("100", account ? persona : null, "100");
  if (!account) return null;
  return (
    <div className={styles.pause} data-pause-offer="">
      <p
        className={`${styles.offer} ${waiting ? "amp-skeleton" : ""}`}
        aria-busy={waiting || undefined}
      >
        {waiting ? "\u00a0" : offer}
      </p>
      <p className={styles.fine}>
        {funds.program
          ? programRefundTerms(funds.program)
          : `${GUARANTEE_SHORT} guarantee.`}{" "}
        <a href={REFUND_POLICY_URL}>Refund policy</a>
      </p>
    </div>
  );
}

/** The scholarship line under the pause's action, without a program. */
export function PauseMore({ viewer }: { viewer: Viewer }) {
  const { account, funds } = usePauseOffer(viewer);
  if (!account || funds.id) return null;
  return (
    <p className={styles.fine} data-pause-scholarship="">
      Cost in the way? Write to us at{" "}
      <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
    </p>
  );
}
