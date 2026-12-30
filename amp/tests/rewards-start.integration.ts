import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool, type PoolClient } from "pg";
import { batchedUpdate, migrate } from "../scripts/migrate.js";
import { generateProblem } from "../src/math/engine.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import {
  completeSignup,
  createSignupIntent,
} from "../src/parent-followup/repository.js";
import { startOwnRewards } from "../src/rewards/own.js";
import { signupNotice } from "../src/parent-followup/contracts.js";
import { SchoolRepository } from "../src/schools/repository.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import { buildApp } from "../src/server/app.js";
import { refuseStudentTokens } from "../src/server/auth.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import { turnStarts } from "./helpers/rewards-start.js";

/* The deployment's switch for where rewards start (src/rewards/start-switch.ts,
   docs/rewards-switch-on.md), with the product's own constants. Off, a server
   does what the release before it did: everyone starts off, a limit saved
   stores the switch as it stood, an account from the public games has its "on"
   stored, and a school has no word. On, what the constants say. The change is
   the next request's. Every name here is made up. */
test(
  "whether rewards start on is the deployment's to turn on",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `amp_rewards_start_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    const starts = (on: boolean) => turnStarts(admin, on, schema);
    await starts(false);
    const authenticate = refuseStudentTokens(async (request) => {
      const header = request.headers.authorization;
      if (header?.startsWith("Bearer amp|")) return header.slice(7);
      throw new ApiError(401, "Sign in to continue");
    });
    const servers: { close(): Promise<void> }[] = [];
    const server = async (offered: boolean) => {
      const rewards = offered ? ({ rewards: "all" } as const) : {};
      const learning = new PostgresRepository(scoped.href, rewards);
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
      await registerFamilyRoutes(app, {
        pool: learning.pool,
        authenticate,
        ...rewards,
      });
      await registerSchoolRoutes(app, {
        pool: learning.pool,
        authenticate,
        services: {
          secret: "x".repeat(32),
          origin: "https://amp.example.test",
          ...rewards,
        },
      });
      await app.ready();
      servers.push({
        close: async () => {
          await app.close();
          await learning.close();
        },
      });
      return { app, learning, asked };
    };
    type Via = Awaited<ReturnType<typeof server>>;
    const all = await server(true);
    const db = all.learning.pool;
    t.after(async () => {
      for (const running of servers) await running.close();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });
    const call = (
      method: "GET" | "POST",
      path: string,
      who: string,
      payload?: object,
      via: Via = all,
    ) =>
      via.app.inject({
        method,
        url: `/api/v1${path}`,
        headers: { authorization: `Bearer ${who}` },
        ...(payload ? { payload } : {}),
      });
    const ok = async (...args: Parameters<typeof call>) => {
      const response = await call(...args);
      assert.ok(
        response.statusCode < 300,
        `${args[0]} ${args[1]}: ${response.statusCode} ${response.body}`,
      );
      return response.json();
    };
    type Entry = "pitch-arcade" | "pitch-try";
    const user = async (entry: Entry = "pitch-try") => {
      const id = randomUUID();
      const token = await createSignupIntent(db, {
        newsletter: false,
        notice: signupNotice,
        entry,
      });
      await db.query(
        `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
         VALUES($1,'Sol Fixture',$2,true,now(),now())`,
        [id, `${id}@start.example`],
      );
      await completeSignup(db, `amp.parent-signup=${token}`, id);
      return `amp|${id}`;
    };
    type Who = {
      account: string;
      learnerId: string;
      /** Where its controls are. */
      path: string;
      table: string;
      key: string;
    };
    const solo = async (entry?: Entry): Promise<Who> => {
      const account = await user(entry);
      const { learnerId } = await ok("POST", "/start", account, {
        as: "myself",
        timezone: "UTC",
        birthYear: 1990,
      });
      return {
        account,
        learnerId,
        path: "/me/rewards",
        table: "amp_reward_own_settings WHERE account_id=$1",
        key: account,
      };
    };
    const family = async (entry?: Entry): Promise<Who> => {
      const account = await user(entry);
      await db.query(
        "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,'policy','verified','fixture-proof')",
        [account],
      );
      const { learnerId } = await ok("POST", "/start", account, {
        as: "parent",
        children: [{ birthYear: new Date().getUTCFullYear() - 9 }],
      });
      const classId = (
        await db.query(
          "SELECT class_id FROM amp_families WHERE account_id=$1",
          [account],
        )
      ).rows[0].class_id as string;
      return {
        account,
        learnerId,
        path: `/school/classes/${classId}/rewards`,
        table: "amp_reward_class_settings WHERE class_id=$1",
        key: classId,
      };
    };
    /** What is stored about the switch; undefined for no row. */
    const stored = async (who: Who): Promise<boolean | null | undefined> =>
      (await db.query(`SELECT enabled FROM ${who.table}`, [who.key])).rows[0]
        ?.enabled;
    /** On or off, as Settings says it and practice does it. */
    const on = async (who: Who) => {
      const shown = (await ok("GET", who.path, who.account)).settings.enabled;
      const practice =
        "rewards" in
        (await ok(
          "GET",
          `/learners/${who.learnerId}/practice-state`,
          who.account,
        ));
      assert.equal(shown, practice, "Settings and practice agree");
      return practice;
    };
    const told = async (account: string) =>
      (await ok("GET", "/me", account)).gamesTold;
    const limit = (seconds: number) => ({
      dials: { "limit.dailySeconds": seconds },
    });

    const never = [await solo(), await family()];
    const limited = [await solo(), await family()];
    const arcade = [await solo("pitch-arcade"), await family("pitch-arcade")];

    await t.test(
      "off: everyone starts off, and nothing is stored that the release before can't read",
      async () => {
        for (const who of never) {
          assert.equal(await on(who), false);
          assert.equal(await stored(who), undefined);
          assert.equal(await told(who.account), true, "nothing to tell");
          await ok("POST", "/me/told", who.account, { notice: "games" });
        }
        assert.equal(
          (await db.query("SELECT 1 FROM amp_account_told")).rowCount,
          0,
          "and nothing is kept as told",
        );
        for (const who of limited) {
          await ok("POST", who.path, who.account, limit(1200));
          assert.equal(await stored(who), false, "the switch as it stood");
          assert.equal(await on(who), false);
          await ok("POST", who.path, who.account, limit(1800));
          assert.equal(
            (await ok("GET", who.path, who.account)).settings.dials[
              "limit.dailySeconds"
            ],
            1800,
          );
          assert.equal(
            (await call("POST", who.path, who.account, { enabled: null }))
              .statusCode,
            400,
          );
        }
        for (const who of arcade) {
          assert.equal(await stored(who), true);
          assert.equal(await on(who), true);
          assert.equal(await told(who.account), true, "on, and not as news");
        }
      },
    );

    const schools = new SchoolRepository(db);
    const org = await schools.createOrg(
      { kind: "school", name: "Alder School", timezone: "UTC" },
      { version: "fixture-1", signerName: "Signer", signerTitle: "Head" },
    );
    await schools.issueLicense({
      orgId: org.id,
      seats: 10,
      endsAt: new Date(Date.now() + 365 * 86_400_000).toISOString(),
    });
    const klass = await schools.createClass(org.id, { name: "Math" });
    const [head, teacher] = [`amp|${randomUUID()}`, `amp|${randomUUID()}`];
    await schools.addStaff({
      orgId: org.id,
      role: "admin",
      givenName: "Ada",
      accountId: head,
    });
    await schools.addStaff({
      orgId: org.id,
      role: "teacher",
      givenName: "Grace",
      accountId: teacher,
      classId: klass.id,
    });
    const experience = `/school/orgs/${org.id}/experience`;
    const classPath = `/school/classes/${klass.id}/rewards?school=1`;
    const everyClass = { values: { games: "on" }, locks: { games: true } };

    await t.test(
      "off: a school is offered no word, and one it has is not heard",
      async () => {
        assert.equal("games" in (await ok("GET", experience, head)), false);
        assert.equal(
          (await call("POST", experience, head, everyClass)).statusCode,
          404,
        );
        await starts(true);
        await ok("POST", experience, head, everyClass);
        const heard = await ok("GET", classPath, teacher);
        assert.equal(heard.settings.enabled, true);
        assert.equal(heard.school.locked, true);
        await starts(false);
        const now = await ok("GET", classPath, teacher);
        assert.equal(now.settings.enabled, false);
        assert.equal("school" in now, false);
        assert.equal("games" in (await ok("GET", experience, head)), false);
        // Nor does its lock hold the teacher, as it didn't before.
        await ok("POST", classPath, teacher, { enabled: true });
        await ok("POST", classPath, teacher, { enabled: false });
      },
    );

    await t.test(
      "a new school year takes a class's games along only while starts are on",
      async () => {
        for (const state of [false, true]) {
          await starts(state);
          const school = await schools.createOrg(
            { kind: "school", name: "Rowan School", timezone: "UTC" },
            { version: "fixture-1", signerName: "Signer", signerTitle: "Head" },
          );
          await schools.issueLicense({
            orgId: school.id,
            seats: 10,
            endsAt: new Date(Date.now() + 365 * 86_400_000).toISOString(),
          });
          const admin = `amp|${randomUUID()}`;
          await schools.addStaff({
            orgId: school.id,
            role: "admin",
            givenName: "Ada",
            accountId: admin,
          });
          const before = await schools.createClass(school.id, { name: "Math" });
          const { personId } = await schools.provisionStudent(school.id, {
            classId: before.id,
            givenName: "Sol",
            familyName: "Fixture",
            gradeLevel: 5,
          });
          // A switch no one chose, as an earlier time on leaves it.
          await db.query(
            "INSERT INTO amp_reward_class_settings(class_id,enabled,practice_answers) VALUES($1,NULL,35)",
            [before.id],
          );
          await db.query(
            `INSERT INTO amp_reward_game_choices(class_id,person_id,game_id,allowed)
             VALUES($1,NULL,'chess',false),($1,$2,'canyon-run',false)`,
            [before.id, personId],
          );
          const { suggested } = await ok(
            "GET",
            `/school/orgs/${school.id}/year`,
            admin,
          );
          const year = await ok(
            "POST",
            `/school/orgs/${school.id}/year/apply`,
            admin,
            {
              startsOn: suggested.startsOn,
              endsOn: suggested.endsOn,
              division: null,
              classIds: [before.id],
              keepStudents: true,
              graduating: {},
            },
          );
          assert.equal(year.classes, 1);
          assert.equal(year.moved, 1);
          const copied = async (sql: string) =>
            (
              await db.query(
                `${sql} WHERE class_id=(SELECT id FROM amp_classes WHERE rolled_from=$1)`,
                [before.id],
              )
            ).rows;
          assert.deepEqual(
            await copied(
              "SELECT enabled,practice_answers FROM amp_reward_class_settings",
            ),
            state ? [{ enabled: null, practice_answers: 35 }] : [],
          );
          assert.equal(
            (await copied("SELECT game_id FROM amp_reward_game_choices"))
              .length,
            state ? 2 : 0,
          );
        }
        await starts(false);
      },
    );

    await t.test(
      "practice asks nothing for the switch, in either state",
      async (part) => {
        const unset = await server(false);
        const chose = await family();
        const read = async (who: Who, via: Via) => {
          const get = () =>
            ok(
              "GET",
              `/learners/${who.learnerId}/practice-state`,
              who.account,
              undefined,
              via,
            );
          await get();
          const before = via.asked.queries;
          await get();
          return via.asked.queries - before;
        };
        /** A right answer, a minute after the problem: no guess's pace. */
        const answer = async (who: Who, via: Via) => {
          const right = async () => {
            let problem = generateProblem("add-within-20", randomUUID());
            while (problem.public.response.kind !== "number")
              problem = generateProblem("add-within-20", randomUUID());
            await unset.learning.transaction(who.account, who.learnerId, (tx) =>
              tx.saveProblem(problem),
            );
            for (const table of ["amp_instances", "amp_attempts"])
              await db.query(
                `UPDATE ${table} SET created_at=created_at-interval '1 minute' WHERE learner_id=$1`,
                [who.learnerId],
              );
            const before = via.asked.queries;
            await ok(
              "POST",
              `/learners/${who.learnerId}/attempts`,
              who.account,
              {
                problemId: problem.public.id,
                requestId: randomUUID(),
                response: problem.answer,
              },
              via,
            );
            return via.asked.queries - before;
          };
          // The first answers write what later ones only read.
          await right();
          return right();
        };
        // What rewards on add to an answer here, as before the switch.
        const ON_ANSWER = 10;
        for (const state of [false, true]) {
          await starts(state);
          for (const enabled of [false, true]) {
            await ok("POST", chose.path, chose.account, { enabled });
            const count = await read(chose, all);
            part.diagnostic(
              `practice-state, starts ${state ? "on" : "off"}, rewards ${enabled ? "on" : "off"}: ${count} queries`,
            );
            const answers = await answer(chose, all);
            const without = await answer(chose, unset);
            part.diagnostic(`an answer: ${answers}, ${without} unoffered`);
            assert.equal(answers - without, enabled ? ON_ANSWER : 0);
            assert.equal(count, enabled ? 17 : 13);
            assert.equal(await read(chose, unset), 13);
          }
          assert.equal(await read(never[1]!, all), state ? 17 : 13);
        }
        await starts(false);
      },
    );

    await t.test(
      "turned on as docs/rewards-switch-on.md writes it: it waits for a start being stored, and clears those stored",
      async () => {
        const [turnOn, clear] = [
          ...readFileSync(
            new URL("../docs/rewards-switch-on.md", import.meta.url),
            "utf8",
          ).matchAll(/^```sql\n([\s\S]*?)^```$/gm),
        ].map((block) => block[1]!);
        const chosen = await family("pitch-arcade");
        await ok("POST", chosen.path, chosen.account, { enabled: true });
        // An account from the games is begun as the switch is turned.
        const account = await user("pitch-arcade");
        const holder = await db.connect();
        const turning = await db.connect();
        try {
          await holder.query("BEGIN");
          await startOwnRewards(holder, account);
          let turned = false;
          const wait = turning.query(turnOn!).then(() => (turned = true));
          await new Promise((resolve) => setTimeout(resolve, 200));
          assert.equal(turned, false, "it waits for the start under way");
          await holder.query("COMMIT");
          await wait;
        } finally {
          holder.release();
          turning.release();
        }
        // One stored start a batch: three batches, then none.
        const more = [await family(), await family()];
        for (const who of more) {
          await db.query(
            "UPDATE amp_parent_followups SET entry_label='pitch-arcade' WHERE user_id=$1",
            [who.account.slice(4)],
          );
          await db.query(
            "INSERT INTO amp_reward_class_settings(class_id,enabled) VALUES($1,true)",
            [who.key],
          );
        }
        const batch = batchedUpdate(clear!)!;
        assert.ok(batch.update.includes("LIMIT 500"));
        const left = async () =>
          Number((await db.query(batch.remaining)).rows[0].count);
        assert.equal(await left(), 3);
        const sizes: (number | null)[] = [];
        do
          sizes.push(
            (await db.query(batch.update.replace("LIMIT 500", "LIMIT 1")))
              .rowCount,
          );
        while (sizes.at(-1));
        assert.equal(await left(), 0);
        assert.deepEqual(sizes, [1, 1, 1, 0]);
        for (const who of [arcade[1]!, ...more]) {
          assert.equal(await stored(who), null);
          assert.equal(await on(who), true, "on, as a family starts");
        }
        assert.equal(await stored(chosen), true, "a choice is kept");
        assert.equal(await stored(limited[1]!), false, "and an off");
      },
    );

    await t.test(
      "on: the same servers start them on at the next request, and store no start",
      async () => {
        for (const who of never) {
          assert.equal(await on(who), true);
          await ok("POST", who.path, who.account, limit(1200));
          assert.equal(await stored(who), null);
          assert.equal(await on(who), true);
          assert.equal(await told(who.account), undefined, "news");
          await ok("POST", "/me/told", who.account, { notice: "games" });
          assert.equal(await told(who.account), true);
        }
        for (const make of [solo, family]) {
          const late = await make("pitch-arcade");
          assert.equal(await stored(late), undefined);
          assert.equal(await on(late), true);
        }
        // Off again: starts are off at the next request, what was saved kept.
        await starts(false);
        for (const who of never) {
          assert.equal(await on(who), false);
          assert.equal(
            (await ok("GET", who.path, who.account)).settings.dials[
              "limit.dailySeconds"
            ],
            1200,
          );
        }
      },
    );
  },
);
