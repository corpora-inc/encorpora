import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { FamilyRepository } from "../src/family/repository.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { generateProblem } from "../src/math/engine.js";
import { catalogItem } from "../src/rewards/catalog.js";
import { assignRewardPolicy } from "../src/rewards/store.js";
import {
  registerSchoolRoutes,
  type SchoolServices,
} from "../src/schools/routes.js";
import { buildApp } from "../src/server/app.js";
import { refuseStudentTokens } from "../src/server/auth.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";

/* The reward economy (docs/rewards.md): off by default, a class's teacher or
   a family's parent turns it on, answers pay once, spending is checked and
   atomic, a visit runs on the server's clock, and game time has a daily cap.
   Every name here is made up. */
test(
  "rewards: flag, earning, spending, visits, games, controls and privacy",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `amp_rewards_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    const learning = new PostgresRepository(scoped.href);
    const db = learning.pool;
    const authenticate = refuseStudentTokens(async (request) => {
      const header = request.headers.authorization;
      if (header?.startsWith("Bearer amp|")) return header.slice(7);
      throw new ApiError(401, "Sign in to continue");
    });
    const app = buildApp({ repository: learning, authenticate });
    await registerFamilyRoutes(app, { pool: db, authenticate });
    // Open everywhere (AMP_REWARDS=all), unless a test narrows it.
    const services: SchoolServices = {
      secret: randomUUID(),
      origin: "",
      rewards: "all",
    };
    await registerSchoolRoutes(app, { pool: db, authenticate, services });
    await app.ready();
    t.after(async () => {
      await app.close();
      await learning.close();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });

    const as = (credential: string) => ({
      authorization: `Bearer ${credential}`,
    });
    const get = (path: string, credential: string) =>
      app.inject({ method: "GET", url: path, headers: as(credential) });
    const post = (path: string, credential: string, payload: object = {}) =>
      app.inject({
        method: "POST",
        url: path,
        headers: as(credential),
        payload,
      });
    const user = async (name: string) => {
      const id = randomUUID();
      await db.query(
        `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
         VALUES($1,$2,$3,true,now(),now())`,
        [id, name, `${id}@rewards.example`],
      );
      const account = `amp|${id}`;
      await db.query(
        "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,'policy','verified','fixture-proof')",
        [account],
      );
      return account;
    };
    const family = async (parentName: string, childName: string) => {
      const parent = await user(parentName);
      const child = await post("/api/v1/learners", parent, {
        name: childName,
        birthYear: 2016,
      });
      assert.equal(child.statusCode, 201, child.body);
      const learnerId = child.json().id as string;
      await db.query(
        `INSERT INTO amp_grants(id,learner_id,channel,external_order_id,status,starts_at,ends_at)
         VALUES($1,$2,'stripe',$1,'active',now()-interval '1 day',now()+interval '300 days')`,
        [`fixture:${learnerId}`, learnerId],
      );
      const row = (
        await db.query(
          "SELECT c.id,c.join_code FROM amp_families f JOIN amp_classes c ON c.id=f.class_id WHERE f.account_id=$1",
          [parent],
        )
      ).rows[0];
      return {
        parent,
        learnerId,
        classId: row.id as string,
        code: row.join_code as string,
      };
    };
    const rewardRows = async (learnerId: string) =>
      (
        await db.query(
          `SELECT (SELECT count(*) FROM amp_reward_ledger WHERE learner_id=$1)
            +(SELECT count(*) FROM amp_reward_inventory WHERE learner_id=$1)
            +(SELECT count(*) FROM amp_reward_equipped WHERE learner_id=$1)
            +(SELECT count(*) FROM amp_market_visits WHERE learner_id=$1)
            +(SELECT count(*) FROM amp_game_sessions WHERE learner_id=$1) AS n`,
          [learnerId],
        )
      ).rows[0].n as string;
    const ledger = async (learnerId: string) =>
      (
        await db.query(
          "SELECT amount,reason,source_id,policy_version FROM amp_reward_ledger WHERE learner_id=$1 ORDER BY created_at,id",
          [learnerId],
        )
      ).rows as {
        amount: number;
        reason: string;
        source_id: string;
        policy_version: string;
      }[];
    /** Points for setup, as answers would have paid them. */
    const seed = async (learnerId: string, points: number) => {
      for (let i = 0; i < points; i++)
        await db.query(
          `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version)
           VALUES($1,$2,1,'correct',$3,'rewards-default-v1')`,
          [randomUUID(), learnerId, `seed:${randomUUID()}`],
        );
    };
    /** A problem served to the learner, ready to answer, served a while ago
     * (and their last answer too) so the pace floor does not trip. */
    const serve = async (account: string, learnerId: string, settle = true) => {
      const problem = generateProblem("add-within-20", randomUUID());
      await learning.transaction(account, learnerId, (tx) =>
        tx.saveProblem(problem),
      );
      if (settle) {
        await db.query(
          "UPDATE amp_instances SET created_at=created_at-interval '1 minute' WHERE learner_id=$1",
          [learnerId],
        );
        await db.query(
          "UPDATE amp_attempts SET created_at=created_at-interval '1 minute' WHERE learner_id=$1",
          [learnerId],
        );
      }
      return problem;
    };
    const answer = async (
      account: string,
      learnerId: string,
      options: { correct?: boolean; settle?: boolean; hint?: boolean } = {},
    ) => {
      const problem = await serve(account, learnerId, options.settle ?? true);
      if (options.hint) {
        const hint = await post(
          `/api/v1/learners/${learnerId}/hints`,
          account,
          {
            problemId: problem.public.id,
          },
        );
        assert.equal(hint.statusCode, 200, hint.body);
      }
      const payload = {
        problemId: problem.public.id,
        requestId: randomUUID(),
        response:
          options.correct === false
            ? String(Number(problem.answer) + 1)
            : problem.answer,
      };
      const response = await post(
        `/api/v1/learners/${learnerId}/attempts`,
        account,
        payload,
      );
      assert.equal(response.statusCode, 200, response.body);
      return { payload, body: response.json(), problem };
    };
    const rewards = (learnerId: string) =>
      `/api/v1/learners/${learnerId}/rewards`;
    const settings = (classId: string) =>
      `/api/v1/school/classes/${classId}/rewards`;

    const maya = await family("Marisol Fixture", "Maya");
    const kai = await family("Kofi Fixture", "Kai");

    await t.test(
      "off by default: nothing changes and nothing is written",
      async () => {
        const first = await answer(maya.parent, maya.learnerId);
        assert.equal(first.body.correct, true);
        assert.equal("reward" in first.body, false, "the answer is unchanged");
        await answer(maya.parent, maya.learnerId, { correct: false });
        const state = await get(rewards(maya.learnerId), maya.parent);
        assert.equal(state.statusCode, 200, state.body);
        assert.deepEqual(state.json(), { enabled: false });
        for (const [path, body] of [
          [`${rewards(maya.learnerId)}/visit`, {}],
          [
            `${rewards(maya.learnerId)}/purchases`,
            { requestId: randomUUID(), itemId: "top-stripes" },
          ],
          [
            `${rewards(maya.learnerId)}/games`,
            { requestId: randomUUID(), gameId: "placeholder-game", minutes: 1 },
          ],
        ] as const) {
          const refused = await post(path, maya.parent, body);
          assert.equal(refused.statusCode, 409, path);
          assert.equal(refused.json().error, "rewards-off");
        }
        assert.equal(await rewardRows(maya.learnerId), "0");
        const classSettings = await get(settings(maya.classId), maya.parent);
        assert.equal(classSettings.statusCode, 200, classSettings.body);
        assert.equal(classSettings.json().available, true);
        assert.equal(classSettings.json().settings.enabled, false);
        assert.equal(classSettings.json().canEdit, true);
        assert.deepEqual(
          classSettings
            .json()
            .students.map((s: { name: string; leftOff: boolean }) => [
              s.name,
              s.leftOff,
            ]),
          [["Maya", false]],
        );
      },
    );

    await t.test(
      "not open to a class (AMP_REWARDS): its adults see nothing and change nothing",
      async () => {
        const report = `${settings(maya.classId)}/students?from=2026-01-01&to=2026-12-31`;
        const person = (await get(settings(maya.classId), maya.parent)).json()
          .students[0].id as string;
        try {
          for (const rewards of [undefined, new Set([kai.classId])]) {
            services.rewards = rewards;
            const closed = await get(settings(maya.classId), maya.parent);
            assert.equal(closed.statusCode, 200, closed.body);
            assert.deepEqual(closed.json(), { available: false });
            for (const response of [
              await post(settings(maya.classId), maya.parent, {
                enabled: true,
              }),
              await post(
                `${settings(maya.classId)}/students/${person}`,
                maya.parent,
                {
                  leftOff: true,
                },
              ),
              await get(report, maya.parent),
            ])
              assert.equal(response.statusCode, 404, response.body);
          }
          assert.equal(
            (
              await db.query(
                "SELECT count(*)::int AS n FROM amp_reward_class_settings WHERE class_id=$1",
                [maya.classId],
              )
            ).rows[0].n,
            0,
            "nothing was written",
          );
          // Listed by its family's org: open to the family's class.
          const org = (
            await db.query("SELECT org_id FROM amp_classes WHERE id=$1", [
              maya.classId,
            ])
          ).rows[0].org_id as string;
          services.rewards = new Set([org]);
          assert.equal(
            (await get(settings(maya.classId), maya.parent)).json().available,
            true,
          );
          assert.equal(
            (await get(settings(kai.classId), kai.parent)).json().available,
            false,
          );
        } finally {
          services.rewards = "all";
        }
      },
    );

    let mayaToken = "";
    await t.test(
      "only the class's own teacher or parent changes its controls",
      async () => {
        // Another family's parent reaches neither the settings nor the report.
        for (const response of [
          await get(settings(maya.classId), kai.parent),
          await post(settings(maya.classId), kai.parent, { enabled: true }),
          await get(
            `${settings(maya.classId)}/students?from=2026-01-01&to=2026-12-31`,
            kai.parent,
          ),
        ])
          assert.equal(response.statusCode, 404, response.body);
        // A child's own session never changes a class's controls.
        const roster = await app.inject({
          method: "POST",
          url: "/api/v1/school/join/lookup",
          payload: { code: maya.code },
        });
        const student = roster
          .json()
          .students.find((s: { name: string }) => s.name === "Maya");
        const grant = await app.inject({
          method: "POST",
          url: "/api/v1/school/join/picture",
          payload: {
            code: maya.code,
            personId: student.id,
            pictures: ["fox", "moon", "owl"],
            set: true,
          },
        });
        assert.equal(grant.statusCode, 200, grant.body);
        mayaToken = grant.json().token;
        const byChild = await post(settings(maya.classId), mayaToken, {
          enabled: true,
        });
        assert.equal(byChild.statusCode, 401, byChild.body);
        // Nor reaches another child's rewards.
        assert.equal(
          (await get(rewards(kai.learnerId), mayaToken)).statusCode,
          404,
        );
        // Days with no day can't work.
        const empty = await post(settings(maya.classId), maya.parent, {
          enabled: true,
          marketOpens: "days",
        });
        assert.equal(empty.statusCode, 400, empty.body);
        const on = await post(settings(maya.classId), maya.parent, {
          enabled: true,
        });
        assert.equal(on.statusCode, 200, on.body);
        assert.equal(on.json().settings.enabled, true);
        const stored = await db.query(
          "SELECT enabled,updated_by FROM amp_reward_class_settings WHERE class_id=$1",
          [maya.classId],
        );
        assert.equal(stored.rows[0].enabled, true);
        assert.ok(stored.rows[0].updated_by, "who changed it is kept");
      },
    );

    await t.test(
      "a correct answer pays once, with or without help",
      async () => {
        const paid = await answer(maya.parent, maya.learnerId);
        assert.deepEqual(paid.body.reward, {
          earned: 1,
          balance: 1,
          earnedSinceVisit: 1,
          entryThreshold: 20,
        });
        // The same submission again: the stored answer, and no second point.
        const retry = await post(
          `/api/v1/learners/${maya.learnerId}/attempts`,
          maya.parent,
          paid.payload,
        );
        assert.equal(retry.statusCode, 200, retry.body);
        assert.equal((await ledger(maya.learnerId)).length, 1);
        // A retried credit for the same answer, however it arrives, pays once.
        await learning.transaction(maya.parent, maya.learnerId, async (tx) => {
          const again = await tx.rewards!().creditAnswer({
            problemId: paid.problem.public.id,
            correct: true,
            source: "app",
          });
          assert.equal(again?.earned, 0);
        });
        assert.deepEqual(
          (await ledger(maya.learnerId)).map((row) => [
            row.amount,
            row.reason,
            row.source_id,
            row.policy_version,
          ]),
          [[1, "correct", paid.problem.public.id, "rewards-default-v1"]],
        );
        // A miss earns nothing; a hint never costs the point.
        const miss = await answer(maya.parent, maya.learnerId, {
          correct: false,
        });
        assert.equal(miss.body.reward.earned, 0);
        const helped = await answer(maya.parent, maya.learnerId, {
          hint: true,
        });
        assert.equal(helped.body.assisted, true);
        assert.equal(helped.body.reward.earned, 1);
        // An answer straight after the last one is a guess's pace: no point.
        const rapid = await answer(maya.parent, maya.learnerId, {
          settle: false,
        });
        assert.equal(rapid.body.correct, true);
        assert.equal(rapid.body.reward.earned, 0);
        // The child's own session earns the same way.
        const own = await (async () => {
          const problem = await serve(maya.parent, maya.learnerId);
          const response = await post(
            `/api/v1/learners/${maya.learnerId}/attempts`,
            mayaToken,
            {
              problemId: problem.public.id,
              requestId: randomUUID(),
              response: problem.answer,
            },
          );
          assert.equal(response.statusCode, 200, response.body);
          return response.json();
        })();
        assert.equal(own.reward.earned, 1);
        assert.equal(own.reward.balance, 3);
      },
    );

    await t.test("a learner cannot grant themselves points", async () => {
      for (const body of [
        { requestId: randomUUID(), itemId: "top-stripes", price: 0 },
        { requestId: randomUUID(), itemId: "top-stripes", amount: 100 },
      ]) {
        const response = await post(
          `${rewards(maya.learnerId)}/purchases`,
          mayaToken,
          body,
        );
        assert.equal(response.statusCode, 400, response.body);
      }
      for (const path of ["ledger", "balance", "points", "grants"]) {
        const response = await post(
          `${rewards(maya.learnerId)}/${path}`,
          mayaToken,
          { amount: 100 },
        );
        assert.equal(response.statusCode, 404, path);
      }
      assert.equal(
        (await post(`${rewards(maya.learnerId)}/visit`, mayaToken)).json()
          .error,
        "market-locked",
      );
      // Even a direct write cannot spend what is not there.
      await assert.rejects(
        db.query(
          `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version)
           VALUES($1,$2,-1000,'purchase',$3,'rewards-default-v1')`,
          [randomUUID(), maya.learnerId, randomUUID()],
        ),
        /overdraft/,
      );
      // And the ledger is never rewritten.
      await assert.rejects(
        db.query(
          "UPDATE amp_reward_ledger SET amount=100 WHERE learner_id=$1",
          [maya.learnerId],
        ),
        /append-only/,
      );
    });

    await t.test(
      "the market opens at the threshold, for one timed visit",
      async () => {
        const before = (await get(rewards(maya.learnerId), mayaToken)).json();
        assert.equal(before.enabled, true);
        assert.deepEqual(before.market, {
          open: false,
          reason: "market-locked",
        });
        assert.equal(before.policy.version, "rewards-default-v1");
        assert.equal(before.earnedSinceVisit, 3);
        // Shopping needs a visit.
        const early = await post(
          `${rewards(maya.learnerId)}/purchases`,
          mayaToken,
          {
            requestId: randomUUID(),
            itemId: "top-stripes",
          },
        );
        assert.equal(early.json().error, "visit-needed");
        await seed(maya.learnerId, 16);
        assert.equal(
          (await post(`${rewards(maya.learnerId)}/visit`, mayaToken)).json()
            .error,
          "market-locked",
          "19 of 20",
        );
        await seed(maya.learnerId, 1);
        const opened = await post(
          `${rewards(maya.learnerId)}/visit`,
          mayaToken,
        );
        assert.equal(opened.statusCode, 200, opened.body);
        const visit = opened.json().visit;
        assert.ok(
          visit.remainingSeconds > 595 && visit.remainingSeconds <= 600,
        );
        // Asking again returns the same visit.
        const again = await post(`${rewards(maya.learnerId)}/visit`, mayaToken);
        assert.equal(again.json().visit.id, visit.id);
        const clock = (
          await get(`${rewards(maya.learnerId)}/visit`, mayaToken)
        ).json();
        assert.equal(clock.visit.id, visit.id);
        assert.equal(clock.game, null);
        const state = (await get(rewards(maya.learnerId), mayaToken)).json();
        assert.equal(state.balance, 20);
        assert.equal(state.earnedSinceVisit, 0, "the threshold starts again");
      },
    );

    await t.test(
      "a purchase checks price and balance and pays once",
      async () => {
        const path = `${rewards(maya.learnerId)}/purchases`;
        const aura = catalogItem("aura-glow")!;
        const tooDear = await post(path, mayaToken, {
          requestId: randomUUID(),
          itemId: aura.id,
        });
        assert.equal(tooDear.json().error, "not-enough-points");
        assert.equal(
          (
            await post(path, mayaToken, {
              requestId: randomUUID(),
              itemId: "nope",
            })
          ).statusCode,
          404,
        );
        assert.equal(
          (
            await post(path, mayaToken, {
              requestId: randomUUID(),
              itemId: "top-starter",
            })
          ).json().error,
          "already-owned",
          "a starter is everyone's",
        );
        const requestId = randomUUID();
        const bought = await post(path, mayaToken, {
          requestId,
          itemId: "top-stripes",
        });
        assert.equal(bought.statusCode, 200, bought.body);
        assert.deepEqual(bought.json(), {
          itemId: "top-stripes",
          price: 5,
          balance: 15,
        });
        const retried = await post(path, mayaToken, {
          requestId,
          itemId: "top-stripes",
        });
        assert.deepEqual(retried.json(), bought.json());
        assert.equal(
          (await post(path, mayaToken, { requestId, itemId: "shoes-sneakers" }))
            .statusCode,
          409,
          "one request id, one purchase",
        );
        assert.equal(
          (
            await post(path, mayaToken, {
              requestId: randomUUID(),
              itemId: "top-stripes",
            })
          ).json().error,
          "already-owned",
        );
        const spent = (await ledger(maya.learnerId)).filter(
          (r) => r.amount < 0,
        );
        assert.deepEqual(
          spent.map((r) => [r.amount, r.reason, r.source_id]),
          [[-5, "purchase", requestId]],
        );
        // Wearing it: owned or starter only, and slot by slot.
        const equip = `${rewards(maya.learnerId)}/equipped`;
        assert.equal(
          (await post(equip, mayaToken, { slot: "top", itemId: "top-stripes" }))
            .statusCode,
          200,
        );
        assert.equal(
          (
            await post(equip, mayaToken, {
              slot: "hair",
              itemId: "hair-starter",
            })
          ).statusCode,
          200,
        );
        assert.equal(
          (
            await post(equip, mayaToken, { slot: "aura", itemId: "aura-glow" })
          ).json().error,
          "not-owned",
        );
        assert.equal(
          (
            await post(equip, mayaToken, {
              slot: "top",
              itemId: "hair-starter",
            })
          ).statusCode,
          404,
        );
        const state = (await get(rewards(maya.learnerId), mayaToken)).json();
        assert.deepEqual(state.inventory, ["top-stripes"]);
        assert.deepEqual(state.equipped, {
          hair: "hair-starter",
          top: "top-stripes",
        });
      },
    );

    await t.test("two purchases at once cannot overspend", async () => {
      // 15 points: a 12-point and a 25-point item can't both be bought, and
      // neither can two 12-point purchases of different requests racing.
      await seed(maya.learnerId, 10); // 25
      const path = `${rewards(maya.learnerId)}/purchases`;
      const [a, b] = await Promise.all([
        post(path, mayaToken, {
          requestId: randomUUID(),
          itemId: "headwear-cap",
        }),
        post(path, maya.parent, {
          requestId: randomUUID(),
          itemId: "shoes-sneakers",
        }),
      ]);
      const codes = [a.statusCode, b.statusCode].sort();
      assert.deepEqual(codes, [200, 409], `${a.body} ${b.body}`);
      const loser = a.statusCode === 409 ? a : b;
      assert.equal(loser.json().error, "not-enough-points");
      const balance = (await get(rewards(maya.learnerId), mayaToken)).json()
        .balance;
      assert.ok(balance >= 0);
      assert.equal(
        (await ledger(maya.learnerId)).reduce((sum, r) => sum + r.amount, 0),
        balance,
      );
    });

    await t.test("the visit ends on the server's clock", async () => {
      await db.query(
        "UPDATE amp_market_visits SET ends_at=clock_timestamp() WHERE learner_id=$1 AND ended_at IS NULL",
        [maya.learnerId],
      );
      const clock = (
        await get(`${rewards(maya.learnerId)}/visit`, mayaToken)
      ).json();
      assert.deepEqual(clock, { visit: null, game: null });
      const late = await post(
        `${rewards(maya.learnerId)}/equipped`,
        mayaToken,
        {
          slot: "top",
          itemId: null,
        },
      );
      assert.equal(late.json().error, "visit-needed");
      const closed = await db.query(
        "SELECT ended_at=ends_at AS on_time FROM amp_market_visits WHERE learner_id=$1",
        [maya.learnerId],
      );
      assert.deepEqual(closed.rows, [{ on_time: true }]);
      // The next visit needs the threshold again.
      assert.equal(
        (await post(`${rewards(maya.learnerId)}/visit`, mayaToken)).json()
          .error,
        "market-locked",
      );
    });

    await t.test(
      "game time is bought in a visit, metered, and capped by the day",
      async () => {
        const capped = await post(settings(maya.classId), maya.parent, {
          dailyPlayMinutes: 5,
        });
        assert.equal(capped.json().settings.dailyPlayMinutes, 5);
        assert.equal(
          capped.json().settings.enabled,
          true,
          "the rest unchanged",
        );
        await seed(maya.learnerId, 20);
        assert.equal(
          (await post(`${rewards(maya.learnerId)}/visit`, mayaToken))
            .statusCode,
          200,
        );
        const games = `${rewards(maya.learnerId)}/games`;
        const buy = (minutes: number, requestId = randomUUID()) =>
          post(games, mayaToken, {
            requestId,
            gameId: "placeholder-game",
            minutes,
          });
        assert.equal((await buy(11)).json().error, "visit-too-short");
        assert.equal(
          (
            await post(games, mayaToken, {
              requestId: randomUUID(),
              gameId: "made-up-game",
              minutes: 1,
            })
          ).statusCode,
          404,
        );
        const balance = (await get(rewards(maya.learnerId), mayaToken)).json()
          .balance as number;
        const requestId = randomUUID();
        const first = await buy(3, requestId);
        assert.equal(first.statusCode, 200, first.body);
        assert.equal(first.json().balance, balance - 3);
        assert.ok(first.json().game.remainingSeconds > 175);
        assert.equal(
          (await buy(3, requestId)).json().game.id,
          first.json().game.id,
        );
        assert.equal((await buy(1)).json().error, "game-running");
        const clock = (
          await get(`${rewards(maya.learnerId)}/visit`, mayaToken)
        ).json();
        assert.equal(clock.game.id, first.json().game.id);
        assert.equal((await post(`${games}/end`, mayaToken)).statusCode, 200);
        assert.equal((await buy(3)).json().error, "daily-cap", "3 + 3 > 5");
        const second = await buy(2);
        assert.equal(second.statusCode, 200, second.body);
        const state = (await get(rewards(maya.learnerId), mayaToken)).json();
        assert.deepEqual(state.play, { minutesToday: 5, capMinutes: 5 });
        // The game's clock runs out on the server, and the visit can end early.
        await db.query(
          "UPDATE amp_game_sessions SET ends_at=clock_timestamp() WHERE learner_id=$1 AND ended_at IS NULL",
          [maya.learnerId],
        );
        assert.equal(
          (await get(`${rewards(maya.learnerId)}/visit`, mayaToken)).json()
            .game,
          null,
        );
        assert.equal(
          (await post(`${rewards(maya.learnerId)}/visit/end`, mayaToken))
            .statusCode,
          200,
        );
        assert.equal(
          (await get(`${rewards(maya.learnerId)}/visit`, mayaToken)).json()
            .visit,
          null,
        );
      },
    );

    await t.test(
      "one child left off: no points and no market for them, and back again",
      async () => {
        const person = (await get(settings(maya.classId), maya.parent)).json()
          .students[0].id as string;
        const leave = (leftOff: boolean, account = maya.parent) =>
          post(`${settings(maya.classId)}/students/${person}`, account, {
            leftOff,
          });
        // Only the class's own adult, and only a student of the class.
        assert.equal((await leave(true, kai.parent)).statusCode, 404);
        assert.equal(
          (
            await post(
              `${settings(maya.classId)}/students/${randomUUID()}`,
              maya.parent,
              { leftOff: true },
            )
          ).statusCode,
          404,
        );
        assert.equal((await leave(true, mayaToken)).statusCode, 401);
        const balance = (await get(rewards(maya.learnerId), maya.parent)).json()
          .balance as number;
        const off = await leave(true);
        assert.equal(off.statusCode, 200, off.body);
        assert.deepEqual(off.json(), { id: person, leftOff: true });
        assert.equal(
          (await get(settings(maya.classId), maya.parent)).json().students[0]
            .leftOff,
          true,
        );
        // The class's switch is still on; this one child has rewards off.
        assert.deepEqual(
          (await get(rewards(maya.learnerId), mayaToken)).json(),
          { enabled: false },
        );
        const count = (await ledger(maya.learnerId)).length;
        const quiet = await answer(maya.parent, maya.learnerId);
        assert.equal(quiet.body.correct, true);
        assert.equal("reward" in quiet.body, false);
        assert.equal((await ledger(maya.learnerId)).length, count);
        // Beside the class's other settings, which stay as they were.
        const values = async () =>
          (
            await db.query(
              `SELECT "values" FROM amp_scope_settings WHERE scope_kind='class' AND scope_id=$1`,
              [maya.classId],
            )
          ).rows[0].values as Record<string, unknown>;
        const { rewardsLeftOff, ...others } = await values();
        assert.deepEqual(rewardsLeftOff, [person]);
        // Back: earning resumes, and their points were theirs all along.
        assert.equal((await leave(false)).statusCode, 200);
        const back = await answer(maya.parent, maya.learnerId);
        assert.equal(back.body.reward.earned, 1);
        assert.equal(back.body.reward.balance, balance + 1);
        assert.deepEqual(await values(), others);
      },
    );

    await t.test(
      "the teacher's report: points, market and game time, practice",
      async () => {
        const today = new Date().toISOString().slice(0, 10);
        const report = await get(
          `${settings(maya.classId)}/students?from=2026-01-01&to=${today > "2026-12-31" ? today : "2026-12-31"}`,
          maya.parent,
        );
        assert.equal(report.statusCode, 200, report.body);
        const [row] = report.json().students;
        assert.equal(row.name, "Maya");
        assert.equal(row.leftOff, false);
        const entries = await ledger(maya.learnerId);
        assert.equal(
          row.earned,
          entries.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0),
        );
        assert.equal(
          row.spent,
          -entries
            .filter((r) => r.amount < 0)
            .reduce((s, r) => s + r.amount, 0),
        );
        assert.equal(row.balance, row.earned - row.spent);
        assert.ok(row.marketMinutes >= 0 && row.gameMinutes >= 0);
        assert.equal(typeof row.practiceMinutes, "number");
        assert.equal(report.json().settings.dailyPlayMinutes, 5);
      },
    );

    await t.test(
      "one tap off: answers stop paying, the market closes",
      async () => {
        const off = await post(settings(maya.classId), maya.parent, {
          enabled: false,
        });
        assert.equal(off.json().settings.enabled, false);
        const count = (await ledger(maya.learnerId)).length;
        const quiet = await answer(maya.parent, maya.learnerId);
        assert.equal("reward" in quiet.body, false);
        assert.equal((await ledger(maya.learnerId)).length, count);
        assert.deepEqual(
          (await get(rewards(maya.learnerId), mayaToken)).json(),
          { enabled: false },
        );
      },
    );

    await t.test(
      "the none policy: rewards on, but no points and no market",
      async () => {
        assert.equal(
          (await post(settings(kai.classId), kai.parent, { enabled: true }))
            .statusCode,
          200,
        );
        await assert.rejects(
          assignRewardPolicy(db, { classId: kai.classId }, "rewards-made-up"),
          /Unknown reward policy/,
        );
        const assigned = await assignRewardPolicy(
          db,
          { classId: kai.classId },
          "rewards-none-v1",
        );
        assert.ok(assigned.assignedAt instanceof Date);
        const none = await answer(kai.parent, kai.learnerId);
        assert.equal(none.body.correct, true);
        assert.equal("reward" in none.body, false);
        assert.equal(await rewardRows(kai.learnerId), "0");
        assert.deepEqual(
          (await get(rewards(kai.learnerId), kai.parent)).json(),
          {
            enabled: false,
          },
        );
        // A learner's own assignment wins over the class's, and both are kept.
        await assignRewardPolicy(
          db,
          { learnerId: kai.learnerId },
          "rewards-default-v1",
        );
        const paid = await answer(kai.parent, kai.learnerId);
        assert.equal(paid.body.reward.earned, 1);
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_reward_policy_assignments WHERE class_id=$1 OR learner_id=$2",
              [kai.classId, kai.learnerId],
            )
          ).rows[0].n,
          2,
        );
      },
    );

    await t.test("an offline answer pays once when it syncs", async () => {
      await learning.transaction(kai.parent, kai.learnerId, async (tx) => {
        const answer = {
          problemId: "offline-problem-1",
          skillId: "add-within-20",
          correct: true,
          source: "offline" as const,
        };
        assert.equal((await tx.rewards!().creditAnswer(answer))?.earned, 1);
        assert.equal((await tx.rewards!().creditAnswer(answer))?.earned, 0);
      });
      assert.ok(
        (await ledger(kai.learnerId)).some(
          (row) => row.source_id === "offline:offline-problem-1",
        ),
      );
    });

    await t.test(
      "rewards are in the family's export and go with deletion",
      async () => {
        const families = new FamilyRepository(db);
        let exported = "";
        for await (const chunk of families.export(maya.parent))
          exported += chunk;
        const types = new Set(
          exported
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line).type as string),
        );
        for (const type of [
          "reward-ledger",
          "reward-item",
          "reward-equipped",
          "market-visit",
          "game-session",
        ])
          assert.ok(types.has(type), type);
        assert.notEqual(await rewardRows(maya.learnerId), "0");
        await families.deleteLearning(maya.parent, maya.learnerId);
        assert.equal(await rewardRows(maya.learnerId), "0");
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_reward_policy_assignments WHERE learner_id=$1",
              [maya.learnerId],
            )
          ).rows[0].n,
          0,
        );
      },
    );
  },
);
