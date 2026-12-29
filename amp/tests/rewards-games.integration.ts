import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { FamilyRepository } from "../src/family/repository.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import type { RewardsAvailability } from "../src/rewards/availability.js";
import { gameRate, meteredGame } from "../src/rewards/games.js";
import {
  directoryFiles,
  loadShelf,
  useShelf,
  type Shelf,
} from "../src/rewards/shelf.js";
import { RewardStore } from "../src/rewards/store.js";
import { DEFAULT_VALUES } from "../src/rewards/variables.js";
import { arcadeProblemGate } from "../src/rewards/game-problems.js";
import { figureCapabilities } from "../src/math/contracts.js";
import { generateProblem } from "../src/math/engine.js";
import { clientResponseCapabilities } from "../src/web/lib/batch-capability-fallback.js";
import { buildApp } from "../src/server/app.js";
import { refuseStudentTokens } from "../src/server/auth.js";
import {
  ApiError,
  PostgresRepository,
  type SavedProblem,
} from "../src/server/repository.js";
import { testManifest, writeTestShelf } from "./fixtures/arcade-shelf.js";
import { testBothStarts, turnStarts } from "./helpers/rewards-start.js";

/* The arcade's games in AMP (docs/rewards.md, "Games"): a game on the shelf
   is played in a metered session at its manifest's rate; its skus are
   bought with banked time at its manifest's prices and owned on any device;
   its awards are paid under their repeat rules and the day's cap; its save
   is revisioned and bounded; a problem it asks for stops the meter, within
   the adult's switch and the visit's cap. Without a shelf, or with rewards
   offered nowhere, none of this exists. Every name here is made up. */

/** Off until turned on, whatever the product's start is
 * (rewards/settings.ts): tests/rewards-own.integration.ts holds the starts. */
const rewardsStart = { own: false, family: false, school: false };

testBothStarts(
  "rewards: the arcade's games, served and metered by AMP",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t, starts) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `amp_games_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    await turnStarts(admin, starts, schema);
    const files = writeTestShelf([
      testManifest("canyon-run"),
      testManifest("sum-garden", {
        math: true,
        burn: "half",
        saves: false,
        orientation: "any",
        skus: {},
        awards: {},
      }),
    ]);
    const shelf = await loadShelf(directoryFiles(files.directory));
    useShelf(shelf);
    const authenticate = refuseStudentTokens(async (request) => {
      const header = request.headers.authorization;
      if (header?.startsWith("Bearer amp|")) return header.slice(7);
      throw new ApiError(401, "Sign in to continue");
    });
    const servers: { close(): Promise<void> }[] = [];
    /** An API as main.ts builds it: rewards from `AMP_REWARDS`, and the
     * arcade only where a shelf is configured and rewards are offered. */
    const server = async (
      rewards: RewardsAvailability | undefined,
      arcade?: Shelf,
      offered = !!arcade,
    ) => {
      const learning = new PostgresRepository(scoped.href, {
        ...(rewards ? { rewards, rewardsStart } : {}),
      });
      const app = buildApp({
        repository: learning,
        authenticate,
        ...(offered
          ? {
              arcade: { ...(arcade ? { shelf: arcade } : {}), origins: [] },
              // As main.ts: wherever rewards are offered.
              gameProblems: arcadeProblemGate,
            }
          : {}),
      });
      const approvals = {
        secret: randomUUID(),
        origin: "https://amp.example.test",
        mail: async () => {},
      };
      await registerFamilyRoutes(app, {
        pool: learning.pool,
        authenticate,
        approvals,
      });
      await registerSchoolRoutes(app, {
        pool: learning.pool,
        authenticate,
        services: {
          ...approvals,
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
    const { app, learning } = await server("all", shelf);
    const db = learning.pool;
    t.after(async () => {
      for (const running of servers) await running.close();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
      files.remove();
    });

    type Server = typeof app;
    const as = (credential: string) => ({
      authorization: `Bearer ${credential}`,
    });
    const call = (
      method: "GET" | "POST" | "PUT",
      path: string,
      credential: string,
      payload?: unknown,
      via: Server = app,
    ) =>
      via.inject({
        method,
        url: path,
        headers: as(credential),
        ...(payload === undefined ? {} : { payload: payload as object }),
      });
    const user = async (name: string) => {
      const id = randomUUID();
      await db.query(
        `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
         VALUES($1,$2,$3,true,now(),now())`,
        [id, name, `${id}@games.example`],
      );
      const account = `amp|${id}`;
      await db.query(
        "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,'policy','verified','fixture-proof')",
        [account],
      );
      return account;
    };
    const rewards = (learnerId: string) =>
      `/api/v1/learners/${learnerId}/rewards`;
    const games = (learnerId: string) => `${rewards(learnerId)}/games`;
    const settings = (classId: string) =>
      `/api/v1/school/classes/${classId}/rewards`;
    /** A family, rewards on unless `on` is false, with `seconds` banked. */
    const family = async (
      parentName: string,
      childName: string,
      { on = true, seconds = 0 }: { on?: boolean; seconds?: number } = {},
    ) => {
      const parent = await user(parentName);
      const child = await call("POST", "/api/v1/learners", parent, {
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
      const classId = (
        await db.query(
          "SELECT c.id FROM amp_families f JOIN amp_classes c ON c.id=f.class_id WHERE f.account_id=$1",
          [parent],
        )
      ).rows[0].id as string;
      if (on) {
        const enabled = await call("POST", settings(classId), parent, {
          enabled: true,
        });
        assert.equal(enabled.statusCode, 200, enabled.body);
      }
      if (seconds) await seed(learnerId, seconds);
      return { parent, learnerId, classId };
    };
    /** Seconds banked, as answers would have paid them. */
    const seed = (learnerId: string, seconds: number) =>
      db.query(
        `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
         VALUES($1,$2,$3,'correct',$4,'time-bank-v1',repeat('0',64))`,
        [randomUUID(), learnerId, seconds, `seed:${randomUUID()}`],
      );
    let said = 0;
    /** The market opened and on screen: its page checks in as it mounts. */
    const start = async (
      kid: { learnerId: string; parent: string },
      activity?: string,
    ) => {
      const opened = await call(
        "POST",
        `${rewards(kid.learnerId)}/session`,
        kid.parent,
        { ...(activity ? { activity } : {}), tab: "tab-a", seq: ++said },
      );
      if (opened.statusCode === 200 && opened.json().session)
        await checkIn(kid, activity ?? "hub");
      return opened;
    };
    const checkIn = (
      kid: { learnerId: string; parent: string },
      activity: string,
      active = true,
    ) =>
      call("POST", `${rewards(kid.learnerId)}/session/check-in`, kid.parent, {
        activity,
        active,
        tab: "tab-a",
        seq: ++said,
      });
    const end = (kid: { learnerId: string; parent: string }) =>
      call("POST", `${rewards(kid.learnerId)}/session/end`, kid.parent, {});
    /** The server's clock moves on `seconds`. */
    const ago = (learnerId: string, seconds: number) =>
      db.query(
        `UPDATE amp_reward_sessions SET last_seen_at=last_seen_at-make_interval(secs=>$2),
           last_active_at=last_active_at-make_interval(secs=>$2),
           started_at=started_at-make_interval(secs=>$2),ran_out_at=ran_out_at-make_interval(secs=>$2),
           ended_at=ended_at-make_interval(secs=>$2),problem_opened_at=problem_opened_at-make_interval(secs=>$2)
         WHERE learner_id=$1`,
        [learnerId, seconds],
      );
    const ledger = async (learnerId: string) =>
      (
        await db.query(
          "SELECT amount,reason,source_id FROM amp_reward_ledger WHERE learner_id=$1 AND reason<>'correct' ORDER BY created_at,id",
          [learnerId],
        )
      ).rows as { amount: number; reason: string; source_id: string }[];
    /** A word from a named tab (a second window, a console). */
    const say = (
      kid: { learnerId: string; parent: string },
      tab: string,
      activity: string,
      active: boolean,
    ) =>
      call("POST", `${rewards(kid.learnerId)}/session/check-in`, kid.parent, {
        activity,
        active,
        tab,
        seq: ++said,
      });
    /** The open visit as stored. */
    const visitOf = async (learnerId: string) =>
      (
        await db.query(
          "SELECT id,activity,tab_id,charged::float8 AS charged,problem_opened_at FROM amp_reward_sessions WHERE learner_id=$1 AND ended_at IS NULL",
          [learnerId],
        )
      ).rows[0] as
        | {
            id: string;
            activity: string;
            tab_id: string;
            charged: number;
            problem_opened_at: Date | null;
          }
        | undefined;
    // ─── A problem inside a game, end to end ───────────────────────────
    type Kid = { learnerId: string; parent: string };
    const openProblem = (kid: Kid, gameId = "canyon-run") =>
      call("POST", `${games(kid.learnerId)}/${gameId}/problem`, kid.parent, {});
    const closeProblem = (kid: Kid, gameId = "canyon-run") =>
      call(
        "POST",
        `${games(kid.learnerId)}/${gameId}/problem/end`,
        kid.parent,
        {},
      );
    /** Practice's problem for a game (rewards/game-problems.ts). */
    const askPractice = (
      kid: Kid,
      sessionId: string,
      gameId = "canyon-run",
      resumeProblemId?: string,
    ) =>
      call("POST", `${rewards(kid.learnerId)}/game-problem`, kid.parent, {
        gameId,
        sessionId,
        ...(resumeProblemId ? { resumeProblemId } : {}),
        responseCapabilities: [...clientResponseCapabilities],
        figureCapabilities: [...figureCapabilities],
      });
    /** A typed-number problem left open in practice, so the game's ask
     * resumes it: its answer is known. Served a minute ago, past the pace
     * floor. */
    const leaveOpen = async (kid: Kid) => {
      let problem = generateProblem("add-within-20", randomUUID());
      while (problem.public.response.kind !== "number")
        problem = generateProblem("add-within-20", randomUUID());
      await learning.transaction(kid.parent, kid.learnerId, async (tx) => {
        const practice = await tx.practiceSettings();
        await tx.saveProblem({
          ...problem,
          practiceEpoch: practice.epoch,
          practiceRevision: practice.revision,
          selection: { reason: "fixture", strand: "operations" },
        } as SavedProblem);
      });
      await db.query(
        "UPDATE amp_instances SET created_at=created_at-interval '1 minute' WHERE id=$1",
        [problem.public.id],
      );
      return problem;
    };
    /** Opens a problem in the game, gets practice's problem for it and
     * answers it (or not), then closes it: what the page does. */
    const problemRound = async (
      kid: Kid,
      { answer }: { answer: "right" | "wrong" | "none" },
    ) => {
      const opened = await openProblem(kid);
      assert.equal(opened.statusCode, 200, opened.body);
      assert.equal(opened.json().ok, true, opened.body);
      const sessionId = opened.json().sessionId as string;
      const problem = await leaveOpen(kid);
      const offer = await askPractice(
        kid,
        sessionId,
        "canyon-run",
        problem.public.id,
      );
      assert.equal(offer.statusCode, 200, offer.body);
      assert.equal(offer.json().problems?.[0]?.id, problem.public.id);
      if (answer !== "none") {
        const answered = await call(
          "POST",
          `/api/v1/learners/${kid.learnerId}/attempts`,
          kid.parent,
          {
            problemId: problem.public.id,
            requestId: randomUUID(),
            response:
              answer === "right"
                ? String(problem.answer)
                : String(Number(problem.answer) + 1),
            context: { kind: "game", gameId: "canyon-run", sessionId },
          },
        );
        assert.equal(answered.statusCode, 200, answered.body);
      }
      const closed = await closeProblem(kid);
      assert.equal(closed.statusCode, 200, closed.body);
      return { sessionId, closed: closed.json() };
    };

    const spend = (
      kid: { learnerId: string; parent: string },
      sku: string,
      requestId: string = randomUUID(),
      gameId = "canyon-run",
    ) =>
      call("POST", `${games(kid.learnerId)}/${gameId}/spend`, kid.parent, {
        requestId,
        sku,
      });
    const award = (
      kid: { learnerId: string; parent: string },
      name: string,
      gameId = "canyon-run",
    ) =>
      call("POST", `${games(kid.learnerId)}/${gameId}/award`, kid.parent, {
        award: name,
      });
    const play = async (
      kid: { learnerId: string; parent: string },
      gameId = "canyon-run",
    ) => {
      const started = await start(kid, `game:${gameId}`);
      assert.equal(started.statusCode, 200, started.body);
      return started.json();
    };

    await t.test(
      "rewards offered nowhere: every arcade path is an unknown route, and no query runs; no shelf: no game's file",
      async () => {
        const kid = await family("Nadia Fixture", "Noor");
        const unknown = await call(
          "GET",
          `/api/v1/learners/${kid.learnerId}/no-such-route`,
          kid.parent,
        );
        const { app: unset, learning: unsetLearning } = await server(undefined);
        const hash = files.hashes["canyon-run"]!;
        {
          const via = unset;
          const pool = unsetLearning.pool;
          let queries = 0;
          const query = pool.query.bind(pool);
          const connect = pool.connect.bind(pool);
          pool.query = ((...args: Parameters<typeof query>) => {
            queries++;
            return query(...args);
          }) as typeof pool.query;
          pool.connect = ((...args: Parameters<typeof connect>) => {
            queries++;
            return connect(...args);
          }) as typeof pool.connect;
          try {
            for (const [method, path, body] of [
              ["GET", games(kid.learnerId), undefined],
              ["GET", `${games(kid.learnerId)}/canyon-run`, undefined],
              [
                "POST",
                `${games(kid.learnerId)}/canyon-run/spend`,
                { requestId: randomUUID(), sku: "paint-lime" },
              ],
              [
                "POST",
                `${games(kid.learnerId)}/canyon-run/award`,
                { award: "first-flip" },
              ],
              ["GET", `${games(kid.learnerId)}/canyon-run/save`, undefined],
              [
                "PUT",
                `${games(kid.learnerId)}/canyon-run/save`,
                { data: {}, base: 0 },
              ],
              ["POST", `${games(kid.learnerId)}/canyon-run/problem`, {}],
              ["POST", `${games(kid.learnerId)}/canyon-run/problem/end`, {}],
              ["GET", `/api/arcade/canyon-run/${hash}/index.html`, undefined],
            ] as const) {
              const response = await call(method, path, kid.parent, body, via);
              assert.equal(response.statusCode, 404, `${method} ${path}`);
              assert.equal(response.body, unknown.body, `${method} ${path}`);
              assert.deepEqual(
                Object.keys(response.headers).sort(),
                Object.keys(unknown.headers).sort(),
              );
            }
            assert.equal(queries, 0, "no query");
          } finally {
            pool.query = query as typeof pool.query;
            pool.connect = connect as typeof pool.connect;
          }
        }
        // Rewards offered, no shelf configured: the arcade answers (its
        // shelf is this process's, empty in production), and no game's file
        // is served: that path is an unknown route.
        const { app: noShelf } = await server("all", undefined, true);
        assert.equal(
          (
            await call(
              "GET",
              games(kid.learnerId),
              kid.parent,
              undefined,
              noShelf,
            )
          ).statusCode,
          200,
          "the arcade answers",
        );
        const file = await call(
          "GET",
          `/api/arcade/canyon-run/${hash}/index.html`,
          kid.parent,
          undefined,
          noShelf,
        );
        assert.equal(file.statusCode, 404);
        assert.equal(file.body, unknown.body);
      },
    );

    await t.test(
      "the shelf: each game by its manifest's name and picture, at its manifest's rate",
      async () => {
        const kid = await family("Ines Fixture", "Ivo");
        const shelfOf = await call("GET", games(kid.learnerId), kid.parent);
        assert.equal(shelfOf.statusCode, 200, shelfOf.body);
        assert.deepEqual(shelfOf.json(), {
          games: [
            {
              id: "canyon-run",
              title: "Game canyon-run",
              pitch: "Drive and flip.",
              image: `/api/arcade/canyon-run/${files.hashes["canyon-run"]}/media/card.webp`,
              orientation: "landscape",
              kind: "fun",
              rate: DEFAULT_VALUES["burn.funGame"],
            },
            {
              id: "sum-garden",
              title: "Game sum-garden",
              pitch: "Drive and flip.",
              image: `/api/arcade/sum-garden/${files.hashes["sum-garden"]}/media/card.webp`,
              orientation: "any",
              kind: "math",
              rate: DEFAULT_VALUES["burn.mathGame"] * 0.5,
            },
          ],
        });
        const one = await call(
          "GET",
          `${games(kid.learnerId)}/canyon-run`,
          kid.parent,
        );
        assert.equal(one.statusCode, 200, one.body);
        assert.equal(
          one.json().entry,
          `/api/arcade/canyon-run/${files.hashes["canyon-run"]}/index.html`,
        );
        assert.equal(one.json().manifest.id, "canyon-run");
        assert.deepEqual(one.json().owned, []);
        assert.equal(
          one.json().graceSeconds,
          DEFAULT_VALUES["round.graceSeconds"],
        );
        assert.deepEqual(one.json().problems, {
          enabled: true,
          cap: 10,
          open: false,
        });
        assert.equal(
          (await call("GET", `${games(kid.learnerId)}/not-a-game`, kid.parent))
            .statusCode,
          404,
        );
        // Rewards off for the family: refused before anything is read.
        const off = await family("Olu Fixture", "Oda", { on: false });
        const refused = await call("GET", games(off.learnerId), off.parent);
        assert.equal(refused.statusCode, 409);
        assert.equal(refused.json().error, "rewards-off");
        // Another family's child: not this parent's.
        assert.equal(
          (await call("GET", games(kid.learnerId), off.parent)).statusCode,
          404,
        );
      },
    );

    await t.test(
      "a game's session: metered at the manifest's rate, a game not on the shelf refused",
      async () => {
        const kid = await family("Pia Fixture", "Pat", { seconds: 1200 });
        const unknown = await start(kid, "game:not-a-game");
        assert.equal(unknown.statusCode, 404);
        assert.equal(unknown.json().error, "game-not-found");
        await play(kid, "sum-garden");
        await ago(kid.learnerId, 40);
        const half = await checkIn(kid, "game:sum-garden");
        assert.equal(half.statusCode, 200, half.body);
        const rate = gameRate(meteredGame("sum-garden")!, DEFAULT_VALUES);
        assert.equal(half.json().balance, 1200 - Math.ceil(40 * rate));
      },
    );

    await t.test(
      "spend: priced from the manifest, the bank checked, owned on any device, once per request",
      async () => {
        const kid = await family("Quinn Fixture", "Rae", { seconds: 700 });
        // Not in the game: refused.
        await play(kid, "sum-garden");
        const elsewhere = await spend(kid, "paint-lime");
        assert.equal(elsewhere.statusCode, 409);
        assert.equal(elsewhere.json().error, "game-not-running");
        await checkIn(kid, "game:canyon-run");
        // Unknown: a contract violation.
        assert.equal((await spend(kid, "paint-gone")).statusCode, 404);
        // Too little time: the kit's code.
        const short = await spend(kid, "wheels-gold");
        assert.equal(short.statusCode, 200, short.body);
        assert.deepEqual(short.json(), { ok: false, code: "insufficient" });
        const requestId = randomUUID();
        const bought = await spend(kid, "paint-lime", requestId);
        assert.equal(bought.statusCode, 200, bought.body);
        assert.equal(bought.json().ok, true);
        assert.deepEqual(bought.json().owned, ["paint-lime"]);
        const balance = bought.json().balance as number;
        // A retry: the same purchase, nothing more spent.
        const again = await spend(kid, "paint-lime", requestId);
        assert.deepEqual(again.json(), bought.json());
        // The id again for another sku: refused.
        assert.equal(
          (await spend(kid, "wheels-gold", requestId)).statusCode,
          409,
        );
        // Owned: a second purchase is unavailable.
        assert.deepEqual((await spend(kid, "paint-lime")).json(), {
          ok: false,
          code: "unavailable",
        });
        assert.deepEqual(
          (await ledger(kid.learnerId)).filter(
            (row) => row.reason === "game-purchase",
          ),
          [{ amount: -120, reason: "game-purchase", source_id: requestId }],
        );
        // Another device reads the same.
        await end(kid);
        const elsewhereDevice = await call(
          "GET",
          `${games(kid.learnerId)}/canyon-run`,
          kid.parent,
        );
        assert.deepEqual(elsewhereDevice.json().owned, ["paint-lime"]);
        assert.ok(balance <= 700 - 120);
      },
    );

    await t.test(
      "a spend is checked against the bank as the meter stands now, an avatar's as a game's",
      async () => {
        // 1,230 s banked; 30 s played at 1 s a second since the page last
        // checked in. The meter is about to take those 30: 1,200 left, so
        // the 1,200 s wheels fit, with nothing over.
        const kid = await family("Ula Fixture", "Uri", { seconds: 1230 });
        await play(kid);
        await ago(kid.learnerId, 30);
        const tight = await spend(kid, "wheels-gold");
        assert.equal(tight.statusCode, 200, tight.body);
        assert.equal(tight.json().ok, true, tight.body);
        assert.equal(tight.json().balance, 0);
        // 10 s fewer: refused, rather than spending the meter's share twice.
        const other = await family("Vera Fixture", "Vik", { seconds: 1220 });
        await play(other);
        await ago(other.learnerId, 30);
        assert.deepEqual((await spend(other, "wheels-gold")).json(), {
          ok: false,
          code: "insufficient",
        });
        // The avatar's studio, at a quarter second a second: 725 s banked,
        // 40 s there (10 charged), and 720 s shoes no longer fit.
        const dresser = await family("Wes Fixture", "Wim", { seconds: 725 });
        assert.equal((await start(dresser, "studio")).statusCode, 200);
        await ago(dresser.learnerId, 40);
        const shoes = await call(
          "POST",
          `${rewards(dresser.learnerId)}/purchases`,
          dresser.parent,
          { requestId: randomUUID(), itemId: "shoes-high-tops" },
        );
        assert.equal(shoes.statusCode, 409, shoes.body);
        assert.equal(shoes.json().error, "not-enough-time");
        // The ledger never goes below zero, and a check-in after the spend
        // does not charge those seconds again.
        const sum = async (learnerId: string) =>
          Number(
            (
              await db.query(
                "SELECT COALESCE(sum(amount),0)::int AS sum FROM amp_reward_ledger WHERE learner_id=$1",
                [learnerId],
              )
            ).rows[0].sum,
          );
        const ticked = await checkIn(kid, "game:canyon-run");
        assert.equal(ticked.statusCode, 200, ticked.body);
        assert.equal(ticked.json().balance, 0);
        await end(kid);
        assert.ok((await sum(kid.learnerId)) >= 0);
      },
    );

    await t.test(
      "two spends of one sku at once: one purchase and one refusal, never a fault",
      async () => {
        // Each request takes the learner's row lock first
        // (PostgresRepository.transaction): the second reads the first's
        // purchase, and the ownership table's key is never what refuses it.
        const kid = await family("Xan Fixture", "Xia", { seconds: 2000 });
        await play(kid);
        for (let round = 0; round < 5; round++) {
          const sku = round % 2 ? "wheels-gold" : "paint-lime";
          if (round > 1)
            await db.query(
              "DELETE FROM amp_game_purchases WHERE learner_id=$1 AND sku=$2",
              [kid.learnerId, sku],
            );
          await seed(kid.learnerId, 1200);
          const replies = await Promise.all([
            spend(kid, sku),
            spend(kid, sku),
            spend(kid, sku),
          ]);
          for (const reply of replies)
            assert.equal(reply.statusCode, 200, reply.body);
          const outcomes = replies.map((reply) =>
            reply.json().ok ? "bought" : reply.json().code,
          );
          assert.deepEqual(
            outcomes.sort(),
            ["bought", "unavailable", "unavailable"],
            `round ${round}`,
          );
        }
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_game_purchases WHERE learner_id=$1",
              [kid.learnerId],
            )
          ).rows[0].n,
          2,
        );
      },
    );

    await t.test(
      "awards: from the manifest, once, daily or per visit, and the day's cap whole",
      async () => {
        const kid = await family("Sol Fixture", "Sam", { seconds: 900 });
        await play(kid);
        assert.equal((await award(kid, "no-such-award")).statusCode, 404);
        const first = await award(kid, "first-flip");
        assert.equal(first.statusCode, 200, first.body);
        assert.equal(first.json().ok, true);
        assert.equal(first.json().seconds, 30);
        assert.deepEqual((await award(kid, "first-flip")).json(), {
          ok: false,
          code: "repeat",
        });
        assert.equal((await award(kid, "daily-run")).json().seconds, 20);
        assert.deepEqual((await award(kid, "daily-run")).json(), {
          ok: false,
          code: "repeat",
        });
        assert.equal((await award(kid, "big-air")).json().seconds, 10);
        assert.deepEqual((await award(kid, "big-air")).json(), {
          ok: false,
          code: "repeat",
        });
        // 60 paid today: 600 more would pass the day's 600, refused whole.
        assert.deepEqual((await award(kid, "huge-air")).json(), {
          ok: false,
          code: "capped",
        });
        // A new visit: the per-visit award again; once and daily not.
        await end(kid);
        await play(kid);
        assert.equal((await award(kid, "big-air")).json().seconds, 10);
        assert.deepEqual((await award(kid, "first-flip")).json(), {
          ok: false,
          code: "repeat",
        });
        assert.deepEqual(
          (await ledger(kid.learnerId))
            .filter((row) => row.reason === "game-award")
            .map((row) => [
              row.amount,
              row.source_id
                .replace(/:[0-9a-f-]{36}$/, ":<visit>")
                .replace(/:\d{4}-\d{2}-\d{2}$/, ":<day>"),
            ]),
          [
            [30, "canyon-run:first-flip"],
            [20, "canyon-run:daily-run:<day>"],
            [10, "canyon-run:big-air:<visit>"],
            [10, "canyon-run:big-air:<visit>"],
          ],
        );
        // Out of the game: refused.
        await checkIn(kid, "hub");
        const away = await award(kid, "big-air");
        assert.equal(away.statusCode, 409);
        assert.equal(away.json().error, "game-not-running");
      },
    );

    await t.test(
      "saves: per learner and game, revisioned, bounded, and none for a game without them",
      async () => {
        const kid = await family("Tove Fixture", "Tam");
        const path = `${games(kid.learnerId)}/canyon-run/save`;
        assert.deepEqual((await call("GET", path, kid.parent)).json(), {
          save: null,
        });
        const first = await call("PUT", path, kid.parent, {
          data: { level: 2 },
          base: 0,
        });
        assert.equal(first.statusCode, 200, first.body);
        assert.deepEqual(first.json(), { ok: true, revision: 1 });
        // Another device that read nothing yet: stale, shown the newer save.
        assert.deepEqual(
          (
            await call("PUT", path, kid.parent, { data: { level: 1 }, base: 0 })
          ).json(),
          {
            ok: false,
            code: "stale",
            save: { data: { level: 2 }, revision: 1 },
          },
        );
        assert.deepEqual(
          (
            await call("PUT", path, kid.parent, { data: { level: 3 }, base: 1 })
          ).json(),
          { ok: true, revision: 2 },
        );
        assert.deepEqual((await call("GET", path, kid.parent)).json(), {
          save: { data: { level: 3 }, revision: 2 },
        });
        // Bounded: the kit's 32 KB of JSON.
        const big = await call("PUT", path, kid.parent, {
          data: "x".repeat(32 * 1024),
          base: 2,
        });
        assert.deepEqual(big.json(), { ok: false, code: "too-large" });
        const huge = await call("PUT", path, kid.parent, {
          data: "x".repeat(40 * 1024),
          base: 2,
        });
        assert.equal(huge.statusCode, 413);
        assert.equal(
          (await call("PUT", path, kid.parent, { data: "nul\u0000", base: 2 }))
            .statusCode,
          400,
        );
        // A game that keeps none.
        assert.equal(
          (
            await call(
              "GET",
              `${games(kid.learnerId)}/sum-garden/save`,
              kid.parent,
            )
          ).statusCode,
          404,
        );
        // Another learner's is their own.
        const other = await family("Uma Fixture", "Ula");
        assert.deepEqual(
          (
            await call(
              "GET",
              `${games(other.learnerId)}/canyon-run/save`,
              other.parent,
            )
          ).json(),
          { save: null },
        );
      },
    );

    await t.test(
      "problems: the adult's switch and the visit's cap; while one is open nothing is spent and the visit stays",
      async () => {
        const kid = await family("Vera Fixture", "Vik", { seconds: 1200 });
        const open = () => openProblem(kid);
        const close = () => closeProblem(kid);
        // Not in the game: refused.
        await play(kid, "sum-garden");
        assert.equal((await open()).statusCode, 409);
        await checkIn(kid, "game:canyon-run");
        const opened = await open();
        assert.equal(opened.statusCode, 200, opened.body);
        const visit = (
          await db.query(
            "SELECT id FROM amp_reward_sessions WHERE learner_id=$1 AND ended_at IS NULL",
            [kid.learnerId],
          )
        ).rows[0].id as string;
        const { view, ...reply } = opened.json();
        assert.deepEqual(reply, {
          ok: true,
          sessionId: visit,
          problems: { enabled: true, cap: 9, open: true },
        });
        // The page's view at once: the meter held for the problem's time.
        assert.equal(view.session.id, visit);
        assert.equal(
          view.session.problemHoldSeconds,
          DEFAULT_VALUES["games.problemMaxSeconds"],
        );
        // One at a time.
        assert.deepEqual((await open()).json(), {
          ok: false,
          code: "unavailable",
        });
        // The page says away while the problem is open.
        const before = (await checkIn(kid, "game:canyon-run", false)).json()
          .balance as number;
        // Two minutes on the problem, checking in: nothing spent, no lapse.
        for (let i = 0; i < 4; i++) {
          await ago(kid.learnerId, 30);
          const still = await checkIn(kid, "game:canyon-run", false);
          assert.equal(still.statusCode, 200, still.body);
          assert.equal(still.json().balance, before, "the meter is stopped");
          assert.ok(still.json().session, "the visit stays");
          // Whole seconds, as the server's clock reads them a moment on.
          const hold = still.json().session.problemHoldSeconds as number;
          const expected =
            DEFAULT_VALUES["games.problemMaxSeconds"] - 30 * (i + 1);
          assert.ok(
            hold <= expected && hold >= expected - 1,
            `every check-in says how long the problem still holds it: ${hold}`,
          );
        }
        // Practice pays while it is open: the game is told what was added.
        // Nothing was answered in the game, so the count is given back.
        await seed(kid.learnerId, 60);
        const done = await close();
        assert.equal(done.statusCode, 200, done.body);
        assert.equal(done.json().secondsAdded, 60);
        // The page's view at once: the meter runs again, the pay in the bank.
        assert.equal(done.json().view.session.problemHoldSeconds, null);
        assert.equal(done.json().view.balance, done.json().balance);
        assert.deepEqual(done.json().problems, {
          enabled: true,
          cap: 10,
          open: false,
        });
        // The meter runs again: the page says the learner is back.
        await checkIn(kid, "game:canyon-run");
        await ago(kid.learnerId, 10);
        const after = await checkIn(kid, "game:canyon-run");
        assert.equal(after.json().balance, before + 60 - 10);
        // The cap: ten answered a visit.
        for (let i = 0; i < 10; i++) {
          const { closed } = await problemRound(kid, {
            answer: i % 2 ? "wrong" : "right",
          });
          assert.equal(closed.problems.cap, 9 - i, `problem ${i + 1}`);
        }
        assert.deepEqual((await open()).json(), {
          ok: false,
          code: "unavailable",
        });
        // The adult's switch: no problems at all.
        await end(kid);
        const switched = await call("POST", settings(kid.classId), kid.parent, {
          dials: { "games.problemsAllowed": false },
        });
        assert.equal(switched.statusCode, 200, switched.body);
        await play(kid);
        assert.deepEqual((await open()).json(), {
          ok: false,
          code: "unavailable",
        });
        assert.deepEqual(
          (
            await call("GET", `${games(kid.learnerId)}/canyon-run`, kid.parent)
          ).json().problems,
          { enabled: false, cap: 10, open: false },
        );
      },
    );

    await t.test(
      "a problem left open holds the meter only so long: then away time, then play",
      async () => {
        const kid = await family("Wren Fixture", "Wim", { seconds: 5000 });
        await play(kid);
        await openProblem(kid);
        const before = (await checkIn(kid, "game:canyon-run", false)).json()
          .balance as number;
        // Past `games.problemMaxSeconds` and the day's free away time, the
        // page saying away all along: the last minute is play.
        const over =
          DEFAULT_VALUES["games.problemMaxSeconds"] +
          DEFAULT_VALUES["games.awaySecondsPerDay"] +
          60;
        for (let left = over; left > 0; left -= 30) {
          await ago(kid.learnerId, 30);
          const still = await checkIn(kid, "game:canyon-run", false);
          assert.ok(still.json().session, `the visit stays (${left} s to go)`);
        }
        const now = (await checkIn(kid, "game:canyon-run", false)).json()
          .balance as number;
        // The server reads its own clock: a real second that ticks while the
        // loop above asks is play too. Never less than the minute.
        const spent = before - now;
        const rate = DEFAULT_VALUES["burn.funGame"];
        assert.ok(
          spent >= 60 * rate && spent <= 61 * rate,
          `the last minute is play: ${spent}`,
        );
        // Its time up, it no longer refuses the game's next ask.
        assert.equal((await openProblem(kid)).json().ok, true);
      },
    );

    await t.test(
      "a problem that outlasts the hold costs nothing: the page says away, and the visit stays while it checks in",
      async () => {
        const kid = await family("Wanda Fixture", "Wes", { seconds: 3000 });
        await play(kid);
        const opened = await openProblem(kid);
        assert.equal(opened.statusCode, 200, opened.body);
        const before = (await checkIn(kid, "game:canyon-run", false)).json()
          .balance as number;
        // A lesson's film and a hard problem: past `games.problemMaxSeconds`
        // and five minutes more, the page checking in away all along.
        const over = DEFAULT_VALUES["games.problemMaxSeconds"] + 300;
        for (let left = over; left > 0; left -= 30) {
          await ago(kid.learnerId, 30);
          const still = await checkIn(kid, "game:canyon-run", false);
          assert.equal(still.statusCode, 200, still.body);
          assert.ok(still.json().session, `the visit stays (${left} s to go)`);
          assert.equal(still.json().balance, before, "nothing is spent");
        }
        // Answered at last: the visit goes on, and the game's time is
        // charged again from here.
        const done = await closeProblem(kid);
        assert.equal(done.statusCode, 200, done.body);
        assert.ok(done.json().view.session);
        await checkIn(kid, "game:canyon-run");
        await ago(kid.learnerId, 10);
        assert.equal(
          (await checkIn(kid, "game:canyon-run")).json().balance,
          before - 10 * DEFAULT_VALUES["burn.funGame"],
        );
        // With no problem open, away still ends the visit past the resume
        // window: a hidden page keeps nothing alive.
        for (
          let left = DEFAULT_VALUES["session.resumeSeconds"] + 30;
          left > 0;
          left -= 30
        ) {
          await ago(kid.learnerId, 30);
          await checkIn(kid, "game:canyon-run", false);
        }
        assert.equal(
          (await checkIn(kid, "game:canyon-run", false)).json().session,
          null,
        );
      },
    );

    await t.test(
      "a problem that outlasts the hold costs nothing: the page says away, and the visit stays while it checks in",
      async () => {
        const kid = await family("Wanda Fixture", "Wes", { seconds: 3000 });
        await play(kid);
        const opened = await openProblem(kid);
        assert.equal(opened.statusCode, 200, opened.body);
        const before = (await checkIn(kid, "game:canyon-run", false)).json()
          .balance as number;
        // A lesson's film and a hard problem: past `games.problemMaxSeconds`
        // and five minutes more, the page checking in away all along.
        const over = DEFAULT_VALUES["games.problemMaxSeconds"] + 300;
        for (let left = over; left > 0; left -= 30) {
          await ago(kid.learnerId, 30);
          const still = await checkIn(kid, "game:canyon-run", false);
          assert.equal(still.statusCode, 200, still.body);
          assert.ok(still.json().session, `the visit stays (${left} s to go)`);
          assert.equal(still.json().balance, before, "nothing is spent");
        }
        // Answered at last: the visit goes on, and the game's time is
        // charged again from here.
        const done = await closeProblem(kid);
        assert.equal(done.statusCode, 200, done.body);
        assert.ok(done.json().view.session);
        await checkIn(kid, "game:canyon-run");
        await ago(kid.learnerId, 10);
        assert.equal(
          (await checkIn(kid, "game:canyon-run")).json().balance,
          before - 10 * DEFAULT_VALUES["burn.funGame"],
        );
        // With no problem open, away still ends the visit past the resume
        // window: a hidden page keeps nothing alive.
        for (
          let left = DEFAULT_VALUES["session.resumeSeconds"] + 30;
          left > 0;
          left -= 30
        ) {
          await ago(kid.learnerId, 30);
          await checkIn(kid, "game:canyon-run", false);
        }
        assert.equal(
          (await checkIn(kid, "game:canyon-run", false)).json().session,
          null,
        );
      },
    );

    await t.test(
      "practice serves a game's problem only while the arcade has one open, in that visit",
      async () => {
        const kid = await family("Yael Fixture", "Yan", { seconds: 2000 });
        await play(kid);
        const stray = randomUUID();
        // Nothing open: refused before practice is asked.
        assert.deepEqual((await askPractice(kid, stray)).json(), {
          unavailable: "not-offered",
        });
        const opened = await openProblem(kid);
        const sessionId = opened.json().sessionId as string;
        // Another visit's id, or another game: refused.
        assert.deepEqual((await askPractice(kid, stray)).json(), {
          unavailable: "not-offered",
        });
        assert.deepEqual(
          (await askPractice(kid, sessionId, "sum-garden")).json(),
          { unavailable: "not-offered" },
        );
        // This game, this visit: practice's problem.
        const offer = await askPractice(kid, sessionId);
        assert.equal(offer.statusCode, 200, offer.body);
        assert.equal(offer.json().problems.length, 1);
        assert.deepEqual(offer.json().game, {
          kind: "game",
          gameId: "canyon-run",
          sessionId,
        });
        // Declined (closed with no answer): given back, and the gate shuts.
        const declined = await closeProblem(kid);
        assert.equal(declined.json().problems.cap, 10);
        assert.deepEqual((await askPractice(kid, sessionId)).json(), {
          unavailable: "not-offered",
        });
        // Answered right in the game: the count stays used, the game hears
        // practice's pay.
        const right = await problemRound(kid, { answer: "right" });
        assert.equal(right.closed.problems.cap, 9);
        assert.equal(right.closed.secondsAdded, 60);
        // Answered wrong: counted, nothing paid.
        const wrong = await problemRound(kid, { answer: "wrong" });
        assert.equal(wrong.closed.problems.cap, 8);
        assert.equal(wrong.closed.secondsAdded, 0);
        // Left to the next visit: a new visit, a new id; the old one shuts.
        await end(kid);
        await play(kid);
        const next = await openProblem(kid);
        assert.notEqual(next.json().sessionId, sessionId);
        assert.deepEqual((await askPractice(kid, sessionId)).json(), {
          unavailable: "not-offered",
        });
      },
    );

    await t.test(
      "the overlay's help does not restart the meter: hint, lesson, a film's look",
      async () => {
        const kid = await family("Zia Fixture", "Zed", { seconds: 3000 });
        await play(kid);
        const opened = await openProblem(kid);
        const sessionId = opened.json().sessionId as string;
        const problem = await leaveOpen(kid);
        await askPractice(kid, sessionId, "canyon-run", problem.public.id);
        const before = (await checkIn(kid, "game:canyon-run", false)).json()
          .balance as number;
        const learner = `/api/v1/learners/${kid.learnerId}`;
        // What the overlay sends while the learner reads: a hint, the
        // lesson and its film, and the practice-time beacon.
        const help = [
          await call("POST", `${learner}/hints`, kid.parent, {
            problemId: problem.public.id,
          }),
          await call(
            "GET",
            `${learner}/lesson-support?film=1&problemId=${problem.public.id}`,
            kid.parent,
          ),
          await call("POST", `${learner}/activity`, kid.parent, {
            surface: "practice",
            problemId: problem.public.id,
            seconds: 30,
          }),
        ];
        for (const reply of help)
          assert.ok(
            reply.statusCode < 500,
            `${reply.statusCode} ${reply.body}`,
          );
        for (let i = 0; i < 4; i++) {
          await ago(kid.learnerId, 30);
          const still = await checkIn(kid, "game:canyon-run", false);
          assert.equal(still.json().balance, before, "the meter is stopped");
        }
        assert.equal(
          (
            await db.query(
              "SELECT problem_opened_at IS NOT NULL AS open FROM amp_reward_sessions WHERE learner_id=$1 AND ended_at IS NULL",
              [kid.learnerId],
            )
          ).rows[0].open,
          true,
        );
      },
    );

    await t.test(
      "a late word from an older page never undoes a newer page's: the hub's last tick lands after the game's first",
      async () => {
        const kid = await family("Oona Fixture", "Odd", { seconds: 900 });
        const word = (
          tab: string,
          seq: number,
          activity: string,
          active: boolean,
          since?: number | null,
        ) =>
          call(
            "POST",
            `${rewards(kid.learnerId)}/session/check-in`,
            kid.parent,
            {
              activity,
              active,
              tab,
              seq,
              ...(since == null ? {} : { since }),
            },
          );
        const held = async () =>
          (
            await db.query(
              "SELECT activity,active,tab_id FROM amp_reward_sessions WHERE learner_id=$1 AND ended_at IS NULL",
              [kid.learnerId],
            )
          ).rows[0] as { activity: string; active: boolean; tab_id: string };
        // The hub's page opens the market; its answer says since when it
        // holds it.
        const opened = await call(
          "POST",
          `${rewards(kid.learnerId)}/session`,
          kid.parent,
          { activity: "hub", tab: "hub-page", seq: 1 },
        );
        assert.equal(opened.statusCode, 200, opened.body);
        const first = opened.json().session.heldSince as number | undefined;
        // Its next tick (the learner is there) is on its way when the game
        // opens in a newer page, which reads the state as it loads.
        const read = await call("GET", rewards(kid.learnerId), kid.parent);
        assert.equal(read.json().session.heldSince, first);
        // The game loading: away, from a tab that does not hold the
        // session. Then the game connects: the learner is here, in the
        // game, and the newer page takes the session.
        const loading = await word(
          "game-page",
          1,
          "game:canyon-run",
          false,
          first,
        );
        const here = await word("game-page", 2, "game:canyon-run", true, first);
        assert.equal(here.statusCode, 200, here.body);
        assert.equal(here.json().session.activity, "game:canyon-run");
        // Now the hub's tick lands, said before the game's page took the
        // session: it changes nothing.
        const stale = await word("hub-page", 2, "hub", true, first);
        assert.equal(stale.statusCode, 200, stale.body);
        assert.deepEqual(await held(), {
          activity: "game:canyon-run",
          active: true,
          tab_id: "game-page",
        });
        // Each answer said what it did, and when the session was taken.
        assert.equal(typeof first, "number");
        assert.equal(loading.statusCode, 200, loading.body);
        assert.equal(loading.json().counted, false);
        assert.equal(here.json().counted, undefined);
        const taken = here.json().session.heldSince as number;
        assert.ok(taken >= first!);
        assert.equal(stale.json().counted, false);
        assert.equal(stale.json().session.heldSince, taken);
        // So the game's own words go on counting: paused, the learner is
        // away (no time spent, and the visit closes past the resume window
        // as it should, not on the hub's word).
        const paused = await word(
          "game-page",
          3,
          "game:canyon-run",
          false,
          taken,
        );
        assert.equal(paused.json().counted, undefined);
        assert.deepEqual(await held(), {
          activity: "game:canyon-run",
          active: false,
          tab_id: "game-page",
        });
        // The hub's page coming back to the screen is a new word: said
        // after it saw the game's page take the session, it takes it back.
        const back = await word("hub-page", 3, "hub", true, taken);
        assert.equal(back.json().session.activity, "hub");
        assert.deepEqual(await held(), {
          activity: "hub",
          active: true,
          tab_id: "hub-page",
        });
        await end(kid);
      },
    );

    // ─── What a lie can buy (docs/rewards.md, "What the meter charges") ──
    const funRate = DEFAULT_VALUES["burn.funGame"];
    const near = (actual: number, expected: number, message: string) =>
      assert.ok(
        Math.abs(actual - expected) <= 1,
        `${message}: ${actual}, expected ${expected}`,
      );

    await t.test(
      "a problem never buys play: a word that the learner is here, from any page, ends its hold",
      async () => {
        const kid = await family("Abel Fixture", "Ada", { seconds: 3000 });
        await play(kid);
        // Opened from the console, the game never paused: the page goes on
        // saying the learner is here.
        assert.equal((await openProblem(kid)).json().ok, true);
        const before = (await visitOf(kid.learnerId))!.charged;
        await checkIn(kid, "game:canyon-run");
        await ago(kid.learnerId, 60);
        await checkIn(kid, "game:canyon-run");
        const after = (await visitOf(kid.learnerId))!;
        near(
          after.charged - before,
          60 * funRate,
          "a minute of play is charged",
        );
        assert.equal(after.problem_opened_at, null, "the hold is over");
        // Nothing open now: the game may ask again.
        assert.equal(
          (
            await call("GET", `${games(kid.learnerId)}/canyon-run`, kid.parent)
          ).json().problems.open,
          false,
        );
      },
    );

    await t.test(
      "a second window in the game takes the visit and ends the first window's hold",
      async () => {
        const kid = await family("Bina Fixture", "Bo", { seconds: 3000 });
        await play(kid);
        assert.equal((await openProblem(kid)).json().ok, true);
        // The first window works the problem (away); the second plays.
        await say(kid, "tab-a", "game:canyon-run", false);
        const taken = await say(kid, "tab-b", "game:canyon-run", true);
        assert.equal(taken.json().counted, undefined, taken.body);
        const before = (await visitOf(kid.learnerId))!.charged;
        await ago(kid.learnerId, 60);
        await say(kid, "tab-b", "game:canyon-run", true);
        const after = (await visitOf(kid.learnerId))!;
        assert.equal(after.tab_id, "tab-b");
        near(after.charged - before, 60 * funRate, "the second window pays");
        assert.equal(after.problem_opened_at, null);
      },
    );

    await t.test(
      "a problem left open by a page that closed is no longer open once its time is up",
      async () => {
        const kid = await family("Cleo Fixture", "Cy", { seconds: 3000 });
        await play(kid);
        assert.equal((await openProblem(kid)).json().ok, true);
        // The page closed over the overlay; its time is up.
        await db.query(
          "UPDATE amp_reward_sessions SET problem_opened_at=problem_opened_at-make_interval(secs=>$2) WHERE learner_id=$1 AND ended_at IS NULL",
          [kid.learnerId, DEFAULT_VALUES["games.problemMaxSeconds"] + 1],
        );
        const game = await call(
          "GET",
          `${games(kid.learnerId)}/canyon-run`,
          kid.parent,
        );
        assert.equal(game.json().problems.open, false);
        const again = await openProblem(kid);
        assert.equal(again.json().ok, true, again.body);
      },
    );

    await t.test(
      "problems closed with no answer: a few are given back, then each counts toward the cap",
      async () => {
        const kid = await family("Dov Fixture", "Dee", { seconds: 3000 });
        await play(kid);
        const kept = DEFAULT_VALUES["games.unansweredGivenBack"];
        const cap = DEFAULT_VALUES["games.maxProblemsPerSession"];
        for (let i = 0; i <= kept; i++) {
          assert.equal((await openProblem(kid)).json().ok, true, `ask ${i}`);
          const closed = await closeProblem(kid);
          assert.equal(
            closed.json().problems.cap,
            i < kept ? cap : cap - 1,
            `close ${i + 1}`,
          );
        }
      },
    );

    await t.test(
      "away is free only so long in a day: past it, an open game's away time is charged at its rate",
      async () => {
        const kid = await family("Ema Fixture", "Eli", { seconds: 5000 });
        await play(kid);
        const budget = DEFAULT_VALUES["games.awaySecondsPerDay"];
        // Away for 100 s, a word that the learner is here, away again: the
        // console's way to play for nothing.
        const rounds = Math.ceil(budget / 100) + 2;
        const before = (await visitOf(kid.learnerId))!.charged;
        for (let i = 0; i < rounds; i++) {
          await checkIn(kid, "game:canyon-run", false);
          await ago(kid.learnerId, 100);
          await checkIn(kid, "game:canyon-run");
        }
        const after = (await visitOf(kid.learnerId))!.charged;
        near(
          after - before,
          (rounds * 100 - budget) * funRate,
          "away past the day's allowance is play",
        );
      },
    );

    await t.test(
      "a missing check-in while the learner was here is charged in full, up to the resume window",
      async () => {
        const kid = await family("Fia Fixture", "Fen", { seconds: 5000 });
        await play(kid);
        const before = (await visitOf(kid.learnerId))!.charged;
        await ago(kid.learnerId, 110);
        await checkIn(kid, "game:canyon-run");
        near(
          (await visitOf(kid.learnerId))!.charged - before,
          110 * funRate,
          "110 s of play, not the lapse window",
        );
        // Gone past the resume window: the visit closes, charged that window.
        const charged = (await visitOf(kid.learnerId))!.charged;
        await ago(kid.learnerId, 200);
        assert.equal(
          (await checkIn(kid, "game:canyon-run")).json().session,
          null,
        );
        const spent = (await ledger(kid.learnerId)).find(
          (row) => row.reason === "market",
        )!;
        near(
          -spent.amount,
          Math.floor(
            charged + DEFAULT_VALUES["session.resumeSeconds"] * funRate,
          ),
          "the visit's row",
        );
      },
    );

    await t.test(
      "opening and closing a problem on a paused visit charges the gap first",
      async () => {
        const kid = await family("Gus Fixture", "Gil", { seconds: 5000 });
        await play(kid);
        const before = (await visitOf(kid.learnerId))!.charged;
        await ago(kid.learnerId, 60);
        assert.equal((await openProblem(kid)).json().ok, true);
        near(
          (await visitOf(kid.learnerId))!.charged - before,
          60 * funRate,
          "the minute before the ask",
        );
        // Working the problem, then silent past the lapse window, then closed.
        await checkIn(kid, "game:canyon-run", false);
        const held = (await visitOf(kid.learnerId))!.charged;
        await ago(kid.learnerId, 60);
        await closeProblem(kid);
        near(
          (await visitOf(kid.learnerId))!.charged,
          held,
          "a problem's minute costs nothing",
        );
        await checkIn(kid, "game:canyon-run");
        const running = (await visitOf(kid.learnerId))!.charged;
        await ago(kid.learnerId, 60);
        await openProblem(kid);
        near(
          (await visitOf(kid.learnerId))!.charged - running,
          60 * funRate,
          "the minute of play before the next ask",
        );
      },
    );

    await t.test(
      "a hub window cannot take a visit from a game page that is checking in",
      async () => {
        const kid = await family("Hal Fixture", "Hu", { seconds: 5000 });
        await play(kid);
        const hub = await say(kid, "tab-b", "hub", true);
        assert.equal(hub.json().counted, false, hub.body);
        assert.equal(
          (await visitOf(kid.learnerId))!.activity,
          "game:canyon-run",
        );
        // The game page went quiet past one check-in: the hub takes it.
        await ago(kid.learnerId, DEFAULT_VALUES["session.checkInSeconds"] + 1);
        const later = await say(kid, "tab-b", "hub", true);
        assert.equal(later.json().counted, undefined, later.body);
        assert.equal((await visitOf(kid.learnerId))!.activity, "hub");
        // The child went back to the game's tab, then to the hub's: the game's
        // page says it left, and the hub takes the visit at once.
        await say(kid, "tab-a", "game:canyon-run", true);
        await say(kid, "tab-a", "game:canyon-run", false);
        const back = await say(kid, "tab-b", "hub", true);
        assert.equal(back.json().counted, undefined, back.body);
        assert.equal((await visitOf(kid.learnerId))!.activity, "hub");
      },
    );

    await t.test(
      "two releases with different defaults serve one visit: it keeps one id; an adult's change still splits it",
      async () => {
        const kid = await family("Ivy Fixture", "Ian", { seconds: 5000 });
        await play(kid);
        const first = (await visitOf(kid.learnerId))!.id;
        /** A release whose code has another default for one variable. */
        class OtherRelease extends RewardStore {
          override async context() {
            const context = await super.context();
            return (
              context && {
                ...context,
                values: {
                  ...context.values,
                  "games.dailyAwardSeconds":
                    context.values["games.dailyAwardSeconds"] + 1,
                },
              }
            );
          }
        }
        for (let i = 0; i < 6; i++) {
          const store =
            i % 2
              ? new RewardStore(db, kid.learnerId, "all")
              : new OtherRelease(db, kid.learnerId, "all");
          await store.checkIn({
            activity: "game:canyon-run",
            active: true,
            tab: "tab-a",
            seq: ++said,
          });
          assert.equal(
            (await visitOf(kid.learnerId))!.id,
            first,
            `check-in ${i + 1} on the ${i % 2 ? "new" : "old"} release`,
          );
        }
        // An adult's change is a change of terms.
        const changed = await call("POST", settings(kid.classId), kid.parent, {
          dials: { "limit.dailySeconds": 3600 },
        });
        assert.equal(changed.statusCode, 200, changed.body);
        await checkIn(kid, "game:canyon-run");
        assert.notEqual((await visitOf(kid.learnerId))!.id, first);
        assert.equal(
          (
            await db.query(
              "SELECT end_reason FROM amp_reward_sessions WHERE id=$1",
              [first],
            )
          ).rows[0].end_reason,
          "terms",
        );
      },
    );

    // ─── An adult's choice of games ─────────────────────────────────────
    type Adult = { parent: string; classId: string };
    const choices = (adult: Adult, credential = adult.parent) =>
      call("GET", `${settings(adult.classId)}/games`, credential);
    const turn = (
      adult: Adult,
      gameId: string,
      on: boolean,
      credential = adult.parent,
    ) =>
      call("POST", `${settings(adult.classId)}/games/${gameId}`, credential, {
        on,
      });
    const shelfIds = async (kid: Kid) => {
      const shelfOf = await call("GET", games(kid.learnerId), kid.parent);
      assert.equal(shelfOf.statusCode, 200, shelfOf.body);
      return (shelfOf.json().games as { id: string }[]).map(({ id }) => id);
    };
    const save = (kid: Kid, level: number, base: number) =>
      call("PUT", `${games(kid.learnerId)}/canyon-run/save`, kid.parent, {
        data: { level },
        base,
      });
    /** Every way into a game, and what it answers. */
    const ways = (kid: Kid): [string, () => ReturnType<typeof call>][] => [
      [
        "its page",
        () => call("GET", `${games(kid.learnerId)}/canyon-run`, kid.parent),
      ],
      ["its start", () => start(kid, "game:canyon-run")],
      [
        "its save read",
        () =>
          call("GET", `${games(kid.learnerId)}/canyon-run/save`, kid.parent),
      ],
      ["a save", () => save(kid, 9, 1)],
      ["a spend", () => spend(kid, "wheels-gold")],
      ["an award", () => award(kid, "first-flip")],
      ["a problem", () => openProblem(kid)],
    ];
    const refused = async (
      [name, ask]: [string, () => ReturnType<typeof call>],
      note = "",
    ) => {
      const reply = await ask();
      assert.equal(reply.statusCode, 404, `${name} ${note}: ${reply.body}`);
      assert.equal(reply.json().error, "game-not-found", `${name} ${note}`);
    };

    await t.test(
      "an adult who does nothing sees every game on; one turned off is gone from the shelf and refused every way in",
      async () => {
        const kid = await family("Ada Fixture", "Abe", { seconds: 5000 });
        const listed = await choices(kid);
        assert.equal(listed.statusCode, 200, listed.body);
        assert.deepEqual(listed.json(), {
          games: ["canyon-run", "sum-garden"].map((id) => ({
            id,
            title: `Game ${id}`,
            line: "A made-up game.",
            image: `/api/arcade/${id}/${files.hashes[id]}/media/card.webp`,
            on: true,
            leftOff: [],
          })),
        });
        await play(kid);
        assert.equal((await spend(kid, "paint-lime")).json().ok, true);
        assert.equal((await save(kid, 4, 0)).json().ok, true);
        await end(kid);

        const off = await turn(kid, "canyon-run", false);
        assert.equal(off.statusCode, 200, off.body);
        assert.deepEqual(off.json(), { id: "canyon-run", on: false });
        assert.deepEqual(
          (await choices(kid))
            .json()
            .games.map((game: { on: boolean }) => game.on),
          [false, true],
        );
        assert.deepEqual(await shelfIds(kid), ["sum-garden"]);
        await ago(kid.learnerId, 3600);
        for (const way of ways(kid)) await refused(way, "with no visit");
        // From the hub, and from another game: still no way in, and the
        // visit they are in goes on.
        await start(kid, "hub");
        for (const way of ways(kid)) await refused(way, "from the hub");
        await refused(["a check-in", () => checkIn(kid, "game:canyon-run")]);
        assert.equal((await visitOf(kid.learnerId))!.activity, "hub");
        await play(kid, "sum-garden");
        await refused(["a check-in", () => checkIn(kid, "game:canyon-run")]);
        assert.equal(
          (await visitOf(kid.learnerId))!.activity,
          "game:sum-garden",
        );
        // Another family's child still has it.
        const other = await family("Bea Fixture", "Bo");
        assert.deepEqual(await shelfIds(other), ["canyon-run", "sum-garden"]);

        // Off deleted nothing: on again, what was bought and saved is there.
        await end(kid);
        assert.equal((await turn(kid, "canyon-run", true)).statusCode, 200);
        assert.deepEqual(await shelfIds(kid), ["canyon-run", "sum-garden"]);
        const back = await call(
          "GET",
          `${games(kid.learnerId)}/canyon-run`,
          kid.parent,
        );
        assert.deepEqual(back.json().owned, ["paint-lime"]);
        const kept = await call(
          "GET",
          `${games(kid.learnerId)}/canyon-run/save`,
          kid.parent,
        );
        assert.deepEqual(kept.json().save, { data: { level: 4 }, revision: 1 });
      },
    );

    await t.test(
      "a game turned off while it is played runs to the end of that visit, its last save kept; then there is no way back in",
      async () => {
        const kid = await family("Cal Fixture", "Cy", { seconds: 5000 });
        await play(kid);
        assert.equal((await save(kid, 1, 0)).json().ok, true);
        assert.equal((await turn(kid, "canyon-run", false)).statusCode, 200);
        // The visit under way keeps everything: the meter, a reload of the
        // page, a spend, an award, a problem and saves.
        await ago(kid.learnerId, 30);
        const on = await checkIn(kid, "game:canyon-run");
        assert.equal(on.statusCode, 200, on.body);
        assert.equal(on.json().session.activity, "game:canyon-run");
        assert.equal(
          (await call("GET", `${games(kid.learnerId)}/canyon-run`, kid.parent))
            .statusCode,
          200,
        );
        assert.equal((await start(kid, "game:canyon-run")).statusCode, 200);
        assert.equal((await spend(kid, "paint-lime")).json().ok, true);
        assert.equal((await award(kid, "first-flip")).json().ok, true);
        assert.equal((await openProblem(kid)).json().ok, true);
        assert.equal((await closeProblem(kid)).statusCode, 200);
        assert.equal((await save(kid, 2, 1)).json().ok, true);
        // Its card is gone from the shelf already.
        assert.deepEqual(await shelfIds(kid), ["sum-garden"]);
        // Leaving for the hub, the hub's word lands before the game's last
        // save: the save is kept.
        assert.equal((await checkIn(kid, "hub")).statusCode, 200);
        assert.equal((await save(kid, 3, 2)).json().ok, true);
        for (const way of ways(kid).filter(([name]) => name !== "a save"))
          await refused(way, "after leaving it");
        // The visit over, past its resume window: no save either.
        await end(kid);
        await ago(kid.learnerId, 3600);
        for (const way of ways(kid)) await refused(way, "after the visit");
        assert.deepEqual(
          (
            await db.query(
              "SELECT data FROM amp_game_saves WHERE learner_id=$1",
              [kid.learnerId],
            )
          ).rows,
          [{ data: { level: 3 } }],
        );
      },
    );

    await t.test(
      "a visit left in a game that was turned off, gone past resuming, is over: no way back in",
      async () => {
        const kid = await family("Dee Fixture", "Dov", { seconds: 5000 });
        await play(kid);
        await turn(kid, "canyon-run", false);
        await ago(kid.learnerId, 3600);
        for (const way of ways(kid)) await refused(way);
        // A page still open on it hears that its visit is over, as ever.
        const late = await checkIn(kid, "game:canyon-run");
        assert.equal(late.statusCode, 200, late.body);
        assert.equal(late.json().session, null);
      },
    );

    await t.test(
      "one child left off one game: the others keep it, and a class's off holds over a child's on",
      async () => {
        const kid = await family("Eli Fixture", "Eve", { seconds: 5000 });
        const second = await call("POST", "/api/v1/learners", kid.parent, {
          name: "Emi",
          birthYear: 2018,
        });
        assert.equal(second.statusCode, 201, second.body);
        const sibling = { ...kid, learnerId: second.json().id as string };
        const personOf = async (learnerId: string) =>
          (
            await db.query("SELECT id FROM amp_people WHERE learner_id=$1", [
              learnerId,
            ])
          ).rows[0].id as string;
        const person = await personOf(kid.learnerId);
        const leave = (leftOff: boolean, student = person) =>
          call(
            "POST",
            `${settings(kid.classId)}/games/canyon-run/students/${student}`,
            kid.parent,
            { leftOff },
          );
        const left = await leave(true);
        assert.equal(left.statusCode, 200, left.body);
        assert.deepEqual(left.json(), {
          id: "canyon-run",
          student: person,
          leftOff: true,
        });
        // Twice is once.
        assert.equal((await leave(true)).statusCode, 200);
        const row = (await choices(kid)).json().games[0];
        assert.equal(row.on, true);
        assert.deepEqual(row.leftOff, [person]);
        assert.deepEqual(await shelfIds(kid), ["sum-garden"]);
        assert.deepEqual(await shelfIds(sibling), ["canyon-run", "sum-garden"]);
        await refused(["its start", () => start(kid, "game:canyon-run")]);
        // Off for the family, back for the child: still off.
        await turn(kid, "canyon-run", false);
        assert.equal((await leave(false)).statusCode, 200);
        assert.deepEqual(await shelfIds(kid), ["sum-garden"]);
        await turn(kid, "canyon-run", true);
        assert.deepEqual(await shelfIds(kid), ["canyon-run", "sum-garden"]);
        // Only a child of this family.
        const other = await family("Fay Fixture", "Flo");
        assert.equal(
          (await leave(true, await personOf(other.learnerId))).statusCode,
          404,
        );
      },
    );

    await t.test(
      "only the class's own adults choose, only a game on the shelf, only where rewards are open",
      async () => {
        const kid = await family("Gil Fixture", "Gus");
        const other = await family("Hal Fixture", "Hope");
        for (const reply of [
          await choices(kid, other.parent),
          await turn(kid, "canyon-run", false, other.parent),
          await turn(kid, "not-a-game", false),
        ])
          assert.equal(reply.statusCode, 404, reply.body);
        assert.equal(
          (
            await call(
              "POST",
              `${settings(kid.classId)}/games/canyon-run`,
              kid.parent,
              { on: false, everywhere: true },
            )
          ).statusCode,
          400,
        );
        const { app: closed } = await server(new Set([randomUUID()]), shelf);
        for (const [method, path, body] of [
          ["GET", "/games", undefined],
          ["POST", "/games/canyon-run", { on: false }],
        ] as const)
          assert.equal(
            (
              await call(
                method,
                `${settings(kid.classId)}${path}`,
                kid.parent,
                body,
                closed,
              )
            ).statusCode,
            404,
            path,
          );
        assert.equal(
          (
            await db.query(
              "SELECT count(*)::int AS n FROM amp_reward_game_choices WHERE class_id=$1",
              [kid.classId],
            )
          ).rows[0].n,
          0,
        );
      },
    );

    await t.test(
      "what a learner bought and saved in a game is in the family's export and goes with deletion",
      async () => {
        const kid = await family("Xan Fixture", "Xia", { seconds: 900 });
        await play(kid);
        assert.equal((await spend(kid, "paint-lime")).json().ok, true);
        await call(
          "PUT",
          `${games(kid.learnerId)}/canyon-run/save`,
          kid.parent,
          { data: { level: 4 }, base: 0 },
        );
        // What the family's adult chose about games, for all and for one.
        await turn(kid, "sum-garden", false);
        const person = (
          await db.query("SELECT id FROM amp_people WHERE learner_id=$1", [
            kid.learnerId,
          ])
        ).rows[0].id as string;
        await call(
          "POST",
          `${settings(kid.classId)}/games/canyon-run/students/${person}`,
          kid.parent,
          { leftOff: true },
        );
        const families = new FamilyRepository(db);
        let exported = "";
        for await (const chunk of families.export(kid.parent))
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
        const purchase = lines.find((line) => line.type === "game-purchase");
        assert.equal(purchase?.data.sku, "paint-lime");
        const saved = lines.find((line) => line.type === "game-save");
        assert.deepEqual(saved?.data.data, { level: 4 });
        assert.deepEqual(
          lines
            .filter((line) => line.type === "game-choice")
            .map(({ data }) => [data.gameId, data.learnerId, data.allowed]),
          [
            ["canyon-run", kid.learnerId, false],
            ["sum-garden", null, false],
          ],
        );
        await end(kid);
        await families.deleteLearning(kid.parent, kid.learnerId);
        for (const table of ["amp_game_purchases", "amp_game_saves"])
          assert.equal(
            (
              await db.query(
                `SELECT count(*)::int AS n FROM ${table} WHERE learner_id=$1`,
                [kid.learnerId],
              )
            ).rows[0].n,
            0,
            table,
          );
        // The child's own choice goes with them; the family's stays theirs.
        assert.deepEqual(
          (
            await db.query(
              "SELECT game_id,person_id FROM amp_reward_game_choices WHERE class_id=$1",
              [kid.classId],
            )
          ).rows,
          [{ game_id: "sum-garden", person_id: null }],
        );
      },
    );
  },
);
