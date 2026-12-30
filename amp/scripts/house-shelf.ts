/**
 * A short shelf for the house check (verify-house-ui.ts): the games it opens
 * and no others, built as the arcade kit builds the whole shelf. The check
 * judges AMP's screen round a game, so two games are enough: one that is
 * played sideways and one that is played any way up.
 *
 *   node scripts/house-shelf.ts <out dir> <game id>...
 */
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  build,
  candidates,
  place,
  SHELF_SCHEMA,
} from "../../arcade/kit/bin/shelf.ts";

const [out, ...ids] = process.argv.slice(2);
if (!out || ids.length === 0)
  throw new Error("usage: house-shelf.ts <out dir> <game id>...");
const games = fileURLToPath(new URL("../../arcade/games", import.meta.url));
const found = candidates(games).filter((game) =>
  ids.includes(game.manifest.id),
);
const missing = ids.filter(
  (id) => !found.some((game) => game.manifest.id === id),
);
if (missing.length > 0)
  throw new Error(`not a game a shelf carries: ${missing.join(", ")}`);
const to = resolve(out);
mkdirSync(to, { recursive: true });
const shelf = {
  schema: SHELF_SCHEMA,
  games: found.map((game) => place(to, game, build(game.dir))),
};
writeFileSync(join(to, ".shelf.json"), `${JSON.stringify(shelf, null, 2)}\n`);
renameSync(join(to, ".shelf.json"), join(to, "shelf.json"));
console.log(
  `${join(to, "shelf.json")}: ${shelf.games.map((game) => game.id).join(", ")}`,
);
