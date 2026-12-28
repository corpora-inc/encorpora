/**
 * What rewards cost practice (docs/rewards.md, "What rewards cost practice"):
 * the same requests against two servers on one database, one with
 * `AMP_REWARDS` unset and one with `all`, taking turns so the machine's noise
 * falls on both. Reports p50, p95 and the number of queries for the
 * practice-state read and an answer, for learners with rewards off and on, and
 * the market's opening, then the plans of the queries rewards add.
 *
 *     AMP_TEST_DATABASE_URL=... npm run rewards:load -- [--rounds 60] [--plans] [--starts-off]
 *
 * The seed: three schools of 1,500 students in six classes each and 1,500
 * families (about 6,000 learners, 28,500 enrollments), 400,000 ledger rows,
 * and learners with a year of heavy use (20,000 ledger rows each). About a
 * minute. Made-up learners only; the schema is dropped at the end.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { generateProblem } from "../src/math/engine";
import type { RewardsAvailability } from "../src/rewards/availability";
import { registerFamilyRoutes } from "../src/family/routes";
import { SchoolRepository } from "../src/schools/repository";
import { registerSchoolRoutes } from "../src/schools/routes";
import { buildApp } from "../src/server/app";
import { refuseStudentTokens } from "../src/server/auth";
import { ApiError, PostgresRepository } from "../src/server/repository";
import { migrate } from "./migrate";
import { assertTestDatabaseTarget } from "./test-database-preflight";

const argument = (name: string) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};
const url = process.env.AMP_TEST_DATABASE_URL;
if (!url) throw new Error("AMP_TEST_DATABASE_URL is required");
assertTestDatabaseTarget(url);
const ROUNDS = Number(argument("--rounds") ?? 60);
const SCHOOLS = 3;
const STUDENTS = 1500;
const CLASSES_EACH = 6;
const FAMILIES = 1500;
const HEAVY_ROWS = 20_000;
/** Learners measured in each group. */
const GROUP = 5;

const schema = `amp_rewards_load_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
const admin = new Pool({ connectionString: url, max: 1 });
await admin.query(`CREATE SCHEMA ${schema}`);
const scoped = new URL(url);
scoped.searchParams.set("options", `-c search_path=${schema}`);
const began = performance.now();
const elapsed = () => `${Math.round((performance.now() - began) / 1000)} s`;

type Learner = { account: string; learnerId: string };
const secret = randomUUID();
const origin = "https://amp.example.test";
const authenticate = refuseStudentTokens(async (request) => {
  const header = request.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice("Bearer ".length);
  throw new ApiError(401, "Sign in to continue");
});
/** An API as main.ts builds it, its database's queries counted. */
async function server(rewards: RewardsAvailability | undefined) {
  const repository = new PostgresRepository(scoped.href, {
    ...(rewards ? { rewards } : {}),
  });
  const count: { queries: number; reads?: Map<string, unknown[]> } = {
    queries: 0,
  };
  repository.pool.on("connect", (client: PoolClient) => {
    const query = client.query.bind(client) as (...args: unknown[]) => unknown;
    client.query = ((...args: unknown[]) => {
      count.queries++;
      const [text, values] = args;
      if (typeof text === "string" && /^\s*SELECT[^]*amp_reward_/.test(text))
        count.reads?.set(text, (values as unknown[] | undefined) ?? []);
      return query(...args);
    }) as typeof client.query;
  });
  const app = buildApp({ repository, authenticate });
  const services = {
    secret,
    origin,
    mail: async () => {},
    ...(rewards ? { rewards } : {}),
  };
  await registerFamilyRoutes(app, {
    pool: repository.pool,
    authenticate,
    approvals: services,
  });
  await registerSchoolRoutes(app, {
    pool: repository.pool,
    authenticate,
    services,
  });
  await app.ready();
  return { app, repository, count };
}
type Server = Awaited<ReturnType<typeof server>>;
const servers: Server[] = [];
try {
  await migrate(scoped.href);
  const off = await server(undefined);
  const all = await server("all");
  servers.push(off, all);
  const db = off.repository.pool;
  // Where rewards start, as the product will run; `--starts-off`: as it is
  // until they are turned on (docs/rewards-switch-on.md).
  const starts = !process.argv.includes("--starts-off");
  await db.query("UPDATE amp_rewards_start SET enabled=$1", [starts]);
  const schools = new SchoolRepository(db);

  // ─── The learners measured, made as the product makes them ───────────────
  const families = async (name: string) =>
    Promise.all(
      Array.from({ length: GROUP }, async (_, index) => {
        const id = randomUUID();
        await db.query(
          `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
           VALUES($1,$2,$3,true,now(),now())`,
          [id, `${name} ${index}`, `${id}@load.example`],
        );
        const account = `amp|${id}`;
        await db.query(
          "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,'policy','verified','fixture-proof')",
          [account],
        );
        const made = await off.app.inject({
          method: "POST",
          url: "/api/v1/learners",
          headers: { authorization: `Bearer ${account}` },
          payload: { name: "Child", birthYear: 2016 },
        });
        assert.equal(made.statusCode, 201, made.body);
        const learnerId = made.json().id as string;
        await db.query(
          `INSERT INTO amp_grants(id,learner_id,channel,external_order_id,status,starts_at,ends_at)
           VALUES($1,$2,'stripe',$1,'active',now()-interval '1 day',now()+interval '300 days')`,
          [`fixture:${learnerId}`, learnerId],
        );
        return { account, learnerId } satisfies Learner;
      }),
    );
  const org = await schools.createOrg(
    { kind: "school", name: "Load School", timezone: "America/New_York" },
    {
      version: "fixture-1",
      signerName: "Fixture Signer",
      signerTitle: "Head of School",
    },
  );
  await schools.issueLicense({
    orgId: org.id,
    seats: 100,
    endsAt: new Date(Date.now() + 300 * 86_400_000).toISOString(),
  });
  const klass = async (name: string) =>
    (await schools.createClass(org.id, { name, courseBands: ["5"] })).id;
  const offClasses: string[] = [];
  for (let n = 0; n < CLASSES_EACH; n++)
    offClasses.push(await klass(`Off ${n}`));
  const onClass = await klass("On");
  const students = async (classes: string[]) => {
    const made: Learner[] = [];
    for (let index = 0; index < GROUP; index++) {
      const student = await schools.provisionStudent(org.id, {
        givenName: `Student${index}`,
        familyName: "Load",
        gradeLevel: 5,
        classId: classes[0],
      });
      for (const id of classes.slice(1))
        await db.query(
          "INSERT INTO amp_enrollments(id,class_id,person_id,role,begin_on) VALUES($1,$2,$3,'student',current_date-1)",
          [randomUUID(), id, student.personId],
        );
      made.push({
        account: `school:${student.personId}`,
        learnerId: student.learnerId,
      });
    }
    return made;
  };
  const familyOff = await families("Off");
  const familyHeavy = await families("Heavy");
  const familyOn = await families("On");
  // No one chose: as a family starts (rewards/settings.ts).
  const familyUnchosen = await families("Unchosen");
  const schoolOff = await students(offClasses);
  const schoolOn = await students([...offClasses.slice(1), onClass]);
  const turnOn = (classIds: string) =>
    db.query(
      `INSERT INTO amp_reward_class_settings(class_id,enabled) ${classIds}`,
    );
  await turnOn(`VALUES('${onClass}',true)`);
  // Off by the family's word, so the group is off whatever a family starts as
  // (rewards/settings.ts).
  await db.query(
    `INSERT INTO amp_reward_class_settings(class_id,enabled)
     SELECT f.class_id,false FROM amp_families f JOIN amp_learners l ON l.account_id=f.account_id
     WHERE l.id=ANY($1)`,
    [familyOff.map((l) => l.learnerId)],
  );
  await turnOn(
    `SELECT f.class_id,true FROM amp_families f JOIN amp_learners l ON l.account_id=f.account_id
     WHERE l.id=ANY(ARRAY[${[...familyOn, ...familyHeavy].map((l) => `'${l.learnerId}'`).join()}])`,
  );

  // ─── The rest of the roster, in bulk ─────────────────────────────────────
  const bulk = await admin.connect();
  try {
    await bulk.query(`SET search_path=${schema}`);
    // Rows only: no trigger or foreign key runs for them.
    await bulk.query("SET session_replication_role=replica");
    const session = (
      await bulk.query("SELECT session_id FROM amp_classes WHERE id=$1", [
        onClass,
      ])
    ).rows[0].session_id as string;
    const places = `(SELECT 'school' AS kind,s AS n,'s'||s AS place FROM generate_series(1,${SCHOOLS}) s
       UNION ALL SELECT 'family',f,'f'||f FROM generate_series(1,${FAMILIES}) f)`;
    const uuid = (key: string) => `md5(${key})::uuid`;
    await bulk.query(
      `INSERT INTO amp_orgs(id,kind,path,name,timezone)
       SELECT ${uuid("place")},kind,ARRAY[${uuid("place")}],'Load '||place,'America/New_York' FROM ${places} p`,
    );
    // A school's classes hold 30; a family has one.
    const perSchool = (STUDENTS * CLASSES_EACH) / 30;
    await bulk.query(
      `INSERT INTO amp_classes(id,org_id,session_id,name,join_code)
       SELECT ${uuid("place||'-c'||c")},${uuid("place")},$1,'Class '||c,'load-'||place||'-'||c
       FROM ${places} p, LATERAL generate_series(1,CASE kind WHEN 'school' THEN ${perSchool} ELSE 1 END) c`,
      [session],
    );
    const members = `${places} p, LATERAL generate_series(1,CASE kind WHEN 'school' THEN ${STUDENTS} ELSE 1 END) m`;
    const person = "place||'-p'||m";
    await bulk.query(
      `INSERT INTO amp_learners(id,account_id,name,birth_year)
       SELECT ${uuid(person)}::text,'school:'||${uuid(person)},'Student '||m,2016 FROM ${members}`,
    );
    await bulk.query(
      `INSERT INTO amp_people(id,tenant_id,given_name,handle,learner_id,timezone)
       SELECT ${uuid(person)},${uuid("place")},'Student '||m,${person},${uuid(person)}::text,'America/New_York' FROM ${members}`,
    );
    await bulk.query(
      `INSERT INTO amp_org_roles(id,person_id,org_id,role,begin_on)
       SELECT gen_random_uuid(),${uuid(person)},${uuid("place")},'student',current_date-90 FROM ${members}`,
    );
    await bulk.query(
      `INSERT INTO amp_enrollments(id,class_id,person_id,role,begin_on)
       SELECT gen_random_uuid(),${uuid(`place||'-c'||CASE kind WHEN 'school' THEN 1+(m*${CLASSES_EACH}+e)%${perSchool} ELSE 1 END`)},${uuid(person)},'student',current_date-90
       FROM ${members}, LATERAL generate_series(1,CASE kind WHEN 'school' THEN ${CLASSES_EACH} ELSE 1 END) e`,
    );
    // A third of the families, and one class in ten, have rewards on.
    await bulk.query(
      `INSERT INTO amp_reward_class_settings(class_id,enabled)
       SELECT c.id,true FROM amp_classes c JOIN amp_orgs o ON o.id=c.org_id
       WHERE c.name LIKE 'Class %' AND (hashtext(c.id::text)&2147483647)%(CASE o.kind WHEN 'family' THEN 3 ELSE 10 END)=0
       ON CONFLICT DO NOTHING`,
    );
    const rowsFor = (learners: string, rows: number) =>
      bulk.query(
        `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id,created_at,day)
         SELECT gen_random_uuid(),l.id,CASE WHEN n%50=0 THEN -900 ELSE 60 END,CASE WHEN n%50=0 THEN 'market' ELSE 'correct' END,
           'load:'||n,'time-bank-v1',repeat('0',64),at,at::date
         FROM (${learners}) l, LATERAL (SELECT n,now()-n*interval '365 days'/${rows}-interval '1 minute' AS at FROM generate_series(1,${rows}) n) r`,
      );
    await rowsFor(
      "SELECT id FROM amp_learners WHERE name LIKE 'Student %' ORDER BY id LIMIT 1000",
      300,
    );
    const heavy = familyHeavy.map((l) => `'${l.learnerId}'`).join();
    await rowsFor(
      `SELECT id FROM amp_learners WHERE id IN (${heavy})`,
      HEAVY_ROWS,
    );
    // Their answers, a year of them.
    await bulk.query(
      `INSERT INTO amp_instances(id,learner_id,content,created_at)
       SELECT l.id||':'||n,l.id,'{}',now()-n*interval '2 hours'-interval '1 minute' FROM amp_learners l, generate_series(1,4000) n WHERE l.id IN (${heavy})`,
    );
    await bulk.query(
      `INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome,created_at,evidence_sequence)
       SELECT i.id,i.learner_id,i.id,i.id,'{"correct":true,"skillId":"add-within-20"}',i.created_at+interval '30 seconds',-row_number() OVER ()
       FROM amp_instances i WHERE i.learner_id IN (${heavy})`,
    );
    await bulk.query("SET session_replication_role=origin");
    await bulk.query(
      "VACUUM ANALYZE amp_orgs,amp_classes,amp_people,amp_org_roles,amp_enrollments,amp_learners,amp_reward_ledger,amp_attempts,amp_instances,amp_reward_class_settings,amp_scope_settings",
    );
  } finally {
    bulk.release(true);
  }
  for (const learner of [...familyOn, ...familyUnchosen, ...schoolOn])
    await db.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
       VALUES($1,$2,3600,'correct','load:seed','time-bank-v1',repeat('0',64))`,
      [randomUUID(), learner.learnerId],
    );
  console.log(`Seeded in ${elapsed()}.`);

  // ─── Measuring ───────────────────────────────────────────────────────────
  type Sample = { ms: number; queries: number };
  const timed = async (
    via: Server,
    learner: Learner,
    method: "GET" | "POST",
    path: string,
    payload?: object,
  ): Promise<Sample> => {
    const before = via.count.queries;
    const started = performance.now();
    const response = await via.app.inject({
      method,
      url: `/api/v1/learners/${learner.learnerId}${path}`,
      headers: { authorization: `Bearer ${learner.account}` },
      ...(payload ? { payload } : {}),
    });
    const ms = performance.now() - started;
    assert.equal(response.statusCode, 200, `${path}: ${response.body}`);
    return { ms, queries: via.count.queries - before };
  };
  const state = (via: Server, learner: Learner) =>
    timed(via, learner, "GET", "/practice-state");
  /** A right answer to a problem served a minute ago. */
  const answer = async (via: Server, learner: Learner) => {
    let problem = generateProblem("add-within-20", randomUUID());
    while (problem.public.response.kind !== "number")
      problem = generateProblem("add-within-20", randomUUID());
    await via.repository.transaction(learner.account, learner.learnerId, (tx) =>
      tx.saveProblem(problem),
    );
    await db.query(
      "UPDATE amp_instances SET created_at=created_at-interval '1 minute' WHERE id=$1",
      [problem.public.id],
    );
    return timed(via, learner, "POST", "/attempts", {
      problemId: problem.public.id,
      requestId: randomUUID(),
      response: problem.answer,
    });
  };
  const summary = (samples: Sample[]) => {
    const sorted = samples.map((s) => s.ms).sort((a, b) => a - b);
    const at = (share: number) =>
      sorted[Math.floor((sorted.length - 1) * share)]!;
    return {
      p50: at(0.5),
      p95: at(0.95),
      queries: samples[samples.length - 1]!.queries,
    };
  };
  const fixed = (value: number) => value.toFixed(2).padStart(7);
  const line = (what: string, unset: Sample[] | null, offered: Sample[]) => {
    const b = summary(offered);
    const a = unset && summary(unset);
    console.log(
      `${what.padEnd(46)} ${
        a ? `unset ${fixed(a.p50)} ${fixed(a.p95)} (${a.queries} q)  ` : ""
      }all ${fixed(b.p50)} ${fixed(b.p95)} (${b.queries} q)${
        a
          ? `  extra ${fixed(b.p50 - a.p50)} ${fixed(b.p95 - a.p95)} (+${b.queries - a.queries} q)`
          : ""
      }`,
    );
  };
  /** The two servers take turns, and take turns going first. */
  const compare = async (
    what: string,
    learners: Learner[],
    run: (via: Server, learner: Learner) => Promise<Sample>,
  ) => {
    for (const via of servers)
      for (let warm = 0; warm < 10; warm++)
        await run(via, learners[warm % learners.length]!);
    const unset: Sample[] = [];
    const offered: Sample[] = [];
    for (let round = 0; round < ROUNDS; round++) {
      const learner = learners[round % learners.length]!;
      const first = round % 2 === 0;
      for (const via of first ? [off, all] : [all, off])
        (via === off ? unset : offered).push(await run(via, learner));
    }
    line(what, unset, offered);
  };
  console.log("Milliseconds, p50 then p95; q: queries a request makes.");
  const groups: [string, Learner[]][] = [
    ["family, rewards off", familyOff],
    ["six classes, rewards off", schoolOff],
    ["six classes, on in one", schoolOn],
    ["family, never chosen", familyUnchosen],
    ["family on", familyOn],
    [`family on, ${HEAVY_ROWS} ledger rows`, familyHeavy],
  ];
  for (const [name, learners] of groups) {
    await compare(`practice-state: ${name}`, learners, state);
    await compare(`answer: ${name}`, learners, answer);
  }
  for (const [name, learners] of groups.slice(2)) {
    if (!starts && learners === familyUnchosen) continue;
    const opens: Sample[] = [];
    let seq = 0;
    for (let round = 0; round < ROUNDS; round++) {
      const learner = learners[round % learners.length]!;
      opens.push(
        await timed(all, learner, "POST", "/rewards/session", {
          tab: "load",
          seq: ++seq,
        }),
      );
      await timed(all, learner, "POST", "/rewards/session/end", {});
    }
    line(`market open: ${name}`, null, opens);
  }

  // ─── Plans of what rewards add ───────────────────────────────────────────
  if (process.argv.includes("--plans"))
    for (const [name, learners] of groups) {
      all.count.reads = new Map();
      await state(all, learners[0]!);
      await answer(all, learners[0]!);
      for (const [text, values] of all.count.reads) {
        const plan = (
          await db.query(`EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) ${text}`, [
            ...values,
          ])
        ).rows.map((row) => row["QUERY PLAN"] as string);
        console.log(
          `\n-- ${name}\n${text.replace(/\s+/g, " ").slice(0, 200)}\n   ${plan.join("\n   ")}`,
        );
      }
      all.count.reads = undefined;
    }
  console.log(`Done in ${elapsed()}.`);
} finally {
  for (const { app, repository } of servers) {
    await app.close();
    await repository.close();
  }
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
}
