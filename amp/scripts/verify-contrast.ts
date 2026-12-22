import { secureChromium } from "../browser-security.mjs";
/**
 * Contrast sweep: visits every route and interactive state in light and dark,
 * at 390 and 1280 px, and measures every visible text node against its
 * effective background (axe color-contrast plus a direct measurement, with
 * hover/active/focus forced on every control through the DevTools protocol).
 * Axe's other WCAG 2.2 A and AA rules run on the same screens; what the
 * report already records as open (accessibility-known.ts) passes.
 *
 *   npx tsx scripts/verify-contrast.ts  report only (artifacts/contrast/)
 *   npm run test:contrast               fail on any violation
 */
import AxeBuilder from "@axe-core/playwright";
import { mkdir, writeFile } from "node:fs/promises";
import {
  chromium as rawChromium,
  type Browser,
  type CDPSession,
  type Page,
} from "playwright";
const chromium = secureChromium(rawChromium);
import { createServer } from "vite";
import { buildApp } from "../src/server/app";
import { PostgresRepository } from "../src/server/repository";
import { developmentAuth } from "../src/server/auth";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import { FIRST_RESULT_ANSWERS } from "../src/learning/first-result";
import { migrate } from "./migrate";
import { openMenu, practiceHere } from "./ui-controls";
import { openTopicLesson, startTopic } from "./ui-practice";
import {
  assertContrastCoverage,
  contrastPartition,
} from "./contrast-partition";
import { openHome } from "./launcher";
import { isKnownAxeFinding } from "./accessibility-known";

const pairs = contrastPartition(process.argv.slice(2));
const url = process.env.AMP_TEST_DATABASE_URL;
if (!url) throw Error("AMP_TEST_DATABASE_URL is required for the sweep");
const strict = process.argv.includes("--strict");
const out = new URL("../artifacts/contrast/", import.meta.url).pathname;
await mkdir(out, { recursive: true });
await migrate(url);
const repository = new PostgresRepository(url, { development: true });
const learner = await repository.create(
  "development-household",
  "Contrast sweep",
  2016,
);
// Four children: the drawer and Today list a family with several kids.
const otherLearners = await Promise.all(
  ["Jordan", "Avery", "Casey"].map((name) =>
    repository.create("development-household", name, 2016),
  ),
);
const app = buildApp({
  repository,
  authenticate: developmentAuth(),
  development: true,
});
await registerFamilyRoutes(app, {
  pool: repository.pool,
  authenticate: developmentAuth(),
  development: true,
});
// A family's Settings reads its school year from its place (an org), as
// the app's own server serves it (src/server/main.ts).
await registerSchoolRoutes(app, {
  pool: repository.pool,
  authenticate: developmentAuth(),
});
// Ports: 4392 and the next, or AMP_CONTRAST_PORT and the next.
const webPort = Number(process.env.AMP_CONTRAST_PORT ?? 4392);
await app.listen({ host: "127.0.0.1", port: webPort + 1 });
const origin = `http://127.0.0.1:${webPort}`;
const vite = await createServer({
  root: new URL("../", import.meta.url).pathname,
  configFile: new URL("../vite.config.ts", import.meta.url).pathname,
  logLevel: "error",
  server: {
    fs: { strict: false },
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    proxy: { "/api": { target: `http://127.0.0.1:${webPort + 1}` } },
  },
});
await vite.listen();

type Violation = {
  theme: string;
  width: number;
  state: string;
  source: "measure" | "axe";
  target: string;
  text: string;
  ratio: number;
  required: number;
  fg: string;
  bg: string;
};
const violations: Violation[] = [];
const visited: string[] = [];

/** In-page measurement of every visible text node under `scope`. */
function measure(scope: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const rgba = (value: string): number[] => {
    // Computed colors arrive as rgb()/rgba() or, from color-mix, color(srgb …).
    const srgb =
      /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)$/.exec(
        value,
      );
    if (srgb)
      return [srgb[1], srgb[2], srgb[3]]
        .map((v) => Number(v) * 255)
        .concat(srgb[4] == null ? 1 : Number(srgb[4]));
    const rgb =
      /^rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)(?:,? \/? ?([\d.]+))?\)$/.exec(
        value,
      );
    if (rgb)
      return [rgb[1], rgb[2], rgb[3]]
        .map(Number)
        .concat(rgb[4] == null ? 1 : Number(rgb[4]));
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top: number[], bottom: number[]) =>
    [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1);
  const lum = (c: number[]) =>
    c
      .slice(0, 3)
      .map((v) => {
        v /= 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      })
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const background = (element: Element) => {
    const layers: number[][] = [];
    for (let e: Element | null = element; e; e = e.parentElement) {
      const style = getComputedStyle(e);
      if (
        style.backgroundImage !== "none" &&
        !/url\(/.test(style.backgroundImage)
      )
        return null; // gradient: leave to axe and the screenshot review
      const c = rgba(style.backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 1) break;
    }
    let bg = rgba(getComputedStyle(document.documentElement).backgroundColor);
    if (bg[3] < 1) bg = over(bg, [255, 255, 255, 1]);
    for (const layer of layers.reverse()) bg = over(layer, bg);
    return bg;
  };
  const results: {
    target: string;
    text: string;
    ratio: number;
    required: number;
    fg: string;
    bg: string;
  }[] = [];
  const seen = new Set<Element>();
  const root = document.querySelector(scope);
  if (!root) return results;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    const element = node.parentElement;
    if (!text || !element || seen.has(element)) continue;
    seen.add(element);
    if (
      !element.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      })
    )
      continue;
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    if (element.closest(":disabled,[aria-disabled=true],[aria-hidden=true]"))
      continue;
    const style = getComputedStyle(element);
    const svg = element instanceof SVGElement;
    let fg = rgba(svg ? style.fill : style.color);
    const bg = background(element);
    if (!bg) continue;
    let opacity = 1;
    for (let e: Element | null = element; e; e = e.parentElement)
      opacity *= Number(getComputedStyle(e).opacity);
    fg = [...fg.slice(0, 3), fg[3] * opacity];
    const composed = over(fg, bg);
    const a = lum(composed),
      b = lum(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const size = parseFloat(style.fontSize),
      bold = Number(style.fontWeight) >= 700;
    const required = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    const hex = (c: number[]) =>
      "#" +
      c
        .slice(0, 3)
        .map((v) => Math.round(v).toString(16).padStart(2, "0"))
        .join("");
    if (ratio + 0.005 < required) {
      const cls =
        typeof element.className === "string"
          ? element.className.trim().split(/\s+/).slice(0, 2).join(".")
          : "";
      results.push({
        target: element.tagName.toLowerCase() + (cls ? "." + cls : ""),
        text: text.slice(0, 40),
        ratio: Math.round(ratio * 100) / 100,
        required,
        fg: hex(composed),
        bg: hex(bg),
      });
    }
  }
  return results;
}

const CONTROLS =
  "button:not(:disabled), a[href], summary, [role=tab], [role=option], [role=menuitem], input:not([type=hidden])";

async function record(
  page: Page,
  cdp: CDPSession,
  meta: { theme: string; width: number },
  state: string,
) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  visited.push(`${meta.theme} ${meta.width} ${state}`);
  const key = `${state}`;
  const push = (
    source: "measure" | "axe",
    list: Omit<Violation, "theme" | "width" | "state" | "source">[],
  ) =>
    violations.push(
      ...list.map((v) => ({ ...meta, state: key, source, ...v })),
    );
  await page.evaluate("window.__name = (fn) => fn");
  push("measure", await page.evaluate(measure, "body"));
  // Forced interactive states on every visible control.
  await page.evaluate((selector) => {
    document
      .querySelectorAll("[data-sweep]")
      .forEach((e) => e.removeAttribute("data-sweep"));
    let i = 0;
    for (const e of document.querySelectorAll(selector)) {
      const r = e.getBoundingClientRect();
      if (r.width && r.height && e.checkVisibility())
        e.setAttribute("data-sweep", String(i++));
    }
  }, CONTROLS);
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await cdp.send("DOM.querySelectorAll", {
    nodeId: root.nodeId,
    selector: "[data-sweep]",
  });
  for (const nodeId of nodeIds) {
    const { attributes } = await cdp.send("DOM.getAttributes", { nodeId });
    const id = attributes[attributes.indexOf("data-sweep") + 1];
    for (const forced of ["hover", "active", "focus-visible"]) {
      await cdp.send("CSS.forcePseudoState", {
        nodeId,
        forcedPseudoClasses:
          forced === "focus-visible" ? ["focus", "focus-visible"] : [forced],
      });
      const found = await page.evaluate(measure, `[data-sweep="${id}"]`);
      push(
        "measure",
        found.map((f) => ({ ...f, target: `${f.target}:${forced}` })),
      );
    }
    await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
  }
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  for (const v of axe.violations)
    for (const node of v.nodes) {
      if (v.id !== "color-contrast") {
        if (!isKnownAxeFinding(v.id, node.html))
          push("axe", [
            {
              target: `${v.id}: ${String(node.target[0])}`,
              text: node.html.slice(0, 160),
              ratio: 0,
              required: 0,
              fg: "",
              bg: "",
            },
          ]);
        continue;
      }
      const data = node.any[0]?.data as
        | {
            contrastRatio?: number;
            expectedContrastRatio?: string;
            fgColor?: string;
            bgColor?: string;
          }
        | undefined;
      push("axe", [
        {
          target: String(node.target[0]),
          text: node.html
            .replace(/<[^>]+>/g, "")
            .trim()
            .slice(0, 40),
          ratio: data?.contrastRatio ?? 0,
          required: parseFloat(data?.expectedContrastRatio ?? "4.5"),
          fg: data?.fgColor ?? "",
          bg: data?.bgColor ?? "",
        },
      ]);
    }
  const name = `${meta.theme}-${meta.width}-${state.replace(/[^a-z0-9]+/gi, "-")}`;
  await page.screenshot({ path: `${out}${name}.png` });
}

async function sweep(browser: Browser, theme: "light" | "dark", width: number) {
  const context = await browser.newContext({
    viewport: { width, height: width < 600 ? 844 : 900 },
    colorScheme: theme,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent =
        // Jump every animation to its end state. Pausing froze entrance
        // animations on their first keyframe (the feedback sheet at opacity 0),
        // so the measured screen was not the one learners read.
        "*,*::before,*::after{transition:none!important;animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;caret-color:transparent!important}";
      document.head.append(style);
    });
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const meta = { theme, width };
  /** A screen has painted its heading and finished its first data load. */
  const settle = async () => {
    await page.locator("h1, h2").first().waitFor();
    await page
      .locator(".app-loading, [aria-busy=true]")
      .first()
      .waitFor({ state: "detached", timeout: 5000 })
      .catch(() => undefined);
    await page.waitForTimeout(400);
  };
  const at = (state: string) => record(page, cdp, meta, state);
  const step = async (state: string, run: () => Promise<unknown>) => {
    try {
      await run();
      await at(state);
    } catch (error) {
      console.error(
        `Sweep step failed: ${theme} ${width} ${state}`,
        String(error).split("\n").slice(0, 30).join("\n"),
      );
      await page
        .screenshot({
          path: `${out}failed-${theme}-${width}-${state.replace(/[^a-z0-9]+/gi, "-")}.png`,
        })
        .catch(() => undefined);
      violations.push({
        ...meta,
        state,
        source: "measure",
        target: "(step did not render)",
        text: String(error).slice(0, 80),
        ratio: 0,
        required: 0,
        fg: "",
        bg: "",
      });
    }
  };
  // The parent's own screens: the family's Today (where a parent lands),
  // the drawer with the family's children, a child's page and map, every
  // family tab and the account's settings.
  let family = "";
  await step("family-today", async () => {
    await openHome(page, origin);
    await page.waitForURL((url) => /^\/family\/[^/]+$/.test(url.pathname));
    family = new URL(page.url()).pathname;
    await page.locator("[data-today-title]").waitFor();
    await settle();
  });
  await step("family-drawer-open", async () => {
    const drawer = await openMenu(page);
    await drawer.locator(`a[href$="/kids/${learner.id}"]`).waitFor();
  });
  await page.keyboard.press("Escape");
  for (const [state, leaf] of [
    ["child-page", `/kids/${learner.id}`],
    ["child-pathways", `/kids/${learner.id}/pathways`],
    ["family-map", "/map"],
    ["family-workbooks", "/workbooks"],
    ["family-time", "/time"],
    ["family-reports", "/reports"],
    ["family-people", "/people"],
    ["family-settings", "/settings"],
  ] as const)
    await step(state, async () => {
      await page.goto(origin + family + leaf);
      await settle();
    });
  for (const route of [
    "/account/security",
    "/account/billing",
    "/account/privacy",
    "/start/plan",
    "/start",
    "/start/parent",
    "/start/school",
    "/purchase",
    "/purchase/annual",
    "/purchase/funded",
  ])
    await step(route, async () => {
      await page.goto(origin + route);
      await settle();
    });
  // The kit's select, open (ui/Select.tsx): its list on the menu surface
  // with the chosen row, a row not available and the row the keys reached
  // (its focus ring), and `record` forcing hover, press and focus on every
  // row; on the page and inside a sheet.
  for (const [state, specimen, label] of [
    ["select-open", "select", "Grade band"],
    ["select-open-sheet", "select-sheet", "State"],
  ] as const) {
    await step(state, async () => {
      await page.goto(`${origin}/design/specimen/${specimen}`);
      const field = page.getByRole("button", { name: label, exact: true });
      await field.focus();
      await page.keyboard.press("ArrowDown");
      await page.getByRole("listbox", { name: label, exact: true }).waitFor();
      await page.keyboard.press("ArrowUp");
    });
    await page.keyboard.press("Escape");
  }
  // "Add a child" (the family's Settings): the sheet, its anchored birth years,
  // and the error a failed save shows in place. Choosing the year saves the
  // child (features/family/AddChildren.tsx).
  const adding = page.getByRole("dialog", { name: "Add a child" });
  const year = "Birth year, Jordan";
  await step("add-child-sheet", async () => {
    await page.goto(`${origin}${family}/settings`);
    await page
      .getByRole("button", { name: "Add a child", exact: true })
      .click();
    await adding
      .getByRole("textbox", { name: /^Name, / })
      .last()
      .fill("Jordan");
    // The row has taken the name: its year is now Jordan's.
    await adding.getByRole("button", { name: year, exact: true }).waitFor();
  });
  await step("dialog-birth-year", async () => {
    await adding.getByRole("button", { name: year, exact: true }).click();
    await page.getByRole("listbox", { name: year }).waitFor();
  });
  await step("add-child-error", async () => {
    await page.route("**/api/v1/learners", (r) =>
      r.request().method() === "POST"
        ? r.fulfill({
            status: 503,
            json: { error: "temporarily_unavailable" },
          })
        : r.fallback(),
    );
    await page
      .getByRole("listbox", { name: year })
      .getByRole("option", { name: "2018", exact: true })
      .click();
    await page.getByRole("alert").waitFor();
    await page.unroute("**/api/v1/learners");
  });
  // The child's own session on this device: practice, every feedback state,
  // the child's drawer, a lesson over their Pathways, and progress.
  // Pin every planned batch so each state sees the answer form it measures.
  // The client plans the next problem as soon as an answer is recorded, so the
  // pin in force at each Check decides what Next shows.
  let pinned = "mean-data"; // typed numeric answer
  await page.route("**/batches", async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.fallback();
    await route.continue({
      postData: JSON.stringify({
        ...request.postDataJSON(),
        templateId: pinned,
      }),
    });
  });
  // The attempt verdict is overridden, so any answer exercises each state.
  const verdict = async (correct: boolean, assisted: boolean) => {
    await page.unroute("**/attempts");
    await page.route("**/attempts", async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({ response, json: { ...body, correct, assisted } });
    });
  };
  // The answered problem stays mounted until the next batch arrives, so wait
  // for its feedback panel to leave before looking for the new answer form.
  // Next after the learner's eighth answer opens the first result over the
  // next problem (learning/first-result.ts): read its colors, then Keep going.
  let answered = 0;
  const next = async () => {
    await page.getByRole("button", { name: "Next", exact: false }).click();
    await page.locator(".solution-panel").waitFor({ state: "detached" });
    if (answered !== FIRST_RESULT_ANSWERS) return;
    const keepGoing = page.getByRole("button", { name: "Keep going" });
    await step("first-result", () => keepGoing.waitFor());
    await keepGoing.click();
    await keepGoing.waitFor({ state: "detached" });
  };
  const check = async (panel: string) => {
    await page.getByRole("button", { name: "Check" }).click();
    await page.locator(panel).waitFor();
    answered += 1;
  };
  /** The child's practice, every feedback state, in one look: Calm's
   * states are named plainly, Colorful's with `colorful-` before them. */
  const practiceStates = async (prefix: "" | "colorful-") => {
    pinned = "mean-data";
    await step(`${prefix}practice-problem`, async () => {
      await page.goto(`${origin}${family}`);
      await practiceHere(page, learner.id);
      await startTopic(page, "mean-data");
      await page.locator("#answer").waitFor();
      if (prefix)
        await page.waitForFunction(
          () => document.documentElement.getAttribute("data-look") === "bold",
        );
    });
    await step(`${prefix}feedback-incorrect`, async () => {
      await page.locator("#answer").fill("999");
      await check(".solution-panel");
    });
    await step(`${prefix}feedback-correct`, async () => {
      await verdict(true, false);
      await next();
      await page.locator("#answer").fill("1");
      await check(".solution-panel.correct");
    });
    await step(`${prefix}feedback-assisted`, async () => {
      await verdict(true, true);
      await next();
      await page.locator("#answer").fill("1");
      pinned = "larger-share"; // multiple choice from here on
      await check(".solution-panel.correct");
    });
    await step(`${prefix}choice-problem`, async () => {
      await next();
      // Where a child taps: the option itself.
      await page.locator(".choice-option").first().click();
    });
    await step(`${prefix}choice-feedback-incorrect`, async () => {
      await verdict(false, false);
      await check(".solution-panel.incorrect");
    });
    await step(`${prefix}choice-feedback-correct`, async () => {
      await verdict(true, false);
      await next();
      // Where a child taps: the option itself.
      await page.locator(".choice-option").first().click();
      await check(".solution-panel.correct");
    });
  };
  await practiceStates("");
  // Colorful (learning/look.ts): the same states in its colors, chosen as
  // the child's own look.
  const statePath = `${origin}/api/v1/learners/${learner.id}/practice-state`;
  const headers = { origin, authorization: "Bearer amp-local-development" };
  const { revision } = (await (
    await page.request.get(statePath, { headers })
  ).json()) as { revision: number };
  const chosen = await page.request.post(statePath, {
    headers,
    data: {
      kind: "look",
      look: "bold",
      revision,
      requestId: crypto.randomUUID(),
    },
  });
  if (!chosen.ok()) throw Error(`Colorful not chosen: ${await chosen.text()}`);
  await practiceStates("colorful-");
  await page.unroute("**/attempts");
  await page.unroute("**/batches");
  await step("child-drawer-open", async () => {
    const drawer = await openMenu(page);
    // A handed device's own way back.
    await drawer
      .getByRole("button", { name: "Back to family", exact: true })
      .waitFor();
  });
  await page.keyboard.press("Escape");
  await step("pathways-lesson", async () => {
    await openTopicLesson(page, "mean-data");
    await page.waitForTimeout(400);
  });
  for (const route of ["/overview", "/progress"])
    await step(route, async () => {
      await page.goto(origin + route);
      await settle();
    });
  await context.close();
}

const browser = await chromium.launch();
try {
  for (const { theme, width } of pairs) {
    console.log("Sweeping", theme, width);
    await sweep(browser, theme, width);
  }
} finally {
  await browser.close();
  await vite.close();
  await app.close();
  await repository.pool.query(
    "DELETE FROM amp_learners WHERE id=ANY($1::text[])",
    [[learner, ...otherLearners].map((entry) => entry.id)],
  );
  await repository.pool.end();
}

const unique = new Map<string, Violation>();
for (const v of violations)
  unique.set(
    `${v.theme}|${v.width}|${v.state}|${v.source}|${v.target}|${v.fg}|${v.bg}`,
    v,
  );
const list = [...unique.values()];
await writeFile(
  `${out}report.json`,
  JSON.stringify({ visited, violations: list }, null, 2),
);
const lines = [
  `# Contrast sweep`,
  ``,
  `${visited.length} states visited; ${list.length} violation(s).`,
  ``,
  `| theme | width | state | source | element | text | ratio | needs | fg | bg |`,
  `|---|---|---|---|---|---|---|---|---|---|`,
  ...list.map(
    (v) =>
      `| ${v.theme} | ${v.width} | ${v.state} | ${v.source} | \`${v.target}\` | ${v.text.replace(/\|/g, "/")} | ${v.ratio} | ${v.required} | ${v.fg} | ${v.bg} |`,
  ),
];
await writeFile(`${out}report.md`, lines.join("\n") + "\n");
const byTheme = (t: string) => list.filter((v) => v.theme === t).length;
console.log(
  `Contrast sweep: ${visited.length} states, ${list.length} violation(s) (light ${byTheme("light")}, dark ${byTheme("dark")}). Report: artifacts/contrast/report.md`,
);
if (strict && list.length) process.exit(1);
assertContrastCoverage(visited, pairs);
process.exit(0);
