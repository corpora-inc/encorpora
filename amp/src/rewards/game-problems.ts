import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Authenticator } from "../server/auth.js";
import {
  batchInputSchema,
  serveBatch,
  type ServeOptions,
} from "../server/practice-serve.js";
import {
  ApiError,
  type GameContext,
  type LearnerTransaction,
  type Repository,
} from "../server/repository.js";
import { gameContextSchema } from "./game-context.js";

/**
 * A problem inside a game (docs/rewards.md, "A problem inside a game"): a
 * game paused for a problem gets the learner's next practice problem, the
 * one practice would serve next (the open one, while it is unanswered), by
 * practice's own planner (`serveBatch`). Nothing about it is smaller or
 * easier, and nothing grades it here: the answer goes through practice's
 * own answer route, naming the game, and counts as practice counts it.
 *
 * The problem is marked with the game and session that asked
 * (`SavedProblem.gameOffer`), so an answer that names them is known to have
 * been asked there, and only such an answer pays a game's rate.
 */
export type GameAsk = Omit<GameContext, "kind"> & { learnerId: string };

/** Why no problem was offered: a word the page shows as unavailable. */
export type GameProblemRefusal = string;

/**
 * Whether a game may ask for a problem now, and its count of those asked:
 * the game session's own rules (`games.problemsAllowed`,
 * `games.maxProblemsPerSession`), which the game host's sessions keep.
 * Absent: no game may ask.
 */
export type GameProblemGate = {
  /** Null to offer one; otherwise why not. Runs in the learner's locked
   * transaction, after rewards are known to be on for them. */
  allow(
    tx: LearnerTransaction,
    ask: GameAsk,
  ): Promise<GameProblemRefusal | null>;
  /** Told once a problem is offered: a new one, or the open one again
   * (`resumed`). */
  offered?(
    tx: LearnerTransaction,
    ask: GameAsk & { problemId: string; resumed: boolean },
  ): Promise<void>;
};

/**
 * The arcade's rule, wherever rewards are offered: a game gets a problem
 * only while the reward store has one open for it (`openGameProblem`, which
 * holds the adult's switch, the visit's cap and one at a time), in the
 * learner's open visit, and `sessionId` names that visit. So a problem in a
 * game's context, and a game's rate for its answer, come only through it.
 */
export const arcadeProblemGate: GameProblemGate = {
  allow: async (tx, ask) =>
    (await tx.rewards?.().gameProblemOpen(ask.gameId, ask.sessionId))
      ? null
      : "not-offered",
};

/** The stand-in game of the development view (features/practice-overlay):
 * offered only where the server runs for development. */
export const STAND_IN_GAME = "stand-in";
export const standInGate: GameProblemGate = {
  allow: async (_tx, ask) =>
    ask.gameId === STAND_IN_GAME ? null : "not-offered",
};

/** A development server: the development view's stand-in game by its own
 * rule, every real game by the arcade's. */
export const developmentGate: GameProblemGate = {
  allow: (tx, ask) =>
    ask.gameId === STAND_IN_GAME
      ? standInGate.allow(tx, ask)
      : arcadeProblemGate.allow(tx, ask),
};

export const gameProblemInputSchema = z.strictObject({
  gameId: gameContextSchema.shape.gameId,
  sessionId: gameContextSchema.shape.sessionId,
  resumeProblemId: batchInputSchema.shape.resumeProblemId,
  responseCapabilities: batchInputSchema.shape.responseCapabilities,
  figureCapabilities: batchInputSchema.shape.figureCapabilities,
});
export type GameProblemInput = z.infer<typeof gameProblemInputSchema>;

/** What a game's ask is answered with: practice's own batch of one, with
 * the game it was offered in, or why there is none. */
export type GameProblemOffer =
  | (Awaited<ReturnType<typeof serveBatch>> & { game: GameContext })
  | { unavailable: GameProblemRefusal };

/** Where practice itself stops serving (`serveBatch`'s refusals). */
const PRACTICE_PAUSES = new Set(["free-allowance-complete", "trial-complete"]);

/** Answers a game's ask in the learner's transaction. */
export async function offerGameProblem(
  tx: LearnerTransaction,
  learnerId: string,
  input: GameProblemInput,
  options: ServeOptions & { gate?: GameProblemGate },
): Promise<GameProblemOffer> {
  const ask: GameAsk = {
    learnerId,
    gameId: input.gameId,
    sessionId: input.sessionId,
  };
  if (!(await tx.rewards?.().on())) return { unavailable: "rewards-off" };
  if (!options.gate) return { unavailable: "not-offered" };
  const refused = await options.gate.allow(tx, ask);
  if (refused) return { unavailable: refused };
  let batch: Awaited<ReturnType<typeof serveBatch>>;
  try {
    batch = await serveBatch(
      tx,
      learnerId,
      {
        ...(input.resumeProblemId
          ? { resumeProblemId: input.resumeProblemId }
          : {}),
        count: 1,
        responseCapabilities: input.responseCapabilities,
        figureCapabilities: input.figureCapabilities,
      },
      options,
    );
  } catch (error) {
    // Practice pauses here too (the free problems used, a trial's end):
    // the game is told there is none. Anything else is a fault.
    if (error instanceof ApiError && PRACTICE_PAUSES.has(error.message))
      return { unavailable: error.message };
    throw error;
  }
  const problemId = batch.problems[0]!.id;
  const saved = await tx.problem(problemId);
  if (!saved) throw new Error("A served problem was not saved");
  const game: GameContext = {
    kind: "game",
    gameId: ask.gameId,
    sessionId: ask.sessionId,
  };
  saved.gameOffer = { ...game, offeredAt: new Date().toISOString() };
  await tx.saveProblem(saved);
  await options.gate.offered?.(tx, {
    ...ask,
    problemId,
    resumed: problemId === input.resumeProblemId,
  });
  return { ...batch, game };
}

/**
 * `POST /api/v1/learners/:learnerId/rewards/game-problem`, for whoever may
 * practice as the learner. Rewards offered nowhere (`AMP_REWARDS` unset):
 * not found, before anything is read.
 */
export function registerGameProblemRoute(
  app: FastifyInstance,
  options: {
    repository: Repository;
    parent: Authenticator;
    serve: ServeOptions;
    gate?: GameProblemGate;
  },
) {
  const params = z.strictObject({ learnerId: z.uuid() });
  app.post(
    "/api/v1/learners/:learnerId/rewards/game-problem",
    async (request) => {
      if (!options.repository.rewardsOffered)
        throw new ApiError(404, "Not found");
      const account = await options.parent(request);
      const { learnerId } = params.parse(request.params);
      const input = gameProblemInputSchema.parse(request.body ?? {});
      return options.repository.transaction(account, learnerId, (tx) =>
        offerGameProblem(tx, learnerId, input, {
          ...options.serve,
          gate: options.gate,
        }),
      );
    },
  );
}
