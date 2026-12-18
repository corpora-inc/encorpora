import { extname } from "node:path";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { gamePolicy } from "../arcade-kit/host.ts";
import { GAME_FILES, shelfPath, type Shelf } from "./shelf.js";

/**
 * A game's own files (arcade kit README, "What a host must do", 1), from the
 * shelf, at `/api/arcade/<id>/<hash>/<file>`. Every response, a refusal
 * included, carries the game policy for that directory: its scripts,
 * styles, media and fetches may come from that directory and nowhere else,
 * so a game cannot reach AMP's API or the network. The frame is sandboxed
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

/** A year: a hashed path never changes. */
const IMMUTABLE = "public, max-age=31536000, immutable";

/** The origin a game's policy names: the request's, when it is one AMP is
 * served at, else the first of them. With none configured (development and
 * tests), the request's own. */
export function gameOrigin(
  request: Pick<FastifyRequest, "protocol" | "host">,
  origins: readonly string[],
): string {
  const asked = `${request.protocol}://${request.host}`;
  if (origins.length === 0 || origins.includes(asked)) return asked;
  return origins[0]!;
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
    const origin = gameOrigin(request, options.origins);
    // The game's own directory, or, for a path that names none, a policy
    // that allows nothing.
    const base = named
      ? `${origin}${GAME_FILES}/${named.id}/${named.hash}/`
      : `${origin}${GAME_FILES}/`;
    reply
      .header("Content-Security-Policy", gamePolicy(base))
      .header("Access-Control-Allow-Origin", "*")
      .header("Cross-Origin-Resource-Policy", "cross-origin")
      .header("Vary", "Host");
    const game = named ? games.get(named.id) : undefined;
    const body =
      named && game?.hash === named.hash
        ? await options.shelf.files.read(path)
        : null;
    if (!named || !body)
      return reply
        .code(404)
        .header("Content-Type", TYPES[".txt"])
        .send("Not on the shelf");
    return reply
      .header("Cache-Control", IMMUTABLE)
      .header(
        "Content-Type",
        TYPES[extname(named.file).toLowerCase()] ?? "application/octet-stream",
      )
      .send(body);
  });
}
