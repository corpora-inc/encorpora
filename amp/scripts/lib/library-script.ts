import { build } from "esbuild";
import { build as viteBuild, type Plugin } from "vite";
import type { RollupOutput } from "rollup";

/** The browsers the library's scripts and stylesheet are built for: Vite's
 * baseline (vite.config.ts `build.target`). */
export const LIBRARY_TARGET = [
  "chrome107",
  "edge107",
  "firefox104",
  "safari16",
];

const amp = new URL("../../", import.meta.url);

/** The stand-ins the library's scripts carry for zod and React
 * (library-stubs/): modules they share with the app import both, and these
 * scripts never call either. */
export const LIBRARY_STUBS = {
  "zod/mini": new URL("scripts/lib/library-stubs/zod-mini.ts", amp).pathname,
  react: new URL("scripts/lib/library-stubs/react.ts", amp).pathname,
};

/** One of the library's scripts (`src/web/library-*.ts`), bundled as the
 * build ships it: a classic script (`iife`) or a module. */
export async function libraryScript(
  entry: string,
  iife = true,
): Promise<string> {
  const result = await build({
    entryPoints: [new URL(entry, amp).pathname],
    bundle: true,
    minify: true,
    write: false,
    format: iife ? "iife" : "esm",
    target: LIBRARY_TARGET,
    // The gate is a classic script: no `"use strict"` banner on its budget.
    tsconfigRaw: { compilerOptions: { alwaysStrict: false } },
    alias: LIBRARY_STUBS,
    logLevel: "warning",
  });
  return result.outputFiles[0]!.text;
}

/** One file of the film player's build: its served name and bytes. */
export type BuiltFile = { name: string; contents: string | Uint8Array };

/** Money art as files, as the app's build serves it (vite.config.ts
 * `sceneArtFiles`): `coin-art` and `bill-art` resolve to their `.files.ts`,
 * so no picture rides inside the code. */
const sceneArtFiles: Plugin = {
  name: "amp-library-scene-art-files",
  enforce: "pre",
  async resolveId(source, importer, options) {
    if (!/(?:^|\/)(?:coin|bill)-art(?:\.[jt]s)?$/.test(source)) return;
    const resolved = await this.resolve(source, importer, {
      ...options,
      skipSelf: true,
    });
    if (resolved && /\/src\/web\/scene\/(?:coin|bill)-art\.ts$/.test(resolved.id))
      return resolved.id.replace(/\.ts$/, ".files.ts");
  },
};

/** A module a public page loads when a visitor reaches for it, as built. */
export type BuiltModule = {
  js: BuiltFile;
  css: BuiltFile;
  files: BuiltFile[];
};

/**
 * One such module (`src/web/<name>.ts` or `.tsx`) and its stylesheet, built
 * by Vite, as the app builds the same code, in a build of its own so the
 * app's chunks never change for it. Its assets are named as the app's build
 * names them (content hashes), so a coin the app already serves is the same
 * file.
 */
async function pageModule(
  name: string,
  entry: string,
  /** Where the files are served, for a module with parts of its own to load
   * (a lazy chunk's stylesheet is asked for by its address). */
  base?: string,
): Promise<BuiltModule> {
  const output = (await viteBuild({
    configFile: false,
    root: new URL(".", amp).pathname,
    ...(base ? { base } : {}),
    logLevel: "warn",
    publicDir: false,
    plugins: [sceneArtFiles],
    esbuild: { jsx: "automatic" },
    define: { "process.env.NODE_ENV": '"production"' },
    build: {
      write: false,
      target: LIBRARY_TARGET,
      modulePreload: false,
      copyPublicDir: false,
      reportCompressedSize: false,
      rollupOptions: {
        input: { [name]: new URL(entry, amp).pathname },
        preserveEntrySignatures: "exports-only",
        // zod's comments that Rollup reads as misplaced annotations: the
        // app's build says the same and drops them.
        onwarn(warning, warn) {
          if (warning.code !== "INVALID_ANNOTATION") warn(warning);
        },
        output: {
          format: "es",
          entryFileNames: "[name]-[hash].js",
          chunkFileNames: `${name}-[name]-[hash].js`,
          assetFileNames: "[name]-[hash][extname]",
        },
      },
    },
  })) as RollupOutput | RollupOutput[];
  const chunks = (Array.isArray(output) ? output : [output]).flatMap(
    (result) => result.output,
  );
  const built = (file: (typeof chunks)[number]): BuiltFile => ({
    name: file.fileName.replace(/^assets\//, ""),
    contents: file.type === "chunk" ? file.code : file.source,
  });
  const entryChunk = chunks.find((file) => file.type === "chunk" && file.isEntry);
  const css = chunks.find(
    (file) => file.type === "asset" && new RegExp(`^(?:assets/)?${name}-[\\w-]+\\.css$`).test(file.fileName),
  );
  if (!entryChunk || !css) throw new Error(`${name} built no script or stylesheet`);
  return {
    js: built(entryChunk),
    css: built(css),
    files: chunks.filter((file) => file !== entryChunk && file !== css).map(built),
  };
}

/** The library's film player (`src/web/library-film.ts`), imported when a
 * visitor reaches for a film. */
export const filmPlayerScript = () =>
  pageModule("library-film", "src/web/library-film.ts");

/** The public arcade's player (`src/web/arcade-player.tsx`), imported when a
 * visitor reaches for a game or the avatar maker. */
export const arcadePlayerScript = () =>
  pageModule("arcade-player", "src/web/arcade-player.tsx", "/assets/");
