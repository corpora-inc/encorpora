import {
  MILESTONE_OPERATIONS,
  milestoneJob,
  type MilestoneOperation,
} from "../src/advertising/milestone-job.js";
import { failureShape } from "../src/server/failure-shape.js";

// Google milestone conversions (docs/signup-conversions.md#google-milestone-conversions).
// No event payloads, emails, account ids, click ids or receipts in stdout/stderr.
const operation = process.argv[2] ?? "report";
if (
  !MILESTONE_OPERATIONS.includes(operation as MilestoneOperation) ||
  process.argv.length > 3
) {
  console.error(
    `Usage: milestone-measurement [${MILESTONE_OPERATIONS.join("|")}]`,
  );
  process.exitCode = 2;
} else {
  try {
    console.log(
      JSON.stringify({
        event: "milestone-measurement",
        operation,
        ...(await milestoneJob(operation as MilestoneOperation)),
      }),
    );
  } catch (error) {
    console.error(
      "Milestone measurement needs attention; inspect private queue and configuration. No payload or credential details were logged.",
      failureShape(error),
    );
    process.exitCode = 1;
  }
}
