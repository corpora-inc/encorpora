import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import type { AiClient, AiRequest, AiResult } from "../src/ai/client.js";
import {
  FAMILY_QUESTIONS_A_DAY,
  FREE_QUESTIONS,
  type InsightAsk,
  type InsightReply,
} from "../src/ai/insights/contracts.js";
import { familyRecords } from "../src/ai/insights/family.js";
import { insightService } from "../src/ai/insights/service.js";
import { noUsage } from "../src/ai/models.js";
import { listFamilies } from "../src/family/projection.js";

/* Insights over a real database, with a model that says what each test tells
   it to (docs/ai-help.md). */
const skip = !process.env.AMP_TEST_DATABASE_URL;
const good: InsightReply = {
  records: "Student 1 did {f10002} this week.",
  suggestion: "Practice together on Student 1's next visit.",
  actions: ["a1", "a77"],
  next: ["What should Student 1 work on?"],
};
async function fixture(
  t: test.TestContext,
  audience: "internal" | "all" = "all",
) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  assertTestDatabaseTarget(url);
  const schema = `amp_insights_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  await admin.query(`CREATE SCHEMA ${schema}`);
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  await migrate(scoped.href);
  const db = new Pool({ connectionString: scoped.href });
  t.after(async () => {
    await db.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });
  const asked: AiRequest<unknown>[] = [];
  const model = { say: good as InsightReply | null };
  const client: AiClient = {
    async ask<T>(request: AiRequest<T>): Promise<AiResult<T>> {
      asked.push(request as AiRequest<unknown>);
      const spent = { costMicros: 20_000, usage: noUsage, ms: 10 };
      return model.say
        ? { ...spent, ok: true, value: model.say as T }
        : { ...spent, ok: false, reason: "refused" };
    },
  };
  const service = insightService({
    pool: db,
    client,
    config: {
      audience,
      dailyBudgetMicros: 50_000_000,
      models: { explain: "claude-haiku-5-5", insights: "claude-sonnet-5-5" },
    },
  });
  const account = `amp|${randomUUID()}`;
  const learner = randomUUID();
  await db.query(
    "INSERT INTO amp_learners(id,account_id,name,birth_year) VALUES($1,$2,'Zebulon',2017)",
    [learner, account],
  );
  const family = (await listFamilies(db, account)).families[0]!.familyId;
  const ask = (
    question: InsightAsk["question"],
    earlier: InsightAsk["earlier"] = [],
  ) => service.ask(account, family, { question, earlier });
  return { db, service, asked, model, account, learner, family, ask };
}

test(
  "an answer has the child's name; what left AMP does not",
  { skip },
  async (t) => {
    const f = await fixture(t);
    const answer = await f.ask("How is zebulon doing?");
    assert.equal(answer.records, "Zebulon did 0 problems this week.");
    assert.deepEqual(answer.actions, [
      {
        label: "Zebulon’s progress",
        to: { kind: "child", learner: f.learner },
      },
    ]);
    assert.deepEqual(answer.next, ["What should Zebulon work on?"]);
    assert.deepEqual(answer.reply, good);
    await f.ask("And Zebulon's fractions?", [
      {
        question: "How is Zebulon?",
        reply: { ...good, next: ["Is Zebulon ok?"] },
        people: answer.people,
      },
    ]);
    const sent = JSON.stringify(f.asked);
    assert.equal(f.asked[1]!.messages.length, 3);
    for (const secret of ["ebulon", f.learner, f.account, "2017"])
      assert.ok(!sent.includes(secret), secret);
    // Nothing asked or answered is kept.
    const { rows } = await f.db.query("SELECT calls,surface FROM amp_ai_usage");
    assert.deepEqual(rows, [{ calls: 2, surface: "family" }]);
  },
);

test(
  "a child renamed since the page opened: the old name never reaches the model",
  { skip },
  async (t) => {
    const f = await fixture(t);
    await f.db.query(
      `INSERT INTO amp_grants(id,learner_id,channel,external_order_id,status,starts_at,ends_at)
       VALUES($1,$2,'pilot',$1,'active',now()-interval '1 day',now()+interval '1 year')`,
      [randomUUID(), f.learner],
    );
    // Asked while the child was Zebulon; the tab keeps the conversation.
    const first = await f.ask("How is Zebulon doing?");
    assert.equal(first.asked, "How is Student 1 doing?");
    await f.db.query("UPDATE amp_learners SET name='Blue' WHERE id=$1", [
      f.learner,
    ]);
    const learner = f.learner;
    const turn = {
      question: first.asked!,
      reply: first.reply!,
      people: first.people,
    };
    for (const [question, words] of [
      [{ ready: "next", learner }, "What should Student 1 work on next?"],
      [
        { ready: "help", learner, skill: "fraction-addition" },
        "How can I help Student 1 with ",
      ],
      [{ follow: 0 }, "What should Student 1 work on?"],
    ] as const) {
      const answer = await f.ask(question, [turn]);
      assert.ok(answer.asked!.startsWith(words), answer.asked!);
      assert.equal(answer.records, "Blue did 0 problems this week.");
    }
    const sent = JSON.stringify(f.asked);
    for (const secret of ["ebulon", "Blue", f.learner])
      assert.ok(!sent.includes(secret), secret);
  },
);

test(
  "a ready question about a child who isn't this family's is refused, unasked",
  { skip },
  async (t) => {
    const f = await fixture(t);
    await assert.rejects(f.ask({ ready: "how", learner: randomUUID() }), {
      statusCode: 404,
    });
    await assert.rejects(
      f.ask({ ready: "help", learner: f.learner, skill: "Zebulon" }),
      { statusCode: 404 },
    );
    assert.equal(f.asked.length, 0);
    // A follow-up to an answer that no longer holds asks nothing.
    const lost = await f.ask({ follow: 0 }, [
      { question: "How?", reply: good, people: "9:gone" },
    ]);
    assert.equal(lost.reply, null);
    assert.equal(f.asked.length, 0);
  },
);

test("three questions free, twenty a day with a plan", { skip }, async (t) => {
  const f = await fixture(t);
  for (let left = FREE_QUESTIONS - 1; left >= 0; left--) {
    const answer = await f.ask("How is the week?");
    assert.equal(answer.left, left);
    assert.ok(answer.reply);
    assert.equal(answer.none, left ? null : "free");
    if (!left)
      assert.deepEqual(answer.next, [], "no question that can't be asked");
  }
  const over = await f.ask("One more?");
  assert.equal(over.reply, null);
  assert.equal(over.records, "Zebulon: no practice yet this week.");
  assert.equal(f.asked.length, FREE_QUESTIONS);
  await f.db.query(
    `INSERT INTO amp_grants(id,learner_id,channel,external_order_id,status,starts_at,ends_at)
     VALUES($1,$2,'pilot',$1,'active',now()-interval '1 day',now()+interval '1 year')`,
    [randomUUID(), f.learner],
  );
  assert.deepEqual(await f.service.status(f.account, f.family), {
    left: FAMILY_QUESTIONS_A_DAY - FREE_QUESTIONS,
    none: null,
  });
});

test(
  "with no AI answer it shows the records and gives the question back",
  { skip },
  async (t) => {
    const f = await fixture(t);
    f.model.say = null;
    const answer = await f.ask("How is the week?");
    assert.equal(answer.reply, null);
    assert.equal(answer.records, "Zebulon: no practice yet this week.");
    const { rows } = await f.db.query("SELECT calls,unshown FROM amp_ai_usage");
    assert.deepEqual(rows, [{ calls: 0, unshown: 1 }]);
  },
);

test(
  "only the family's own parents, and only where it is on",
  { skip },
  async (t) => {
    const f = await fixture(t);
    await assert.rejects(
      f.service.ask("amp|stranger", f.family, {
        question: "How?",
        earlier: [],
      }),
      { statusCode: 404 },
    );
    assert.equal(await f.service.available(`school:${randomUUID()}`), false);
    const closed = await fixture(t, "internal");
    assert.equal(await closed.service.available(closed.account), false);
    await assert.rejects(closed.ask("How?"), { statusCode: 404 });
    assert.equal(closed.asked.length, 0);
  },
);

test(
  "a child removed between questions takes that turn with them",
  { skip },
  async (t) => {
    const f = await fixture(t);
    const second = randomUUID();
    await f.db.query(
      "INSERT INTO amp_learners(id,account_id,name,birth_year,created_at) VALUES($1,$2,'Ottoline',2016,now()+interval '1 second')",
      [second, f.account],
    );
    const first = await f.ask("How is the week?");
    const turn = {
      question: "How is the week?",
      reply: good,
      people: first.people,
    };
    // A child added comes last: the numbers hold.
    await f.db.query(
      "INSERT INTO amp_learners(id,account_id,name,birth_year,created_at) VALUES($1,$2,'Third',2015,now()+interval '2 seconds')",
      [randomUUID(), f.account],
    );
    await f.ask("And now?", [turn]);
    assert.equal(f.asked.at(-1)!.messages.length, 3);
    // Without the first child, "Student 1" is someone else.
    await f.db.query("UPDATE amp_learners SET deleted_at=now() WHERE id=$1", [
      f.learner,
    ]);
    await f.ask("And now?", [turn]);
    assert.equal(f.asked.at(-1)!.messages.length, 1);
  },
);

test(
  "when the day's budget is spent, nothing offers a question",
  { skip },
  async (t) => {
    const f = await fixture(t);
    await f.db.query(
      "INSERT INTO amp_ai_usage(day,surface,owner,calls,cost_micros) VALUES((now() AT TIME ZONE 'UTC')::date,'family','amp|other',1,50000000)",
    );
    assert.deepEqual(await f.service.status(f.account, f.family), {
      left: 0,
      none: "paused",
    });
    const answer = await f.ask("How is the week?");
    assert.equal(answer.none, "paused");
    assert.equal(f.asked.length, 0);
  },
);

test(
  "questions that only cost money end the day as today's, not as the free ones",
  { skip },
  async (t) => {
    const f = await fixture(t);
    f.model.say = null;
    for (let i = 0; i < FAMILY_QUESTIONS_A_DAY; i++) await f.ask("How?");
    assert.deepEqual(await f.service.status(f.account, f.family), {
      left: 0,
      none: "today",
    });
  },
);

test("no level change is given across a reset", { skip }, async (t) => {
  const f = await fixture(t);
  const day = async (ago: number, level: number) =>
    f.db.query(
      `INSERT INTO amp_level_days(learner_id,day,policy_version,frontier)
       VALUES($1,(now()-make_interval(days=>$2))::date,'fixture',$3)`,
      [
        f.learner,
        ago,
        JSON.stringify({
          overall: { level, low: level, high: level, answered: 50 },
          strands: {},
        }),
      ],
    );
  await day(40, 5);
  const before = async () =>
    (await familyRecords(f.db, f.account, f.family)).children[0]!.before;
  assert.equal((await before())?.level, 5);
  await f.db.query(
    `INSERT INTO amp_practice_changes(learner_id,request_id,change,result,created_at) VALUES($1,gen_random_uuid(),'{"kind":"reset"}','{}',now()-interval '10 days')`,
    [f.learner],
  );
  assert.equal(await before(), null);
});

test(
  "help is what was opened before answering; paper is counted as paper",
  { skip },
  async (t) => {
    const f = await fixture(t);
    const answer = async (outcome: object, daysAgo = 0) => {
      const id = randomUUID();
      const { rows } = await f.db.query<{ at: string }>(
        "SELECT (now()-make_interval(days=>$1))::timestamptz AS at",
        [daysAgo],
      );
      const at = new Date(rows[0]!.at).toISOString();
      await f.db.query(
        "INSERT INTO amp_instances(id,learner_id,content) VALUES($1,$2,$3)",
        [id, f.learner, { public: { skillId: "fraction-addition" } }],
      );
      await f.db.query(
        `INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome,created_at)
         VALUES($1,$2,$1,$1,$3,$4)`,
        [
          id,
          f.learner,
          {
            id,
            problemId: id,
            skillId: "fraction-addition",
            createdAt: at,
            assisted: false,
            correct: true,
            ...outcome,
          },
          at,
        ],
      );
    };
    const paper = { evidenceSource: "paper", evidenceWeight: 0.5 };
    await answer({});
    await answer({ assisted: true });
    await answer({ assisted: true, correct: false });
    await answer(paper);
    await answer(paper);
    await answer({ ...paper, correct: false });
    // Typed from paper and checked by AMP: right without help.
    await answer({ evidenceSource: "paper" });
    // In the 28 days, not this week; then in neither.
    await answer(paper, 10);
    await answer(paper, 40);
    const { week, month } = (await familyRecords(f.db, f.account, f.family))
      .children[0]!;
    const counted = ({ correct, independent, helped, paper }: typeof week) => ({
      correct,
      independent,
      helped,
      paper,
    });
    assert.deepEqual(counted(week), {
      correct: 5,
      independent: 2,
      helped: 1,
      paper: { right: 2, marked: 3 },
    });
    assert.deepEqual(counted(month), {
      correct: 6,
      independent: 2,
      helped: 1,
      paper: { right: 3, marked: 4 },
    });
    await f.ask("How is the week?");
    const sent = JSON.stringify(f.asked);
    assert.match(sent, /right with help this week/);
    for (const secret of ["ebulon", f.learner, "2017"])
      assert.ok(!sent.includes(secret), secret);
  },
);
