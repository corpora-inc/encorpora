import type { Pool } from "pg";
import { isTrialAccount } from "../server/trials";
import { isSchoolAccount } from "../schools/principal";
import type { AiConfiguration } from "./config";

/** Who AI help is for: `AMP_AI_AUDIENCE`, read for one account. */
export function aiAudience(
  pool: Pool,
  config: Pick<AiConfiguration, "audience">,
) {
  const internal = async (account: string) =>
    !!(
      await pool.query(
        "SELECT 1 FROM amp_account_classifications WHERE 'amp|'||user_id=$1 AND category='internal'",
        [account],
      )
    ).rowCount;
  /** School students wait for their school's own switch and agreement
   * (34 CFR 99.31(a)(1)). A visitor who hasn't signed in has none. */
  const available = async (account: string) =>
    !isSchoolAccount(account) &&
    !isTrialAccount(account) &&
    (config.audience === "all" || (await internal(account)));
  return { internal, available };
}
