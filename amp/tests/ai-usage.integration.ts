import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import { settleCall, takeCall } from "../src/ai/usage.js";
import { FamilyRepository } from "../src/family/repository.js";
import { purgeAiUsage } from "../src/privacy/retention.js";

/* AI help's limits over a real database (docs/ai-help.md). */
async function fixture(t: test.TestContext) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  assertTestDatabaseTarget(url);
  const schema = `amp_ai_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  await admin.query(`CREATE SCHEMA ${schema}`);
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  await migrate(scoped.href);
  const pool = new Pool({ connectionString: scoped.href, max: 12 });
  t.after(async () => {
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });
  return pool;
}
/** Explain's owner is a learner. */
async function learner(pool: Pool, account = `amp|${randomUUID()}`) {
  const id = randomUUID();
  await pool.query(
    "INSERT INTO amp_learners(id,account_id,name) VALUES($1,$2,'Fixture')",
    [id, account],
  );
  return id;
}
const skip = !process.env.AMP_TEST_DATABASE_URL;
const budget = { dailyBudgetMicros: 1_000_000 };

test(
  "limits hold under taps at once, and an unshown reply is given back",
  { skip },
  async (t) => {
    const pool = await fixture(t);
    const ask = {
      surface: "explain" as const,
      owner: await learner(pool),
      daily: 5,
      ...budget,
    };
    const taps = await Promise.all(
      Array.from({ length: 20 }, () => takeCall(pool, ask)),
    );
    const taken = taps.filter((tap) => tap.ok);
    assert.equal(taken.length, 5);
    assert.deepEqual(await takeCall(pool, ask), { ok: false, reason: "limit" });

    await settleCall(pool, {
      ...ask,
      day: taken[0]!.day,
      costMicros: 300,
      shown: false,
    });
    assert.ok((await takeCall(pool, ask)).ok, "the call came back");
    assert.equal((await takeCall(pool, ask)).ok, false);
    const { rows } = await pool.query(
      "SELECT calls,unshown,cost_micros::int AS cost FROM amp_ai_usage",
    );
    assert.deepEqual(
      rows,
      [{ calls: 5, unshown: 1, cost: 300 }],
      "its cost still counts",
    );

    // Another learner and another surface have their own count.
    assert.ok(
      (await takeCall(pool, { ...ask, owner: await learner(pool) })).ok,
    );
    assert.ok((await takeCall(pool, { ...ask, surface: "family" })).ok);
  },
);

test(
  "free questions are counted over all days; internal accounts have no limit",
  { skip },
  async (t) => {
    const pool = await fixture(t);
    const ask = {
      surface: "family" as const,
      owner: "amp|parent",
      daily: 20,
      total: 3,
      ...budget,
    };
    await pool.query(
      "INSERT INTO amp_ai_usage(day,surface,owner,calls) VALUES(current_date-30,'family',$1,2)",
      [ask.owner],
    );
    const taps = await Promise.all(
      Array.from({ length: 6 }, () => takeCall(pool, ask)),
    );
    assert.equal(taps.filter((tap) => tap.ok).length, 1, "taps at once");
    assert.ok(
      (await takeCall(pool, { ...ask, total: null })).ok,
      "with a plan",
    );
    assert.ok((await takeCall(pool, { ...ask, daily: null, total: null })).ok);
  },
);

test(
  "paid replies that were not shown run out too; free failures do not",
  { skip },
  async (t) => {
    const pool = await fixture(t);
    const ask = {
      surface: "family" as const,
      owner: "amp|parent",
      daily: 3,
      ...budget,
    };
    const fail = async (costMicros: number) => {
      const tap = await takeCall(pool, ask);
      if (tap.ok)
        await settleCall(pool, {
          ...ask,
          day: tap.day,
          costMicros,
          shown: false,
        });
      return tap.ok;
    };
    for (let i = 0; i < 10; i++) assert.ok(await fail(0), "an outage");
    for (let i = 0; i < 3; i++) assert.ok(await fail(20_000));
    assert.equal(await fail(20_000), false);
  },
);

test("the day's budget stops everyone", { skip }, async (t) => {
  const pool = await fixture(t);
  const ask = { surface: "family" as const, owner: "a", daily: 40, ...budget };
  const tap = await takeCall(pool, ask);
  assert.ok(tap.ok);
  await settleCall(pool, {
    ...ask,
    day: tap.day,
    costMicros: 1_000_000,
    shown: true,
  });
  assert.deepEqual(await takeCall(pool, { ...ask, owner: "b" }), {
    ok: false,
    reason: "budget",
  });
});

test("the demo pauses first, and no one else notices", { skip }, async (t) => {
  const pool = await fixture(t);
  const ask = { owner: "a", daily: 40, ...budget };
  const demo = { ...ask, surface: "demo" as const };
  const spend = async (
    surface: "demo" | "family" | "class",
    owner: string,
    costMicros: number,
  ) => {
    const tap = await takeCall(pool, { ...ask, surface, owner });
    assert.ok(tap.ok, `${surface} ${costMicros}`);
    await settleCall(pool, {
      surface,
      owner,
      day: tap.day,
      costMicros,
      shown: true,
    });
  };
  // A fifth of the day's million, whoever in the demo spends it.
  await spend("demo", "one", 120_000);
  await spend("demo", "two", 80_000);
  assert.deepEqual(await takeCall(pool, demo), { ok: false, reason: "budget" });
  // Families have all the rest, down to the last call.
  await spend("family", "a", 400_000);
  await spend("class", "a", 390_000);
  await spend("family", "b", 5_000);
  await spend("family", "b", 5_000);
  assert.deepEqual(await takeCall(pool, { ...ask, surface: "family" }), {
    ok: false,
    reason: "budget",
  });

  // And when families have used all but that fifth, the demo waits.
  await pool.query("DELETE FROM amp_ai_usage");
  await spend("family", "a", 800_000);
  assert.deepEqual(await takeCall(pool, demo), { ok: false, reason: "budget" });
  assert.ok((await takeCall(pool, { ...ask, surface: "family" })).ok);
});

test(
  "calls still running count, so many at once cannot pass the budget together",
  { skip },
  async (t) => {
    const pool = await fixture(t);
    const ask = { surface: "family" as const, daily: 40, ...budget };
    const left = await takeCall(pool, { ...ask, owner: "a" });
    assert.ok(left.ok);
    await settleCall(pool, {
      ...ask,
      owner: "a",
      day: left.day,
      costMicros: 950_000,
      shown: true,
    });
    const taps = [];
    for (const owner of ["b", "c", "d", "e"])
      taps.push({ owner, tap: await takeCall(pool, { ...ask, owner }) });
    assert.deepEqual(
      taps.map(({ tap }) => tap.ok),
      [true, true, false, false],
    );
    // Settled for what they cost, which is less: the rest is free again.
    for (const { owner, tap } of taps)
      if (tap.ok)
        await settleCall(pool, {
          ...ask,
          owner,
          day: tap.day,
          costMicros: 10_000,
          shown: true,
        });
    assert.ok((await takeCall(pool, { ...ask, owner: "d" })).ok);
    const { rows } = await pool.query(
      "SELECT owner,cost_micros::int AS cost,held_micros::int AS held FROM amp_ai_usage ORDER BY owner",
    );
    assert.deepEqual(rows, [
      { owner: "a", cost: 950_000, held: 0 },
      { owner: "b", cost: 10_000, held: 0 },
      { owner: "c", cost: 10_000, held: 0 },
      { owner: "d", cost: 0, held: 30_000 },
    ]);
  },
);

test(
  "a learner's counts go with the learner, and after 90 days",
  { skip },
  async (t) => {
    const pool = await fixture(t);
    const account = `amp|${randomUUID()}`;
    const [gone, kept, dropped] = [
      await learner(pool, account),
      await learner(pool, account),
      await learner(pool),
    ];
    await pool.query(
      `INSERT INTO amp_ai_usage(day,surface,owner,learner_id,calls) VALUES
     (current_date,'explain',$1,$1,1),(current_date,'explain',$2,$2,1),
     (current_date,'explain',$4,$4,1),
     (current_date-95,'explain',$2,$2,1),(current_date-95,'family',$3,NULL,1)`,
      [gone, kept, account, dropped],
    );
    // A school's removal, an expired trial: the row goes with the learner.
    await pool.query("DELETE FROM amp_learners WHERE id=$1", [dropped]);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await new FamilyRepository(pool, false).deleteLearningInside(
        client,
        account,
        gone,
      );
      await client.query("COMMIT");
    } finally {
      client.release();
    }
    assert.deepEqual(await purgeAiUsage(pool), { expiredAiUsage: 1 });
    const { rows } = await pool.query(
      "SELECT surface,owner FROM amp_ai_usage ORDER BY surface",
    );
    assert.deepEqual(rows, [
      { surface: "explain", owner: kept },
      { surface: "family", owner: account },
    ]);
  },
);
