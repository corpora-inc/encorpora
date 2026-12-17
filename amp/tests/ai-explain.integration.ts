import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import type { AiClient, AiRequest, AiResult } from "../src/ai/client.js";
import { readAnswer } from "../src/web/lib/event-stream.js";
import type { ExplainReply } from "../src/ai/explain/request.js";
import {
  EXPLAIN_TAPS_A_DAY,
  explainService,
} from "../src/ai/explain/service.js";
import { noUsage } from "../src/ai/models.js";
import { generateProblem } from "../src/math/engine.js";
import { purgeAiReplies } from "../src/privacy/retention.js";
import { buildApp } from "../src/server/app.js";
import { PostgresRepository } from "../src/server/repository.js";

/* Explain over the real API and database, with a model that says what each
   test tells it to (docs/ai-help.md). */
const skip = !process.env.AMP_TEST_DATABASE_URL;
const good: ExplainReply = {
  text: "Both groups were in the box, so join them: $5+13=18$.",
  next: ["Why not subtract?", "What does the 13 mean?"],
};

async function fixture(
  t: test.TestContext,
  audience: "internal" | "all" = "all",
) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  assertTestDatabaseTarget(url);
  const schema = `amp_explain_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  await admin.query(`CREATE SCHEMA ${schema}`);
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  await migrate(scoped.href);
  const repository = new PostgresRepository(scoped.href, { development: true });
  const db = repository.pool;
  const asked: AiRequest<unknown>[] = [];
  const model = { say: good as ExplainReply | null };
  const client: AiClient = {
    async ask<T>(request: AiRequest<T>): Promise<AiResult<T>> {
      asked.push(request as AiRequest<unknown>);
      const json = JSON.stringify(model.say);
      for (let end = 8; model.say && end < json.length; end += 8)
        request.onText?.(json.slice(0, end));
      const spent = { costMicros: 500, usage: noUsage, ms: 10 };
      return model.say
        ? { ...spent, ok: true, value: model.say as T }
        : { ...spent, ok: false, reason: "unavailable" };
    },
  };
  const app = buildApp({
    repository,
    development: true,
    // The account is whoever the header says.
    authenticate: async (request) => String(request.headers["x-account"]),
    explain: explainService({
      pool: db,
      repository,
      client,
      config: {
        audience,
        dailyBudgetMicros: 1_000_000,
        models: { explain: "claude-haiku-5-5", insights: "claude-sonnet-5-5" },
      },
    }),
  });
  await app.ready();
  t.after(async () => {
    await app.close();
    await repository.close();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });
  const account = `amp|${randomUUID()}`;
  const learner = randomUUID();
  await db.query(
    "INSERT INTO amp_learners(id,account_id,name,birth_year) VALUES($1,$2,'Zebulon',2017)",
    [learner, account],
  );
  const post = async (
    path: string,
    payload: object,
    as = account,
    who = learner,
  ) => {
    const response = await app.inject({
      method: "POST",
      url: `/api/v1/learners/${who}/${path}`,
      headers: { "x-account": as },
      payload,
    });
    return {
      status: response.statusCode,
      body: response.body ? response.json() : null,
    };
  };
  /** A problem of the learner's: 5 were taken out, 13 stayed. */
  const problem = async (owner = learner) => {
    const made = generateProblem("missing-start-story", "check-1");
    const id = randomUUID();
    await db.query(
      "INSERT INTO amp_instances(id,learner_id,content) VALUES($1,$2,$3)",
      [id, owner, { ...made, public: { ...made.public, id } }],
    );
    return id;
  };
  const answer = (problemId: string, response = "8") =>
    post("attempts", { problemId, requestId: randomUUID(), response });
  return { db, app, asked, model, account, learner, post, problem, answer };
}

test(
  "an answer offers its questions; a tap answers with nothing about the learner",
  { skip },
  async (t) => {
    const f = await fixture(t);
    const id = await f.problem();
    const ask = { problemId: id, ask: { question: "why-wrong" } };
    assert.equal(
      (await f.post("explain", ask)).status,
      409,
      "not before an answer",
    );

    const answered = await f.answer(id);
    assert.equal(answered.status, 200, JSON.stringify(answered.body));
    assert.deepEqual(answered.body.explain, ["why-wrong", "smaller-steps"]);
    const stored = await f.db.query("SELECT outcome FROM amp_attempts");
    assert.ok(
      !("explain" in stored.rows[0].outcome),
      "never stored with the attempt",
    );

    const first = await f.post("explain", ask);
    assert.equal(first.status, 200);
    assert.deepEqual(first.body.reply.next, good.next);
    const sent = JSON.stringify(f.asked[0]);
    for (const secret of ["Zebulon", "2017", f.learner, f.account, id])
      assert.ok(!sent.includes(secret), secret);

    // The same tap again costs nothing.
    const again = await f.post("explain", ask);
    assert.deepEqual(again.body, first.body);
    assert.equal(f.asked.length, 1);

    // A follow-up is a number; the server knows its words.
    f.model.say = { text: "Nothing was taken from the 13.", next: [] };
    const second = await f.post("explain", {
      problemId: id,
      ask: { replyId: first.body.reply.id, next: 0 },
    });
    assert.equal(second.body.reply.text, f.model.say.text);
    assert.equal(
      f.asked[1]!.messages.at(-1)!.content,
      "Question: Why not subtract?",
    );
    assert.equal(f.asked[1]!.messages.length, 3);

    // What is kept names nobody, and the day's help has all three.
    const kept = JSON.stringify(
      (await f.db.query("SELECT * FROM amp_ai_replies")).rows,
    );
    for (const secret of ["Zebulon", f.learner, f.account, id])
      assert.ok(!kept.includes(secret), secret);
    const { rows } = await f.db.query(
      "SELECT opened FROM amp_help_days WHERE learner_id=$1 AND kind='ai'",
      [f.learner],
    );
    assert.deepEqual(rows, [{ opened: 3 }]);
    const { rows: attempts } = await f.db.query(
      "SELECT outcome->>'assisted' AS assisted FROM amp_attempts",
    );
    assert.deepEqual(attempts, [{ assisted: "false" }]);
  },
);

test(
  "a client that asks for events sees the reply as it is written",
  { skip },
  async (t) => {
    const f = await fixture(t);
    const id = await f.problem();
    await f.answer(id);
    const ask = (headers: object = {}) =>
      f.app.inject({
        method: "POST",
        url: `/api/v1/learners/${f.learner}/explain`,
        headers: {
          "x-account": f.account,
          accept: "text/event-stream",
          ...headers,
        },
        payload: { problemId: id, ask: { question: "why-wrong" } },
      });
    const events = async (response: Awaited<ReturnType<typeof ask>>) => {
      const parts: { text: string }[] = [];
      const answer = (await readAnswer(
        new Response(response.body, {
          headers: { "content-type": String(response.headers["content-type"]) },
        }),
        (part) => parts.push(part),
      )) as { reply: { text: string } | null };
      return { parts, answer };
    };
    // An error before the first word is an ordinary one.
    assert.equal((await ask({ "x-account": "amp|stranger" })).statusCode, 404);
    const written = await events(await ask());
    assert.ok(written.parts.length > 3);
    for (const { text } of written.parts) assert.ok(good.text.startsWith(text));
    assert.equal(written.answer.reply?.text, good.text);
    // A kept reply is whole at once.
    const kept = await ask();
    assert.match(String(kept.headers["content-type"]), /json/);
    assert.deepEqual(kept.json(), written.answer);
  },
);

test(
  "text, another problem's follow-up and another family's learner are refused",
  { skip },
  async (t) => {
    const f = await fixture(t);
    const [one, two] = [await f.problem(), await f.problem()];
    await f.answer(one);
    await f.answer(two, "18");
    const first = await f.post("explain", {
      problemId: one,
      ask: { question: "why-wrong" },
    });
    const replyId = first.body.reply.id;
    for (const ask of [
      { question: "hello" },
      { text: "hello" },
      { question: "why-wrong", text: "hi" },
      { replyId, next: 3 },
    ])
      assert.equal(
        (await f.post("explain", { problemId: one, ask })).status,
        400,
        JSON.stringify(ask),
      );
    // The same wording with another answer is another problem's reply.
    assert.equal(
      (await f.post("explain", { problemId: two, ask: { replyId, next: 0 } }))
        .status,
      404,
    );
    assert.equal(
      (
        await f.post("explain", {
          problemId: one,
          ask: { replyId: randomUUID(), next: 0 },
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await f.post(
          "explain",
          { problemId: one, ask: { question: "why-wrong" } },
          "amp|other",
        )
      ).status,
      404,
    );
    assert.equal(f.asked.length, 1);
  },
);

test(
  "a failed reply shows the steps and gives the tap back",
  { skip },
  async (t) => {
    const f = await fixture(t);
    const id = await f.problem();
    await f.answer(id);
    const ask = { problemId: id, ask: { question: "why-wrong" } };
    f.model.say = null;
    assert.deepEqual((await f.post("explain", ask)).body, { reply: null });
    const { rows } = await f.db.query(
      "SELECT calls,cost_micros::int AS cost FROM amp_ai_usage",
    );
    assert.equal(rows[0].calls, 0);
    f.model.say = good;
    assert.equal((await f.post("explain", ask)).body.reply.text, good.text);
  },
);

test("it is offered only where it will work", { skip }, async (t) => {
  const f = await fixture(t);
  const offered = async (response = "8") =>
    (await f.answer(await f.problem(), response)).body.explain;
  assert.deepEqual(await offered("18"), ["why-works", "smaller-steps"]);

  const skipped = await f.post("skips", { problemId: await f.problem() });
  assert.deepEqual(skipped.body.explain, ["why-works", "smaller-steps"]);

  // A grown-up's switch, and only a grown-up's.
  const state = await f.app.inject({
    url: `/api/v1/learners/${f.learner}/practice-state`,
    headers: { "x-account": f.account },
  });
  assert.equal(state.json().aiHelp, true);
  const turn = (allowed: boolean, revision: number) =>
    f.post("practice-state", {
      requestId: randomUUID(),
      revision,
      kind: "allowAiHelp",
      allowed,
    });
  const off = await turn(false, state.json().revision);
  assert.equal(off.status, 200, JSON.stringify(off.body));
  assert.equal(off.body.aiHelp, false);
  const id = await f.problem();
  assert.equal((await f.answer(id)).body.explain, undefined);
  assert.deepEqual(
    (await f.post("explain", { problemId: id, ask: { question: "why-wrong" } }))
      .body,
    { reply: null },
  );
  await turn(true, off.body.revision);

  // The day's taps, then the day's budget.
  await f.db.query(
    "INSERT INTO amp_ai_usage(day,surface,owner,calls) VALUES((now() AT TIME ZONE 'UTC')::date,'explain',$1,$2)",
    [f.learner, EXPLAIN_TAPS_A_DAY],
  );
  assert.equal(await offered(), undefined);
  await f.db.query("UPDATE amp_ai_usage SET calls=0,cost_micros=1000000");
  assert.equal(await offered(), undefined);
  assert.equal(f.asked.length, 0);
});

test(
  "while the audience is internal, only internal accounts have it",
  { skip },
  async (t) => {
    const f = await fixture(t, "internal");
    assert.equal((await f.answer(await f.problem())).body.explain, undefined);
    const user = f.account.slice(4);
    await f.db.query(
      `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,'Fixture',$2,true,now(),now())`,
      [user, `${user}@example.test`],
    );
    await f.db.query(
      "INSERT INTO amp_account_classifications(user_id,category,note) VALUES($1,'internal','fixture')",
      [user],
    );
    assert.ok((await f.answer(await f.problem())).body.explain);
  },
);

test(
  "a reported reply is not shown again, and replies go after 90 days",
  { skip },
  async (t) => {
    const f = await fixture(t);
    const id = await f.problem();
    await f.answer(id);
    const ask = { problemId: id, ask: { question: "why-wrong" } };
    const first = (await f.post("explain", ask)).body.reply.id;
    assert.equal(
      (await f.post("explain-reports", { replyId: first, reason: "because" }))
        .status,
      400,
    );
    assert.equal(
      (await f.post("explain-reports", { replyId: first, reason: "wrong" }))
        .status,
      200,
    );
    // Nor is it built on: its follow-up shows the steps, with no call made.
    const calls = f.asked.length;
    const next = { problemId: id, ask: { replyId: first, next: 0 } };
    assert.equal((await f.post("explain", next)).body.reply, null);
    assert.equal(f.asked.length, calls);
    const second = (await f.post("explain", ask)).body.reply.id;
    assert.notEqual(second, first);
    // A reply already written is an explanation opened, as a new one is.
    const opened = async () =>
      (
        await f.db.query<{ opened: number }>(
          "SELECT sum(opened)::int AS opened FROM amp_help_days WHERE kind='ai'",
        )
      ).rows[0]!.opened;
    const before = await opened();
    assert.equal((await f.post("explain", ask)).body.reply.id, second);
    assert.equal(await opened(), before + 1);
    await f.db.query("UPDATE amp_ai_replies SET day=day-90 WHERE id=$1", [
      first,
    ]);
    assert.deepEqual(await purgeAiReplies(f.db), { expiredAiReplies: 1 });
  },
);
