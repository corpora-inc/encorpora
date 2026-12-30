import assert from "node:assert/strict";
import test from "node:test";
import { readFile, readdir } from "node:fs/promises";
import { EngagementClock } from "../src/analytics/engagement.js";
import {
  ACTIVITY_SURFACES,
  isPracticeSurface,
  PRACTICE_SURFACES,
  practiceSurfaceSql,
  THINKING_MS,
  TOUCH_COUNTS_MS,
} from "../src/learning/practice-time.js";

const MINUTE = 60_000;
/** A learner's clock, sampled as the page does: every 30 s, and at a touch. */
function clock() {
  const c = new EngagementClock(0, true, THINKING_MS);
  let now = 0;
  return {
    get active() {
      return c.activeMs;
    },
    /** `ms` pass with the page in front and no touch. */
    wait(ms: number, visible = true) {
      for (const end = now + ms; now < end;) {
        now = Math.min(end, now + 30_000);
        c.sample(now, visible);
      }
    },
    /** A touch, with practice on screen or not. */
    touch(practice = true) {
      c.sample(now, true, true, practice);
    },
    /** A game, the market or another screen is showing. */
    notWork: () => c.restartQuiet(),
  };
}

test("practice time is a problem and its help: never a game, the market or any other screen", () => {
  assert.deepEqual(
    ACTIVITY_SURFACES.filter((surface) => !isPracticeSurface(surface)),
    ["map", "other"],
  );
  for (const surface of PRACTICE_SURFACES)
    assert.ok(ACTIVITY_SURFACES.includes(surface), surface);
  assert.equal(
    practiceSurfaceSql("a.surface"),
    "a.surface IN ('practice','feedback','hint','example','lesson','video')",
  );
});

test("a slow thinker counts: four quiet minutes on a problem, then the answer", () => {
  const c = clock();
  c.touch();
  c.wait(4 * MINUTE);
  // Until they go on, only the minute after the touch is counted.
  assert.equal(c.active, TOUCH_COUNTS_MS);
  c.touch();
  assert.equal(c.active, 4 * MINUTE);
  c.wait(20_000);
  assert.equal(c.active, 4 * MINUTE + 20_000);
});

test("a child who walks away does not: one minute after the last touch, however long the page stays open", () => {
  const c = clock();
  c.touch();
  c.wait(30 * MINUTE);
  assert.equal(c.active, TOUCH_COUNTS_MS);
  // Back after half an hour: that was not thought.
  c.touch();
  assert.equal(c.active, TOUCH_COUNTS_MS);
  // A stretch a second longer than the thinking time is not either.
  c.wait(THINKING_MS + 1_000);
  c.touch();
  assert.equal(c.active, 2 * TOUCH_COUNTS_MS);
  // At the thinking time exactly, it is.
  c.wait(THINKING_MS);
  c.touch();
  assert.equal(c.active, 2 * TOUCH_COUNTS_MS + THINKING_MS);
});

test("quiet time behind another window, or with a game or the market on screen, is never thought", () => {
  const hidden = clock();
  hidden.touch();
  hidden.wait(2 * MINUTE);
  hidden.wait(MINUTE, false);
  hidden.wait(30_000);
  hidden.touch();
  assert.equal(hidden.active, TOUCH_COUNTS_MS);

  // A touch in a game: the quiet time before it was the game's.
  const game = clock();
  game.touch(false);
  game.wait(4 * MINUTE);
  game.touch(false);
  assert.equal(game.active, TOUCH_COUNTS_MS);

  // The market showed, with no touch, until the problem came back: the
  // quiet time before that was the market's. A minute of thought on the
  // problem after it, then the answer: that minute counts.
  const market = clock();
  market.touch();
  market.wait(2 * MINUTE);
  market.notWork();
  market.touch();
  assert.equal(market.active, TOUCH_COUNTS_MS);
  market.wait(2 * MINUTE);
  market.notWork();
  market.wait(MINUTE);
  market.touch();
  assert.equal(market.active, 2 * TOUCH_COUNTS_MS + MINUTE);
});

test("analytics' clock is unchanged: no thinking time without being asked", () => {
  const c = new EngagementClock(0, true);
  c.sample(0, true, true);
  for (let now = 30_000; now <= 4 * MINUTE; now += 30_000) c.sample(now, true);
  c.sample(4 * MINUTE, true, true, true);
  assert.equal(c.activeMs, TOUCH_COUNTS_MS);
});

/** Every file that reads or writes a learner's stored active time. A new one
 * fails here until it says which it is: practice time goes through the one
 * definition, and only these few hold every surface. */
const EVERY_SURFACE: Record<string, string> = {
  "src/schools/evidence.ts": "the heartbeat's writer (and its readers below)",
  "src/research/export.ts": "each surface is its own column",
  "src/schools/privacy.ts": "a person's own records, as stored",
  "src/family/repository.ts": "the tables a family's export and deletion name",
  "src/account/delete-account.ts": "the tables an account's deletion names",
  "src/schools/demo/history.ts": "writes a demo's days",
};
const PRACTICE_ONLY = [
  "src/schools/evidence.ts",
  "src/schools/term-grades.ts",
  "src/schools/demo/term.ts",
  "src/parent-followup/summary.ts",
  "src/rewards/store.ts",
  "src/rewards/class-routes.ts",
  "src/family/projection.ts",
];

async function sources(directory: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(
    new URL(`../${directory}/`, import.meta.url),
    {
      withFileTypes: true,
    },
  )) {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name !== "__tests__") found.push(...(await sources(path)));
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name))
      found.push(path);
  }
  return found;
}

test("every reader of stored active time reads practice time through the one definition", async () => {
  const readers: string[] = [];
  for (const path of await sources("src")) {
    const text = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
    if (!text.includes("amp_active_days")) continue;
    // A mention in a comment alone reads nothing.
    if (
      !/(FROM|JOIN|INTO)\s+amp_active_days|"amp_active_days"|amp_active_days:/.test(
        text,
      )
    )
      continue;
    readers.push(path);
    if (PRACTICE_ONLY.includes(path))
      assert.ok(
        text.includes("practiceSurfaceSql("),
        `${path} must use practiceSurfaceSql`,
      );
    else
      assert.ok(
        path in EVERY_SURFACE,
        `${path} reads amp_active_days: read practice time with practiceSurfaceSql (learning/practice-time.ts) and list it here`,
      );
  }
  for (const path of [...PRACTICE_ONLY, ...Object.keys(EVERY_SURFACE)])
    assert.ok(
      readers.includes(path),
      `${path} no longer reads amp_active_days`,
    );

  // Each read of the days in a practice-only file names the practice surfaces.
  for (const path of PRACTICE_ONLY) {
    const text = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
    const reads = text.split(/(?:FROM|JOIN)\s+amp_active_days/).slice(1);
    assert.ok(reads.length > 0, path);
    for (const after of reads)
      assert.match(
        after.slice(0, 400),
        /practiceSurfaceSql\(/,
        `${path}: a read of amp_active_days without practiceSurfaceSql`,
      );
  }
});
