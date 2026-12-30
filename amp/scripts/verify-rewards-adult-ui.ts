/**
 * The adult's side of games (docs/rewards.md) in a real browser: a teacher's
 * class Settings and report, and a family's one Games page, at 320, 390, 768
 * and 1280 px, light and dark.
 *
 * - Open to the class (`AMP_REWARDS=all` on this stack): the games' controls
 *   paints with the page (no layout shift on load); the switch turns it on
 *   and back off with nothing above it moving, and the rows it opens fold
 *   open only after the press (ui/Reveal); when they can play, the daily
 *   limit and a child left off each save, and survive a reload.
 * - The arcade's games (a real shelf: `--shelf <dir>`, built to
 *   artifacts/arcade-shelf when missing): every one on; turning one off
 *   moves nothing above it and is saved; its sheet says what it is, leaves
 *   one child off it, and the game itself opens to try, over the page, and
 *   closes back to the sheet, with no request but its own files.
 * - What was played (a class's report, the children on a family's page)
 *   paints whole from its route, keeps its period across a reload, and
 *   changing the period moves nothing above the figures.
 * - A family's Settings holds one row for games: how they stand, and the way
 *   to the page.
 * - Not open to the class (the server's `{available: false}`): the same
 *   Settings pages have nothing of games, and the games' own address says
 *   they aren't open.
 * - A second parent (a family's teacher too) sees what the holder set.
 * - Everywhere: no horizontal overflow, no word broken across lines in a
 *   label, no failed request and no console error.
 *
 * Screenshots go to `--out` (default artifacts/rewards-adult).
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npx tsx scripts/verify-rewards-adult-ui.ts [--port 4996]
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import pg from "pg";
import {
  chromium as rawChromium,
  type Browser,
  type BrowserContext,
  type Page,
} from "playwright";
import { secureChromium } from "../browser-security.mjs";
import {
  PERSONA_PASSPHRASE,
  personaEmail,
} from "../src/web/features/dev/persona-list";
import { startPersonaStack } from "./persona-stack";
import { timeLimit } from "./lib/time-limit";

timeLimit("rewards adult UI", 20);

const chromium = secureChromium(rawChromium);
const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const OUT = argument("out") ?? "artifacts/rewards-adult";
const WIDTHS = (argument("widths") ?? "320,390,768,1280")
  .split(",")
  .map(Number);
await mkdir(OUT, { recursive: true });
// The shelf: every shippable game, built as AMP serves it.
const shelfDir = resolve(argument("shelf") ?? "artifacts/arcade-shelf");
if (!existsSync(`${shelfDir}/shelf.json`))
  execFileSync("npm", ["run", "-s", "shelf", "--", shelfDir], {
    cwd: "../arcade/kit",
    stdio: "inherit",
  });
// The stack's API reads them: rewards open to every class and family here,
// and the shelf.
process.env.AMP_REWARDS = "all";
process.env.AMP_ARCADE_SHELF = shelfDir;
const stack = await startPersonaStack({
  webPort: Number(argument("port") ?? 4996),
  personas: ["teacher-class", "family", "second-parent"],
  name: "rewards_adult_ui",
  out: OUT,
});
const { origin } = stack;
const db = new pg.Pool({ connectionString: stack.database, max: 2 });
const failures: string[] = [];
const check = (ok: unknown, message: string, detail?: unknown) => {
  if (!ok)
    failures.push(
      detail === undefined ? message : `${message}: ${JSON.stringify(detail)}`,
    );
};

/** From the first frame: layout shifts, those right after a press apart. */
const OBSERVER = `(() => {
  const w = window;
  w.__name = (fn) => fn;
  w.__shift = 0;
  w.__inputShift = 0;
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.hadRecentInput) w.__inputShift += entry.value;
        else w.__shift += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  } catch {}
})();`;
const shiftOf = (page: Page) =>
  page.evaluate(() => (window as unknown as { __shift: number }).__shift);
const resetShift = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { __shift: number }).__shift = 0;
  });
const settle = (page: Page, ms = 450) => page.waitForTimeout(ms);

/** Where each thing a person reads or presses in `scope` is, above `limit`
 * (a y in page coordinates) when given. */
const boxes = (page: Page, scope: string, limit = Infinity) =>
  page
    .locator(
      `${scope} :is(h1, h2, h3, p, [role=radio], [role=switch], button, a, dt, dd)`,
    )
    .evaluateAll(
      (nodes, below) =>
        nodes
          .filter((node) => (node as HTMLElement).offsetParent !== null)
          .map((node) => {
            const box = node.getBoundingClientRect();
            return {
              y: box.top + window.scrollY,
              key: [
                // A paragraph by its place: a description that says
                // something else in the same room has not moved.
                node.tagName === "P"
                  ? "p"
                  : (node.getAttribute("aria-label") ?? node.textContent ?? "")
                      .trim()
                      .slice(0, 24),
                ...[box.x, box.top + window.scrollY, box.width, box.height].map(
                  (value) => Math.round(value * 10) / 10,
                ),
              ].join(" "),
            };
          })
          .filter((box) => box.y < (below as number))
          .map((box) => box.key),
      limit,
    );

/** No sideways scroll, and no word split across two lines in `scope`. */
async function fits(page: Page, scope: string, tag: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  check(overflow <= 0, `${tag}: no horizontal overflow`, overflow);
  const broken = await page.locator(scope).evaluateAll((roots) => {
    const split: string[] = [];
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? "";
        const parent = node.parentElement;
        if (!parent || parent.offsetParent === null) continue;
        // A hyphenated compound may break at its hyphen ("top-|10").
        for (const match of text.matchAll(/[^\s-]+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const lines = new Set(
            [...range.getClientRects()]
              .filter((rect) => rect.width > 0)
              .map((rect) => Math.round(rect.top)),
          );
          if (lines.size > 1) split.push(match[0]);
        }
      }
    }
    return split;
  });
  check(broken.length === 0, `${tag}: no word broken across lines`, broken);
}

async function signedIn(
  browser: Browser,
  person: string,
  width: number,
  colorScheme: "light" | "dark",
) {
  const context = await browser.newContext({
    viewport: { width, height: width < 600 ? 844 : 900 },
    colorScheme,
  });
  await context.addInitScript(OBSERVER);
  const response = await context.request.post(
    `${origin}/api/auth/sign-in/email`,
    {
      headers: { Origin: origin },
      data: { email: personaEmail(person), password: PERSONA_PASSPHRASE },
    },
  );
  assert.ok(response.ok(), `${person} signs in: ${response.status()}`);
  return context;
}
async function bearer(context: BrowserContext) {
  const session = (await (
    await context.request.get(`${origin}/api/auth/get-session`)
  ).json()) as { session: { token: string; userId: string } };
  return {
    headers: {
      Authorization: `Bearer ${session.session.token}`,
      Origin: origin,
    },
    account: `amp|${session.session.userId}`,
  };
}
/** Fails on any console error or failed request the page makes. */
function watch(page: Page, tag: string) {
  // Product analytics' own rate limit, hit by a check that loads dozens of
  // pages a minute from one address, is not this screen's failure.
  const analytics = (url: string) => url.includes("/api/v1/events");
  page.on("console", (message) => {
    if (message.type() === "error" && !analytics(message.location().url))
      failures.push(`${tag}: console error: ${message.text().slice(0, 200)}`);
  });
  page.on("response", (response) => {
    if (
      response.url().includes("/api/") &&
      !analytics(response.url()) &&
      response.status() >= 400
    )
      failures.push(
        `${tag}: ${response.status()} ${new URL(response.url()).pathname}`,
      );
  });
}

/** Some time banked, a market session with game time, and practice today,
 * for every learner of a class, so the report has something to read. Made
 * up. */
async function seedRewards(classId: string) {
  const learners = (
    await db.query(
      `SELECT p.learner_id FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id
       WHERE e.class_id=$1 AND e.role='student' AND p.learner_id IS NOT NULL ORDER BY p.id`,
      [classId],
    )
  ).rows.map((row) => row.learner_id as string);
  for (const [index, learner] of learners.entries()) {
    const earned = (12 + ((index * 7) % 30)) * 60;
    await db.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
       VALUES($1,$2,$3,'correct',$4,'time-bank-v1',repeat('0',64))`,
      [randomUUID(), learner, earned, `fixture:${randomUUID()}`],
    );
    if (index % 3 === 2) continue; // Some never visit: a dash, not a zero.
    const minutes = 4 + (index % 4) * 2;
    const session = randomUUID();
    const ledger = randomUUID();
    await db.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
       VALUES($1,$2,-180,'market',$3,'time-bank-v1',repeat('0',64))`,
      [ledger, learner, session],
    );
    await db.query(
      `INSERT INTO amp_reward_sessions(id,learner_id,terms_id,policy_version,day,started_at,activity,active,
         last_seen_at,tab_id,tab_seq,charged,active_seconds,game_seconds,ended_at,end_reason,ledger_id)
       VALUES($1,$2,repeat('0',64),'time-bank-v1',(now() AT TIME ZONE amp_learner_zone($2))::date,
         now()-make_interval(mins=>$3+1),'hub',true,now()-interval '1 minute','fixture',1,180,$3*60,180,
         now()-interval '1 minute','saved',$4)`,
      [session, learner, minutes, ledger],
    );
  }
}

const browser = await chromium.launch();
let failed = false;
try {
  // ---- who and where --------------------------------------------------
  const lead = await signedIn(browser, "teacher-class", 1280, "light");
  const teacher = await bearer(lead);
  const { org: orgId, class: classId } = (
    await db.query(
      `SELECT c.org_id AS org,c.id AS class FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id
       JOIN amp_classes c ON c.id=e.class_id JOIN amp_orgs o ON o.id=c.org_id
       WHERE p.account_id=$1 AND e.role='teacher' AND o.kind<>'family' AND c.archived_at IS NULL
       ORDER BY c.created_at LIMIT 1`,
      [teacher.account],
    )
  ).rows[0] as { org: string; class: string };
  assert.ok(classId, "the teacher's class");
  const parentContext = await signedIn(browser, "family", 1280, "light");
  const parent = await bearer(parentContext);
  const families = (await (
    await parentContext.request.get(`${origin}/api/v1/families`, {
      headers: parent.headers,
    })
  ).json()) as { families: { familyId: string; role: string }[] };
  const familyId = families.families.find(
    (entry) => entry.role === "holder",
  )!.familyId;
  const familyClass = (
    await db.query(
      "SELECT class_id FROM amp_families WHERE account_id=$1 ORDER BY created_at LIMIT 1",
      [parent.account],
    )
  ).rows[0].class_id as string;
  await seedRewards(classId);
  await seedRewards(familyClass);

  const api = (klass: string) =>
    `${origin}/api/v1/school/classes/${klass}/rewards`;
  const reset = async (
    context: BrowserContext,
    headers: Record<string, string>,
    klass: string,
  ) => {
    const sent = await context.request.post(api(klass), {
      headers,
      data: {
        enabled: false,
        marketOpens: "always",
        marketDays: [],
        dials: { "limit.dailySeconds": null },
      },
    });
    assert.ok(sent.ok(), `reset ${klass}: ${sent.status()}`);
    const view = (await (
      await context.request.get(api(klass), { headers })
    ).json()) as { students: { id: string; leftOff: boolean }[] };
    for (const student of view.students.filter((entry) => entry.leftOff))
      await context.request.post(`${api(klass)}/students/${student.id}`, {
        headers,
        data: { leftOff: false },
      });
    for (const game of await gamesOf(context, headers, klass)) {
      await context.request.post(`${api(klass)}/games/${game.id}`, {
        headers,
        data: { on: true },
      });
      for (const student of game.leftOff)
        await context.request.post(
          `${api(klass)}/games/${game.id}/students/${student}`,
          { headers, data: { leftOff: false } },
        );
    }
  };
  const gamesOf = async (
    context: BrowserContext,
    headers: Record<string, string>,
    klass: string,
  ) =>
    (
      (await (
        await context.request.get(`${api(klass)}/games`, { headers })
      ).json()) as {
        games: { id: string; title: string; on: boolean; leftOff: string[] }[];
      }
    ).games;
  const stored = async (
    context: BrowserContext,
    headers: Record<string, string>,
    klass: string,
  ) =>
    (await (await context.request.get(api(klass), { headers })).json()) as {
      settings: {
        enabled: boolean;
        marketOpens: string;
        marketDays: number[];
        dials: Record<string, unknown>;
      };
      students: { id: string; name: string; leftOff: boolean }[];
    };

  /** The arcade's games: one turned off, one child left off another, and
   * that one tried. */
  async function gamesRow(
    page: Page,
    tag: string,
    shot: (name: string) => Promise<unknown>,
    target: {
      klass: string;
      context: BrowserContext;
      headers: Record<string, string>;
    },
  ) {
    const row = page.locator('[data-setting="games"]');
    const shelf = await gamesOf(target.context, target.headers, target.klass);
    const [first, second] = shelf as [(typeof shelf)[0], (typeof shelf)[0]];
    check(
      (await row.locator("[data-reward-game]").count()) === shelf.length &&
        (await row.getByRole("switch", { checked: true }).count()) ===
          shelf.length,
      `${tag}: every game on the shelf, on`,
    );
    const small = await row
      .locator("[data-reward-game] button")
      .evaluateAll((nodes) =>
        nodes
          .map((node) => node.getBoundingClientRect())
          .filter((box) => box.width < 44 || box.height < 44)
          .map((box) => [box.width, box.height]),
      );
    check(small.length === 0, `${tag}: a game's targets are 44 px`, small);
    const toggle = row.getByRole("switch", { name: first.title });
    await toggle.scrollIntoViewIfNeeded();
    // A row wider than its place would slide every row under the fold.
    const edges = await page
      .locator("[data-rewards-controls] [data-setting] h2")
      .evaluateAll((nodes) => [
        ...new Set(nodes.map((node) => node.getBoundingClientRect().left)),
      ]);
    check(edges.length === 1, `${tag}: every row starts at one edge`, edges);
    await settle(page);
    await resetShift(page);
    const before = await boxes(page, "main");
    await toggle.click();
    await row.getByText(`${shelf.length - 1} of ${shelf.length} on.`).waitFor();
    await settle(page, 700);
    const after = await boxes(page, "main");
    check(
      before.filter((box) => !after.includes(box)).length === 0 &&
        (await shiftOf(page)) === 0,
      `${tag}: a game turned off moves nothing`,
      before.filter((box) => !after.includes(box)).slice(0, 4),
    );
    await shot("games");
    // What the next one is.
    await row
      .locator(`[data-reward-game="${second.id}"] button`)
      .first()
      .click();
    const sheet = page.getByRole("dialog", { name: second.title });
    await sheet.locator("img").waitFor();
    await settle(page);
    await fits(page, "[data-reward-game-sheet]", `${tag} a game`);
    const child = sheet
      .getByRole("group", { name: `Left off ${second.title}` })
      .getByRole("button")
      .first();
    const several = (await child.count()) > 0;
    if (several) {
      await child.click();
      await settle(page, 700);
    }
    await page.screenshot({
      path: `${OUT}/${tag.replaceAll(" ", "-")}-game.png`,
    });
    const saved = await gamesOf(target.context, target.headers, target.klass);
    check(
      saved.find((game) => game.id === first.id)?.on === false &&
        saved.find((game) => game.id === second.id)?.on === true &&
        saved.find((game) => game.id === second.id)?.leftOff.length ===
          (several ? 1 : 0),
      `${tag}: the choice of games is saved`,
      saved.filter((game) => !game.on || game.leftOff.length),
    );
    // Tried: the game itself, over the page.
    const asked: string[] = [];
    const listen = (request: { url(): string }) =>
      asked.push(new URL(request.url()).pathname);
    await sheet.getByRole("button", { name: "Try it" }).click();
    const tried = page.locator(`[data-game-try="${second.id}"]`);
    await tried.and(page.locator('[data-phase="playing"]')).waitFor();
    page.on("request", listen);
    await settle(page, 1500);
    page.off("request", listen);
    const box = await tried.boundingBox();
    const view = page.viewportSize()!;
    check(
      box?.width === view.width && box.height === view.height,
      `${tag}: a game tried fills the screen`,
      box,
    );
    check(
      asked.every((path) => path.startsWith(`/api/arcade/${second.id}/`)),
      `${tag}: a game tried asks for nothing but its own files`,
      asked.filter((path) => !path.startsWith("/api/arcade/")),
    );
    await page.screenshot({
      path: `${OUT}/${tag.replaceAll(" ", "-")}-game-try.png`,
    });
    await tried.getByRole("button", { name: "Close" }).click();
    await sheet.waitFor();
    await sheet.getByRole("button", { name: "Close" }).click();
    await sheet.waitFor({ state: "detached" });
    await settle(page);
  }

  /** One Settings page: load, toggle, each control, reload. */
  async function settingsPage(
    page: Page,
    tag: string,
    shot: (name: string) => Promise<unknown>,
    target: {
      path: string;
      /** What holds the controls, and the name of their one switch. */
      section: string;
      turnOn: string;
      klass: string;
      context: BrowserContext;
      headers: Record<string, string>;
    },
  ) {
    await page.goto(`${origin}${target.path}`);
    const section = page.locator(target.section);
    const toggle = section.getByRole("switch", {
      name: target.turnOn,
      exact: true,
    });
    await toggle.waitFor();
    await settle(page, 700);
    check(
      (await shiftOf(page)) === 0,
      `${tag}: no layout shift on load`,
      await shiftOf(page),
    );
    check(
      (await toggle.getAttribute("aria-checked")) === "false",
      `${tag}: off, as its adult left it`,
    );
    await toggle.scrollIntoViewIfNeeded();
    await settle(page);
    await shot("off");
    await fits(page, target.section, `${tag} off`);
    // On: nothing above the switch, nor the switch, moves.
    const top = await toggle.evaluate(
      (node) => node.getBoundingClientRect().bottom + window.scrollY,
    );
    await resetShift(page);
    const before = await boxes(page, "main", top);
    await toggle.click();
    await page.waitForFunction(
      () =>
        document
          .querySelector("[data-setting=rewards] [role=switch]")
          ?.getAttribute("aria-checked") === "true",
    );
    await settle(page, 700);
    const after = await boxes(page, "main", top);
    const moved = before.filter((box) => !after.includes(box)).slice(0, 6);
    check(moved.length === 0, `${tag}: nothing above the switch moves`, moved);
    check(
      (await shiftOf(page)) === 0,
      `${tag}: no unprompted shift going on`,
      await shiftOf(page),
    );
    check(
      (await stored(target.context, target.headers, target.klass)).settings
        .enabled,
      `${tag}: on is saved`,
    );
    await fits(page, target.section, `${tag} on`);
    await section
      .getByRole("radio", { name: "Any time" })
      .scrollIntoViewIfNeeded();
    await settle(page);
    await shot("on");
    await gamesRow(page, tag, shot, target);
    // The market's rule: set days, then a day more.
    const segmented = section.getByRole("radiogroup", {
      name: "When they can play",
    });
    const segTop = await segmented.evaluate(
      (node) => node.getBoundingClientRect().bottom + window.scrollY,
    );
    const beforeDays = await boxes(page, "main", segTop);
    await section.getByRole("radio", { name: "Set days" }).click();
    const days = section.getByRole("group", { name: "Days to play" });
    await days.getByRole("button", { name: "Sat" }).waitFor();
    await settle(page, 700);
    const afterDays = await boxes(page, "main", segTop);
    check(
      beforeDays.filter((box) => !afterDays.includes(box)).length === 0,
      `${tag}: choosing set days moves nothing above the days`,
      beforeDays.filter((box) => !afterDays.includes(box)).slice(0, 4),
    );
    await days.getByRole("button", { name: "Sat" }).click();
    await settle(page, 700);
    await fits(page, target.section, `${tag} days`);
    await shot("days");
    // The daily limit, a step up from none.
    await section.getByRole("button", { name: "Increase daily limit" }).click();
    await settle(page, 700);
    // A child left off.
    // A class of many chooses them in a dialog.
    const many = section.getByRole("button", { name: "Choose students" });
    const several = (await many.count()) > 0;
    if (several) await many.click();
    const first = page
      .getByRole("group", { name: "Left off games" })
      .getByRole("button")
      .first();
    await first.scrollIntoViewIfNeeded();
    await first.click();
    await settle(page, 700);
    check(
      (await first.getAttribute("aria-pressed")) === "true",
      `${tag}: a child left off shows at once`,
    );
    await shot("left-off");
    if (several) {
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
    }
    const saved = await stored(target.context, target.headers, target.klass);
    check(
      saved.settings.marketOpens === "days" &&
        saved.settings.marketDays.join() === "1,2,3,4,5,6" &&
        saved.settings.dials["limit.dailySeconds"] === 300 &&
        saved.students.filter((s) => s.leftOff).length === 1,
      `${tag}: every choice is saved`,
      saved.settings,
    );
    // A reload shows what was saved, painted once.
    await page.reload();
    await toggle.waitFor();
    await settle(page, 700);
    check(
      (await shiftOf(page)) === 0,
      `${tag}: no layout shift on reload`,
      await shiftOf(page),
    );
    check(
      (await section
        .getByRole("radio", { name: "Set days" })
        .getAttribute("aria-checked")) === "true",
      `${tag}: the reload keeps the market's rule`,
    );
    check(
      (await page
        .locator('[data-setting="games"]')
        .getByRole("switch", { checked: false })
        .count()) === 1,
      `${tag}: the reload keeps the game turned off`,
    );
    // Off again: the rows fold away, their values kept.
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
    await settle(page, 700);
    check(
      (await stored(target.context, target.headers, target.klass)).settings
        .marketOpens === "days",
      `${tag}: off keeps the other choices`,
    );
  }

  /** One report page: paints whole, its period kept across a reload. */
  async function reportPage(
    page: Page,
    tag: string,
    shot: (name: string) => Promise<unknown>,
    path: string,
    /** The report, and a word of its figures. */
    root: string,
    figures: string,
  ) {
    await page.goto(`${origin}${path}`);
    const report = page.locator(root);
    await report.getByText(figures).first().waitFor();
    await settle(page, 900);
    check(
      (await shiftOf(page)) === 0,
      `${tag}: no layout shift on load`,
      await shiftOf(page),
    );
    check(
      (await page.locator(".amp-skeleton").count()) === 0,
      `${tag}: the report arrives with its route`,
    );
    await fits(page, "main", tag);
    await shot("week");
    const period = report.getByRole("radiogroup", { name: "Period" });
    const below = await period.evaluate(
      (node) => node.getBoundingClientRect().bottom + window.scrollY,
    );
    const before = await boxes(page, "main", below);
    await resetShift(page);
    await report.getByRole("radio", { name: "28 days" }).click();
    await settle(page, 900);
    const after = await boxes(page, "main", below);
    check(
      before.filter((box) => !after.includes(box)).length === 0,
      `${tag}: changing the period moves nothing above the figures`,
    );
    check(
      (await shiftOf(page)) === 0,
      `${tag}: no unprompted shift on the period`,
      await shiftOf(page),
    );
    await shot("month");
    await page.reload();
    await report.getByText(figures).first().waitFor();
    await settle(page, 700);
    check(
      (await report
        .getByRole("radio", { name: "28 days" })
        .getAttribute("aria-checked")) === "true",
      `${tag}: a reload keeps the period`,
    );
    check(
      (await shiftOf(page)) === 0,
      `${tag}: no layout shift on reload`,
      await shiftOf(page),
    );
  }

  for (const width of WIDTHS)
    for (const scheme of ["light", "dark"] as const) {
      const size = `${width}-${scheme}`;
      // ---- a teacher's class ------------------------------------------
      await reset(lead, teacher.headers, classId);
      const tContext = await signedIn(browser, "teacher-class", width, scheme);
      const tPage = await tContext.newPage();
      watch(tPage, `teacher ${size}`);
      await settingsPage(
        tPage,
        `teacher settings ${size}`,
        (name) =>
          tPage.screenshot({
            path: `${OUT}/teacher-settings-${name}-${size}.png`,
            fullPage: true,
          }),
        {
          path: `/school/${orgId}/classes/${classId}/settings`,
          section: "[data-rewards-section]",
          turnOn: "On for the class",
          klass: classId,
          context: lead,
          headers: teacher.headers,
        },
      );
      await reportPage(
        tPage,
        `teacher report ${size}`,
        (name) =>
          tPage.screenshot({
            path: `${OUT}/teacher-report-${name}-${size}.png`,
            fullPage: true,
          }),
        `/school/${orgId}/classes/${classId}/rewards`,
        "[data-rewards-report]",
        "Share playing",
      );
      // Not open to the class: the page as it was, nothing of rewards.
      await tPage.route("**/api/v1/school/classes/*/rewards*", (route) =>
        route.request().method() === "GET"
          ? route.fulfill({ json: { available: false } })
          : route.continue(),
      );
      await tPage.goto(`${origin}/school/${orgId}/classes/${classId}/settings`);
      await tPage
        .getByRole("heading", { name: "Student experience" })
        .waitFor();
      await settle(tPage, 700);
      check(
        (await tPage.locator("[data-rewards-section]").count()) === 0 &&
          (await tPage.locator('a[href$="/rewards"]').count()) === 0,
        `teacher ${size}: not open, nothing of games`,
      );
      check(
        (await shiftOf(tPage)) === 0,
        `teacher ${size}: not open, no layout shift`,
      );
      await fits(tPage, "main", `teacher not open ${size}`);
      await tPage.screenshot({
        path: `${OUT}/teacher-settings-unavailable-${size}.png`,
        fullPage: true,
      });
      await tPage.goto(`${origin}/school/${orgId}/classes/${classId}/rewards`);
      await tPage.getByText("Games aren’t open to this class yet").waitFor();
      await tContext.close();

      // ---- a family ---------------------------------------------------
      await reset(parentContext, parent.headers, familyClass);
      const fContext = await signedIn(browser, "family", width, scheme);
      const fPage = await fContext.newPage();
      watch(fPage, `family ${size}`);
      await settingsPage(
        fPage,
        `family games ${size}`,
        (name) =>
          fPage.screenshot({
            path: `${OUT}/family-games-${name}-${size}.png`,
            fullPage: true,
          }),
        {
          path: `/family/${familyId}/rewards`,
          section: "[data-family-games-page]",
          turnOn: "On for the family",
          klass: familyClass,
          context: parentContext,
          headers: parent.headers,
        },
      );
      // Settings has one row for them: how they stand, and the way there.
      const row = fPage.locator(
        "[data-rewards-section] [data-rewards-report-link]",
      );
      await fPage.goto(`${origin}/family/${familyId}/settings`);
      await row.getByText("Off", { exact: true }).waitFor();
      check(
        (await fPage.locator("[data-rewards-controls]").count()) === 0,
        `family ${size}: Settings repeats none of the Games page`,
      );
      const turned = await parentContext.request.post(api(familyClass), {
        headers: parent.headers,
        data: { enabled: true, dials: { "limit.dailySeconds": 1800 } },
      });
      assert.ok(turned.ok(), `family games on: ${turned.status()}`);
      await fPage.reload();
      await row.getByText("On", { exact: true }).waitFor();
      await row.getByText("30 min a day").waitFor();
      await settle(fPage, 700);
      check(
        (await shiftOf(fPage)) === 0,
        `family ${size}: Settings, no layout shift on load`,
      );
      await row.click();
      await fPage.waitForURL(`**/family/${familyId}/rewards`);
      await fPage.locator("[data-family-games-page]").waitFor();
      await reportPage(
        fPage,
        `family played ${size}`,
        (name) =>
          fPage.screenshot({
            path: `${OUT}/family-report-${name}-${size}.png`,
            fullPage: true,
          }),
        `/family/${familyId}/rewards`,
        "[data-family-games-report]",
        "Practiced",
      );
      check(
        (await fPage.locator("[data-family-games-report] li").count()) ===
          (await stored(parentContext, parent.headers, familyClass)).students
            .length,
        `family ${size}: every child is on the page`,
      );
      await fPage.route("**/api/v1/school/classes/*/rewards*", (route) =>
        route.request().method() === "GET"
          ? route.fulfill({ json: { available: false } })
          : route.continue(),
      );
      await fPage.goto(`${origin}/family/${familyId}/settings`);
      await fPage.locator("[data-family-settings]").waitFor();
      await settle(fPage, 700);
      check(
        (await fPage.locator("[data-rewards-section]").count()) === 0,
        `family ${size}: not open, nothing of games`,
      );
      check(
        (await shiftOf(fPage)) === 0,
        `family ${size}: not open, no layout shift`,
      );
      await fits(fPage, "main", `family not open ${size}`);
      await fPage.screenshot({
        path: `${OUT}/family-settings-unavailable-${size}.png`,
        fullPage: true,
      });
      await fPage.goto(`${origin}/family/${familyId}/rewards`);
      await fPage.getByText("Games aren’t open to your family yet").waitFor();
      await fContext.close();
    }

  // ---- a second parent: a family's teacher too, the same controls -------
  await reset(parentContext, parent.headers, familyClass);
  await parentContext.request.post(api(familyClass), {
    headers: parent.headers,
    data: { enabled: true, dials: { "limit.dailySeconds": 1800 } },
  });
  const second = await signedIn(browser, "second-parent", 390, "light");
  const sPage = await second.newPage();
  watch(sPage, "second parent");
  await sPage.goto(`${origin}/family/${familyId}/rewards`);
  const sSection = sPage.locator("[data-family-games-page]");
  await sSection.getByRole("switch", { name: "On for the family" }).waitFor();
  await settle(sPage, 700);
  check(
    (await sSection
      .getByRole("switch", { name: "On for the family" })
      .getAttribute("aria-checked")) === "true",
    "second parent: sees what the holder set",
  );
  check(
    (await sSection
      .getByRole("group", { name: "Daily limit" })
      .getByRole("spinbutton")
      .textContent()) === "30 min",
    "second parent: the daily limit as set",
  );
  await sPage.screenshot({
    path: `${OUT}/second-parent-games-390-light.png`,
    fullPage: true,
  });
  await second.close();
  await reset(parentContext, parent.headers, familyClass);
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  if (failures.length) {
    failed = true;
    console.error(`Failures:\n  ${failures.join("\n  ")}`);
  }
  await browser.close();
  await db.end();
  await stack.stop();
}
console.log(failed ? "rewards adult UI: FAILED" : "rewards adult UI: ok");
process.exit(failed ? 1 : 0);
