import { createHash } from "node:crypto";

/** The note measured against its absence, and the reason a held-out row
 * stops with (docs/parent-signup.md, "Next-day note"). */
export const HOLDOUT_REASON = "holdout";

/** Whether an account is in the half that gets no copy of `version`: one bit
 * of a hash of both, so the same account always answers the same, a run
 * started twice cannot change its mind, and another note's half is drawn
 * afresh. */
export const heldOut = (version: string, userId: string) =>
  (createHash("sha256").update(`${version}:${userId}`).digest()[0]! & 1) === 1;
