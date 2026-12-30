/**
 * The house interface rules (ui/check, ui/README.md) over AMP's own screens
 * and the arcade's, in a real browser beside the real app and API
 * (app-shell-fixture.ts) on a test database: bars on the bottom edge, fields
 * above a keyboard, overlays that cover and keep focus, nothing moving,
 * turned, small, unnamed or cut off. The screens and what waits on them are
 * in house-screens.ts.
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npm run test:house-ui
 *
 * A fault that is not on the known list fails the run. `--repeat 5` runs the
 * list five times and says which findings came and went: a rule that is not
 * steady here is mended or listed as advisory, never left to fail a run now
 * and then.
 *
 * `--sizes 360x740,844x390` and `--screens practice-typed,games` narrow a run
 * by hand; `--shots <dir>` keeps a picture of each screen that fails;
 * `--json <file>` keeps the reports; `--shelf <dir>` names a shelf already
 * built (default artifacts/house-shelf, built by house-shelf.ts when
 * missing); `--port` moves the web server; `--jobs` is how many screens are
 * judged at once.
 *
 * `--look <dir>` judges nothing: it keeps a picture of the whole page of each
 * screen asked for, at each size asked for (390x844 when none is), dressed
 * as the check dresses it, and of each of its overlays open. For looking at
 * a change before and after it. `--templates a,b` pictures a problem of each
 * of those templates as well (alone, unless `--screens` names screens too):
 * any kind of answer, not only the two the list judges. `--guest /try-it`
 * pictures an address as a visitor with no account. `--then "a;b"`
 * presses those controls in turn (selectors, the last match of each) and
 * keeps a second picture, of what is seen then: a problem answered, the
 * calculator open.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  type Browser,
  type BrowserContext,
  chromium as rawChromium,
} from "playwright";
import { secureChromium } from "../browser-security.mjs";
import type { Product, Screen } from "../../ui/check/src/screens.ts";
import { type Seat, startShellFixture } from "./app-shell-fixture";
import { GAMES, houseScreens } from "./house-screens";
import { practicePath } from "../src/web/features/spaces/identity";
import { closedToRewards, houseFamily } from "./lib/house-family";
import { publicArcadeSite } from "./lib/public-arcade-site";
import { timeLimit } from "./lib/time-limit";

const argument = (key: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const list = (key: string) => {
  const parts = argument(key)
    ?.split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return parts?.length ? parts : undefined;
};
/** What one run found: the check's own, read only by the check. */
type Report = object;
// The check is loaded as the script runs, by its place in the repository:
// AMP's typecheck then needs none of the check's own packages, and the
// browser is AMP's (the check loads none when it is handed one).
const { check, render, renderSteadiness, sizeNamed, steadiness, verdict } =
  (await import(
    new URL("../../ui/check/src/index.ts", import.meta.url).href
  )) as {
    sizeNamed(name: string): { width: number; height: number; touch: boolean };
    check(
      product: Product,
      options: {
        url: string;
        dir: string;
        browser: Browser;
        log?: (line: string) => void;
        screens?: string[];
        sizes?: string[];
        shots?: string;
        jobs?: number;
        prepare?: (context: BrowserContext, screen: Screen) => Promise<void>;
      },
    ): Promise<Report>;
    render(report: Report): string;
    verdict(report: Report): { blocking: unknown[] };
    steadiness(reports: Report[]): { unsteady: unknown[] };
    renderSteadiness(steady: { unsteady: unknown[] }): string;
  };
const repeat = Number(argument("repeat") ?? 1);
if (!Number.isSafeInteger(repeat) || repeat < 1)
  throw new Error("--repeat: a whole number, 1 or more");
timeLimit("house interface rules", 20 * repeat);

const shelfDir = resolve(argument("shelf") ?? "artifacts/house-shelf");
if (!existsSync(`${shelfDir}/shelf.json`))
  execFileSync("node", ["scripts/house-shelf.ts", shelfDir, ...GAMES], {
    stdio: "inherit",
  });
process.env.AMP_PUBLIC_ARCADE = "on";
process.env.AMP_REWARDS = "all";
process.env.AMP_ARCADE_SHELF = shelfDir;

const site = await publicArcadeSite();
const fixture = await startShellFixture({
  webPort: Number(argument("port") ?? 4996),
  middleware: (request, response, next) =>
    closedToRewards(request, response, () =>
      site.handle(request, response, next),
    ),
});
const { product, as, local } = houseScreens(await houseFamily(fixture));
/** How many sign-ins each signed-in state's pages are spread over. */
const SEATS = 8;
let failed = true;
try {
  const browser = await secureChromium(rawChromium).launch();
  try {
    const sizes = list("sizes"),
      only = list("screens"),
      shots = argument("shots"),
      errors = new Set<string>();
    if (shots) await mkdir(shots, { recursive: true });
    const wanted = product.screens
      .map((entry) => entry.name)
      .filter((name) => !only || only.includes(name));
    for (const name of only ?? [])
      if (!wanted.includes(name)) throw new Error(`no screen ${name}`);

    // The API allows each credential so many requests a minute
    // (src/server/rate-limits.ts): a signed-in state's pages take turns on
    // several sign-ins, or a run this wide is refused part way. A refused
    // page draws without what it asked for and fills in late, which reads
    // as a fault of its layout: so a refusal is counted, and fails the run
    // by its own name.
    const seats: Partial<Record<string, Seat[]>> = {
      paid: await fixture.seats(browser, SEATS),
      starter: await fixture.seats(browser, SEATS, "starter"),
    };
    let turn = 0;
    const refused = new Map<string, number>();

    /** A browser dressed for a screen: signed in as it must be, keeping
     * what its browser keeps. */
    const prepare = async (context: BrowserContext, entry: Screen) => {
      // What a page draws from is what it reads. A refused count or visit
      // record (each has a limit of its own) changes nothing on the screen.
      context.on("response", (response) => {
        if (response.status() !== 429 || response.request().method() !== "GET")
          return;
        const at = `${entry.name}, ${new URL(response.url()).pathname}`;
        refused.set(at, (refused.get(at) ?? 0) + 1);
      });
      context.on("weberror", (e) => {
        // The fixture's own script, in a frame with no storage (a
        // game's, or the empty page before the first): not the app's.
        if (
          !/Failed to read the 'localStorage' property/.test(e.error().message)
        )
          errors.add(`${entry.name}: ${e.error().message}`);
      });
      // A problem pictured by its template (`--templates`) is the
      // learner's; an address pictured for a visitor (`--guest`) is no one's.
      const state =
        as[entry.name] ?? (entry.name.startsWith("guest-") ? "guest" : "paid");
      await fixture.dress(context, state, seats[state]?.[turn++ % SEATS]);
      const kept = local[entry.name];
      if (kept)
        // Each record is stamped with the day by the page itself, as
        // it loads: the day free-play.ts `localDay` writes, which a
        // page cannot import. Should the two ever part, the last ask
        // does not open and its screen fails to load.
        await context.addInitScript((entries) => {
          try {
            const at = new Date();
            const day = [
              at.getFullYear(),
              String(at.getMonth() + 1).padStart(2, "0"),
              String(at.getDate()).padStart(2, "0"),
            ].join("-");
            for (const [name, value] of entries)
              localStorage.setItem(name, JSON.stringify({ ...value, day }));
          } catch {
            // A frame with no storage of its own (a game's).
          }
        }, Object.entries(kept));
    };

    const look = argument("look");
    if (look) {
      await mkdir(look, { recursive: true });
      // `--templates a,b`: a problem of each of those templates as well,
      // for a kind of answer the list does not judge.
      const problems = (list("templates") ?? []).map((template): Screen => ({
        name: `problem-${template}`,
        path: practicePath(fixture.paid.jordan.id, { template }),
        ready: ".practice-surface:has(.problem-stage) .answer-dock",
      }));
      // `--guest /try-it`: those addresses as a visitor with no account.
      const visits = (list("guest") ?? []).map((path): Screen => ({
        name: `guest${path.replace(/[^a-z0-9]+/gi, "-")}`,
        path,
        ready: "main, [data-visit]",
      }));
      const extra = [...problems, ...visits];
      for (const entry of [
        ...product.screens.filter(
          (one) => wanted.includes(one.name) && (only || !extra.length),
        ),
        ...extra,
      ])
        for (const size of sizes ?? ["390x844"]) {
          // The browser the check judges this size in.
          const { width, height, touch } = sizeNamed(size);
          const context = await browser.newContext({
            viewport: { width, height },
            isMobile: touch,
            hasTouch: touch,
            deviceScaleFactor: 1,
          });
          try {
            await prepare(context, entry);
            const page = await context.newPage();
            await page.goto(`${fixture.origin}${entry.path}`);
            await page
              .locator(entry.ready)
              .first()
              .waitFor({ state: "visible", timeout: 15_000 });
            await page.waitForTimeout(600);
            const file = `${look}/${entry.name}-${size}.png`;
            await page.screenshot({ path: file, fullPage: true });
            console.log(file);
            // Each overlay of the screen at this size, open, as seen.
            for (const overlay of entry.overlays ?? []) {
              if (overlay.sizes && !overlay.sizes.includes(size)) continue;
              // From the address: a reload keeps what the tab's history
              // holds, an open sheet among it.
              await page.goto("about:blank");
              await page.goto(`${fixture.origin}${entry.path}`);
              await page
                .locator(entry.ready)
                .first()
                .waitFor({ state: "visible", timeout: 15_000 });
              for (const step of overlay.open)
                if ("click" in step)
                  await page.locator(step.click).first().click();
                else if ("wait" in step)
                  await page.locator(step.wait).first().waitFor();
              await page.waitForTimeout(900);
              const opened = `${look}/${entry.name}-${overlay.name.replace(/[^a-z0-9]+/gi, "-")}-${size}.png`;
              await page.screenshot({ path: opened });
              console.log(opened);
            }
            // `--then`: those controls pressed in turn, and what is seen then.
            const then = argument("then")
              ?.split(";")
              .map((part) => part.trim())
              .filter(Boolean);
            if (then?.length) {
              // From the address: a reload keeps what the tab's history
              // holds, an open sheet among it.
              await page.goto("about:blank");
              await page.goto(`${fixture.origin}${entry.path}`);
              await page
                .locator(entry.ready)
                .first()
                .waitFor({ state: "visible", timeout: 15_000 });
              for (const control of then)
                await page.locator(control).last().click();
              await page.waitForTimeout(1200);
              const after = `${look}/${entry.name}-then-${size}.png`;
              await page.screenshot({ path: after });
              console.log(after);
            }
          } finally {
            await context.close();
          }
        }
      await browser.close();
      await fixture.close();
      process.exit(0);
    }

    const jobs = argument("jobs") ? Number(argument("jobs")) : undefined;
    const reports: Report[] = [];
    for (let run = 0; run < repeat; run++) {
      if (repeat > 1) console.error(`run ${run + 1} of ${repeat}`);
      reports.push(
        await check(product, {
          url: fixture.origin,
          dir: ".",
          browser,
          log: (line) => console.error(line),
          screens: wanted,
          ...(sizes ? { sizes } : {}),
          ...(shots ? { shots } : {}),
          ...(jobs ? { jobs } : {}),
          prepare,
        }),
      );
    }
    const report = reports[reports.length - 1]!;
    const json = argument("json");
    if (json)
      await writeFile(
        json,
        `${JSON.stringify(repeat > 1 ? reports : report, null, 2)}\n`,
      );
    console.log(render(report));
    for (const e of errors) console.log(`an error on the page: ${e}`);
    if (repeat === 1) failed = verdict(report).blocking.length > 0;
    else {
      const steady = steadiness(reports);
      console.log(`\n${renderSteadiness(steady)}`);
      failed = steady.unsteady.length > 0;
    }
    if (refused.size) {
      failed = true;
      for (const [at, times] of refused)
        console.log(
          `FAIL  the API refused ${at}, ${times} times (429): the screen was judged without what it asked for, so what is said of it is not to be trusted. Its pages need more sign-ins (SEATS)`,
        );
    }
  } finally {
    await browser.close();
  }
} finally {
  await fixture.close();
}
process.exit(failed ? 1 : 0);
