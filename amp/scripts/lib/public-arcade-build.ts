import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { arcadePages } from "../../src/public-arcade/catalog";
import { arcadeDocuments, type ArcadeAssets } from "../../src/public-arcade/pages";
import { assertChildDirected } from "./child-directed";
import { minifyCss } from "./library-css";
import { arcadePlayerScript, libraryScript } from "./library-script";

/**
 * The public arcade's pages (docs/public-arcade.md), written beside the
 * library's by scripts/build-library.tsx while the arcade is on
 * (public-arcade/switch.ts). They take the library's stylesheet and gate, and
 * add a stylesheet, a page script and a player of their own.
 */
const amp = new URL("../../", import.meta.url);

type Emit = (name: string, extension: string, content: string | Uint8Array) => Promise<string>;

export async function buildPublicArcade(options: {
  /** Writes a content-hashed file under /assets/; its address. */
  emit: Emit;
  /** Writes a file under /assets/ by the name it was built with. */
  write: (name: string, content: string | Uint8Array) => Promise<void>;
  library: { css: string; gate: string };
}): Promise<{ assets: ArcadeAssets; documents: Map<string, string> }> {
  const { emit, write } = options;
  const player = await arcadePlayerScript();
  for (const file of [player.js, player.css, ...player.files])
    await write(file.name, file.contents);
  const cards = new Map<string, string>();
  for (const { image } of arcadePages())
    if (!cards.has(image.file))
      cards.set(
        image.file,
        await emit(
          `arcade-${basename(image.file, ".webp")}`,
          "webp",
          await readFile(new URL(`src/public-arcade/${image.file}`, amp)),
        ),
      );
  const css = await minifyCss(
    await readFile(new URL("src/public-arcade/arcade.css", amp), "utf8"),
  );
  const script = await libraryScript("src/web/arcade-entry.ts");
  const assets: ArcadeAssets = {
    css: options.library.css,
    arcadeCss: await emit("arcade", "css", css),
    gate: options.library.gate,
    script: await emit("arcade", "js", script),
    player: `/assets/${player.js.name}`,
    playerCss: `/assets/${player.css.name}`,
    cards,
  };
  const documents = new Map(
    arcadeDocuments(assets).map(([page, html]) => [page.path, html]),
  );
  assertChildDirected(documents, [
    ["arcade.css", css],
    ["arcade.js", script],
    ...[player.js, player.css, ...player.files]
      .filter((file) => /\.(?:js|css)$/.test(file.name))
      .map((file): [string, string] => [file.name, String(file.contents)]),
  ]);
  return { assets, documents };
}
