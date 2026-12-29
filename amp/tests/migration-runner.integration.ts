import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Pool } from "pg";
import { migrate, supersededChecksums } from "../scripts/migrate.js";
import { SchoolRepository } from "../src/schools/repository.js";

/* The migration runner against a real database: level practice's lock
   profile, receipts of rewritten files, concurrent index builds that wait
   for older transactions, and a connection lost mid-run. */

const enabled = { skip: !process.env.AMP_TEST_DATABASE_URL };

/** A database of its own, dropped at the end. The migration lock and what a
 * concurrent index build waits for reach across a whole database: in one
 * shared with the other test files, a transaction held open here and another
 * file's migration would wait for each other for ever. */
async function database(run: (url: string, db: Pool) => Promise<void>) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  const admin = new Pool({ connectionString: url, max: 1 });
  const name = `amp_runner_${randomUUID().replaceAll("-", "")}`;
  const own = new URL(url);
  own.pathname = `/${name}`;
  try {
    await admin.query(`CREATE DATABASE ${name}`);
    const db = new Pool({ connectionString: own.href, max: 4 });
    db.on("error", () => undefined);
    try {
      await run(own.href, db);
    } finally {
      await db.end();
      await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    }
  } finally {
    await admin.end();
  }
}
/** The same, with every migration applied. */
const migrated = (run: (url: string, db: Pool) => Promise<void>) =>
  database(async (url, db) => {
    await migrate(url);
    await run(url, db);
  });

/** Forget the level practice index, as if 0137 had not run yet. */
async function withoutLevelIndex(db: Pool) {
  await db.query("DROP INDEX amp_learners_one_level_practice_idx");
  await db.query(
    "DELETE FROM amp_migrations WHERE name='0137-level-practice-index.sql'",
  );
}
const levelIndex = async (db: Pool) =>
  (
    await db.query<{ indisvalid: boolean; indisunique: boolean }>(
      "SELECT indisvalid,indisunique FROM pg_index WHERE indexrelid=to_regclass('amp_learners_one_level_practice_idx')",
    )
  ).rows[0];

test(
  "level practice adds its check without validating under the exclusive lock, then validates it and builds a unique index concurrently",
  enabled,
  async () => {
    const files = await Promise.all(
      [
        "0135-level-practice.sql",
        "0136-level-practice-validate.sql",
        "0137-level-practice-index.sql",
      ].map((name) =>
        readFile(new URL(`../migrations/${name}`, import.meta.url), "utf8"),
      ),
    );
    assert.match(
      files[0]!,
      /CHECK \(level_practice IS NULL OR simulation\) NOT VALID;/,
    );
    assert.doesNotMatch(files[0]!, /CREATE (UNIQUE )?INDEX/);
    assert.match(
      files[1]!,
      /VALIDATE CONSTRAINT amp_learners_level_practice_simulation/,
    );
    assert.match(files[2]!, /^-- migrate:concurrent-indexes\n/);
    await migrated(async (_url, db) => {
      assert.equal(
        (
          await db.query(
            "SELECT convalidated FROM pg_constraint WHERE conname='amp_learners_level_practice_simulation'",
          )
        ).rows[0]?.convalidated,
        true,
      );
      assert.deepEqual(await levelIndex(db), {
        indisvalid: true,
        indisunique: true,
      });
      await db.query(
        `INSERT INTO amp_learners(id,account_id,name,adult,simulation,level_practice)
         VALUES('level-a','amp|level','Level',true,true,'{"grade":4}')`,
      );
      await assert.rejects(
        db.query(
          `INSERT INTO amp_learners(id,account_id,name,adult,simulation,level_practice)
           VALUES('level-b','amp|level','Level',true,true,'{"grade":5}')`,
        ),
        /amp_learners_one_level_practice_idx/,
      );
      await assert.rejects(
        db.query(
          `INSERT INTO amp_learners(id,account_id,name,adult,simulation,level_practice)
           VALUES('level-c','amp|other','Real',true,false,'{"grade":5}')`,
        ),
        /amp_learners_level_practice_simulation/,
      );
    });
  },
);

test(
  "a database that applied the earlier level practice file keeps its schema and takes the new receipt",
  enabled,
  () =>
    migrated(async (url, db) => {
      const receipt = async () =>
        (
          await db.query(
            "SELECT checksum FROM amp_migrations WHERE name='0135-level-practice.sql'",
          )
        ).rows[0]?.checksum;
      const current = await receipt();
      // Its receipt, under the oldest of its earlier names.
      await db.query(
        "UPDATE amp_migrations SET name='0132-level-practice.sql',checksum=$1 WHERE name='0135-level-practice.sql'",
        [supersededChecksums["0135-level-practice.sql"]![0]],
      );
      await migrate(url);
      assert.equal(await receipt(), current);
      assert.deepEqual(await levelIndex(db), {
        indisvalid: true,
        indisunique: true,
      });
      // Any other content is still refused.
      await db.query(
        "UPDATE amp_migrations SET checksum='changed' WHERE name='0135-level-practice.sql'",
      );
      await assert.rejects(
        migrate(url),
        /Applied migration changed: 0135-level-practice.sql/,
      );
    }),
);

test(
  "a concurrent index build waits for an older writer beyond the lock timeout",
  enabled,
  () =>
    migrated(async (url, db) => {
      await withoutLevelIndex(db);
      const writer = await db.connect();
      try {
        await writer.query("BEGIN");
        await writer.query(
          "INSERT INTO amp_learners(id,account_id,name) VALUES('writer','amp|writer','Writer')",
        );
        // Ends well after every retry of a 100 ms lock timeout gave up.
        const commit = new Promise((resolve) => setTimeout(resolve, 2500)).then(
          () => writer.query("COMMIT"),
        );
        await migrate(url, { lockTimeoutMs: 100 });
        await commit;
      } finally {
        writer.release();
      }
      assert.deepEqual(await levelIndex(db), {
        indisvalid: true,
        indisunique: true,
      });
    }),
);

test(
  "a connection lost mid-run reports its own error and releases the pool",
  enabled,
  () =>
    migrated(async (url, db) => {
      await withoutLevelIndex(db);
      const writer = await db.connect();
      try {
        await writer.query("BEGIN");
        await writer.query(
          "INSERT INTO amp_learners(id,account_id,name) VALUES('writer','amp|writer','Writer')",
        );
        // Listen before the connection ends: the error can arrive while the
        // query that ended it is still answering, and a rejection nobody
        // handles yet fails the test.
        const lost = assert.rejects(
          migrate(url),
          (error: { code?: string }) => {
            assert.equal(error.code, "57P01");
            return true;
          },
        );
        // The runner is waiting for the writer: end its connection. Only this
        // test's runner: another file building the same index in its own
        // database must not be ended.
        let terminated = 0;
        // Up to a minute: a busy CI machine took more than five seconds.
        for (let i = 0; i < 1200 && !terminated; i++) {
          await new Promise((resolve) => setTimeout(resolve, 50));
          terminated = (
            await db.query(
              `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
               WHERE datname=current_database() AND state='active'
                 AND query LIKE 'CREATE UNIQUE INDEX CONCURRENTLY amp_learners_one_level_practice_idx%'
                 AND pid<>pg_backend_pid()`,
            )
          ).rowCount!;
        }
        assert.equal(terminated, 1);
        await lost;
        await writer.query("ROLLBACK");
      } finally {
        writer.release();
      }
      // The lost session's lock went with it: the next run completes.
      await migrate(url);
      assert.deepEqual(await levelIndex(db), {
        indisvalid: true,
        indisunique: true,
      });
    }),
);

test(
  "runners started together on a fresh database all finish: a waiting runner never blocks the concurrent index builds of the one migrating",
  enabled,
  () =>
    database(async (url, db) => {
      const results = await Promise.allSettled(
        Array.from({ length: 4 }, () => migrate(url)),
      );
      const failed = results.filter((r) => r.status === "rejected");
      assert.deepEqual(
        failed.map((r) => String((r as PromiseRejectedResult).reason)),
        [],
      );
      assert.equal((await levelIndex(db))?.indisvalid, true);
    }),
);

test(
  "turning starts on (docs/rewards-switch-on.md): each batch commits, readers never wait, and a stopped run goes on",
  enabled,
  async () =>
    migrated(async (url, db) => {
      // The database as it was before starts were turned on: the two files
      // not yet run, the switch off. 0204 to 0206 change no row; these stand
      // for the stored starts.
      await db.query(
        "DELETE FROM amp_migrations WHERE name IN ('0207-rewards-start-on.sql','0208-unchosen-arcade-families.sql')",
      );
      await db.query("UPDATE amp_rewards_start SET enabled=false");
      const schools = new SchoolRepository(db);
      const classes: string[] = [];
      for (let index = 0; index < 3; index++) {
        const user = randomUUID();
        await db.query(
          `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
           VALUES($1,'Fixture',$2,true,now(),now())`,
          [user, `${user}@runner.example`],
        );
        await db.query(
          "INSERT INTO amp_parent_followups(user_id,email,notice_version,unsubscribe_token,entry_label) VALUES($1,$2,'fixture',$1,'pitch-arcade')",
          [user, `${user}@runner.example`],
        );
        const org = (
          await schools.createOrg({
            kind: "school",
            name: "Fixture",
            timezone: "UTC",
          })
        ).id;
        const klass = (await schools.createClass(org, { name: "Fixture" })).id;
        await db.query(
          "INSERT INTO amp_families(account_id,org_id,class_id) VALUES($1,$2,$3)",
          [`amp|${user}`, org, klass],
        );
        await db.query(
          "INSERT INTO amp_reward_class_settings(class_id,enabled) VALUES($1,true)",
          [klass],
        );
        classes.push(klass);
      }
      classes.sort();
      const stored = async () =>
        (
          await db.query(
            "SELECT enabled FROM amp_reward_class_settings ORDER BY class_id",
          )
        ).rows.map((row) => row.enabled);
      const directory = await mkdtemp(join(tmpdir(), "amp-starts-"));
      const files = [
        ...(
          await readFile(
            new URL("../docs/rewards-switch-on.md", import.meta.url),
            "utf8",
          )
        ).matchAll(/^`(\d{4}-[a-z-]+\.sql)`:\n\n```sql\n([\s\S]*?)^```$/gm),
      ];
      assert.equal(files.length, 2);
      for (const [, name, sql] of files)
        await writeFile(
          join(directory, name!),
          sql!.replace("LIMIT 500", "LIMIT 1"),
        );
      const run = () =>
        migrate(url, {
          lockTimeoutMs: 100,
          directory: pathToFileURL(`${directory}/`),
        });
      const holder = await db.connect();
      try {
        // Someone is changing the last class's settings, and doesn't finish.
        await holder.query("BEGIN");
        await holder.query(
          "SELECT 1 FROM amp_reward_class_settings WHERE class_id=$1 FOR UPDATE",
          [classes[2]],
        );
        const stopped = run().then(
          () => "finished",
          (error: { code?: string }) => error.code,
        );
        let done = false;
        void stopped.then(() => (done = true));
        while (!done) {
          const started = Date.now();
          await stored();
          assert.ok(Date.now() - started < 1000, "a reader waited");
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        assert.equal(await stopped, "55P03");
        assert.deepEqual(await stored(), [null, null, true]);
        await holder.query("COMMIT");
        await run();
        assert.deepEqual(await stored(), [null, null, null]);
        await run();
        assert.deepEqual(
          (await db.query("SELECT enabled FROM amp_rewards_start")).rows,
          [{ enabled: true }],
        );
      } finally {
        await holder.query("ROLLBACK");
        holder.release();
        await rm(directory, { recursive: true });
      }
    }),
);

test(
  "a batched migration that can't finish stops with an error and no receipt, and goes on once it can",
  { ...enabled, timeout: 60_000 },
  async () =>
    migrated(async (url, db) => {
      await db.query(
        "CREATE TABLE amp_fixture AS SELECT id,NULL::boolean AS seen FROM generate_series(1,5) id",
      );
      const directory = await mkdtemp(join(tmpdir(), "amp-batches-"));
      const name = "9999-fixture.sql";
      const run = async (
        set: string,
        { where = "seen IS NULL", left = "seen IS NULL" } = {},
      ) => {
        await writeFile(
          join(directory, name),
          `-- migrate:batches
WITH batch AS (
  SELECT id FROM amp_fixture WHERE ${where} ORDER BY id LIMIT 2 FOR UPDATE
)
UPDATE amp_fixture f SET seen=${set} FROM batch WHERE f.id=batch.id;
SELECT count(*) FROM amp_fixture WHERE ${left};
`,
        );
        await migrate(url, { directory: pathToFileURL(`${directory}/`) });
      };
      const state = async () => ({
        left: (
          await db.query(
            "SELECT count(*)::int AS n FROM amp_fixture WHERE seen IS NULL",
          )
        ).rows[0].n,
        done: (
          await db.query("SELECT 1 FROM amp_migrations WHERE name=$1", [name])
        ).rowCount,
      });
      try {
        // Rows it matches but doesn't change would match for ever.
        await assert.rejects(run("NULL"), /no progress/);
        assert.deepEqual(await state(), { left: 5, done: 0 });
        // No row is left for the batch, and the check still finds some.
        await assert.rejects(
          run("true", { where: "seen IS NULL AND id<4" }),
          /no progress/,
        );
        assert.deepEqual(await state(), { left: 2, done: 0 });
        // The check finds none, and the batch still does.
        await assert.rejects(
          run("NULL", { left: "seen IS NULL AND id>5" }),
          /no progress/,
        );
        assert.deepEqual(await state(), { left: 2, done: 0 });
        await run("true");
        assert.deepEqual(await state(), { left: 0, done: 1 });
      } finally {
        await rm(directory, { recursive: true });
      }
    }),
);
