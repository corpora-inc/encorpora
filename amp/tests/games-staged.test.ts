/**
 * The arcade's staged games (scripts/build-games.ts): every file the manifest
 * names is committed with those exact bytes and nothing else is, every shelf
 * game is staged, and the web server sends /games/ the headers the
 * development server checks them under (src/games/headers.ts).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  GAMES_ALLOW_ORIGIN,
  GAMES_CACHE_CONTROL,
  gamesContentSecurityPolicy,
} from "../src/games/headers";
import { shelf } from "../src/games/shelf";
import staged from "../src/games/staged.json";
import { games as pricedGames } from "../src/rewards/catalog";

const amp = fileURLToPath(new URL("../", import.meta.url));
const publicDir = join(amp, "public");
const sha256 = (path: string) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((name) => statSync(join(dir, name)).isFile())
    .map((name) => join(dir, name));
}

test("every staged file is the one the manifest names, and nothing else is staged", () => {
  const expected = new Map<string, string>();
  const playerDir = join(publicDir, staged.player.path, "..");
  for (const [name, hash] of Object.entries(staged.player.files))
    expected.set(join(playerDir, name), hash);
  for (const entry of Object.values(staged.games)) {
    const dir = join(publicDir, entry.entry, "..");
    for (const [name, hash] of Object.entries(entry.files))
      expected.set(join(dir, name), hash);
  }
  const found = filesUnder(join(publicDir, "games")).sort();
  assert.deepEqual(found, [...expected.keys()].sort());
  for (const [path, hash] of expected) assert.equal(sha256(path), hash, path);
});

test("the shelf, the staged games and the server's priced games agree", () => {
  assert.deepEqual(Object.keys(staged.games).sort(), shelf.map((g) => g.id).sort());
  assert.deepEqual([...pricedGames], shelf.map((g) => g.id));
  for (const game of shelf) {
    const entry = (staged.games as Record<string, { packId: string; entry: string }>)[game.id]!;
    assert.equal(entry.packId, game.packId);
    // A game reads its manifest from beside its document, under its pack id.
    assert.match(entry.entry, new RegExp(`/${game.packId.replace(".", "\\.")}/pack\\.html$`));
    const manifest = JSON.parse(
      readFileSync(join(publicDir, entry.entry, "../manifest.json"), "utf8"),
    ) as { id: string; covers: { skills: string[] } };
    assert.equal(manifest.id, game.packId);
    assert.ok(manifest.covers.skills.length > 0, game.id);
  }
});

test("the web server sends /games/ the headers the development server checks under", () => {
  const conf = readFileSync(join(amp, "docker/nginx.conf"), "utf8");
  const block = /location \^~ \/games\/ \{([^}]*)\}/.exec(conf)?.[1] ?? "";
  assert.match(block, /include \/etc\/nginx\/amp-games-security-headers\.conf;/);
  assert.match(block, /try_files \$uri =404;/);
  assert.doesNotMatch(block, /amp-security-headers\.conf/);
  const headers = readFileSync(
    join(amp, "docker/games-security-headers.conf"),
    "utf8",
  );
  const policy = /add_header Content-Security-Policy "([^"]+)" always;/.exec(headers)?.[1];
  assert.equal(policy, gamesContentSecurityPolicy("https://$host"));
  assert.match(headers, new RegExp(`add_header Cache-Control "${GAMES_CACHE_CONTROL}";`));
  assert.match(
    headers,
    new RegExp(`add_header Access-Control-Allow-Origin "\\${GAMES_ALLOW_ORIGIN}";`),
  );
  for (const header of [
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "Referrer-Policy",
    "Permissions-Policy",
  ])
    assert.ok(headers.includes(`add_header ${header} `), header);
  // No script source beyond the site itself.
  const script = /script-src ([^;]+);/.exec(policy ?? "")?.[1] ?? "";
  assert.equal(script, "'self' https://$host");
  const dockerfile = readFileSync(join(amp, "Dockerfile"), "utf8");
  assert.match(
    dockerfile,
    /COPY docker\/games-security-headers\.conf \/etc\/nginx\/amp-games-security-headers\.conf/,
  );
});
