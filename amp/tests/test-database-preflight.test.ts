import test from "node:test";
import assert from "node:assert/strict";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";

test("database test preflight rejects the shared preview before any migration", () => {
  for (const target of [
    "postgres://user:password@localhost:55439/amp",
    "postgresql://localhost/%61mp",
    "postgres://localhost/fixture?dbname=amp",
    "postgres://localhost/fixture?database=amp",
    "postgres://localhost/",
    "not a connection URL",
  ])
    assert.throws(() => assertTestDatabaseTarget(target));
  assert.doesNotThrow(() => assertTestDatabaseTarget(undefined));
  assert.doesNotThrow(() =>
    assertTestDatabaseTarget("postgres://localhost/amp_paid_evidence_1031"),
  );
});

test("the migrator refuses a test run aimed at the shared preview before connecting", async () => {
  const before = process.env.AMP_TEST_DATABASE_URL;
  // Port 1 answers nothing: a connection attempt would fail with another error.
  const preview = "postgres://user:password@127.0.0.1:1/%61mp";
  try {
    process.env.AMP_TEST_DATABASE_URL = preview;
    await assert.rejects(migrate(preview), /shared \/amp preview/);
  } finally {
    if (before === undefined) delete process.env.AMP_TEST_DATABASE_URL;
    else process.env.AMP_TEST_DATABASE_URL = before;
  }
});
