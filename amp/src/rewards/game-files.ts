import { extname } from "node:path";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { GAME_SANDBOX, gamePolicy } from "../arcade-kit/host.ts";
import { GAME_FILES, shelfPath, type Shelf } from "./shelf.js";

/**
 * A game's own files (arcade kit README, "What a host must do", 1), from the
 * shelf, at `/api/arcade/<id>/<hash>/<file>`. Every file carries the game
 * policy for that directory at each origin AMP is served at: its scripts,
 * styles, media and fetches may come from that directory and nowhere else,
 * so a game cannot reach AMP's API or the network. A refusal carries a
 * policy that allows nothing. The frame is sandboxed
 * with an opaque origin (`mountGame`), so its module scripts are
 * cross-origin requests: every file allows any origin to read it and any
 * page to embed it, and none reads a cookie or a credential. A hashed path
 * names one build forever: cached for a year, immutable. Nothing else is
 * on the path: no listing, no other game's file, no way out of the shelf.
 */
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

/** A refusal's policy: nothing may load, sandboxed as a game is. */
export const REFUSED_POLICY = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  `sandbox ${GAME_SANDBOX}`,
].join("; ");

/** A year: a hashed path never changes. */
const IMMUTABLE = "public, max-age=31536000, immutable";

/**
 * The origins a game's policy names: every origin AMP is served at, never
 * one guessed from the request (behind proxies the request's own host is
 * not the browser's). With none configured (development and tests), the
 * request's own.
 */
export function gameOrigins(
  request: Pick<FastifyRequest, "protocol" | "host">,
  origins: readonly string[],
): string[] {
  if (origins.length === 0) return [`${request.protocol}://${request.host}`];
  return [...new Set(origins.map((origin) => new URL(origin).origin))];
}

export function registerGameFiles(
  app: FastifyInstance,
  options: { shelf: Shelf; origins: readonly string[] },
) {
  const games = new Map(
    options.shelf.games.map((game) => [game.manifest.id, game]),
  );
  app.get(`${GAME_FILES}/*`, async (request, reply: FastifyReply) => {
    const path = (request.params as { "*": string })["*"];
    const named = shelfPath(path);
    const game = named ? games.get(named.id) : undefined;
    const body =
      named && game?.hash === named.hash
        ? await options.shelf.files.read(path)
        : null;
    reply
      .header("Access-Control-Allow-Origin", "*")
      .header("Cross-Origin-Resource-Policy", "cross-origin");
    if (!named || !body)
      return reply
        .code(404)
        .header("Content-Security-Policy", REFUSED_POLICY)
        .header("Content-Type", TYPES[".txt"])
        .send("Not on the shelf");
    // The game's own directory at each origin AMP is served at.
    const directory = `${GAME_FILES}/${named.id}/${named.hash}/`;
    reply.header(
      "Content-Security-Policy",
      gamePolicy(
        gameOrigins(request, options.origins).map(
          (origin) => `${origin}${directory}`,
        ),
      ),
    );
    // Only the request's own origin makes the policy differ by request.
    if (options.origins.length === 0) reply.header("Vary", "Host");
    return reply
      .header("Cache-Control", IMMUTABLE)
      .header(
        "Content-Type",
        TYPES[extname(named.file).toLowerCase()] ?? "application/octet-stream",
      )
      .send(body);
  });
}
