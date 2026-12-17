import { createDatabasePool } from "../src/server/database.js";
import { followupConfiguration } from "../src/parent-followup/mail.js";
import { followupStages } from "../src/parent-followup/contracts.js";
import { deliverDue, resendTransport } from "../src/parent-followup/worker.js";
import { planDue } from "../src/parent-followup/planner.js";
import { readBack, resendLookup } from "../src/parent-followup/readback.js";
const config = followupConfiguration(process.env);
// The stages switched on: the three that went live unless
// AMP_PARENT_FOLLOWUP_STAGES names others (docs/parent-signup.md, "Which
// stages run").
const stages = followupStages(process.env);
if (!config || !process.env.AMP_DATABASE_URL)
  throw new Error("Parent follow-up delivery is not configured");
const pool = createDatabasePool({
  connectionString: process.env.AMP_DATABASE_URL,
  connectionTimeoutMillis: 5000,
  statement_timeout: 15000,
});
try {
  await pool.query(
    "DELETE FROM amp_parent_signup_intents WHERE expires_at<now()",
  );
  // Queue what is due, then deliver. A row that may not go stops unsent
  // with its reason (worker.ts `stopReason`). A failure planning the
  // reminders is logged by `planDue` and never holds back the rest; the job
  // still fails below so it shows.
  const { planned, remindersFailed } = await planDue(pool, { stages });
  // What became of each stage's rows, for the line below.
  const byStage = {};
  const run = await deliverDue(pool, config, resendTransport(config), {
    stages,
    byStage,
  });
  // Then read back bounces and complaints (readback.ts): after sending, so a
  // slow or failing lookup never holds a send back.
  let readback = null;
  try {
    readback = await readBack(pool, resendLookup(config));
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "parent-followup-readback-failed",
        severity: "ERROR",
        error: error instanceof Error ? error.name : "unknown",
      }),
    );
    process.exitCode = 1;
  }
  console.log(
    JSON.stringify({
      event: "parent-followup-delivery",
      stages,
      planned,
      remindersFailed,
      ...run,
      byStage,
      readback,
    }),
  );
  // A setup fault (401, 403) was logged as an error by the run; fail the job.
  if (run.halted || remindersFailed) process.exitCode = 1;
} catch {
  console.error(
    "Parent follow-up delivery failed. Check private delivery configuration and queue status.",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
