import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { buildApp } from "../src/server/app.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import {
  completeSignup,
  createSignupIntent,
} from "../src/parent-followup/repository.js";
import { signupNotice } from "../src/parent-followup/contracts.js";
import {
  accountFundedProgram,
  rememberInvoiceProgram,
} from "../src/account/program.js";
import { deleteAccount } from "../src/account/delete-account.js";

/* The education-funds program an account pays with (migration 0161,
   src/account/program.ts): learned from the sign-up's arrival, replaced by
   a claimed invoice, chosen on Plans, read by /me, and gone with the
   account. Every name here is made up. */
const database = { skip: !process.env.AMP_TEST_DATABASE_URL };

async function fixture(t: TestContext) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  const schema = `amp_program_${randomUUID().replaceAll("-", "")}`;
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
    const signedIn = request.headers.authorization?.replace(/^Bearer /, "");
    if (!signedIn || !accounts.has(signedIn))
      throw new ApiError(401, "Sign in to continue");
    return signedIn;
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
  /** A new account, signed up through the pitch with this program. */
  const signUp = async (program?: "ar-efa" | "az-esa" | "nh-efa") => {
    const id = randomUUID();
    await db.query(
      `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
       VALUES($1,'Parent',$2,true,now(),now())`,
      [id, `${id}@program.example`],
    );
    const token = await createSignupIntent(db, {
      ...(program ? { program } : {}),
      newsletter: true,
      notice: signupNotice,
    });
    await completeSignup(db, `amp.parent-signup=${token}`, id);
    accounts.add(`amp|${id}`);
    return { id, account: `amp|${id}` };
  };
  /** A later sign-in through another program's ad. */
  const signInFrom = async (id: string, program: "ar-efa" | "nh-efa") => {
    const token = await createSignupIntent(db, {
      program,
      newsletter: true,
      notice: signupNotice,
    });
    await completeSignup(db, `amp.parent-signup=${token}`, id);
  };
  const as = (account: string) => ({ authorization: `Bearer ${account}` });
  const me = async (account: string) => {
    const reply = await app.inject({
      method: "GET",
      url: "/api/v1/me",
      headers: as(account),
    });
    assert.equal(reply.statusCode, 200, reply.body);
    return reply.json();
  };
  const choose = (account: string | null, payload: unknown) =>
    app.inject({
      method: "PUT",
      url: "/api/v1/me/funded-program",
      payload: payload as object,
      headers: account ? as(account) : {},
    });
  return { db, signUp, signInFrom, me, choose };
}

test("the account keeps the program it arrived with", database, async (t) => {
  const { signUp, signInFrom, me } = await fixture(t);
  const arizona = await signUp("az-esa");
  assert.deepEqual((await me(arizona.account)).fundedProgram, {
    id: "az-esa",
    source: "arrival",
  });
  // Signing in later through another program's ad changes nothing.
  await signInFrom(arizona.id, "nh-efa");
  assert.deepEqual((await me(arizona.account)).fundedProgram, {
    id: "az-esa",
    source: "arrival",
  });
  // Arriving without a program, nothing is known.
  const card = await signUp();
  assert.equal((await me(card.account)).fundedProgram, null);
});

test(
  "a claimed invoice replaces an arrival, never the account's own choice",
  database,
  async (t) => {
    const { db, signUp, me, choose } = await fixture(t);
    const parent = await signUp("ar-efa");
    await rememberInvoiceProgram(db, parent.account, "nh-efa");
    assert.deepEqual((await me(parent.account)).fundedProgram, {
      id: "nh-efa",
      source: "invoice",
    });
    // The account's own "none" stands against a later invoice and arrival.
    const reply = await choose(parent.account, { program: null });
    assert.equal(reply.statusCode, 200, reply.body);
    assert.deepEqual(reply.json(), {
      fundedProgram: { id: null, source: "account" },
    });
    await rememberInvoiceProgram(db, parent.account, "az-esa");
    assert.deepEqual((await me(parent.account)).fundedProgram, {
      id: null,
      source: "account",
    });
    assert.equal(await accountFundedProgram(db, parent.account), null);
    // And a program it chooses is what other code reads.
    await choose(parent.account, { program: "az-esa" });
    assert.equal(await accountFundedProgram(db, parent.account), "az-esa");
  },
);

test(
  "choosing a program needs a signed-in account and a known program",
  database,
  async (t) => {
    const { signUp, choose } = await fixture(t);
    const parent = await signUp();
    assert.equal((await choose(null, { program: "az-esa" })).statusCode, 401);
    assert.equal(
      (await choose(parent.account, { program: "tx-esa" })).statusCode,
      400,
    );
    assert.equal(
      (await choose(parent.account, { program: "az-esa", extra: 1 }))
        .statusCode,
      400,
    );
  },
);

test(
  "the operator's classification decides which asks an account sees",
  database,
  async (t) => {
    const { db, signUp, me } = await fixture(t);
    const classify = async (id: string, category: string) =>
      db.query(
        `INSERT INTO amp_account_classifications(user_id,category,note) VALUES($1,$2,'Synthetic')
         ON CONFLICT(user_id) DO UPDATE SET category=excluded.category`,
        [id, category],
      );
    const parent = await signUp();
    assert.equal((await me(parent.account)).account.asks, undefined);
    await classify(parent.id, "prospect");
    assert.equal((await me(parent.account)).account.asks, undefined);
    await classify(parent.id, "internal");
    assert.equal((await me(parent.account)).account.asks, "none");
    await classify(parent.id, "friends_family");
    assert.equal((await me(parent.account)).account.asks, "none");
    await classify(parent.id, "school_staff");
    assert.equal((await me(parent.account)).account.asks, "school");
  },
);

test(
  "the program is deleted with the account",
  database,
  async (t) => {
    const { db, signUp } = await fixture(t);
    const parent = await signUp("nh-efa");
    const kept = async () =>
      Number(
        (
          await db.query(
            "SELECT count(*) n FROM amp_account_programs WHERE account_id=$1",
            [parent.account],
          )
        ).rows[0].n,
      );
    assert.equal(await kept(), 1);
    await deleteAccount(db, {
      accountId: parent.account,
      via: "self",
      commit: true,
    });
    assert.equal(await kept(), 0);
  },
);
