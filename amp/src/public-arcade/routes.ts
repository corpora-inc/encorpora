import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { automatedClient } from "../analytics/automated-client.js";
import { onPublicShelf } from "../arcade-kit/manifest.ts";
import { GAME_FILES, type Shelf } from "../rewards/shelf.js";
import {
  ASKS,
  AVATAR_MAKER,
  COUNTED,
  COUNTS_PATH,
  HUB,
  SHELF_PATH,
  type PublicShelf,
} from "./contracts.js";

/**
 * The public arcade's two requests (docs/public-arcade.md). Playing signed
 * out needs no more of the server: which build of each game to frame, and a
 * place to count. Neither reads a cookie, a token or a learner, and neither
 * writes one. The games' files are the arcade's own (rewards/game-files.ts).
 */

/** A minute in a browser's cache: a new build reaches a new page soon, and a
 * busy page asks once. */
const SHELF_CACHE = "public, max-age=60";
/** Counts a minute from one address: a page sends a handful. */
const COUNT_RATE_LIMIT = 120;
/** Connections the open count may hold at once, so a flood of them never
 * starves learning or billing of the shared pool (analytics/routes.ts). */
const COUNT_MAX_IN_FLIGHT = 2;

/** The shelf with only what the web may play. */
export const publicShelf = (shelf: Shelf): Shelf => ({
  files: shelf.files,
  games: shelf.games.filter((game) => onPublicShelf(game.manifest)),
});

export function registerPublicArcade(
  app: FastifyInstance,
  options: { shelf: Shelf; earns: boolean; pool?: Pool },
) {
  const { games } = publicShelf(options.shelf);
  const body: PublicShelf = {
    games: games.map((game) => ({
      manifest: game.manifest,
      entry: `${GAME_FILES}/${game.entry}`,
    })),
    earns: options.earns,
  };
  app.get(SHELF_PATH, async (_request, reply) =>
    reply.header("Cache-Control", SHELF_CACHE).send(body),
  );

  const { pool } = options;
  if (!pool) return;
  const count = z.strictObject({
    page: z.enum([HUB, AVATAR_MAKER, ...games.map((game) => game.manifest.id)]),
    what: z.enum(COUNTED),
    ask: z.enum(ASKS).optional(),
  });
  let inFlight = 0;
  app.post(
    COUNTS_PATH,
    {
      bodyLimit: 256,
      config: {
        rateLimit: {
          max: COUNT_RATE_LIMIT,
          timeWindow: "1 minute",
          keyGenerator: (request) => `arcade-counts:${request.ip}`,
        },
      },
    },
    async (request, reply) => {
      const parsed = count.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: "invalid_count" });
      // A crawler opening a page is not a visitor.
      if (automatedClient(request.ip, request.headers["user-agent"]))
        return reply.code(204).send();
      if (inFlight >= COUNT_MAX_IN_FLIGHT)
        return reply.code(503).send({ error: "counts_busy" });
      inFlight++;
      try {
        await pool.query(
          `INSERT INTO amp_public_arcade_counts AS c(day,page,what,ask,n)
           VALUES((now() AT TIME ZONE 'UTC')::date,$1,$2,$3,1)
           ON CONFLICT(day,page,what,ask) DO UPDATE SET n=c.n+1`,
          [parsed.data.page, parsed.data.what, parsed.data.ask ?? ""],
        );
      } finally {
        inFlight--;
      }
      return reply.code(204).send();
    },
  );
}
