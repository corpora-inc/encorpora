/**
 * Your own rewards (docs/rewards.md) in a real browser: someone learning for
 * themselves, on `/account`, at 320, 390, 768 and 1280 px, light and dark.
 *
 * - The section paints with the page, off, with nothing moving as it loads;
 *   it speaks to them and names no child, class or family.
 * - On: nothing above the switch moves, the rows fold open, a game is turned
 *   off, and a reload shows what was saved.
 * - Practice then has the badge from its first frame, and it opens the
 *   market. Off again: practice has no badge, and the market is not found.
 * - A parent who practices too has both on the family's Settings, each with
 *   its own words and ids.
 *
 * Screenshots go to `--out` (default artifacts/own-rewards).
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npx tsx scripts/verify-own-rewards-ui.ts [--port 5046]
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import pg from "pg";
import {
  chromium as rawChromium,
  type BrowserContext,
  type Page,
} from "playwright";
import { secureChromium } from "../browser-security.mjs";
import {
  PERSONA_PASSPHRASE,
  personaEmail,
} from "../src/web/features/dev/persona-list";
import { testManifest, writeTestShelf } from "../tests/fixtures/arcade-shelf";
import { startPersonaStack } from "./persona-stack";
import { timeLimit } from "./lib/time-limit";

timeLimit("own rewards UI", 15);

const chromium = secureChromium(rawChromium);
const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const OUT = argument("out") ?? "artifacts/own-rewards";
const WIDTHS = (argument("widths") ?? "320,390,768,1280")
  .split(",")
  .map(Number);
await mkdir(OUT, { recursive: true });
// Made-up games: what they play is not this check's.
const shelf = writeTestShelf([
  testManifest("canyon-run"),
  testManifest("sum-garden", { math: true }),
]);
process.env.AMP_REWARDS = "all";
process.env.AMP_ARCADE_SHELF = shelf.directory;
const stack = await startPersonaStack({
  webPort: Number(argument("port") ?? 5046),
  personas: ["adult-day1", "family"],
  name: "own_rewards_ui",
  out: OUT,
});
const { origin } = stack;
const db = new pg.Pool({ connectionString: stack.database, max: 2 });

/** From the first frame: every layout shift not right after a press. */
const OBSERVER = `(() => {
  window.__name = (fn) => fn;
  window.__shift = 0;
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        if (!entry.hadRecentInput) window.__shift += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  } catch {}
})();`;
const steady = async (page: Page, tag: string) =>
  assert.equal(
    await page.evaluate(
      () => (window as unknown as { __shift: number }).__shift,
    ),
    0,
    `${tag}: a layout shift`,
  );
const settle = (page: Page, ms = 700) => page.waitForTimeout(ms);
const fits = async (page: Page, tag: string) =>
  assert.ok(
    (await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )) <= 0,
    `${tag}: wider than the screen`,
  );

async function signedIn(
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
  const { session } = (await (
    await context.request.get(`${origin}/api/auth/get-session`)
  ).json()) as { session: { token: string; userId: string } };
  const headers = { Authorization: `Bearer ${session.token}`, Origin: origin };
  const send = async (path: string, data: object) => {
    const sent = await context.request.post(`${origin}/api/v1${path}`, {
      headers,
      data,
    });
    assert.ok(sent.ok(), `${path}: ${sent.status()} ${await sent.text()}`);
    return sent.json();
  };
  const read = async (path: string) =>
    (await context.request.get(`${origin}/api/v1${path}`, { headers })).json();
  return { context, send, read, account: `amp|${session.userId}` };
}
/** Fails on a console error or a failed request, but for the market's own
 * not-found while rewards are off (`allowed`). */
function watch(page: Page, tag: string, faults: string[]) {
  page.on("pageerror", (error) => faults.push(`${tag}: ${error.message}`));
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    if (
      pathname.startsWith("/api/") &&
      pathname !== "/api/v1/events" &&
      response.status() >= 400
    )
      faults.push(`${tag}: ${response.status()} ${pathname}`);
  });
}
const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });

const browser = await chromium.launch();
let failed = false;
const faults: string[] = [];
try {
  for (const width of WIDTHS)
    for (const scheme of ["light", "dark"] as const) {
      const tag = `${width}-${scheme}`;
      const { context, send, read, account } = await signedIn(
        "adult-day1",
        width,
        scheme,
      );
      await send("/me/rewards", { enabled: false });
      await send("/me/rewards/games/canyon-run", { on: true });
      const learnerId = (await read("/me")).adultPractice.learner.id as string;
      const page = await context.newPage();
      watch(page, tag, faults);
      await page.goto(`${origin}/account`);
      const section = page.locator("[data-own-rewards-section]");
      const toggle = section.getByRole("switch", { name: "On for you" });
      await toggle.waitFor();
      await settle(page);
      await steady(page, `${tag} load`);
      await fits(page, `${tag} off`);
      assert.equal(await toggle.getAttribute("aria-checked"), "false");
      await shot(page, `account-off-${tag}`);
      const place = async () => (await toggle.boundingBox())!;
      await toggle.scrollIntoViewIfNeeded();
      const before = await place();
      await toggle.click();
      await section.getByRole("list", { name: "Games" }).waitFor();
      await settle(page);
      assert.deepEqual(await place(), before, `${tag}: the switch moved`);
      assert.equal((await read("/me/rewards")).settings.enabled, true);
      await section.getByRole("switch", { name: "Game canyon-run" }).click();
      await section.getByText("1 of 2 on.").waitFor();
      await section.getByRole("radio", { name: "After practice" }).click();
      await section
        .getByText("Once you’ve answered this many problems that day.")
        .waitFor();
      await settle(page);
      await section.getByRole("radio", { name: "Any time" }).click();
      await settle(page);
      await fits(page, `${tag} on`);
      assert.doesNotMatch(
        await section.innerText(),
        /child|learner|student|famil|class/i,
        `${tag}: said to them`,
      );
      await shot(page, `account-on-${tag}`);
      await page.reload();
      await section.getByText("1 of 2 on.").waitFor();
      await settle(page);
      await steady(page, `${tag} reload`);
      assert.equal(await toggle.getAttribute("aria-checked"), "true");

      // Practice, in the same tab: the badge, then the market.
      await db.query(
        `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
         VALUES($1,$2,900,'correct',$3,'time-bank-v1',repeat('0',64))`,
        [randomUUID(), learnerId, `seed:${randomUUID()}`],
      );
      const practice = page.getByRole("button", {
        name: "Practice",
        exact: true,
      });
      await practice.click();
      const badge = page.locator("[data-rewards-badge]");
      await page.locator(".problem-content").waitFor();
      await badge.waitFor();
      await settle(page);
      await shot(page, `practice-on-${tag}`);
      await badge.click();
      await page.waitForURL(`**/learners/${learnerId}/market`);
      await page.getByRole("button", { name: "Earn more" }).waitFor();
      await settle(page);
      await fits(page, `${tag} market`);
      await shot(page, `market-${tag}`);
      await page.getByRole("button", { name: "Earn more" }).click();
      await page.locator(".problem-content").waitFor();

      // Off, from the same Settings: no badge, and no market.
      await page.goto(`${origin}/account`);
      await toggle.waitFor();
      await toggle.click();
      await settle(page);
      assert.equal((await read("/me/rewards")).settings.enabled, false);
      await practice.click();
      await page.locator(".problem-content").waitFor();
      await settle(page);
      assert.equal(await badge.count(), 0, `${tag}: a badge while off`);
      await page.goto(`${origin}/learners/${learnerId}/market`);
      await settle(page, 1200);
      assert.equal(
        await page.getByRole("button", { name: "Earn more" }).count(),
        0,
        `${tag}: a market while off`,
      );
      assert.ok(account);
      await context.close();
    }

  // ---- a parent who practices too -------------------------------------
  const { context, send } = await signedIn("family", 390, "light");
  await send("/me/practice", { timezone: "UTC" });
  const page = await context.newPage();
  watch(page, "parent", faults);
  const familyId = (await familyOf(context)) as string;
  await page.goto(`${origin}/family/${familyId}/settings`);
  const children = page.locator("[data-rewards-section]");
  const own = page.locator("[data-own-rewards-section]");
  await own.waitFor();
  await settle(page);
  await steady(page, "parent load");
  for (const section of [children, own])
    await section.getByRole("switch", { name: "On for you" }).click();
  await settle(page);
  await children.getByText("Once a child’s bank holds enough.").waitFor();
  await own.getByText("Whenever you have enough time saved.").waitFor();
  const repeated = await page
    .locator(":is([data-rewards-section], [data-own-rewards-section]) [id]")
    .evaluateAll((nodes) => {
      const ids = nodes.map((node) => node.id);
      return ids.filter((id, index) => ids.indexOf(id) !== index);
    });
  assert.deepEqual(repeated, [], "each section's ids are its own");
  await shot(page, "parent-settings-390-light");
  await context.close();
  assert.deepEqual(faults, []);
} catch (error) {
  failed = true;
  console.error(error);
  if (faults.length) console.error(faults.join("\n"));
} finally {
  await browser.close();
  await db.end();
  await stack.stop();
  shelf.remove();
}
/** The family this account holds. */
async function familyOf(context: BrowserContext) {
  const { session } = (await (
    await context.request.get(`${origin}/api/auth/get-session`)
  ).json()) as { session: { userId: string } };
  return (
    await db.query("SELECT id FROM amp_family_spaces WHERE account_id=$1", [
      `amp|${session.userId}`,
    ])
  ).rows[0].id;
}
console.log(failed ? "own rewards UI: FAILED" : "own rewards UI: ok");
process.exit(failed ? 1 : 0);
