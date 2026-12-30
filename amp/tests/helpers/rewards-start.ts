import test, { type TestContext } from "node:test";
import type { Pool } from "pg";

/** Turns starts on or off (migration 0206, src/rewards/start-switch.ts), as
 * the deployment does (docs/rewards-switch-on.md). A new schema has them off. */
export const turnStarts = (
  db: Pick<Pool, "query">,
  on: boolean,
  schema = "public",
) => db.query(`UPDATE ${schema}.amp_rewards_start SET enabled=$1`, [on]);

/** One test in both states of that switch: what it says holds in each. */
export function testBothStarts(
  name: string,
  options: { skip: boolean },
  body: (t: TestContext, starts: boolean) => Promise<void>,
) {
  for (const starts of [false, true])
    test(`${name} (starts ${starts ? "on" : "off"})`, options, (t) =>
      body(t, starts),
    );
}
