import { readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, normalize, resolve, sep } from "node:path";
import {
  isInsidePath,
  onShelf,
  parseManifest,
} from "../arcade-kit/manifest.ts";
import type { GameManifest } from "../arcade-kit/manifest.ts";
import type { RewardsAvailability } from "./availability.js";
import { listShelfGame } from "./games.js";

/**
 * The arcade's shelf (docs/rewards.md, "Games"): the games built by
 * `npm run shelf` in arcade/kit, read once at start. `AMP_ARCADE_SHELF`
 * names where it is; unset, or rewards offered nowhere and the public arcade
 * (docs/public-arcade.md) off, there are no games and nothing here runs.
 *
 * Where the files are is a `ShelfFiles`: a directory today. Object storage
 * can replace it later by implementing the same two reads; nothing that
 * calls them changes.
 */
export type ShelfFiles = {
  /** Where the shelf is, for the start-up log. */
  readonly where: string;
  /** A file's bytes by its path within the shelf, or null when there is
   * none. The path is already checked (`shelfPath`). */
  read(path: string): Promise<Buffer | null>;
};

/** A game on the shelf, as validated at start. */
export type ShelfGame = {
  readonly manifest: GameManifest;
  readonly hash: string;
  /** `<id>/<hash>/index.html`. */
  readonly entry: string;
};
export type Shelf = {
  readonly files: ShelfFiles;
  readonly games: readonly ShelfGame[];
};

/** Where AMP serves a shelf's files (rewards/game-files.ts). */
export const GAME_FILES = "/api/arcade";

/** The shelf's own format version (arcade/kit/bin/shelf.ts). */
const SHELF_SCHEMA = 1;
const HASH = /^[0-9a-f]{20}$/;
/** The kit's longest game id. */
const GAME_ID_MAX = 40;
/** A game id as the kit's manifest allows one. */
export const GAME_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** A path within the shelf that names a file of one game's build:
 * `<id>/<hash>/<file>`, no `.` or `..` segment, no backslash, no empty
 * segment. Null for anything else. */
export function shelfPath(path: string): {
  id: string;
  hash: string;
  file: string;
} | null {
  const [id, hash, ...rest] = path.split("/");
  const file = rest.join("/");
  if (
    !id ||
    !GAME_ID.test(id) ||
    id.length > GAME_ID_MAX ||
    !hash ||
    !HASH.test(hash)
  )
    return null;
  if (!isInsidePath(file)) return null;
  if (path.includes("\0") || path.includes("%")) return null;
  return { id, hash, file };
}

/** The shelf in a directory of this machine. */
export function directoryFiles(directory: string): ShelfFiles {
  const root = resolve(directory);
  return {
    where: root,
    async read(path) {
      const full = normalize(join(root, path));
      if (!full.startsWith(root + sep)) return null;
      try {
        // A link inside the shelf may not lead out of it.
        const real = await realpath(full);
        const realRoot = await realpath(root);
        if (!real.startsWith(realRoot + sep)) return null;
        if (!(await stat(real)).isFile()) return null;
        return await readFile(real);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
  };
}

/**
 * The same files, each read from its store once and then kept. A game's file
 * is asked for by its build's hash, so its bytes never change and a shelf
 * (a few megabytes in all) is held whole at most. Without this every visitor
 * to the public arcade (docs/public-arcade.md) would read the disk three
 * times for each file. Only a file that is there stays kept: a caller asking
 * for paths that are not costs no memory.
 */
export function rememberedFiles(files: ShelfFiles): ShelfFiles {
  const kept = new Map<string, ReturnType<ShelfFiles["read"]>>();
  return {
    where: files.where,
    read(path) {
      const held = kept.get(path);
      if (held) return held;
      const reading = files.read(path);
      kept.set(path, reading);
      const forget = () => void kept.delete(path);
      reading.then((bytes) => bytes ?? forget(), forget);
      return reading;
    },
  };
}

/** Where the shelf is (`AMP_ARCADE_SHELF`, an absolute directory), or
 * undefined: no games. */
export function shelfFilesFrom(
  env: Record<string, string | undefined>,
): ShelfFiles | undefined {
  const raw = env.AMP_ARCADE_SHELF?.trim();
  if (!raw) return undefined;
  if (!isAbsolute(raw))
    throw new Error(
      `AMP_ARCADE_SHELF is the shelf's directory, an absolute path; "${raw}" is not`,
    );
  return directoryFiles(raw);
}

/**
 * Reads `shelf.json` and validates every game with the kit's own manifest
 * parser. A game that fails is left off, loudly, never served: a bad entry,
 * an id that is not its manifest's, a stage a shelf does not carry, a
 * missing entry file, a game listed twice. A shelf that cannot be read at
 * all stops the server: it was configured and is not there.
 */
export async function loadShelf(files: ShelfFiles): Promise<Shelf> {
  const raw = await files.read("shelf.json");
  if (!raw) throw new Error(`No shelf.json in the arcade shelf ${files.where}`);
  const shelf = JSON.parse(raw.toString("utf8")) as {
    schema?: unknown;
    games?: unknown;
  };
  if (shelf.schema !== SHELF_SCHEMA || !Array.isArray(shelf.games))
    throw new Error(
      `The arcade shelf ${files.where} is not a shelf this server reads (schema ${String(shelf.schema)})`,
    );
  const games: ShelfGame[] = [];
  for (const [index, entry] of shelf.games.entries()) {
    const refuse = (why: string) =>
      console.error("[arcade] a game on the shelf is left off", {
        shelf: files.where,
        index,
        why,
      });
    const {
      id,
      hash,
      entry: path,
      manifest,
    } = (entry ?? {}) as Record<string, unknown>;
    const parsed = parseManifest(manifest);
    if (!parsed.ok) {
      refuse(`its manifest: ${parsed.problems.join("; ")}`);
      continue;
    }
    const game = parsed.manifest;
    if (id !== game.id) {
      refuse(`its id ${String(id)} is not its manifest's ${game.id}`);
      continue;
    }
    if (!onShelf(game)) {
      refuse(`${game.id}'s stage ${game.stage} is on no shelf`);
      continue;
    }
    if (typeof hash !== "string" || !HASH.test(hash)) {
      refuse(`${game.id}'s hash ${String(hash)} is not a content hash`);
      continue;
    }
    if (path !== `${game.id}/${hash}/index.html`) {
      refuse(
        `${game.id}'s entry ${String(path)} is not ${game.id}/${hash}/index.html`,
      );
      continue;
    }
    if (games.some((other) => other.manifest.id === game.id)) {
      refuse(`${game.id} is on the shelf twice`);
      continue;
    }
    if (!(await files.read(path))) {
      refuse(`${game.id}'s entry ${path} is not on the shelf`);
      continue;
    }
    games.push({ manifest: game, hash, entry: path });
  }
  return { files, games };
}

/** Lists every game of a loaded shelf for the meter and the endpoints. */
export function useShelf(shelf: Shelf): void {
  for (const game of shelf.games) listShelfGame(game);
}

/** The shelf the server starts with: none where rewards are offered nowhere
 * and the public arcade is off (no environment read), or no shelf is
 * configured; else the shelf, read and validated. Its games are listed for
 * the meter only where rewards are offered: signed-out play is metered by no
 * server. */
export async function arcadeShelf(
  env: Record<string, string | undefined>,
  rewards: RewardsAvailability | undefined,
  publicArcade = false,
): Promise<Shelf | undefined> {
  if (!rewards && !publicArcade) return undefined;
  const files = shelfFilesFrom(env);
  if (!files) return undefined;
  const shelf = await loadShelf(rememberedFiles(files));
  if (rewards) useShelf(shelf);
  return shelf;
}
