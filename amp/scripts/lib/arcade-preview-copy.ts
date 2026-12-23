/**
 * What the arcade preview (scripts/arcade-preview.sh) changes in its own copy
 * of the source before building it, so a QA session sees every game and is
 * not cut off. The words that ask for it are read here and by nothing a
 * release builds or runs: a production build given them is unchanged.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SCHEDULE } from "../../src/public-arcade/schedule";

export type PreviewWords = {
  /** Every game a shelf may carry, or only those whose `game.json` says
   * `"public": true`. */
  shelf: "all" | "public";
  /** Free play a day in this preview; null leaves the real amount. */
  freeSeconds: number | null;
};

/** Four hours: a QA session. */
export const PREVIEW_FREE_SECONDS = 4 * 60 * 60;

/** `AMP_PUBLIC_ARCADE_SHELF` (`all`, the default here, or `public`) and
 * `AMP_PUBLIC_ARCADE_FREE_SECONDS` (whole seconds, or `real`). */
export function previewWords(env: Record<string, string | undefined>): PreviewWords {
  const shelf = env.AMP_PUBLIC_ARCADE_SHELF?.trim() || "all";
  if (shelf !== "all" && shelf !== "public")
    throw new Error(`AMP_PUBLIC_ARCADE_SHELF is "all" or "public"; "${shelf}" is neither`);
  const free = env.AMP_PUBLIC_ARCADE_FREE_SECONDS?.trim() || String(PREVIEW_FREE_SECONDS);
  if (free !== "real" && !/^[1-9]\d{0,5}$/.test(free))
    throw new Error(`AMP_PUBLIC_ARCADE_FREE_SECONDS is whole seconds or "real"; "${free}" is neither`);
  return { shelf, freeSeconds: free === "real" ? null : Number(free) };
}

/** `free-play.ts` with another amount. What the pages say of it stays the
 * real amount's words, so a page reads as it will in production. */
export function withFreeSeconds(source: string, seconds: number): string {
  // The real amount is a number, or the schedule's hard stop (src/public-arcade/schedule.ts).
  const amount = /(export const FREE_PLAY_SECONDS(?:: number)? = )(\d+|SCHEDULE\.stopAtSeconds);/;
  const words = /(export const freePlayWords = )[^;]*FREE_PLAY_SECONDS[^;]*;/;
  const found = amount.exec(source)?.[2];
  const real = found === "SCHEDULE.stopAtSeconds" ? String(SCHEDULE.stopAtSeconds) : found;
  if (!real || !words.test(source))
    throw new Error("free-play.ts has changed: scripts/lib/arcade-preview-copy.ts no longer finds the free amount in it");
  return source
    .replace(words, (_, start: string) => `${start}"${Math.round(Number(real) / 60)} minutes";`)
    .replace(amount, (_, start: string) => `${start}${seconds};`);
}

/** Changes the copy at `root` (a directory laid out as the repository). */
export function changeCopy(root: string, words: PreviewWords): void {
  if (words.shelf === "all") {
    const games = join(root, "arcade/games");
    for (const id of readdirSync(games)) {
      const file = join(games, id, "game.json");
      if (!existsSync(file)) continue;
      const manifest = JSON.parse(readFileSync(file, "utf8")) as object;
      writeFileSync(file, `${JSON.stringify({ ...manifest, public: true }, null, 2)}\n`);
    }
  }
  if (words.freeSeconds !== null) {
    const file = join(root, "amp/src/public-arcade/free-play.ts");
    writeFileSync(file, withFreeSeconds(readFileSync(file, "utf8"), words.freeSeconds));
  }
}
