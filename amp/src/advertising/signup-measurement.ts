import type { Pool } from "pg";
import { z } from "zod";
import {
  GoogleDataManager,
  googleDestinationSchema,
  googleConversionDestinationKey,
  type GoogleSignup,
} from "./google-data-manager.js";
import {
  CURRENT_ACCOUNT_HOLDER,
  collectAccountConversions,
  deliverAccountConversion,
  diagnoseAccountConversions,
  type AccountConversionQueue,
} from "./google-account-conversions.js";
export const signupMeasurementConfig = z.strictObject({
  enabled: z.boolean().default(false),
  destination: googleDestinationSchema,
});
export type SignupMeasurementConfig = z.infer<typeof signupMeasurementConfig>;
/** A new, verified parent account with Google click evidence observed before
 * verification, on an unexpired journey, without a Google withdrawal. */
const signups: AccountConversionQueue = {
  table: "amp_google_signup_exports",
  prefix: "amp_signup_",
  candidates: `SELECT p.user_id,p.verified_at AS occurred_at,c.identifiers,c.id AS evidence_id FROM amp_parent_followups p
    JOIN amp_ad_click_journeys j ON j.id=p.acquisition_journey_id AND j.account_id='amp|'||p.user_id AND j.expires_at>now()
    JOIN LATERAL (SELECT id,identifiers FROM amp_ad_click_evidence c WHERE c.journey_id=j.id AND c.provider='google' AND c.observed_at<=p.verified_at ORDER BY c.first_observed_at DESC,c.sequence DESC LIMIT 1) c ON true
    WHERE p.new_account AND p.verified_at>now()-interval '90 days'
      AND NOT EXISTS(SELECT 1 FROM amp_ad_collection_withdrawals w WHERE w.account_id='amp|'||p.user_id AND w.provider='google')
      AND NOT EXISTS(SELECT 1 FROM amp_google_signup_exports e WHERE e.user_id=p.user_id AND e.destination_key=$1)
    ORDER BY p.verified_at LIMIT 100`,
  current: CURRENT_ACCOUNT_HOLDER,
};
/** First-party signup events are separate from purchase exports and revenue. */
export async function collectSignupConversions(
  pool: Pool,
  config: SignupMeasurementConfig,
) {
  if (!config.enabled) return 0;
  return collectAccountConversions(
    pool,
    signups,
    googleConversionDestinationKey(config.destination),
  );
}
export async function deliverSignupConversion(
  pool: Pool,
  config: SignupMeasurementConfig,
  client: Pick<GoogleDataManager, "signup">,
) {
  if (!config.enabled) return false;
  return deliverAccountConversion(
    pool,
    signups,
    googleConversionDestinationKey(config.destination),
    (payload) => client.signup(payload as GoogleSignup, "ingest"),
  );
}
export async function diagnoseSignupConversions(
  pool: Pool,
  config: SignupMeasurementConfig,
  client: Pick<GoogleDataManager, "status">,
) {
  return diagnoseAccountConversions(
    pool,
    signups,
    googleConversionDestinationKey(config.destination),
    client,
  );
}
