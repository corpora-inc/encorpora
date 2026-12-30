import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, beforeAll, expect, test } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { useState } from "react";
import { Dialog } from "../Dialog";
import { Sheet } from "../Sheet";
import { heldScrims, holdScrim } from "../scrim";

/*
 * One scrim, ever (Skylar, 2026-12-04: "the classic double backdrop gets
 * darker problem that I hate"). However many modal layers are open, exactly
 * one backdrop dims the page: the top one (ui/scrim.ts, ui/scrim.css). The
 * browser check (scripts/verify-overlay-layers-ui.ts) measures the darkness.
 */

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);

// Run from amp/ (npm run test:foundation); jsdom's import.meta.url is no file.
const web = join(process.cwd(), "src/web");
function files(dir: string, ends: string[]): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory())
      return entry.name === "__tests__" || entry.name === "node_modules"
        ? []
        : files(path, ends);
    return ends.some((end) => entry.name.endsWith(end)) ? [path] : [];
  });
}
const css = files(web, [".css"]);
const code = files(web, [".tsx", ".ts"]);
const read = (file: string) => readFileSync(file, "utf8");
const name = (file: string) => relative(web, file);

/** Where the scrim's color may appear, and why. */
const PAINTERS: Record<string, string> = {
  "ui/scrim.css": "the one scrim",
  "ui/tokens.css": "the token itself",
  // Not a backdrop: the dimmed frame around a camera's aiming square,
  // inside the camera's own box.
  "features/school/join/Join.module.css": "a camera's aiming frame",
  // Not a backdrop: the round play mark on a game's own picture.
  "features/rewards/GamesShelf.module.css": "a picture's play mark",
};

test("only ui/scrim.css paints a backdrop", () => {
  expect(css.length).toBeGreaterThan(20);
  const painting = css
    .filter((file) => /--color-scrim\b/.test(read(file)))
    .map(name)
    .filter((file) => !(file in PAINTERS));
  expect(painting).toEqual([]);
  // A native dialog's backdrop sets only how it dims, never a color.
  const backdrops = css
    .filter((file) => name(file) !== "ui/scrim.css")
    .flatMap((file) =>
      [...read(file).matchAll(/::backdrop\s*\{([^}]*)\}/g)]
        .filter(([, body]) => /\b(background|backdrop-filter)\s*:/.test(body!))
        .map(() => name(file)),
    );
  expect(backdrops).toEqual([]);
});

test("every modal layer's backdrop is held by the one scrim", () => {
  const overlays = code.filter((file) =>
    /\.Overlay\b[\s\S]*?\/>/.test(read(file)),
  );
  expect(overlays.length).toBeGreaterThan(4);
  // A Radix overlay is registered through its ref.
  const loose = overlays
    .filter((file) => {
      const blocks = read(file).match(/<\w+\.Overlay\b[\s\S]*?\/>/g) ?? [];
      return blocks.some((block) => !/ref=\{scrimRef\}/.test(block));
    })
    .map(name);
  expect(loose).toEqual([]);
  // A native modal dialog holds the scrim as it opens.
  // The open library's static pages run no app: their one dialog never
  // covers another, and dims through its own ::backdrop.
  const modal = code.filter(
    (file) =>
      name(file) !== "library-entry.ts" && /\.showModal\(\)/.test(read(file)),
  );
  expect(modal.length).toBeGreaterThan(0);
  expect(
    modal.filter((file) => !/holdScrim\(/.test(read(file))).map(name),
  ).toEqual([]);
});

test("the scrim's own rules: the top one dims, those beneath are clear", () => {
  const rules = read(join(web, "ui/scrim.css"));
  const covered = rules.match(
    /\[data-scrim\]\[data-scrim-covered\][^{]*\{([^}]*)\}/,
  )?.[1];
  expect(covered).toMatch(/background:\s*transparent/);
  expect(covered).toMatch(/backdrop-filter:\s*none/);
  // Part of the app's stylesheet, so every layer finds it loaded.
  expect(read(join(web, "theme.css"))).toMatch(/@import "\.\/ui\/scrim\.css";/);
});

test("held backdrops: only the most recent dims, at any depth, in any order of closing", () => {
  const [a, b, c] = [0, 1, 2].map(() => document.createElement("div"));
  const dimming = () =>
    [a, b, c].filter(
      (el) =>
        heldScrims().includes(el!) && !el!.hasAttribute("data-scrim-covered"),
    );
  const releaseA = holdScrim(a!);
  expect(dimming()).toEqual([a]);
  expect(a!.hasAttribute("data-scrim-over")).toBe(false);
  const releaseB = holdScrim(b!);
  expect(dimming()).toEqual([b]);
  // Opened over a dimmed page: no second fade.
  expect(b!.hasAttribute("data-scrim-over")).toBe(true);
  const releaseC = holdScrim(c!);
  expect(dimming()).toEqual([c]);
  releaseB();
  expect(dimming()).toEqual([c]);
  releaseC();
  expect(dimming()).toEqual([a]);
  releaseA();
  expect(dimming()).toEqual([]);
  expect(heldScrims()).toHaveLength(0);
});

const dimming = () =>
  [...document.querySelectorAll("[data-scrim]")].filter(
    (scrim) => !scrim.hasAttribute("data-scrim-covered"),
  );

test("a dialog over a sheet: one dimming scrim, and the sheet's again when it closes", () => {
  let setDialog: (open: boolean) => void = () => {};
  function Stack() {
    const [dialog, set] = useState(true);
    setDialog = set;
    return (
      <>
        <Sheet open onOpenChange={() => {}} title="Ada Okafor">
          <p>Work</p>
        </Sheet>
        <Dialog open={dialog} onOpenChange={set} title="Remove from class?">
          <p>She keeps her progress.</p>
        </Dialog>
      </>
    );
  }
  render(<Stack />);
  expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(2);
  expect(document.querySelectorAll("[data-scrim]")).toHaveLength(2);
  expect(dimming()).toHaveLength(1);
  // The top one, the dialog's.
  expect(dimming()[0]!.matches("[data-sheet-scrim]")).toBe(false);
  act(() => setDialog(false));
  expect(document.querySelectorAll("[data-scrim]")).toHaveLength(1);
  expect(dimming()).toHaveLength(1);
  expect(dimming()[0]!.matches("[data-sheet-scrim]")).toBe(true);
});

test("three layers deep, still one", () => {
  render(
    <>
      <Sheet open onOpenChange={() => {}} title="One">
        <p>1</p>
      </Sheet>
      <Sheet open onOpenChange={() => {}} title="Two">
        <p>2</p>
      </Sheet>
      <Dialog open onOpenChange={() => {}} title="Three" aboveNavigation>
        <p>3</p>
      </Dialog>
    </>,
  );
  expect(document.querySelectorAll("[data-scrim]")).toHaveLength(3);
  expect(dimming()).toHaveLength(1);
});
