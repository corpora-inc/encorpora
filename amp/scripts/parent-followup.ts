import { createDatabasePool } from "../src/server/database.js";
import { followupConfiguration } from "../src/parent-followup/mail.js";
import {
  followupStages,
  studyLapseSwitchedOn,
  weeklySwitchedOn,
} from "../src/parent-followup/contracts.js";
import { deliverDue, resendTransport } from "../src/parent-followup/worker.js";
import { planDue } from "../src/parent-followup/planner.js";
import { readBack, resendLookup } from "../src/parent-followup/readback.js";
import { runWeekly } from "../src/parent-followup/weekly/delivery.js";
import { runStudyPlaces } from "../src/parent-followup/study-place/run.js";
import { runFailure } from "../src/parent-followup/failure.js";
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
  // The study's place rule (docs/research-join.md, "Keeping a place"): off
  // unless the stages name `study_lapse`. Its trouble never holds back the
  // notes, the weekly or read-back.
  let places = null;
  try {
    const on = studyLapseSwitchedOn(process.env);
    // A refused key or sender would refuse its mail too.
    if (!on || !run.halted)
      places = await runStudyPlaces(pool, config, resendTransport(config), {
        on,
        until: WEEKLY_UNTIL,
      });
    if (places?.failed) process.exitCode = 1;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "study-place-failed",
        severity: "ERROR",
        error: error instanceof Error ? error.name : "unknown",
        code: (error as { code?: string }).code ?? null,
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
      // The place rule's counts: told, reminded, lapsed, waiting on a mail.
      places,
      readback,
    }),
  );
  // A setup fault (401, 403) was logged as an error by the run; fail the job.
  if (run.halted || remindersFailed) process.exitCode = 1;
} catch (error) {
  // What failed, with nothing private in it (failure.ts): the class, the
  // database or network code, the words and where in our code it was thrown.
  console.error(JSON.stringify(runFailure(error)));
  process.exitCode = 1;
} finally {
  await pool.end();
}
