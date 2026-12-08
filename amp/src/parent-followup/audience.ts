/** Paid or granted access (SQL, an account id expression): such an account
 * gets no sales line, and no free-start-finished note (worker.ts, planner.ts). */
export const PURCHASED = (account: string) =>
  `(EXISTS(SELECT 1 FROM amp_commerce_orders c WHERE c.account_id=${account} AND c.grant_state IS NOT NULL)
    OR EXISTS(SELECT 1 FROM amp_payment_records r WHERE r.account_id=${account} AND r.status='verified')
    OR EXISTS(SELECT 1 FROM amp_access_gifts g WHERE g.account_id=${account} AND g.activated_at IS NOT NULL))`;

/** When an account's real learners last answered (SQL, an account id
 * expression; a timestamp or NULL): an attempt in the app or entered from a
 * printed workbook, or a skip. A practice profile's are not the learner's.
 * The quiet reminders are timed from it, and stop at a newer one
 * (planner.ts `planReminders`, worker.ts). Two scalar reads, so no query
 * reads from a built fragment (tests/adult-grant-readers.test.ts). */
export const LAST_ACTIVITY = (account: string) => `GREATEST(
  (SELECT max(a.created_at) FROM amp_learners al JOIN amp_attempts a ON a.learner_id=al.id
    WHERE al.account_id=${account} AND al.deleted_at IS NULL AND NOT al.simulation),
  (SELECT max((i.content->>'skippedAt')::timestamptz) FROM amp_learners al JOIN amp_instances i ON i.learner_id=al.id
    WHERE al.account_id=${account} AND al.deleted_at IS NULL AND NOT al.simulation
      AND (i.content->>'skipped')::boolean AND i.content->>'skippedAt' IS NOT NULL))`;

/** An education-funds invoice started for the account (SQL, an account id
 * and its address): a request made signed in, or a named invoice made out
 * to the address or claimed by the account, unless cancelled. */
export const INVOICE_STARTED = (account: string, address: string) =>
  `(EXISTS(SELECT 1 FROM amp_funding_requests r WHERE r.account_id=${account} AND r.status<>'cancelled')
    OR EXISTS(SELECT 1 FROM amp_funding_invoice_intents i WHERE (i.claimed_account_id=${account}
      OR lower(i.parent_email)=lower(${address})) AND i.state<>'cancelled'))`;
