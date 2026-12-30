import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { exportPKCS8, exportSPKI, generateKeyPair } from "jose";
import { Pool, type PoolClient } from "pg";
import { migrate } from "../scripts/migrate.js";
import type { LinkedMessage } from "../src/email/email.js";
import { FamilyRepository } from "../src/family/repository.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { registerOfflineRoutes } from "../src/offline/routes.js";
import { packSigner, verifyPack } from "../src/offline/signing.js";
import { generateProblem } from "../src/math/engine.js";
import { catalogItem } from "../src/rewards/catalog.js";
import type { RewardsAvailability } from "../src/rewards/availability.js";
import { listMeteredGame } from "../src/rewards/games.js";
import { assignRewardPolicy, RewardStore } from "../src/rewards/store.js";
import {
  DEFAULT_VALUES,
  resolveRewardValues,
} from "../src/rewards/variables.js";
import {
  registerSchoolRoutes,
  type SchoolServices,
} from "../src/schools/routes.js";
import { buildApp } from "../src/server/app.js";
import { refuseStudentTokens } from "../src/server/auth.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import { testBothStarts, turnStarts } from "./helpers/rewards-start.js";

/* The time bank (docs/rewards.md): off by default, a class's teacher or a
   family's parent turns it on, a right answer adds seconds once, the server
   meters a market session from the page's check-ins, spending is checked
   and atomic under the learner's lock, and every row names the values that
   wrote it. Every name here is made up. */

/** Off until turned on, whatever the product's start is
 * (rewards/settings.ts): tests/rewards-own.integration.ts holds the starts. */
const rewardsStart = { own: false, family: false, school: false };

// Games the server meters, for these tests: no real game is needed.
listMeteredGame("test-sums", "math");
listMeteredGame("test-balloons", "fun");

testBothStarts(
  "rewards: the time bank, its meter, controls and privacy",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t, starts) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `amp_rewards_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    await turnStarts(admin, starts, schema);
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
        ...(rewards ? { rewards, rewardsStart } : {}),
      });
      /** The queries this server has asked, counted. */
      const asked = { queries: 0 };
      learning.pool.on("connect", (client: PoolClient) => {
        const query = client.query.bind(client) as (
          ...args: unknown[]
        ) => unknown;
        client.query = ((...args: unknown[]) => {
          asked.queries++;
          return query(...args);
        }) as typeof client.query;
      });
      const app = buildApp({ repository: learning, authenticate });
      const services: SchoolServices = {
        secret,
        origin,
        mail,
        ...(rewards ? { rewards, rewardsStart } : {}),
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
        ...(rewards ? { rewards, rewardsStart } : {}),
      });
      await app.ready();
      servers.push({
        close: async () => {
          await app.close();
          await learning.close();
        },
      });
      return { app, learning, services, asked };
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
            +(SELECT count(*) FROM amp_reward_sessions WHERE learner_id=$1) AS n`,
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
    /** Seconds for setup, as answers would have paid them (under the
     * converted rows' terms). */
    const seed = async (learnerId: string, seconds: number) => {
      await db.query(
        `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
         VALUES($1,$2,$3,'correct',$4,'time-bank-v1',repeat('0',64))`,
        [randomUUID(), learnerId, seconds, `seed:${randomUUID()}`],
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
        /** The answer comes this many seconds (more than 60) after its
         * problem was served and after the answer before it. */
        took?: number;
      } = {},
    ) => {
      const problem = await serve(
        account,
        learnerId,
        options.after === undefined && (options.settle ?? true),
      );
      if (options.took !== undefined)
        for (const table of ["amp_instances", "amp_attempts"])
          await db.query(
            `UPDATE ${table} SET created_at=created_at-make_interval(secs=>$2) WHERE learner_id=$1`,
            [learnerId, options.took - 60],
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

    const sessionPath = (learnerId: string) => `${rewards(learnerId)}/session`;
    /** Each tab counts its check-ins; one count serves every tab here. */
    let said = 0;
    const open = (
      learnerId: string,
      credential: string,
      activity?: string,
      tab = "tab-a",
    ) =>
      post(sessionPath(learnerId), credential, {
        ...(activity ? { activity } : {}),
        tab,
        seq: ++said,
      });
    const checkIn = (
      learnerId: string,
      credential: string,
      activity: string,
      active = true,
      tab = "tab-a",
      seq = ++said,
    ) =>
      post(`${sessionPath(learnerId)}/check-in`, credential, {
        activity,
        active,
        tab,
        seq,
      });
    /** The market opened and on screen: its page checks in as it mounts. */
    const start = async (
      learnerId: string,
      credential: string,
      activity?: string,
      tab?: string,
    ) => {
      const opened = await open(learnerId, credential, activity, tab);
      if (opened.statusCode === 200 && opened.json().session)
        await checkIn(learnerId, credential, activity ?? "hub", true, tab);
      return opened;
    };
    const save = (learnerId: string, credential: string) =>
      post(`${sessionPath(learnerId)}/end`, credential);
    /** The server's clock moves on `seconds`: every time the learner's
     * sessions recorded is that much further in the past. */
    const ago = (learnerId: string, seconds: number) =>
      db.query(
        `UPDATE amp_reward_sessions SET last_seen_at=last_seen_at-make_interval(secs=>$2),
           last_active_at=last_active_at-make_interval(secs=>$2),
           started_at=started_at-make_interval(secs=>$2),ran_out_at=ran_out_at-make_interval(secs=>$2),
           ended_at=ended_at-make_interval(secs=>$2)
         WHERE learner_id=$1`,
        [learnerId, seconds],
      );
    const state = async (learnerId: string, credential: string) => {
      const response = await get(rewards(learnerId), credential);
      assert.equal(response.statusCode, 200, response.body);
      return response.json();
    };
    const sessions = async (learnerId: string) =>
      (
        await db.query(
          `SELECT end_reason,floor(charged)::int AS charged,day::text AS day,activity,
             (SELECT amount FROM amp_reward_ledger r WHERE r.id=s.ledger_id) AS ledger
           FROM amp_reward_sessions s WHERE learner_id=$1 ORDER BY started_at,id`,
          [learnerId],
        )
      ).rows as {
        end_reason: string | null;
        charged: number;
        day: string;
        activity: string;
        ledger: number | null;
      }[];
    /** Moves the learner's zone so that their midnight was `seconds` ago
     * (under a minute). */
    const midnightAgo = async (learnerId: string, seconds: number) => {
      const zone = (
        await db.query(
          `SELECT EXTRACT(EPOCH FROM clock_timestamp()-date_trunc('day',clock_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')::int AS utc`,
        )
      ).rows[0].utc as number;
      let east = (seconds - zone + 86_400) % 86_400; // local - UTC, seconds
      if (east > 43_200) east -= 86_400;
      const abs = Math.abs(east);
      const hms = [
        Math.floor(abs / 3600),
        Math.floor((abs % 3600) / 60),
        abs % 60,
      ]
        .map((n) => String(n).padStart(2, "0"))
        .join(":");
      // POSIX zones count west as positive.
      await db.query("UPDATE amp_people SET timezone=$2 WHERE learner_id=$1", [
        learnerId,
        `TST${east >= 0 ? "-" : "+"}${hms}`,
      ]);
      const local = (
        await db.query(
          "SELECT to_char(clock_timestamp() AT TIME ZONE amp_learner_zone($1),'HH24:MI:SS') AS t",
          [learnerId],
        )
      ).rows[0].t as string;
      assert.match(local, /^00:00:[0-5]\d$/, `local time ${local}`);
    };
    /** A family with rewards on, for a test of its own. */
    const onFamily = async (parentName: string, childName: string) => {
      const made = await family(parentName, childName);
      const on = await post(settings(made.classId), made.parent, {
        enabled: true,
      });
      assert.equal(on.statusCode, 200, on.body);
      return made;
    };

    await t.test(
      "any answer is practice in the report: a wrong one, too quick to make a minute",
      async () => {
        const { parent, learnerId, classId } = await onFamily(
          "Quick Fixture",
          "Quinn",
        );
        const read = async () =>
          (await get(`${settings(classId)}/students?${recent}`, parent)).json()
            .students[0];
        assert.equal((await read()).practiceMinutes, 0);
        await answer(parent, learnerId, { correct: false });
        const row = await read();
        assert.equal(row.earnedSeconds, 0);
        assert.equal(row.practiceMinutes, 0.1);
        // The share of time playing is of measured time, as it always was:
        // the least practice said above is in no share. None measured yet.
        assert.equal(row.rewardShare, null);
      },
    );

    const maya = await family("Marisol Fixture", "Maya");
    const kai = await family("Kofi Fixture", "Kai");

    await t.test(
      "off by default: nothing changes and nothing is written",
      async () => {
        const first = await answer(maya.parent, maya.learnerId);
        assert.equal(first.body.correct, true);
        assert.equal("reward" in first.body, false, "the answer is unchanged");
        await answer(maya.parent, maya.learnerId, { correct: false });
        assert.deepEqual(await state(maya.learnerId, maya.parent), {
          enabled: false,
        });
        for (const [path, body] of [
          ["session", { tab: "tab-a", seq: 1 }],
          [
            "session/check-in",
            { activity: "hub", active: true, tab: "tab-a", seq: 1 },
          ],
          ["session/end", {}],
          ["purchases", { requestId: randomUUID(), itemId: "top-stripes" }],
          ["equipped", { slot: "top", itemId: null }],
        ] as const) {
          const refused = await post(
            `${rewards(maya.learnerId)}/${path}`,
            maya.parent,
            body,
          );
          assert.equal(refused.statusCode, 409, path);
          assert.equal(refused.json().error, "rewards-off");
        }
        assert.equal(await rewardRows(maya.learnerId), "0");
        const classSettings = await get(settings(maya.classId), maya.parent);
        assert.equal(classSettings.statusCode, 200, classSettings.body);
        assert.equal(classSettings.json().available, true);
        assert.equal(classSettings.json().settings.enabled, false);
        assert.deepEqual(classSettings.json().settings.dials, {});
        assert.equal(classSettings.json().canEdit, true);
        assert.equal(
          classSettings.json().dialDefaults["earn.secondsPerRightAnswer"],
          60,
        );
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
      "AMP_REWARDS=all costs a learner with rewards off no query in practice",
      async () => {
        const unset = await server(undefined);
        const all = await server("all");
        /** The queries a request makes, the pool's own setup aside. */
        const counted = async (
          via: typeof all,
          run: () => Promise<unknown>,
        ) => {
          await run();
          const before = via.asked.queries;
          await run();
          return via.asked.queries - before;
        };
        const read = (via: typeof all) =>
          counted(via, async () => {
            const response = await get(
              `/api/v1/learners/${maya.learnerId}/practice-state`,
              maya.parent,
              via.app,
            );
            assert.equal(response.statusCode, 200, response.body);
            assert.equal("rewards" in response.json(), false, response.body);
          });
        const without = await read(unset);
        assert.ok(without > 0);
        assert.equal(await read(all), without, "the practice-state read");
        const right = async (via: typeof all) => {
          const problems = [
            await serve(maya.parent, maya.learnerId),
            await serve(maya.parent, maya.learnerId),
          ];
          return counted(via, async () => {
            const problem = problems.shift()!;
            const response = await post(
              `/api/v1/learners/${maya.learnerId}/attempts`,
              maya.parent,
              {
                problemId: problem.public.id,
                requestId: randomUUID(),
                response: problem.answer,
              },
              via.app,
            );
            assert.equal(response.statusCode, 200, response.body);
          });
        };
        // The learner's first answers write what later ones only read.
        await right(unset);
        assert.equal(await right(all), await right(unset), "an answer");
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
                { leftOff: true },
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
            "rewards" in
              (await get(experience(kai.classId), kai.parent)).json(),
            false,
          );
        } finally {
          services.rewards = "all";
        }
      },
    );

    let mayaToken = "";
    await t.test(
      "only the class's own teacher or parent changes its controls and dials",
      async () => {
        for (const response of [
          await get(settings(maya.classId), kai.parent),
          await post(settings(maya.classId), kai.parent, { enabled: true }),
          await get(`${settings(maya.classId)}/students?${recent}`, kai.parent),
        ])
          assert.equal(response.statusCode, 404, response.body);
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
        assert.equal(
          (await get(rewards(kai.learnerId), mayaToken)).statusCode,
          404,
        );
        const empty = await post(settings(maya.classId), maya.parent, {
          enabled: true,
          marketOpens: "days",
        });
        assert.equal(empty.statusCode, 400, empty.body);
        // A dial an adult may not set, or out of its range: refused.
        for (const dials of [
          { "burn.hub": 0 },
          { "earn.secondsPerRightAnswer": 5 },
          { "session.lapseSeconds": 600 },
        ])
          assert.equal(
            (await post(settings(maya.classId), maya.parent, { dials }))
              .statusCode,
            400,
            JSON.stringify(dials),
          );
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
      "a right answer adds a minute to the bank, once, with or without help",
      async () => {
        const paid = await answer(maya.parent, maya.learnerId);
        assert.deepEqual(paid.body.reward, {
          earned: 60,
          balance: 60,
          entrySeconds: 600,
        });
        const retry = await post(
          `/api/v1/learners/${maya.learnerId}/attempts`,
          maya.parent,
          paid.payload,
        );
        assert.equal(retry.statusCode, 200, retry.body);
        assert.equal((await ledger(maya.learnerId)).length, 1);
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
          [[60, "correct", paid.problem.public.id, "time-bank-v1"]],
        );
        const miss = await answer(maya.parent, maya.learnerId, {
          correct: false,
        });
        assert.equal(miss.body.reward.earned, 0);
        const helped = await answer(maya.parent, maya.learnerId, {
          hint: true,
        });
        assert.equal(helped.body.assisted, true);
        assert.equal(helped.body.reward.earned, 60, "help is never penalized");
        const rapid = await answer(maya.parent, maya.learnerId, { after: 1 });
        assert.equal(rapid.body.correct, true);
        assert.equal(rapid.body.reward.earned, 0);
        const steady = await answer(maya.parent, maya.learnerId, { after: 3 });
        assert.equal(steady.body.reward.earned, 60);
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
        assert.equal(own.reward.earned, 60);
        assert.equal(own.reward.balance, 240);
      },
    );

    await t.test("a learner cannot grant themselves time", async () => {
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
      for (const body of [
        { activity: "hub", active: true, seconds: 100 },
        { activity: "hub", active: true, charged: 0 },
      ])
        assert.equal(
          (
            await post(
              `${sessionPath(maya.learnerId)}/check-in`,
              mayaToken,
              body,
            )
          ).statusCode,
          400,
        );
      for (const path of ["ledger", "balance", "points", "grants", "visit"]) {
        const response = await post(
          `${rewards(maya.learnerId)}/${path}`,
          mayaToken,
          { amount: 100 },
        );
        assert.equal(response.statusCode, 404, path);
      }
      await assert.rejects(
        db.query(
          `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
           VALUES($1,$2,-100000,'purchase',$3,'time-bank-v1',repeat('0',64))`,
          [randomUUID(), maya.learnerId, randomUUID()],
        ),
        /overdraft/,
      );
      await assert.rejects(
        db.query(
          "UPDATE amp_reward_ledger SET amount=100 WHERE learner_id=$1",
          [maya.learnerId],
        ),
        /append-only/,
      );
    });

    await t.test(
      "the entry minimum: one second short stays shut, exactly at it opens",
      async () => {
        const before = await state(maya.learnerId, mayaToken);
        assert.equal(before.enabled, true);
        assert.equal(before.balance, 240);
        assert.equal(before.entrySeconds, 600);
        assert.deepEqual(before.display, {
          unit: "points",
          pointsPerSecond: 1,
        });
        assert.deepEqual(before.market, {
          open: false,
          reason: "market-locked",
        });
        assert.equal(before.session, null);
        assert.equal(
          (
            await post(`${rewards(maya.learnerId)}/purchases`, mayaToken, {
              requestId: randomUUID(),
              itemId: "top-stripes",
            })
          ).json().error,
          "session-needed",
        );
        await seed(maya.learnerId, 359);
        assert.equal(
          (await start(maya.learnerId, mayaToken)).json().error,
          "market-locked",
          "599 of 600",
        );
        await seed(maya.learnerId, 1);
        const opened = await start(maya.learnerId, mayaToken);
        assert.equal(opened.statusCode, 200, opened.body);
        const { session } = opened.json();
        assert.equal(session.activity, "hub");
        assert.equal(session.standing, "running");
        assert.equal(session.rate, 0.25);
        assert.equal(session.checkInSeconds, 15);
        assert.equal(opened.json().balance, 600);
        // Asking again, or a refresh: the same session.
        const again = await start(maya.learnerId, mayaToken);
        assert.equal(again.json().session.id, session.id);
        assert.equal((await sessions(maya.learnerId)).length, 1);
      },
    );

    await t.test(
      "the meter: a quarter in the studio, nothing while hidden, save and keep the exact rest",
      async () => {
        // In the hub since the start: 40 s at a quarter is 10.
        await ago(maya.learnerId, 40);
        const studio = await checkIn(maya.learnerId, mayaToken, "studio");
        assert.equal(studio.statusCode, 200, studio.body);
        assert.equal(studio.json().balance, 590);
        assert.equal(studio.json().session.activity, "studio");
        // The tab is hidden: the next 40 s cost nothing.
        await ago(maya.learnerId, 20);
        assert.equal(
          (await checkIn(maya.learnerId, mayaToken, "studio", false)).json()
            .balance,
          585,
        );
        await ago(maya.learnerId, 40);
        const back = await checkIn(maya.learnerId, mayaToken, "studio");
        assert.equal(back.json().balance, 585, "hidden time is free");
        // Everyone reads the same bank while the session is open.
        assert.equal((await state(maya.learnerId, maya.parent)).balance, 585);
        // The way back to practice ("Earn more"): 8 s more in the studio,
        // then nothing more is spent.
        await ago(maya.learnerId, 8);
        const saved = await save(maya.learnerId, mayaToken);
        assert.equal(saved.statusCode, 200, saved.body);
        // The answer says the market is locked again: practice's badge
        // reads it from here.
        assert.deepEqual(saved.json(), {
          session: null,
          ended: "saved",
          balance: 583,
          market: { open: false, reason: "market-locked" },
        });
        assert.deepEqual(await sessions(maya.learnerId), [
          {
            end_reason: "saved",
            charged: 17,
            day: (await sessions(maya.learnerId))[0]!.day,
            activity: "studio",
            ledger: -17,
          },
        ]);
        assert.equal(
          (await ledger(maya.learnerId)).reduce((sum, r) => sum + r.amount, 0),
          583,
          "one ledger row when it closed",
        );
        // Beside what it charged, how long it was open by the wall clock:
        // the 108 s, hidden time included.
        assert.equal(
          (
            await db.query(
              "SELECT round(open_seconds)::int AS s FROM amp_reward_sessions WHERE learner_id=$1",
              [maya.learnerId],
            )
          ).rows[0].s,
          108,
        );
        // 583 is short of 600 again: three right answers open it.
        const gate = await state(maya.learnerId, mayaToken);
        assert.deepEqual(gate.market, { open: false, reason: "market-locked" });
        for (let i = 0; i < 1; i++) await answer(maya.parent, maya.learnerId);
        assert.deepEqual((await state(maya.learnerId, mayaToken)).market, {
          open: true,
          reason: null,
        });
      },
    );

    await t.test(
      "a lost connection: paused, resumed within the window with no minimum and the gap charged, closed after it charged to the resume window",
      async () => {
        const lily = await onFamily("Lior Fixture", "Lily");
        await seed(lily.learnerId, 620);
        assert.equal(
          (await start(lily.learnerId, lily.parent)).statusCode,
          200,
        );
        await ago(lily.learnerId, 40);
        assert.equal(
          (await checkIn(lily.learnerId, lily.parent, "hub")).json().balance,
          610,
        );
        // Gone 100 s: paused.
        await ago(lily.learnerId, 100);
        assert.equal(
          (await state(lily.learnerId, lily.parent)).session.standing,
          "paused",
        );
        // Back within the window, under the minimum now: the same session,
        // and the gap is charged in full at what the page said last (100 s
        // at a quarter is 25): a page that goes quiet pays what it would
        // have paid checking in.
        const resumed = await checkIn(lily.learnerId, lily.parent, "hub");
        assert.equal(resumed.json().session.standing, "running");
        assert.equal(resumed.json().balance, 585, "35 in all");
        assert.equal((await sessions(lily.learnerId)).length, 1);
        // A refresh (a start from the badge again) goes on with it too.
        await ago(lily.learnerId, 30);
        const refreshed = await start(lily.learnerId, lily.parent);
        assert.equal(refreshed.statusCode, 200, refreshed.body);
        assert.equal(
          refreshed.json().balance,
          578,
          "42.5 in all, rounded in the child's favor",
        );
        // A page that never checks in again, its last word that the learner
        // was there: closed, charged to the resume window (120 s at a
        // quarter), and that gap never again.
        await ago(lily.learnerId, 200);
        const after = await state(lily.learnerId, lily.parent);
        assert.equal(after.session, null);
        assert.equal(
          after.ended,
          "lapsed",
          "it ended where the charge ended: the resume window after the last word, 80 s ago",
        );
        const [only] = await sessions(lily.learnerId);
        assert.equal(only!.end_reason, "lapsed");
        assert.equal(only!.charged, 72);
        assert.equal(only!.ledger, -72);
        assert.equal(after.balance, 548);
        // A check-in to a closed session says so and charges nothing.
        const late = await checkIn(lily.learnerId, lily.parent, "hub");
        assert.equal(late.statusCode, 200, late.body);
        assert.equal(late.json().session, null);
        assert.equal(late.json().balance, 548);
        // Paused, back (the gap charged), gone again: the second gap to
        // the resume window, not the first's twice.
        await seed(lily.learnerId, 400);
        assert.equal(
          (await start(lily.learnerId, lily.parent)).statusCode,
          200,
        );
        await ago(lily.learnerId, 100);
        assert.equal(
          (await checkIn(lily.learnerId, lily.parent, "hub")).json().balance,
          923,
          "the gap: 100 s at a quarter",
        );
        await ago(lily.learnerId, 200);
        assert.equal((await state(lily.learnerId, lily.parent)).balance, 893);
        assert.equal((await sessions(lily.learnerId)).at(-1)!.charged, 55);
        // Gone honestly: the page's last word was that the learner had
        // left, and the close charges nothing for the gap.
        assert.equal(
          (await start(lily.learnerId, lily.parent)).statusCode,
          200,
        );
        await ago(lily.learnerId, 20);
        await checkIn(lily.learnerId, lily.parent, "hub", false);
        await ago(lily.learnerId, 200);
        assert.equal((await state(lily.learnerId, lily.parent)).balance, 888);
        const honest = (await sessions(lily.learnerId)).at(-1)!;
        assert.deepEqual([honest.end_reason, honest.charged], ["lapsed", 5]);
      },
    );

    await t.test(
      "a tab left open and hidden keeps nothing alive; a look away and back goes on, the gap free",
      async () => {
        const bo = await onFamily("Bea Fixture", "Bo");
        await seed(bo.learnerId, 1000);
        assert.equal((await start(bo.learnerId, bo.parent)).statusCode, 200);
        await ago(bo.learnerId, 20);
        // The learner looks away: the page says so, and keeps saying so.
        await checkIn(bo.learnerId, bo.parent, "hub", false);
        for (let i = 0; i < 3; i++) {
          await ago(bo.learnerId, 20);
          await checkIn(bo.learnerId, bo.parent, "hub", false);
        }
        // Back after 60 s: the same session, nothing charged for the gap.
        const back = await checkIn(bo.learnerId, bo.parent, "hub");
        assert.equal(back.json().session.standing, "running");
        assert.equal(back.json().balance, 995, "the 20 s before, at a quarter");
        assert.equal((await sessions(bo.learnerId)).length, 1);
        // Gone all day, the tab still checking in from behind another.
        await checkIn(bo.learnerId, bo.parent, "hub", false);
        for (let i = 0; i < 12; i++) {
          await ago(bo.learnerId, 15);
          await checkIn(bo.learnerId, bo.parent, "hub", false);
        }
        const left = await state(bo.learnerId, bo.parent);
        assert.equal(
          left.session,
          null,
          "over once no word said they were there",
        );
        assert.equal(left.balance, 995);
        const [only] = await sessions(bo.learnerId);
        assert.deepEqual([only!.end_reason, only!.charged], ["lapsed", 5]);
        // Clicking back in later: a new visit, through the gate.
        const later = await checkIn(bo.learnerId, bo.parent, "hub");
        assert.equal(later.json().session, null);
        // A split (an adult's change) reached by a hidden tab's word is no
        // word that the learner is there either.
        assert.equal((await start(bo.learnerId, bo.parent)).statusCode, 200);
        await checkIn(bo.learnerId, bo.parent, "hub", false);
        for (let i = 0; i < 6; i++) {
          await ago(bo.learnerId, 15);
          await checkIn(bo.learnerId, bo.parent, "hub", false);
        }
        await post(settings(bo.classId), bo.parent, {
          dials: { "limit.dailySeconds": 3600 },
        });
        const split = await checkIn(bo.learnerId, bo.parent, "hub", false);
        assert.equal(split.json().session.standing, "running");
        await ago(bo.learnerId, 31);
        const gone = await checkIn(bo.learnerId, bo.parent, "hub", false);
        assert.equal(gone.json().session, null);
        assert.deepEqual(
          (await sessions(bo.learnerId)).map((row) => row.end_reason),
          ["lapsed", "terms", "lapsed"],
        );
      },
    );

    await t.test(
      "midnight: the next day's session goes on only if the class's schedule opens the market that day",
      async () => {
        const fay = await onFamily("Fern Fixture", "Fay");
        await seed(fay.learnerId, 3000);
        await midnightAgo(fay.learnerId, 20);
        const today = (
          await db.query(
            "SELECT EXTRACT(DOW FROM (clock_timestamp() AT TIME ZONE amp_learner_zone($1))::date)::int AS d",
            [fay.learnerId],
          )
        ).rows[0].d as number;
        const yesterday = (today + 6) % 7;
        const schedule = (body: object) =>
          db.query(
            `UPDATE amp_reward_class_settings SET market_opens=$2,market_days=$3::smallint[],practice_answers=$4
             WHERE class_id=$1`,
            [
              fay.classId,
              ...Object.values({
                opens: "always",
                days: [],
                answers: 20,
                ...body,
              }),
            ],
          );
        /** The open session was last seen 5 s before midnight, in
         * yesterday. */
        const yesterdays = () =>
          db.query(
            `UPDATE amp_reward_sessions SET day=today-1,started_at=midnight-interval '5 seconds',
               last_seen_at=midnight-interval '5 seconds',last_active_at=midnight-interval '5 seconds'
             FROM (SELECT d AS today,d::timestamp AT TIME ZONE amp_learner_zone($1) AS midnight
               FROM (SELECT (clock_timestamp() AT TIME ZONE amp_learner_zone($1))::date AS d) local) now
             WHERE learner_id=$1 AND ended_at IS NULL`,
            [fay.learnerId],
          );
        // Fridays only, into Saturday: yesterday's visit ends at midnight.
        await schedule({ opens: "days", days: [today] });
        assert.equal((await start(fay.learnerId, fay.parent)).statusCode, 200);
        await yesterdays();
        await schedule({ opens: "days", days: [yesterday] });
        const saturday = await checkIn(fay.learnerId, fay.parent, "hub");
        assert.equal(saturday.statusCode, 200, saturday.body);
        assert.equal(saturday.json().session, null);
        assert.deepEqual(
          (await sessions(fay.learnerId)).map((row) => row.end_reason),
          ["midnight"],
        );
        // After practice: today's answers open the next day's session...
        await schedule({ opens: "after-practice", answers: 1 });
        await answer(fay.parent, fay.learnerId);
        await db.query(
          "UPDATE amp_attempts SET created_at=clock_timestamp() WHERE learner_id=$1",
          [fay.learnerId],
        );
        assert.equal((await start(fay.learnerId, fay.parent)).statusCode, 200);
        await yesterdays();
        const practiced = await checkIn(fay.learnerId, fay.parent, "hub");
        assert.equal(practiced.json().session.standing, "running");
        // ...and with none today, the visit ends at midnight, with no
        // minimum asked: it is the schedule, not the bank, that closes it.
        await yesterdays();
        await db.query(
          "UPDATE amp_attempts SET created_at=created_at-interval '2 days' WHERE learner_id=$1",
          [fay.learnerId],
        );
        const none = await checkIn(fay.learnerId, fay.parent, "hub");
        assert.equal(none.json().session, null);
        assert.deepEqual(
          (await sessions(fay.learnerId)).map((row) => row.end_reason),
          ["midnight", "midnight", "midnight"],
        );
        // The same at midnight with no word at all: the state's read.
        await schedule({});
        assert.equal((await start(fay.learnerId, fay.parent)).statusCode, 200);
        await yesterdays();
        await schedule({ opens: "days", days: [yesterday] });
        assert.equal((await save(fay.learnerId, fay.parent)).statusCode, 200);
        assert.equal(
          (await sessions(fay.learnerId)).at(-1)!.end_reason,
          "midnight",
        );
      },
    );

    await t.test(
      "a visit begun and never checked in spends nothing, begun anew or gone on with",
      async () => {
        const una = await onFamily("Ugo Fixture", "Una");
        await seed(una.learnerId, 1000);
        const balance = async () =>
          (await state(una.learnerId, una.parent)).balance as number;
        const begin = (activity?: string, tab?: string) =>
          open(una.learnerId, una.parent, activity, tab);
        // Begun, and left before the market was on screen: no page ever said
        // the learner was there.
        for (const activity of ["hub", "game:test-sums"]) {
          const begun = await begin(activity);
          assert.equal(begun.statusCode, 200, begun.body);
          // The page that opens counts from its first frame, as before.
          assert.equal(begun.json().session.active, true);
          assert.equal(begun.json().session.activity, activity);
          await ago(una.learnerId, 600);
          assert.equal(await balance(), 1000, activity);
          assert.deepEqual((await sessions(una.learnerId)).at(-1), {
            end_reason: "lapsed",
            charged: 0,
            day: (await sessions(una.learnerId)).at(-1)!.day,
            // Nobody was ever in the game.
            activity: "hub",
            ledger: null,
          });
        }
        // Gone on with, by the tab that left it and by a page that never
        // said another word: only the time it was there is spent.
        assert.equal((await begin("hub")).statusCode, 200);
        await checkIn(una.learnerId, una.parent, "hub");
        await ago(una.learnerId, 40);
        await checkIn(una.learnerId, una.parent, "hub", false);
        for (const tab of ["tab-a", "tab-b"]) {
          await ago(una.learnerId, 60);
          const again = await begin("hub", tab);
          assert.equal(again.statusCode, 200, again.body);
          assert.equal(again.json().session.active, true);
        }
        await ago(una.learnerId, 600);
        assert.equal(await balance(), 990);
        // A page that is there keeps paying through a second start of its own.
        assert.equal((await begin("hub")).statusCode, 200);
        await checkIn(una.learnerId, una.parent, "hub");
        assert.equal((await begin("hub")).statusCode, 200);
        await ago(una.learnerId, 40);
        await checkIn(una.learnerId, una.parent, "hub", false);
        await ago(una.learnerId, 600);
        assert.equal(await balance(), 980);
      },
    );

    await t.test(
      "a game opened and never on screen takes neither the bank nor the day's away time, however much of that is left",
      async () => {
        const ida = await onFamily("Igor Fixture", "Ida");
        await seed(ida.learnerId, 1500);
        const game = "game:test-sums";
        const balance = async () =>
          (await state(ida.learnerId, ida.parent)).balance as number;
        const away = async () =>
          (
            await db.query(
              "SELECT COALESCE(sum(away_seconds),0)::int AS away FROM amp_reward_sessions WHERE learner_id=$1",
              [ida.learnerId],
            )
          ).rows[0].away as number;
        const begin = () => open(ida.learnerId, ida.parent, game);
        const never = async (what: string) => {
          const [bank, used] = [await balance(), await away()];
          assert.equal((await begin()).statusCode, 200);
          await ago(ida.learnerId, 600);
          assert.equal(await balance(), bank, `${what}: the bank`);
          assert.equal(await away(), used, `${what}: the away time`);
        };
        await never("a fresh day");
        // Ordinary pauses, each past a word that the child is there, until
        // the day's free away time (600 s) is gone.
        assert.equal(
          (await start(ida.learnerId, ida.parent, game)).statusCode,
          200,
        );
        for (let pause = 0; pause < 7; pause++) {
          await checkIn(ida.learnerId, ida.parent, game, false);
          await ago(ida.learnerId, 100);
          await checkIn(ida.learnerId, ida.parent, game);
        }
        assert.equal(await away(), 600);
        // The game's screen goes; its visit lapses. Then "Open the market",
        // and gone before the answer.
        await checkIn(ida.learnerId, ida.parent, "hub", false);
        await ago(ida.learnerId, 600);
        await never("no away time left");
        // Gone on with, while the visit is still open: the same.
        assert.equal(
          (await start(ida.learnerId, ida.parent, game)).statusCode,
          200,
        );
        await checkIn(ida.learnerId, ida.parent, "hub", false);
        await never("gone on with");
        // On screen, and paused past the free time: play, as before.
        const bank = await balance();
        await begin();
        await checkIn(ida.learnerId, ida.parent, game, false);
        await ago(ida.learnerId, 40);
        await checkIn(ida.learnerId, ida.parent, "hub", false);
        assert.ok((await balance()) < bank, "a paused game past its free time");
      },
    );

    await t.test(
      "a page that checks in once a minute pays every minute in full",
      async () => {
        const ivo = await onFamily("Ines Fixture", "Ivo");
        await seed(ivo.learnerId, 1000);
        assert.equal(
          (await start(ivo.learnerId, ivo.parent, "game:test-sums")).statusCode,
          200,
        );
        // Four minutes, a check-in each: each minute at half is 30.
        for (let minute = 0; minute < 4; minute++) {
          await ago(ivo.learnerId, 60);
          const word = await checkIn(
            ivo.learnerId,
            ivo.parent,
            "game:test-sums",
          );
          assert.equal(word.statusCode, 200, word.body);
        }
        assert.equal((await state(ivo.learnerId, ivo.parent)).balance, 880);
        assert.equal((await save(ivo.learnerId, ivo.parent)).statusCode, 200);
      },
    );

    await t.test(
      "two tabs or devices: a hidden one changes nothing, the one where the learner is holds the session, the wall clock is charged once",
      async () => {
        const dev = await onFamily("Dara Fixture", "Dev");
        await seed(dev.learnerId, 1000);
        assert.equal(
          (await start(dev.learnerId, dev.parent, "game:test-sums", "game-tab"))
            .statusCode,
          200,
        );
        const now = async () => {
          const open = (await state(dev.learnerId, dev.parent)).session;
          return [open.activity, open.active];
        };
        // A hub tab left open behind the game, hidden: its word changes
        // nothing.
        await ago(dev.learnerId, 30);
        const hidden = await checkIn(
          dev.learnerId,
          dev.parent,
          "hub",
          false,
          "hub-tab",
        );
        assert.equal(hidden.statusCode, 200, hidden.body);
        assert.deepEqual(await now(), ["game:test-sums", true]);
        // The game's own check-in: 30 s at half, charged.
        assert.equal(
          (
            await checkIn(
              dev.learnerId,
              dev.parent,
              "game:test-sums",
              true,
              "game-tab",
            )
          ).json().balance,
          985,
        );
        // Both at the same moment: the wall clock once, and the game holds.
        await ago(dev.learnerId, 30);
        const [a, b] = await Promise.all([
          checkIn(
            dev.learnerId,
            dev.parent,
            "game:test-sums",
            true,
            "game-tab",
          ),
          checkIn(dev.learnerId, dev.parent, "hub", false, "hub-tab"),
        ]);
        assert.equal(a.statusCode, 200, a.body);
        assert.equal(b.statusCode, 200, b.body);
        assert.equal(a.json().session.id, b.json().session.id);
        assert.equal((await state(dev.learnerId, dev.parent)).balance, 970);
        assert.deepEqual(await now(), ["game:test-sums", true]);
        assert.equal((await sessions(dev.learnerId)).length, 1);
        // The other tab, a cheaper place, cannot take the session from the
        // game's page while it checks in that the learner is there.
        const beside = await checkIn(
          dev.learnerId,
          dev.parent,
          "studio",
          true,
          "hub-tab",
        );
        assert.equal(beside.json().counted, false);
        assert.deepEqual(await now(), ["game:test-sums", true]);
        // The learner goes to the other tab: the game's tab, hidden, says
        // so; the other takes the session over, and the game's tab changes
        // nothing after.
        await checkIn(
          dev.learnerId,
          dev.parent,
          "game:test-sums",
          false,
          "game-tab",
        );
        const taken = await checkIn(
          dev.learnerId,
          dev.parent,
          "studio",
          true,
          "hub-tab",
        );
        assert.equal(taken.json().session.activity, "studio");
        await ago(dev.learnerId, 40);
        await checkIn(
          dev.learnerId,
          dev.parent,
          "game:test-sums",
          false,
          "game-tab",
        );
        assert.deepEqual(await now(), ["studio", true]);
        // A word from the holding tab older than one already counted (it
        // was on its way) changes nothing either.
        await checkIn(dev.learnerId, dev.parent, "studio", false, "hub-tab", 1);
        assert.deepEqual(await now(), ["studio", true]);
        assert.equal(
          (
            await checkIn(dev.learnerId, dev.parent, "studio", true, "hub-tab")
          ).json().balance,
          960,
          "40 s in the studio at a quarter",
        );
        // An unlisted game, a film, a made-up place: refused, nothing charged.
        assert.equal(
          (
            await checkIn(
              dev.learnerId,
              dev.parent,
              "game:not-listed",
              true,
              "hub-tab",
            )
          ).statusCode,
          404,
        );
        for (const activity of ["film:intro", "lobby", "game:"])
          assert.equal(
            (
              await checkIn(
                dev.learnerId,
                dev.parent,
                activity,
                true,
                "hub-tab",
              )
            ).statusCode,
            400,
            activity,
          );
        // A game for fun spends at full speed.
        await checkIn(
          dev.learnerId,
          dev.parent,
          "game:test-balloons",
          true,
          "hub-tab",
        );
        await ago(dev.learnerId, 20);
        assert.equal(
          (
            await checkIn(dev.learnerId, dev.parent, "hub", true, "hub-tab")
          ).json().balance,
          940,
        );
        assert.equal((await save(dev.learnerId, dev.parent)).statusCode, 200);
      },
    );

    await t.test(
      "an adult's change reaches an open session; rewards off closes it, charged to then",
      async () => {
        const ada = await onFamily("Abe Fixture", "Ada");
        await seed(ada.learnerId, 3000);
        assert.equal((await start(ada.learnerId, ada.parent)).statusCode, 200);
        await ago(ada.learnerId, 40);
        assert.equal(
          (await checkIn(ada.learnerId, ada.parent, "hub")).json().balance,
          2990,
        );
        // The parent sets a one-minute day mid-play: the next check-in
        // closes what came before under the old terms and goes on under
        // the new, with no entry minimum.
        assert.equal(
          (
            await post(settings(ada.classId), ada.parent, {
              dials: { "limit.dailySeconds": 60 },
            })
          ).statusCode,
          200,
        );
        const split = await checkIn(
          ada.learnerId,
          ada.parent,
          "game:test-balloons",
        );
        assert.equal(split.statusCode, 200, split.body);
        assert.equal(split.json().session.limitLeftSeconds, 50);
        // A game for fun: the limit's 50 s, then the round's grace, and it
        // closes for the day.
        await ago(ada.learnerId, 40);
        await checkIn(ada.learnerId, ada.parent, "game:test-balloons");
        await ago(ada.learnerId, 40);
        const over = await checkIn(
          ada.learnerId,
          ada.parent,
          "game:test-balloons",
        );
        assert.equal(over.json().session, null);
        assert.equal(over.json().ended, "daily-limit");
        assert.deepEqual(
          (await sessions(ada.learnerId)).map((row) => [
            row.end_reason,
            row.charged,
          ]),
          [
            ["terms", 10],
            ["daily-limit", 50],
          ],
        );
        // Rewards turned off under an open session: the check-in closes it
        // with what it charged, and says so.
        assert.equal(
          (
            await post(settings(ada.classId), ada.parent, {
              dials: { "limit.dailySeconds": null },
            })
          ).statusCode,
          200,
        );
        assert.equal((await start(ada.learnerId, ada.parent)).statusCode, 200);
        await ago(ada.learnerId, 40);
        await post(settings(ada.classId), ada.parent, { enabled: false });
        const off = await checkIn(ada.learnerId, ada.parent, "hub");
        assert.equal(off.statusCode, 200, off.body);
        assert.deepEqual(off.json(), {
          session: null,
          ended: "rewards-off",
          balance: 2930,
        });
        const closed = (await sessions(ada.learnerId)).at(-1)!;
        assert.deepEqual(
          [closed.end_reason, closed.charged, closed.ledger],
          ["rewards-off", 10, -10],
        );
        // Read with nothing but the state: closed the same way.
        await post(settings(ada.classId), ada.parent, { enabled: true });
        assert.equal((await start(ada.learnerId, ada.parent)).statusCode, 200);
        await ago(ada.learnerId, 20);
        await post(settings(ada.classId), ada.parent, { enabled: false });
        assert.deepEqual(await state(ada.learnerId, ada.parent), {
          enabled: false,
        });
        const last = (await sessions(ada.learnerId)).at(-1)!;
        assert.deepEqual([last.end_reason, last.charged], ["rewards-off", 5]);
        // Read from practice's side, the session long gone quiet: closed as
        // turned off, charged to the resume window (120 s at a quarter),
        // not left to lapse.
        await post(settings(ada.classId), ada.parent, { enabled: true });
        assert.equal((await start(ada.learnerId, ada.parent)).statusCode, 200);
        await post(settings(ada.classId), ada.parent, { enabled: false });
        await ago(ada.learnerId, 300);
        const practice = await get(
          `/api/v1/learners/${ada.learnerId}/practice-state`,
          ada.parent,
        );
        assert.equal(practice.statusCode, 200, practice.body);
        const fromPractice = (await sessions(ada.learnerId)).at(-1)!;
        assert.deepEqual(
          [fromPractice.end_reason, fromPractice.charged],
          ["rewards-off", 30],
        );
      },
    );

    await t.test(
      "with no entry minimum, an empty bank opens no place that spends time, and grants no round's grace",
      async () => {
        const nia = await onFamily("Nadia Fixture", "Nia");
        await db.query(
          "INSERT INTO amp_reward_policy_assignments(id,learner_id,policy_version) VALUES($1,$2,'coins-v1')",
          [randomUUID(), nia.learnerId],
        );
        const game = await start(nia.learnerId, nia.parent, "game:test-sums");
        assert.equal(game.statusCode, 409, game.body);
        assert.equal(game.json().error, "not-enough-time");
        // The hub costs nothing here: it opens on an empty bank.
        assert.equal((await start(nia.learnerId, nia.parent)).statusCode, 200);
        // From it, a game: refused, with no round's grace, and the free
        // hub goes on.
        const into = await checkIn(nia.learnerId, nia.parent, "game:test-sums");
        assert.equal(into.statusCode, 409, into.body);
        assert.equal(into.json().error, "not-enough-time");
        const still = await state(nia.learnerId, nia.parent);
        assert.equal(still.session.activity, "hub");
        assert.equal(still.session.standing, "running");
        assert.equal(still.ended, null);
        assert.deepEqual(
          (await sessions(nia.learnerId)).map((row) => row.end_reason),
          [null],
        );
        // A bank run dry earlier, then saved with nothing to charge: no
        // ledger row of its own. Practice since then makes it old news.
        await save(nia.learnerId, nia.parent);
        await db.query(
          "UPDATE amp_reward_sessions SET end_reason='bank',ended_at=clock_timestamp()-interval '30 seconds' WHERE learner_id=$1",
          [nia.learnerId],
        );
        assert.equal((await state(nia.learnerId, nia.parent)).ended, "bank");
        await seed(nia.learnerId, 60);
        assert.equal(
          (await state(nia.learnerId, nia.parent)).ended,
          null,
          "time earned since it ran out: not shown as just run out",
        );
      },
    );

    await t.test(
      "a session's answer carries the gate: Earn more below the entry minimum says the market is locked",
      async () => {
        const ada = await onFamily("Adaeze Fixture", "Ada");
        await seed(ada.learnerId, 610);
        const opened = await start(ada.learnerId, ada.parent);
        assert.equal(opened.statusCode, 200, opened.body);
        assert.deepEqual(opened.json().market, { open: true, reason: null });
        // A minute in the hub at a quarter second a second: 15 s spent,
        // the bank now under the 600 s minimum.
        await ago(ada.learnerId, 60);
        const here = await checkIn(ada.learnerId, ada.parent, "hub");
        assert.deepEqual(here.json().market, { open: true, reason: null });
        const saved = await save(ada.learnerId, ada.parent);
        assert.equal(saved.statusCode, 200, saved.body);
        assert.equal(saved.json().session, null);
        assert.equal(saved.json().balance, 595);
        assert.deepEqual(saved.json().market, {
          open: false,
          reason: "market-locked",
        });
        // The same gate the state reads.
        assert.deepEqual(
          (await state(ada.learnerId, ada.parent)).market,
          saved.json().market,
        );
        // A late check-in after the visit closed says so too.
        const late = await checkIn(ada.learnerId, ada.parent, "hub", false);
        assert.deepEqual(late.json().market, saved.json().market);
      },
    );

    await t.test(
      "no double spend: a purchase checks the bank less the session's charge, under the lock",
      async () => {
        const pia = await onFamily("Paz Fixture", "Pia");
        // 1,505: the 1,500 cap, once 10 s of the studio are charged, is out
        // of reach.
        await seed(pia.learnerId, 1505);
        assert.equal(
          (await start(pia.learnerId, pia.parent, "studio")).statusCode,
          200,
        );
        await ago(pia.learnerId, 40);
        await checkIn(pia.learnerId, pia.parent, "studio");
        const buy = (itemId: string, requestId = randomUUID()) =>
          post(`${rewards(pia.learnerId)}/purchases`, pia.parent, {
            requestId,
            itemId,
          });
        assert.equal(
          (await buy("headwear-star-cap")).json().error,
          "not-enough-time",
        );
        // A 480 s backpack fits: 1,495 less 480.
        const requestId = randomUUID();
        const bought = await buy("accessory-backpack", requestId);
        assert.equal(bought.statusCode, 200, bought.body);
        assert.deepEqual(bought.json(), {
          itemId: "accessory-backpack",
          price: 480,
          balance: 1015,
        });
        assert.deepEqual(
          (await buy("accessory-backpack", requestId)).json(),
          bought.json(),
        );
        assert.equal(
          (await buy("shoes-high-tops", requestId)).json().error,
          "request-reused",
        );
        // A purchase and a check-in racing: both serialized, never below zero.
        await ago(pia.learnerId, 40);
        const [raced, ticked] = await Promise.all([
          buy("top-varsity"), // 960
          checkIn(pia.learnerId, pia.parent, "studio"),
        ]);
        assert.equal(ticked.statusCode, 200, ticked.body);
        const sum = async () =>
          (await ledger(pia.learnerId)).reduce(
            (total, r) => total + r.amount,
            0,
          );
        const balance = (await state(pia.learnerId, pia.parent))
          .balance as number;
        assert.ok(balance >= 0);
        assert.equal(raced.statusCode, 200, raced.body);
        assert.equal(balance, 1015 - 960 - 10);
        // The bank runs out in the studio: the session closes there, and
        // the ledger's sum is never below zero.
        await ago(pia.learnerId, 44);
        await checkIn(pia.learnerId, pia.parent, "studio");
        await ago(pia.learnerId, 44);
        await checkIn(pia.learnerId, pia.parent, "studio");
        await ago(pia.learnerId, 44);
        await checkIn(pia.learnerId, pia.parent, "studio");
        await ago(pia.learnerId, 44);
        await checkIn(pia.learnerId, pia.parent, "studio");
        await ago(pia.learnerId, 44);
        const out = await checkIn(pia.learnerId, pia.parent, "studio");
        assert.equal(out.json().session, null);
        assert.equal(out.json().ended, "bank");
        assert.equal(out.json().balance, 0);
        assert.equal(await sum(), 0);
        // A refresh says so again, until practice adds time: then the bank
        // that ran out is old news.
        assert.equal((await state(pia.learnerId, pia.parent)).ended, "bank");
        await seed(pia.learnerId, 60);
        assert.equal((await state(pia.learnerId, pia.parent)).ended, null);
        // Two purchases at once cannot both spend the same seconds.
        await seed(pia.learnerId, 940);
        assert.equal(
          (await start(pia.learnerId, pia.parent, "studio")).statusCode,
          200,
        );
        const [x, y] = await Promise.all([
          buy("top-lantern-jacket"), // 1,800: too dear alone
          buy("shoes-high-tops"), // 720
        ]);
        assert.deepEqual([x.statusCode, y.statusCode].sort(), [200, 409]);
        await seed(pia.learnerId, 1000);
        const [z, w] = await Promise.all([
          buy("face-painted"),
          buy("hair-sky-coils"),
        ]); // 720, 900 of 1,280
        assert.deepEqual(
          [z.statusCode, w.statusCode].sort(),
          [200, 409],
          `${z.body} ${w.body}`,
        );
        assert.ok((await sum()) >= 0);
        assert.equal((await save(pia.learnerId, pia.parent)).statusCode, 200);
      },
    );

    await t.test(
      "time runs out in a game: the round's grace, uncharged, then play ends",
      async () => {
        const gus = await onFamily("Gael Fixture", "Gus");
        await seed(gus.learnerId, 610);
        assert.equal(
          (await start(gus.learnerId, gus.parent, "game:test-balloons"))
            .statusCode,
          200,
        );
        await ago(gus.learnerId, 30);
        const ten = await checkIn(
          gus.learnerId,
          gus.parent,
          "game:test-balloons",
        );
        assert.equal(ten.json().balance, 580);
        // Spend down to 0 inside the lapse window, a check-in at a time.
        for (let i = 0; i < 14; i++) {
          await ago(gus.learnerId, 40);
          await checkIn(gus.learnerId, gus.parent, "game:test-balloons");
        }
        // 20 left: out 20 s into the next 30.
        await ago(gus.learnerId, 30);
        const zero = await checkIn(
          gus.learnerId,
          gus.parent,
          "game:test-balloons",
        );
        assert.equal(zero.statusCode, 200, zero.body);
        const view = zero.json().session;
        assert.equal(zero.json().balance, 0);
        assert.equal(view.standing, "grace");
        assert.equal(view.ranOut, "bank");
        assert.ok(
          view.graceSeconds > 8 && view.graceSeconds <= 10,
          String(view.graceSeconds),
        );
        // Grace is not charged, and the bank never goes below zero.
        await checkIn(gus.learnerId, gus.parent, "game:test-balloons");
        assert.equal((await state(gus.learnerId, gus.parent)).balance, 0);
        // Past the grace: play ends, whatever the page says.
        await ago(gus.learnerId, 11);
        const over = await checkIn(
          gus.learnerId,
          gus.parent,
          "game:test-balloons",
        );
        assert.equal(over.json().session, null);
        assert.equal(over.json().ended, "bank");
        const [closed] = await sessions(gus.learnerId);
        assert.equal(closed!.end_reason, "bank");
        assert.equal(closed!.ledger, -610);
      },
    );

    await t.test(
      "the daily limit: across sessions, closed for the day, open again after midnight in the learner's zone",
      async () => {
        const dot = await onFamily("Dina Fixture", "Dot");
        const limited = await post(settings(dot.classId), dot.parent, {
          dials: { "limit.dailySeconds": 600 },
        });
        assert.equal(limited.statusCode, 200, limited.body);
        assert.deepEqual(limited.json().settings.dials, {
          "limit.dailySeconds": 600,
        });
        await seed(dot.learnerId, 5000);
        // An earlier session today spent 590.
        assert.equal(
          (await start(dot.learnerId, dot.parent, "game:test-balloons"))
            .statusCode,
          200,
        );
        await db.query(
          "UPDATE amp_reward_sessions SET charged=590 WHERE learner_id=$1 AND ended_at IS NULL",
          [dot.learnerId],
        );
        assert.equal(
          (await save(dot.learnerId, dot.parent)).json().balance,
          4410,
        );
        const second = await start(
          dot.learnerId,
          dot.parent,
          "game:test-balloons",
        );
        assert.equal(second.json().session.limitLeftSeconds, 10);
        await ago(dot.learnerId, 15);
        const capped = await checkIn(
          dot.learnerId,
          dot.parent,
          "game:test-balloons",
        );
        assert.equal(capped.json().session.ranOut, "daily-limit");
        assert.equal(
          capped.json().balance,
          4400,
          "10 more, then the day's limit",
        );
        await ago(dot.learnerId, 25);
        assert.equal(
          (
            await checkIn(dot.learnerId, dot.parent, "game:test-balloons")
          ).json().ended,
          "daily-limit",
        );
        const shut = await state(dot.learnerId, dot.parent);
        assert.deepEqual(shut.market, { open: false, reason: "daily-limit" });
        assert.deepEqual(shut.today, { spentSeconds: 600, limitSeconds: 600 });
        assert.equal(
          (await start(dot.learnerId, dot.parent)).json().error,
          "daily-limit",
        );
        // Yesterday's spending, by the learner's own zone, no longer counts.
        await db.query(
          "UPDATE amp_reward_sessions SET day=day-1 WHERE learner_id=$1",
          [dot.learnerId],
        );
        assert.deepEqual((await state(dot.learnerId, dot.parent)).market, {
          open: true,
          reason: null,
        });

        // A session across midnight: its time before midnight is the old
        // day's, after it the new day's, and it goes on with no minimum.
        // The learner's zone puts midnight 20 s ago.
        await midnightAgo(dot.learnerId, 20);
        await db.query(
          "UPDATE amp_reward_sessions SET day=day-5 WHERE learner_id=$1",
          [dot.learnerId],
        );
        assert.equal(
          (await start(dot.learnerId, dot.parent, "game:test-balloons"))
            .statusCode,
          200,
        );
        // Opened 30 s ago, in yesterday.
        await db.query(
          `UPDATE amp_reward_sessions SET day=(clock_timestamp() AT TIME ZONE amp_learner_zone($1))::date-1,
             started_at=clock_timestamp()-interval '30 seconds',last_seen_at=clock_timestamp()-interval '30 seconds',
             last_active_at=clock_timestamp()-interval '30 seconds'
           WHERE learner_id=$1 AND ended_at IS NULL`,
          [dot.learnerId],
        );
        const across = await checkIn(
          dot.learnerId,
          dot.parent,
          "game:test-balloons",
        );
        assert.equal(across.statusCode, 200, across.body);
        assert.equal(across.json().session.standing, "running");
        const split = (await sessions(dot.learnerId)).slice(-2);
        assert.equal(split[0]!.end_reason, "midnight");
        assert.equal(split[1]!.end_reason, null);
        assert.notEqual(split[0]!.day, split[1]!.day);
        assert.ok(
          Math.abs(split[0]!.charged + split[1]!.charged - 30) <= 1,
          `${split[0]!.charged} + ${split[1]!.charged} is the 30 s, split at midnight`,
        );
        assert.ok(
          split[0]!.charged >= 8 && split[0]!.charged <= 11,
          String(split[0]!.charged),
        );
        assert.equal((await save(dot.learnerId, dot.parent)).statusCode, 200);
      },
    );

    await t.test(
      "an adult's dial beats a policy, the policy fills the rest, and the balance stays through changes",
      async () => {
        const ana = await onFamily("Abel Fixture", "Ana");
        await seed(ana.learnerId, 900);
        const balance = async () =>
          (await state(ana.learnerId, ana.parent)).balance;
        assert.equal(await balance(), 900);
        // The words of the market's way back to practice reach the page
        // as the learner's values say (`copy.backToPractice`).
        assert.deepEqual((await state(ana.learnerId, ana.parent)).copy, {
          backToPractice: "Earn more",
        });
        await assignRewardPolicy(db, { classId: ana.classId }, "coins-v1");
        const coins = await state(ana.learnerId, ana.parent);
        assert.equal(coins.policy, "coins-v1");
        assert.equal(coins.entrySeconds, 0);
        assert.equal(coins.display.unit, "coins");
        assert.equal(coins.balance, 900, "a new policy keeps the bank");
        assert.equal(
          (await get(settings(ana.classId), ana.parent)).json().dialDefaults[
            "bank.entrySeconds"
          ],
          0,
          "the dial shows the policy's value until an adult chooses",
        );
        // The adult chooses: the policy never overrides it.
        await post(settings(ana.classId), ana.parent, {
          dials: { "bank.entrySeconds": 300, "earn.secondsPerRightAnswer": 30 },
        });
        const chosen = await state(ana.learnerId, ana.parent);
        assert.equal(chosen.entrySeconds, 300);
        assert.equal(chosen.display.unit, "coins", "the policy fills the rest");
        assert.equal(chosen.balance, 900, "a dial keeps the bank");
        const paid = await answer(ana.parent, ana.learnerId);
        assert.deepEqual(paid.body.reward, {
          earned: 30,
          balance: 930,
          entrySeconds: 300,
        });
        // The row records the policy and every value that produced it.
        const row = (
          await db.query(
            `SELECT r.policy_version,t.policy_version AS terms_policy,t."values"
             FROM amp_reward_ledger r JOIN amp_reward_terms t ON t.id=r.terms_id
             WHERE r.learner_id=$1 AND r.reason='correct' AND r.source_id=$2`,
            [ana.learnerId, paid.problem.public.id],
          )
        ).rows[0];
        assert.equal(row.policy_version, "coins-v1");
        assert.equal(row.terms_policy, "coins-v1");
        const expected = resolveRewardValues({
          policy: (await import("../src/rewards/policy.js")).COINS_POLICY
            .values,
          dials: [
            { "bank.entrySeconds": 300, "earn.secondsPerRightAnswer": 30 },
          ],
        });
        assert.deepEqual(row.values, { ...expected });
        assert.equal(
          Object.keys(row.values).length,
          Object.keys(DEFAULT_VALUES).length,
        );
        // A session records its terms too, and its ledger row the same.
        assert.equal((await start(ana.learnerId, ana.parent)).statusCode, 200);
        await ago(ana.learnerId, 20);
        await checkIn(ana.learnerId, ana.parent, "studio");
        await ago(ana.learnerId, 20);
        await checkIn(ana.learnerId, ana.parent, "game:test-sums");
        await ago(ana.learnerId, 20);
        await save(ana.learnerId, ana.parent);
        const terms = (
          await db.query(
            `SELECT s.terms_id,s.policy_version,r.terms_id AS ledger_terms,t."values"
             FROM amp_reward_sessions s JOIN amp_reward_terms t ON t.id=s.terms_id
             LEFT JOIN amp_reward_ledger r ON r.id=s.ledger_id WHERE s.learner_id=$1`,
            [ana.learnerId],
          )
        ).rows[0];
        assert.equal(terms.policy_version, "coins-v1");
        assert.equal(terms.ledger_terms, terms.terms_id);
        assert.equal(terms.values["burn.hub"], 0);
        // coins-v1: hub and studio free, the math game at half.
        assert.equal(await balance(), 930 - 10);
        // The none policy for the learner alone: rewards off, the bank kept.
        await assignRewardPolicy(db, { learnerId: ana.learnerId }, "none-v1");
        assert.deepEqual(await state(ana.learnerId, ana.parent), {
          enabled: false,
        });
        const quiet = await answer(ana.parent, ana.learnerId);
        assert.equal("reward" in quiet.body, false);
        await assignRewardPolicy(
          db,
          { learnerId: ana.learnerId },
          "time-bank-v1",
        );
        assert.equal(await balance(), 920);
        await assert.rejects(
          assignRewardPolicy(db, { classId: ana.classId }, "rewards-made-up"),
          /Unknown reward policy/,
        );
        // A version this code doesn't know (a rollback): the default holds.
        await db.query(
          "INSERT INTO amp_reward_policy_assignments(id,learner_id,policy_version) VALUES($1,$2,'time-bank-v99')",
          [randomUUID(), ana.learnerId],
        );
        const original = console.error;
        console.error = () => {};
        try {
          const fallback = await state(ana.learnerId, ana.parent);
          assert.equal(fallback.policy, "time-bank-v1");
          const practice = await get(
            `/api/v1/learners/${ana.learnerId}/practice-state`,
            ana.parent,
          );
          assert.equal(practice.statusCode, 200, practice.body);
          assert.equal(practice.json().rewards, true);
        } finally {
          console.error = original;
        }
      },
    );

    /** Minutes of active practice on the learner's record, in their day
     * (`daysAgo` before today), as the page's heartbeat credits them. */
    const practiced = (
      learnerId: string,
      minutes: number,
      surface = "practice",
      daysAgo = 0,
    ) =>
      db.query(
        `INSERT INTO amp_active_days(learner_id,day,surface,skill_id,active_ms)
         VALUES($1,(clock_timestamp() AT TIME ZONE amp_learner_zone($1))::date-$4::int,$2,'',$3)
         ON CONFLICT(learner_id,day,surface,skill_id) DO UPDATE SET active_ms=amp_active_days.active_ms+EXCLUDED.active_ms`,
        [learnerId, surface, minutes * 60_000, daysAgo],
      );
    const byActiveTime = async (child: { classId: string; parent: string }) =>
      assert.equal(
        (
          await post(settings(child.classId), child.parent, {
            dials: { "earn.basis": "active-time" },
          })
        ).statusCode,
        200,
      );

    await t.test(
      "earning by active practice: a slow, careful child earns per minute what a fast one does",
      async () => {
        const slow = await onFamily("Sol Fixture", "Sami");
        const fast = await onFamily("Fen Fixture", "Finn");
        for (const child of [slow, fast]) await byActiveTime(child);
        // Ten minutes each, as they go: the slow child answers 3 problems,
        // one wrong, three or four minutes apart; the fast one 12, under a
        // minute apart (and half an hour on the map, which is not practice).
        let total = 0;
        await practiced(slow.learnerId, 3);
        await practiced(slow.learnerId, 1, "lesson");
        for (const [i, minutes] of [4, 3, 3].entries()) {
          if (i > 0) await practiced(slow.learnerId, minutes);
          total += (
            await answer(slow.parent, slow.learnerId, {
              correct: i !== 1,
              took: minutes * 60 + 20,
            })
          ).body.reward.earned as number;
        }
        assert.equal(total, 600);
        total = 0;
        await practiced(fast.learnerId, 30, "map");
        for (let i = 0; i < 12; i++) {
          if (i < 10) await practiced(fast.learnerId, 1);
          total += (
            await answer(fast.parent, fast.learnerId, {
              correct: i !== 1,
              took: 61,
            })
          ).body.reward.earned as number;
        }
        assert.equal(total, 600);
        assert.equal((await state(slow.learnerId, slow.parent)).balance, 600);
        assert.equal((await state(fast.learnerId, fast.parent)).balance, 600);
        // Paid once: another answer with no new minute pays nothing; a new
        // minute pays a minute's worth, right or wrong.
        assert.equal(
          (await answer(slow.parent, slow.learnerId)).body.reward.earned,
          0,
        );
        await practiced(slow.learnerId, 1.5);
        const wrong = await answer(slow.parent, slow.learnerId, {
          correct: false,
        });
        assert.equal(wrong.body.reward.earned, 60);
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_reward_ledger WHERE learner_id=$1 AND reason='correct'",
              [slow.learnerId],
            )
          ).rows[0].n,
          0,
          "a right answer pays nothing more on this basis",
        );
      },
    );

    await t.test(
      "earning by active practice: time with no answers earns nothing; an answer pays for five minutes at most, and the rest never",
      async () => {
        const ira = await onFamily("Ida Fixture", "Ira");
        await byActiveTime(ira);
        // Practice left open for three hours, touched now and then (or a
        // heartbeat made up), then one slow answer.
        await practiced(ira.learnerId, 180);
        const one = await answer(ira.parent, ira.learnerId, { took: 3 * 3600 });
        assert.equal(
          one.body.reward.earned,
          DEFAULT_VALUES["integrity.activeMinutesPerAnswer"] * 60,
          "one answer pays for five minutes",
        );
        // The rest is never paid, however many answers follow.
        for (let i = 0; i < 3; i++)
          assert.equal(
            (await answer(ira.parent, ira.learnerId, { took: 600 })).body.reward
              .earned,
            0,
          );
        // A pile of answers tapped through first carries only the moments
        // they took, so an hour left open after them still pays one
        // answer's five minutes. Yesterday's minutes and today's share the
        // same answers.
        for (let i = 0; i < 6; i++)
          await answer(ira.parent, ira.learnerId, { after: 3, correct: false });
        await practiced(ira.learnerId, 60, "practice", 1);
        await practiced(ira.learnerId, 60);
        assert.equal(
          (await answer(ira.parent, ira.learnerId, { took: 3600 })).body.reward
            .earned,
          DEFAULT_VALUES["integrity.activeMinutesPerAnswer"] * 60,
        );
        // An answer at a guess's pace pays for nothing.
        await practiced(ira.learnerId, 10);
        assert.equal(
          (await answer(ira.parent, ira.learnerId, { after: 1 })).body.reward
            .earned,
          0,
        );
      },
    );

    /** A learner's reward store on one connection, in a transaction rolled
     * back after, with every query it ran. */
    type Seen = { text: string; values: unknown[] }[];
    const recording = async <T>(
      learnerId: string,
      run: (store: RewardStore, seen: Seen, client: PoolClient) => Promise<T>,
    ) => {
      const client = await db.connect();
      const seen: Seen = [];
      const recorder = {
        query: (text: string, values?: unknown[]) => {
          seen.push({ text, values: values ?? [] });
          return client.query(text, values);
        },
      };
      try {
        await client.query("BEGIN");
        return await run(
          new RewardStore(recorder as unknown as PoolClient, learnerId, "all"),
          seen,
          client,
        );
      } finally {
        await client.query("ROLLBACK");
        client.release();
      }
    };
    /** Four answers a day for two years, copied from one the learner gave,
     * and the planner's statistics on them: inside `recording`'s transaction,
     * so its rollback takes the rows and the column statistics back. A bulk
     * writer numbers its own answers and skips the rollups (0113). */
    const yearsOfAnswers = async (
      client: PoolClient,
      learnerId: string,
      attemptId: string,
    ) => {
      await client.query("SET LOCAL amp.bulk_answers='deferred'");
      await client.query(
        `INSERT INTO amp_instances(id,learner_id,content,created_at)
         SELECT 'past-'||n||'-'||i.id,i.learner_id,i.content,i.created_at-n*interval '6 hours'
         FROM amp_attempts a JOIN amp_instances i ON i.id=a.problem_id,generate_series(1,2920) n
         WHERE a.id=$1 AND a.learner_id=$2`,
        [attemptId, learnerId],
      );
      const { rowCount } = await client.query(
        `INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome,created_at,evidence_sequence)
         SELECT 'past-'||n||'-'||id,learner_id,'past-'||n||'-'||problem_id,'past-'||n||'-'||request_id,
           outcome,created_at-n*interval '6 hours',nextval('amp_attempt_evidence_sequence')
         FROM amp_attempts,generate_series(1,2920) n WHERE id=$1 AND learner_id=$2`,
        [attemptId, learnerId],
      );
      assert.equal(rowCount, 2920);
      await client.query("ANALYZE amp_instances,amp_attempts");
    };
    const afterPractice = (classId: string, answers: number) =>
      db.query(
        "UPDATE amp_reward_class_settings SET market_opens='after-practice',practice_answers=$2 WHERE class_id=$1",
        [classId, answers],
      );

    await t.test(
      "a learner's day is one index range: no read of their answers works out the day row by row",
      async () => {
        const ro = await onFamily("Rhea Fixture", "Ro");
        await byActiveTime(ro);
        await afterPractice(ro.classId, 1);
        await answer(ro.parent, ro.learnerId);
        const attempt = (
          await db.query(
            "SELECT id,problem_id FROM amp_attempts WHERE learner_id=$1 ORDER BY created_at DESC LIMIT 1",
            [ro.learnerId],
          )
        ).rows[0] as { id: string; problem_id: string };
        await practiced(ro.learnerId, 3);
        const plans = await recording(
          ro.learnerId,
          async (store, seen, client) => {
            // The market's gate counts the day's answers; active time reads
            // the answers that carry it.
            await store.state();
            await store.creditAnswer({
              attemptId: attempt.id,
              problemId: attempt.problem_id,
              correct: true,
              source: "app",
            });
            // Plan as for a learner with years of answers. With the test's
            // few, every index that starts with the learner costs the same,
            // and the planner's pick changes once autovacuum has analyzed
            // the table.
            await yearsOfAnswers(client, ro.learnerId, attempt.id);
            const out: { text: string; plan: unknown }[] = [];
            for (const { text, values } of seen)
              if (text.includes("FROM amp_attempts"))
                out.push({
                  text,
                  plan: (
                    await client.query(`EXPLAIN (FORMAT JSON) ${text}`, values)
                  ).rows[0]["QUERY PLAN"],
                });
            return out;
          },
        );
        type Node = Record<string, unknown> & { Plans?: Node[] };
        const scans = (node: Node): Node[] => [
          ...(node["Relation Name"] === "amp_attempts" ? [node] : []),
          ...(node.Plans ?? []).flatMap(scans),
        ];
        const days = plans.filter(({ text }) =>
          text.includes("amp_learner_zone"),
        );
        assert.equal(days.length, 2, "the day's answers, and active time's");
        for (const { text, plan } of plans)
          for (const scan of scans((plan as [{ Plan: Node }])[0].Plan))
            assert.doesNotMatch(
              String(scan.Filter ?? ""),
              /amp_learner_zone|clock_timestamp/,
              `a filter row by row: ${text}`,
            );
        // The planner reads the range with an index scan or, on other
        // statistics, a bitmap scan whose index node sits under the table's:
        // either way the day is the index's condition.
        const indexes = (node: Node): Node[] => [
          ...(node["Index Name"] ? [node] : []),
          ...(node.Plans ?? []).flatMap(indexes),
        ];
        for (const { text, plan } of days) {
          const [scan] = scans((plan as [{ Plan: Node }])[0].Plan);
          assert.ok(scan, text);
          const [index] = indexes(scan);
          assert.equal(index?.["Index Name"], "amp_attempts_recent_idx", text);
          assert.match(String(index?.["Index Cond"]), /created_at >=/, text);
        }
      },
    );

    await t.test(
      "after practice: the learner's day starts at their own midnight; an answer at 23:59 is yesterday's, one at 00:01 today's",
      async () => {
        const dee = await onFamily("Dina Fixture", "Dee");
        await seed(dee.learnerId, 1200);
        await afterPractice(dee.classId, 1);
        // A zone where it is past two in the morning, so 00:01 has passed.
        const zone = (
          await db.query(
            `SELECT z FROM unnest(ARRAY['Etc/GMT+12','Etc/GMT+8','Etc/GMT+4','Etc/GMT','Etc/GMT-4','Etc/GMT-8','Etc/GMT-12']) z
             WHERE extract(hour FROM clock_timestamp() AT TIME ZONE z) BETWEEN 2 AND 21 LIMIT 1`,
          )
        ).rows[0].z as string;
        await db.query(
          "UPDATE amp_people SET timezone=$2 WHERE learner_id=$1",
          [dee.learnerId, zone],
        );
        await answer(dee.parent, dee.learnerId);
        /** The answer, at this long after the learner's midnight. */
        const at = (local: string) =>
          db.query(
            `UPDATE amp_attempts SET created_at=((clock_timestamp() AT TIME ZONE $2)::date::timestamp+$3::interval) AT TIME ZONE $2
             WHERE learner_id=$1`,
            [dee.learnerId, zone, local],
          );
        const market = async () =>
          (await state(dee.learnerId, dee.parent)).market;
        await at("-1 minute");
        assert.deepEqual(await market(), {
          open: false,
          reason: "market-closed",
        });
        await at("1 minute");
        assert.deepEqual(await market(), { open: true, reason: null });
        await at("0 seconds");
        assert.deepEqual(await market(), { open: true, reason: null });
        await at("-1 second");
        assert.equal((await market()).open, false);
      },
    );

    await t.test(
      "the ledger is summed once a request, and again only after a row is written",
      async () => {
        const lu = await onFamily("Luz Fixture", "Lu");
        await seed(lu.learnerId, 3000);
        const sums = (seen: Seen) =>
          seen.filter(({ text }) =>
            /sum\(amount\)[^;]*FROM amp_reward_ledger WHERE learner_id=\$1(?!\s*AND)/.test(
              text,
            ),
          ).length;
        const count = (run: (store: RewardStore) => Promise<unknown>) =>
          recording(lu.learnerId, async (store, seen) => {
            await run(store);
            return sums(seen);
          });
        // No visit open: the gate and the bank read one sum.
        assert.equal(await count((store) => store.state()), 1);
        assert.equal(
          (await start(lu.learnerId, lu.parent, "hub")).statusCode,
          200,
        );
        // A check-in charges the meter and answers the bank: one sum.
        assert.equal(
          await count((store) =>
            store.checkIn({
              activity: "hub",
              active: true,
              tab: "tab-a",
              seq: ++said,
            }),
          ),
          1,
        );
        assert.equal(await count((store) => store.state()), 1);
        // A purchase: one to check the price, one for the bank after it.
        assert.equal(
          await count((store) =>
            store.purchase(randomUUID(), "headwear-star-cap"),
          ),
          2,
        );
      },
    );

    await t.test(
      "the guessing floor: fast misses trip it, a slow, struggling child's never do, and it holds active time too",
      async () => {
        const cy = await onFamily("Cara Fixture", "Cy");
        // Nine slow misses and a right answer: one right in the last ten,
        // all careful.
        for (let i = 0; i < 9; i++)
          await answer(cy.parent, cy.learnerId, { correct: false });
        await answer(cy.parent, cy.learnerId);
        const struggling = await answer(cy.parent, cy.learnerId);
        assert.equal(
          struggling.body.reward.earned,
          60,
          "a slow, struggling child's right answer pays in full",
        );
        const teo = await onFamily("Tam Fixture", "Teo");
        // Ten misses tapped through, a second each.
        for (let i = 0; i < 10; i++)
          await answer(teo.parent, teo.learnerId, { correct: false, after: 1 });
        const lucky = await answer(teo.parent, teo.learnerId);
        assert.equal(lucky.body.reward.earned, 0, "guessing fast trips it");
        // Earning by active time: the same floor.
        for (const child of [cy, teo]) {
          await post(settings(child.classId), child.parent, {
            dials: { "earn.basis": "active-time" },
          });
          await db.query(
            `INSERT INTO amp_active_days(learner_id,day,surface,skill_id,active_ms)
             VALUES($1,(clock_timestamp() AT TIME ZONE amp_learner_zone($1))::date,'practice','',120000)`,
            [child.learnerId],
          );
        }
        assert.equal(
          (await answer(cy.parent, cy.learnerId)).body.reward.earned,
          120,
          "two careful minutes pay two minutes",
        );
        assert.equal(
          (await answer(teo.parent, teo.learnerId)).body.reward.earned,
          0,
          "two minutes while the floor trips: nothing, as a right answer then",
        );
        // Eight answers tapped through and two careful ones do not trip the
        // floor; the tapped ones carry no time, the careful ones carry the
        // two minutes.
        const kit = await onFamily("Kay Fixture", "Kit");
        await post(settings(kit.classId), kit.parent, {
          dials: { "earn.basis": "active-time" },
        });
        for (let i = 0; i < 8; i++)
          await answer(kit.parent, kit.learnerId, { correct: false, after: 1 });
        await answer(kit.parent, kit.learnerId);
        await answer(kit.parent, kit.learnerId);
        await db.query(
          `INSERT INTO amp_active_days(learner_id,day,surface,skill_id,active_ms)
           VALUES($1,(clock_timestamp() AT TIME ZONE amp_learner_zone($1))::date,'practice','',120000)`,
          [kit.learnerId],
        );
        assert.equal(
          (await answer(kit.parent, kit.learnerId)).body.reward.earned,
          120,
          "three careful answers, a minute each, carry two minutes",
        );
      },
    );

    await t.test(
      "one child left off: nothing earned, no market, and back again",
      async () => {
        const person = (await get(settings(maya.classId), maya.parent)).json()
          .students[0].id as string;
        const leave = (leftOff: boolean, account = maya.parent) =>
          post(`${settings(maya.classId)}/students/${person}`, account, {
            leftOff,
          });
        assert.equal((await leave(true, kai.parent)).statusCode, 404);
        assert.equal((await leave(true, mayaToken)).statusCode, 401);
        const balance = (await state(maya.learnerId, maya.parent))
          .balance as number;
        const off = await leave(true);
        assert.equal(off.statusCode, 200, off.body);
        assert.deepEqual(off.json(), { id: person, leftOff: true });
        assert.deepEqual(await state(maya.learnerId, mayaToken), {
          enabled: false,
        });
        const count = (await ledger(maya.learnerId)).length;
        const quiet = await answer(maya.parent, maya.learnerId);
        assert.equal("reward" in quiet.body, false);
        assert.equal((await ledger(maya.learnerId)).length, count);
        assert.equal((await leave(false)).statusCode, 200);
        const back = await answer(maya.parent, maya.learnerId);
        assert.equal(back.body.reward.earned, 60);
        assert.equal(back.body.reward.balance, balance + 60);
      },
    );

    await t.test(
      "the report: seconds earned and spent, minutes in the market and in games, practice",
      async () => {
        const rosa = await onFamily("Rafael Fixture", "Rosa");
        const learnerId = rosa.learnerId;
        await seed(learnerId, 1800);
        await db.query(
          `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id,created_at)
           VALUES($1,$2,420,'correct','before-range','time-bank-v1',repeat('0',64),now()-interval '60 days')`,
          [randomUUID(), learnerId],
        );
        // Ten minutes active in the market, six of them in a game.
        assert.equal(
          (await start(learnerId, rosa.parent, "hub")).statusCode,
          200,
        );
        await db.query(
          "UPDATE amp_reward_sessions SET active_seconds=600,game_seconds=360,charged=300.6 WHERE learner_id=$1 AND ended_at IS NULL",
          [learnerId],
        );
        await save(learnerId, rosa.parent);
        // A session of a day before the range, its row written today: its
        // spend is that day's, not today's.
        const old = randomUUID();
        const oldRow = randomUUID();
        await db.query(
          `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
           VALUES($1,$2,-50,'market',$3,'time-bank-v1',repeat('0',64))`,
          [oldRow, learnerId, old],
        );
        await db.query(
          `INSERT INTO amp_reward_sessions(id,learner_id,terms_id,policy_version,day,started_at,activity,active,
             last_seen_at,tab_id,tab_seq,charged,ended_at,end_reason,ledger_id)
           VALUES($1,$2,repeat('0',64),'time-bank-v1',(now() AT TIME ZONE amp_learner_zone($2))::date-60,
             now()-interval '60 days','hub',true,now()-interval '60 days','tab-a',1,50,
             now()-interval '60 days','lapsed',$3)`,
          [old, learnerId, oldRow],
        );
        // A session open now: what it has charged is spent, and out of the
        // bank, before its row is written.
        assert.equal(
          (await start(learnerId, rosa.parent, "hub")).statusCode,
          200,
        );
        await db.query(
          "UPDATE amp_reward_sessions SET charged=100.4 WHERE learner_id=$1 AND ended_at IS NULL",
          [learnerId],
        );
        await db.query(
          `INSERT INTO amp_active_days(learner_id,day,surface,skill_id,active_ms) VALUES
             ($1::text,(now() AT TIME ZONE amp_learner_zone($1::text))::date,'practice','add-within-20',1560000),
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
        const [row] = report.json().students;
        assert.deepEqual(
          { ...row, personId: undefined },
          {
            personId: undefined,
            name: "Rosa",
            leftOff: false,
            earnedSeconds: 1800,
            spentSeconds: 400,
            balanceSeconds: 1770,
            marketMinutes: 10,
            gameMinutes: 6,
            practiceMinutes: 30,
            rewardShare: 0.25,
          },
        );
        // A row stays on the day it was written, as the export reads it,
        // even if the learner's zone changes after.
        const written = (
          await db.query(
            "SELECT day::text AS day,created_at FROM amp_reward_ledger WHERE learner_id=$1 AND source_id LIKE 'seed:%'",
            [learnerId],
          )
        ).rows[0] as { day: string; created_at: Date };
        const moved = (
          await db.query(
            `SELECT z FROM unnest(ARRAY['Etc/GMT-14','Etc/GMT+12']) z
             WHERE ($1::timestamptz AT TIME ZONE z)::date<>$2::date LIMIT 1`,
            [written.created_at, written.day],
          )
        ).rows[0].z as string;
        await db.query(
          "UPDATE amp_people SET timezone=$2 WHERE learner_id=$1",
          [learnerId, moved],
        );
        const thatDay = await get(
          `${settings(rosa.classId)}/students?from=${written.day}&to=${written.day}`,
          rosa.parent,
        );
        assert.equal(thatDay.statusCode, 200, thatDay.body);
        assert.equal(thatDay.json().students[0].earnedSeconds, 1800);
      },
    );

    await t.test(
      "one tap off: answers stop paying, the market closes, the bank is kept",
      async () => {
        const off = await post(settings(maya.classId), maya.parent, {
          enabled: false,
        });
        assert.equal(off.json().settings.enabled, false);
        const count = (await ledger(maya.learnerId)).length;
        const quiet = await answer(maya.parent, maya.learnerId);
        assert.equal("reward" in quiet.body, false);
        assert.equal((await ledger(maya.learnerId)).length, count);
        assert.deepEqual(await state(maya.learnerId, mayaToken), {
          enabled: false,
        });
        await post(settings(maya.classId), maya.parent, { enabled: true });
        assert.ok((await state(maya.learnerId, mayaToken)).balance > 0);
        await post(settings(maya.classId), maya.parent, { enabled: false });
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
          (await ledger(learnerId))
            .map((row) => [row.source_id, row.amount])
            .sort();
        const person = (await get(settings(omar.classId), omar.parent)).json()
          .students[0].id as string;
        const [first, ...rest] = attempts;
        assert.deepEqual(
          (await sync([first!])).map((r) => [r.status, r.correct]),
          [["accepted", true]],
        );
        assert.deepEqual(await paid(), []);
        await post(settings(omar.classId), omar.parent, { enabled: true });
        const [second, third, fourth, fifth] = rest;
        await sync([second!, third!]);
        const once = [
          [`offline:${second!.problemId}`, 60],
          [`offline:${third!.problemId}`, 60],
        ].sort();
        assert.deepEqual(await paid(), once);
        assert.deepEqual(
          (await sync([second!, third!])).map((r) => r.status),
          ["replay", "replay"],
        );
        assert.deepEqual(await paid(), once, "a re-sync pays once");
        await post(
          `${settings(omar.classId)}/students/${person}`,
          omar.parent,
          {
            leftOff: true,
          },
        );
        assert.equal((await sync([fourth!]))[0]!.status, "accepted");
        assert.deepEqual(await paid(), once);
        await post(
          `${settings(omar.classId)}/students/${person}`,
          omar.parent,
          {
            leftOff: false,
          },
        );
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
        const nia = await onFamily("Nadia Fixture", "Nia");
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
          const stored = await db.query(
            "SELECT (outcome->>'correct')::boolean AS correct FROM amp_attempts WHERE learner_id=$1 AND problem_id=$2",
            [nia.learnerId, faulted.problem.public.id],
          );
          assert.deepEqual(stored.rows, [{ correct: true }]);
          assert.deepEqual(await ledger(nia.learnerId), []);
          assert.ok(
            logged.some((args) => args[0] === "[rewards] answer not credited"),
          );
        } finally {
          console.error = original;
          await db.query(
            "DROP TRIGGER amp_test_reward_fault ON amp_reward_ledger",
          );
          await db.query("DROP FUNCTION amp_test_reward_fault()");
        }
        assert.equal(
          (await answer(nia.parent, nia.learnerId)).body.reward.earned,
          60,
        );
      },
    );

    await t.test(
      "withdrawn from a class (AMP_REWARDS): off on every path, the bank and items kept",
      async () => {
        const lena = await onFamily("Luis Fixture", "Lena");
        const learnerId = lena.learnerId;
        await seed(learnerId, 900);
        assert.equal((await start(learnerId, lena.parent)).statusCode, 200);
        const bought = await post(
          `${rewards(learnerId)}/purchases`,
          lena.parent,
          {
            requestId: randomUUID(),
            itemId: "top-stripes",
          },
        );
        assert.equal(bought.statusCode, 200, bought.body);
        await save(learnerId, lena.parent);
        const before = await state(learnerId, lena.parent);
        const kept = await rewardRows(learnerId);
        for (const availability of [undefined, new Set([kai.classId])]) {
          const { app: withdrawn } = await server(availability);
          const quiet = await answer(lena.parent, learnerId, {
            via: withdrawn,
          });
          assert.equal("reward" in quiet.body, false);
          assert.deepEqual(
            (await get(rewards(learnerId), lena.parent, withdrawn)).json(),
            { enabled: false },
          );
          const refused = await get(
            `${rewards(learnerId)}/catalog`,
            lena.parent,
            withdrawn,
          );
          assert.equal(refused.json().error, "rewards-off");
          for (const [path, body] of [
            ["session", { tab: "tab-a", seq: 1 }],
            [
              "session/check-in",
              { activity: "hub", active: true, tab: "tab-a", seq: 1 },
            ],
            ["session/end", {}],
            [
              "purchases",
              { requestId: randomUUID(), itemId: "shoes-high-tops" },
            ],
            ["equipped", { slot: "top", itemId: "top-stripes" }],
          ] as const) {
            const response = await post(
              `${rewards(learnerId)}/${path}`,
              lena.parent,
              body,
              withdrawn,
            );
            assert.equal(response.statusCode, 409, path);
            assert.equal(response.json().error, "rewards-off", path);
          }
          assert.deepEqual(
            (await get(settings(lena.classId), lena.parent, withdrawn)).json(),
            { available: false },
          );
          assert.equal(await rewardRows(learnerId), kept, "nothing written");
        }
        const back = await state(learnerId, lena.parent);
        assert.equal(back.balance, before.balance);
        assert.deepEqual(back.inventory, ["top-stripes"]);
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
        const controls = await get(settings(ines.classId), rui);
        assert.equal(controls.json().canEdit, true);
        assert.equal(
          (await post(settings(ines.classId), rui, { enabled: true }))
            .statusCode,
          200,
        );
        await answer(ines.parent, learnerId);
        const holderView = await state(learnerId, ines.parent);
        const hers = await get(rewards(learnerId), rui);
        assert.equal(hers.statusCode, 200, hers.body);
        assert.deepEqual(hers.json(), holderView);
        assert.equal(hers.json().balance, 60);
        assert.equal(
          (await get(`${rewards(learnerId)}/catalog`, rui)).statusCode,
          200,
        );
        for (const [path, body] of [
          ["session", { tab: "tab-a", seq: 1 }],
          [
            "session/check-in",
            { activity: "hub", active: true, tab: "tab-a", seq: 1 },
          ],
          ["session/end", {}],
          ["purchases", { requestId: randomUUID(), itemId: "top-stripes" }],
          ["equipped", { slot: "top", itemId: null }],
        ] as const)
          assert.equal(
            (await post(`${rewards(learnerId)}/${path}`, rui, body)).statusCode,
            403,
            path,
          );
      },
    );

    await t.test(
      "rewards off: practice-state byte for byte, answers unchanged, nothing written",
      async () => {
        const lea = await family("Lucia Fixture", "Lea");
        const practiceState = async (via: Server = app) => {
          const response = await get(
            `/api/v1/learners/${lea.learnerId}/practice-state`,
            lea.parent,
            via,
          );
          assert.equal(response.statusCode, 200, response.body);
          return response.body;
        };
        const { app: nowhere } = await server(undefined);
        // Offered nowhere, offered but off for the class: the same bytes.
        const unset = await practiceState(nowhere);
        const classOff = await practiceState();
        assert.equal(classOff, unset);
        assert.equal("rewards" in JSON.parse(unset), false);
        const offAnswer = await answer(lea.parent, lea.learnerId, {
          via: nowhere,
        });
        // Which optional fields a problem has varies by problem.
        const keys = Object.keys(offAnswer.body)
          .filter((key) => key !== "variant")
          .sort();
        assert.deepEqual(
          Object.keys((await answer(lea.parent, lea.learnerId)).body)
            .filter((key) => key !== "variant")
            .sort(),
          keys,
        );
        assert.equal(await rewardRows(lea.learnerId), "0");
        // On: practice-state says so, and every answer says what it paid.
        await post(settings(lea.classId), lea.parent, { enabled: true });
        assert.equal(JSON.parse(await practiceState()).rewards, true);
        assert.equal(
          "rewards" in JSON.parse(await practiceState(nowhere)),
          false,
        );
        const wrong = await answer(lea.parent, lea.learnerId, {
          correct: false,
        });
        assert.deepEqual(wrong.body.reward, {
          earned: 0,
          balance: 0,
          entrySeconds: 600,
        });
        assert.deepEqual(
          Object.keys(wrong.body)
            .filter((key) => key !== "reward" && key !== "variant")
            .sort(),
          keys,
          "the answer itself is unchanged",
        );
        // Left off: the same bytes again.
        const person = (await get(settings(lea.classId), lea.parent)).json()
          .students[0].id as string;
        await post(`${settings(lea.classId)}/students/${person}`, lea.parent, {
          leftOff: true,
        });
        // (Answers since moved the learner's points: compare like with like.)
        assert.equal(await practiceState(), await practiceState(nowhere));
      },
    );

    await t.test(
      "the time bank is in the family's export and goes with deletion",
      async () => {
        const fay = await onFamily("Faye Fixture", "Fay");
        await answer(fay.parent, fay.learnerId);
        await seed(fay.learnerId, 900);
        await start(fay.learnerId, fay.parent);
        await post(`${rewards(fay.learnerId)}/purchases`, fay.parent, {
          requestId: randomUUID(),
          itemId: "top-stripes",
        });
        await post(`${rewards(fay.learnerId)}/equipped`, fay.parent, {
          slot: "top",
          itemId: "top-stripes",
        });
        await ago(fay.learnerId, 20);
        await save(fay.learnerId, fay.parent);
        await assignRewardPolicy(
          db,
          { learnerId: fay.learnerId },
          "time-bank-v1",
        );
        const families = new FamilyRepository(db);
        let exported = "";
        for await (const chunk of families.export(fay.parent))
          exported += chunk;
        const lines = exported
          .trim()
          .split("\n")
          .map(
            (line) =>
              JSON.parse(line) as {
                type: string;
                data: Record<string, unknown>;
              },
          );
        const types = new Set(lines.map((line) => line.type));
        for (const type of [
          "reward-ledger",
          "reward-item",
          "reward-equipped",
          "reward-session",
          "reward-terms",
          "reward-policy",
        ])
          assert.ok(types.has(type), type);
        // Every terms row the export's rows name is in it.
        const named = new Set(
          lines
            .filter(
              (l) => l.type === "reward-ledger" || l.type === "reward-session",
            )
            .map((l) => l.data.terms_id as string),
        );
        const terms = new Set(
          lines
            .filter((l) => l.type === "reward-terms")
            .map((l) => l.data.id as string),
        );
        assert.deepEqual([...named].sort(), [...terms].sort());
        assert.notEqual(await rewardRows(fay.learnerId), "0");
        await families.deleteLearning(fay.parent, fay.learnerId);
        assert.equal(await rewardRows(fay.learnerId), "0");
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_reward_policy_assignments WHERE learner_id=$1",
              [fay.learnerId],
            )
          ).rows[0].n,
          0,
        );
      },
    );
  },
);
