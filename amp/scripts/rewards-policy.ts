import { createDatabasePool } from "../src/server/database.js";
import { rewardPolicies } from "../src/rewards/policy.js";
import { assignRewardPolicy } from "../src/rewards/store.js";

/** Assigns a reward policy (docs/rewards.md) to a learner or a class:
 * `npm run rewards:policy -- learner|class <id> <policy-version>`. Every
 * assignment is kept with its time; the latest is in force. */
const [scope, id, version] = process.argv.slice(2);
if (
  !process.env.AMP_DATABASE_URL ||
  (scope !== "learner" && scope !== "class") ||
  !id ||
  !version
)
  throw new Error(
    `Set AMP_DATABASE_URL and pass learner|class <id> <policy>. Policies: ${[...rewardPolicies.keys()].join(", ")}`,
  );
const pool = createDatabasePool({
  connectionString: process.env.AMP_DATABASE_URL,
});
try {
  const assigned = await assignRewardPolicy(
    pool,
    scope === "learner" ? { learnerId: id } : { classId: id },
    version,
  );
  console.log(
    JSON.stringify({
      scope,
      target: id,
      version,
      assignment: assigned.id,
      assignedAt: assigned.assignedAt,
    }),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await pool.end();
}
