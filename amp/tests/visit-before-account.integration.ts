import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { rowCounts as countRows } from "./helpers/row-counts.js";
import { migrate } from "../scripts/migrate.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { buildApp } from "../src/server/app.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import type { SavedProblem } from "../src/server/repository.js";
import { registerVisitRoutes } from "../src/server/visit/routes.js";
import { unseal, visitKeys, type VisitKeys } from "../src/server/visit/seal.js";
import { areaLevels, dashboardLevel } from "../src/learning/area-levels.js";
import { areaIds, strandAreas, type AreaId } from "../src/curriculum/areas.js";
import { skills } from "../src/curriculum/catalog.js";
import type { Frontier } from "../src/learning/frontier.js";

/* Answering before an account (docs/parent-signup.md): a visitor answers
   eight problems with nothing written anywhere, then keeps them by making an
   account, and their learner's level is the one the visit showed. */
const database = { skip: !process.env.AMP_TEST_DATABASE_URL };
const year = new Date().getUTCFullYear();

async function fixture(
  t: TestContext,
  options: {
    keys?: VisitKeys | null;
    limits?: { address: number; pod: number };
    aiHelp?: boolean;
  } = {},
) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  const schema = `amp_visit_${randomUUID().replaceAll("-", "")}`;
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
  const keys =
    options.keys === undefined
      ? visitKeys({}, randomBytes(32).toString("hex"))
      : options.keys;
  const app = buildApp({ repository, authenticate });
  await registerFamilyRoutes(app, { pool: db, authenticate });
  await registerVisitRoutes(app, {
    keys,
    repository,
    pool: db,
    authenticate,
    ...(options.limits ? { limits: options.limits } : {}),
    ...(options.aiHelp ? { aiHelp: true } : {}),
  });
  await app.ready();
  t.after(async () => {
    await app.close();
    await repository.close();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });
  const user = async () => {
    const id = randomUUID();
    await db.query(
      `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
       VALUES($1,'Visitor',$2,true,now(),now())`,
      [id, `${id}@visit.example`],
    );
    accounts.add(`amp|${id}`);
    return `amp|${id}`;
  };
  const as = (account: string) => ({ authorization: `Bearer ${account}` });
  const rowCounts = () => countRows(db, schema);
  return { app, db, keys: keys!, user, as, rowCounts };
}

type Visit = {
  start: string;
  nonce: string;
  entries: { problem: string; digest: string; record: string; mac: string }[];
};
const sent = (visit: Visit) => ({
  start: visit.start,
  nonce: visit.nonce,
  entries: visit.entries.map(({ digest, record, mac }) => ({
    digest,
    record,
    mac,
  })),
});

/** Answers a visit's problems as a browser would: the next problem, then an
 * answer (right on even turns, a wrong number on odd ones). */
async function answer(
  app: Awaited<ReturnType<typeof fixture>>["app"],
  keys: VisitKeys,
  visit: Visit,
  count: number,
  headers: Record<string, string> = {},
  /** Each answer's questions, as offered. */
  explain: unknown[] = [],
) {
  for (let i = 0; i < count; i++) {
    const batch = await app.inject({
      method: "POST",
      url: "/api/v1/visit/batch",
      headers,
      payload: {
        start: visit.start,
        ...(visit.nonce ? { nonce: visit.nonce } : {}),
        entries: sent(visit).entries,
      },
    });
    assert.equal(batch.statusCode, 200, batch.body);
    const served = batch.json();
    visit.nonce = served.visit.nonce;
    assert.equal(served.visit.index, visit.entries.length);
    // The browser can't read the answer: the public problem has none, and
    // the sealed one opens only with the server's key.
    assert.equal(hasKey(served.problems, "answer"), false);
    assert.equal(hasKey(served.problems, "explanation"), false);
    assert.equal(hasKey(served.problems, "workGrading"), false);
    const problem = unseal<SavedProblem>(
      keys,
      {
        nonce: visit.nonce,
        start: visit.start as never,
        index: visit.entries.length,
      },
      served.visit.problem,
    )!;
    assert.ok(problem);
    // Sealed, not merely encoded: its bytes carry no answer field.
    const bytes = Buffer.from(
      served.visit.problem.split(".")[3],
      "base64url",
    ).toString("latin1");
    assert.equal(bytes.includes('"answer"'), false);
    const response = i % 2 === 0 ? problem.answer : wrong(problem.answer);
    const attempt = await app.inject({
      method: "POST",
      url: "/api/v1/visit/attempt",
      headers,
      payload: {
        visit: sent(visit),
        problem: served.visit.problem,
        attempt: {
          problemId: served.problems[0].id,
          requestId: randomUUID(),
          response,
        },
      },
    });
    assert.equal(attempt.statusCode, 200, attempt.body);
    const answered = attempt.json();
    assert.equal(answered.answered, visit.entries.length + 1);
    assert.equal(answered.progress.skills[0].skillId, answered.outcome.skillId);
    explain.push(answered.explain);
    assert.ok(!answered.entry.record.includes("why-w"), "never in the record");
    visit.entries.push(answered.entry);
  }
  return visit;
}
const wrong = (answer: string) =>
  /^-?\d+$/.test(answer) ? String(Number(answer) + 1) : "999999";
function hasKey(value: unknown, key: string): boolean {
  if (Array.isArray(value)) return value.some((item) => hasKey(item, key));
  if (value && typeof value === "object")
    return Object.entries(value).some(
      ([name, inner]) => name === key || hasKey(inner, key),
    );
  return false;
}
const rounded = (frontier: Frontier) =>
  JSON.parse(
    JSON.stringify(
      {
        overall: frontier.overall,
        strands: frontier.strands,
      },
      (_key, value) =>
        typeof value === "number" ? Math.round(value * 1e6) / 1e6 : value,
    ),
  );

test(
  "an 8-answer visit leaves every table's row count unchanged",
  database,
  async (t) => {
    const { app, keys, rowCounts } = await fixture(t);
    const before = await rowCounts();
    const visit = await answer(
      app,
      keys,
      { start: "3-5", nonce: "", entries: [] },
      8,
    );
    const result = await app.inject({
      method: "POST",
      url: "/api/v1/visit/result",
      payload: sent(visit),
    });
    assert.equal(result.statusCode, 200, result.body);
    assert.equal(result.json().answered, 8);
    assert.equal(result.json().frontier.overall.answered, 8);
    // The result shows each answer's skill and area and whether it was
    // right (every other answer here), and the area of what comes next.
    const answers = result.json().answers as {
      skill: string;
      area: string;
      correct: boolean;
    }[];
    assert.deepEqual(
      answers.map((entry) => entry.correct),
      [true, false, true, false, true, false, true, false],
    );
    for (const entry of answers) {
      assert.ok(entry.skill, "each answer names its skill");
      assert.ok(areaIds.includes(entry.area as AreaId), entry.area);
    }
    if (result.json().upNext)
      assert.ok(areaIds.includes(result.json().upNextArea));
    assert.deepEqual(await rowCounts(), before);
  },
);

test(
  "where a new account has AI help, each answer names what it could ask",
  database,
  async (t) => {
    for (const aiHelp of [true, false]) {
      const { app, keys } = await fixture(t, { aiHelp });
      const offered: unknown[] = [];
      const visit = { start: "3-5", nonce: "", entries: [] };
      await answer(app, keys, visit, 2, {}, offered);
      assert.deepEqual(
        offered,
        aiHelp
          ? [
              ["why-works", "smaller-steps"],
              ["why-wrong", "smaller-steps"],
            ]
          : [undefined, undefined],
      );
    }
  },
);

test(
  "after keep, the level equals the visit's result exactly",
  database,
  async (t) => {
    const { app, db, keys, user, as } = await fixture(t);
    const visit = await answer(
      app,
      keys,
      { start: "6-8", nonce: "", entries: [] },
      8,
    );
    const result = (
      await app.inject({
        method: "POST",
        url: "/api/v1/visit/result",
        payload: sent(visit),
      })
    ).json();
    // A child whose birth year alone would start them elsewhere: the
    // visit's start holds.
    const account = await user();
    const keepPayload = {
      who: { as: "parent", birthYear: year - 9 },
      visit: {
        start: visit.start,
        nonce: visit.nonce,
        entries: visit.entries.map(({ problem, record, mac }) => ({
          problem,
          record,
          mac,
        })),
      },
    };
    const keep = await app.inject({
      method: "POST",
      url: "/api/v1/start/keep",
      headers: as(account),
      payload: keepPayload,
    });
    assert.equal(keep.statusCode, 200, keep.body);
    const { learnerId, answered } = keep.json();
    assert.equal(answered, 8);
    const frontier = await app.inject({
      url: `/api/v1/learners/${learnerId}/frontier`,
      headers: as(account),
    });
    assert.equal(frontier.statusCode, 200, frontier.body);
    assert.deepEqual(rounded(frontier.json()), rounded(result.frontier));
    // The result's screen reads the same levels by area, to the digit.
    const shown = (f: Frontier) => ({
      overall: dashboardLevel(f.overall),
      areas: areaLevels(f.strands, (strand) => strandAreas[strand]),
    });
    assert.deepEqual(
      JSON.parse(JSON.stringify(shown(frontier.json()))),
      JSON.parse(JSON.stringify(shown(result.frontier))),
    );
    // The eight answers are the learner's, in order, and eight of the free
    // problems are used.
    const row = (
      await db.query(
        "SELECT free_online_used,visit_start,birth_year,name_pending FROM amp_learners WHERE id=$1",
        [learnerId],
      )
    ).rows[0];
    assert.deepEqual(
      {
        used: row.free_online_used,
        start: row.visit_start,
        birthYear: row.birth_year,
      },
      { used: 8, start: "6-8", birthYear: year - 9 },
    );
    const attempts = (
      await db.query(
        "SELECT outcome FROM amp_attempts WHERE learner_id=$1 ORDER BY evidence_sequence",
        [learnerId],
      )
    ).rows.map((r) => r.outcome.requestId);
    assert.deepEqual(
      attempts,
      visit.entries.map((entry) => JSON.parse(entry.record).requestId),
    );
    // A retry finds the learner it made; nothing is added twice.
    const again = await app.inject({
      method: "POST",
      url: "/api/v1/start/keep",
      headers: as(account),
      payload: keepPayload,
    });
    assert.equal(again.statusCode, 200, again.body);
    assert.equal(again.json().learnerId, learnerId);
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::int AS n FROM amp_attempts WHERE learner_id=$1",
          [learnerId],
        )
      ).rows[0].n,
      8,
    );
    // Another account can't keep the same visit.
    const other = await user();
    const stolen = await app.inject({
      method: "POST",
      url: "/api/v1/start/keep",
      headers: as(other),
      payload: keepPayload,
    });
    assert.equal(stolen.statusCode, 409, stolen.body);
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::int AS n FROM amp_learners WHERE account_id=$1",
          [other],
        )
      ).rows[0].n,
      0,
    );
  },
);

test(
  "the problem the result names is the first one the kept learner is served",
  database,
  async (t) => {
    const { app, db, keys, user, as } = await fixture(t);
    const post = (url: string, payload: object, headers = {}) =>
      app.inject({ method: "POST", url: `/api/v1${url}`, headers, payload });
    // Planning draws at random, so agreeing once would prove little.
    for (const [start, who] of [
      ["3-5", { as: "parent", birthYear: year - 9 }],
      ["6-8", { as: "parent", birthYear: year - 9 }],
      ["not-sure", { as: "parent", birthYear: year - 12 }],
      [
        "algebra-1",
        { as: "myself", timezone: "America/New_York", birthYear: year - 30 },
      ],
    ] as const) {
      const visit = await answer(
        app,
        keys,
        { start, nonce: "", entries: [] },
        8,
      );
      const capabilities = {
        responseCapabilities: ["multi-select-v1"],
        figureCapabilities: [],
      };
      const first = await post("/visit/result", {
        ...sent(visit),
        ...capabilities,
      });
      assert.equal(first.statusCode, 200, first.body);
      const { next, upNext } = first.json();
      assert.ok(next, "the result carries its next problem");
      assert.equal(first.body.includes('"answer"'), false);
      // Read again (a reload), it names the same.
      const again = await post("/visit/result", { ...sent(visit), next });
      assert.equal(again.json().upNext, upNext);
      assert.equal(again.json().next, next);
      // It can't be answered in the visit: that needs an account.
      const problem = unseal<SavedProblem>(
        keys,
        { nonce: visit.nonce, start, index: 8 },
        next,
      )!;
      const ninth = await post("/visit/attempt", {
        visit: sent(visit),
        problem: next,
        attempt: {
          problemId: problem.public.id,
          requestId: randomUUID(),
          response: problem.answer,
        },
      });
      assert.equal(ninth.statusCode, 409, ninth.body);
      const account = await user();
      const keep = await post(
        "/start/keep",
        {
          who,
          visit: {
            start,
            nonce: visit.nonce,
            entries: visit.entries.map(({ problem, record, mac }) => ({
              problem,
              record,
              mac,
            })),
            next,
          },
        },
        as(account),
      );
      assert.equal(keep.statusCode, 200, keep.body);
      assert.equal(keep.json().next, problem.public.id);
      const { learnerId } = keep.json();
      const served = await post(
        `/learners/${learnerId}/batches`,
        { count: 1, resumeProblemId: keep.json().next, ...capabilities },
        as(account),
      );
      assert.equal(served.statusCode, 200, served.body);
      assert.equal(served.json().problems[0].id, problem.public.id);
      assert.equal(
        skills.find((s) => s.id === served.json().problems[0].skillId)?.title,
        upNext,
      );
      // Waiting, not answered: the free problems used are the eight.
      const used = await db.query(
        "SELECT free_online_used FROM amp_learners WHERE id=$1",
        [learnerId],
      );
      assert.equal(used.rows[0].free_online_used, 8);
    }
  },
);

test(
  "keeping as oneself makes the account's own learner, and an account with learners keeps none",
  database,
  async (t) => {
    const { app, db, keys, user, as } = await fixture(t);
    const visit = await answer(
      app,
      keys,
      { start: "algebra-1", nonce: "", entries: [] },
      3,
    );
    const payload = {
      who: {
        as: "myself",
        timezone: "America/New_York",
        birthYear: year - 30,
      },
      visit: {
        start: visit.start,
        nonce: visit.nonce,
        entries: visit.entries.map(({ problem, record, mac }) => ({
          problem,
          record,
          mac,
        })),
      },
    };
    const account = await user();
    const kept = await app.inject({
      method: "POST",
      url: "/api/v1/start/keep",
      headers: as(account),
      payload,
    });
    assert.equal(kept.statusCode, 200, kept.body);
    assert.equal(kept.json().home, "me");
    const learner = (
      await db.query(
        "SELECT adult,free_online_used FROM amp_learners WHERE id=$1",
        [kept.json().learnerId],
      )
    ).rows[0];
    assert.deepEqual(learner, { adult: true, free_online_used: 3 });
    // An account that already has a learner keeps nothing from a visit.
    const second = await answer(
      app,
      keys,
      { start: "3-5", nonce: "", entries: [] },
      1,
    );
    const refused = await app.inject({
      method: "POST",
      url: "/api/v1/start/keep",
      headers: as(account),
      payload: {
        ...payload,
        visit: {
          start: second.start,
          nonce: second.nonce,
          entries: second.entries.map(({ problem, record, mac }) => ({
            problem,
            record,
            mac,
          })),
        },
      },
    });
    assert.equal(refused.statusCode, 409, refused.body);
  },
);

test(
  "a visit's answers can't be changed, reordered, moved or extended",
  database,
  async (t) => {
    const { app, keys } = await fixture(t);
    const visit = await answer(
      app,
      keys,
      { start: "k-2", nonce: "", entries: [] },
      3,
    );
    const result = (body: object) =>
      app.inject({
        method: "POST",
        url: "/api/v1/visit/result",
        payload: body,
      });
    // Changed: a wrong answer made right.
    const changed = sent(visit);
    const record = JSON.parse(changed.entries[1]!.record);
    changed.entries[1]!.record = JSON.stringify({ ...record, correct: true });
    assert.equal((await result(changed)).statusCode, 400);
    // Reordered.
    const reordered = sent(visit);
    reordered.entries.reverse();
    assert.equal((await result(reordered)).statusCode, 400);
    // Moved to another visit, or another start.
    const other = await answer(
      app,
      keys,
      { start: "k-2", nonce: "", entries: [] },
      1,
    );
    assert.equal(
      (await result({ ...sent(visit), nonce: other.nonce })).statusCode,
      400,
    );
    assert.equal(
      (await result({ ...sent(visit), start: "3-5" })).statusCode,
      400,
    );
    // Spliced: another visit's entry in this one.
    const spliced = sent(visit);
    spliced.entries[2] = sent(other).entries[0]!;
    assert.equal((await result(spliced)).statusCode, 400);
    // Answered twice: the same sealed problem at a later place.
    const batch = (
      await app.inject({
        method: "POST",
        url: "/api/v1/visit/batch",
        payload: sent(visit),
      })
    ).json();
    const late = await app.inject({
      method: "POST",
      url: "/api/v1/visit/attempt",
      payload: {
        visit: sent(other),
        problem: batch.visit.problem,
        attempt: {
          problemId: batch.problems[0].id,
          requestId: randomUUID(),
          response: "1",
        },
      },
    });
    assert.equal(late.statusCode, 400, late.body);
    // Past its days.
    const old = Math.floor((Date.now() - 15 * 86_400_000) / 1000).toString(36);
    assert.equal(
      (
        await result({
          ...sent(visit),
          nonce: `${visit.nonce.split(".")[0]}.${old}`,
        })
      ).statusCode,
      410,
    );
    // Eight answers are the most: the ninth problem is the result.
    const full = await answer(app, keys, visit, 5);
    const ninth = await app.inject({
      method: "POST",
      url: "/api/v1/visit/batch",
      payload: sent(full),
    });
    assert.equal(ninth.statusCode, 409, ninth.body);
    assert.equal(ninth.json().error, "visit_complete");
  },
);

test(
  "visit limits bind by address, whatever credential a request presents",
  database,
  async (t) => {
    const { app } = await fixture(t, { limits: { address: 3, pod: 100 } });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++)
      codes.push(
        (
          await app.inject({
            method: "POST",
            url: "/api/v1/visit/batch",
            headers: { authorization: `Bearer made-up-${i}` },
            payload: { start: "3-5" },
          })
        ).statusCode,
      );
    assert.deepEqual(codes, [200, 200, 200, 429, 429]);
    const refused = await app.inject({
      method: "POST",
      url: "/api/v1/visit/batch",
      payload: { start: "3-5" },
    });
    assert.deepEqual(refused.json(), { error: "visit_busy" });
  },
);

test(
  "with no secret, visits are unavailable and nothing else changes",
  database,
  async (t) => {
    const { app } = await fixture(t, { keys: null });
    const status = await app.inject({ url: "/api/v1/visit" });
    assert.equal(status.statusCode, 503);
    assert.deepEqual(status.json(), { error: "visit_unavailable" });
    const batch = await app.inject({
      method: "POST",
      url: "/api/v1/visit/batch",
      payload: { start: "3-5" },
    });
    assert.equal(batch.statusCode, 503);
    const health = await app.inject({ url: "/api/v1/health" });
    assert.equal(health.statusCode, 200);
  },
);
