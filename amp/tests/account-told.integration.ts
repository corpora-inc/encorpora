import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { deleteAccount } from "../src/account/delete-account.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { buildApp } from "../src/server/app.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";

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
    await deleteAccount(db, { accountId: first, via: "self", commit: true });
    assert.equal(
      (
        await db.query("SELECT 1 FROM amp_account_told WHERE account_id=$1", [
          first,
        ])
      ).rowCount,
      0,
    );
  },
);
