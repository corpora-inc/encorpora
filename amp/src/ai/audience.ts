import type { Pool } from "pg";
import { isTrialAccount } from "../server/trials";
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
  /** Everyone signed in. A student's school decides for them in its own
   * settings (schools/settings.ts `aiHelp`), read where Explain is offered. */
  const available = async (account: string) =>
    !isTrialAccount(account) &&
    (config.audience === "all" || (await internal(account)));
  return { internal, available };
}
