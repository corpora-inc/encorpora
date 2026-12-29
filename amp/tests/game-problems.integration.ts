import { mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { figureCapabilities } from "../src/math/contracts.js";
import { generateProblem, templates } from "../src/math/engine.js";
import { clientResponseCapabilities } from "../src/web/lib/batch-capability-fallback.js";
import type { RewardsAvailability } from "../src/rewards/availability.js";
import {
  STAND_IN_GAME,
  type GameProblemGate,
} from "../src/rewards/game-problems.js";
import {
  createRewardPolicy,
  rewardPolicies,
  TIME_BANK_POLICY,
  type RewardPolicy,
} from "../src/rewards/policy.js";
import { assignRewardPolicy } from "../src/rewards/store.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import { buildApp } from "../src/server/app.js";
import { refuseStudentTokens } from "../src/server/auth.js";
import {
  ApiError,
  PostgresRepository,
  type SavedProblem,
} from "../src/server/repository.js";
import { testBothStarts, turnStarts } from "./helpers/rewards-start.js";

/* A problem inside a game (docs/rewards.md, "A problem inside a game"): a
   paused game gets practice's next problem by practice's own planner, the
   answer goes through practice's own answer route and counts exactly as
   practice counts it, plus the game it was given over; a game's rate
   applies to those answers only; with rewards offered nowhere the route is
   not found and reads nothing. Every name here is made up. */

/** A policy no published one is: a game's right answer pays 90 s. Tests
 * list it as games list theirs (rewards/games.ts). */
const GAME_RATE: RewardPolicy = createRewardPolicy({
  version: "test-game-rate",
  description: "A right answer over a game pays its own rate.",
  values: {
    ...TIME_BANK_POLICY.values,
    "games.secondsPerRightAnswer": 90,
  },
});
(rewardPolicies as Map<string, RewardPolicy>).set(GAME_RATE.version, GAME_RATE);

const GAME = "test-sums";
/** What the web client says it draws (lib/batch-capability-fallback.ts). */
const capabilities = {
  responseCapabilities: [...clientResponseCapabilities],
  figureCapabilities: [...figureCapabilities],
};

/** Off until turned on, whatever the product's start is
 * (rewards/settings.ts): tests/rewards-own.integration.ts holds the starts. */
const rewardsStart = { own: false, family: false, school: false };

testBothStarts(
  "a problem inside a game is practice's next problem, answered as practice answers it",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t, starts) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `amp_game_problems_${randomUUID().replaceAll("-", "")}`;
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
    /** What the gate was told, in order. */
    const offers: { problemId: string; resumed: boolean; sessionId: string }[] =
      [];
    const gate: GameProblemGate = {
      allow: async (_tx, ask) => (ask.gameId === GAME ? null : "not-offered"),
      offered: async (_tx, offer) => {
        offers.push({
          problemId: offer.problemId,
          resumed: offer.resumed,
          sessionId: offer.sessionId,
        });
      },
    };
    const servers: { close(): Promise<void> }[] = [];
    const server = async (
      rewards: RewardsAvailability | undefined,
      /** The game host's rules; null: none. */
      gameProblems: GameProblemGate | null = gate,
    ) => {
      const learning = new PostgresRepository(scoped.href, {
        ...(rewards ? { rewards, rewardsStart } : {}),
      });
      const app = buildApp({
        repository: learning,
        authenticate,
        ...(gameProblems ? { gameProblems } : {}),
      });
      await registerSchoolRoutes(app, {
        pool: learning.pool,
        authenticate,
        services: {
          secret: randomUUID(),
          origin: "https://amp.example.test",
          mail: async () => {},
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
      return { app, learning };
    };
    const { app, learning } = await server("all");
    const db = learning.pool;
    t.after(async () => {
      for (const running of servers) await running.close();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });
    type Server = typeof app;
    const post = (
      path: string,
      credential: string,
      payload: object = {},
      via: Server = app,
    ) =>
      via.inject({
        method: "POST",
        url: path,
        headers: { authorization: `Bearer ${credential}` },
        payload,
      });
    const get = (path: string, credential: string, via: Server = app) =>
      via.inject({
        method: "GET",
        url: path,
        headers: { authorization: `Bearer ${credential}` },
      });

    const family = async (name: string, rewardsOn = true) => {
      const id = randomUUID();
      await db.query(
        `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
         VALUES($1,$2,$3,true,now(),now())`,
        [id, name, `${id}@game-problems.example`],
      );
      const parent = `amp|${id}`;
      await db.query(
        "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,'policy','verified','fixture-proof')",
        [parent],
      );
      const child = await post("/api/v1/learners", parent, {
        name: "Child",
        birthYear: 2016,
      });
      assert.equal(child.statusCode, 201, child.body);
      const learnerId = child.json().id as string;
      await db.query(
        `INSERT INTO amp_grants(id,learner_id,channel,external_order_id,status,starts_at,ends_at)
         VALUES($1,$2,'stripe',$1,'active',now()-interval '1 day',now()+interval '300 days')`,
        [`fixture:${learnerId}`, learnerId],
      );
      const classId = (
        await db.query(
          "SELECT class_id FROM amp_families WHERE account_id=$1",
          [parent],
        )
      ).rows[0].class_id as string;
      if (rewardsOn) {
        const on = await post(
          `/api/v1/school/classes/${classId}/rewards`,
          parent,
          { enabled: true },
        );
        assert.equal(on.statusCode, 200, on.body);
      }
      return { parent, learnerId, classId };
    };
    type Family = Awaited<ReturnType<typeof family>>;

    const ask = (
      child: Family,
      body: { sessionId?: string; resumeProblemId?: string; gameId?: string },
      via: Server = app,
    ) =>
      post(
        `/api/v1/learners/${child.learnerId}/rewards/game-problem`,
        child.parent,
        {
          gameId: body.gameId ?? GAME,
          sessionId: body.sessionId ?? randomUUID(),
          ...(body.resumeProblemId
            ? { resumeProblemId: body.resumeProblemId }
            : {}),
          ...capabilities,
        },
        via,
      );
    const practiceBatch = (child: Family, resumeProblemId?: string) =>
      post(`/api/v1/learners/${child.learnerId}/batches`, child.parent, {
        count: 1,
        ...(resumeProblemId ? { resumeProblemId } : {}),
        ...capabilities,
      });
    const saved = async (problemId: string) =>
      (
        await db.query("SELECT content FROM amp_instances WHERE id=$1", [
          problemId,
        ])
      ).rows[0]?.content as SavedProblem | undefined;
    /** Served a while ago, and the last answer too: the pace floor reads
     * neither. */
    const settle = async (child: Family) => {
      await db.query(
        "UPDATE amp_instances SET created_at=created_at-interval '1 minute' WHERE learner_id=$1",
        [child.learnerId],
      );
      await db.query(
        "UPDATE amp_attempts SET created_at=created_at-interval '1 minute' WHERE learner_id=$1",
        [child.learnerId],
      );
    };
    /** The right answer, or one more than it, to a typed-number problem. */
    const answerFor = async (problemId: string, correct: boolean) => {
      const problem = (await saved(problemId))!;
      return correct
        ? problem.answer
        : problem.public.response.kind === "number"
          ? String(Number(problem.answer) + 1)
          : problem.public.response.kind === "choice"
            ? problem.public.response.options.find(
                (option) => option.id !== problem.answer,
              )!.id
            : "0";
    };
    const attempt = (
      child: Family,
      problemId: string,
      response: string,
      context?: object,
      after?: number,
    ) =>
      (async () => {
        if (after !== undefined) {
          const served = (
            await db.query("SELECT created_at FROM amp_instances WHERE id=$1", [
              problemId,
            ])
          ).rows[0].created_at as Date;
          mock.timers.enable({
            apis: ["Date"],
            now: served.getTime() + after * 1000,
          });
        }
        return post(
          `/api/v1/learners/${child.learnerId}/attempts`,
          child.parent,
          {
            problemId,
            requestId: randomUUID(),
            response,
            ...(context ? { context } : {}),
          },
        ).finally(() => mock.timers.reset());
      })();
    /** A typed-number problem served to the child as practice serves one:
     * planned under their practice settings, so practice and a game resume
     * it alike. */
    const openProblem = async (child: Family, like?: string) => {
      let problem = generateProblem("add-within-20", randomUUID());
      while (problem.public.response.kind !== "number")
        problem = generateProblem("add-within-20", randomUUID());
      // The same problem as another child's, under an id of its own.
      if (like) {
        const base = (await saved(like))!;
        problem = {
          ...base,
          public: { ...base.public, id: problem.public.id },
        };
      }
      await learning.transaction(child.parent, child.learnerId, async (tx) => {
        const settings = await tx.practiceSettings();
        const open: SavedProblem = {
          ...problem,
          practiceEpoch: settings.epoch,
          practiceRevision: settings.revision,
          selection: { reason: "fixture", strand: "operations" },
        };
        await tx.saveProblem(open);
      });
      return problem.public.id;
    };
    /** A problem the game asked for, the open one when given. */
    const offered = async (
      child: Family,
      sessionId: string,
      resumeProblemId?: string,
    ) => {
      const reply = await ask(child, { sessionId, resumeProblemId });
      assert.equal(reply.statusCode, 200, reply.body);
      const body = reply.json();
      assert.ok(body.problems, `offered: ${reply.body}`);
      return body as {
        problems: { id: string }[];
        hints: Record<string, unknown>;
        selection: unknown[];
        lesson: unknown;
        game: { kind: "game"; gameId: string; sessionId: string };
      };
    };
    /** A reading with its times taken out: two children answering a
     * moment apart read alike. */
    const timeless = (value: unknown): unknown =>
      typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value)
        ? "<time>"
        : Array.isArray(value)
          ? value.map(timeless)
          : value && typeof value === "object"
            ? Object.fromEntries(
                Object.entries(value).map(([key, inner]) => [
                  key,
                  timeless(inner),
                ]),
              )
            : value;
    const ledger = async (learnerId: string) =>
      (
        await db.query(
          "SELECT amount,reason,source_id,policy_version,terms_id FROM amp_reward_ledger WHERE learner_id=$1 ORDER BY created_at,id",
          [learnerId],
        )
      ).rows as {
        amount: number;
        reason: string;
        source_id: string;
        policy_version: string;
        terms_id: string;
      }[];

    await t.test(
      "rewards offered nowhere: not found, and nothing is read",
      async () => {
        const off = await server(undefined);
        const ada = await family("Ada Fixture", false);
        let reads = 0;
        const pool = off.learning.pool;
        const connect = pool.connect.bind(pool);
        const query = pool.query.bind(pool);
        pool.connect = ((...args: never[]) => {
          reads++;
          return (connect as (...a: never[]) => unknown)(...args);
        }) as typeof pool.connect;
        pool.query = ((...args: never[]) => {
          reads++;
          return (query as (...a: never[]) => unknown)(...args);
        }) as typeof pool.query;
        try {
          const reply = await ask(ada, {}, off.app);
          assert.equal(reply.statusCode, 404, reply.body);
          assert.equal(reads, 0, "no query ran");
        } finally {
          pool.connect = connect;
          pool.query = query;
        }
        // An answer that names a game is refused there: no problem was
        // offered in one, so nothing new answers.
        const problemId = await openProblem(ada);
        const response = await answerFor(problemId, true);
        const named = await post(
          `/api/v1/learners/${ada.learnerId}/attempts`,
          ada.parent,
          {
            problemId,
            requestId: randomUUID(),
            response,
            context: { kind: "game", gameId: GAME, sessionId: randomUUID() },
          },
          off.app,
        );
        assert.equal(named.statusCode, 409, named.body);
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_attempts WHERE learner_id=$1",
              [ada.learnerId],
            )
          ).rows[0].n,
          0,
        );
      },
    );

    await t.test(
      "unavailable, plainly: rewards off for the learner, a game the host does not offer, no host rules",
      async () => {
        const bo = await family("Bo Fixture", false);
        const off = await ask(bo, {});
        assert.equal(off.statusCode, 200, off.body);
        assert.deepEqual(off.json(), { unavailable: "rewards-off" });
        const cy = await family("Cy Fixture");
        const other = await ask(cy, { gameId: "test-balloons" });
        assert.deepEqual(other.json(), { unavailable: "not-offered" });
        const bare = await server("all", null);
        const none = await ask(cy, {}, bare.app);
        assert.deepEqual(none.json(), { unavailable: "not-offered" });
        // The development view's stand-in is a game like any other: no
        // host offers it here.
        const standIn = await ask(cy, { gameId: STAND_IN_GAME });
        assert.deepEqual(standIn.json(), { unavailable: "not-offered" });
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_instances WHERE learner_id=ANY($1)",
              [[bo.learnerId, cy.learnerId]],
            )
          ).rows[0].n,
          0,
          "nothing served",
        );
      },
    );

    await t.test(
      "the problem given is the one practice gives next: the open one, else practice's planner",
      async () => {
        const di = await family("Di Fixture");
        // Practice served a problem; it is still open. Practice would serve
        // it again, and so does the game.
        const served = await practiceBatch(di);
        assert.equal(served.statusCode, 200, served.body);
        const open = served.json();
        const again = await practiceBatch(di, open.problems[0].id);
        const session = randomUUID();
        const game = await offered(di, session, open.problems[0].id);
        assert.deepEqual(game.problems, again.json().problems);
        assert.deepEqual(game.problems, open.problems);
        assert.deepEqual(game.hints, open.hints);
        assert.deepEqual(game.selection, again.json().selection);
        assert.deepEqual(game.game, {
          kind: "game",
          gameId: GAME,
          sessionId: session,
        });
        assert.deepEqual(offers.at(-1), {
          problemId: open.problems[0].id,
          resumed: true,
          sessionId: session,
        });
        // None open: a new one by practice's own planner, under the same
        // practice settings and policies, marked with the game that asked.
        const fresh = await offered(di, session);
        assert.notEqual(fresh.problems[0]!.id, open.problems[0].id);
        const mine = (await saved(fresh.problems[0]!.id))!;
        const theirs = (await saved(open.problems[0].id))!;
        assert.equal(mine.practiceEpoch, theirs.practiceEpoch);
        assert.equal(mine.practiceRevision, theirs.practiceRevision);
        const pick = (problem: SavedProblem) => {
          const selection = problem.selection as Record<string, unknown>;
          return {
            frontierPolicy: selection.frontierPolicy,
            practicePolicy: selection.practicePolicy,
            practiceFingerprint: selection.practiceFingerprint,
            epoch: selection.epoch,
            focusSkillId: selection.focusSkillId,
          };
        };
        assert.deepEqual(pick(mine), pick(theirs));
        assert.equal(mine.gameOffer?.gameId, GAME);
        assert.equal(mine.gameOffer?.sessionId, session);
        assert.equal(theirs.gameOffer?.sessionId, session, "asked there too");
        assert.deepEqual(offers.at(-1), {
          problemId: fresh.problems[0]!.id,
          resumed: false,
          sessionId: session,
        });
        // Practice held to one skill holds the game's problem to it too.
        const state = (
          await get(
            `/api/v1/learners/${di.learnerId}/practice-state`,
            di.parent,
          )
        ).json();
        const skillId = templates.find(
          (t) => t.id === "add-within-20",
        )!.skillId;
        const focused = await post(
          `/api/v1/learners/${di.learnerId}/practice-state`,
          di.parent,
          {
            kind: "focus",
            skillId,
            requestId: randomUUID(),
            revision: state.revision,
          },
        );
        assert.equal(focused.statusCode, 200, focused.body);
        for (let i = 0; i < 3; i++) {
          const held = await offered(di, session);
          const problem = (await saved(held.problems[0]!.id))!;
          assert.equal(problem.public.skillId, skillId);
          assert.equal(
            (problem.selection as { focusSkillId?: string }).focusSkillId,
            skillId,
          );
        }
      },
    );

    await t.test(
      "closed unanswered, it stays the open problem: the game and practice both serve it again",
      async () => {
        const ed = await family("Ed Fixture");
        const first = await offered(ed, randomUUID());
        const id = first.problems[0]!.id;
        // ✕ over the game: nothing is recorded. The next ask, in another
        // session of the game, and practice itself, serve it again.
        const later = randomUUID();
        const second = await offered(ed, later, id);
        assert.equal(second.problems[0]!.id, id);
        assert.equal((await saved(id))!.gameOffer?.sessionId, later);
        const practice = await practiceBatch(ed, id);
        assert.equal(practice.json().problems[0].id, id);
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_attempts WHERE learner_id=$1",
              [ed.learnerId],
            )
          ).rows[0].n,
          0,
        );
      },
    );

    await t.test(
      "Skip over the game is practice's Skip: no answer, nothing paid, and the problem is no longer open",
      async () => {
        const sky = await family("Sky Fixture");
        const session = randomUUID();
        const id = (await offered(sky, session)).problems[0]!.id;
        await settle(sky);
        const skipped = await post(
          `/api/v1/learners/${sky.learnerId}/skips`,
          sky.parent,
          { problemId: id },
        );
        assert.equal(skipped.statusCode, 200, skipped.body);
        assert.equal(skipped.json().skipped, true);
        assert.equal(skipped.json().reward, undefined);
        assert.equal((await saved(id))!.skipped, true);
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_attempts WHERE learner_id=$1",
              [sky.learnerId],
            )
          ).rows[0].n,
          0,
        );
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_reward_ledger WHERE learner_id=$1",
              [sky.learnerId],
            )
          ).rows[0].n,
          0,
        );
        // Asked again in the same session, the next problem, never the
        // skipped one.
        const next = await offered(sky, session, id);
        assert.notEqual(next.problems[0]!.id, id);
      },
    );

    await t.test(
      "an answer over the game writes what the same answer in practice writes, plus the game",
      async () => {
        const fay = await family("Fay Fixture");
        const gus = await family("Gus Fixture");
        // The same kind of problem open for each: Fay answers in practice,
        // Gus over the game.
        const inPractice = await openProblem(fay);
        const overGame = await openProblem(gus, inPractice);
        const session = randomUUID();
        const offer = await offered(gus, session, overGame);
        assert.equal(offer.problems[0]!.id, overGame);
        await settle(fay);
        await settle(gus);
        const context = { kind: "game", gameId: GAME, sessionId: session };
        const fayAnswer = await attempt(
          fay,
          inPractice,
          await answerFor(inPractice, true),
        );
        const gusAnswer = await attempt(
          gus,
          overGame,
          await answerFor(overGame, true),
          context,
        );
        assert.equal(fayAnswer.statusCode, 200, fayAnswer.body);
        assert.equal(gusAnswer.statusCode, 200, gusAnswer.body);
        const strip = (
          outcome: Record<string, unknown>,
        ): Record<string, unknown> => {
          const {
            id: _id,
            problemId: _problemId,
            requestId: _requestId,
            createdAt: _createdAt,
            response: _response,
            answer: _answer,
            explanation: _explanation,
            variant: _variant,
            guessChance: _guessChance,
            glossary: _glossary,
            glossaryLexicon: _glossaryLexicon,
            reward,
            ...rest
          } = outcome;
          return { ...rest, reward };
        };
        const { context: given, ...gusRest } = strip(gusAnswer.json());
        assert.deepEqual(gusRest, strip(fayAnswer.json()));
        assert.deepEqual(given, context);
        // The stored rows: the same, and the game named on the attempt.
        const stored = async (learnerId: string) =>
          (
            await db.query(
              "SELECT outcome FROM amp_attempts WHERE learner_id=$1",
              [learnerId],
            )
          ).rows.map((row) => strip(row.outcome));
        const fayRows = await stored(fay.learnerId);
        const gusRows = await stored(gus.learnerId);
        assert.equal(gusRows.length, 1);
        const { context: storedContext, ...gusRow } = gusRows[0]!;
        assert.deepEqual(gusRow, fayRows[0]);
        assert.deepEqual(storedContext, context);
        const pay = (rows: Awaited<ReturnType<typeof ledger>>) =>
          rows.map(({ amount, reason, policy_version, terms_id }) => ({
            amount,
            reason,
            policy_version,
            terms_id,
          }));
        assert.deepEqual(
          pay(await ledger(gus.learnerId)),
          pay(await ledger(fay.learnerId)),
        );
        assert.deepEqual(
          (await ledger(gus.learnerId)).map((row) => row.source_id),
          [overGame],
        );
        // The learner's state: progress on the skill, the level and the
        // practice-state read alike.
        const skill = (await saved(overGame))!.public.skillId;
        const view = async (child: Family) => {
          const progress = (
            await get(
              `/api/v1/learners/${child.learnerId}/progress?skill=${skill}`,
              child.parent,
            )
          ).json();
          const frontier = (
            await get(
              `/api/v1/learners/${child.learnerId}/frontier`,
              child.parent,
            )
          ).json();
          const state = (
            await get(
              `/api/v1/learners/${child.learnerId}/practice-state`,
              child.parent,
            )
          ).json();
          const rewards = (
            await get(
              `/api/v1/learners/${child.learnerId}/rewards`,
              child.parent,
            )
          ).json();
          return timeless({
            progress: progress.skills,
            frontier,
            points: state.points,
            answered: state.answered,
            balance: rewards.balance,
          });
        };
        assert.deepEqual(await view(gus), await view(fay));
        // A miss over the game is a miss in practice: recorded, paid
        // nothing, the same rows.
        const fayMiss = await openProblem(fay);
        const gusMiss = await openProblem(gus, fayMiss);
        await offered(gus, session, gusMiss);
        await settle(fay);
        await settle(gus);
        const fayWrong = await attempt(
          fay,
          fayMiss,
          await answerFor(fayMiss, false),
        );
        const gusWrong = await attempt(
          gus,
          gusMiss,
          await answerFor(gusMiss, false),
          context,
        );
        const { context: _missContext, ...gusWrongRest } = strip(
          gusWrong.json(),
        );
        assert.deepEqual(gusWrongRest, strip(fayWrong.json()));
        assert.equal(gusWrong.json().reward.earned, 0);
        assert.deepEqual(await view(gus), await view(fay));
      },
    );

    await t.test(
      "a game names only a problem it was offered, in its own session",
      async () => {
        const hal = await family("Hal Fixture");
        const session = randomUUID();
        const offer = await offered(hal, session);
        const id = offer.problems[0]!.id;
        const response = await answerFor(id, true);
        const elsewhere = await attempt(hal, id, response, {
          kind: "game",
          gameId: GAME,
          sessionId: randomUUID(),
        });
        assert.equal(elsewhere.statusCode, 409, elsewhere.body);
        const otherGame = await attempt(hal, id, response, {
          kind: "game",
          gameId: "test-balloons",
          sessionId: session,
        });
        assert.equal(otherGame.statusCode, 409, otherGame.body);
        const never = await openProblem(hal);
        const forged = await attempt(hal, never, await answerFor(never, true), {
          kind: "game",
          gameId: GAME,
          sessionId: session,
        });
        assert.equal(forged.statusCode, 409, forged.body);
        // Answered in practice after all (the game closed): practice's
        // answer, paid as practice pays.
        await settle(hal);
        const plain = await attempt(hal, id, response);
        assert.equal(plain.statusCode, 200, plain.body);
        assert.equal("context" in plain.json(), false);
        assert.equal(plain.json().reward.earned, 60);
      },
    );

    await t.test(
      "pay is practice's, and its guards hold: the pace floor and the guessing floor",
      async () => {
        const ivy = await family("Ivy Fixture");
        const session = randomUUID();
        const context = { kind: "game", gameId: GAME, sessionId: session };
        // A right answer a second after the problem showed: a guess's pace.
        const rapid = await openProblem(ivy);
        await offered(ivy, session, rapid);
        await settle(ivy);
        await db.query(
          "UPDATE amp_instances SET created_at=clock_timestamp() WHERE id=$1",
          [rapid],
        );
        const fast = await attempt(
          ivy,
          rapid,
          await answerFor(rapid, true),
          context,
          1,
        );
        assert.equal(fast.json().correct, true);
        assert.equal(fast.json().reward.earned, 0);
        const steady = await openProblem(ivy);
        await offered(ivy, session, steady);
        const careful = await attempt(
          ivy,
          steady,
          await answerFor(steady, true),
          context,
          3,
        );
        assert.equal(careful.json().reward.earned, 60);
        // Ten misses tapped through: the next right answer over the game
        // pays nothing, as in practice.
        const joe = await family("Joe Fixture");
        // Typed numbers, so each miss is one more than the answer.
        const typed = async (child: Family) => {
          const id = await openProblem(child);
          assert.equal((await offered(child, session, id)).problems[0]!.id, id);
          return id;
        };
        for (let i = 0; i < 10; i++) {
          const id = await typed(joe);
          const miss = await attempt(
            joe,
            id,
            await answerFor(id, false),
            context,
            1,
          );
          assert.equal(miss.json().correct, false, miss.body);
        }
        const lucky = await typed(joe);
        await settle(joe);
        const paid = await attempt(
          joe,
          lucky,
          await answerFor(lucky, true),
          context,
        );
        assert.equal(paid.json().correct, true);
        assert.equal(paid.json().reward.earned, 0, "guessing fast trips it");
      },
    );

    await t.test(
      "games.secondsPerRightAnswer pays only answers given over a game",
      async () => {
        const kim = await family("Kim Fixture");
        await assignRewardPolicy(
          db,
          { learnerId: kim.learnerId },
          GAME_RATE.version,
        );
        const session = randomUUID();
        const context = { kind: "game", gameId: GAME, sessionId: session };
        const inPractice = await openProblem(kim);
        await settle(kim);
        const practice = await attempt(
          kim,
          inPractice,
          await answerFor(inPractice, true),
        );
        assert.equal(practice.json().reward.earned, 60, "practice's rate");
        const game = (await offered(kim, session)).problems[0]!.id;
        await settle(kim);
        const over = await attempt(
          kim,
          game,
          await answerFor(game, true),
          context,
        );
        assert.equal(over.json().reward.earned, 90, "the game's rate");
        const miss = await openProblem(kim);
        await offered(kim, session, miss);
        await settle(kim);
        const missed = await attempt(
          kim,
          miss,
          await answerFor(miss, false),
          context,
        );
        assert.equal(missed.json().reward.earned, 0);
        assert.deepEqual(
          (await ledger(kim.learnerId)).map((row) => [
            row.amount,
            row.reason,
            row.policy_version,
          ]),
          [
            [60, "correct", GAME_RATE.version],
            [90, "correct", GAME_RATE.version],
          ],
        );
      },
    );
  },
);
