import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { migrate } from "../scripts/migrate.js";
import { WITH_SCHOOL } from "../src/rewards/class-contracts.js";
import { classSwitchSql } from "../src/rewards/school-switch.js";
import { REWARDS_START, type RewardsStart } from "../src/rewards/settings.js";
import { rewardsPossibleSql, RewardStore } from "../src/rewards/store.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { gamesAt } from "../src/schools/classroom-settings.js";
import { SchoolRepository } from "../src/schools/repository.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import type { RewardsAvailability } from "../src/rewards/availability.js";
import { buildApp } from "../src/server/app.js";
import { refuseStudentTokens } from "../src/server/auth.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import { turnStarts } from "./helpers/rewards-start.js";

/* A school's games setting (docs/rewards.md, "Where rewards start"): stored
   for the school or the district above it, with a lock, and followed by every
   class that has not chosen for itself. What practice does, what the class's
   Settings says and what the school's Settings says are read together in
   every case. Every name here is made up. */

const YEAR_AHEAD = new Date(Date.now() + 365 * 86_400_000).toISOString();
const agreement = {
  version: "fixture-1",
  signerName: "Fixture Signer",
  signerTitle: "Head of School",
};

test(
  "a school's games setting and what its classes do",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `amp_rewards_school_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    await turnStarts(admin, true, schema);
    const authenticate = refuseStudentTokens(async (request) => {
      const header = request.headers.authorization;
      if (header?.startsWith("Bearer amp|")) return header.slice(7);
      throw new ApiError(401, "Sign in to continue");
    });
    const servers: { close(): Promise<void> }[] = [];
    const server = async (
      rewards: RewardsAvailability | undefined,
      rewardsStart: RewardsStart = REWARDS_START,
    ) => {
      const learning = new PostgresRepository(
        scoped.href,
        rewards ? { rewards, rewardsStart } : {},
      );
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
      await registerFamilyRoutes(app, { pool: learning.pool, authenticate });
      await registerSchoolRoutes(app, {
        pool: learning.pool,
        authenticate,
        services: {
          secret: "x".repeat(32),
          origin: "https://amp.example.test",
          ...(rewards ? { rewards, rewardsStart } : {}),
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
    const main = await server("all");
    const db = main.learning.pool;
    const schools = new SchoolRepository(db);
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
      via: Via = main,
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
    const staff = async (
      orgId: string,
      role: "admin" | "teacher",
      classId?: string,
    ) => {
      const accountId = `amp|${role}-${randomUUID()}`;
      await schools.addStaff({
        orgId,
        role,
        givenName: "Fixture",
        accountId,
        ...(classId ? { classId } : {}),
      });
      return accountId;
    };
    /** A class with its teacher and one student, signed in. */
    const classOf = async (orgId: string, name: string) => {
      const klass = await schools.createClass(orgId, { name });
      const teacher = await staff(orgId, "teacher", klass.id);
      const { personId } = await schools.provisionStudent(orgId, {
        givenName: "Pupil",
        classId: klass.id,
      });
      const joined = await main.app.inject({
        method: "POST",
        url: "/api/v1/school/join/picture",
        payload: {
          code: klass.joinCode,
          personId,
          pictures: ["fox", "moon", "owl"],
          set: true,
        },
      });
      assert.equal(joined.statusCode, 200, joined.body);
      const learnerId = (
        await db.query("SELECT learner_id FROM amp_people WHERE id=$1", [
          personId,
        ])
      ).rows[0].learner_id as string;
      return {
        id: klass.id,
        orgId,
        teacher,
        personId,
        learnerId,
        token: joined.json().token as string,
      };
    };
    type Klass = Awaited<ReturnType<typeof classOf>>;
    const schoolOf = async (name: string, parentId?: string) => {
      const org = await schools.createOrg(
        {
          kind: "school",
          name,
          ...(parentId ? { parentId } : { timezone: "America/New_York" }),
        },
        ...(parentId ? [] : [agreement]),
      );
      if (!parentId)
        await schools.issueLicense({
          orgId: org.id,
          seats: 60,
          endsAt: YEAR_AHEAD,
        });
      return { id: org.id, name, admin: await staff(org.id, "admin") };
    };
    const rewards = (klass: Klass) =>
      `/school/classes/${klass.id}/rewards?${WITH_SCHOOL}=1`;
    const experience = (org: { id: string }) =>
      `/school/orgs/${org.id}/experience`;
    const possible = async (learnerId: string, start = REWARDS_START) =>
      (
        await db.query(`SELECT ${rewardsPossibleSql("$1", start)} AS on`, [
          learnerId,
        ])
      ).rows[0].on as boolean;
    /** On or off for the class's student, read the four ways there are: the
     * teacher's Settings, the student's practice, the store, and the check
     * every practice request makes. They must agree. */
    const on = async (
      klass: Klass,
      via: Via = main,
      start: RewardsStart = REWARDS_START,
    ): Promise<boolean> => {
      const shown = await ok(
        "GET",
        rewards(klass),
        klass.teacher,
        undefined,
        via,
      );
      const practice = await ok(
        "GET",
        `/learners/${klass.learnerId}/practice-state`,
        klass.token,
        undefined,
        via,
      );
      const client = await db.connect();
      let context;
      try {
        context = await new RewardStore(
          client,
          klass.learnerId,
          "all",
          start,
        ).context();
      } finally {
        client.release();
      }
      const reads = [
        shown.settings.enabled,
        practice.rewards === true,
        context !== null,
        await possible(klass.learnerId, start),
      ];
      assert.equal(new Set(reads).size, 1, `they disagree: ${reads.join()}`);
      return reads[0];
    };
    const setGames = (
      org: { id: string; admin: string },
      games: "on" | "off" | null,
      lock?: boolean,
    ) =>
      ok("POST", experience(org), org.admin, {
        values: { games },
        ...(lock === undefined ? {} : { locks: { games: lock } }),
      });
    const events = async (orgId: string) => {
      const { events } = (await ok(
        "GET",
        `/school/orgs/${orgId}/activity`,
        orgAdmin.get(orgId)!,
      )) as { events: { id: string; sentence: string }[] };
      // A page from before this release refuses the log over any other id.
      for (const { id } of events) assert.match(id, /^[0-9a-f-]{36}$/);
      return events.map(({ sentence }) => sentence);
    };
    const orgAdmin = new Map<string, string>();

    await t.test(
      "nothing chosen anywhere: off, and one line changes it",
      async () => {
        const school = await schoolOf("Alder School");
        const klass = await classOf(school.id, "Grade 3 Math");
        assert.equal(await on(klass), false);
        const shown = await ok("GET", rewards(klass), klass.teacher);
        assert.equal("school" in shown, false, "no one above has a word");
        const view = await ok("GET", experience(school), school.admin);
        assert.deepEqual(view.games, {
          value: "off",
          setBy: null,
          lockedBy: null,
          own: false,
          inherited: { value: "off", from: null },
          classes: { on: 0, off: 1 },
        });
        const start = { ...REWARDS_START, school: true };
        const via = await server("all", start);
        assert.equal(await on(klass, via, start), true);
        assert.equal(
          (await ok("GET", experience(school), school.admin, undefined, via))
            .games.value,
          "on",
        );
      },
    );

    await t.test(
      "the school on: its classes follow, one added later too",
      async () => {
        const school = await schoolOf("Birch School");
        const first = await classOf(school.id, "Grade 3 Math");
        const saved = await setGames(school, "on");
        assert.equal(saved.games.value, "on");
        assert.equal(saved.games.setBy.name, "Birch School");
        assert.deepEqual(saved.games.classes, { on: 1, off: 0 });
        assert.equal(await on(first), true);
        const later = await classOf(school.id, "Grade 4 Math");
        assert.equal(await on(later), true);
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_reward_class_settings WHERE class_id=ANY($1::uuid[])",
              [[first.id, later.id]],
            )
          ).rows[0].n,
          0,
          "nothing is written to a class",
        );
        assert.deepEqual(
          (await ok("GET", rewards(later), later.teacher)).school,
          {
            on: true,
            name: "Birch School",
            locked: false,
            own: false,
          },
        );
        // A limit is no word about the switch: the class still follows.
        await ok("POST", rewards(later), later.teacher, {
          dials: { "limit.dailySeconds": 600 },
        });
        await setGames(school, "off");
        assert.equal(await on(later), false);
        await setGames(school, null);
        assert.equal(await on(later), false);
      },
    );

    await t.test(
      "unlocked, a teacher's own choice wins, and can be given up",
      async () => {
        const school = await schoolOf("Cedar School");
        const [off, follows] = [
          await classOf(school.id, "Grade 3 Math"),
          await classOf(school.id, "Grade 4 Math"),
        ];
        await ok("POST", rewards(off), off.teacher, { enabled: false });
        const view = await setGames(school, "on");
        assert.equal(await on(off), false);
        assert.equal(await on(follows), true);
        assert.deepEqual(view.games.classes, { on: 1, off: 1 });
        await ok("POST", rewards(off), off.teacher, { enabled: null });
        assert.equal(await on(off), true, "it follows the school again");
        await ok("POST", rewards(off), off.teacher, { enabled: false });
        assert.equal(await on(off), false);
        // A class with no word above it has nothing to follow.
        const alone = await classOf((await schoolOf("Lone School")).id, "Math");
        assert.equal(
          (await call("POST", rewards(alone), alone.teacher, { enabled: null }))
            .statusCode,
          400,
        );
      },
    );

    await t.test(
      "locked, the school's value holds every class, and the teacher can't change it",
      async () => {
        const school = await schoolOf("Dogwood School");
        orgAdmin.set(school.id, school.admin);
        const klass = await classOf(school.id, "Grade 3 Math");
        await ok("POST", rewards(klass), klass.teacher, { enabled: true });
        assert.equal(await on(klass), true);
        const held = await setGames(school, "off", true);
        assert.equal(held.games.lockedBy.name, "Dogwood School");
        assert.deepEqual(held.games.classes, { on: 0, off: 1 });
        assert.equal(await on(klass), false, "the class's own on is held off");
        assert.deepEqual(
          (await ok("GET", rewards(klass), klass.teacher)).school,
          {
            on: false,
            name: "Dogwood School",
            locked: true,
            own: true,
          },
        );
        // A page loaded before a school had a word asks for none, and refuses
        // an answer with a field it doesn't know.
        assert.deepEqual(
          Object.keys(
            await ok("GET", rewards(klass).split("?")[0]!, klass.teacher),
          ).sort(),
          ["available", "canEdit", "dialDefaults", "settings", "students"],
        );
        for (const enabled of [true, false, null]) {
          const refused = await call("POST", rewards(klass), klass.teacher, {
            enabled,
          });
          assert.equal(refused.statusCode, 409, refused.body);
          assert.equal(refused.json().error, "setting_locked");
        }
        // Its limits are still the teacher's, and its choice is kept.
        await ok("POST", rewards(klass), klass.teacher, {
          practiceAnswers: 10,
        });
        assert.equal(await on(klass), false);
        await ok("POST", experience(school), school.admin, {
          locks: { games: false },
        });
        assert.equal(await on(klass), true, "the teacher's on was kept");
        const log = await events(school.id);
        assert.ok(
          log.some((line) =>
            line.endsWith("set games to off for every class and locked it"),
          ),
          log.join("\n"),
        );
        assert.ok(log.some((line) => line.endsWith("unlocked games")));
      },
    );

    await t.test("a district above a school", async () => {
      const org = await schools.createOrg(
        {
          kind: "district",
          name: "Elm District",
          timezone: "America/New_York",
        },
        agreement,
      );
      await schools.issueLicense({
        orgId: org.id,
        seats: 60,
        endsAt: YEAR_AHEAD,
      });
      const district = { id: org.id, admin: await staff(org.id, "admin") };
      const north = await schoolOf("North School", org.id);
      const south = await schoolOf("South School", org.id);
      const [n, s] = [
        await classOf(north.id, "Grade 3 Math"),
        await classOf(south.id, "Grade 3 Math"),
      ];
      const both = async () => [await on(n), await on(s)];
      await setGames(district, "on");
      assert.deepEqual(await both(), [true, true]);
      assert.equal(
        (await ok("GET", rewards(n), n.teacher)).school.name,
        "Elm District",
      );
      const view = await setGames(north, "off");
      assert.deepEqual(await both(), [false, true], "the nearer choice wins");
      assert.deepEqual(view.games.inherited, {
        value: "on",
        from: { kind: "org", id: org.id, name: "Elm District" },
      });
      assert.deepEqual(
        (await ok("GET", experience(district), district.admin)).games.classes,
        { on: 1, off: 1 },
      );
      await setGames(district, "on", true);
      assert.deepEqual(await both(), [true, true], "the higher lock holds");
      const refused = await call("POST", experience(north), north.admin, {
        values: { games: "off" },
      });
      assert.equal(refused.statusCode, 409, refused.body);
    });

    await t.test(
      "every combination: the query and the resolver say the same",
      async () => {
        const top = await schools.createOrg(
          {
            kind: "district",
            name: "Fir District",
            timezone: "America/New_York",
          },
          agreement,
        );
        const school = await schoolOf("Fir School", top.id);
        const klass = await schools.createClass(school.id, { name: "Math" });
        const target = {
          kind: "class" as const,
          classId: klass.id,
          orgId: school.id,
          path: [top.id, school.id],
        };
        const choices = [null, true, false] as const;
        const levels = choices.flatMap((value) =>
          [false, true].map((locked) => ({ value, locked })),
        );
        const put = (id: string, { value, locked }: (typeof levels)[number]) =>
          db.query(
            `INSERT INTO amp_scope_settings(scope_kind,scope_id,"values",locked) VALUES('org',$1,$2,$3)
           ON CONFLICT(scope_kind,scope_id) DO UPDATE SET "values"=EXCLUDED."values",locked=EXCLUDED.locked`,
            [
              id,
              JSON.stringify(
                value === null ? {} : { games: value ? "on" : "off" },
              ),
              locked ? ["games"] : [],
            ],
          );
        let seen = 0;
        for (const a of levels)
          for (const b of levels) {
            await put(top.id, a);
            await put(school.id, b);
            for (const own of choices) {
              const wanted = a.locked
                ? a.value
                : b.locked
                  ? (b.value ?? a.value)
                  : (own ?? b.value ?? a.value);
              const { rows } = await db.query(
                `SELECT ${classSwitchSql("o.path", "$2::boolean")} AS on FROM amp_orgs o WHERE o.id=$1`,
                [school.id, own],
              );
              const label = JSON.stringify({ a, b, own });
              assert.equal(rows[0].on, wanted, `query ${label}`);
              assert.equal((await gamesAt(db, target, own)).on, wanted, label);
              seen++;
            }
          }
        assert.equal(seen, 108);
      },
    );

    await t.test(
      "a family's class and a school that rewards aren't open to: refused, untouched",
      async () => {
        const school = await schoolOf("Ginkgo School");
        const closed = await server(new Set([randomUUID()]));
        const view = await ok(
          "GET",
          experience(school),
          school.admin,
          undefined,
          closed,
        );
        assert.equal("games" in view, false);
        const payload = { values: { games: "on" } };
        assert.equal(
          (
            await call(
              "POST",
              experience(school),
              school.admin,
              payload,
              closed,
            )
          ).statusCode,
          404,
        );
        // A family starts on; its org takes no games setting of its own.
        const id = randomUUID();
        await db.query(
          `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
         VALUES($1,'Fixture',$2,true,now(),now())`,
          [id, `${id}@rewards.example`],
        );
        const parent = `amp|${id}`;
        await db.query(
          "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,'policy','verified','fixture-proof')",
          [parent],
        );
        const child = await ok("POST", "/learners", parent, {
          name: "Maya",
          birthYear: 2016,
        });
        const family = (
          await db.query(
            "SELECT c.id,c.org_id FROM amp_families f JOIN amp_classes c ON c.id=f.class_id WHERE f.account_id=$1",
            [parent],
          )
        ).rows[0] as { id: string; org_id: string };
        assert.equal(await possible(child.id), true);
        const own = await ok(
          "GET",
          `/school/classes/${family.id}/rewards?${WITH_SCHOOL}=1`,
          parent,
        );
        assert.equal(own.settings.enabled, true);
        assert.equal("school" in own, false);
        const org = await ok(
          "GET",
          `/school/orgs/${family.org_id}/experience`,
          parent,
        );
        assert.equal("games" in org, false);
        assert.equal(
          (
            await call(
              "POST",
              `/school/orgs/${family.org_id}/experience`,
              parent,
              { values: { games: "off" } },
            )
          ).statusCode,
          404,
        );
        assert.equal(await possible(child.id), true);
      },
    );

    await t.test(
      "rewards off costs practice no query, whoever turned them off",
      async (part) => {
        const unset = await server(undefined);
        const all = await server("all");
        const counted = async (klass: Klass, via: Via) => {
          const read = () =>
            ok(
              "GET",
              `/learners/${klass.learnerId}/practice-state`,
              klass.token,
              undefined,
              via,
            );
          await read();
          const before = via.asked.queries;
          await read();
          return via.asked.queries - before;
        };
        const cases: [
          string,
          "on" | "off" | null,
          boolean,
          boolean | null,
          boolean,
        ][] = [
          ["nothing chosen", null, false, null, false],
          ["the school off", "off", false, null, false],
          [
            "the school off and locked over a class's on",
            "off",
            true,
            true,
            false,
          ],
          ["the school on, the class off", "on", false, false, false],
          ["the school on", "on", false, null, true],
          ["the class's own on", null, false, true, true],
        ];
        let turnedOn = 0;
        for (const [name, school, lock, own, isOn] of cases) {
          const org = await schoolOf(`Hazel ${randomUUID()}`);
          const klass = await classOf(org.id, "Math");
          if (own !== null)
            await ok("POST", rewards(klass), klass.teacher, { enabled: own });
          if (school || lock) await setGames(org, school, lock);
          const without = await counted(klass, unset);
          const count = await counted(klass, all);
          part.diagnostic(
            `${name}: ${count} queries, ${without} with rewards unset`,
          );
          if (isOn) {
            assert.ok(count > without, name);
            // Following the school costs what a class's own "on" always has.
            turnedOn ||= count;
            assert.equal(count, turnedOn, name);
          } else assert.equal(count, without, name);
        }
      },
    );
  },
);
