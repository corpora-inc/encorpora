import { createDatabasePool } from "../src/server/database.js";
import { followupConfiguration } from "../src/parent-followup/mail.js";
import {
  followupStages,
  weeklySwitchedOn,
} from "../src/parent-followup/contracts.js";
import { deliverDue, resendTransport } from "../src/parent-followup/worker.js";
import { planDue } from "../src/parent-followup/planner.js";
import { readBack, resendLookup } from "../src/parent-followup/readback.js";
import { runWeekly } from "../src/parent-followup/weekly/delivery.js";
/** The job is stopped four minutes after it starts; the weekly offers no copy
 * past three, so the last one's answer is always recorded. */
const WEEKLY_UNTIL = Date.now() + (180 - process.uptime()) * 1000;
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
  // AMP Weekly after the automatic notes (docs/weekly-mail.md): off unless the
  // stages name it. Its trouble never holds back the notes or read-back.
  let weekly = null;
  try {
    const on = weeklySwitchedOn(process.env);
    // A refused key or sender (`halted`) would refuse the weekly too. Off, it
    // sends nothing and only closes what was queued.
    if (!on || !run.halted)
      weekly = await runWeekly(pool, config, resendTransport(config), {
        on,
        until: WEEKLY_UNTIL,
      });
    if (weekly?.failed) process.exitCode = 1;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "weekly-failed",
        severity: "ERROR",
        error: error instanceof Error ? error.name : "unknown",
        // An issue's file names itself; a database fault keeps its detail.
        message:
          error instanceof Error && !("code" in error) ? error.message : null,
      }),
    );
    process.exitCode = 1;
  }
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
      weekly,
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
