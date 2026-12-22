/**
 * The two halves of the arcade preview, run by scripts/arcade-preview.sh from
 * its own copy of the source (docs/public-arcade.md, "Trying every game").
 *
 *   build --run <dir> --commit <sha>
 *   serve --run <dir> --port <port>
 *
 * The pages, their headers, the player and the games' files come from the code
 * production runs. There is no database and no app: a count is answered and
 * dropped, and a link out of the arcade says where it would have gone.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import Fastify from "fastify";
import { COUNTS_PATH } from "../src/public-arcade/contracts";
import { registerPublicArcade } from "../src/public-arcade/routes";
import { registerGameFiles } from "../src/rewards/game-files";
import { directoryFiles, loadShelf, rememberedFiles } from "../src/rewards/shelf";
import { changeCopy, previewWords } from "./lib/arcade-preview-copy";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    run: { type: "string" },
    commit: { type: "string" },
    port: { type: "string" },
  },
});
const needed = (name: keyof typeof values) => {
  const value = values[name];
  if (!value) throw new Error(`--${name} is needed`);
  return value;
};
const run = resolve(needed("run"));
const root = fileURLToPath(new URL("../../", import.meta.url));
const shelfDir = join(run, "shelf");
const siteFile = join(run, "site.json");

async function build() {
  const commit = needed("commit");
  if (!resolve(root).startsWith(run + sep))
    throw new Error("The preview changes the source it builds: run scripts/arcade-preview.sh, which gives it a copy");
  changeCopy(root, previewWords(process.env));

  // The kit is not part of AMP's own build, so it is loaded by address.
  const kit = (file: string) => import(new URL(`../../arcade/kit/bin/${file}`, import.meta.url).href);
  const { writeRecord } = (await kit("public.ts")) as { writeRecord(games: string): readonly string[] };
  const { writeShelf, build: buildGame } = (await kit("shelf.ts")) as {
    build(dir: string): string;
    writeShelf(
      out: string,
      options: { games: string; build: (dir: string) => string },
    ): { games: { id: string; hash: string }[] };
  };
  const { parseManifest } = await import("../src/arcade-kit/manifest");
  const games = join(root, "arcade/games");
  const failed: string[] = [];
  // A game.json the kit refuses would stop every game: the last good one
  // stands in for it.
  const shelfFile = join(shelfDir, "shelf.json");
  const before: { id: string; manifest: object }[] = existsSync(shelfFile)
    ? JSON.parse(readFileSync(shelfFile, "utf8")).games
    : [];
  for (const id of readdirSync(games)) {
    const file = join(games, id, "game.json");
    const last = before.find((game) => game.id === id);
    if (!last || !existsSync(file)) continue;
    const parsed = parseManifest(JSON.parse(readFileSync(file, "utf8")));
    if (parsed.ok) continue;
    console.error(`${id}/game.json: ${parsed.problems.join("; ")}`);
    failed.push(`${id} (its game.json)`);
    writeFileSync(file, JSON.stringify(last.manifest));
  }
  writeRecord(games);

  // A game is built again when its own source or code the games share has
  // changed; else its last build is placed again.
  const tree = (path: string) =>
    execFileSync("git", ["-C", root, "rev-parse", `${commit}:${path}`], { encoding: "utf8" }).trim();
  const shared = ["arcade/kit/src", "arcade/parts", "dynawalla"].map(tree).join(" ");
  const builtFile = join(run, "built.json");
  const built: Record<string, { source: string; hash: string }> = existsSync(builtFile)
    ? JSON.parse(readFileSync(builtFile, "utf8"))
    : {};
  const sources: Record<string, string> = {};
  const { games: placed } = writeShelf(shelfDir, {
    games,
    build(dir) {
      const id = dir.split(sep).at(-1)!;
      const source = `${tree(`arcade/games/${id}`)} ${shared}`;
      const last = built[id];
      const kept = last && existsSync(join(shelfDir, id, last.hash)) ? last : undefined;
      if (kept?.source === source) {
        sources[id] = source;
        return join(shelfDir, id, kept.hash);
      }
      try {
        const dist = buildGame(dir);
        sources[id] = source;
        return dist;
      } catch (error) {
        // One broken game does not hold back a fix to another.
        if (!kept) throw error;
        console.error(`${id} did not build: its last good build stays up`, error);
        failed.push(id);
        sources[id] = kept.source;
        return join(shelfDir, id, kept.hash);
      }
    },
  });
  writeFileSync(
    builtFile,
    JSON.stringify(Object.fromEntries(placed.map(({ id, hash }) => [id, { source: sources[id], hash }])), null, 2),
  );

  // The music's listening room, for whoever judges a score. Not a game's, so
  // it never holds back a refresh.
  const room = join(root, "arcade/parts/music/bin/build-room.ts");
  if (existsSync(room))
    try {
      execFileSync("node", [room, "--out", join(run, "music")], { cwd: root, stdio: "inherit" });
    } catch (error) {
      console.error("The listening room did not build: its last build stays up", error);
    }

  // Loaded only now: the catalog reads the record written above.
  const { buildArcadeSite } = await import("./lib/public-arcade-site");
  const { documents, assets } = await buildArcadeSite();
  writeFileSync(
    `${siteFile}.next`,
    JSON.stringify({
      commit,
      documents: [...documents],
      assets: [...assets].map(([path, body]) => [path, Buffer.from(body).toString("base64")]),
    }),
  );
  renameSync(`${siteFile}.next`, siteFile);
  console.log(`Built ${documents.size} pages and ${placed.length} games at ${commit.slice(0, 9)}.`);
  if (failed.length) console.error(`NOT UPDATED, the last good one stays up: ${failed.join(", ")}`);
}

/** This machine, and its private Tailscale address (100.64.0.0/10) when it has
 * one: never the local network at large. */
const addresses = () => [
  "127.0.0.1",
  "::1",
  ...Object.values(networkInterfaces())
    .flatMap((found) => found ?? [])
    .filter(({ family, address }) => {
      const [a, b] = address.split(".").map(Number);
      return family === "IPv4" && a === 100 && b! >= 64 && b! < 128;
    })
    .map(({ address }) => address),
];

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};

async function serve() {
  const port = Number(needed("port"));
  const { serveArcadeSite } = await import("./lib/public-arcade-site");
  const site = JSON.parse(readFileSync(siteFile, "utf8")) as {
    commit: string;
    documents: [string, string][];
    assets: [string, string][];
  };
  const pages = serveArcadeSite({
    documents: new Map(site.documents),
    assets: new Map(site.assets.map(([path, body]) => [path, Buffer.from(body, "base64")])),
  });
  const shelf = await loadShelf(rememberedFiles(directoryFiles(shelfDir)));
  const app = Fastify({ logger: { level: "warn" } });
  // Accounts earn play, as they will when the arcade is turned on.
  registerPublicArcade(app, { shelf, earns: true });
  registerGameFiles(app, { shelf, origins: [] });
  app.post(COUNTS_PATH, async (_request, reply) => reply.code(204).send());
  const publicDir = join(root, "amp/public");
  const roomDir = join(run, "music");
  app.get("/music", async (_request, reply) => reply.redirect("/music/"));
  app.get("/music/*", async (request, reply) => {
    const file = resolve(roomDir, (request.params as { "*": string })["*"] || "index.html");
    const type = TYPES[extname(file)];
    if (!type || !file.startsWith(roomDir + sep) || !existsSync(file)) return reply.callNotFound();
    return reply.type(type).send(await readFile(file));
  });
  app.setNotFoundHandler(async (request, reply) => {
    const path = new URL(request.url, "http://localhost").pathname;
    const file = resolve(publicDir, `.${path}`);
    const type = TYPES[extname(file)];
    if (type && file.startsWith(publicDir + sep) && existsSync(file))
      return reply.type(type).send(await readFile(file));
    app.log.warn(`not in this preview: ${request.method} ${path}`);
    return reply
      .code(404)
      .type("text/html; charset=utf-8")
      .send(
        `<!doctype html><meta name="viewport" content="width=device-width"><title>Not in this preview</title>` +
          `<body style="font:1rem/1.5 system-ui;margin:2rem"><h1>Not in this preview</h1>` +
          `<p>This server has the arcade only. In production this link opens another page of AMP.</p>` +
          `<p><a href="/games">Back to the games</a></p>`,
      );
  });
  await app.ready();
  const listening: string[] = [];
  for (const host of addresses()) {
    const server = createServer((request, response) =>
      pages.handle(request, response, () => app.routing(request, response)),
    );
    await new Promise<void>((done, fail) => {
      server.once("error", fail);
      server.listen(port, host, done);
    });
    listening.push(host);
  }
  console.log(
    `Serving ${shelf.games.length} games at ${site.commit.slice(0, 9)} on port ${port} of ${listening.join(", ")}`,
  );
}

const [what] = positionals;
if (what === "build") await build();
else if (what === "serve") await serve();
else throw new Error("build or serve");
