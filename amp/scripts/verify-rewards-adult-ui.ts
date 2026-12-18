/**
 * The adult's side of rewards (docs/rewards.md) in a real browser: a
 * teacher's class Settings, a family's Settings, and each one's report, at
 * 320, 390, 768 and 1280 px, light and dark.
 *
 * - Open to the class (`AMP_REWARDS=all` on this stack): the Rewards section
 *   paints with the page (no layout shift on load); the switch turns it on
 *   and back off with nothing above it moving, and the rows it opens fold
 *   open only after the press (ui/Reveal); the market's rule, the day's game
 *   time and a child left off each save, and survive a reload.
 * - The report paints whole from its route, keeps its period across a
 *   reload, and changing the period moves nothing above the figures.
 * - Not open to the class (the server's `{available: false}`): the same
 *   Settings pages have no Rewards section, no link to the report, and the
 *   report's address says rewards aren't on here.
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
import { mkdir } from "node:fs/promises";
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
// The stack's API reads it: rewards open to every class and family here.
process.env.AMP_REWARDS = "all";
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

/** Some points, a market visit, game time and practice today, for every
 * learner of a class, so the report has something to read. Made up. */
async function seedRewards(classId: string) {
  const learners = (
    await db.query(
      `SELECT p.learner_id FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id
       WHERE e.class_id=$1 AND e.role='student' AND p.learner_id IS NOT NULL ORDER BY p.id`,
      [classId],
    )
  ).rows.map((row) => row.learner_id as string);
  for (const [index, learner] of learners.entries()) {
    const earned = 12 + ((index * 7) % 30);
    for (let i = 0; i < earned; i++)
      await db.query(
        `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version)
         VALUES($1,$2,1,'correct',$3,'rewards-default-v1')`,
        [randomUUID(), learner, `fixture:${randomUUID()}`],
      );
    if (index % 3 === 2) continue; // Some never visit: a dash, not a zero.
    const visit = randomUUID();
    const minutes = 4 + (index % 4) * 2;
    await db.query(
      `INSERT INTO amp_market_visits(id,learner_id,policy_version,started_at,ends_at,ended_at)
       VALUES($1,$2,'rewards-default-v1',now()-make_interval(mins=>$3+1),now()-interval '1 minute',now()-interval '1 minute')`,
      [visit, learner, minutes],
    );
    const purchase = randomUUID();
    await db.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version)
       VALUES($1,$2,-3,'game-time',$3,'rewards-default-v1')`,
      [purchase, learner, purchase],
    );
    await db.query(
      `INSERT INTO amp_game_sessions(id,learner_id,visit_id,purchase_id,game_id,minutes,day,started_at,ends_at,ended_at)
       VALUES($1,$2,$3,$4,'placeholder-game',3,(now() AT TIME ZONE amp_learner_zone($2))::date,now()-interval '5 minutes',now()-interval '2 minutes',now()-interval '2 minutes')`,
      [randomUUID(), learner, visit, purchase],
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
        dailyPlayMinutes: null,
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
  };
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
        dailyPlayMinutes: number | null;
      };
      students: { id: string; name: string; leftOff: boolean }[];
    };

  /** One Settings page: load, toggle, each control, reload. */
  async function settingsPage(
    page: Page,
    tag: string,
    shot: (name: string) => Promise<unknown>,
    target: {
      path: string;
      klass: string;
      context: BrowserContext;
      headers: Record<string, string>;
    },
  ) {
    await page.goto(`${origin}${target.path}`);
    const section = page.locator("[data-rewards-section]");
    const toggle = section.getByRole("switch", { name: "Points and market" });
    await toggle.waitFor();
    await settle(page, 700);
    check(
      (await shiftOf(page)) === 0,
      `${tag}: no layout shift on load`,
      await shiftOf(page),
    );
    check(
      (await toggle.getAttribute("aria-checked")) === "false",
      `${tag}: off until an adult turns it on`,
    );
    await toggle.scrollIntoViewIfNeeded();
    await settle(page);
    await shot("off");
    await fits(page, "[data-rewards-section]", `${tag} off`);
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
          .querySelector("[data-rewards-section] [role=switch]")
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
    await fits(page, "[data-rewards-section]", `${tag} on`);
    await section
      .getByRole("radio", { name: "Any time" })
      .scrollIntoViewIfNeeded();
    await settle(page);
    await shot("on");
    // The market's rule: set days, then a day more.
    const segmented = section.getByRole("radiogroup", {
      name: "When the market opens",
    });
    const segTop = await segmented.evaluate(
      (node) => node.getBoundingClientRect().bottom + window.scrollY,
    );
    const beforeDays = await boxes(page, "main", segTop);
    await section.getByRole("radio", { name: "Set days" }).click();
    const days = section.getByRole("group", { name: "Market days" });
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
    await fits(page, "[data-rewards-section]", `${tag} days`);
    await shot("days");
    // The day's game time, a step up.
    await section
      .getByRole("button", { name: "Increase game time a day" })
      .click();
    await settle(page, 700);
    // A child left off.
    const left = section.getByRole("group", { name: "Left off rewards" });
    const first = left.getByRole("button").first();
    await first.scrollIntoViewIfNeeded();
    await first.click();
    await settle(page, 700);
    check(
      (await first.getAttribute("aria-pressed")) === "true",
      `${tag}: a child left off shows at once`,
    );
    await shot("left-off");
    const saved = await stored(target.context, target.headers, target.klass);
    check(
      saved.settings.marketOpens === "days" &&
        saved.settings.marketDays.join() === "1,2,3,4,5,6" &&
        saved.settings.dailyPlayMinutes === 25 &&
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
  ) {
    await page.goto(`${origin}${path}`);
    const report = page.locator("[data-rewards-report]");
    await report.getByText("Time in rewards").first().waitFor();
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
    await report.getByText("Time in rewards").first().waitFor();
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
      );
      // Not open to the class: the page as it was, nothing of rewards.
      await tPage.route("**/api/v1/school/classes/*/rewards", (route) =>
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
        `teacher ${size}: not open, no Rewards and no link`,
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
      await tPage.getByText("Rewards aren’t on here").waitFor();
      await tContext.close();

      // ---- a family ---------------------------------------------------
      await reset(parentContext, parent.headers, familyClass);
      const fContext = await signedIn(browser, "family", width, scheme);
      const fPage = await fContext.newPage();
      watch(fPage, `family ${size}`);
      await settingsPage(
        fPage,
        `family settings ${size}`,
        (name) =>
          fPage.screenshot({
            path: `${OUT}/family-settings-${name}-${size}.png`,
            fullPage: true,
          }),
        {
          path: `/family/${familyId}/settings`,
          klass: familyClass,
          context: parentContext,
          headers: parent.headers,
        },
      );
      await reportPage(
        fPage,
        `family report ${size}`,
        (name) =>
          fPage.screenshot({
            path: `${OUT}/family-report-${name}-${size}.png`,
            fullPage: true,
          }),
        `/family/${familyId}/rewards`,
      );
      await fPage.route("**/api/v1/school/classes/*/rewards", (route) =>
        route.request().method() === "GET"
          ? route.fulfill({ json: { available: false } })
          : route.continue(),
      );
      await fPage.goto(`${origin}/family/${familyId}/settings`);
      await fPage.locator("[data-family-settings]").waitFor();
      await settle(fPage, 700);
      check(
        (await fPage.locator("[data-rewards-section]").count()) === 0,
        `family ${size}: not open, no Rewards`,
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
      await fContext.close();
    }

  // ---- a second parent: a family's teacher too, the same controls -------
  await reset(parentContext, parent.headers, familyClass);
  await parentContext.request.post(api(familyClass), {
    headers: parent.headers,
    data: { enabled: true, dailyPlayMinutes: 30 },
  });
  const second = await signedIn(browser, "second-parent", 390, "light");
  const sPage = await second.newPage();
  watch(sPage, "second parent");
  await sPage.goto(`${origin}/family/${familyId}/settings`);
  const sSection = sPage.locator("[data-rewards-section]");
  await sSection.getByRole("switch", { name: "Points and market" }).waitFor();
  await settle(sPage, 700);
  check(
    (await sSection
      .getByRole("switch", { name: "Points and market" })
      .getAttribute("aria-checked")) === "true",
    "second parent: sees what the holder set",
  );
  check(
    (await sSection
      .getByRole("group", { name: "Game time a day" })
      .getByRole("spinbutton")
      .textContent()) === "30 min",
    "second parent: the day's game time as set",
  );
  await sPage.screenshot({
    path: `${OUT}/second-parent-settings-390-light.png`,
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
