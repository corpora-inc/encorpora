/**
 * "Explain" in a real browser (docs/ai-help.md): a family's child answers a
 * problem, asks for an explanation and taps what comes next. The model is a
 * stand-in on this machine, reached through the SDK's own base-URL setting,
 * so every line of AMP's server runs as it ships and nothing is billed.
 *
 * At 320, 390, 768 and 1280, light and dark, Calm and Colorful:
 * - the answer's tools stay inside the screen with Explain among them,
 *   after an answer and after a skip (which adds Try easier);
 * - opening asks the first question; nothing in the panel but the thread
 *   moves as an answer comes, a follow-up is asked, or a report is sent;
 * - every button is at least 44 px tall and inside the panel;
 * - closing and opening again keeps what was asked, and asks nothing new.
 * Once each: a model that fails shows the worked steps; a lost connection
 * offers Try again, which works; what went to the model has no name in it;
 * the parent's switch moves nothing, and off means no Explain.
 *
 * Screenshots go to `--out` (default artifacts/explain).
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npx tsx scripts/verify-explain-ui.ts [--port 5040]
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium as rawChromium, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import {
  PERSONA_PASSPHRASE,
  personaEmail,
} from "../src/web/features/dev/persona-list";
import { practicePath } from "../src/web/features/spaces/identity";
import { aiStandIn, watchReply } from "./ai-stand-in";
import { startPersonaStack } from "./persona-stack";
import { answerOne, trackPracticeProblems } from "./ui-practice-answer";

const chromium = secureChromium(rawChromium);
const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const OUT = argument("out") ?? "artifacts/explain";
await mkdir(OUT, { recursive: true });

// ---- the stand-in for the model ---------------------------------------
let mode: "answers" | "fails" = "answers";
const TEXT = [
  "Each part has to be the same size before the parts can be counted together.",
  "Look at the two amounts side by side. One is made of larger parts, so its count is smaller. Cut both into parts of one size first, then count every part once.",
  "1. Cut both into **equal parts**.\n2. Count the parts: $\\frac{2}{4}+\\frac{1}{4}=\\frac{3}{4}$.",
].join("\n\n");
const standIn = await aiStandIn(() =>
  mode === "fails"
    ? null
    : {
        text: TEXT,
        next: [
          "Why do the parts have to be the same size each time?",
          // One of three, so a follow-up's own are not all repeats.
          [
            "What would a picture of the parts look like?",
            "What if one part is a different size?",
            "Can the parts be cut another way?",
          ][sent.length % 3],
          "How can I check it?",
        ],
      },
);
const { sent } = standIn;

const stack = await startPersonaStack({
  webPort: Number(argument("port") ?? 5040),
  personas: ["family"],
  name: "explain_ui",
  out: OUT,
});
const { origin } = stack;
const failures: string[] = [];
const check = (ok: unknown, message: string, detail?: unknown) => {
  if (!ok)
    failures.push(
      detail === undefined ? message : `${message}: ${JSON.stringify(detail)}`,
    );
};
const settle = (page: Page, ms = 400) => page.waitForTimeout(ms);
const panel = (page: Page) => page.locator("dialog.explain-dialog");
const explain = (page: Page) =>
  page
    .locator(".feedback .practice-tools")
    .getByRole("button", { name: "Explain", exact: true });

/** The panel's own frame: what must not move whatever the thread holds. */
const frame = (page: Page) =>
  page.evaluate(() =>
    [
      "dialog.explain-dialog",
      ".explain-dialog h2",
      ".explain-thread",
      ".explain-next",
    ].map((selector) => {
      const box = document.querySelector(selector)!.getBoundingClientRect();
      return [selector, box.x, box.y, box.width, box.height]
        .map((value) =>
          typeof value === "number" ? Math.round(value * 10) / 10 : value,
        )
        .join(" ");
    }),
  );
async function held(page: Page, tag: string, before: string[]) {
  const after = await frame(page);
  check(
    JSON.stringify(after) === JSON.stringify(before),
    `${tag}: the panel's frame moved`,
    { before, after },
  );
}
/** Nothing past the screen's edges, and every control a full target. */
async function fits(page: Page, tag: string, scope: string) {
  const problems = await page.evaluate((inside) => {
    const out: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth)
      out.push(
        `page scrolls sideways by ${root.scrollWidth - root.clientWidth}`,
      );
    const host = document.querySelector(inside)!;
    const edge = host.getBoundingClientRect();
    for (const button of host.querySelectorAll("button")) {
      const box = button.getBoundingClientRect();
      if (!box.width) continue;
      const name = button.getAttribute("aria-label") ?? button.textContent;
      if (box.height < 43.5) out.push(`${name}: ${box.height} px tall`);
      if (
        box.left < Math.max(0, edge.left) - 0.5 ||
        box.right > Math.min(innerWidth, edge.right) + 0.5
      )
        out.push(`${name}: past the edge`);
      if (button.scrollWidth > button.clientWidth + 1)
        out.push(`${name}: its words overflow`);
      if (button.scrollHeight > button.clientHeight + 1)
        out.push(`${name}: its words are cut`);
    }
    return out;
  }, scope);
  check(!problems.length, `${tag}: fit`, problems);
}
const answered = (page: Page, count: number) =>
  page.waitForFunction(
    (want) =>
      document.querySelectorAll(".explain-exchange").length === want &&
      document.querySelector(".explain-thread")?.getAttribute("aria-busy") !==
        "true",
    count,
  );

const browser = await chromium.launch();
let failed = false;
try {
  const open = async (
    width: number,
    colorScheme: "light" | "dark" = "light",
  ) => {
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
    const session = (await (
      await context.request.get(`${origin}/api/auth/get-session`)
    ).json()) as { session: { token: string } };
    return {
      context,
      headers: {
        Authorization: `Bearer ${session.session.token}`,
        Origin: origin,
      },
    };
  };
  const first = await open(1280);
  const me = (await (
    await first.context.request.get(`${origin}/api/v1/me`, {
      headers: first.headers,
    })
  ).json()) as {
    family?: { learners: { id: string; name: string; adult?: boolean }[] };
  };
  const kid = me.family?.learners.find((l) => !l.adult && l.name);
  assert.ok(kid, "the family has a named child");
  const setting = async (body: object) => {
    const url = `${origin}/api/v1/learners/${kid.id}/practice-state`;
    const { headers } = first;
    const now = (await (
      await first.context.request.get(url, { headers })
    ).json()) as { revision: number };
    const saved = await first.context.request.post(url, {
      headers,
      data: { ...body, revision: now.revision, requestId: crypto.randomUUID() },
    });
    assert.ok(saved.ok(), `${JSON.stringify(body)}: ${saved.status()}`);
  };
  const practice = async (
    width: number,
    scheme: "light" | "dark" = "light",
    correct = false,
  ) => {
    const { context } = await open(width, scheme);
    const page = await context.newPage();
    page.on("pageerror", (error) =>
      check(false, `${width} ${scheme}: page error`, error.message),
    );
    trackPracticeProblems(page);
    await page.goto(`${origin}${practicePath(kid.id)}`);
    await page.locator(".problem-stage .question").waitFor();
    await answerOne(page, correct);
    await page.locator(".feedback .practice-tools").waitFor();
    await settle(page, 900);
    return { context, page };
  };

  let grew = 0;
  for (const look of ["calm", "bold"] as const) {
    await setting({ kind: "look", look });
    for (const width of [320, 390, 768, 1280])
      for (const scheme of ["light", "dark"] as const) {
        const tag = `${look} ${width} ${scheme}`;
        const { context, page } = await practice(width, scheme);
        check(
          (await page.evaluate(
            () => document.documentElement.getAttribute("data-look") ?? "calm",
          )) === look,
          `${tag}: the look`,
        );
        await explain(page).waitFor();
        await fits(page, `${tag}, tools`, ".feedback .practice-tools");
        await page.screenshot({
          path: `${OUT}/tools-${look}-${width}-${scheme}.png`,
        });
        await explain(page).click();
        await panel(page).waitFor();
        await settle(page);
        const before = await frame(page);
        const written = await watchReply(
          page,
          ".explain-exchange",
          ".explain-next",
        );
        check(
          // A problem seen before has its reply at once.
          (written.steps > 10 || written.steps === 0) &&
            !written.problems.length,
          `${tag}: the reply shows as it is written`,
          written,
        );
        grew = Math.max(grew, written.steps);
        await answered(page, 1);
        await settle(page);
        await held(page, `${tag}, answered`, before);
        await fits(page, `${tag}, panel`, "dialog.explain-dialog");
        await page.screenshot({
          path: `${OUT}/panel-${look}-${width}-${scheme}.png`,
        });
        await panel(page).locator(".explain-next button").first().click();
        await settle(page, 200);
        await held(page, `${tag}, asking`, before);
        await answered(page, 2);
        await settle(page, 600);
        await held(page, `${tag}, follow-up`, before);
        const top = await page.evaluate(() => {
          const thread = document.querySelector(".explain-thread")!;
          return (
            thread.lastElementChild!.getBoundingClientRect().top -
            thread.getBoundingClientRect().top
          );
        });
        check(Math.abs(top) < 2, `${tag}: the new question is at the top`, top);
        const report = panel(page)
          .getByRole("button", { name: "Report", exact: true })
          .last();
        await report.scrollIntoViewIfNeeded();
        await report.click();
        await settle(page, 200);
        await held(page, `${tag}, report`, before);
        await fits(page, `${tag}, report`, "dialog.explain-dialog");
        await page.screenshot({
          path: `${OUT}/report-${look}-${width}-${scheme}.png`,
        });
        await panel(page)
          .getByRole("button", { name: "It’s confusing" })
          .click();
        await panel(page).getByRole("button", { name: "Reported" }).waitFor();
        await held(page, `${tag}, reported`, before);
        const asked = sent.length;
        await page.keyboard.press("Escape");
        await panel(page).waitFor({ state: "detached" });
        await explain(page).click();
        await answered(page, 2);
        await settle(page);
        check(sent.length === asked, `${tag}: opening again asks nothing new`);
        // A skip adds a tool: Try easier, beside Explain. The row of five
        // fits too, each on one line ("Try easier" ran into "Lesson" at 390).
        await page.keyboard.press("Escape");
        await panel(page).waitFor({ state: "detached" });
        await page.locator(".next-action").click();
        await page.locator(".feedback").waitFor({ state: "detached" });
        await page.locator(".skip-action").click();
        await page.locator(".feedback.skipped").waitFor();
        await explain(page).waitFor();
        await settle(page);
        check(
          (await page
            .locator(".feedback .practice-tools")
            .getByRole("button", { name: "Try easier", exact: true })
            .count()) === 1,
          `${tag}: a skip offers Try easier beside Explain`,
        );
        await fits(
          page,
          `${tag}, tools after a skip`,
          ".feedback .practice-tools",
        );
        await page.screenshot({
          path: `${OUT}/tools-skipped-${look}-${width}-${scheme}.png`,
        });
        await context.close();
      }
  }
  await setting({ kind: "look", look: "calm" });

  check(grew > 10, "some reply was seen being written", grew);

  // ---- a right answer, a failing model, a lost connection ---------------
  {
    mode = "fails";
    const { context, page } = await practice(390, "light", true);
    await explain(page).click();
    await answered(page, 1);
    check(
      (await panel(page).locator(".explain-exchange ol li").count()) > 0,
      "a model that fails: the worked steps show",
    );
    await fits(page, "a model that fails", "dialog.explain-dialog");
    await page.screenshot({ path: `${OUT}/fallback-390.png` });
    // No dead end: the lesson and the next problem, both of which work.
    await panel(page).getByRole("button", { name: "Lesson" }).click();
    await panel(page).waitFor({ state: "detached" });
    const lesson = page.locator("dialog[open]");
    await lesson.waitFor();
    await page.screenshot({ path: `${OUT}/fallback-lesson-390.png` });
    await page.keyboard.press("Escape");
    await lesson.waitFor({ state: "detached" });
    await explain(page).click();
    await panel(page).getByRole("button", { name: "Next" }).click();
    await panel(page).waitFor({ state: "detached" });
    await page.locator(".feedback").waitFor({ state: "detached" });
    await context.close();
    for (const [width, scheme] of [
      [320, "light"],
      [768, "light"],
      [1280, "light"],
      [390, "dark"],
    ] as const) {
      const tag = `a model that fails ${width} ${scheme}`;
      const shown = await practice(width, scheme);
      await explain(shown.page).click();
      await answered(shown.page, 1);
      await settle(shown.page);
      await fits(shown.page, tag, "dialog.explain-dialog");
      await shown.page.screenshot({
        path: `${OUT}/fallback-${width}-${scheme}.png`,
      });
      await shown.context.close();
    }
    mode = "answers";
  }
  {
    const { context, page } = await practice(390);
    await context.route("**/explain", (route) => route.abort());
    await explain(page).click();
    const again = panel(page).getByRole("button", { name: "Try again" });
    await again.waitFor();
    await page.screenshot({ path: `${OUT}/offline-390.png` });
    await context.unroute("**/explain");
    await again.click();
    await panel(page)
      .getByRole("button", { name: "Report", exact: true })
      .waitFor();
    check(
      (await panel(page).locator(".explain-exchange").count()) === 1,
      "a question tried again takes its own place",
    );
    await context.close();
  }

  // ---- the parent's switch ----------------------------------------------
  for (const width of [390, 1280])
    for (const scheme of ["light", "dark"] as const) {
      const tag = `switch ${width} ${scheme}`;
      const { context } = await open(width, scheme);
      const page = await context.newPage();
      await page.goto(`${origin}/`);
      await page.waitForURL(/\/family\/[^/]+/);
      const family = new URL(page.url()).pathname.split("/")[2]!;
      await page.goto(`${origin}/family/${family}/settings`);
      const row = page.locator(`[data-child-settings-open="${kid.id}"]`);
      await row.click();
      const sheet = page.locator(`[data-child-settings-sheet="${kid.id}"]`);
      const toggle = sheet.getByRole("switch", { name: "Allow AI help" });
      await toggle.waitFor();
      await toggle.scrollIntoViewIfNeeded();
      await settle(page);
      const rows = () =>
        sheet.locator("[role=switch], button, dt").evaluateAll((nodes) =>
          nodes.map((node) => {
            const box = node.getBoundingClientRect();
            return [box.x, box.y, box.width, box.height]
              .map((value) => Math.round(value * 10) / 10)
              .join(" ");
          }),
        );
      for (const on of [false, true]) {
        const before = await rows();
        await toggle.click();
        await page.waitForFunction(
          (want) =>
            document
              .querySelector('[role=switch][aria-label="Allow AI help"]')
              ?.getAttribute("aria-checked") === want,
          String(on),
        );
        await settle(page, 600);
        check(
          JSON.stringify(before) === JSON.stringify(await rows()),
          `${tag}: something moved going ${on ? "on" : "off"}`,
        );
        if (!on)
          await page.screenshot({
            path: `${OUT}/switch-off-${width}-${scheme}.png`,
          });
      }
      await context.close();
    }
  await setting({ kind: "allowAiHelp", allowed: false });
  {
    const { context, page } = await practice(390);
    check((await explain(page).count()) === 0, "switched off: no Explain");
    await context.close();
  }
  await setting({ kind: "allowAiHelp", allowed: true });

  check(sent.length > 0, "the stand-in was asked");
  check(
    !sent.some((body) => body.includes(kid.name) || body.includes(kid.id)),
    "no request names the child",
  );
  await first.context.close();
  if (failures.length) {
    failed = true;
    console.error(
      `${failures.length} checks failed:\n  ${failures.join("\n  ")}`,
    );
  } else
    console.log(
      `Explain: 320, 390, 768 and 1280, light and dark, Calm and Colorful. Screenshots in ${OUT}`,
    );
} catch (error) {
  failed = true;
  console.error(error);
  if (failures.length) console.error(`Also:\n  ${failures.join("\n  ")}`);
} finally {
  await browser.close();
  await stack.stop();
  standIn.close();
}
process.exit(failed ? 1 : 0);
