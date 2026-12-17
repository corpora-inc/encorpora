import { createDatabasePool } from "../server/database.js";
import { GoogleDataManager } from "./google-data-manager.js";
import {
  googleMeasurementCredentials,
  readPrivateMeasurementJson,
} from "./google-credentials.js";
import { signupMeasurementConfig } from "./signup-measurement.js";
import {
  assertSeparateFromSignup,
  configuredMilestones,
  diagnoseMilestoneConversions,
  milestoneDryRun,
  milestoneMeasurementConfig,
  milestoneReport,
  runMilestoneMeasurement,
} from "./milestone-measurement.js";

export const MILESTONE_OPERATIONS = [
  "report",
  "dry-run",
  "run",
  "diagnostics",
] as const;
export type MilestoneOperation = (typeof MILESTONE_OPERATIONS)[number];

/**
 * The operator and scheduled entry point for Google milestone conversions.
 * Off unless `AMP_GOOGLE_MILESTONE_CONFIG` names a private configuration file
 * with at least one destination. `report` and `dry-run` read the database
 * only; `run` collects, delivers and diagnoses; `diagnostics` only checks
 * Google's processing of accepted conversions. `notBefore` in the
 * configuration, and each event's own (`starts`, the later of the two),
 * make every operation forward-only. The result holds counts
 * and that start time only: no payloads, emails, account ids, click ids or
 * receipts.
 */
export async function milestoneJob(
  operation: MilestoneOperation,
  env: NodeJS.ProcessEnv = process.env,
) {
  const path = env.AMP_GOOGLE_MILESTONE_CONFIG;
  const config = path
    ? milestoneMeasurementConfig.parse(await readPrivateMeasurementJson(path))
    : null;
  if (config && env.AMP_GOOGLE_SIGNUP_CONFIG)
    assertSeparateFromSignup(
      config,
      signupMeasurementConfig.parse(
        await readPrivateMeasurementJson(env.AMP_GOOGLE_SIGNUP_CONFIG),
      ).destination,
    );
  const configured = config ? configuredMilestones(config) : [];
  if (operation !== "report" && !configured.length) return { disabled: true };
  if (!env.AMP_DATABASE_URL) throw new Error("database_required");
  const credentialPath = env.AMP_GOOGLE_MEASUREMENT_CREDENTIALS;
  const sends = operation === "run" || operation === "diagnostics";
  if (sends && !credentialPath) throw new Error("credentials_required");
  const pool = createDatabasePool({
    connectionString: env.AMP_DATABASE_URL,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
  });
  try {
    const starts = Object.fromEntries(
      configured.map(([milestone, , notBefore]) => [
        milestone,
        notBefore ?? null,
      ]),
    );
    if (operation === "report")
      return {
        configured: configured.map(([milestone]) => milestone),
        notBefore: config?.notBefore ?? null,
        starts,
        queue: await milestoneReport(pool),
        meaning:
          "Queue rows by state. Accepted means Google received the event, not that it matched a click or attributed a conversion.",
      };
    if (operation === "dry-run")
      return {
        notBefore: config!.notBefore ?? null,
        starts,
        milestones: await milestoneDryRun(pool, config!),
        meaning:
          "reached: accounts with the milestone inside Google's window and not before notBefore; eligible: those the next run would queue. Nothing was written or sent.",
      };
    const accessToken = googleMeasurementCredentials(credentialPath!);
    const client = (
      destination: ConstructorParameters<typeof GoogleDataManager>[0],
    ) => new GoogleDataManager(destination, accessToken);
    if (operation === "run")
      return {
        milestones: await runMilestoneMeasurement(pool, config!, client),
      };
    const checked: Record<string, number> = {};
    for (const [milestone, destination] of configured)
      checked[milestone] = await diagnoseMilestoneConversions(
        pool,
        milestone,
        destination,
        client(destination),
      );
    return { checked };
  } finally {
    await pool.end();
  }
}
