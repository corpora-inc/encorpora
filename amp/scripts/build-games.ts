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
 * each staged file's SHA-256 (the page reads it, so it stays small).
 * `src/games/staged-sources.json` records the SHA-256 of every source file
 * the player and each game were built from, by path from the repository's
 * root: what esbuild and Vite actually read, and each game's build
 * configuration. `tests/games-staged.test.ts` holds the staged files to the
 * first and today's sources to the second, so a changed player, contract or
 * game fails the tests until it is staged again.
 *
 * The staged files are committed: AMP's image is built from `amp/` alone, and
 * the games' sources are outside it.
 */
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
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
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { shelf } from "../src/games/shelf";
// @ts-expect-error: Dynawalla's pack tooling is plain JavaScript.
import { manifestFrom } from "../../dynawalla/packs/authoring.mjs";

const amp = fileURLToPath(new URL("../", import.meta.url));
const repo = join(amp, "..");
const games = join(amp, "../dynawalla/games");
const check = process.argv.includes("--check");
const publicGames = join(amp, "public/games");
const manifestPath = join(amp, "src/games/staged.json");
const sourcesPath = join(amp, "src/games/staged-sources.json");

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
/** What each staged build was made from: source path to SHA-256. */
export type StagedSources = {
  player: StagedFiles;
  games: Record<string, StagedFiles>;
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

/** Each source file's SHA-256, by its path from the repository's root.
 * Takes absolute paths; skips a bundler's virtual modules and dependencies,
 * which the lockfile already pins. */
function sourceHashes(paths: Iterable<string>): StagedFiles {
  const files = [...new Set(paths)]
    .filter(
      (path) =>
        path.startsWith(repo + sep) &&
        !/[?\0]/.test(path) &&
        !path.split(sep).includes("node_modules") &&
        existsSync(path),
    )
    .map((path) => relative(repo, path).split(sep).join("/"))
    .sort();
  return Object.fromEntries(
    files.map((name) => [name, sha256(readFileSync(join(repo, name)))]),
  );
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

/** Builds a game's pack as `npm run build:pack` does (`vite build --config
 * vite.pack.config.ts`, with the game's own Vite), noting every module the
 * build read. */
async function buildPack(dir: string) {
  const root = join(games, dir);
  if (!existsSync(join(root, "node_modules")))
    throw new Error(
      `dynawalla/games/${dir} has no node_modules: run npm ci there first`,
    );
  const vite = (await import(
    pathToFileURL(createRequire(join(root, "package.json")).resolve("vite"))
      .href
  )) as {
    build(config: Record<string, unknown>): Promise<unknown>;
  };
  const read = new Set<string>();
  await vite.build({
    root,
    configFile: join(root, "vite.pack.config.ts"),
    logLevel: "warn",
    plugins: [
      {
        name: "amp-games-sources",
        buildEnd(this: { getModuleIds(): Iterable<string> }) {
          for (const id of this.getModuleIds()) read.add(id);
        },
      },
    ],
  });
  const pack = JSON.parse(readFileSync(join(root, "pack.json"), "utf8")) as {
    id: string;
    version: string;
    entry: string;
    capabilities: string[];
  } & Record<string, unknown>;
  if (pack.entry !== "pack.html")
    throw new Error(`${dir}: expected the pack entry pack.html`);
  const config = [
    "vite.pack.config.ts",
    "pack.json",
    "package.json",
    "package-lock.json",
    "tsconfig.json",
  ].map((name) => join(root, name));
  return {
    out: join(root, "dist-pack"),
    pack,
    sources: sourceHashes([...read, ...config]),
  };
}

async function buildPlayer(out: string) {
  mkdirSync(out, { recursive: true });
  const result = await build({
    entryPoints: [join(amp, "src/games/player.ts")],
    absWorkingDir: repo,
    metafile: true,
    bundle: true,
    format: "esm",
    target: "es2020",
    minify: true,
    legalComments: "none",
    outfile: join(out, "player.js"),
    logLevel: "warning",
  });
  cpSync(join(amp, "src/games/player.html"), join(out, "index.html"));
  return sourceHashes([
    ...Object.keys(result.metafile.inputs).map((input) => join(repo, input)),
    join(amp, "src/games/player.html"),
  ]);
}

const stage = check ? mkdtempSync(join(tmpdir(), "amp-games-")) : publicGames;
const manifest: StagedManifest = {
  player: { path: "", files: {} },
  games: {},
};
const sources: StagedSources = { player: {}, games: {} };
const scratch = mkdtempSync(join(tmpdir(), "amp-player-"));
sources.player = await buildPlayer(scratch);
const player = digest(scratch);
const playerDir = join(stage, "player", player.hash);
mkdirSync(playerDir, { recursive: true });
cpSync(scratch, playerDir, { recursive: true });
manifest.player = {
  path: `/games/player/${player.hash}/index.html`,
  files: player.files,
};
for (const game of shelf) {
  const { out, pack, sources: read } = await buildPack(game.dir);
  if (pack.id !== game.packId)
    throw new Error(
      `${game.id}: pack id is ${pack.id}, shelf says ${game.packId}`,
    );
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
  sources.games[game.id] = read;
}
const text = JSON.stringify(manifest, null, 2) + "\n";
const sourcesText = JSON.stringify(sources, null, 2) + "\n";

if (check) {
  const staged = readFileSync(manifestPath, "utf8");
  const stagedSources = existsSync(sourcesPath)
    ? readFileSync(sourcesPath, "utf8")
    : "";
  if (staged !== text || stagedSources !== sourcesText) {
    console.error(
      "The staged games differ from a fresh build. Run npm run games:build and commit public/games, src/games/staged.json and src/games/staged-sources.json.",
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
  writeFileSync(sourcesPath, sourcesText);
  const sizes = Object.entries(manifest.games)
    .map(([id, entry]) => `${id} ${(entry.bytes / 1024).toFixed(0)} KB`)
    .join(", ");
  console.log(
    `Staged the player (${player.hash}) and ${shelf.length} games: ${sizes}.`,
  );
}
