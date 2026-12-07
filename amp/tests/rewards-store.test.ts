import test from "node:test";
import assert from "node:assert/strict";
import { RewardStore } from "../src/rewards/store.js";

/* The rewards step on the answer path (docs/rewards.md, "Earning"): with
   `AMP_REWARDS` unset it does no database work at all, and with it set a
   learner's classes are read once per store, however many answers it
   credits. No database here: a recording stand-in answers every query with
   no rows. */
function recorder() {
  const queries: string[] = [];
  return {
    queries,
    db: {
      query: async (sql: string) => {
        queries.push(sql.replace(/\s+/g, " ").trim());
        return { rows: [], rowCount: 0 };
      },
    } as unknown as ConstructorParameters<typeof RewardStore>[0],
  };
}
const learner = "55555555-5555-4555-8555-555555555555";
const answer = {
  problemId: "problem-1",
  correct: true,
  source: "app" as const,
  attemptId: "attempt-1",
};

test("AMP_REWARDS unset: an answer does no rewards work", async () => {
  const { db, queries } = recorder();
  const store = new RewardStore(db, learner, undefined);
  assert.equal(await store.creditAnswer(answer), null);
  assert.equal(
    await store.creditAnswer({ ...answer, source: "offline" }),
    null,
  );
  assert.deepEqual(await store.state(), { enabled: false });
  assert.deepEqual(queries, [], "not a savepoint, not a lookup");
});

test("AMP_REWARDS set, rewards off for the learner: one lookup per store", async () => {
  const { db, queries } = recorder();
  const store = new RewardStore(db, learner, "all");
  for (let i = 0; i < 5; i++)
    assert.equal(
      await store.creditAnswer({ ...answer, problemId: `problem-${i}` }),
      null,
    );
  const lookups = queries.filter((sql) => sql.includes("amp_enrollments"));
  assert.equal(lookups.length, 1);
  assert.ok(
    !queries.some((sql) => sql.includes("amp_reward_ledger")),
    "nothing written or read beyond the controls",
  );
  // Once known off, later answers in the same request skip the step whole.
  assert.equal(queries.filter((sql) => sql.startsWith("SAVEPOINT")).length, 1);
});
