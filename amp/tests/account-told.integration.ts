import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { deleteAccount } from "../src/account/delete-account.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { buildApp } from "../src/server/app.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import { turnStarts } from "./helpers/rewards-start.js";

/* What an account is told once (migration 0205, src/account/told.ts): kept
   with the account, read by /me on every device, and gone with it. */
test(
  "that games are on is told once to an account, on whichever device",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `amp_told_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    await turnStarts(admin, true, schema);
    const repository = new PostgresRepository(scoped.href);
    const db = repository.pool;
    const accounts = new Set<string>();
    const authenticate = async (request: {
      headers: { authorization?: string };
    }) => {
      const bearer = request.headers.authorization?.replace(/^Bearer /, "");
      if (!bearer || !accounts.has(bearer))
        throw new ApiError(401, "Sign in to continue");
      return bearer;
    };
    const app = buildApp({ repository, authenticate });
    await registerFamilyRoutes(app, { pool: db, authenticate });
    await app.ready();
    t.after(async () => {
      await app.close();
      await repository.close();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });
    const signUp = async () => {
      const id = randomUUID();
      await db.query(
        `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
         VALUES($1,'Parent',$2,true,now(),now())`,
        [id, `${id}@told.example`],
      );
      accounts.add(`amp|${id}`);
      return `amp|${id}`;
    };
    const told = async (account: string) =>
      (
        await app.inject({
          method: "GET",
          url: "/api/v1/me",
          headers: { authorization: `Bearer ${account}` },
        })
      ).json().gamesTold;
    const tell = (account: string | null, payload: object) =>
      app.inject({
        method: "POST",
        url: "/api/v1/me/told",
        payload,
        headers: account ? { authorization: `Bearer ${account}` } : {},
      });
    const [first, other] = [await signUp(), await signUp()];
    assert.equal(await told(first), undefined);
    assert.equal((await tell(null, { notice: "games" })).statusCode, 401);
    assert.equal((await tell(first, { notice: "else" })).statusCode, 400);
    // Twice (two tabs at once) is once.
    for (const _ of [1, 2])
      assert.equal((await tell(first, { notice: "games" })).statusCode, 200);
    assert.equal(await told(first), true);
    // Another account, the second parent's say, has not seen it.
    assert.equal(await told(other), undefined);
    const kept = async (account: string) =>
      (
        await db.query("SELECT 1 FROM amp_account_told WHERE account_id=$1", [
          account,
        ])
      ).rowCount;
    await deleteAccount(db, { accountId: first, via: "self", commit: true });
    assert.equal(await kept(first), 0);
    // A page still open on it says so late: refused, and nothing is kept.
    const late = await tell(first, { notice: "games" });
    assert.equal(late.statusCode, 404, late.body);
    assert.equal(await kept(first), 0);
    // Said while the deletion runs: it waits for it, and is refused the same.
    const leaving = await signUp();
    const deleting = await db.connect();
    try {
      await deleting.query("BEGIN");
      await deleting.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
        [leaving],
      );
      await deleting.query("DELETE FROM amp_account_told WHERE account_id=$1", [
        leaving,
      ]);
      const during = tell(leaving, { notice: "games" });
      for (let tries = 0; ; tries++) {
        const { rows } = await deleting.query(
          "SELECT 1 FROM pg_stat_activity WHERE pg_backend_pid()=ANY(pg_blocking_pids(pid))",
        );
        if (rows.length) break;
        assert.ok(tries < 200, "it never waited for the deletion");
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      await deleting.query(
        "INSERT INTO amp_account_deletions(id,account_id,via,counts) VALUES($1,$2,'self','{}')",
        [randomUUID(), leaving],
      );
      await deleting.query("COMMIT");
      assert.equal((await during).statusCode, 404);
    } finally {
      deleting.release();
    }
    assert.equal(await kept(leaving), 0);
    // The same with the deletion itself, however the two fall.
    for (let pair = 0; pair < 8; pair++) {
      const account = await signUp();
      await Promise.all([
        deleteAccount(db, { accountId: account, via: "self", commit: true }),
        ...Array.from({ length: 4 }, () => tell(account, { notice: "games" })),
      ]);
      assert.equal(await kept(account), 0);
    }
  },
);
