/** Paid or granted access (SQL, an account id expression): such an account
 * gets no sales line, and no free-start-finished note (worker.ts, planner.ts). */
export const PURCHASED = (account: string) =>
  `(EXISTS(SELECT 1 FROM amp_commerce_orders c WHERE c.account_id=${account} AND c.grant_state IS NOT NULL)
    OR EXISTS(SELECT 1 FROM amp_payment_records r WHERE r.account_id=${account} AND r.status='verified')
    OR EXISTS(SELECT 1 FROM amp_access_gifts g WHERE g.account_id=${account} AND g.activated_at IS NOT NULL))`;
