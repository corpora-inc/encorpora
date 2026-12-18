import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { exportPKCS8, exportSPKI, generateKeyPair } from "jose";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import type { LinkedMessage } from "../src/email/email.js";
import { FamilyRepository } from "../src/family/repository.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { registerOfflineRoutes } from "../src/offline/routes.js";
import { packSigner, verifyPack } from "../src/offline/signing.js";
import { generateProblem } from "../src/math/engine.js";
import { catalogItem } from "../src/rewards/catalog.js";
import type { RewardsAvailability } from "../src/rewards/availability.js";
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
    const authenticate = refuseStudentTokens(async (request) => {
      const header = request.headers.authorization;
      if (header?.startsWith("Bearer amp|")) return header.slice(7);
      throw new ApiError(401, "Sign in to continue");
    });
    const keys = await generateKeyPair("EdDSA", { extractable: true });
    const signer = await packSigner(
      await exportPKCS8(keys.privateKey),
      await exportSPKI(keys.publicKey),
      "test-only",
      "https://offline.example.test/amp",
      new Uint8Array(32).fill(3),
    );
    const mailed: { to: string; url: string }[] = [];
    const mail = async (to: string, message: LinkedMessage) => {
      mailed.push({ to, url: message.url });
    };
    /** One API server as main.ts builds it, with one `AMP_REWARDS` value
     * read by every rewards path: answers, offline sync, the learner's
     * routes and the class's controls. */
    const servers: { close(): Promise<void> }[] = [];
    const server = async (rewards: RewardsAvailability | undefined) => {
      const learning = new PostgresRepository(scoped.href, {
        ...(rewards ? { rewards } : {}),
      });
      const app = buildApp({ repository: learning, authenticate });
      const services: SchoolServices = {
        secret,
        origin,
        mail,
        ...(rewards ? { rewards } : {}),
      };
      await registerFamilyRoutes(app, {
        pool: learning.pool,
        authenticate,
        approvals: { secret, origin, mail },
      });
      await registerSchoolRoutes(app, {
        pool: learning.pool,
        authenticate,
        services,
      });
      await registerOfflineRoutes(app, {
        pool: learning.pool,
        authenticate,
        signer,
        ...(rewards ? { rewards } : {}),
      });
      await app.ready();
      servers.push({
        close: async () => {
          await app.close();
          await learning.close();
        },
      });
      return { app, learning, services };
    };
    const secret = randomUUID();
    const origin = "https://amp.example.test";
    // Open everywhere (AMP_REWARDS=all), unless a test narrows it.
    const { app, learning, services } = await server("all");
    const db = learning.pool;
    t.after(async () => {
      for (const running of servers) await running.close();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });

    const as = (credential: string) => ({
      authorization: `Bearer ${credential}`,
    });
    type Server = Awaited<ReturnType<typeof server>>["app"];
    const get = (path: string, credential: string, via: Server = app) =>
      via.inject({ method: "GET", url: path, headers: as(credential) });
    const post = (
      path: string,
      credential: string,
      payload: object = {},
      via: Server = app,
    ) =>
      via.inject({
        method: "POST",
        url: path,
        headers: as(credential),
        payload,
      });
    /** A report range around today, in anyone's zone: dates move with the
     * calendar, so the range schema's limit never bites. */
    const day = (offset: number) =>
      new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const recent = `from=${day(-30)}&to=${day(1)}`;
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
      // A typed number, so a wrong answer is one more than the right one.
      // (Some seeds give a two-part choice instead.)
      let problem = generateProblem("add-within-20", randomUUID());
      while (problem.public.response.kind !== "number")
        problem = generateProblem("add-within-20", randomUUID());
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
      options: {
        correct?: boolean;
        settle?: boolean;
        hint?: boolean;
        via?: Server;
        /** Answer this many seconds after the problem was served, by the
         * server's clock (pinned), rather than a minute later. */
        after?: number;
      } = {},
    ) => {
      const problem = await serve(
        account,
        learnerId,
        options.after === undefined && (options.settle ?? true),
      );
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
      if (options.after !== undefined) {
        const served = (
          await db.query("SELECT created_at FROM amp_instances WHERE id=$1", [
            problem.public.id,
          ])
        ).rows[0].created_at as Date;
        mock.timers.enable({
          apis: ["Date"],
          now: served.getTime() + options.after * 1000,
        });
      }
      const response = await post(
        `/api/v1/learners/${learnerId}/attempts`,
        account,
        payload,
        options.via,
      ).finally(() => mock.timers.reset());
      assert.equal(response.statusCode, 200, response.body);
      return { payload, body: response.json(), problem };
    };
    const rewards = (learnerId: string) =>
      `/api/v1/learners/${learnerId}/rewards`;
    const settings = (classId: string) =>
      `/api/v1/school/classes/${classId}/rewards`;
    const experience = (classId: string) =>
      `/api/v1/school/classes/${classId}/experience`;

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
            { requestId: randomUUID(), gameId: "math-ninja", minutes: 1 },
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
        const report = `${settings(maya.classId)}/students?${recent}`;
        const person = (await get(settings(maya.classId), maya.parent)).json()
          .students[0].id as string;
        try {
          for (const rewards of [undefined, new Set([kai.classId])]) {
            services.rewards = rewards;
            const closed = await get(settings(maya.classId), maya.parent);
            assert.equal(closed.statusCode, 200, closed.body);
            assert.deepEqual(closed.json(), { available: false });
            // Settings' own read of the class says nothing of rewards.
            const read = await get(experience(maya.classId), maya.parent);
            assert.equal(read.statusCode, 200, read.body);
            assert.equal("rewards" in read.json(), false, read.body);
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
          // Settings learns it from the class's experience, which it reads
          // anyway, and a change there keeps saying so.
          assert.equal(
            (await get(experience(maya.classId), maya.parent)).json().rewards,
            true,
          );
          const saved = await post(experience(maya.classId), maya.parent, {
            values: {},
          });
          assert.equal(saved.statusCode, 200, saved.body);
          assert.equal(saved.json().rewards, true);
          assert.equal(
            "rewards" in (await get(experience(kai.classId), kai.parent)).json(),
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
          await get(`${settings(maya.classId)}/students?${recent}`, kai.parent),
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
        // Answered a second after serving is a guess's pace: no point.
        const rapid = await answer(maya.parent, maya.learnerId, { after: 1 });
        assert.equal(rapid.body.correct, true);
        assert.equal(rapid.body.reward.earned, 0);
        // Three seconds is past the floor (2 s): it pays.
        const steady = await answer(maya.parent, maya.learnerId, { after: 3 });
        assert.equal(steady.body.reward.earned, 1);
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
        assert.equal(own.reward.balance, 4);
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
        assert.equal(before.earnedSinceVisit, 4);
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
        await seed(maya.learnerId, 15);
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
        const aura = catalogItem("aura-prism")!;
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
              itemId: "top-tee-sky",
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
          (await post(path, mayaToken, { requestId, itemId: "shoes-high-tops" }))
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
              itemId: "hair-coils-black",
            })
          ).statusCode,
          200,
        );
        assert.equal(
          (
            await post(equip, mayaToken, { slot: "aura", itemId: "aura-prism" })
          ).json().error,
          "not-owned",
        );
        assert.equal(
          (
            await post(equip, mayaToken, {
              slot: "top",
              itemId: "hair-coils-black",
            })
          ).statusCode,
          404,
        );
        const state = (await get(rewards(maya.learnerId), mayaToken)).json();
        assert.deepEqual(state.inventory, ["top-stripes"]);
        assert.deepEqual(state.equipped, {
          hair: "hair-coils-black",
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
          itemId: "headwear-star-cap",
        }),
        post(path, maya.parent, {
          requestId: randomUUID(),
          itemId: "shoes-high-tops",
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
      "game time: the day's cap is the class's, and no game is on the shelf yet",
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
        // The arcade's shelf is empty until the game kit brings its games:
        // the catalog prices none, and no id buys time.
        const catalog = await get(`${rewards(maya.learnerId)}/catalog`, mayaToken);
        assert.equal(catalog.statusCode, 200, catalog.body);
        assert.deepEqual(catalog.json().games, []);
        const balance = (await get(rewards(maya.learnerId), mayaToken)).json()
          .balance as number;
        for (const gameId of ["math-ninja", "made-up-game"]) {
          const refused = await post(
            `${rewards(maya.learnerId)}/games`,
            mayaToken,
            { requestId: randomUUID(), gameId, minutes: 1 },
          );
          assert.equal(refused.statusCode, 404, gameId);
          assert.equal(refused.json().error, "game-not-found", gameId);
        }
        const state = (await get(rewards(maya.learnerId), mayaToken)).json();
        assert.equal(state.balance, balance, "nothing spent");
        assert.deepEqual(state.play, { minutesToday: 0, capMinutes: 5 });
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
        // A known record: 30 points earned in range and 7 before it; a
        // 5-point item and 6 game minutes bought; one visit of 8 minutes
        // holding 3 minutes of play (ended early); 24 minutes practicing in
        // range, beside time on the map and practice outside the range,
        // which don't count.
        const rosa = await family("Rafael Fixture", "Rosa");
        assert.equal(
          (await post(settings(rosa.classId), rosa.parent, { enabled: true }))
            .statusCode,
          200,
        );
        const learnerId = rosa.learnerId;
        await seed(learnerId, 30);
        await db.query(
          `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,created_at)
           VALUES($1,$2,7,'correct','before-range','rewards-default-v1',now()-interval '60 days')`,
          [randomUUID(), learnerId],
        );
        const spend = async (amount: number, reason: string) => {
          const id = randomUUID();
          await db.query(
            `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version)
             VALUES($1::uuid,$2,$3,$4,$1::text,'rewards-default-v1')`,
            [id, learnerId, -amount, reason],
          );
          return id;
        };
        await spend(5, "purchase");
        const gameTime = await spend(6, "game-time");
        const visit = randomUUID();
        await db.query(
          `INSERT INTO amp_market_visits(id,learner_id,policy_version,started_at,ends_at,ended_at)
           VALUES($1,$2,'rewards-default-v1',now()-interval '2 hours',
             now()-interval '2 hours'+interval '10 minutes',now()-interval '2 hours'+interval '8 minutes')`,
          [visit, learnerId],
        );
        await db.query(
          `INSERT INTO amp_game_sessions(id,learner_id,visit_id,purchase_id,game_id,minutes,day,started_at,ends_at,ended_at)
           VALUES($1,$2::text,$3,$4,'math-ninja',6,((now()-interval '2 hours') AT TIME ZONE amp_learner_zone($2::text))::date,
             now()-interval '2 hours'+interval '1 minute',now()-interval '2 hours'+interval '7 minutes',
             now()-interval '2 hours'+interval '4 minutes')`,
          [randomUUID(), learnerId, visit, gameTime],
        );
        await db.query(
          `INSERT INTO amp_active_days(learner_id,day,surface,skill_id,active_ms) VALUES
             ($1::text,(now() AT TIME ZONE amp_learner_zone($1::text))::date,'practice','add-within-20',1200000),
             ($1::text,(now() AT TIME ZONE amp_learner_zone($1::text))::date,'lesson','add-within-20',240000),
             ($1::text,(now() AT TIME ZONE amp_learner_zone($1::text))::date,'map','',600000),
             ($1::text,(now() AT TIME ZONE amp_learner_zone($1::text))::date-60,'practice','add-within-20',3000000)`,
          [learnerId],
        );
        const report = await get(
          `${settings(rosa.classId)}/students?${recent}`,
          rosa.parent,
        );
        assert.equal(report.statusCode, 200, report.body);
        assert.deepEqual(report.json().range, { from: day(-30), to: day(1) });
        const [row] = report.json().students;
        assert.deepEqual(
          { ...row, personId: undefined },
          {
            personId: undefined,
            name: "Rosa",
            leftOff: false,
            earned: 30,
            spent: 11,
            balance: 26,
            marketMinutes: 8,
            gameMinutes: 3,
            practiceMinutes: 24,
            rewardShare: 0.25,
          },
        );
        assert.equal(report.json().settings.enabled, true);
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

    await t.test(
      "offline answers pay once when they sync, and only while rewards are on",
      async () => {
        const omar = await family("Olu Fixture", "Omar");
        const learnerId = omar.learnerId;
        const base = `/api/v1/learners/${learnerId}/offline-packs`;
        const issued = await post(base, omar.parent, {
          requestId: randomUUID(),
        });
        assert.equal(issued.statusCode, 200, issued.body);
        const { packId } = issued.json();
        const pack = await verifyPack(
          issued.json().signedPack,
          keys.publicKey,
          "test-only",
        );
        assert.ok(pack.items.length >= 5, "five problems to answer");
        const attempts = pack.items.map((item) => ({
          requestId: randomUUID(),
          problemId: item.problem.id,
          response: item.selfCheck.answer,
        }));
        const sync = async (
          batch: typeof attempts,
          via: Server = app,
        ): Promise<{ status: string; correct?: boolean }[]> => {
          const response = await post(
            `${base}/${packId}/attempts`,
            omar.parent,
            { attempts: batch },
            via,
          );
          assert.equal(response.statusCode, 200, response.body);
          return response.json().results;
        };
        const paid = async () =>
          (await ledger(learnerId)).map((row) => row.source_id).sort();
        const person = (await get(settings(omar.classId), omar.parent)).json()
          .students[0].id as string;

        // The class's switch is off (never set): accepted, nothing paid.
        const [first, ...rest] = attempts;
        assert.deepEqual(
          (await sync([first!])).map((r) => [r.status, r.correct]),
          [["accepted", true]],
        );
        assert.deepEqual(await paid(), []);

        // On: a sync of two pays each once, and a re-sync pays nothing more.
        await post(settings(omar.classId), omar.parent, { enabled: true });
        const [second, third, fourth, fifth] = rest;
        const synced = await sync([second!, third!]);
        assert.deepEqual(
          synced.map((r) => r.status),
          ["accepted", "accepted"],
        );
        const once = [
          `offline:${second!.problemId}`,
          `offline:${third!.problemId}`,
        ].sort();
        assert.deepEqual(await paid(), once);
        assert.deepEqual(
          (await sync([second!, third!])).map((r) => r.status),
          ["replay", "replay"],
        );
        assert.deepEqual(await paid(), once, "a re-sync pays once");

        // Left off: accepted, nothing paid.
        await post(
          `${settings(omar.classId)}/students/${person}`,
          omar.parent,
          { leftOff: true },
        );
        assert.equal((await sync([fourth!]))[0]!.status, "accepted");
        assert.deepEqual(await paid(), once);
        await post(
          `${settings(omar.classId)}/students/${person}`,
          omar.parent,
          { leftOff: false },
        );

        // Rewards withdrawn from the class (AMP_REWARDS lists another):
        // accepted, nothing paid, though its switch is still on.
        const narrowed = await server(new Set([randomUUID()]));
        assert.equal(
          (await sync([fifth!], narrowed.app))[0]!.status,
          "accepted",
        );
        assert.deepEqual(await paid(), once);
      },
    );

    await t.test(
      "a fault in the rewards step never costs the answer",
      async () => {
        const nia = await family("Nadia Fixture", "Nia");
        await post(settings(nia.classId), nia.parent, { enabled: true });
        await db.query(
          `CREATE FUNCTION amp_test_reward_fault() RETURNS trigger LANGUAGE plpgsql AS $$
           BEGIN RAISE EXCEPTION 'reward fault for the test'; END $$`,
        );
        await db.query(
          `CREATE TRIGGER amp_test_reward_fault BEFORE INSERT ON amp_reward_ledger
           FOR EACH ROW WHEN (NEW.learner_id='${nia.learnerId}') EXECUTE FUNCTION amp_test_reward_fault()`,
        );
        const logged: unknown[][] = [];
        const original = console.error;
        console.error = (...args: unknown[]) => void logged.push(args);
        try {
          const faulted = await answer(nia.parent, nia.learnerId);
          assert.equal(faulted.body.correct, true);
          assert.equal("reward" in faulted.body, false);
          // The answer is recorded, and the request's transaction committed.
          const stored = await db.query(
            "SELECT (outcome->>'correct')::boolean AS correct FROM amp_attempts WHERE learner_id=$1 AND problem_id=$2",
            [nia.learnerId, faulted.problem.public.id],
          );
          assert.deepEqual(stored.rows, [{ correct: true }]);
          assert.deepEqual(await ledger(nia.learnerId), []);
          assert.ok(
            logged.some((args) => args[0] === "[rewards] answer not credited"),
            "the fault is logged",
          );
        } finally {
          console.error = original;
          await db.query(
            "DROP TRIGGER amp_test_reward_fault ON amp_reward_ledger",
          );
          await db.query("DROP FUNCTION amp_test_reward_fault()");
        }
        // Fixed, the next answer pays as usual.
        assert.equal(
          (await answer(nia.parent, nia.learnerId)).body.reward.earned,
          1,
        );
      },
    );

    await t.test(
      "withdrawn from a class (AMP_REWARDS): off for its students on every path, their points kept",
      async () => {
        const lena = await family("Luis Fixture", "Lena");
        const learnerId = lena.learnerId;
        await post(settings(lena.classId), lena.parent, { enabled: true });
        await answer(lena.parent, learnerId);
        await seed(learnerId, 25);
        assert.equal(
          (await post(`${rewards(learnerId)}/visit`, lena.parent)).statusCode,
          200,
        );
        const bought = await post(
          `${rewards(learnerId)}/purchases`,
          lena.parent,
          {
            requestId: randomUUID(),
            itemId: "top-stripes",
          },
        );
        assert.equal(bought.statusCode, 200, bought.body);
        const before = (await get(rewards(learnerId), lena.parent)).json();
        assert.equal(before.balance, 21);
        const kept = await rewardRows(learnerId);

        // The same database, served with AMP_REWARDS unset, or listing only
        // another family: the class's switch still says on.
        for (const availability of [undefined, new Set([kai.classId])]) {
          const { app: withdrawn } = await server(availability);
          const quiet = await answer(lena.parent, learnerId, {
            via: withdrawn,
          });
          assert.equal(quiet.body.correct, true);
          assert.equal("reward" in quiet.body, false);
          assert.deepEqual(
            (await get(rewards(learnerId), lena.parent, withdrawn)).json(),
            { enabled: false },
          );
          for (const path of ["catalog", "visit"]) {
            const refused = await get(
              `${rewards(learnerId)}/${path}`,
              lena.parent,
              withdrawn,
            );
            assert.equal(refused.statusCode, 409, path);
            assert.equal(refused.json().error, "rewards-off", path);
          }
          for (const [path, body] of [
            ["visit", {}],
            ["visit/end", {}],
            [
              "purchases",
              { requestId: randomUUID(), itemId: "shoes-high-tops" },
            ],
            ["equipped", { slot: "top", itemId: "top-stripes" }],
            [
              "games",
              { requestId: randomUUID(), gameId: "math-ninja", minutes: 1 },
            ],
            ["games/end", {}],
          ] as const) {
            const refused = await post(
              `${rewards(learnerId)}/${path}`,
              lena.parent,
              body,
              withdrawn,
            );
            assert.equal(refused.statusCode, 409, path);
            assert.equal(refused.json().error, "rewards-off", path);
          }
          // Its adults see nothing to change.
          assert.deepEqual(
            (await get(settings(lena.classId), lena.parent, withdrawn)).json(),
            { available: false },
          );
          assert.equal(await rewardRows(learnerId), kept, "nothing written");
        }
        // Back: the same points and items, and earning resumes.
        const back = (await get(rewards(learnerId), lena.parent)).json();
        assert.equal(back.balance, 21);
        assert.deepEqual(back.inventory, ["top-stripes"]);
        assert.equal(
          (await answer(lena.parent, learnerId)).body.reward.earned,
          1,
        );
      },
    );

    await t.test(
      "a second parent: reads the child's rewards as the holder, sets the class's controls, never spends",
      async () => {
        const ines = await family("Ines Fixture", "Ivo");
        const learnerId = ines.learnerId;
        const id = randomUUID();
        const email = `${id}@rewards.example`;
        await db.query(
          `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
           VALUES($1,'Rui Fixture',$2,true,now(),now())`,
          [id, email],
        );
        const rui = `amp|${id}`;
        const invited = await post(
          "/api/v1/family/second-parent",
          ines.parent,
          {
            email,
          },
        );
        assert.equal(invited.statusCode, 201, invited.body);
        const link = mailed.filter((m) => m.to === email).at(-1)!.url;
        const [token, proof] = new URL(link).hash.slice(1).split(".");
        const accepted = await post("/api/v1/school/invites/accept", rui, {
          token,
          proof,
        });
        assert.equal(accepted.statusCode, 200, accepted.body);

        // The family's class: hers as a co-teacher's, controls and report.
        const controls = await get(settings(ines.classId), rui);
        assert.equal(controls.statusCode, 200, controls.body);
        assert.equal(controls.json().canEdit, true);
        const on = await post(settings(ines.classId), rui, { enabled: true });
        assert.equal(on.statusCode, 200, on.body);
        const person = controls.json().students[0].id as string;
        for (const leftOff of [true, false])
          assert.equal(
            (
              await post(`${settings(ines.classId)}/students/${person}`, rui, {
                leftOff,
              })
            ).statusCode,
            200,
          );
        assert.equal(
          (await get(`${settings(ines.classId)}/students?${recent}`, rui))
            .statusCode,
          200,
        );

        // The child's rewards: read as the holder reads them, like progress.
        await answer(ines.parent, learnerId);
        const holderView = (await get(rewards(learnerId), ines.parent)).json();
        const hers = await get(rewards(learnerId), rui);
        assert.equal(hers.statusCode, 200, hers.body);
        assert.deepEqual(hers.json(), holderView);
        assert.equal(hers.json().balance, 1);
        for (const path of ["catalog", "visit"])
          assert.equal(
            (await get(`${rewards(learnerId)}/${path}`, rui)).statusCode,
            200,
            path,
          );
        // Spending is the child's, in practice: refused, as answering is.
        for (const [path, body] of [
          ["visit", {}],
          ["visit/end", {}],
          ["purchases", { requestId: randomUUID(), itemId: "top-stripes" }],
          ["equipped", { slot: "top", itemId: null }],
          [
            "games",
            { requestId: randomUUID(), gameId: "math-ninja", minutes: 1 },
          ],
          ["games/end", {}],
        ] as const)
          assert.equal(
            (await post(`${rewards(learnerId)}/${path}`, rui, body)).statusCode,
            403,
            path,
          );
      },
    );

    await t.test(
      "practice reads whether rewards are on, and every answer says what it paid",
      async () => {
        const lea = await family("Lucia Fixture", "Lea");
        const state = async (via: Server = app) => {
          const response = await get(
            `/api/v1/learners/${lea.learnerId}/practice-state`,
            lea.parent,
            via,
          );
          assert.equal(response.statusCode, 200, response.body);
          return response.json() as Record<string, unknown>;
        };
        // Off: practice-state is as it was before rewards.
        assert.equal("rewards" in (await state()), false);
        assert.equal(
          (await post(settings(lea.classId), lea.parent, { enabled: true }))
            .statusCode,
          200,
        );
        assert.equal((await state()).rewards, true);
        // Offered nowhere (AMP_REWARDS unset): off, whatever the class chose.
        const { app: nowhere } = await server(undefined);
        assert.equal("rewards" in (await state(nowhere)), false);
        // A wrong answer pays nothing, and says so with the balance; a
        // right one pays a point. The badge shows these numbers.
        await seed(lea.learnerId, 5);
        const wrong = await answer(lea.parent, lea.learnerId, {
          correct: false,
        });
        assert.deepEqual(wrong.body.reward, {
          earned: 0,
          balance: 5,
          earnedSinceVisit: 5,
          entryThreshold: 20,
        });
        const right = await answer(lea.parent, lea.learnerId);
        assert.equal(right.body.reward.earned, 1);
        assert.equal(right.body.reward.balance, 6);
        // Too fast for the pace floor: nothing, said plainly.
        const quick = await answer(lea.parent, lea.learnerId, { after: 1 });
        assert.equal(quick.body.correct, true);
        assert.equal(quick.body.reward.earned, 0);
        assert.equal(quick.body.reward.balance, 6);
        // Left off: practice-state says off again.
        const person = (await get(settings(lea.classId), lea.parent)).json()
          .students[0].id as string;
        await post(`${settings(lea.classId)}/students/${person}`, lea.parent, {
          leftOff: true,
        });
        assert.equal("rewards" in (await state()), false);
      },
    );

    await t.test(
      "rewards are in the family's export and go with deletion",
      async () => {
        const families = new FamilyRepository(db);
        // Game time as the server records it: no game is on the shelf yet,
        // so the rows are written here.
        const gameTime = randomUUID();
        await db.query(
          `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version)
           VALUES($1::uuid,$2,-1,'game-time',$1::text,'rewards-default-v1')`,
          [gameTime, maya.learnerId],
        );
        const visit = randomUUID();
        await db.query(
          `INSERT INTO amp_market_visits(id,learner_id,policy_version,started_at,ends_at,ended_at)
           VALUES($1,$2,'rewards-default-v1',now()-interval '1 hour',now()-interval '50 minutes',now()-interval '50 minutes')`,
          [visit, maya.learnerId],
        );
        await db.query(
          `INSERT INTO amp_game_sessions(id,learner_id,visit_id,purchase_id,game_id,minutes,day,started_at,ends_at,ended_at)
           VALUES($1,$2::text,$3,$4,'a-game',1,((now()-interval '1 hour') AT TIME ZONE amp_learner_zone($2::text))::date,
             now()-interval '59 minutes',now()-interval '58 minutes',now()-interval '58 minutes')`,
          [randomUUID(), maya.learnerId, visit, gameTime],
        );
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
