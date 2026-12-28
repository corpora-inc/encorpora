import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool, type PoolClient } from "pg";
import { migrate } from "../scripts/migrate.js";
import {
  completeSignup,
  createSignupIntent,
} from "../src/parent-followup/repository.js";
import { signupNotice } from "../src/parent-followup/contracts.js";
import type { ApprovalMail } from "../src/family/approvals.js";
import { deleteAccount } from "../src/account/delete-account.js";
import { FamilyRepository } from "../src/family/repository.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { generateProblem } from "../src/math/engine.js";
import type { RewardsAvailability } from "../src/rewards/availability.js";
import {
  FAMILY_REWARDS_START_ON,
  OWN_REWARDS_START_ON,
  type RewardsStart,
} from "../src/rewards/settings.js";
import { directoryFiles, loadShelf, useShelf } from "../src/rewards/shelf.js";
import { assignRewardPolicy, RewardStore } from "../src/rewards/store.js";
import { SchoolRepository } from "../src/schools/repository.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import { buildApp } from "../src/server/app.js";
import { refuseStudentTokens } from "../src/server/auth.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import { testManifest, writeTestShelf } from "./fixtures/arcade-shelf.js";

/* Your own rewards (docs/rewards.md): an account learning for itself turns
   rewards on in its Settings, earns, opens the market and turns them off,
   with a family's controls and no class made for it. And where rewards
   start: each kind of account by its own constant, a stored choice always
   over it, a school's class always off. Every name here is made up. */
const off: RewardsStart = { own: false, family: false, school: false };
const on: RewardsStart = { own: true, family: true, school: false };

test(
  "rewards for an account learning for itself, and where rewards start",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `amp_own_rewards_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    const files = writeTestShelf([
      testManifest("canyon-run"),
      testManifest("sum-garden", { math: true }),
    ]);
    const shelf = await loadShelf(directoryFiles(files.directory));
    useShelf(shelf);
    const authenticate = refuseStudentTokens(async (request) => {
      const header = request.headers.authorization;
      if (header?.startsWith("Bearer amp|")) return header.slice(7);
      throw new ApiError(401, "Sign in to continue");
    });
    const secret = randomUUID();
    /** The last approval link mailed to each address. */
    const links = new Map<string, string>();
    const mail: ApprovalMail = async (to, message) => {
      links.set(to, message.url);
    };
    const servers: { close(): Promise<void> }[] = [];
    /** An API as main.ts builds it, with one `AMP_REWARDS` and one starting
     * state; without one, the product's own constants. */
    const server = async (
      rewards: RewardsAvailability | undefined,
      rewardsStart?: RewardsStart,
    ) => {
      const options = {
        ...(rewards ? { rewards } : {}),
        ...(rewardsStart ? { rewardsStart } : {}),
      };
      const learning = new PostgresRepository(scoped.href, options);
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
      const app = buildApp({
        repository: learning,
        authenticate,
        ...(rewards ? { arcade: { shelf, origins: [] } } : {}),
      });
      const approvals = {
        // One key for every server here, as one deployment has.
        secret,
        origin: "https://amp.example.test",
        mail,
      };
      await registerFamilyRoutes(app, {
        pool: learning.pool,
        authenticate,
        approvals,
        ...options,
      });
      await registerSchoolRoutes(app, {
        pool: learning.pool,
        authenticate,
        services: { ...approvals, ...options },
      });
      await app.ready();
      servers.push({
        close: async () => {
          await app.close();
          await learning.close();
        },
      });
      return { app, learning, asked, start: rewardsStart ?? off };
    };
    type Via = Awaited<ReturnType<typeof server>>;
    const all = await server("all", off);
    const { learning } = all;
    const db = learning.pool;
    t.after(async () => {
      for (const running of servers) await running.close();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
      files.remove();
    });

    const call = (
      method: "GET" | "POST",
      path: string,
      credential: string,
      payload?: object,
      via: Via = all,
    ) =>
      via.app.inject({
        method,
        url: `/api/v1${path}`,
        headers: { authorization: `Bearer ${credential}` },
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
    const user = async (entry?: "pitch-arcade" | "pitch-try") => {
      const id = randomUUID();
      const token =
        entry &&
        (await createSignupIntent(db, {
          newsletter: false,
          notice: signupNotice,
          entry,
        }));
      await db.query(
        `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
         VALUES($1,'Sol Fixture',$2,true,now(),now())`,
        [id, `${id}@own.example`],
      );
      if (token) await completeSignup(db, `amp.parent-signup=${token}`, id);
      return `amp|${id}`;
    };
    /** "I'm learning for myself", as the first run answers it. */
    const solo = async (entry?: "pitch-arcade" | "pitch-try") => {
      const account = await user(entry);
      const { learnerId } = await ok("POST", "/start", account, {
        as: "myself",
        timezone: "America/Chicago",
        birthYear: 1990,
      });
      return { account, learnerId: learnerId as string };
    };
    const consent = (account: string) =>
      db.query(
        "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,'policy','verified','fixture-proof')",
        [account],
      );
    const family = async (entry?: "pitch-arcade" | "pitch-try") => {
      const account = await user(entry);
      await consent(account);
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
      return { account, learnerId: learnerId as string, classId };
    };
    const serve = async (account: string, learnerId: string) => {
      let problem = generateProblem("add-within-20", randomUUID());
      while (problem.public.response.kind !== "number")
        problem = generateProblem("add-within-20", randomUUID());
      await learning.transaction(account, learnerId, (tx) =>
        tx.saveProblem(problem),
      );
      // Served, and the last answer given, a while ago: no guess's pace.
      for (const table of ["amp_instances", "amp_attempts"])
        await db.query(
          `UPDATE ${table} SET created_at=created_at-interval '1 minute' WHERE learner_id=$1`,
          [learnerId],
        );
      return problem;
    };
    const answer = async (account: string, learnerId: string, via?: Via) => {
      const problem = await serve(account, learnerId);
      return ok(
        "POST",
        `/learners/${learnerId}/attempts`,
        account,
        {
          problemId: problem.public.id,
          requestId: randomUUID(),
          response: problem.answer,
        },
        via,
      );
    };
    const practiceOn = async (
      who: { account: string; learnerId: string },
      via?: Via,
    ) =>
      "rewards" in
      (await ok(
        "GET",
        `/learners/${who.learnerId}/practice-state`,
        who.account,
        undefined,
        via,
      ));
    const bank = (who: { account: string; learnerId: string }, via?: Via) =>
      ok(
        "GET",
        `/learners/${who.learnerId}/rewards`,
        who.account,
        undefined,
        via,
      );
    /** The store alone, as an offline answer reads it: with no word from the
     * learner's own row on whether rewards could be on. The two agree. */
    const storeOn = async (learnerId: string, start: RewardsStart) => {
      const client = await db.connect();
      try {
        const store = new RewardStore(client, learnerId, "all", start);
        return (await store.context()) !== null;
      } finally {
        client.release();
      }
    };
    const seed = (learnerId: string, seconds: number) =>
      db.query(
        `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
         VALUES($1,$2,$3,'correct',$4,'time-bank-v1',repeat('0',64))`,
        [randomUUID(), learnerId, seconds, `seed:${randomUUID()}`],
      );
    let said = 0;
    const tab = () => ({ tab: "tab-a", seq: ++said });
    const counts = async () =>
      (
        await db.query(
          `SELECT (SELECT count(*)::int FROM amp_orgs) AS orgs,(SELECT count(*)::int FROM amp_classes) AS classes,
             (SELECT count(*)::int FROM amp_people) AS people,(SELECT count(*)::int FROM amp_families) AS families`,
        )
      ).rows[0];

    await t.test(
      "an account learning for itself turns rewards on, earns, opens the market, and turns them off",
      async () => {
        const sol = await solo();
        const before = await counts();
        const me = await ok("GET", "/me", sol.account);
        assert.equal(me.adultPractice.learner.id, sol.learnerId);
        assert.equal(me.adultPractice.rewards, true, "Settings may ask");
        const controls = await ok("GET", "/me/rewards", sol.account);
        assert.equal(controls.available, true);
        assert.equal(controls.canEdit, true);
        assert.equal(controls.settings.enabled, false);
        assert.deepEqual(controls.students, []);
        assert.equal(controls.dialDefaults["earn.secondsPerRightAnswer"], 60);
        // Off: an answer is as it was, and there is no market.
        assert.equal(
          "reward" in (await answer(sol.account, sol.learnerId)),
          false,
        );
        assert.equal(await practiceOn(sol), false);
        assert.deepEqual(await bank(sol), { enabled: false });

        const turned = await ok("POST", "/me/rewards", sol.account, {
          enabled: true,
        });
        assert.equal(turned.settings.enabled, true);
        assert.equal(await practiceOn(sol), true);
        assert.deepEqual((await answer(sol.account, sol.learnerId)).reward, {
          earned: 60,
          balance: 60,
          entrySeconds: 600,
        });
        // Their own limits: a minute to get in, two a right answer, ten a day.
        await ok("POST", "/me/rewards", sol.account, {
          dials: {
            "bank.entrySeconds": 60,
            "earn.secondsPerRightAnswer": 120,
            "limit.dailySeconds": 600,
          },
        });
        assert.equal(
          (await answer(sol.account, sol.learnerId)).reward.earned,
          120,
        );
        const state = await bank(sol);
        assert.equal(state.balance, 180);
        assert.equal(state.today.limitSeconds, 600);
        assert.equal(state.market.open, true);
        const opened = await ok(
          "POST",
          `/learners/${sol.learnerId}/rewards/session`,
          sol.account,
          tab(),
        );
        assert.equal(opened.session.activity, "hub");
        await seed(sol.learnerId, 900);
        await ok(
          "POST",
          `/learners/${sol.learnerId}/rewards/purchases`,
          sol.account,
          { requestId: randomUUID(), itemId: "top-stripes" },
        );
        const held = await bank(sol);
        assert.deepEqual(held.inventory, ["top-stripes"]);

        await ok("POST", "/me/rewards", sol.account, { enabled: false });
        assert.equal(await practiceOn(sol), false);
        assert.deepEqual(await bank(sol), { enabled: false });
        assert.equal(
          "reward" in (await answer(sol.account, sol.learnerId)),
          false,
        );
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_reward_sessions WHERE learner_id=$1 AND ended_at IS NULL",
              [sol.learnerId],
            )
          ).rows[0].n,
          0,
          "the visit left open is closed",
        );
        // On again: the bank, the items and the limits are as they were.
        await ok("POST", "/me/rewards", sol.account, { enabled: true });
        const again = await bank(sol);
        assert.ok(Math.abs(again.balance - held.balance) <= 5);
        assert.deepEqual(again.inventory, ["top-stripes"]);
        assert.equal(again.today.limitSeconds, 600);
        // No family, class or person was made for any of it.
        assert.deepEqual(await counts(), before);
      },
    );

    await t.test(
      "each game has its switch: off, it leaves their arcade, and saying so chooses nothing else",
      async () => {
        const gia = await solo();
        // Before the switch was ever touched: a row that holds only games.
        assert.deepEqual(
          (await ok("GET", "/me/rewards/games", gia.account)).games.map(
            (game: { id: string; on: boolean; leftOff: string[] }) => [
              game.id,
              game.on,
              game.leftOff,
            ],
          ),
          [
            ["canyon-run", true, []],
            ["sum-garden", true, []],
          ],
        );
        assert.deepEqual(
          await ok("POST", "/me/rewards/games/canyon-run", gia.account, {
            on: false,
          }),
          { id: "canyon-run", on: false },
        );
        assert.equal(
          (await ok("GET", "/me/rewards", gia.account)).settings.enabled,
          false,
        );
        assert.equal(
          (
            await db.query(
              "SELECT enabled FROM amp_reward_own_settings WHERE account_id=$1",
              [gia.account],
            )
          ).rows[0].enabled,
          null,
          "the switch is still unchosen",
        );
        await ok("POST", "/me/rewards", gia.account, { enabled: true });
        await seed(gia.learnerId, 3600);
        const games = `/learners/${gia.learnerId}/rewards/games`;
        const shown = async () =>
          (await ok("GET", games, gia.account)).games.map(
            (game: { id: string }) => game.id,
          );
        assert.deepEqual(await shown(), ["sum-garden"]);
        const refused = await call("GET", `${games}/canyon-run`, gia.account);
        assert.equal(refused.statusCode, 404);
        assert.equal(refused.json().error, "game-not-found");
        await ok("POST", "/me/rewards/games/canyon-run", gia.account, {
          on: true,
        });
        assert.deepEqual(await shown(), ["canyon-run", "sum-garden"]);
        // Turned off while it is played: that visit goes on to its end.
        await ok(
          "POST",
          `/learners/${gia.learnerId}/rewards/session`,
          gia.account,
          { activity: "game:canyon-run", ...tab() },
        );
        await ok("POST", "/me/rewards/games/canyon-run", gia.account, {
          on: false,
        });
        await ok("GET", `${games}/canyon-run`, gia.account);
        await ok(
          "POST",
          `/learners/${gia.learnerId}/rewards/session/end`,
          gia.account,
          {},
        );
        assert.deepEqual(await shown(), ["sum-garden"]);
        const tried = await ok(
          "GET",
          "/me/rewards/games/sum-garden",
          gia.account,
        );
        assert.equal(tried.manifest.id, "sum-garden");
        assert.equal(
          (await call("GET", "/me/rewards/games/nothing", gia.account))
            .statusCode,
          404,
        );
      },
    );

    await t.test(
      "only for an own learner, and only where rewards are open to it",
      async () => {
        const ada = await family();
        // A parent with no practice of their own has none to set.
        assert.deepEqual(await ok("GET", "/me/rewards", ada.account), {
          available: false,
        });
        assert.equal(
          "rewards" in (await ok("GET", "/me", ada.account)).adultPractice,
          false,
        );
        for (const [path, body] of [
          ["/me/rewards", { enabled: true }],
          ["/me/rewards/games/canyon-run", { on: false }],
        ] as const) {
          const refused = await call("POST", path, ada.account, body);
          assert.equal(refused.statusCode, 404, path);
        }
        const sol = await solo();
        await ok("POST", "/me/rewards", sol.account, { enabled: true });
        assert.equal(
          (
            await call("POST", "/me/rewards", sol.account, {
              marketOpens: "days",
            })
          ).json().error,
          "market_days_required",
        );
        // Withdrawn, or open to someone else: off on every path.
        for (const via of [
          await server(undefined, on),
          await server(new Set([ada.classId]), on),
        ]) {
          assert.deepEqual(
            await ok("GET", "/me/rewards", sol.account, undefined, via),
            { available: false },
          );
          assert.equal(
            "rewards" in
              (await ok("GET", "/me", sol.account, undefined, via))
                .adultPractice,
            false,
          );
          assert.equal(await practiceOn(sol, via), false);
          assert.equal(
            "reward" in (await answer(sol.account, sol.learnerId, via)),
            false,
          );
          assert.equal(
            (
              await call(
                "POST",
                "/me/rewards",
                sol.account,
                { enabled: false },
                via,
              )
            ).statusCode,
            404,
          );
        }
        const listed = await server(new Set([sol.learnerId]), off);
        assert.equal(await practiceOn(sol, listed), true);
        // Someone practicing as another level is not learning for themselves.
        const profile = await db.query<{ id: string }>(
          `INSERT INTO amp_learners(id,account_id,name,adult,simulation,timezone)
           VALUES($1,$2,'A level',true,true,'UTC') RETURNING id`,
          [randomUUID(), sol.account],
        );
        const started = await server("all", on);
        assert.equal(
          await practiceOn(
            { account: sol.account, learnerId: profile.rows[0]!.id },
            started,
          ),
          false,
        );
      },
    );

    await t.test(
      "a parent's own practice and their children's rewards are apart",
      async () => {
        const ada = await family();
        const own = await ok("POST", "/me/practice", ada.account, {
          timezone: "UTC",
        });
        const herself = { account: ada.account, learnerId: own.learnerId };
        await ok("POST", "/me/rewards", ada.account, { enabled: true });
        assert.equal(await practiceOn(herself), true);
        assert.equal(await practiceOn(ada), false, "the child's stay off");
        await ok("POST", "/me/rewards", ada.account, { enabled: false });
        await ok(
          "POST",
          `/school/classes/${ada.classId}/rewards`,
          ada.account,
          {
            enabled: true,
          },
        );
        assert.equal(await practiceOn(ada), true);
        assert.equal(await practiceOn(herself), false);
      },
    );

    await t.test(
      "rewards off cost an own learner's practice no query",
      async () => {
        const unset = await server(undefined, off);
        const offered = await server("all", off);
        const never = await solo();
        const chose = await solo();
        await ok("POST", "/me/rewards", chose.account, { enabled: true });
        await ok("POST", "/me/rewards", chose.account, { enabled: false });
        for (const who of [never, chose]) {
          const counted = async (via: Via, run: () => Promise<unknown>) => {
            await run();
            const before = via.asked.queries;
            await run();
            return via.asked.queries - before;
          };
          const read = (via: Via) => counted(via, () => practiceOn(who, via));
          const without = await read(unset);
          assert.ok(without > 0);
          assert.equal(await read(offered), without, "the practice-state read");
          const right = async (via: Via) => {
            const problems = [
              await serve(who.account, who.learnerId),
              await serve(who.account, who.learnerId),
            ];
            return counted(via, () => {
              const problem = problems.shift()!;
              return ok(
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
            });
          };
          await right(unset);
          assert.equal(await right(offered), await right(unset), "an answer");
        }
      },
    );

    await t.test(
      "where rewards start: unchosen accounts follow their kind's constant, a choice holds over both, a school's class starts off",
      async () => {
        const schools = new SchoolRepository(db);
        const alder = await schools.createOrg({
          kind: "school",
          name: "Alder Street School",
          timezone: "UTC",
        });
        const klass = await schools.createClass(alder.id, {
          name: "Grade 5",
          gradingKind: "year",
        });
        const teacher = await user();
        const staff = await schools.addStaff({
          orgId: alder.id,
          role: "teacher",
          givenName: "Grace",
          accountId: teacher,
        });
        await db.query(
          `INSERT INTO amp_enrollments(id,class_id,person_id,role,begin_on) VALUES($1,$2,$3,'teacher',current_date-10)`,
          [randomUUID(), klass.id, staff.personId],
        );
        // One of the school's students, rostered by hand.
        const person = randomUUID();
        const learnerId = randomUUID();
        await db.query(
          `INSERT INTO amp_learners(id,account_id,name,birth_year) VALUES($1,$2,'Amara',2016)`,
          [learnerId, `school:${person}`],
        );
        await db.query(
          `INSERT INTO amp_people(id,tenant_id,given_name,handle,learner_id,timezone) VALUES($1,$2,'Amara',$3,$4,'UTC')`,
          [person, alder.id, `amara-${person.slice(0, 8)}`, learnerId],
        );
        await db.query(
          `INSERT INTO amp_org_roles(id,person_id,org_id,role,begin_on) VALUES($1,$2,$3,'student',current_date-10)`,
          [randomUUID(), person, alder.id],
        );
        await db.query(
          `INSERT INTO amp_enrollments(id,class_id,person_id,role,begin_on) VALUES($1,$2,$3,'student',current_date-10)`,
          [randomUUID(), klass.id, person],
        );

        const forStudent = async (start: RewardsStart) => {
          const client = await db.connect();
          try {
            return await new RewardStore(
              client,
              learnerId,
              "all",
              start,
            ).context();
          } finally {
            client.release();
          }
        };

        const unchosen = { own: await solo(), family: await family() };
        const said = {
          on: { own: await solo(), family: await family() },
          off: { own: await solo(), family: await family() },
        };
        for (const [word, who] of Object.entries(said)) {
          const enabled = word === "on";
          await ok("POST", "/me/rewards", who.own.account, { enabled });
          await ok(
            "POST",
            `/school/classes/${who.family.classId}/rewards`,
            who.family.account,
            { enabled },
          );
        }
        const settings = {
          own: async (who: { account: string }, via: Via) =>
            (await ok("GET", "/me/rewards", who.account, undefined, via))
              .settings.enabled,
          family: async (who: { account: string; classId: string }, via: Via) =>
            (
              await ok(
                "GET",
                `/school/classes/${who.classId}/rewards`,
                who.account,
                undefined,
                via,
              )
            ).settings.enabled,
        };
        for (const start of [
          off,
          on,
          { own: true, family: false, school: false },
          { own: false, family: true, school: false },
        ]) {
          const via = await server("all", start);
          for (const [who, wanted] of [
            [unchosen, start],
            [said.on, on],
            [said.off, off],
          ] as const) {
            const label = JSON.stringify({ start, wanted });
            // What Settings shows is what practice does.
            assert.equal(await settings.own(who.own, via), wanted.own, label);
            assert.equal(await practiceOn(who.own, via), wanted.own, label);
            assert.equal((await bank(who.own, via)).enabled, wanted.own, label);
            assert.equal(
              await storeOn(who.own.learnerId, start),
              wanted.own,
              label,
            );
            assert.equal(
              await storeOn(who.family.learnerId, start),
              wanted.family,
              label,
            );
            assert.equal(
              await settings.family(who.family, via),
              wanted.family,
              label,
            );
            assert.equal(
              await practiceOn(who.family, via),
              wanted.family,
              label,
            );
          }
          // The school's class: unchosen, so off, whatever the constants say.
          assert.equal(
            await settings.family({ account: teacher, classId: klass.id }, via),
            false,
          );
          assert.equal(await forStudent(start), null);
        }
        // Its teacher's yes is what turns the school's class on.
        await ok("POST", `/school/classes/${klass.id}/rewards`, teacher, {
          enabled: true,
        });
        assert.deepEqual((await forStudent(off))?.classIds, [klass.id]);
        // Started on: they earn, and one tap turns it off for good.
        const via = await server("all", on);
        const paid = await answer(
          unchosen.own.account,
          unchosen.own.learnerId,
          via,
        );
        assert.equal(paid.reward.earned, 60);
        await ok(
          "POST",
          "/me/rewards",
          unchosen.own.account,
          { enabled: false },
          via,
        );
        assert.equal(await practiceOn(unchosen.own, via), false);
        // Nothing was stored for a start: the family that never chose is off
        // again where the constant says off.
        assert.equal(await practiceOn(unchosen.family, all), false);
      },
    );

    await t.test(
      "the product's own constants are what a server with none passed uses",
      async () => {
        const product = await server("all");
        assert.deepEqual(
          [OWN_REWARDS_START_ON, FAMILY_REWARDS_START_ON],
          [true, true],
        );
        assert.equal(
          await practiceOn(await solo(), product),
          OWN_REWARDS_START_ON,
        );
        assert.equal(
          await practiceOn(await family(), product),
          FAMILY_REWARDS_START_ON,
        );
      },
    );

    await t.test(
      "an account made at a game's ask starts as every account does, with nothing stored, and an off holds",
      async () => {
        const started = await server("all", on);
        const families = new FamilyRepository(db);
        /** Their learning data deleted, and their own practice begun again. */
        const again = async (account: string, learnerId: string) => {
          await families.deleteLearning(account, learnerId);
          const next = await ok("POST", "/me/practice", account, {
            timezone: "UTC",
          });
          assert.notEqual(next.learnerId, learnerId);
          return { account, learnerId: next.learnerId as string };
        };
        const switches = async (account: string) =>
          (
            await db.query(
              `SELECT (SELECT enabled FROM amp_reward_own_settings WHERE account_id=$1) AS own,
                 (SELECT s.enabled FROM amp_families f JOIN amp_reward_class_settings s ON s.class_id=f.class_id WHERE f.account_id=$1) AS family`,
              [account],
            )
          ).rows[0];
        for (const entry of ["pitch-arcade", "pitch-try"] as const) {
          const sol = await solo(entry);
          assert.equal(await practiceOn(sol, started), true);
          const ada = await family(entry);
          assert.equal(await practiceOn(ada, started), true);
          for (const { account } of [sol, ada])
            assert.deepEqual(await switches(account), {
              own: null,
              family: null,
            });
          // Turned off, deleted, begun again: still off.
          await ok("POST", "/me/rewards", sol.account, { enabled: false });
          assert.equal(
            await practiceOn(await again(sol.account, sol.learnerId), started),
            false,
          );
          // The children's off, and the parent's own practice begun later:
          // each has its own switch.
          await ok(
            "POST",
            `/school/classes/${ada.classId}/rewards`,
            ada.account,
            { enabled: false },
          );
          const own = await ok("POST", "/me/practice", ada.account, {
            timezone: "UTC",
          });
          assert.equal(await practiceOn(ada, started), false);
          assert.equal(
            await practiceOn(
              { account: ada.account, learnerId: own.learnerId },
              started,
            ),
            true,
          );
        }
      },
    );

    await t.test(
      "a limit saved while the switch is unchosen says nothing of the switch, and holds",
      async () => {
        const started = await server("all", on);
        const sol = await solo();
        const ada = await family();
        for (const [who, path] of [
          [sol, "/me/rewards"],
          [ada, `/school/classes/${ada.classId}/rewards`],
        ] as const) {
          // Saved where they start off, then where they start on.
          for (const [via, seconds] of [
            [all, 1200],
            [started, 1800],
          ] as const) {
            const saved = await ok(
              "POST",
              path,
              who.account,
              { dials: { "limit.dailySeconds": seconds } },
              via,
            );
            for (const read of [all, started]) {
              const shown = (
                await ok("GET", path, who.account, undefined, read)
              ).settings;
              assert.equal(shown.enabled, read === started);
              assert.equal(shown.dials["limit.dailySeconds"], seconds);
              assert.equal(await practiceOn(who, read), read === started);
              assert.equal(
                await storeOn(who.learnerId, read.start),
                read === started,
              );
            }
            assert.equal(saved.settings.enabled, via === started);
            assert.equal(
              (await bank(who, started)).today.limitSeconds,
              seconds,
            );
          }
          // A choice, once made, holds over later limits.
          await ok("POST", path, who.account, { enabled: false }, started);
          await ok(
            "POST",
            path,
            who.account,
            { dials: { "limit.dailySeconds": 600 } },
            started,
          );
          assert.equal(await practiceOn(who, started), false);
        }
      },
    );

    await t.test(
      "a second parent sees the family's start, and their word is the family's",
      async () => {
        const started = await server("all", on);
        const ada = await family();
        const second = await user();
        const email = `${second.slice(4)}@own.example`;
        await ok("POST", "/family/second-parent", ada.account, { email });
        const [token, proof] = new URL(links.get(email)!).hash
          .slice(1)
          .split(".");
        await ok("POST", "/school/invites/accept", second, { token, proof });
        const path = `/school/classes/${ada.classId}/rewards`;
        const shown = async (account: string) =>
          (await ok("GET", path, account, undefined, started)).settings.enabled;
        assert.equal(await shown(second), true);
        assert.equal(await practiceOn(ada, started), true);
        await ok("POST", path, second, { enabled: false }, started);
        assert.equal(await shown(ada.account), false);
        assert.equal(await practiceOn(ada, started), false);
      },
    );

    await t.test(
      "migration 0204: a start once stored for the arcade's families is unchosen again, and a choice is kept",
      async () => {
        const stored = async (
          entry: "pitch-arcade" | "pitch-try",
          enabled: boolean,
          chosen: boolean,
        ) => {
          const ada = await family(entry);
          await db.query(
            `INSERT INTO amp_reward_class_settings(class_id,enabled,updated_by)
             SELECT $1,$2,CASE WHEN $3 THEN (SELECT p.id FROM amp_people p WHERE p.account_id=$4) END`,
            [ada.classId, enabled, chosen, ada.account],
          );
          return ada.classId;
        };
        const cases = [
          [await stored("pitch-arcade", true, false), null],
          [await stored("pitch-arcade", true, true), true],
          [await stored("pitch-arcade", false, true), false],
          [await stored("pitch-try", true, false), true],
        ] as const;
        await db.query(
          readFileSync(
            new URL(
              "../migrations/0204-unchosen-class-rewards.sql",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        for (const [classId, wanted] of cases)
          assert.equal(
            (
              await db.query(
                "SELECT enabled FROM amp_reward_class_settings WHERE class_id=$1",
                [classId],
              )
            ).rows[0].enabled,
            wanted,
          );
      },
    );

    await t.test(
      "the switch and a game saved together, with nothing stored yet: both saved, neither refused",
      async () => {
        const ida = await solo();
        const both = async () => {
          const saved = await Promise.all([
            call("POST", "/me/rewards", ida.account, { enabled: true }),
            call("POST", "/me/rewards/games/canyon-run", ida.account, {
              on: false,
            }),
          ]);
          assert.deepEqual(
            saved.map((response) => response.statusCode),
            [200, 200],
            saved.map((response) => response.body).join(),
          );
          const row = (
            await db.query(
              "SELECT enabled,games->'canyon-run'->>'on' AS game FROM amp_reward_own_settings WHERE account_id=$1",
              [ida.account],
            )
          ).rows[0];
          assert.deepEqual(row, { enabled: true, game: "false" });
          await db.query(
            "DELETE FROM amp_reward_own_settings WHERE account_id=$1",
            [ida.account],
          );
        };
        for (let pair = 0; pair < 60; pair++) await both();
        // The order that deadlocked: the learner's row is held, the switch
        // waits for it first, and a game's choice comes while it waits.
        const holder = await db.connect();
        /** How many wait for the holder, or for one that waits for it. */
        const waiting = async (n: number) => {
          const { pid } = (await holder.query("SELECT pg_backend_pid() AS pid"))
            .rows[0];
          for (let tries = 0; tries < 500; tries++) {
            const { rows } = await db.query(
              `WITH RECURSIVE held(pid) AS (SELECT $1::int UNION
                 SELECT a.pid FROM pg_stat_activity a JOIN held h ON h.pid=ANY(pg_blocking_pids(a.pid)))
               SELECT count(*)::int-1 AS n FROM held`,
              [pid],
            );
            if (rows[0].n >= n) return;
            await new Promise((resolve) => setTimeout(resolve, 10));
          }
          assert.fail(`${n} never waited`);
        };
        try {
          await holder.query("BEGIN");
          await holder.query(
            "SELECT 1 FROM amp_learners WHERE id=$1 FOR UPDATE",
            [ida.learnerId],
          );
          const first = call("POST", "/me/rewards", ida.account, {
            enabled: true,
          });
          await waiting(1);
          const second = call(
            "POST",
            "/me/rewards/games/canyon-run",
            ida.account,
            { on: false },
          );
          await waiting(2);
          await holder.query("COMMIT");
          const saved = await Promise.all([first, second]);
          assert.deepEqual(
            saved.map((response) => response.statusCode),
            [200, 200],
            saved.map((response) => response.body).join(),
          );
        } finally {
          await holder.query("ROLLBACK");
          holder.release();
        }
      },
    );

    await t.test(
      "an own learner who is also in a class: on when one says on, and any off or left off holds",
      async () => {
        const schools = new SchoolRepository(db);
        const org = await schools.createOrg({
          kind: "school",
          name: "Birch Hill School",
          timezone: "UTC",
        });
        const klass = await schools.createClass(org.id, {
          name: "Evening Math",
          gradingKind: "year",
        });
        const nia = await solo();
        const person = randomUUID();
        await db.query(
          `INSERT INTO amp_people(id,tenant_id,given_name,handle,learner_id,timezone) VALUES($1,$2,'Nia',$3,$4,'UTC')`,
          [person, org.id, `nia-${person.slice(0, 8)}`, nia.learnerId],
        );
        await db.query(
          `INSERT INTO amp_org_roles(id,person_id,org_id,role,begin_on) VALUES($1,$2,$3,'student',current_date-10)`,
          [randomUUID(), person, org.id],
        );
        await db.query(
          `INSERT INTO amp_enrollments(id,class_id,person_id,role,begin_on) VALUES($1,$2,$3,'student',current_date-10)`,
          [randomUUID(), klass.id, person],
        );
        const said = { on: true, off: false, unchosen: null };
        for (const start of [off, on]) {
          const via = await server("all", start);
          for (const [mine, enabled] of Object.entries(said))
            for (const [theirs, chosen] of Object.entries(said))
              for (const leftOff of [false, true]) {
                await db.query(
                  "DELETE FROM amp_reward_own_settings WHERE account_id=$1",
                  [nia.account],
                );
                if (enabled !== null)
                  await ok("POST", "/me/rewards", nia.account, { enabled });
                await db.query(
                  "DELETE FROM amp_reward_class_settings WHERE class_id=$1",
                  [klass.id],
                );
                if (chosen !== null)
                  await db.query(
                    "INSERT INTO amp_reward_class_settings(class_id,enabled) VALUES($1,$2)",
                    [klass.id, chosen],
                  );
                await db.query(
                  `INSERT INTO amp_scope_settings(scope_kind,scope_id,"values") VALUES('class',$1,$2)
                   ON CONFLICT(scope_kind,scope_id) DO UPDATE SET "values"=EXCLUDED."values"`,
                  [
                    klass.id,
                    JSON.stringify(leftOff ? { rewardsLeftOff: [person] } : {}),
                  ],
                );
                const label = JSON.stringify({ start, mine, theirs, leftOff });
                const own = enabled ?? start.own;
                const expected =
                  !leftOff &&
                  enabled !== false &&
                  chosen !== false &&
                  (own || chosen === true);
                assert.equal(await practiceOn(nia, via), expected, label);
                assert.equal((await bank(nia, via)).enabled, expected, label);
                assert.equal(
                  await storeOn(nia.learnerId, start),
                  expected,
                  label,
                );
              }
        }
      },
    );

    await t.test(
      "a child from another family in a family's class starts off, whatever a family starts as, and the screen says so",
      async () => {
        const year = new Date().getUTCFullYear();
        /** Another family's child, by the link their own parent approves. */
        const approved = async (teacher: string) => {
          const parent = await user();
          await consent(parent);
          const email = `${parent.slice(4)}@own.example`;
          const sent = await ok("POST", "/family/approvals", teacher, {
            parentEmail: email,
          });
          const [token, proof] = new URL(links.get(email)!).hash
            .slice(1)
            .split(".");
          await ok("POST", "/family/approvals/open", parent, { token, proof });
          await ok("POST", `/family/approvals/${sent.id}/approve`, parent, {
            name: "Ana",
            birthYear: year - 9,
          });
          const { rows } = await db.query<{ id: string; person: string }>(
            `SELECT l.id,p.id AS person FROM amp_learners l JOIN amp_people p ON p.learner_id=l.id WHERE l.account_id=$1`,
            [parent],
          );
          return {
            account: parent,
            learnerId: rows[0]!.id,
            person: rows[0]!.person,
          };
        };
        type Child = { account: string; learnerId: string; person: string };
        const personOf = async (learnerId: string) =>
          (
            await db.query("SELECT id FROM amp_people WHERE learner_id=$1", [
              learnerId,
            ])
          ).rows[0].id as string;
        /** The class's screen, each child's practice, and that they agree. */
        const agree = async (
          via: Via,
          teacher: string,
          classId: string,
          children: Child[],
        ) => {
          const screen = await ok(
            "GET",
            `/school/classes/${classId}/rewards`,
            teacher,
            undefined,
            via,
          );
          const leftOff = new Map(
            screen.students.map((s: { id: string; leftOff: boolean }) => [
              s.id,
              s.leftOff,
            ]),
          );
          const states = [];
          for (const child of children) {
            const shown =
              screen.settings.enabled && leftOff.get(child.person) === false;
            assert.equal(await practiceOn(child, via), shown);
            assert.equal((await bank(child, via)).enabled, shown);
            assert.equal(await storeOn(child.learnerId, via.start), shown);
            states.push(shown);
          }
          return { switch: screen.settings.enabled as boolean, states };
        };
        const rewards = (classId: string) =>
          `/school/classes/${classId}/rewards`;
        const mixed = async () => {
          const ada = await family();
          const own = { ...ada, person: await personOf(ada.learnerId) };
          return {
            ada,
            children: [
              own,
              await approved(ada.account),
              await approved(ada.account),
            ],
          };
        };
        /** A tutor: a class with no child of the account's own. */
        const tutor = await user();
        await ok("POST", "/start", tutor, { as: "tutor", students: [] });
        const group = (
          await db.query(
            "SELECT class_id FROM amp_families WHERE account_id=$1",
            [tutor],
          )
        ).rows[0].class_id as string;
        const pupil = await approved(tutor);
        const { ada, children } = await mixed();

        for (const familyStart of [false, true]) {
          const via = await server("all", {
            own: false,
            family: familyStart,
            school: false,
          });
          assert.deepEqual(await agree(via, tutor, group, [pupil]), {
            switch: false,
            states: [false],
          });
          assert.deepEqual(
            await agree(via, ada.account, ada.classId, children),
            { switch: familyStart, states: [familyStart, false, false] },
          );
        }
        const via = await server("all", {
          own: false,
          family: true,
          school: false,
        });
        // The child's own parent has no switch for them there, and never did.
        assert.equal(
          (await call("GET", rewards(group), pupil.account, undefined, via))
            .statusCode,
          404,
        );
        // A limit saved keeps each child as they stood.
        await ok(
          "POST",
          rewards(ada.classId),
          ada.account,
          { dials: { "limit.dailySeconds": 1800 } },
          via,
        );
        assert.deepEqual(await agree(via, ada.account, ada.classId, children), {
          switch: true,
          states: [true, false, false],
        });
        // And one who joins after it starts off too, as before it.
        children.push(await approved(ada.account));
        assert.deepEqual(await agree(via, ada.account, ada.classId, children), {
          switch: true,
          states: [true, false, false, false],
        });
        // The same where the family had only its own children as it was saved.
        for (const entry of [undefined, "pitch-arcade"] as const) {
          const mia = await family(entry);
          if (!entry)
            await ok(
              "POST",
              rewards(mia.classId),
              mia.account,
              { marketOpens: "after-practice" },
              via,
            );
          const both = [
            { ...mia, person: await personOf(mia.learnerId) },
            await approved(mia.account),
          ];
          assert.deepEqual(
            await agree(via, mia.account, mia.classId, both),
            { switch: true, states: [true, false] },
            entry ?? "a limit saved",
          );
        }
        // A tutor who came from the games: no child of their own, all off.
        const coach = await user("pitch-arcade");
        await ok("POST", "/start", coach, { as: "tutor", students: [] });
        const coached = (
          await db.query(
            "SELECT class_id FROM amp_families WHERE account_id=$1",
            [coach],
          )
        ).rows[0].class_id as string;
        assert.deepEqual(
          await agree(via, coach, coached, [await approved(coach)]),
          { switch: false, states: [false] },
        );
        // One child brought in from nothing stored: that one, and no other.
        const two = await mixed();
        await ok(
          "POST",
          `${rewards(two.ada.classId)}/students/${two.children[1]!.person}`,
          two.ada.account,
          { leftOff: false },
          via,
        );
        assert.deepEqual(
          await agree(via, two.ada.account, two.ada.classId, two.children),
          { switch: true, states: [true, true, false] },
        );
        two.children.push(await approved(two.ada.account));
        assert.deepEqual(
          await agree(via, two.ada.account, two.ada.classId, two.children),
          { switch: true, states: [true, true, false, false] },
          "one who joins later is not brought in by it",
        );
        // Left off again, and back.
        for (const leftOff of [true, false]) {
          await ok(
            "POST",
            `${rewards(two.ada.classId)}/students/${two.children[1]!.person}`,
            two.ada.account,
            { leftOff },
            via,
          );
          assert.deepEqual(
            await agree(via, two.ada.account, two.ada.classId, two.children),
            { switch: true, states: [true, !leftOff, false, false] },
          );
        }
        // Their own child left off, from nothing stored.
        const three = await mixed();
        await ok(
          "POST",
          `${rewards(three.ada.classId)}/students/${three.children[0]!.person}`,
          three.ada.account,
          { leftOff: true },
          via,
        );
        assert.deepEqual(
          await agree(
            via,
            three.ada.account,
            three.ada.classId,
            three.children,
          ),
          { switch: true, states: [false, false, false] },
        );
        // The adult's own word about the switch is about the whole class.
        for (const [who, classId, kids] of [
          [tutor, group, [pupil]],
          [three.ada.account, three.ada.classId, three.children.slice(1)],
        ] as const) {
          await ok("POST", rewards(classId), who, { enabled: false }, via);
          assert.ok(
            (await agree(via, who, classId, [...kids])).states.every((s) => !s),
          );
          await ok("POST", rewards(classId), who, { enabled: true }, via);
          assert.ok(
            (await agree(via, who, classId, [...kids])).states.every(Boolean),
          );
        }
      },
    );

    await t.test(
      "their controls are in their export, stay with the account when learning data is deleted, and go with the account",
      async () => {
        const fay = await solo();
        await ok("POST", "/me/rewards", fay.account, { enabled: true });
        await ok("POST", "/me/rewards/games/canyon-run", fay.account, {
          on: false,
        });
        await assignRewardPolicy(db, { learnerId: fay.learnerId }, "coins-v1");
        assert.equal(
          (await ok("GET", "/me/rewards", fay.account)).dialDefaults[
            "bank.entrySeconds"
          ],
          0,
          "a policy of their own is what an unchosen dial shows",
        );
        await answer(fay.account, fay.learnerId);
        const families = new FamilyRepository(db);
        let exported = "";
        for await (const chunk of families.export(fay.account))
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
        const mine = lines.filter(
          (line) => line.type === "reward-own-settings",
        );
        assert.equal(mine.length, 1);
        assert.equal(mine[0]!.data.enabled, true);
        assert.equal(
          (mine[0]!.data.games as Record<string, { on: boolean }>)[
            "canyon-run"
          ]!.on,
          false,
        );
        assert.ok(lines.some((line) => line.type === "reward-ledger"));
        assert.equal("account_id" in mine[0]!.data, false);
        const stored = async () =>
          (
            await db.query(
              `SELECT (SELECT count(*)::int FROM amp_reward_own_settings WHERE account_id=$1) AS settings,
                 (SELECT count(*)::int FROM amp_reward_ledger WHERE learner_id=$2) AS ledger`,
              [fay.account, fay.learnerId],
            )
          ).rows[0];
        assert.deepEqual(await stored(), { settings: 1, ledger: 1 });
        await families.deleteLearning(fay.account, fay.learnerId);
        assert.deepEqual(await stored(), { settings: 1, ledger: 0 });
        await deleteAccount(db, {
          accountId: fay.account,
          via: "self",
          commit: true,
        });
        assert.deepEqual(await stored(), { settings: 0, ledger: 0 });
      },
    );
  },
);
