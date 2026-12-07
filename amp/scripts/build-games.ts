/**
 * Builds the arcade's games and stages them where AMP serves them
 * (docs/rewards.md, "Games").
 *
 *   npm run games:build            build every shelf game and the player, stage them
 *   npm run games:build -- --check build into a scratch directory and fail if
 *                                  anything differs from what is staged
 *
 * For each game in `src/games/shelf.ts` this runs the game's own pack build
 * (`dynawalla/games/<dir>`, `npm run build:pack`, which needs that game's
 * `npm ci` first), and copies its `dist-pack` to
 * `public/games/<hash>/<packId>/` with the manifest Dynawalla's own pack
 * build writes beside it (`manifestFrom`, `dynawalla/packs/authoring.mjs`):
 * a game reads its declared skills from `<packId>/manifest.json` next to its
 * document, as it does on the Dynawalla app's pack scheme. The player (`src/games/player.ts`) is bundled
 * with esbuild to `public/games/player/<hash>/`. The hash is of the staged
 * bytes, so an address never changes what it serves and the web server can
 * cache everything under `/games/` for good. `src/games/staged.json` records
 * each file's SHA-256; `tests/games-staged.test.ts` holds the staged files to
 * it.
 *
 * The staged files are committed: AMP's image is built from `amp/` alone, and
 * the games' sources are outside it.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { shelf } from "../src/games/shelf";
// @ts-expect-error: Dynawalla's pack tooling is plain JavaScript.
import { manifestFrom } from "../../dynawalla/packs/authoring.mjs";

const amp = fileURLToPath(new URL("../", import.meta.url));
const games = join(amp, "../dynawalla/games");
const check = process.argv.includes("--check");
const publicGames = join(amp, "public/games");
const manifestPath = join(amp, "src/games/staged.json");

export type StagedFiles = Record<string, string>;
export type StagedManifest = {
  player: { path: string; files: StagedFiles };
  games: Record<
    string,
    {
      packId: string;
      version: string;
      entry: string;
      capabilities: string[];
      bytes: number;
      files: StagedFiles;
    }
  >;
};

const sha256 = (bytes: Buffer | string) =>
  createHash("sha256").update(bytes).digest("hex");

function listFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((name) => statSync(join(dir, name)).isFile())
    .map((name) => name.split("\\").join("/"))
    .sort();
}

/** Each file's SHA-256, and one hash over all of them (paths and bytes). */
function digest(dir: string) {
  const files: StagedFiles = {};
  let bytes = 0;
  for (const name of listFiles(dir)) {
    const content = readFileSync(join(dir, name));
    files[name] = sha256(content);
    bytes += content.length;
  }
  const whole = sha256(
    Object.entries(files)
      .map(([name, hash]) => `${name}\0${hash}`)
      .join("\n"),
  );
  return { files, bytes, hash: whole.slice(0, 12) };
}

/** The digest Dynawalla's manifest carries (`digestOf`, packs/build.mjs):
 * path, length and bytes of every file, in order. */
function packDigest(dir: string) {
  const hash = createHash("sha256");
  for (const name of listFiles(dir)) {
    const bytes = readFileSync(join(dir, name));
    hash.update(`${name}\0${bytes.length}\0`);
    hash.update(bytes);
  }
  return hash.digest("hex");
}

function buildPack(dir: string) {
  const root = join(games, dir);
  if (!existsSync(join(root, "node_modules")))
    throw new Error(
      `dynawalla/games/${dir} has no node_modules: run npm ci there first`,
    );
  execFileSync("npm", ["run", "build:pack"], {
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
  });
  const pack = JSON.parse(readFileSync(join(root, "pack.json"), "utf8")) as {
    id: string;
    version: string;
    entry: string;
    capabilities: string[];
  } & Record<string, unknown>;
  if (pack.entry !== "pack.html")
    throw new Error(`${dir}: expected the pack entry pack.html`);
  return { out: join(root, "dist-pack"), pack };
}

async function buildPlayer(out: string) {
  mkdirSync(out, { recursive: true });
  await build({
    entryPoints: [join(amp, "src/games/player.ts")],
    bundle: true,
    format: "esm",
    target: "es2020",
    minify: true,
    legalComments: "none",
    outfile: join(out, "player.js"),
    logLevel: "warning",
  });
  cpSync(join(amp, "src/games/player.html"), join(out, "index.html"));
}

const stage = check
  ? mkdtempSync(join(tmpdir(), "amp-games-"))
  : publicGames;
const manifest: StagedManifest = {
  player: { path: "", files: {} },
  games: {},
};
const scratch = mkdtempSync(join(tmpdir(), "amp-player-"));
await buildPlayer(scratch);
const player = digest(scratch);
const playerDir = join(stage, "player", player.hash);
mkdirSync(playerDir, { recursive: true });
cpSync(scratch, playerDir, { recursive: true });
manifest.player = {
  path: `/games/player/${player.hash}/index.html`,
  files: player.files,
};
for (const game of shelf) {
  const { out, pack } = buildPack(game.dir);
  if (pack.id !== game.packId)
    throw new Error(`${game.id}: pack id is ${pack.id}, shelf says ${game.packId}`);
  const content = digest(out);
  const into = join(stage, content.hash, pack.id);
  mkdirSync(into, { recursive: true });
  cpSync(out, into, { recursive: true });
  // As dynawalla/packs/build.mjs writes it: the manifest counts itself.
  const packManifest = manifestFrom(
    pack,
    {
      files: Object.keys(content.files).length + 1,
      bytes: Math.ceil((content.bytes + 4096) / 1024) * 1024,
    },
    { bytes: Math.max(1, content.bytes), sha256: packDigest(out) },
  );
  writeFileSync(
    join(into, "manifest.json"),
    `${JSON.stringify(packManifest, null, 2)}\n`,
  );
  const built = digest(into);
  manifest.games[game.id] = {
    packId: pack.id,
    version: pack.version,
    entry: `/games/${content.hash}/${pack.id}/pack.html`,
    capabilities: pack.capabilities,
    bytes: built.bytes,
    files: built.files,
  };
}
const text = JSON.stringify(manifest, null, 2) + "\n";

if (check) {
  const staged = readFileSync(manifestPath, "utf8");
  if (staged !== text) {
    console.error(
      "The staged games differ from a fresh build. Run npm run games:build and commit public/games and src/games/staged.json.",
    );
    process.exit(1);
  }
  console.log("The staged games match a fresh build.");
} else {
  // Only what this build staged stays: an older hash is gone with its game.
  const keep = new Set([
    relative(publicGames, playerDir),
    ...Object.values(manifest.games).map((entry) =>
      relative(publicGames, join(amp, "public", entry.entry, "../..")),
    ),
  ]);
  for (const top of readdirSync(publicGames)) {
    if (top === "player") {
      for (const hash of readdirSync(join(publicGames, top)))
        if (!keep.has(join(top, hash)))
          rmSync(join(publicGames, top, hash), { recursive: true });
    } else if (!keep.has(top))
      rmSync(join(publicGames, top), { recursive: true });
  }
  writeFileSync(manifestPath, text);
  const sizes = Object.entries(manifest.games)
    .map(([id, entry]) => `${id} ${(entry.bytes / 1024).toFixed(0)} KB`)
    .join(", ");
  console.log(
    `Staged the player (${player.hash}) and ${shelf.length} games: ${sizes}.`,
  );
}
