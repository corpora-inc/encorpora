// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const WEB = fileURLToPath(new URL("../../../", import.meta.url));
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory())
      return name === "__tests__" ? [] : files(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });

// The film catalogue grows with every film. It is its own chunk, loaded where
// films are listed (film-catalogue.ts); a static import anywhere else puts it
// in that module's chunk, and from LegacyApp or practice in every session's
// first download (scripts/check-bundle-budget.ts).
test("the web app imports the film catalogue only on demand, or with the lesson layer", () => {
  const statically = files(WEB)
    .filter((file) =>
      /^\s*(?:import|export)\b[^;]*?from\s*"[^"]*content\/(?:lesson-films|film-posters)"/m.test(
        readFileSync(file, "utf8"),
      ),
    )
    .map((file) => relative(WEB, file));
  // The lesson layer is a chunk of its own (nav/LayerHost.tsx loads it): its
  // film button is there in the frame the lesson first paints.
  expect(statically).toEqual(["features/pathways/LessonDialog.tsx"]);
  expect(
    readFileSync(join(WEB, "nav/LayerHost.tsx"), "utf8"),
  ).toMatch(/import\("\.\.\/features\/pathways\/LessonDialog"\)/);
  expect(
    readFileSync(join(WEB, "features/films/film-catalogue.ts"), "utf8"),
  ).toMatch(/import\("\.\.\/\.\.\/\.\.\/content\/lesson-films"\)/);
});
