/**
 * The arcade's shelf and a game's files (docs/rewards.md, "Games"): the
 * shelf is read once and validated with the kit's own parser, a bad entry
 * is left off loudly, and each game's files are served under the policy
 * that keeps the game in its own directory.
 */
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { GAME_SANDBOX, gamePolicy } from "../src/arcade-kit/host.ts";
import { REFUSED_POLICY } from "../src/rewards/game-files.js";
import { meteredGame, gameRate } from "../src/rewards/games.js";
import {
  arcadeShelf,
  directoryFiles,
  loadShelf,
  shelfPath,
  useShelf,
} from "../src/rewards/shelf.js";
import { DEFAULT_VALUES } from "../src/rewards/variables.js";
import { buildApp } from "../src/server/app.js";
import { ApiError, type Repository } from "../src/server/repository.js";
import { testManifest, writeTestShelf } from "./fixtures/arcade-shelf.js";

/** Captures what the shelf logs, so a left-off game is seen being said. */
async function logged<T>(run: () => Promise<T>) {
  const lines: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => lines.push(JSON.stringify(args));
  try {
    return { value: await run(), lines };
  } finally {
    console.error = original;
  }
}

test("a shelf's games are validated by the kit's parser; a bad one is left off, loudly", async () => {
  const shelf = writeTestShelf(
    [
      testManifest("shelf-canyon"),
      testManifest("shelf-sums", { math: true, burn: "half" }),
    ],
    [
      // Not a manifest the kit accepts.
      {
        id: "shelf-bad",
        hash: "a".repeat(20),
        entry: `shelf-bad/${"a".repeat(20)}/index.html`,
        manifest: { ...testManifest("shelf-bad"), burn: "fast" },
      },
      // The sample is on no shelf.
      {
        id: "shelf-sample",
        hash: "b".repeat(20),
        entry: `shelf-sample/${"b".repeat(20)}/index.html`,
        manifest: testManifest("shelf-sample", { stage: "sample" }),
      },
      // An id that is not its manifest's.
      {
        id: "shelf-other",
        hash: "c".repeat(20),
        entry: `shelf-other/${"c".repeat(20)}/index.html`,
        manifest: testManifest("shelf-liar"),
      },
      // An entry that is not there.
      {
        id: "shelf-gone",
        hash: "d".repeat(20),
        entry: `shelf-gone/${"d".repeat(20)}/index.html`,
        manifest: testManifest("shelf-gone"),
      },
      // Not a content hash.
      {
        id: "shelf-hash",
        hash: "../x",
        entry: "shelf-hash/../x/index.html",
        manifest: testManifest("shelf-hash"),
      },
    ],
  );
  try {
    const { value, lines } = await logged(() =>
      loadShelf(directoryFiles(shelf.directory)),
    );
    assert.deepEqual(
      value.games.map((game) => game.manifest.id),
      ["shelf-canyon", "shelf-sums"],
    );
    assert.equal(lines.length, 5);
    for (const [line, why] of lines.map((line, i) => [
      line,
      [
        "burn must be one of",
        "stage sample is on no shelf",
        "is not its manifest's",
        "is not on the shelf",
        "is not a content hash",
      ][i]!,
    ]))
      assert.match(line!, new RegExp(why!));
    useShelf(value);
    // Kind and burn class come from the manifest as validated at start.
    const sums = meteredGame("shelf-sums")!;
    assert.equal(sums.kind, "math");
    assert.equal(
      gameRate(sums, DEFAULT_VALUES),
      DEFAULT_VALUES["burn.mathGame"] * 0.5,
    );
    const canyon = meteredGame("shelf-canyon")!;
    assert.equal(canyon.kind, "fun");
    assert.equal(
      gameRate(canyon, DEFAULT_VALUES),
      DEFAULT_VALUES["burn.funGame"],
    );
    assert.equal(gameRate(canyon, { ...DEFAULT_VALUES, "burn.funGame": 4 }), 4);
  } finally {
    shelf.remove();
  }
});

test("a shelf that is configured and missing stops the start; none configured, or rewards offered nowhere, reads nothing", async () => {
  await assert.rejects(
    loadShelf(directoryFiles("/nonexistent-arcade-shelf")),
    /No shelf.json/,
  );
  assert.equal(
    await arcadeShelf({ AMP_ARCADE_SHELF: "/nonexistent" }, undefined),
    undefined,
  );
  assert.equal(await arcadeShelf({}, { kind: "all" } as never), undefined);
  await assert.rejects(
    arcadeShelf({ AMP_ARCADE_SHELF: "relative/shelf" }, {
      kind: "all",
    } as never),
    /absolute path/,
  );
});

test("the image's shelf with no games (a build without the arcade context) starts the arcade with none", async () => {
  // Byte for byte what the Dockerfile's arcade-shelf stage writes then.
  const directory = mkdtempSync(join(tmpdir(), "amp-arcade-empty-"));
  writeFileSync(
    join(directory, "shelf.json"),
    '{\n  "schema": 1,\n  "games": []\n}\n',
  );
  try {
    // Named in the image, with rewards offered nowhere: never read.
    assert.equal(
      await arcadeShelf({ AMP_ARCADE_SHELF: directory }, undefined),
      undefined,
    );
    // With rewards offered: read, and no game, so the arcade says new games
    // are on their way.
    const shelf = await arcadeShelf({ AMP_ARCADE_SHELF: directory }, {
      kind: "all",
    } as never);
    assert.deepEqual(shelf?.games, []);
    const app = await serving(directory);
    try {
      const response = await app.inject({
        method: "GET",
        url: `/api/arcade/any-game/${"a".repeat(20)}/index.html`,
      });
      assert.equal(response.statusCode, 404);
    } finally {
      await app.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("a shelf path names one file of one build, or nothing", () => {
  const hash = "0123456789abcdef0123";
  assert.deepEqual(shelfPath(`flip-canyon/${hash}/assets/a.js`), {
    id: "flip-canyon",
    hash,
    file: "assets/a.js",
  });
  for (const bad of [
    `flip-canyon/${hash}/`,
    `flip-canyon/${hash}`,
    `flip-canyon/${hash}/../../shelf.json`,
    `flip-canyon/${hash}/assets/../../x`,
    `flip-canyon/${hash}/./index.html`,
    `flip-canyon/${hash}//index.html`,
    `flip-canyon/${hash}/a\\b.js`,
    `flip-canyon/${hash}/%2e%2e/x`,
    `flip-canyon/nothash/index.html`,
    `../${hash}/index.html`,
    "shelf.json",
    "",
  ])
    assert.equal(shelfPath(bad), null, bad);
});

/** An API with only the arcade's files: no learner route is reached. */
function serving(directory: string, origins: readonly string[] = []) {
  const repository = {} as Repository;
  return (async () => {
    const shelf = await loadShelf(directoryFiles(directory));
    const app = buildApp({
      repository,
      authenticate: async () => {
        throw new ApiError(401, "Sign in to continue");
      },
      arcade: { shelf, origins },
    });
    await app.ready();
    return app;
  })();
}

test("a game's files: the game's policy, any origin may read, cached for good, nothing else", async () => {
  const shelf = writeTestShelf([testManifest("serve-canyon")]);
  const hash = shelf.hashes["serve-canyon"]!;
  // Something the shelf must never serve: a file beside the build, and a
  // link out of the shelf.
  shelf.put("secret.txt", "not a game's");
  mkdirSync(join(shelf.directory, "serve-canyon", hash, "linked"), {
    recursive: true,
  });
  symlinkSync(
    "/etc/hosts",
    join(shelf.directory, "serve-canyon", hash, "linked", "hosts.js"),
  );
  const app = await serving(shelf.directory);
  try {
    const base = `/api/arcade/serve-canyon/${hash}/`;
    const policy = gamePolicy(`http://localhost:80${base}`);
    const index = await app.inject({
      method: "GET",
      url: `${base}index.html`,
      headers: { host: "localhost:80" },
    });
    assert.equal(index.statusCode, 200);
    assert.equal(index.headers["content-type"], "text/html; charset=utf-8");
    assert.equal(index.headers["content-security-policy"], policy);
    // Opened on its own in a tab, a game's page is sandboxed as its frame
    // is: an opaque origin, never AMP's (verify-arcade-ui opens one).
    const sandboxed = (headers: Record<string, unknown>) =>
      String(headers["content-security-policy"])
        .split("; ")
        .includes(`sandbox ${GAME_SANDBOX}`);
    assert.ok(sandboxed(index.headers));
    assert.equal(index.headers["access-control-allow-origin"], "*");
    assert.equal(index.headers["cross-origin-resource-policy"], "cross-origin");
    assert.equal(
      index.headers["cache-control"],
      "public, max-age=31536000, immutable",
    );
    assert.equal(index.headers["x-content-type-options"], "nosniff");
    assert.equal(index.headers["set-cookie"], undefined);
    assert.match(index.body, /serve-canyon/);
    const script = await app.inject({
      method: "GET",
      url: `${base}assets/main.js`,
      headers: { host: "localhost:80" },
    });
    assert.equal(script.statusCode, 200);
    assert.equal(
      script.headers["content-type"],
      "text/javascript; charset=utf-8",
    );
    assert.equal(script.headers["content-security-policy"], policy);
    assert.ok(sandboxed(script.headers));
    const card = await app.inject({
      method: "GET",
      url: `${base}media/card.webp`,
      headers: { host: "localhost:80" },
    });
    assert.equal(card.headers["content-type"], "image/webp");
    assert.ok(sandboxed(card.headers));

    // No listing, no other build, no way out of the build or the shelf.
    for (const url of [
      base,
      `${base}assets`,
      `${base}assets/`,
      "/api/arcade/",
      "/api/arcade/shelf.json",
      "/api/arcade/secret.txt",
      `/api/arcade/serve-canyon/${"f".repeat(20)}/index.html`,
      `${base}../../../secret.txt`,
      `${base}..%2f..%2f..%2fsecret.txt`,
      `${base}%2e%2e/%2e%2e/%2e%2e/secret.txt`,
      `${base}assets%2f..%2f..%2findex.html`,
      `${base}linked/hosts.js`,
      `/api/arcade/serve-canyon/${hash}%2f..%2f..%2fsecret.txt`,
      `/api/arcade/unknown/${hash}/index.html`,
    ]) {
      const response = await app.inject({
        method: "GET",
        url,
        headers: { host: "localhost:80" },
      });
      assert.equal(response.statusCode, 404, `${url}: ${response.body}`);
      assert.doesNotMatch(response.body, /not a game's|localhost\s/);
      assert.equal(response.headers["cache-control"], "no-store", url);
      // A path still under the shelf's prefix is refused under the
      // policy; one the router resolved out of it is AMP's own not-found.
      if (response.body === "Not on the shelf") {
        assert.ok(
          response.headers["content-security-policy"]?.startsWith(
            "default-src 'none'",
          ),
          url,
        );
        assert.ok(sandboxed(response.headers), url);
      } else assert.deepEqual(response.json(), { error: "Not found" }, url);
    }
  } finally {
    await app.close();
    shelf.remove();
  }
});

test("a game's policy names its directory at every origin AMP is served at, never one a request makes up", async () => {
  const shelf = writeTestShelf([testManifest("origin-canyon")]);
  const hash = shelf.hashes["origin-canyon"]!;
  const app = await serving(shelf.directory, [
    "https://amp.example.test",
    "http://127.0.0.1:4860/",
  ]);
  try {
    const directory = `/api/arcade/origin-canyon/${hash}/`;
    const both = gamePolicy([
      `https://amp.example.test${directory}`,
      `http://127.0.0.1:4860${directory}`,
    ]);
    // Reached through proxies, a request's host matches neither origin;
    // the policy names both directories, the same for every host.
    for (const host of ["evil.example", "localhost:4862", "amp.example.test"]) {
      const response = await app.inject({
        method: "GET",
        url: `${directory}index.html`,
        headers: { host },
      });
      assert.equal(response.statusCode, 200, host);
      assert.equal(response.headers["content-security-policy"], both, host);
      assert.doesNotMatch(
        String(response.headers["content-security-policy"]),
        /evil|localhost/,
      );
      // The policy is the same whatever the host: no Vary on it.
      assert.equal(response.headers.vary, undefined, host);
    }
    // A refusal, of a path that names a directory or of one that names
    // none: a policy that allows nothing, at no origin.
    for (const url of [
      `/api/arcade/unknown/${hash}/index.html`,
      `${directory}missing.js`,
      "/api/arcade/shelf.json",
    ]) {
      const refused = await app.inject({
        method: "GET",
        url,
        headers: { host: "evil.example" },
      });
      assert.equal(refused.statusCode, 404, url);
      assert.equal(
        refused.headers["content-security-policy"],
        REFUSED_POLICY,
        url,
      );
      assert.doesNotMatch(REFUSED_POLICY, /https?:/);
    }
  } finally {
    await app.close();
    shelf.remove();
  }
});

test("with no origin configured, a game's policy names the request's own and varies by host", async () => {
  const shelf = writeTestShelf([testManifest("local-canyon")]);
  const hash = shelf.hashes["local-canyon"]!;
  const app = await serving(shelf.directory);
  try {
    const directory = `/api/arcade/local-canyon/${hash}/`;
    const response = await app.inject({
      method: "GET",
      url: `${directory}index.html`,
      headers: { host: "localhost:5173" },
    });
    assert.equal(
      response.headers["content-security-policy"],
      gamePolicy(`http://localhost:5173${directory}`),
    );
    assert.equal(response.headers.vary, "Host");
  } finally {
    await app.close();
    shelf.remove();
  }
});

test("a request from a game's frame to AMP's API carries no credentials and is refused", async () => {
  const shelf = writeTestShelf([testManifest("frame-canyon")]);
  const app = await serving(shelf.directory);
  try {
    // An opaque frame's request: Origin "null", no cookie (SameSite=Lax
    // cookies are not sent from an opaque origin) and no bearer token
    // (none is in the frame). The policy stops it in the browser
    // (scripts/verify-arcade-ui.ts); were it to arrive, it is refused.
    for (const method of ["GET", "POST"] as const) {
      const response = await app.inject({
        method,
        url: `/api/v1/learners/00000000-0000-4000-8000-000000000000/rewards${method === "POST" ? "/session" : ""}`,
        headers: { origin: "null", "sec-fetch-site": "cross-site" },
        ...(method === "POST" ? { payload: { tab: "frame", seq: 1 } } : {}),
      });
      assert.equal(response.statusCode, 401, response.body);
      assert.equal(response.headers["access-control-allow-origin"], undefined);
    }
  } finally {
    await app.close();
    shelf.remove();
  }
});
