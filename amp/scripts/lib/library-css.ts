import { readFile } from "node:fs/promises";
import { transform } from "esbuild";
import { printFigureCss, publicationCss } from "../../src/content/print-exercise";
import { printMathStyles } from "../../src/content/PrintMathText";
import { LIBRARY_TARGET } from "./library-script";

/*
 * The library's stylesheet, from its sources: every library page links it
 * (scripts/build-library.tsx), and the public arcade's (lib/public-arcade-build.ts).
 */
const amp = new URL("../../", import.meta.url);

/** Top-level rules and at-rules of a stylesheet, comments removed. */
function topLevelBlocks(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) {
      blocks.push(text.slice(start, i + 1).trim());
      start = i + 1;
    } else if (text[i] === ";" && depth === 0) start = i + 1;
  }
  if (depth !== 0) throw new Error("Unbalanced stylesheet");
  return blocks;
}

/** AMP's tokens, as a reading page needs them: the light roles, the dark
 * ones by system preference, and the scales. Not the app's Colorful look,
 * its explicit theme choice (the library follows the system), or the
 * atlas scene's colors. */
function libraryTokens(tokens: string): string {
  const kept = topLevelBlocks(tokens).filter((block) => {
    const prelude = block.slice(0, block.indexOf("{"));
    return !(
      /data-look|data-theme|@property|@supports/.test(prelude) ||
      /--atlas|--look-/.test(block)
    );
  });
  if (!kept.some((block) => block.includes("prefers-color-scheme: dark")))
    throw new Error("tokens.css: no dark block kept");
  return kept.join("\n");
}

/** A lesson illustration drawn for paper, its ink written into it
 * (library/paper.ts marks it), keeps its paper in the dark theme: the light
 * theme's colors, taken from the light `:root` block so they have one
 * owner. */
function paperTokens(tokens: string): string {
  const light = topLevelBlocks(tokens).find(
    (block) =>
      block.slice(0, block.indexOf("{")).trim() === ":root" &&
      block.includes("--color-surface:"),
  );
  const colors = light?.match(/--color-[\w-]+\s*:[^;]+;/g);
  if (!colors?.length) throw new Error("tokens.css: no light :root colors");
  return `@media screen and (prefers-color-scheme: dark){.library [data-library-paper]{${colors.join("")}color-scheme:light;color:var(--color-on-surface);background:var(--color-figure-paper);border-radius:var(--radius-panel)}}`;
}

/** The printed problems' layout rules (`.print-*`), as the problems render
 * with them; library.css sets their colors from roles. */
function printRules(): string {
  const rules = topLevelBlocks(publicationCss).filter((rule) =>
    rule
      .slice(0, rule.indexOf("{"))
      .split(",")
      .every((selector) => selector.trim().startsWith(".print-")),
  );
  if (!rules.length) throw new Error("publicationCss has no .print- rules");
  return rules.join("\n");
}

export async function minifyCss(css: string) {
  return (await transform(css, { loader: "css", minify: true, target: LIBRARY_TARGET }))
    .code;
}

export async function libraryStylesheet(): Promise<string> {
  const tokens = await readFile(new URL("src/web/ui/tokens.css", amp), "utf8");
  const ownCss = await readFile(new URL("src/library/library.css", amp), "utf8");
  // The app's own look for a lesson and its glossary words, the same files
  // the app loads (web/app/styles.ts), after the library's rules.
  const lessonCss = await Promise.all(
    ["src/web/lesson-sheet.css", "src/web/ui/glossary-term.css"].map((file) =>
      readFile(new URL(file, amp), "utf8"),
    ),
  );
  return minifyCss(
    [
      libraryTokens(tokens),
      paperTokens(tokens),
      printFigureCss(),
      printMathStyles,
      printRules(),
      ownCss,
      ...lessonCss,
    ].join("\n"),
  );
}
