/**
 * The response headers for everything under `/games/`: the player and the
 * staged packs (docs/rewards.md, "Games"). `docker/nginx.conf` sends exactly
 * these (`tests/games-staged.test.ts` compares them), and the development
 * server sends them too (`vite.config.ts`), so a game is checked under the
 * policy it ships with.
 *
 * Why not the app's own policy (`docker/security-headers.conf`):
 *
 * - The player and the packs run on opaque origins (frames sandboxed without
 *   `allow-same-origin`). A browser may match `'self'` against the document's
 *   address or against its opaque origin, so every source is also named by
 *   the request's own origin (`origin` below; `$scheme://$host` in nginx).
 * - `frame-ancestors` is left out: a pack's ancestors are the player, on an
 *   opaque origin that no source expression matches, and AMP's page. Framing
 *   these files elsewhere gains nothing: the player reads messages only from
 *   a parent on its own origin, and a game holds no one's data.
 * - Nothing here needs analytics, the CDN or a form. A game cannot reach any
 *   other site.
 * - `sandbox allow-scripts`: a game page opened directly, outside AMP's
 *   frame, still runs on an opaque origin, never on AMP's, so it can't read
 *   AMP's cookies or storage or call its API as the visitor. In the frame it
 *   changes nothing: the frame is already sandboxed that way.
 *
 * `Access-Control-Allow-Origin: *`: a module script, and the manifest a game
 * reads beside its document, are fetched with CORS, and an opaque origin is
 * only ever allowed by `*`. These are public files with no credentials.
 *
 * The addresses are content-hashed (`scripts/build-games.ts`), so every file
 * is cached for good.
 */
export function gamesContentSecurityPolicy(origin: string): string {
  const self = `'self' ${origin}`;
  return [
    "default-src 'none'",
    `script-src ${self}`,
    `style-src ${self} 'unsafe-inline'`,
    `img-src ${self} data: blob:`,
    `media-src ${self} data: blob:`,
    `font-src ${self} data:`,
    `connect-src ${self}`,
    `frame-src ${self}`,
    `worker-src ${self} blob:`,
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    "sandbox allow-scripts",
  ].join("; ");
}

export const GAMES_ALLOW_ORIGIN = "*";
export const GAMES_CACHE_CONTROL = "public, max-age=31536000, immutable";
