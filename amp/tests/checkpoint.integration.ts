import type { LightMyRequestResponse } from "fastify";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { PostgresRepository } from "../src/server/repository.js";
import { buildApp } from "../src/server/app.js";
import { generateProblem, templates } from "../src/math/engine.js";
import { checkpointProgressSchema } from "../src/learning/checkpoint-progress.js";
import { eventBatchSchema } from "../src/analytics/events.js";
import { recordEventBatch } from "../src/analytics/repository.js";
import { storedProblem } from "./helpers/served-problem.js";

test(
  "a checkpoint reads what moved between it and the one before on the free meter: answers and skips count, only answers are answers, and the window stays put",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async () => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `amp_checkpoint_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    const repository = new PostgresRepository(scoped.href, {
      development: true,
    });
    const app = buildApp({
      repository,
      development: true,
      authenticate: async () => "household",
    });
    const pool = new Pool({ connectionString: scoped.href, max: 2 });
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      await migrate(scoped.href);
      const numeric = templates.find(
        (t) =>
          !t.requiredResponseCapability &&
          !t.requiredFigureCapability &&
          generateProblem(t.id, "probe").public.response.kind !== "choice",
      )!;
      const post = (
        path: string,
        headers: Record<string, string>,
        payload: object,
      ): Promise<LightMyRequestResponse> =>
        app.inject({ method: "POST", url: path, headers, payload });
      const trial = await repository.createTrial(2014);
      const auth = { authorization: `Trial ${trial.token}` };
      const base = `/api/v1/learners/${trial.learnerId}`;
      const serve = async () => {
        const batch = await post(`${base}/batches`, auth, {
          count: 1,
          templateId: numeric.id,
        });
        assert.equal(batch.statusCode, 200, batch.body);
        return batch.json().problems[0] as { id: string; seed: string };
      };
      const answer = async (right: boolean) => {
        const problem = await serve();
        const solution = (await storedProblem(pool, problem.id)).answer;
        const response = await post(`${base}/attempts`, auth, {
          problemId: problem.id,
          requestId: randomUUID(),
          response: right ? solution : solution === "0" ? "1" : "0",
        });
        assert.equal(response.statusCode, 200, response.body);
      };
      const skip = async () => {
        const problem = await serve();
        const response = await post(`${base}/skips`, auth, {
          problemId: problem.id,
        });
        assert.equal(response.statusCode, 200, response.body);
      };
      const used = async () =>
        (
          await pool.query(
            "SELECT free_online_used FROM amp_learners WHERE id=$1",
            [trial.learnerId],
          )
        ).rows[0].free_online_used as number;
      const checkpoint = async (at: number, headers = auth) =>
        app.inject({
          method: "GET",
          url: `${base}/checkpoints/${at}`,
          headers,
        });

      // The first result: eight answers, all missed.
      for (let i = 0; i < 8; i++) await answer(false);
      // To 20: two skips and ten answers right.
      await skip();
      for (let i = 0; i < 5; i++) await answer(true);
      await skip();
      for (let i = 0; i < 5; i++) await answer(true);
      assert.equal(await used(), 20);
      // Past 20, before 30: not this checkpoint's.
      for (let i = 0; i < 4; i++) await answer(false);

      const twenty = await checkpoint(20);
      assert.equal(twenty.statusCode, 200, twenty.body);
      const at20 = checkpointProgressSchema.parse(twenty.json());
      assert.equal(at20.at, 20);
      assert.equal(at20.since, 8);
      // Twelve steps on the meter, ten of them answers, all right alone.
      assert.equal(at20.answered, 10);
      assert.equal(at20.independent, 10);
      // Missed before, strong by 20: learned. Practiced: that one skill.
      assert.deepEqual(
        at20.learned.map((s) => s.id),
        [numeric.skillId],
      );
      assert.deepEqual(
        at20.practiced.map((s) => s.id),
        [numeric.skillId],
      );
      // Never a fall: whatever the level did, a rise is only ever upward.
      for (const rise of at20.rises) assert.ok(rise.to > rise.from);

      // At 30: the window from 20, which the later answers fill.
      for (let i = 0; i < 6; i++) await answer(true);
      assert.equal(await used(), 30);
      const at30 = checkpointProgressSchema.parse(
        (await checkpoint(30)).json(),
      );
      assert.equal(at30.since, 20);
      assert.equal(at30.answered, 10);
      assert.equal(at30.independent, 6);
      // Strong at 20 already: not news at 30.
      assert.deepEqual(at30.learned, []);
      // 20 reads the same once the meter has moved on.
      assert.deepEqual(
        checkpointProgressSchema.parse((await checkpoint(20)).json()),
        at20,
      );

      // Only the checkpoints exist.
      for (const at of [8, 25, 100, 0])
        assert.equal((await checkpoint(at)).statusCode, 400, String(at));
      // Another learner's checkpoint is not this sign-in's.
      const other = await repository.createTrial(2014);
      const foreign = await checkpoint(20, {
        authorization: `Trial ${other.token}`,
      });
      assert.ok(
        foreign.statusCode === 403 || foreign.statusCode === 404,
        foreign.body,
      );

      // Its events are in the database's vocabulary (migration 0163).
      await recordEventBatch(
        pool,
        eventBatchSchema.parse({
          visitorId: randomUUID(),
          events: [
            {
              event: "checkpoint_view",
              at: 1,
              props: { at: 20, for: "adult" },
            },
            {
              event: "checkpoint_print",
              at: 2,
              props: { at: 20, for: "adult" },
            },
            {
              event: "checkpoint_keep_going",
              at: 3,
              props: { at: 20, for: "adult" },
            },
            {
              event: "ask_view",
              at: 4,
              props: { moment: "20", persona: "adult" },
            },
          ],
        }),
      );
      assert.deepEqual(
        (
          await pool.query(
            "SELECT event,props->>'at' AS at FROM amp_funnel_events WHERE event LIKE 'checkpoint_%' ORDER BY event",
          )
        ).rows,
        [
          { event: "checkpoint_keep_going", at: "20" },
          { event: "checkpoint_print", at: "20" },
          { event: "checkpoint_view", at: "20" },
        ],
      );
    } finally {
      await app.close();
      await repository.close();
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    }
  },
);
