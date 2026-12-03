/**
 * The first screens' code budget, checked at the end of `npm run build`.
 * Every visitor's phone downloads and runs an entry's code and stylesheets
 * before any screen: the app's (index.html, every route but `/`) or the
 * pitch's light entry (home.html, `/`). A signed-out visitor from an ad gets
 * the pitch, so its document must not spend bandwidth on anything the pitch
 * doesn't show. An entry's code is its script and every chunk the document
 * preloads for it.
 * Sizes are gzip, as served (docker/nginx.conf, level 6). Measured screens:
 * scripts/measure-first-screens.ts.
 *
 *     npx tsx scripts/check-bundle-budget.ts [dist-dir]
 *
 * Raise a limit only with a measurement that shows why; lower it when a
 * change makes room.
 */
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const KB = 1024;
const budget = {
  /** The app's entry code, which every screen but the pitch runs first
   * (2026-11-15: 288 KB, as three chunks: the app, what it shares with the
   * pitch's entry, and its start). 2026-11-17: main 289.2 KB; sign-up's
   * arrival (why a tab signs up, read on every arrival before any screen,
   * the one-hop clean-up of older sign-up addresses, and the analytics
   * title that reads it) adds 1.1 KB that must run first: 290.3 KB.
   * Later 2026-11-17: main 291.0 KB; a handed device's family icon in the
   * bar (it paints with the bar, so nothing moves) and in-frame waits as
   * overlays add 0.2 KB: 291.2 KB. The one validation pattern every form
   * uses (ui/Form, ui/field-validation: messages in the field's own line,
   * never the browser’s bubble) adds 0.2 KB: 291.4 KB.
   * 2026-11-21: main 291.7 KB (298,684 B). Two public routes must be in the
   * router before any screen: the pilot study's list (`/research/pilot`)
   * and the comparisons (`/versus/{-$slug}`: one route for the hub and
   * every page, its loader line, the path pattern the head and GA share,
   * and four chunk names, about 0.26 KB; their screens, words and head
   * writers load with the route). Together: 292.2 KB.
   * Live sessions add 1.3 KB that must run first, after everything that
   * could wait was moved out (Colorful, the raised hand, the cockpit, the
   * reports and every live loader load with their screens): the class and
   * family session routes, the slot for the bar's session action (it paints
   * with the bar, so nothing moves), and the slots for a student's look
   * and hand. The look this device remembers for a learner, put on before
   * their first paint so a Colorful learner never sees Calm first
   * (features/practice/look-ahead.ts), adds 0.5 KB. Whether the page is
   * being left (lib/page-leave.ts), known from the app's start so a live
   * screen that mounts late starts no request the browser will refuse,
   * adds 0.5 KB. Together, measured: 294.8 KB.
   * 2026-11-24: measured 296.5 KB. The 1.7 KB since is what must be known
   * before any screen: who this tab is (lib/student-device.ts: a child's
   * sign-in in another tab never changes it), a handed device's way back
   * to the screen and scroll the parent left, on every route
   * (lib/family-practice-history.ts), a learner's look asked for before
   * their first screen (features/practice/look-ahead.ts `lookFirst`; the
   * read itself is its own chunk), a layer
   * over a layer with one ✕ each (nav/layer-store.ts, nav/entities.ts),
   * and the math faces asked for before a problem paints
   * (app/preload-math-fonts.ts).
   * 2026-12-02: measured 296.9 KB on main (bd05f9422), 297.5 KB with the
   * asks to buy (docs/commerce-experience.md, "Asking"). The 0.6 KB is
   * what the first screen needs to know or route: the five ask and Plans
   * events' shapes the collector checks (0.13 KB), the account's program
   * and ask class in `/me`'s schema, the menu's Plans entry (who is on a
   * trial, and the screen Plans opens over), and Plans' route under its
   * three hosts. Plans, the cards, their words, store and prices load with
   * their screens.
   * Round qa/2026-12-02: measured 297.7 KB (304,832 B) with the first
   * result beside the asks. The 0.2 KB is the first result's four events'
   * shapes the collector checks and `/me`'s family-student flag; the
   * result's sheet, dots and workbook load with practice, and the asks'
   * card is its own chunk (features/ask/AskCard).
   * The checkpoints (learning/checkpoints.ts): measured 304,934 B, 102 B
   * more, under the same budget: their three events' shapes, the ask's
   * checkpoint moments and the rule's checkpoint in place of its two
   * milestones. Their sheet, lines and card load on their own.
   * Answering before an account (docs/parent-signup.md): measured 298.7 KB
   * (305,865 B), +1.0 KB. What must run first: the visit's eight events' shapes the
   * collector checks, this browser's visit (features/try/visit-store.ts,
   * which the pitch reads too, and which "/start" reads to route a new
   * account to "Who answered these?"), the two routes and their titles. The
   * screens, their words and their requests load with `/try-it`. */
   * Study application (funnel2-study): measured 297.9 KB (305,073 B), up
   * 241 B. The 0.2 KB is what a first load must know of `/schools/study`
   * without loading it: its route and lazy chunk's file list, its title,
   * description and share card, its place in the public document list, and
   * the one `school_door` event's shape the collector checks. The form, its
   * words, draft store and the doors load with their screens. */
  entryJs: 299.0 * KB,
  /** The pitch's light entry: React, the pitch and its measurement, no app
   * (2026-11-15: 152 KB). */
  pitchJs: 160 * KB,
  /** The global stylesheets, render-blocking everywhere (57 KB). */
  entryCss: 60 * KB,
  /** Pathways' own code; the 3D map (three.js) loads only when chosen. */
  pathwaysJs: 15 * KB,
  /** Practice's code beyond the entry: the app screen and the practice
   * workspace with everything they import (2026-11-15: 525 KB; 696 KB
   * while the coin and bill pictures were inside it). 2026-12-03: 533.2 KB
   * once the first result and the checkpoints became their own chunk
   * (features/level/first-result.ts `loadResultSheets`), asked for as the
   * answer that brings one is given. 2026-12-03:
   * measured 540.3 KB (553,283 B; +0.5 KB, 539.8 before) once `/try-it` shares the
   * workspace, its feedback and the level dots: the modules both screens
   * use become their own chunks, each with its own import lines. Nothing
   * was added to practice itself. */
  practiceJs: 540.4 * KB,
};

const dist = process.argv[2]
  ? new URL(`file://${process.argv[2].replace(/\/?$/, "/")}`)
  : new URL("../dist/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, dist));
const gz = (path: string) => gzipSync(read(path), { level: 6 }).length;
const home = read("home.html").toString();
const shell = read("index.html").toString();
/** A document's entry script and the modules it preloads. */
const code = (html: string) =>
  [
    ...html.matchAll(
      /<(?:script type="module"[^>]*src|link rel="modulepreload"[^>]*href)="\/(assets\/[^"]+\.js)"/g,
    ),
  ].map((match) => match[1]!);
const sheets = (html: string) =>
  [
    ...html.matchAll(
      /<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"/g,
    ),
  ].map((match) => match[1]!);
const entry = code(shell);
const css = sheets(shell);
const pitch = code(home);
if (!entry.length || !css.length || !pitch.length)
  throw new Error("check-bundle-budget: no entry in index.html or home.html");
const total = (files: string[]) =>
  files.reduce((sum, file) => sum + gz(file), 0);
const assets = readdirSync(new URL("assets/", dist));
const pathways = assets.find((name) => /^PathwaysScreen-.*\.js$/.test(name));
if (!pathways) throw new Error("check-bundle-budget: no PathwaysScreen chunk");

/** A chunk and every chunk it imports statically, as built. */
const closure = (file: string, seen = new Set<string>()) => {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, next] of read(file)
    .toString()
    .matchAll(/(?:from|import)\s*"\.\/([^"]+\.js)"/g))
    closure(`assets/${next}`, seen);
  return seen;
};
const chunk = (pattern: RegExp) => {
  const name = assets.find((file) => pattern.test(file));
  if (!name) throw new Error(`check-bundle-budget: no chunk ${pattern}`);
  return `assets/${name}`;
};
const shared = new Set<string>();
for (const file of entry) closure(file, shared);
const practice = [
  ...new Set([
    ...closure(chunk(/^LegacyApp-.*\.js$/)),
    ...closure(chunk(/^PracticeWorkspace-.*\.js$/)),
  ]),
].filter((file) => !shared.has(file));

const failures: string[] = [];
const check = (name: string, size: number, limit: number) => {
  console.log(
    `${name}: ${(size / KB).toFixed(1)} KB gzip (budget ${limit / KB} KB)`,
  );
  if (size > limit) failures.push(`${name} is over its budget`);
};
check("entry JS", total(entry), budget.entryJs);
check("pitch JS", total(pitch), budget.pitchJs);
check("entry CSS", total(css), budget.entryCss);
check("Pathways JS", gz(`assets/${pathways}`), budget.pathwaysJs);
check(
  "practice JS",
  practice.reduce((sum, file) => sum + gz(file), 0),
  budget.practiceJs,
);
// Coins and bills are files the browser caches (src/web/scene/money-art.ts),
// never pictures inside the code every deploy re-sends.
for (const file of assets.filter((name) => name.endsWith(".js")))
  if (
    /data:image\/(?:webp|svg\+xml);base64,/.test(
      read(`assets/${file}`).toString(),
    )
  )
    failures.push(`${file} embeds a picture as a data URL`);
// The signed-out pitch carries no app code it doesn't show: not the app's
// auth layer, nor the auth clients it wraps, nor the router (the pitch moves
// through features/pitch/nav.tsx). Each is recognized by a string only it
// contains; the app's entry, which does carry them, proves the strings
// still identify them in a build.
const authCode: [string, string][] = [
  ["src/web/auth.ts", "School sign out did not finish"],
  ["better-auth", "better-auth:focus-manager"],
  ["oidc-client-ts", '"oidc."'],
  ["@simplewebauthn/browser", "WebAuthn is not supported in this browser"],
  ["@tanstack/react-router", "__TSR_index"],
];
const pitchClosure = new Set<string>();
for (const file of pitch) closure(file, pitchClosure);
const appClosure = new Set<string>();
for (const file of entry) closure(file, appClosure);
const contains = (files: Set<string>, text: string) =>
  [...files].some((file) => read(file).toString().includes(text));
for (const [module, text] of authCode) {
  if (contains(pitchClosure, text))
    failures.push(`the pitch's code includes ${module}, which it never shows`);
}
// One of them must still be found where it belongs, or the check proves
// nothing (a string renamed away in a build).
if (!authCode.some(([, text]) => contains(appClosure, text)))
  failures.push("check-bundle-budget: no app code found in the app entry");
// The pitch shows no math and needs no math fonts.
if (/as="font"/.test(home))
  failures.push("the pitch document preloads fonts it doesn't show");
// The pitch asks for its two boot answers with the document.
for (const api of ["/api/v1/auth-config", "/api/auth/get-session"])
  if (!home.includes(`href="${api}"`))
    failures.push(`the pitch document doesn't preload ${api}`);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("Bundle budget met.");
