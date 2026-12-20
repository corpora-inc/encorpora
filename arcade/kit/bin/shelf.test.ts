import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { parseManifest } from "../src/manifest.ts"
import { contentHash, filesUnder, HASH_LENGTH, writeShelf } from "./shelf.ts"

const manifest = (id: string, stage: string) => ({
  schema: 1,
  id,
  version: "0.1.0",
  title: `Game ${id}`,
  pitch: { child: "Play it.", adult: "A game." },
  play: "rounds",
  categories: ["action"],
  bands: ["3-5"],
  math: false,
  contentNotes: [],
  roundSeconds: 30,
  inputs: { touch: true, mouse: true, keyboard: true },
  saves: false,
  multiplayer: "none",
  stage,
  orientation: "any",
  problems: [],
  skus: {},
  awards: {},
  events: {},
  media: { image: "media/card.webp" },
  burn: "standard",
  stress: false,
})

/** A games directory and a pretend build per game: dist/ written from `files`. */
function fixture(games: Record<string, { stage: string; files?: Record<string, string> }>) {
  const root = mkdtempSync(join(tmpdir(), "arcade-shelf-"))
  const dir = join(root, "games")
  for (const [id, { stage, files }] of Object.entries(games)) {
    mkdirSync(join(dir, id, "media"), { recursive: true })
    writeFileSync(join(dir, id, "game.json"), JSON.stringify(manifest(id, stage)))
    writeFileSync(join(dir, id, "media", "card.webp"), `card of ${id}`)
    for (const [path, text] of Object.entries(files ?? { "index.html": `<p>${id}</p>`, "assets/main.js": `// ${id}` })) {
      mkdirSync(join(dir, id, "dist", path, ".."), { recursive: true })
      writeFileSync(join(dir, id, "dist", path), text)
    }
  }
  const built: string[] = []
  const build = (gameDir: string) => {
    built.push(gameDir)
    return join(gameDir, "dist")
  }
  return { root, dir, out: join(root, "shelf"), build, built, done: () => rmSync(root, { recursive: true, force: true }) }
}

test("the shelf carries internal, panel and released games, each under its content hash, with a valid manifest", () => {
  const f = fixture({ sample: { stage: "sample" }, alpha: { stage: "internal" }, beta: { stage: "released" }, old: { stage: "retired" } })
  try {
    const shelf = writeShelf(f.out, { games: f.dir, build: f.build })
    assert.deepEqual(shelf.games.map((game) => game.id), ["alpha", "beta"])
    assert.equal(f.built.length, 2, "only the shelved games are built")
    const written = JSON.parse(readFileSync(join(f.out, "shelf.json"), "utf8"))
    assert.deepEqual(written, JSON.parse(JSON.stringify(shelf)))
    for (const game of written.games) {
      assert.match(game.hash, new RegExp(`^[0-9a-f]{${HASH_LENGTH}}$`))
      assert.equal(game.entry, `${game.id}/${game.hash}/index.html`)
      assert.equal(parseManifest(game.manifest).ok, true)
      assert.deepEqual(filesUnder(join(f.out, game.id, game.hash)), ["assets/main.js", "index.html", "media/card.webp"])
      assert.equal(contentHash(join(f.out, game.id, game.hash)), game.hash)
    }
  } finally {
    f.done()
  }
})

test("the same build is the same path; a changed one is a new path and the old stays", () => {
  const f = fixture({ alpha: { stage: "internal" } })
  try {
    const only = () => {
      const [game] = writeShelf(f.out, { games: f.dir, build: f.build }).games
      assert.ok(game)
      return game
    }
    const first = only()
    const again = only()
    assert.equal(again.hash, first.hash)
    writeFileSync(join(f.dir, "alpha", "dist", "assets", "main.js"), "// changed")
    const changed = only()
    assert.notEqual(changed.hash, first.hash)
    assert.deepEqual(filesUnder(join(f.out, "alpha")).map((path) => path.split("/")[0]).filter((v, i, a) => a.indexOf(v) === i).sort(), [first.hash, changed.hash].sort())
    assert.equal(JSON.parse(readFileSync(join(f.out, "shelf.json"), "utf8")).games[0].hash, changed.hash)
  } finally {
    f.done()
  }
})

test("a game that is not right stops the shelf: a bad manifest, a wrong id, no index.html", () => {
  const bad = fixture({ alpha: { stage: "internal" } })
  try {
    writeFileSync(join(bad.dir, "alpha", "game.json"), JSON.stringify({ ...manifest("alpha", "internal"), burn: "fast" }))
    assert.throws(() => writeShelf(bad.out, { games: bad.dir, build: bad.build }), /alpha\/game.json: burn must be one of/)
    writeFileSync(join(bad.dir, "alpha", "game.json"), JSON.stringify(manifest("other", "internal")))
    assert.throws(() => writeShelf(bad.out, { games: bad.dir, build: bad.build }), /id other is not the directory's name/)
  } finally {
    bad.done()
  }
  const empty = fixture({ alpha: { stage: "internal", files: { "main.js": "" } } })
  try {
    assert.throws(() => writeShelf(empty.out, { games: empty.dir, build: empty.build }), /wrote no index.html/)
  } finally {
    empty.done()
  }
})

test("a lean shelf removes the dependencies it installed once a game is placed, and leaves the ones that were there", () => {
  const f = fixture({ alpha: { stage: "internal" }, beta: { stage: "internal" }, gamma: { stage: "internal" } })
  try {
    // gamma's dependencies are the developer's: there before the build.
    mkdirSync(join(f.dir, "gamma", "node_modules", "kept"), { recursive: true })
    const together: number[] = []
    const installing = (gameDir: string) => {
      mkdirSync(join(gameDir, "node_modules", "installed"), { recursive: true })
      together.push(["alpha", "beta"].filter((id) => existsSync(join(f.dir, id, "node_modules"))).length)
      return f.build(gameDir)
    }
    const shelf = writeShelf(f.out, { games: f.dir, build: installing, lean: true })
    assert.deepEqual(shelf.games.map((game) => game.id), ["alpha", "beta", "gamma"])
    assert.equal(existsSync(join(f.dir, "alpha", "node_modules")), false, "alpha's installed dependencies are gone")
    assert.equal(existsSync(join(f.dir, "beta", "node_modules")), false, "beta's installed dependencies are gone")
    assert.equal(existsSync(join(f.dir, "gamma", "node_modules", "kept")), true, "dependencies there before the build stay")
    assert.equal(Math.max(...together), 1, "no two games' installed dependencies are on disk together")
  } finally {
    f.done()
  }
})

test("a shelf that is not lean keeps what it installed", () => {
  const f = fixture({ alpha: { stage: "internal" } })
  try {
    const installing = (gameDir: string) => {
      mkdirSync(join(gameDir, "node_modules", "installed"), { recursive: true })
      return f.build(gameDir)
    }
    writeShelf(f.out, { games: f.dir, build: installing })
    assert.equal(existsSync(join(f.dir, "alpha", "node_modules", "installed")), true)
  } finally {
    f.done()
  }
})
