/**
 * A shelf as `npm run shelf` in arcade/kit writes one, built in a temporary
 * directory from made-up games, for the arcade's tests. No real game is
 * needed: each game is an index.html, a script and its card.
 */
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export function testManifest(id: string, extra: Record<string, unknown> = {}) {
  return {
    schema: 1,
    id,
    version: "0.1.0",
    title: `Game ${id}`,
    pitch: { child: "Drive and flip.", adult: "A made-up game." },
    play: "levels",
    categories: ["racing"],
    bands: ["3-5"],
    math: false,
    contentNotes: [],
    roundSeconds: 60,
    inputs: { touch: true, mouse: true, keyboard: true },
    saves: true,
    multiplayer: "none",
    stage: "internal",
    orientation: "landscape",
    problems: ["chest"],
    skus: { "paint-lime": { price: 120 }, "wheels-gold": { price: 1200 } },
    awards: {
      "first-flip": { amount: 30, repeat: "once" },
      "daily-run": { amount: 20, repeat: "daily" },
      "big-air": { amount: 10, repeat: "session" },
      "huge-air": { amount: 600, repeat: "session" },
    },
    events: {},
    media: { image: "media/card.webp" },
    burn: "standard",
    stress: false,
    ...extra,
  };
}

export type TestShelf = {
  readonly directory: string;
  readonly hashes: Record<string, string>;
  /** Writes a file inside the shelf, as a hand might. */
  put(path: string, text: string): void;
  remove(): void;
};

/** A shelf with these games (by manifest), plus `extra` raw entries for
 * shelf.json. */
export function writeTestShelf(
  manifests: readonly Record<string, unknown>[],
  extra: readonly unknown[] = [],
): TestShelf {
  const directory = mkdtempSync(join(tmpdir(), "amp-arcade-shelf-"));
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), text);
  };
  const hashes: Record<string, string> = {};
  const games = manifests.map((manifest) => {
    const id = manifest.id as string;
    const hash = createHash("sha256").update(id).digest("hex").slice(0, 20);
    hashes[id] = hash;
    put(
      `${id}/${hash}/index.html`,
      `<!doctype html><title>${id}</title><script type="module" src="./assets/main.js"></script>`,
    );
    put(`${id}/${hash}/assets/main.js`, `console.log(${JSON.stringify(id)})`);
    put(`${id}/${hash}/media/card.webp`, `card of ${id}`);
    return { id, hash, entry: `${id}/${hash}/index.html`, manifest };
  });
  put("shelf.json", JSON.stringify({ schema: 1, games: [...games, ...extra] }));
  return {
    directory,
    hashes,
    put,
    remove: () => rmSync(directory, { recursive: true, force: true }),
  };
}
