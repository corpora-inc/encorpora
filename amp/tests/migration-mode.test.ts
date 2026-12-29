import test from "node:test";
import assert from "node:assert/strict";
import { batchedUpdate, concurrentIndexes } from "../scripts/migrate.js";

test("only an explicit index-only directive opts out of migration transactions", () => {
  assert.equal(concurrentIndexes("CREATE TABLE amp_fixture(id text);"), null);
  const statement =
    "CREATE INDEX CONCURRENTLY amp_fixture_idx ON amp_fixture(id,day DESC) WHERE attempts>0";
  assert.deepEqual(
    concurrentIndexes(
      `-- migrate:concurrent-indexes\n-- comment\n${statement};\n`,
    ),
    [{ name: "amp_fixture_idx", statement }],
  );
  const unique =
    "CREATE UNIQUE INDEX CONCURRENTLY amp_fixture_one_idx ON amp_fixture(account_id) WHERE profile IS NOT NULL AND deleted_at IS NULL";
  assert.deepEqual(
    concurrentIndexes(`-- migrate:concurrent-indexes\n${unique};\n`),
    [{ name: "amp_fixture_one_idx", statement: unique }],
  );
  for (const sql of [
    "",
    "CREATE UNIQUE INDEX CONCURRENTLY amp_fixture_idx ON amp_fixture(id) WHERE a IS NULL OR b IS NULL;",
    "CREATE UNIQUE INDEX CONCURRENTLY amp_fixture_idx ON amp_fixture(id) WHERE a IS NULL AND;",
    "CREATE INDEX CONCURRENTLY amp_fixture_idx ON amp_fixture(id) WHERE a = 'x';",
    "BEGIN;",
    "CREATE INDEX amp_fixture_idx ON amp_fixture(id);",
    `${statement}; DROP TABLE amp_fixture;`,
    "CREATE INDEX CONCURRENTLY amp_fixture_idx ON amp_fixture((some_function('a;b')));",
  ]) {
    assert.throws(
      () => concurrentIndexes(`-- migrate:concurrent-indexes\n${sql}`),
      /Empty|Unsupported/,
    );
  }
});

test("only an explicit directive, over one bounded UPDATE and its check, runs in batches", () => {
  const update = `WITH batch AS (
  SELECT id FROM amp_fixture WHERE seen IS NULL ORDER BY id LIMIT 500 FOR UPDATE
)
UPDATE amp_fixture f SET seen=true FROM batch WHERE f.id=batch.id`;
  const remaining = "SELECT count(*) FROM amp_fixture WHERE seen IS NULL";
  const both = (first: string, second = remaining) =>
    `-- migrate:batches\n-- comment\n${first};\n-- comment\n${second};\n`;
  assert.equal(batchedUpdate(`${update};\n${remaining};`), null);
  assert.deepEqual(batchedUpdate(both(update)), { update, remaining });
  for (const sql of [
    "-- migrate:batches\n",
    // Without a check, or with something else in its place.
    `-- migrate:batches\n${update};`,
    both(update, "DROP TABLE amp_fixture"),
    both(update, "SELECT id FROM amp_fixture"),
    `${both(update)}DROP TABLE amp_fixture;`,
    both("UPDATE amp_fixture SET seen=true"),
    both(update.replace("LIMIT 500 ", "")),
    // A batch of none, and one that passes over rows in use: each ends with
    // work left.
    both(update.replace("LIMIT 500", "LIMIT 0")),
    both(update.replace("LIMIT 500", "LIMIT 00")),
    both(update.replace("FOR UPDATE", "FOR UPDATE SKIP LOCKED")),
    both(update.replace("FOR UPDATE", "for update skip\n  locked")),
    both(update.replace("FOR UPDATE", "FOR UPDATE SKIP /* */ LOCKED")),
    both(update, `${remaining} LIMIT 0`),
  ])
    assert.throws(() => batchedUpdate(sql), /Unsupported/, sql);
});
