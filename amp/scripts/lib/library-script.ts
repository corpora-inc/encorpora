import { build } from "esbuild";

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
