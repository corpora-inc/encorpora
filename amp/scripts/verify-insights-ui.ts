/**
 * Ask AMP in a real browser (docs/ai-help.md): a parent opens it from the
 * question line on Today (elsewhere, from the question mark in the bar: one way
 * in to a screen, never two), asks, follows up and opens what an answer links to.
 * The model is a stand-in on this machine, as in verify-explain-ui.ts, and
 * answers from the sheet it is sent.
 *
 * At 320, 390, 768 and 1280, light and dark: nothing scrolls sideways, every
 * control is at least 44 px tall, the question box never moves as an answer
 * comes, a new question takes the top, the app's bar is away, only the thread
 * scrolls, and the cross leads back to Today. Once each: leaving and coming
 * back keeps the thread; a failing model shows the week's records; a lost
 * connection offers Try again; with no questions left there is no box; no
 * request has a child's name in it.
 *
 * Screenshots go to `--out` (default artifacts/insights).
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npx tsx scripts/verify-insights-ui.ts [--port 5050]
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium as rawChromium, type Page } from "playwright";
import pg from "pg";
import { secureChromium } from "../browser-security.mjs";
import {
  PERSONA_PASSPHRASE,
  personaEmail,
} from "../src/web/features/dev/persona-list";
import { aiStandIn, watchReply } from "./ai-stand-in";
import { startPersonaStack } from "./persona-stack";

const chromium = secureChromium(rawChromium);
const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const OUT = argument("out") ?? "artifacts/insights";
await mkdir(OUT, { recursive: true });

let fails = false;
const standIn = await aiStandIn((body) => {
  if (fails) return null;
  const sheet = String(JSON.parse(body).messages[0].content);
  const fact = (who: string, what: string) =>
    new RegExp(`^(f\\d+) \\| ${who} \\| ${what} \\|`, "m").exec(sheet)?.[1];
  const skill = /^(s\d+) \|/m.exec(sheet)?.[1];
  return {
    records: `Student 1 practiced on {${fact("Student 1", "days practiced this week")}} and did {${fact("Student 1", "problems this week")}}.${skill ? ` {${skill}} is {${fact("Student 1", `${skill} state`)}} for Student 1.` : ""}`,
    suggestion: `One short practice on ${skill ? `{${skill}}` : "what is new"} follows from that. Work the first problem together, then let Student 1 try the next one alone.`,
    actions: ["a1", ...(skill ? [`a${skill}`] : [])],
    next: [
      "Which skills does Student 1 need to practice?",
      "How does this week compare with the last month?",
    ],
  };
});
const { sent } = standIn;

const stack = await startPersonaStack({
  webPort: Number(argument("port") ?? 5050),
  personas: ["family"],
  name: "insights_ui",
  out: OUT,
});
const { origin } = stack;
const db = new pg.Pool({ connectionString: stack.database, max: 1 });
const failures: string[] = [];
const check = (ok: unknown, message: string, detail?: unknown) => {
  if (!ok)
    failures.push(
      detail === undefined ? message : `${message}: ${JSON.stringify(detail)}`,
    );
};
const settle = (page: Page, ms = 600) => page.waitForTimeout(ms);
const foot = (page: Page) =>
  page.locator("[data-insights] form").evaluate((node) => {
    const box = node.getBoundingClientRect();
    return [box.x, box.y, box.width, box.height];
  });
/** Whole scroll positions on a page of fractional height move things by
 * part of a pixel. */
const still = (a: number[], b: number[]) =>
  a.every((value, at) => Math.abs(value - b[at]!) < 0.75);
async function fits(page: Page, tag: string) {
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth)
      out.push(`scrolls sideways by ${root.scrollWidth - root.clientWidth}`);
    for (const node of document.querySelectorAll(
      "[data-insights] :is(button, a, input), [data-ask-line]",
    )) {
      const box = node.getBoundingClientRect();
      const name = (node.textContent || node.tagName).trim().slice(0, 40);
      if (box.height && box.height < 43.5)
        out.push(`${name}: ${box.height} px tall`);
    }
    return out;
  });
  check(!problems.length, `${tag}: fit`, problems);
}
const answered = (page: Page, count: number) =>
  page.waitForFunction(
    (want) =>
      document.querySelectorAll("[data-exchange]").length === want &&
      !document.querySelector("[data-insights] [aria-live][aria-busy=true]"),
    count,
  );

const browser = await chromium.launch();
let failed = false;
let seenRest = false;
try {
  const open = async (
    width: number,
    colorScheme: "light" | "dark" = "light",
  ) => {
    await db.query("DELETE FROM amp_ai_usage");
    const context = await browser.newContext({
      viewport: {
        width,
        height: width < 600 ? (width < 360 ? 568 : 844) : 900,
      },
      colorScheme,
    });
    await context.addInitScript("window.__name = (fn) => fn;");
    const entered = await context.request.post(
      `${origin}/api/auth/sign-in/email`,
      {
        headers: { Origin: origin },
        data: { email: personaEmail("family"), password: PERSONA_PASSPHRASE },
      },
    );
    assert.ok(entered.ok(), `signs in: ${entered.status()}`);
    const page = await context.newPage();
    page.on("pageerror", (error) =>
      check(false, `${width}: page error`, error.message),
    );
    await page.goto(`${origin}/`);
    await page.locator("[data-ask-line]").waitFor();
    await settle(page);
    return { context, page };
  };
  for (const width of [320, 390, 768, 1280])
    for (const scheme of ["light", "dark"] as const) {
      const tag = `${width} ${scheme}`;
      const { context, page } = await open(width, scheme);
      await fits(page, `${tag}, Today`);
      check(
        (await page.locator("[data-insights-entry]").count()) === 0,
        `${tag}: Today has one way in`,
      );
      await page.screenshot({ path: `${OUT}/today-${width}-${scheme}.png` });
      await page.locator("[data-ask-line]").click();
      await page.waitForURL(/\/ask$/);
      await page.locator("[data-insights] form").waitFor();
      await settle(page);
      await fits(page, `${tag}, empty`);
      await page.screenshot({ path: `${OUT}/empty-${width}-${scheme}.png` });
      const before = await foot(page);
      await page
        .getByRole("group", { name: "Questions to ask" })
        .getByRole("button")
        .first()
        .click();
      await settle(page, 350);
      check(
        still(await foot(page), before),
        `${tag}: the box moved on asking`,
        [before, await foot(page)],
      );
      const written = await watchReply(page, "[data-exchange]", "form");
      check(
        written.steps > 10 && !written.problems.length,
        `${tag}: the answer shows as it is written`,
        written,
      );
      await answered(page, 1);
      await settle(page);
      check(
        still(await foot(page), before),
        `${tag}: the box moved on answer`,
        [before, await foot(page)],
      );
      await fits(page, `${tag}, answer`);
      await page.screenshot({ path: `${OUT}/answer-${width}-${scheme}.png` });
      await page.getByLabel("Your question").fill("And the month?");
      await page.getByRole("button", { name: "Ask", exact: true }).click();
      await answered(page, 2);
      await settle(page, 900);
      const top = await page
        .locator("[data-exchange]")
        .last()
        .evaluate((node) => node.getBoundingClientRect().top);
      const bar = 56;
      check(
        Math.abs(top - bar) <= 2,
        `${tag}: the new question is under the bar`,
        top,
      );
      check(
        still(await foot(page), before),
        `${tag}: the box moved on the second`,
        [before, await foot(page)],
      );
      await page.screenshot({ path: `${OUT}/second-${width}-${scheme}.png` });
      check(
        await page.evaluate(
          () =>
            !document.querySelector("[data-app-bar]") &&
            document.documentElement.scrollHeight <= innerHeight,
        ),
        `${tag}: the whole window is Insights', and only the thread scrolls`,
      );
      const rest = page.getByRole("button", { name: "Show the rest" });
      if (await rest.isVisible()) {
        seenRest = true;
        await page.screenshot({ path: `${OUT}/rest-${width}-${scheme}.png` });
        await rest.click();
        await settle(page, 900);
        check(!(await rest.isVisible()), `${tag}: the rest is shown`);
      }
      await page.getByRole("button", { name: "Close" }).click();
      await page.locator("[data-ask-line]").waitFor();
      check(
        !page.url().endsWith("/ask") &&
          (await page.locator("[data-app-bar]").count()) === 1,
        `${tag}: the cross leads back to Today`,
      );
      if (width === 390 && scheme === "light") {
        // Settings has no question line: there the bar's mark is the way in.
        await page.getByRole("link", { name: "Settings", exact: true }).click();
        await page.locator("[data-insights-entry]").click();
        await page.locator("[data-insights] form").waitFor();
        await page.getByRole("button", { name: "Close" }).click();
        await page.locator("[data-insights-entry]").waitFor();
        check(
          page.url().endsWith("/settings"),
          "from Settings, the cross leads back to Settings",
        );
        await page.getByRole("link", { name: "Today", exact: true }).click();
        await page.locator("[data-ask-line]").click();
        await page.locator("[data-exchange]").first().waitFor();
        check(
          (await page.locator("[data-exchange]").count()) === 2,
          "leaving and coming back keeps the thread",
        );
      }
      await context.close();
    }
  {
    const { context, page } = await open(390);
    await page.locator("[data-ask-line]").click();
    await page.locator("[data-insights] form").waitFor();
    const first = page
      .getByRole("group", { name: "Questions to ask" })
      .getByRole("button")
      .first();
    await context.route("**/insights", (route) => route.abort());
    await first.click();
    const again = page.getByRole("button", { name: "Try again" });
    await again.waitFor();
    await context.unroute("**/insights");
    fails = true;
    await again.click();
    await page.getByText("There’s no AI answer to that one").waitFor();
    check(
      (await page.locator("[data-exchange]").count()) === 1,
      "a question tried again takes its own place",
    );
    const progress = page
      .getByRole("group", { name: "Open" })
      .getByRole("link");
    check(
      (await progress.count()) > 0,
      "with no AI answer, each child's progress is a tap away",
    );
    await settle(page);
    await fits(page, "no AI answer");
    await page.screenshot({ path: `${OUT}/fallback-390.png` });
    await progress.first().click();
    await page.waitForURL(/\/kids\//);
    await page.goBack();
    await page.locator("[data-exchange]").waitFor();
    fails = false;
    await db.query("UPDATE amp_ai_usage SET calls=20 WHERE surface='family'");
    await page.reload();
    await page.locator("[data-insights-done]").waitFor();
    check(
      (await page.locator("[data-insights] form").count()) === 0,
      "with none left there is no box",
    );
    await settle(page);
    await page.screenshot({ path: `${OUT}/none-left-390.png` });
    await context.close();
  }
  const names = (
    await db.query<{ name: string }>(
      "SELECT name FROM amp_learners WHERE length(name)>2",
    )
  ).rows.map((row) => row.name);
  check(seenRest, "a long answer on a small phone offers its rest");
  check(sent.length > 0, "the stand-in was asked");
  check(
    !names.some((name) => sent.some((body) => body.includes(name))),
    "no request names a child",
  );
  if (failures.length) {
    failed = true;
    console.error(
      `${failures.length} checks failed:\n  ${failures.join("\n  ")}`,
    );
  } else
    console.log(
      `Insights: 320, 390, 768 and 1280, light and dark. Screenshots in ${OUT}`,
    );
} catch (error) {
  failed = true;
  console.error(error);
  if (failures.length) console.error(`Also:\n  ${failures.join("\n  ")}`);
} finally {
  await browser.close();
  await db.end();
  await stack.stop();
  standIn.close();
}
process.exit(failed ? 1 : 0);
