import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { signupNotice } from "../src/parent-followup/contracts.js";
import { registerParentFollowupRoutes } from "../src/parent-followup/routes.js";
import { completeSignup, createSignupIntent, signedUpFromGames } from "../src/parent-followup/repository.js";
import { COUNTS_PATH } from "../src/public-arcade/contracts.js";
import { publicArcadeReport } from "../src/public-arcade/report.js";
import { directoryFiles, loadShelf } from "../src/rewards/shelf.js";
import { buildApp } from "../src/server/app.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import { testManifest, writeTestShelf } from "./fixtures/arcade-shelf.js";

/* The public arcade's database side (docs/public-arcade.md): totals that
   name no visitor, and an account made from a game's ask, whose family
   starts with rewards on as its sign-up said. */

test(
  "the public arcade counts totals only, and an account from its ask starts on as every family does",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `amp_arcade_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    const files = writeTestShelf([
      testManifest("open-canyon", { public: true }),
      testManifest("house-canyon"),
    ]);
    const shelf = await loadShelf(directoryFiles(files.directory));
    const repository = new PostgresRepository(scoped.href, {});
    const db = repository.pool;
    const app = buildApp({
      repository,
      authenticate: async () => {
        throw new ApiError(401, "Sign in to continue");
      },
      publicArcade: { shelf, origins: [], earns: true, pool: db },
    });
    const origin = "https://amp.example";
    await registerParentFollowupRoutes(app, {
      pool: db,
      origin,
      authenticate: async () => "amp|nobody",
      enabled: true,
    });
    await app.ready();
    t.after(async () => {
      await app.close();
      await repository.close();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
      files.remove();
    });

    // ─── Counts ──────────────────────────────────────────────────────────────
    const count = (payload: object, agent = "Mozilla/5.0 (Macintosh) Safari/605.1.15") =>
      app.inject({
        method: "POST",
        url: COUNTS_PATH,
        headers: { "user-agent": agent },
        payload,
      });
    for (const payload of [
      { page: "games", what: "opened" },
      { page: "open-canyon", what: "opened" },
      { page: "open-canyon", what: "opened" },
      { page: "open-canyon", what: "started" },
      { page: "open-canyon", what: "asked", ask: "limit" },
      { page: "open-canyon", what: "taken", ask: "limit" },
      { page: "open-canyon", what: "asked", ask: "funds-esa" },
      { page: "open-canyon", what: "taken", ask: "funds-esa" },
      { page: "open-canyon", what: "taken", ask: "limit-plans" },
    ]) {
      const reply = await count(payload);
      assert.equal(reply.statusCode, 204, reply.body);
      assert.equal(reply.headers["set-cookie"], undefined);
    }
    // A crawler opening a page is not counted; a page that is not one of
    // these, or anything about a person, is refused.
    assert.equal((await count({ page: "games", what: "opened" }, "Googlebot/2.1")).statusCode, 204);
    for (const payload of [
      { page: "house-canyon", what: "opened" },
      { page: "games", what: "opened", visitorId: randomUUID() },
      { page: "games", what: "left" },
      { page: "open-canyon", what: "asked", ask: "someone" },
    ])
      assert.equal((await count(payload)).statusCode, 400, JSON.stringify(payload));
    const report = await publicArcadeReport(db, { days: 1 });
    assert.deepEqual(report.pages, [
      { page: "open-canyon", opened: 2, started: 1, asked: { "funds-esa": 1, limit: 1 }, taken: { "funds-esa": 1, limit: 1, "limit-plans": 1 } },
      { page: "games", opened: 1, started: 0, asked: {}, taken: {} },
    ]);
    // The table has no column that could hold who it was (16 CFR 312.2).
    assert.deepEqual(
      (
        await db.query(
          "SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name='amp_public_arcade_counts' ORDER BY ordinal_position",
          [schema],
        )
      ).rows.map((row) => row.column_name),
      ["day", "page", "what", "ask", "n"],
    );

    // ─── The account an ask leads to ─────────────────────────────────────────
    // An opt-out of sale and sharing (Global Privacy Control) drops an
    // entry kept for measurement. This one is what the parent asked for.
    for (const [entry, kept] of [
      ["pitch-arcade", "pitch-arcade"],
      ["openai-math-path", null],
    ] as const) {
      const reply = await app.inject({
        method: "POST",
        url: "/api/v1/parent-followup/intent",
        headers: { origin, "sec-gpc": "1" },
        payload: { newsletter: false, notice: signupNotice, entry },
      });
      assert.equal(reply.statusCode, 200, reply.body);
      const { rows } = await db.query(
        "DELETE FROM amp_parent_signup_intents RETURNING context->>'entry' AS entry",
      );
      assert.deepEqual(rows, [{ entry: kept }]);
    }
    // A browser that once clicked an ad: a sign-up from the games is tied to
    // neither the click nor any label, whatever the request brings.
    const click = "c".repeat(64);
    const digest = createHash("sha256").update(click).digest("hex");
    await db.query(
      `INSERT INTO amp_ad_click_journeys(id,token_digest,expires_at) VALUES($1,$2,now()+interval '1 day')`,
      [randomUUID(), digest],
    );
    for (const fromGames of [undefined, true] as const) {
      const reply = await app.inject({
        method: "POST",
        url: "/api/v1/parent-followup/intent",
        headers: { origin, cookie: `__Host-amp-acquisition=${click}` },
        payload: {
          newsletter: false,
          notice: signupNotice,
          entry: "pitch-try",
          campaign: { campaign: "free-search", source: "google", medium: "cpc" },
          analytics: { clientId: "1.2", sessionId: 3 },
          ...(fromGames ? { fromGames } : {}),
        },
      });
      assert.equal(reply.statusCode, 200, reply.body);
      const { rows } = await db.query(
        `DELETE FROM amp_parent_signup_intents RETURNING acquisition_journey_id IS NOT NULL AS clicked,
           context ? 'campaign' AS campaign,context ? 'analytics' AS analytics,context->>'entry' AS entry`,
      );
      assert.deepEqual(rows, [
        { clicked: !fromGames, campaign: !fromGames, analytics: !fromGames, entry: "pitch-try" },
      ]);
    }
    // The account that sign-up makes, and its joining the study after.
    for (const fromGames of [undefined, true] as const) {
      const id = randomUUID();
      const token = await createSignupIntent(
        db,
        { newsletter: false, notice: signupNotice, entry: "pitch-try", ...(fromGames ? { fromGames } : {}) },
        `__Host-amp-acquisition=${click}`,
      );
      await db.query(
        'INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt") VALUES($1,\'Parent\',$2,true,now())',
        [id, `${id}@arcade.example`],
      );
      await completeSignup(db, `amp.parent-signup=${token}`, id);
      const { rows } = await db.query(
        "SELECT acquisition_journey_id IS NOT NULL AS clicked FROM amp_parent_followups WHERE user_id=$1",
        [id],
      );
      assert.deepEqual(rows, [{ clicked: !fromGames }]);
      assert.equal(await signedUpFromGames(db, `amp|${id}`), !!fromGames);
      // The click is free again for the next account.
      await db.query("UPDATE amp_ad_click_journeys SET account_id=NULL WHERE token_digest=$1", [digest]);
    }
    const family = async (entry: "pitch-arcade" | "pitch-try") => {
      const id = randomUUID();
      // The intent is recorded before the account it is for.
      const token = await createSignupIntent(db, { newsletter: false, notice: signupNotice, entry });
      await db.query(
        'INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt") VALUES($1,\'Parent\',$2,true,now())',
        [id, `${id}@arcade.example`],
      );
      await completeSignup(db, `amp.parent-signup=${token}`, id);
      const account = `amp|${id}`;
      await repository.create(account, "Rowan", 2016);
      return (
        await db.query<{ class_id: string; enabled: boolean | null }>(
          `SELECT f.class_id,s.enabled FROM amp_families f
           LEFT JOIN amp_reward_class_settings s ON s.class_id=f.class_id
           WHERE f.account_id=$1`,
          [account],
        )
      ).rows[0]!;
    };
    // Starts are on (migration 0207): its family starts on as every family
    // does, and nothing is stored for it.
    assert.equal((await family("pitch-arcade")).enabled, null);
    assert.equal((await family("pitch-try")).enabled, null);
    // With starts turned off again (the way back, docs/rewards-switch-on.md),
    // an "on" is stored for a family from the public games, and for no other.
    await db.query("UPDATE amp_rewards_start SET enabled=false");
    try {
      assert.equal((await family("pitch-arcade")).enabled, true);
      assert.equal((await family("pitch-try")).enabled, null, "anyone else's family starts with rewards off");
    } finally {
      await db.query("UPDATE amp_rewards_start SET enabled=true");
    }
    // Two accounts came from the arcade's ask: one with starts on, one off.
    const after = await publicArcadeReport(db, { days: 1 });
    assert.equal(after.accounts, 2);
    assert.equal(after.practised, 0);

    // ─── Signed-out play writes nothing about a learner ──────────────────────
    for (const table of ["amp_reward_ledger", "amp_reward_sessions", "amp_funnel_visitors"])
      assert.equal(
        (await db.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n,
        0,
        table,
      );
  },
);
