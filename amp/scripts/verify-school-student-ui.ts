import { fieldButton } from "./ui-controls";
import { practiceStateFixture } from "./lib/practice-state-fixture";
import { readLearner } from "./lib/learner-seed";
import { secureChromium } from "../browser-security.mjs";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium as rawChromium, webkit, type Page } from "playwright";
const chromium = secureChromium(rawChromium);
import { createServer } from "vite";
import { retentionNotice } from "../src/family/contracts";

/** A school student in the real app with its real auth module, against a mocked
 * API: no parent chrome, nothing to buy, no analytics, and a bad token lands on
 * /join. Student sign-in itself is in verify-school-sign-in-ui.ts. */
const port = Number(process.env.AMP_WEB_PORT ?? 4393),
  origin = `http://127.0.0.1:${port}`;
const vite = await createServer({
  cacheDir:
    process.env.AMP_VITE_CACHE_DIR ?? "node_modules/.vite-school-student",
  server: { hmr: false, host: "127.0.0.1", port, strictPort: true },
});
const shots = process.env.AMP_UI_ARTIFACTS ?? "artifacts/school-student";
await mkdir(shots, { recursive: true });

const learnerId = "6f0a1c7e-1111-4222-8333-444455556666";
const session = {
  accountId: "school:0b6e5c2a-7777-4888-9999-000011112222",
  token: `st_${"a".repeat(43)}`,
};
type State = {
  name?: string;
  seated: boolean;
  birthYear: number | null;
  levels: "hidden" | "choice" | "shown";
  valid: boolean;
  /** `/me` still says seated, as just before a seat ends mid-session. */
  batchRefused: boolean;
};
function me(state: State) {
  return {
    signedIn: true,
    account: {
      id: session.accountId,
      email: null,
      emailVerified: true,
      confirmationRequired: false,
      kind: "student",
    },
    consent: { status: "active", method: null },
    learners: [
      {
        id: learnerId,
        name: state.name ?? "Fixture Student",
        birthYear: state.birthYear,
        entitlement: {
          active: state.seated,
          plan: state.seated ? "pilot" : null,
          endsAt: state.seated ? "2099-01-01T00:00:00Z" : null,
        },
      },
    ],
    family: {
      consent: {
        status: "active",
        policyVersion: null,
        recordedAt: null,
        withdrawnAt: null,
      },
      learners: [
        {
          id: learnerId,
          name: state.name ?? "Fixture Student",
          birthYear: state.birthYear,
          deletedAt: null,
          access: [],
          stripeLinked: false,
          canPractice: state.seated,
        },
      ],
      retained: retentionNotice,
    },
    next: "practice",
    school: {
      orgName: "Fixture Academy",
      className: "Period 1",
      levels: state.levels,
    },
  };
}
const estimate = { level: 4, sd: 1, answered: 12, independent: 12 };
const frontier = {
  expected: 4,
  overall: estimate,
  strands: { arithmetic: estimate },
};
function fresh(overrides: Partial<State> = {}): State {
  return {
    seated: true,
    birthYear: 2016,
    levels: "hidden",
    valid: true,
    batchRefused: false,
    ...overrides,
  };
}

await vite.listen();
const browser = await (
  process.argv.includes("--webkit") ? webkit : chromium
).launch();
async function open(
  state: State,
  options: {
    width?: number;
    dark?: boolean;
    guest?: boolean;
    path?: string;
    /** Milliseconds before the sign-in screens' code arrives. */
    slowJoin?: number;
  } = {},
) {
  const context = await browser.newContext({
    viewport: { width: options.width ?? 390, height: 844 },
    colorScheme: options.dark ? "dark" : "light",
  });
  const requests: string[] = [];
  await context.route(
    /googletagmanager\.com|google-analytics\.com/,
    (route) => {
      requests.push(route.request().url());
      return route.abort();
    },
  );
  await context.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    requests.push(path);
    const auth = route.request().headers().authorization;
    if (path === "/api/v1/auth-config")
      return route.fulfill({
        json: { mode: "accounts", passwords: true, providers: [] },
      });
    if (path === "/api/v1/me") {
      assert.equal(auth, `Bearer ${session.token}`);
      return state.valid
        ? route.fulfill({ json: me(state) })
        : route.fulfill({ status: 401, json: { error: "sign_in_required" } });
    }
    if (/^\/api\/v1\/catalog(?:\/map)?$/.test(path))
      return route.fulfill({
        json: { skills: [], templates: [], lessons: [], mode: "hosted" },
      });
    if (path.endsWith("/books")) return route.fulfill({ json: { books: [] } });
    if (path.endsWith("/frontier")) return route.fulfill({ json: frontier });
    if (path.endsWith("/progress"))
      return route.fulfill({
        json: { asOf: "2026-01-01T00:00:00.000Z", skills: [] },
      });
    if (path.endsWith("/practice-state"))
      return route.fulfill({ json: practiceStateFixture() });
    if (path.endsWith("/batches")) {
      if (state.batchRefused) state.seated = false;
      return route.fulfill({
        status: 403,
        json: { error: "An active student license is required" },
      });
    }
    // A parent's session check is legitimate once the student has signed
    // out (or their sign-in is forgotten): this device has no account.
    if (path === "/api/auth/get-session") return route.fulfill({ json: null });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  // Once per tab, so signing out can clear it.
  if (!options.guest)
    await context.addInitScript((saved) => {
      if (sessionStorage.getItem("fixture-seeded")) return;
      sessionStorage.setItem("fixture-seeded", "1");
      sessionStorage.setItem("amp.student", saved);
    }, JSON.stringify(session));
  if (options.slowJoin)
    await context.route(
      /\/src\/web\/features\/school\/join\//,
      async (route) => {
        await new Promise((done) => setTimeout(done, options.slowJoin));
        await route.continue();
      },
    );
  const page = await context.newPage();
  await page.goto(`${origin}${options.path ?? "/"}`);
  return { page, requests, close: () => context.close() };
}
const askTeacher = (page: Page) =>
  page.getByRole("heading", { name: "Ask your teacher about your seat." });
/** A student's home is their own record, the Overview. ("/" is the
 * launcher, reached only by typing the bare address: features/home.) */
const studentHome = async (page: Page) => {
  await page
    .getByRole("heading", { name: "Where you are", exact: true })
    .waitFor();
  await page.getByText(/^12 problems answered/).waitFor();
};
const drawer = async (page: Page) =>
  page.getByRole("button", { name: "Open AMP menu" }).click();
async function noOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  assert.ok(overflow <= 0, `${label}: ${overflow}px horizontal overflow`);
}
function noParentCalls(requests: string[]) {
  for (const refused of [
    /\/api\/v1\/family/,
    /\/api\/v1\/events/,
    /\/api\/v1\/session/,
    /\/api\/auth\//,
    /googletagmanager\.com|google-analytics\.com/,
  ])
    assert.equal(
      requests.filter((request) => refused.test(request)).join(),
      "",
      `A student device must not call ${refused}`,
    );
}

async function verifyLessonGuide() {
  if (process.env.VITE_AMP_LESSON_GUIDE !== "1") {
    const { page, close } = await open(fresh(), {
      guest: true,
      path: "/schools/lesson-practice/5-3-3",
    });
    try {
      await page.waitForFunction(() => "ampRouteTable" in window);
      assert.equal(
        await page.evaluate(() =>
          (window as unknown as { ampRouteTable: () => { path: string }[] })
            .ampRouteTable()
            .some((r) => r.path.startsWith("/schools/lesson-practice")),
        ),
        false,
      );
      assert.equal(await page.locator("[data-share-url]").count(), 0);
    } finally {
      await close();
    }
    return;
  }
  // A teacher can prepare a lesson before creating an account.
  for (const width of [320, 390, 768, 1280])
    for (const dark of [false, true]) {
      const { page, requests, close } = await open(fresh(), {
        guest: true,
        width,
        dark,
        path: "/schools/lesson-practice",
      });
      try {
        const link = page.locator("[data-share-url]");
        await link.waitFor({ timeout: 12000 }).catch(async (error) => {
          console.log(
            page.url(),
            (await page.locator("body").innerText()).slice(0, 420),
          );
          throw error;
        });
        assert.equal(
          await link.getAttribute("data-share-url"),
          origin + "/schools/lesson-practice/5-3-3",
        );
        const explore = page.getByRole("link", { name: "Explore the skill" });
        assert.equal(
          await explore.getAttribute("href"),
          "/pathways/fraction-addition",
        );
        await page.evaluate(() => document.fonts.ready);
        const frame = () =>
          page
            .getByRole("button", { name: "Grade", exact: true })
            .evaluate((el) => {
              const r = el.getBoundingClientRect();
              return { top: r.top + scrollY, width: r.width, height: r.height };
            });
        const start = await frame();
        assert.ok(start.width >= 44 && start.height >= 44);
        await noOverflow(page, "Practice guide, grade 5");
        await page.screenshot({
          animations: "disabled",
          path: `${shots}/guide-${width}-${dark ? "dark" : "light"}.png`,
          fullPage: true,
        });
        await page.getByText("Check the reasoning").click();
        await page.getByText(/Twelfths fit both lengths/).waitFor();
        for (const [name, value] of [
          ["Grade", "4"],
          ["Module", "5"],
          ["Lesson", "3"],
        ]) {
          await fieldButton(page, name).click();
          await page
            .getByRole("listbox", { name, exact: true })
            .getByRole("option", { name: value, exact: true })
            .click();
          await page
            .getByRole("listbox", { name, exact: true })
            .waitFor({ state: "hidden" });
        }
        await page
          .getByRole("heading", { name: "Unit fraction copies" })
          .waitFor();
        assert.equal(
          new URL(page.url()).pathname,
          "/schools/lesson-practice/4-5-3",
        );
        assert.equal(await link.getAttribute("data-share-url"), page.url());
        assert.deepEqual(await frame(), start);
        assert.equal(await page.locator("details[open]").count(), 0);
        await noOverflow(page, "Practice guide, grade 4");
        assert.ok(!requests.includes("/api/v1/me"));
        if (width === 390 && !dark) {
          await page.goBack();
          await page.waitForURL("**/schools/lesson-practice/4-5-1");
          await page.goForward();
          await page.reload();
          await page
            .getByRole("heading", { name: "Unit fraction copies" })
            .waitFor();
          const download = page.waitForEvent("download");
          await page
            .getByRole("link", { name: "Download both grades (CSV)" })
            .click();
          const csv = await readFile(await (await download).path(), "utf8");
          assert.equal(csv.split("\r\n").length, 303);
          assert.ok(csv.includes(origin + "/schools/lesson-practice/4-5-3"));
        }
      } finally {
        await close();
      }
    }
  // A shared guide link holds a lesson, never a student identifier. The
  // receiving student's own session gives Practice its address.
  for (const seated of [true, false]) {
    const { page, requests, close } = await open(fresh({ seated }), {
      path: "/schools/lesson-practice/5-3-3",
    });
    try {
      await page.getByRole("heading", { name: "Add fractions" }).waitFor();
      assert.ok(requests.includes("/api/v1/me"));
      assert.equal(await page.locator("[data-share-url]").count(), 0);
      const practice = page.getByRole("link", {
        name: "Practice",
        exact: true,
      });
      if (seated) {
        await practice.waitFor();
        assert.equal(
          await page
            .getByRole("link", { name: /Rename with smaller pieces/ })
            .getAttribute("href"),
          `/practice/${learnerId}/types/equivalent-numerator`,
        );
        await page.screenshot({
          animations: "disabled",
          path: `${shots}/guide-student.png`,
          fullPage: true,
        });
        assert.equal(
          await practice.getAttribute("href"),
          `/practice/${learnerId}/types/add-fractions`,
        );
      } else {
        assert.equal(await practice.count(), 0);
      }
      noParentCalls(requests);
    } finally {
      await close();
    }
  }
}

async function verifyStudentScreens() {
  for (const width of [320, 390, 768, 1280])
    for (const dark of [false, true]) {
      const name = "Alexandria Cedar-River Learning";
      const { page, close } = await open(fresh({ name }), {
        width,
        dark,
        path: "/overview",
      });
      try {
        await studentHome(page);
        await drawer(page);
        const label = page
          .locator('[aria-label="Who is practicing"] strong')
          .filter({ hasText: name });
        await label.waitFor();
        assert.equal(
          await label.evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const box = el.getBoundingClientRect();
            return [...range.getClientRects()].every(
              (r) =>
                r.left >= box.left - 1 &&
                r.right <= box.right + 1 &&
                r.bottom <= box.bottom + 1,
            );
          }),
          true,
          `${width}: the student's full name must be visible`,
        );
        await page.waitForTimeout(350);
        await page.screenshot({
          path: `${shots}/long-name-${width}-${dark ? "dark" : "light"}.png`,
        });
      } finally {
        await close();
      }
    }
  // The primary action must receive the tap. A floating sign-out button once
  // covered it while still passing element-box and horizontal-overflow checks.
  // A student's Practice is the drawer's first destination, with Sign out
  // pinned at its foot.
  for (const width of [320, 390, 768, 1280])
    for (const dark of [false, true]) {
      const { page, close } = await open(fresh(), {
        width,
        dark,
        path: "/overview",
      });
      try {
        await studentHome(page);
        await drawer(page);
        // Measured once the drawer has finished sliding in.
        await page
          .getByRole("dialog")
          .evaluate((sheet) =>
            Promise.all(
              sheet.getAnimations({ subtree: true }).map((a) => a.finished),
            ),
          );
        const practice = page.getByRole("dialog").getByRole("link", {
          name: "Practice",
          exact: true,
        });
        await practice.waitFor();
        assert.equal(
          await practice.evaluate((link) => {
            const box = link.getBoundingClientRect();
            const target = document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2,
            );
            return !!target && link.contains(target);
          }),
          true,
          `${width}/${dark ? "dark" : "light"}: Practice must receive the tap`,
        );
        await page.waitForTimeout(350);
        await page.screenshot({
          path: `${shots}/practice-target-${width}-${dark ? "dark" : "light"}.png`,
        });
        await practice.click();
        // The student's practice, at their own address.
        await page.waitForURL((url) =>
          /^\/practice\/[^/]+$/.test(url.pathname),
        );
        assert.ok(
          await page.evaluate(() => sessionStorage.getItem("amp.student")),
          "Practice must preserve the student session",
        );
      } finally {
        await close();
      }
    }
  for (const width of [320, 390, 768, 1280])
    for (const dark of [false, true]) {
      const label = `${width}-${dark ? "dark" : "light"}`;
      const { page, requests, close } = await open(fresh({ seated: false }), {
        width,
        dark,
      });
      await askTeacher(page)
        .waitFor()
        .catch(async (error) => {
          console.error(
            `No seat message at ${page.url()}:`,
            (await page.locator("body").innerText()).slice(0, 400),
          );
          throw error;
        });
      assert.equal(new URL(page.url()).pathname, "/");
      assert.equal(await page.getByText("Choose a plan").count(), 0);
      await noOverflow(page, `seat card ${label}`);
      await page.screenshot({ path: `${shots}/seat-${label}.png` });
      // The screen's own reads come first, its look's among them: a
      // student's screens wear their look (features/practice/LookHost.tsx),
      // read once its code is in. The drawer then reuses them.
      const look = `/api/v1/learners/${learnerId}/practice-state`;
      if (!requests.includes(look))
        await page.waitForResponse(
          (response) => new URL(response.url()).pathname === look,
        );
      const reads = requests.length;
      await drawer(page);
      const menu = page.getByRole("navigation", { name: "AMP navigation" });
      await menu.waitFor();
      assert.equal(await menu.getByText("Account & access").count(), 0);
      assert.equal(await menu.getByText("See plans").count(), 0);
      assert.equal(await page.getByText("Show grade numbers").count(), 0);
      await page.getByText("Fixture Academy").waitFor();
      await page.getByText("Period 1").waitFor();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: /^Sign out/ })
        .waitFor();
      await noOverflow(page, `menu ${label}`);
      const sheet = page.getByRole("dialog", {
        name: "Adaptive Math Pathways",
      });
      await page.waitForTimeout(250);
      const content = await sheet.innerText();
      const bounds = await sheet.boundingBox();
      await page.waitForTimeout(500);
      assert.equal(
        await sheet.innerText(),
        content,
        "student drawer text stays settled",
      );
      assert.deepEqual(
        await sheet.boundingBox(),
        bounds,
        "student drawer keeps its geometry",
      );
      // The drawer reuses the screen's data: it asks for nothing of its own
      // but the learner's look, read fresh for each opening so its Look rows
      // never paint and vanish (practice/look-known.ts). Opening it is the
      // intent to go, so its items' screens load ahead
      // (navigation/DrawerContents.tsx): Progress's level (router's
      // appScreen loader) and, for Practice, whether a session runs, which
      // places the raised hand (live/RaiseHandSlot.tsx `preloadStudentHand`);
      // nothing else.
      const ahead = new Set([
        look,
        `/api/v1/learners/${learnerId}/frontier`,
        "/api/v1/school/student/live",
      ]);
      const opened = requests.slice(reads);
      assert.deepEqual(
        opened.filter((path) => !ahead.has(path)),
        [],
        "student drawer reuses the screen's data",
      );
      for (const path of ahead)
        assert.ok(
          opened.filter((read) => read === path).length <= 1,
          `the drawer reads ${path} once, not again`,
        );
      await page.screenshot({ path: `${shots}/menu-${label}.png` });
      noParentCalls(requests);
      await close();
    }

  {
    // No seat: practice never asks, and never offers a purchase.
    const { page, requests, close } = await open(fresh({ seated: false }), {
      path: "/practice",
    });
    await askTeacher(page).waitFor();
    // Practice is at the learner's own address.
    assert.equal(new URL(page.url()).pathname, `/practice/${learnerId}`);
    assert.equal(requests.filter((r) => r.endsWith("/batches")).length, 0);
    await close();
  }
  {
    // A seat that ends mid-session asks the teacher rather than opening Buy.
    const { page, requests, close } = await open(
      fresh({ batchRefused: true }),
      { path: "/practice" },
    );
    await askTeacher(page).waitFor();
    // Practice is at the learner's own address.
    assert.equal(new URL(page.url()).pathname, `/practice/${learnerId}`);
    assert.equal(requests.filter((r) => r.endsWith("/batches")).length, 1);
    await close();
  }
  {
    // A seated student's home: their school or grown-up decides grade levels.
    const { page, close } = await open(fresh({ levels: "hidden" }), {
      path: "/overview",
    });
    await studentHome(page);
    assert.equal(await page.getByText("Change birth year").count(), 0);
    assert.equal(await page.getByText("Show grade numbers").count(), 0);
    await drawer(page);
    await page.getByRole("link", { name: "Progress", exact: true }).click();
    await page.waitForURL(`${origin}/overview`);
    assert.equal(await page.getByTestId("level-readout").count(), 0);
    await close();
  }
  {
    const { page, close } = await open(fresh({ levels: "shown" }), {
      path: "/overview",
    });
    await studentHome(page);
    assert.equal(await page.getByText("Show grade numbers").count(), 0);
    await drawer(page);
    await page.getByRole("link", { name: "Progress", exact: true }).click();
    await page.waitForURL(`${origin}/overview`);
    await page.getByTestId("level-readout").waitFor();
    await close();
  }
  {
    // An older "choice" had a device toggle behind it; with none, it shows.
    const { page, close } = await open(fresh({ levels: "choice" }), {
      path: "/overview",
    });
    await studentHome(page);
    assert.equal(await page.getByLabel(/grade numbers/i).count(), 0);
    await drawer(page);
    await page.getByRole("link", { name: "Progress", exact: true }).click();
    await page.waitForURL(`${origin}/overview`);
    await page.getByTestId("level-readout").waitFor();
    await close();
  }
  {
    // A student with no grade on file still reaches practice; no prompt opens.
    const { page, close } = await open(fresh({ birthYear: null }), {
      path: "/overview",
    });
    await studentHome(page);
    assert.equal(await page.getByLabel(/birth year/i).count(), 0);
    await close();
  }
  for (const path of [
    "/family/learners",
    "/purchase/choose",
    "/consent",
    // The retired trial's addresses still redirect; a student stays put.
    "/try",
    "/try/practice",
    "/start/name",
    "/start/plan",
    `/learners/${learnerId}/workbooks`,
    "/profile/birth-year",
  ]) {
    // Family and purchase screens aren't a student's, even by direct link.
    const { page, requests, close } = await open(
      fresh({ batchRefused: true }),
      { path },
    );
    // A student lands on their own learning: their record, or practice (the
    // student space's home, docs/architecture/spaces.md), where this
    // fixture's refused batch asks the teacher.
    if (path !== "/profile/birth-year")
      await page
        .waitForURL(
          (url) =>
            url.pathname === "/overview" ||
            /^\/practice\/[^/]+$/.test(url.pathname),
        )
        .catch((error) => {
          throw new Error(`${path} opened ${page.url()}`, { cause: error });
        });
    const landed = new URL(page.url()).pathname;
    await (
      landed.startsWith("/practice/")
        ? askTeacher(page).waitFor()
        : studentHome(page)
    ).catch((error) => {
      throw new Error(`${path} opened ${page.url()}`, { cause: error });
    });
    assert.equal(await page.getByLabel(/birth year/i).count(), 0, path);
    noParentCalls(requests);
    await close();
  }
  {
    // A bad token goes to /join and is forgotten. On a slow connection the
    // screen still showing answers its own requests with the same 401 while
    // /join loads; those mustn't send the student to a parent's sign-in.
    const { page, close } = await open(fresh({ valid: false }), {
      slowJoin: 2000,
    });
    await page.waitForURL("**/join");
    await page
      .getByRole("heading", { name: "Type your code" })
      .waitFor()
      .catch(async (error) => {
        throw new Error(
          `/join at ${page.url()} shows: ${(await page.locator("body").innerText()).slice(0, 300)}`,
          { cause: error },
        );
      });
    assert.equal(new URL(page.url()).pathname, "/join");
    assert.equal(
      await page.evaluate(() => sessionStorage.getItem("amp.student")),
      null,
    );
    await close();
  }
  {
    // Signing out ends only the student's sign-in, and goes to /join.
    const { page, requests, close } = await open(fresh(), {
      path: "/overview",
    });
    await studentHome(page);
    await drawer(page);
    // The drawer's Sign out, a student's one way out: asked first, and yes.
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^Sign out/ })
      .click();
    await page
      .getByRole("dialog", { name: "Sign out?" })
      .getByRole("button", { name: "Sign out" })
      .click();
    await page.waitForURL("**/join");
    // Nothing of the student's stays on the shared device: their session,
    // and no current learner kept for their account (learner-store.ts keeps
    // a school student's choice in memory only).
    assert.equal(
      await page.evaluate(() => sessionStorage.getItem("amp.student")),
      null,
    );
    assert.equal(await readLearner(page, session.accountId), null);
    assert.equal(requests.includes("/api/auth/sign-out"), false);
    await close();
  }
  console.log("School student UI verified");
}
try {
  await verifyLessonGuide();
  console.log(
    "Lesson guide verified",
    process.env.VITE_AMP_LESSON_GUIDE === "1" ? "on" : "off",
  );
  if (!process.argv.includes("--guide-only")) await verifyStudentScreens();
} finally {
  await browser.close();
  await vite.close();
}
