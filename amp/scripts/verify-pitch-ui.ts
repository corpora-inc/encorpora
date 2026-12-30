import { secureChromium } from "../browser-security.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  chromium as rawChromium,
  webkit,
  type Browser,
  type Page,
} from "playwright";
import { createServer } from "vite";
import { signupNotice } from "../src/parent-followup/contracts";
import {
  guaranteeProblems,
  orphanLines,
  GUARANTEE_LINE,
} from "./ui-copy-checks";
import { retentionNotice } from "../src/family/contracts";
import { noticeDigest } from "../src/parent-consent/crypto";
import { consentFixture } from "../tests/parent-consent.fixture";
import { fixtureMe } from "./me-fixture";

/**
 * The signed-out parent pitch at `/` against a synthetic API, in Chromium and
 * WebKit at 320/390/768/1280 px, light and dark, with and without a funded
 * program: Try it free whole on the first screen at every size from 320 x 568
 * to 2560 px with no price or Buy there, no horizontal overflow, 44 px
 * targets, nothing moves while the video loads and plays, and every action
 * reaches a screen that can succeed.
 * Sign-up records the parent follow-up intent for every pitch path.
 *
 *     npx tsx scripts/verify-pitch-ui.ts [--engine chromium|webkit|all]
 *       [--widths 320,390,768,1280] [--shots DIR]
 */
const argument = (name: string) => {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 ? process.argv[index + 1] : undefined;
};
const engines =
  (argument("engine") ?? "all") === "all"
    ? (["chromium", "webkit"] as const)
    : ([argument("engine")] as ["chromium" | "webkit"]);
const widths = (argument("widths") ?? "320,390,768,1280,1315")
  .split(",")
  .map(Number);
// `--no-media`: the page as production shows it before media is supplied.
const noMedia = process.argv.includes("--no-media");
if (noMedia) process.env.VITE_AMP_PITCH_FIXTURE = "off";
const shots =
  argument("shots") ??
  (noMedia ? "artifacts/pitch-no-media" : "artifacts/pitch");
await mkdir(shots, { recursive: true });

const port = Number(process.env.AMP_PITCH_UI_PORT ?? (noMedia ? 4419 : 4418));
const origin = `http://127.0.0.1:${port}`;
const authPath = fileURLToPath(new URL("../src/web/auth.ts", import.meta.url));
// The session comes from this script (`/api/__pitch/session`), so a sign-up
// answered below really signs the tab in.
const auth = `const listeners=new Set();
export async function accessSession(){const r=await fetch('/api/__pitch/session');return (await r.json()).session;}
export function onSessionChanged(update){listeners.add(update);return()=>listeners.delete(update);}
export function notifyDeviceSessionChanged(){}export function notifyAccountSessionChanged(s){if(s!==undefined)for(const l of listeners)l(s);}
export async function signIn(){}export async function signOut(){}
export async function authConfig(){const r=await fetch('/api/v1/auth-config');if(!r.ok)throw new Error('auth config '+r.status);return r.json();}`;
const vite = await createServer({
  cacheDir:
    process.env.AMP_VITE_CACHE_DIR ??
    (noMedia ? "node_modules/.vite-pitch-text" : "node_modules/.vite-pitch"),
  logLevel: "error",
  plugins: [
    {
      name: "pitch-auth",
      enforce: "pre",
      load(id) {
        return id.split("?")[0] === authPath ? auth : undefined;
      },
    },
  ],
  server: { host: "127.0.0.1", port, strictPort: true },
});
await vite.listen();

const offers = [
  {
    id: "a".repeat(64),
    mode: "test",
    currency: "USD",
    amountMinor: 59900,
    formattedAmount: "$599.00",
    interval: "year",
    learnerCount: 1,
  },
  {
    id: "b".repeat(64),
    mode: "test",
    currency: "USD",
    amountMinor: 5900,
    formattedAmount: "$59.00",
    interval: "month",
    learnerCount: 1,
  },
];
// Each additional child's price, as the server sends it beside the plans.
const extraOffers = [
  {
    id: "c".repeat(64),
    mode: "test",
    currency: "USD",
    amountMinor: 39900,
    formattedAmount: "$399.00",
    interval: "year",
    learnerCount: 1,
    tier: "extra",
  },
  {
    id: "d".repeat(64),
    mode: "test",
    currency: "USD",
    amountMinor: 3900,
    formattedAmount: "$39.00",
    interval: "month",
    learnerCount: 1,
    tier: "extra",
  },
];
const fundedOffer = {
  id: "ar-efa-annual",
  revision: "fixture-1",
  programName: "Arkansas EFA",
  productTitle: "AMP Mathematics, 12 months",
  totalMinor: 59900,
  currency: "USD",
  instructions: "Attach the invoice to your request.",
  termMonths: 12,
  // Synthetic: the verifier proves a configured label is shown, not its text.
  // As long as the live labels, so the layout is tested at their length.
  statusLabel: "Fixture status label, as long as a real one",
  refundPolicy: "full-to-account",
  refundSummary: "Fixture refund terms.",
};
const policy = {
  ...consentFixture,
  review: { ...consentFixture.review, paymentNotificationsReviewed: true },
};
type Api = {
  signedIn: boolean;
  intents: Record<string, unknown>[];
  events: { event: string; props?: Record<string, unknown> }[];
  pricesFail: boolean;
  /** The child the starter adds, once the parent answers it. */
  child?: string;
  /** The plan each checkout asked Stripe for. */
  checkouts?: string[];
  /** The sign-up intent answers 403, as it does a crawler without Origin. */
  intentFails?: boolean;
  /** Each `/complete` of a late intent, signed in. */
  completes?: number;
  /** Email sign-up confirms its address with a code first (production). */
  emailCode?: string;
  /** Sign-in's configuration fails to load. */
  configFails?: boolean;
  /** The providers sign-in offers (none by default). */
  providers?: string[];
};
const childId = "pitch-child";
/** The parent's `/me`, as the server answers it before and after the starter. */
const parentMe = (api: Api) => ({
  ...fixtureMe(
    {
      consent: {
        status: "not-recorded",
        policyVersion: null,
        recordedAt: null,
        withdrawnAt: null,
      },
      learners: api.child
        ? [
            {
              id: api.child,
              name: "Fox",
              birthYear: 2016,
              deletedAt: null,
              access: [],
              stripeLinked: false,
              // The free allowance; no plan yet.
              canPractice: true,
              hasAccess: false,
            },
          ]
        : [],
      retained: retentionNotice,
    },
    "amp|pitch-parent",
  ),
  consent: { status: "none", method: null },
});
async function serve(page: Page, api: Api) {
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/__pitch/session")
      return route.fulfill({
        json: {
          session: api.signedIn
            ? { token: "synthetic", accountId: "amp|pitch-parent" }
            : null,
        },
      });
    // The two answers the light home entry decides `/` with
    // (src/web/home-entry.tsx), matching the session above.
    if (path === "/api/v1/auth-config")
      return api.configFails
        ? route.abort("failed")
        : route.fulfill({
            json: {
              mode: "accounts",
              passwords: true,
              parentFollowup: true,
              providers: api.providers ?? [],
            },
          });
    if (path === "/api/auth/get-session")
      return route.fulfill({
        json: api.signedIn
          ? {
              session: { token: "synthetic" },
              user: { id: "pitch-parent" },
            }
          : null,
      });
    if (path === "/api/v1/billing/prices")
      return api.pricesFail
        ? route.fulfill({ status: 503, json: { error: "unavailable" } })
        : route.fulfill({ json: { available: true, offers, extraOffers } });
    if (path === "/api/v1/funding/invoice-offers")
      return route.fulfill({
        json: {
          // Each program sells, as in production: without a program the
          // page lists all three.
          offers: ["ar-efa", "nh-efa", "az-esa"].includes(
            new URL(request.url()).searchParams.get("program") ?? "",
          )
            ? [fundedOffer]
            : [],
        },
      });
    if (path === "/api/v1/parent-followup/intent") {
      api.intents.push(request.postDataJSON());
      return api.intentFails && !api.signedIn
        ? route.fulfill({ status: 403, json: { error: "origin_not_allowed" } })
        : route.fulfill({ json: { ready: true } });
    }
    if (path === "/api/v1/parent-followup/complete") {
      api.completes = (api.completes ?? 0) + 1;
      return route.fulfill({ json: { ready: true } });
    }
    // The code typed on the sign-up screen confirms the address and signs in.
    if (path === "/api/auth/email-otp/verify-email") {
      if (request.postDataJSON().otp !== api.emailCode)
        return route.fulfill({
          status: 400,
          json: { code: "INVALID_OTP", message: "Invalid OTP" },
        });
      api.signedIn = true;
      return route.fulfill({
        json: {
          status: true,
          token: "synthetic",
          user: { id: "pitch-parent", email: "parent@example.test" },
        },
      });
    }
    // #2257 checks the address before password signup. This is a new account.
    if (path === "/api/auth/sign-in-methods")
      return route.fulfill({ json: { methods: [] } });
    if (path === "/api/auth/sign-up/email") {
      if (api.emailCode)
        return route.fulfill({
          json: {
            token: null,
            user: {
              id: "pitch-parent",
              email: "parent@example.test",
              emailVerified: false,
            },
          },
        });
      api.signedIn = true;
      return route.fulfill({
        json: {
          token: "synthetic",
          user: { id: "pitch-parent", email: "parent@example.test" },
        },
      });
    }
    if (path === "/api/v1/events") {
      for (const event of request.postDataJSON().events) api.events.push(event);
      return route.fulfill({ status: 202, json: { accepted: 1 } });
    }
    if (path === "/api/v1/me") return route.fulfill({ json: parentMe(api) });
    // Family setup saves each child as its birth year is chosen (#2404).
    if (path === "/api/v1/learners") {
      api.child = childId;
      return route.fulfill({ json: { id: childId, name: "Child 1" } });
    }
    // "I'm a parent" of one child: the family and its child, in one call.
    if (path === "/api/v1/start") {
      api.child = childId;
      return route.fulfill({
        json: { home: "family/learners", learnerId: childId, added: 1 },
      });
    }
    if (
      path === "/api/v1/billing/enrollment/checkout" ||
      path === "/api/v1/billing/checkout"
    ) {
      (api.checkouts ??= []).push(request.postDataJSON().interval);
      return route.fulfill({
        json: { url: "https://checkout.stripe.com/c/pay/cs_pitch_fixture" },
      });
    }
    if (path === "/api/v1/billing/enrollment")
      return route.fulfill({
        json: {
          available: true,
          notice: policy.notice,
          noticeDigest: noticeDigest(policy),
          purchase: null,
        },
      });
    if (path === "/api/v1/billing/offer")
      return route.fulfill({
        json: { available: true, offer: offers[0], offers, extraOffers },
      });
    if (path === "/api/v1/events/context")
      return route.fulfill({ json: { generation: "initial" } });
    return route.fulfill({ json: {} });
  });
  await page.route("https://checkout.stripe.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Stripe</title><h1>Stripe Checkout fixture</h1>",
    }),
  );
}

async function noOverflow(page: Page, tag: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  assert.ok(overflow <= 1, `${tag}: no horizontal overflow (${overflow}px)`);
}
/**
 * The page's close is balanced: Try it free sits under Buy; from 768 px the
 * guarantee sits beside the price, with the education funds beneath it, and
 * both columns end on one line; the funds take at most two compact rows;
 * the footer is one row from 768 px.
 */
async function closeIsBalanced(
  page: Page,
  tag: string,
  width: number,
  funds: boolean,
) {
  // tsx names the helpers below with esbuild's __name, which the page lacks.
  await page.evaluate("globalThis.__name ??= (f) => f");
  const found = await page.evaluate(() => {
    const box = (selector: string) => {
      const r = document.querySelector(selector)?.getBoundingClientRect();
      return r
        ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
        : null;
    };
    const rows = (selector: string) =>
      new Set(
        [...document.querySelectorAll(selector)].map((node) => {
          const r = node.getBoundingClientRect();
          return Math.round(r.top + r.height / 2);
        }),
      ).size;
    return {
      price: box("[data-actions]"),
      buy: box("[data-buy]"),
      guarantee: box("[data-guarantee]"),
      free: box("[data-free-trial]"),
      funds: box("[data-education-funds]"),
      fundLinks: document.querySelectorAll("[data-education-funds] a").length,
      fundRows: rows("[data-education-funds] a"),
      footerSpread: (() => {
        const centres = [...document.querySelectorAll("footer a")].map(
          (node) => {
            const r = node.getBoundingClientRect();
            return r.top + r.height / 2;
          },
        );
        return Math.max(...centres) - Math.min(...centres);
      })(),
    };
  });
  const { price, buy, guarantee, free } = found;
  assert.ok(price && buy && guarantee && free, `${tag}: the close's parts`);
  assert.ok(
    free.top >= buy.bottom && free.bottom <= price.bottom + 1,
    `${tag}: Try it free under Buy: ${JSON.stringify(found)}`,
  );
  const right = funds ? found.funds : guarantee;
  assert.ok(right, `${tag}: the right column's foot`);
  if (width >= 768) {
    assert.ok(
      guarantee.left >= price.right && Math.abs(guarantee.top - price.top) <= 1,
      `${tag}: the guarantee beside the price: ${JSON.stringify(found)}`,
    );
    assert.ok(
      Math.abs(right.bottom - price.bottom) <= 2,
      `${tag}: both columns end on one line: ${JSON.stringify(found)}`,
    );
    assert.ok(
      found.footerSpread <= 1,
      `${tag}: the footer is one row, every link and icon on one centre line: ${found.footerSpread}px apart`,
    );
  } else
    assert.ok(
      guarantee.top >= price.bottom && right.top >= guarantee.top,
      `${tag}: price, guarantee, then the funds: ${JSON.stringify(found)}`,
    );
  if (funds) {
    assert.equal(found.fundLinks, 3, `${tag}: every program is offered`);
    assert.ok(found.fundRows <= 2, `${tag}: the funds take two rows at most`);
  }
}

/** Positions of everything a parent reads or presses, in page coordinates. */
async function layout(page: Page) {
  return page.evaluate(() =>
    [
      "h1",
      "[data-pitch] figure",
      "[data-buy] a, [data-buy] button",
      "[data-pitch] main section:nth-of-type(2)",
      "footer",
    ].map((selector) => {
      const box = document.querySelector(selector)?.getBoundingClientRect();
      return box
        ? [
            selector,
            Math.round(box.x),
            Math.round(box.y + scrollY),
            Math.round(box.width),
            Math.round(box.height),
          ].join(" ")
        : `${selector} missing`;
    }),
  );
}

/** The headline's lines as drawn, each character placed by its own box. */
function headlineLines(page: Page) {
  return page.locator("#pitch-title").evaluate((title) => {
    const lines: { top: number; words: string }[] = [];
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node as Text;
      for (let at = 0; at < text.data.length; at++) {
        const range = document.createRange();
        range.setStart(text, at);
        range.setEnd(text, at + 1);
        const box = range.getBoundingClientRect();
        if (!box.width && /\s/.test(text.data[at]!)) continue;
        const top = Math.round(box.top);
        const line = lines.find((entry) => Math.abs(entry.top - top) < 4);
        if (line) line.words += text.data[at];
        else lines.push({ top, words: text.data[at]! });
      }
    }
    return lines.map((line) => line.words.replace(/\s+/g, " ").trim());
  });
}

async function viewports(browser: Browser, engine: string) {
  for (const program of [null, "ar-efa"] as const)
    for (const colorScheme of ["light", "dark"] as const)
      for (const width of widths) {
        const tag = `${engine}-${program ?? "card"}-${width}-${colorScheme}`;
        const context = await browser.newContext({
          viewport: { width, height: width >= 768 ? 900 : 800 },
          colorScheme,
        });
        const page = await context.newPage();
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        const api: Api = {
          signedIn: false,
          intents: [],
          events: [],
          pricesFail: false,
        };
        await serve(page, api);
        const query = program
          ? `?program=${program}&utm_campaign=ar-efa-launch&utm_source=google&utm_medium=cpc`
          : "";
        if (engine === "chromium")
          await page.addInitScript(() => {
            (window as unknown as { shifts: number }).shifts = 0;
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries() as (PerformanceEntry & {
                value: number;
                hadRecentInput: boolean;
              })[])
                if (!entry.hadRecentInput)
                  (window as unknown as { shifts: number }).shifts +=
                    entry.value;
            }).observe({ type: "layout-shift", buffered: true });
          });
        await page.goto(`${origin}/${query}`);
        await page
          .getByRole("heading", {
            name: "AMP + effort = mastery.",
          })
          .waitFor();
        await page.evaluate(() => document.fonts.ready);
        const buy = program
          ? page
              .getByRole("link", { name: "Buy with Arkansas EFA funds" })
              .first()
          : page.getByRole("button", { name: "Buy AMP" }).first();
        await buy.waitFor();
        await page.getByRole("heading", { name: "Give it 30 days." }).waitFor();
        await page.getByText(/^\*Refunds go back the way you paid/).waitFor();
        assert.equal(
          await page.locator("[data-buy-terms]").first().innerText(),
          program
            ? `$599 for the year, paid from your EFA balance.\n${GUARANTEE_LINE}`
            : `$599 for the year.\n${GUARANTEE_LINE}`,
          `${tag}: the guarantee beside Buy`,
        );
        if (!program) {
          const additional = page.locator("[data-additional-child]").first();
          assert.equal(
            (await additional.innerText()).replaceAll("\u00a0", " "),
            "Each additional child: $399 a year",
            `${tag}: the additional-child price, from the server's offer`,
          );
          const box = await additional.boundingBox();
          assert.ok(
            box && box.x >= 0 && box.x + box.width <= width,
            `${tag}: the additional-child line fits`,
          );
        }
        // No guarantee word splits at a hyphen; every promise has its
        // asterisk and footnote; no body or fine-print line is one lone word.
        assert.deepEqual(
          await guaranteeProblems(page, "[data-pitch]"),
          [],
          `${tag}: guarantee copy`,
        );
        assert.deepEqual(
          await orphanLines(page, "[data-pitch] main"),
          [],
          `${tag}: no single-word last line`,
        );
        // The headline is one line in its column; never "=" at a line's start.
        assert.deepEqual(
          await headlineLines(page),
          ["AMP + effort = mastery."],
          `${tag}: the headline on one line`,
        );
        if (program)
          assert.equal(
            await page.locator("[data-funding-status]").innerText(),
            "✓ Fixture status label, as long as a real one",
            `${tag}: the configured status label`,
          );
        assert.deepEqual(
          await page.evaluate(
            () =>
              [...document.querySelectorAll("[data-pitch] *")]
                .filter(
                  (node) =>
                    node.childElementCount === 0 &&
                    /\$\d+\.00/.test(node.textContent ?? ""),
                )
                .map((node) => node.outerHTML)
                .join(" ") || null,
          ),
          null,
          `${tag}: whole dollars`,
        );
        await noOverflow(page, tag);
        assert.deepEqual(
          await firstScreen(page),
          { tryShown: true, buyShown: false, priceShown: false },
          `${tag}: Try it free on the first screen, no price or Buy`,
        );
        await closeIsBalanced(page, tag, width, !program);
        // Every control is a 44 px target; inline text links are exempt.
        const small = await page.evaluate(() =>
          [...document.querySelectorAll("[data-pitch] a, [data-pitch] button")]
            .filter(
              (node) =>
                !(node as HTMLElement).closest("p") &&
                getComputedStyle(node).display !== "none",
            )
            .map((node) => [node.textContent, node.getBoundingClientRect()])
            .filter(
              ([, box]) =>
                (box as DOMRect).height < 44 || (box as DOMRect).width < 44,
            )
            .map(([text]) => text),
        );
        assert.deepEqual(small, [], `${tag}: 44px targets`);
        // Labels never break mid-word: each line ends between words.
        const before = await layout(page);
        await page.screenshot({ path: `${shots}/${tag}.png`, fullPage: true });
        if (noMedia) {
          // No media: no player and no film section; the hero is unchanged.
          const page$ = await page.evaluate(() => ({
            videos: document.querySelectorAll("[data-pitch] video").length,
            film: !!document.getElementById("pitch-film"),
            hero: document
              .querySelector("[data-hero]")
              ?.getAttribute("data-hero"),
          }));
          assert.deepEqual(
            page$,
            { videos: 0, film: false, hero: "product" },
            `${tag}: no player without media`,
          );
          await page.waitForTimeout(500);
          assert.deepEqual(await layout(page), before, `${tag}: no shift`);
          assert.deepEqual(errors, [], `${tag}: no page errors`);
          await context.close();
          continue;
        }
        // Tap to play: the movie loads into the reserved box.
        await page.getByRole("button", { name: /^Play .*with sound$/ }).click();
        await page.waitForFunction(
          () => {
            const video = document.querySelector("video");
            return !!video && video.currentTime > 0.4 && !video.paused;
          },
          undefined,
          { timeout: 15_000 },
        );
        assert.deepEqual(
          await layout(page),
          before,
          `${tag}: nothing moves while the video loads and plays`,
        );
        assert.equal(
          await page.evaluate(() => document.querySelector("video")!.muted),
          false,
          `${tag}: plays with sound`,
        );
        assert.equal(
          await page.evaluate(
            () => document.querySelector("video")!.textTracks[0]?.mode,
          ),
          "showing",
          `${tag}: captions on`,
        );
        if (engine === "chromium")
          assert.equal(
            await page.evaluate(
              () => (window as unknown as { shifts: number }).shifts,
            ),
            0,
            `${tag}: cumulative layout shift`,
          );
        await noOverflow(page, `${tag} playing`);
        if (width === 390 || width === 1280)
          await page.screenshot({ path: `${shots}/${tag}-playing.png` });
        await page.evaluate(() => {
          const video = document.querySelector("video")!;
          video.currentTime = video.duration - 0.2;
        });
        await page.waitForFunction(
          () => document.querySelector("video")!.ended,
          undefined,
          {
            timeout: 10_000,
          },
        );
        // The first-party queue sends within two seconds.
        await page.waitForTimeout(2500);
        const names = api.events.map((event) => event.event);
        for (const name of ["landing_view", "pitch_view", "video_play"])
          assert.ok(names.includes(name), `${tag}: ${name} recorded`);
        const quartiles = api.events
          .filter((event) => event.event === "video_progress")
          .map((event) => event.props?.percent);
        assert.deepEqual(
          [...new Set(quartiles)].sort(),
          [100, 25, 50, 75],
          `${tag}: every quartile`,
        );
        assert.equal(quartiles.length, 4, `${tag}: quartiles deduplicated`);
        const view = api.events.find((event) => event.event === "pitch_view");
        assert.deepEqual(view?.props, program ? { program } : {});
        const screen = api.events.find(
          (event) => event.event === "page_engagement",
        );
        assert.equal(screen?.props?.screen, "pitch", `${tag}: pitch screen`);
        assert.deepEqual(errors, [], `${tag}: no page errors`);
        await context.close();
      }
}

/** What the first screen holds: Try it free, whole, and no price or Buy. */
async function firstScreen(page: Page) {
  // A string, so the bundler's helper names never reach the page.
  return page.evaluate(`(() => {
    const height = innerHeight;
    const above = (box) => box.height > 0 && box.top < height;
    const tryBox = document
      .querySelector("[data-first-action] button")
      ?.getBoundingClientRect();
    const priced = [...document.querySelectorAll("[data-pitch] main *")].filter(
      (node) => node.childElementCount === 0 && /\\$\\d/.test(node.textContent ?? ""),
    );
    return {
      tryShown:
        !!tryBox && tryBox.height > 0 && tryBox.top >= 0 && tryBox.bottom <= height,
      buyShown: [
        ...document.querySelectorAll("[data-buy] a, [data-buy] button"),
      ].some((node) => above(node.getBoundingClientRect())),
      priceShown: priced.some((node) => above(node.getBoundingClientRect())),
    };
  })()`) as Promise<{
    tryShown: boolean;
    buyShown: boolean;
    priceShown: boolean;
  }>;
}

/**
 * The first screen at every size, from a 320 x 568 phone and an in-app
 * browser's 390 x 664 to 2560 px: Try it free is whole on it, and the price
 * and Buy wait at the bottom. No horizontal overflow anywhere.
 */
async function fit(browser: Browser, engine: string) {
  const sizes = [
    [320, 568],
    [360, 640],
    [390, 664],
    [390, 844],
    [430, 932],
    [481, 800],
    [605, 685],
    [700, 900],
    [768, 1024],
    [959, 900],
    [960, 800],
    [1024, 768],
    [1280, 800],
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
  ] as const;
  for (const program of [null, "ar-efa"] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await serve(page, {
      signedIn: false,
      intents: [],
      events: [],
      pricesFail: false,
    });
    await page.goto(`${origin}/${program ? `?program=${program}` : ""}`);
    await page.locator("[data-buy]").waitFor();
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => {
        scrollTo(0, 0);
        return document.fonts.ready;
      });
      const tag = `${engine}-${program ?? "card"}-${width}x${height} fit`;
      await noOverflow(page, tag);
      assert.deepEqual(
        await firstScreen(page),
        { tryShown: true, buyShown: false, priceShown: false },
        `${tag}: Try it free on the first screen, no price or Buy`,
      );
      if (width === 320 || width === 390 || width === 1280) {
        // The resize's own repaint settles first.
        await page.waitForTimeout(400);
        await page.screenshot({
          path: `${shots}/${tag.replace(" ", "-")}.png`,
        });
      }
    }
    await context.close();
  }
}

/**
 * The first screen's showcase (features/pitch/Showcase.tsx), at a phone's
 * 360 x 640 and 1280 x 800, light and dark: it rotates by itself without
 * moving anything (layout and CLS unchanged across a fade), pauses while
 * pointed at or keyboard-focused, stops where the visitor chooses (a dot
 * or a swipe), and with reduced motion never starts by itself. Try it free
 * stays whole on the first screen throughout.
 */
async function showcase(browser: Browser, engine: string) {
  for (const colorScheme of ["light", "dark"] as const)
    for (const [width, height] of [
      [360, 640],
      [1280, 800],
    ] as const) {
      const tag = `${engine}-showcase-${width}x${height}-${colorScheme}`;
      const context = await browser.newContext({
        viewport: { width, height },
        colorScheme,
        reducedMotion: "no-preference",
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error" && /showcase/.test(message.text()))
          errors.push(message.text());
      });
      await serve(page, {
        signedIn: false,
        intents: [],
        events: [],
        pricesFail: false,
      });
      if (engine === "chromium")
        await page.addInitScript(() => {
          const w = window as unknown as { shifts: number; moved: string[] };
          w.shifts = 0;
          w.moved = [];
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as (PerformanceEntry & {
              value: number;
              sources: {
                node?: Node;
                previousRect: DOMRectReadOnly;
                currentRect: DOMRectReadOnly;
              }[];
            })[]) {
              w.shifts += entry.value;
              for (const source of entry.sources)
                w.moved.push(
                  `${(source.node as Element | undefined)?.outerHTML?.slice(0, 120) ?? source.node?.nodeName} ${JSON.stringify(source.previousRect)} -> ${JSON.stringify(source.currentRect)}`,
                );
            }
          }).observe({ type: "layout-shift", buffered: true });
        });
      await page.goto(`${origin}/`);
      const root = page.locator("[data-showcase]");
      await root.waitFor();
      await page.evaluate(() => document.fonts.ready);
      const stage = page.locator("[data-showcase] > div").first();
      const current = () =>
        page
          .locator("[data-showcase] [data-current]")
          .getAttribute("data-slide");
      const box = async () => JSON.stringify(await stage.boundingBox());
      assert.equal(await current(), "0", `${tag}: the first slide shows`);
      assert.ok(
        await page
          .locator('[data-slide="0"] img')
          .evaluate((img: HTMLImageElement) => img.complete),
        `${tag}: the first slide's picture is in place`,
      );
      const before = await layout(page);
      const stageBefore = await box();
      // Rotation: the next slide fades in with nothing on the page moving.
      await page.locator("[data-showcase][data-running]").waitFor();
      await page
        .locator('[data-slide="1"][data-current]')
        .waitFor({ timeout: 15_000 });
      await page.waitForTimeout(900);
      assert.deepEqual(await layout(page), before, `${tag}: nothing moves`);
      assert.equal(await box(), stageBefore, `${tag}: the box holds its size`);
      if (engine === "chromium") {
        const { shifts, moved } = await page.evaluate(() => {
          const w = window as unknown as { shifts: number; moved: string[] };
          return { shifts: w.shifts, moved: w.moved };
        });
        assert.equal(
          shifts,
          0,
          `${tag}: cumulative layout shift while the showcase advances: ${moved.join("; ")}`,
        );
      }
      await noOverflow(page, tag);
      assert.deepEqual(
        await firstScreen(page),
        { tryShown: true, buyShown: false, priceShown: false },
        `${tag}: Try it free on the first screen beside the showcase`,
      );
      if (width === 1280) {
        // Pointing at it holds the slide; leaving lets it go on.
        await stage.hover();
        await page
          .locator("[data-showcase]:not([data-running])")
          .waitFor({ timeout: 2000 });
        await page.mouse.move(2, 2);
        await page.locator("[data-showcase][data-running]").waitFor();
      }
      // Keyboard focus inside it holds the slide.
      await page.locator("[data-first-action] button").focus();
      // WebKit's Tab skips buttons unless Option is held (Safari's default).
      await page.keyboard.press(engine === "webkit" ? "Alt+Tab" : "Tab");
      assert.equal(
        await page.evaluate(() =>
          document.activeElement?.closest("[data-showcase]") ? true : false,
        ),
        true,
        `${tag}: Tab reaches the showcase's controls`,
      );
      await page
        .locator("[data-showcase]:not([data-running])")
        .waitFor({ timeout: 2000 });
      // A chosen slide stays: rotation stops until Play.
      await page
        .getByRole("button", { name: "Slope of a line", exact: true })
        .click();
      assert.equal(await current(), "3", `${tag}: the chosen slide shows`);
      await page.getByRole("button", { name: "Play slides" }).waitFor();
      // A sideways stroke on a touch screen moves one slide.
      for (const [type, x] of [
        ["pointerdown", 300],
        ["pointerup", 180],
      ] as const)
        await stage.dispatchEvent(type, {
          pointerType: "touch",
          isPrimary: true,
          bubbles: true,
          clientX: x,
          clientY: 300,
        });
      assert.equal(await current(), "4", `${tag}: a swipe moves on`);
      assert.deepEqual(await layout(page), before, `${tag}: still no shift`);
      {
        // The fade settles before the picture.
        await page.waitForTimeout(900);
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: `${shots}/${tag}.png` });
      }
      assert.deepEqual(errors, [], `${tag}: no page errors`);
      await context.close();
    }
  // Reduced motion: the first slide stays, paused, until the visitor acts.
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await serve(page, {
    signedIn: false,
    intents: [],
    events: [],
    pricesFail: false,
  });
  await page.goto(`${origin}/`);
  await page.locator("[data-showcase][data-warm]").waitFor();
  await page.waitForTimeout(8000);
  assert.equal(
    await page
      .locator("[data-showcase] [data-current]")
      .getAttribute("data-slide"),
    "0",
    `${engine} reduced motion: the showcase never moves by itself`,
  );
  await page.getByRole("button", { name: "Play slides" }).waitFor();
  assert.equal(
    await page
      .locator('[data-slide="1"]')
      .evaluate((node) => getComputedStyle(node).transitionDuration),
    "0s",
    `${engine} reduced motion: no fade`,
  );
  await context.close();
}

/** Each action lands on a screen that can succeed, and sign-up records the
 * same parent follow-up intent free practice always has. */
async function journeys(browser: Browser, engine: string) {
  const campaign =
    "utm_campaign=ar-efa-launch&utm_source=google&utm_medium=cpc";
  type Case = {
    name: string;
    url: string;
    act: (page: Page) => Promise<void>;
    signUpHeading: string;
    entry: string;
    landing: (page: Page, api: Api) => Promise<void>;
    /** Email sign-up confirms its address with this code first. */
    code?: string;
  };
  // A new account answers "What brings you to AMP?" first.
  const starter = async (page: Page) => {
    await page.waitForURL((url) => url.pathname === "/start");
    await page
      .getByRole("heading", { name: "What brings you to AMP?" })
      .waitFor();
  };
  const cases: Case[] = [
    {
      name: "card",
      url: "/",
      act: async (page) => {
        await page.getByRole("radio", { name: /Monthly/ }).click();
        await page.getByRole("button", { name: "Buy AMP" }).first().click();
      },
      signUpHeading: "Create your account to buy",
      entry: "pitch-buy",
      // Production's email sign-up: the code, then straight on to the plan.
      code: "135790",
      // The plan waits for the learner it is for: the parent's one child,
      // then that child's plan with the pitch's plan chosen, then Stripe.
      landing: async (page, api) => {
        await starter(page);
        await page.getByRole("link", { name: /^I’m a parent/ }).click();
        // Guided family setup (#2157) names each row and saves with Next.
        await page.waitForURL((url) => url.pathname === "/start/parent");
        await page.getByRole("heading", { name: "Add your kids" }).waitFor();
        // Next is always in view without scrolling, on a small phone and a
        // short laptop screen (finding #10), and covers no field once the
        // step is scrolled to its end.
        for (const [width, height] of [
          [360, 640],
          [1280, 720],
          [390, 844],
        ] as const) {
          await page.setViewportSize({ width, height });
          await page.evaluate(() => scrollTo(0, 0));
          const next = await page
            .getByRole("button", { name: "Next", exact: true })
            .boundingBox();
          assert.ok(
            next && next.y >= 0 && next.y + next.height <= height,
            `setup ${width}x${height}: Next in view (${JSON.stringify(next)})`,
          );
          await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
          const [foot, field] = await Promise.all([
            page
              .getByRole("button", { name: "Next", exact: true })
              .boundingBox(),
            page
              .getByRole("button", { name: "Add another child" })
              .boundingBox(),
          ]);
          assert.ok(
            foot && field && field.y + field.height <= foot.y,
            `setup ${width}x${height}: scrolled to the end, Next covers nothing`,
          );
          if (width === 360)
            await page.screenshot({ path: `${shots}/setup-next-360x640.png` });
        }
        await page
          .getByRole("button", { name: "Birth year, Child 1", exact: true })
          .click();
        const years = page.getByRole("listbox", { name: "Birth year, Child 1" });
        await years.getByRole("option", { name: "2016", exact: true }).click();
        await years.waitFor({ state: "hidden" });
        // Saved: the row names the child as `/me` does once it refreshes.
        await page
          .getByRole("button", { name: /^Birth year, (Child 1|Fox): 2016$/ })
          .waitFor();
        await page.getByRole("button", { name: "Next", exact: true }).click();
        // The child's plan opens at once, with the pitch's plan chosen.
        await page.waitForURL(
          (url) => url.pathname === `/account/pay/${childId}` && !url.search,
        );
        await page.getByRole("heading", { name: "Choose your plan" }).waitFor();
        assert.equal(
          await page
            .getByRole("radio", { name: /Monthly/ })
            .getAttribute("aria-checked"),
          "true",
          "the plan chosen on the pitch is selected",
        );
        await noOverflow(page, "the plan after sign-up");
        await page.screenshot({ path: `${shots}/journey-continue.png` });
        await page.getByRole("button", { name: "Continue to payment" }).click();
        await page
          .getByRole("heading", { name: "Stripe Checkout fixture" })
          .waitFor();
        assert.deepEqual(api.checkouts, ["month"], "one monthly checkout");
      },
    },
    {
      name: "card-instead",
      url: `/?program=ar-efa&${campaign}`,
      act: (page) =>
        page.getByRole("button", { name: "Pay by card instead" }).click(),
      signUpHeading: "Create your account to buy",
      entry: "pitch-buy",
      landing: starter,
    },
    {
      name: "try",
      url: `/?program=ar-efa&${campaign}`,
      act: (page) =>
        page.getByRole("button", { name: "Try it free" }).first().click(),
      signUpHeading: "Try AMP free",
      entry: "pitch-try",
      landing: starter,
    },
  ];
  for (const item of cases) {
    const tag = `${engine}-journey-${item.name}`;
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const api: Api = {
      signedIn: false,
      intents: [],
      events: [],
      pricesFail: false,
      ...(item.code ? { emailCode: item.code } : {}),
    };
    await serve(page, api);
    await page.goto(`${origin}${item.url}`);
    await item.act(page);
    await page.getByRole("heading", { name: item.signUpHeading }).waitFor();
    // Sign-up's own address: why, the program and the campaign are the
    // tab's, never a query string.
    assert.equal(new URL(page.url()).pathname, "/sign-up", tag);
    assert.equal(new URL(page.url()).search, "", `${tag}: no query`);
    await noOverflow(page, `${tag} sign-up`);
    await page.screenshot({ path: `${shots}/${tag}-sign-up.png` });
    await page.getByLabel("Email").fill("parent@example.test");
    await page
      .getByLabel("Password", { exact: true })
      .fill("correct horse battery");
    await page.getByRole("button", { name: "Create account" }).click();
    if (item.code) {
      const form = page.getByRole("form", { name: "Confirm your email" });
      await form.getByLabel("Code").fill(item.code);
      await form.getByRole("button", { name: "Continue" }).click();
    }
    await item.landing(page, api);
    assert.equal(api.intents.length, 1, `${tag}: one signup intent`);
    assert.equal(api.intents[0]!.entry, item.entry);
    assert.equal(api.intents[0]!.notice, signupNotice);
    assert.equal(api.intents[0]!.newsletter, true);
    if (item.url.includes("program")) {
      assert.equal(api.intents[0]!.program, "ar-efa");
      assert.deepEqual(
        api.intents[0]!.campaign,
        { campaign: "ar-efa-launch", source: "google", medium: "cpc" },
        `${tag}: campaign kept`,
      );
    }
    await noOverflow(page, tag);
    await page.screenshot({ path: `${shots}/${tag}.png` });
    await context.close();
  }

  // Sign-up never waits on its intent: a refused intent (403, as Meta's
  // crawlers get) and the account is still made, then the intent is
  // recorded once signed in. Email sign-up confirms its address with a code
  // typed on the same screen.
  for (const variant of ["intent-refused", "email-code"] as const) {
    const tag = `${engine}-journey-${variant}`;
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const api: Api = {
      signedIn: false,
      intents: [],
      events: [],
      pricesFail: false,
      intentFails: variant === "intent-refused",
      ...(variant === "email-code" ? { emailCode: "246810" } : {}),
    };
    await serve(page, api);
    await page.goto(`${origin}/`);
    await page.getByRole("button", { name: "Try it free" }).first().click();
    await page.getByRole("heading", { name: "Try AMP free" }).waitFor();
    assert.equal(new URL(page.url()).search, "", `${tag}: no query`);
    await page.getByLabel("Email").fill("parent@example.test");
    await page
      .getByLabel("Password", { exact: true })
      .fill("correct horse battery");
    await page.getByRole("button", { name: "Create account" }).click();
    if (variant === "email-code") {
      const form = page.getByRole("form", { name: "Confirm your email" });
      await form.waitFor();
      await form.getByText("parent@example.test").waitFor();
      assert.equal(new URL(page.url()).pathname, "/sign-up", tag);
      await noOverflow(page, `${tag} code`);
      await page.screenshot({ path: `${shots}/${tag}-code.png` });
      // A wrong code says so in place; the right one signs in.
      await form.getByLabel("Code").fill("111111");
      await form.getByRole("button", { name: "Continue" }).click();
      // Said once, at the field (its own line, read as its description),
      // never also as a toast: the one error pattern.
      await page.getByText("That code doesn’t match").waitFor();
      assert.equal(
        await page.getByText("That code doesn’t match").count(),
        1,
        `${tag}: the wrong code is said once`,
      );
      assert.equal(
        await page.locator("[data-app-toast]").count(),
        0,
        `${tag}: no toast for a field's error`,
      );
      const code = form.getByLabel("Code");
      assert.equal(await code.getAttribute("aria-invalid"), "true", tag);
      const described = (await code.getAttribute("aria-describedby")) ?? "";
      assert.match(
        (
          await page
            .locator(
              described
                .split(" ")
                .map((id) => `[id="${id}"]`)
                .join(", "),
            )
            .allTextContents()
        ).join(" "),
        /That code doesn’t match/,
        `${tag}: the message describes the field`,
      );
      assert.equal(api.signedIn, false, `${tag}: no session on a wrong code`);
      await form.getByLabel("Code").fill("246 810");
      await form.getByRole("button", { name: "Continue" }).click();
    }
    await page.waitForURL((url) => url.pathname === "/start");
    await page
      .getByRole("heading", { name: "What brings you to AMP?" })
      .waitFor();
    assert.equal(api.signedIn, true, `${tag}: signed in`);
    if (variant === "intent-refused") {
      assert.equal(api.intents.length, 2, `${tag}: refused, then recorded`);
      assert.equal(api.intents[1]!.late, true, `${tag}: marked late`);
      assert.equal(api.intents[1]!.entry, "pitch-try");
      assert.equal(api.completes, 1, `${tag}: attached to the account`);
    } else assert.equal(api.intents.length, 1, `${tag}: one intent`);
    await context.close();
  }

  // Sign-in's methods failed to load: a working screen with a retry.
  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const api: Api = {
      signedIn: false,
      intents: [],
      events: [],
      pricesFail: false,
      configFails: true,
    };
    await serve(page, api);
    await page.goto(`${origin}/sign-up`);
    await page.getByRole("heading", { name: "Sign-in didn’t load" }).waitFor();
    await noOverflow(page, `${engine} sign-in config retry`);
    await page.screenshot({ path: `${shots}/${engine}-config-retry.png` });
    api.configFails = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByLabel("Email").waitFor();
    await context.close();
  }

  // An older sign-up link (`?entry=pitch-try&return=free-practice`): one
  // hop to the clean address, the tab knowing why it signs up.
  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await serve(page, {
      signedIn: false,
      intents: [],
      events: [],
      pricesFail: false,
    });
    await page.goto(`${origin}/sign-up?entry=pitch-try&return=free-practice`);
    await page.getByRole("heading", { name: "Try AMP free" }).waitFor();
    assert.equal(new URL(page.url()).search, "", "older link cleaned");
    await context.close();
  }

  // Funded Buy: the no-account invoice for that program, campaign kept.
  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const api: Api = {
      signedIn: false,
      intents: [],
      events: [],
      pricesFail: false,
    };
    await serve(page, api);
    await page.goto(`${origin}/?program=ar-efa&${campaign}`);
    await page
      .getByRole("link", { name: "Buy with Arkansas EFA funds" })
      .first()
      .click();
    // The invoice's own address: the campaign is the tab's arrival.
    await page.waitForURL(
      (url) => url.pathname === "/invoice/arkansas-efa" && !url.search,
    );
    await page
      .getByLabel("Email for the AMP account (parent, or the student if 18+)")
      .waitFor();
    await page.getByRole("button", { name: "Create invoice PDF" }).waitFor();
    // The point of sale states the program's refund terms.
    await page.getByText("Fixture refund terms.").waitFor();
    await page.screenshot({ path: `${shots}/${engine}-journey-funded.png` });
    // Back returns to the same pitch.
    await page.goBack();
    await page
      .getByRole("link", { name: "Buy with Arkansas EFA funds" })
      .first()
      .waitFor();
    await context.close();
  }

  // A failed price shows in place, with a retry, and never a dead Buy.
  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const api: Api = {
      signedIn: false,
      intents: [],
      events: [],
      pricesFail: true,
    };
    await serve(page, api);
    await page.goto(`${origin}/`);
    await page
      .getByRole("alert")
      .filter({ hasText: "Prices didn’t load" })
      .waitFor();
    assert.equal(
      await page.getByRole("button", { name: "Buy AMP" }).count(),
      0,
    );
    await page.getByRole("button", { name: "Try it free" }).first().waitFor();
    api.pricesFail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByRole("button", { name: "Buy AMP" }).first().waitFor();
    await noOverflow(page, `${engine} price retry`);
    await context.close();
  }
}

/** Sign-up as Try it free opens it, for review: 320/390/768/1280 px, light
 * and dark, and an Instagram webview on an iPhone (390 x 664), where Google
 * hands off to Safari and email is the form below it. */
async function signUpShots(browser: Browser, engine: string) {
  const instagram =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 356.0.0.21.107 (iPhone15,3; iOS 18_1; en_US; en; scale=3.00; 1290x2796; 646512530)";
  const views = [
    ...[320, 390, 768, 1280].flatMap((width) =>
      (["light", "dark"] as const).map((colorScheme) => ({
        tag: `${width}-${colorScheme}`,
        options: {
          viewport: { width, height: width >= 768 ? 900 : 844 },
          colorScheme,
        },
      })),
    ),
    {
      tag: "instagram-ios-390x664",
      options: {
        viewport: { width: 390, height: 664 },
        userAgent: instagram,
        colorScheme: "light" as const,
      },
    },
  ];
  for (const { tag, options } of views) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await serve(page, {
      signedIn: false,
      intents: [],
      events: [],
      pricesFail: false,
      providers: ["google", "apple", "microsoft"],
    });
    await page.goto(`${origin}/`);
    await page.getByRole("button", { name: "Try it free" }).first().click();
    await page.getByRole("heading", { name: "Try AMP free" }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    await noOverflow(page, `${engine} sign-up ${tag}`);
    await page.screenshot({ path: `${shots}/${engine}-sign-up-${tag}.png` });
    await context.close();
  }
}

try {
  for (const engine of engines) {
    const browser = await (
      engine === "webkit" ? webkit : secureChromium(rawChromium)
    ).launch();
    try {
      await viewports(browser, engine);
      if (!noMedia) {
        await fit(browser, engine);
        await showcase(browser, engine);
        await journeys(browser, engine);
        await signUpShots(browser, engine);
      }
    } catch (error) {
      for (const context of browser.contexts())
        for (const page of context.pages())
          await page.screenshot({
            path: `${shots}/${engine}-failure.png`,
            fullPage: true,
          });
      throw error;
    } finally {
      await browser.close();
    }
    console.log(
      noMedia
        ? `PASS ${engine}: pitch without media at ${widths.join("/")} px, light and dark: Try on the first screen, no player, no shift`
        : `PASS ${engine}: pitch at ${widths.join("/")} px, light and dark, card and funded; Try on the first screen at every size, price and Buy at the bottom; the showcase advances with no shift (CLS 0), pauses on hover and focus, stops where chosen or swiped, never starts under reduced motion; video plays in place; every action reaches a working screen`,
    );
  }
} finally {
  await vite.close();
}
