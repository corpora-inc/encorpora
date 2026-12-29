/** Browser acceptance for provider setup states. Provider responses are fixtures;
 * real provider authority/roster semantics are exercised by database integration tests. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { Pool } from "pg";
import { chromium as rawChromium } from "playwright";
import { createServer } from "vite";
import { secureChromium } from "../browser-security.mjs";
import { buildApp } from "../src/server/app";
import { PostgresRepository } from "../src/server/repository";
import { developmentAuth, refuseStudentTokens } from "../src/server/auth";
import { registerFamilyRoutes } from "../src/family/routes";
import { migrate } from "./migrate";
import { assertTestDatabaseTarget } from "./test-database-preflight";

const url = process.env.AMP_TEST_DATABASE_URL!;
assertTestDatabaseTarget(url);
const port = Number(process.env.AMP_SCHOOL_CONNECT_UI_PORT ?? 4492),
  origin = `http://127.0.0.1:${port}`;
const schema = `school_connect_ui_${randomUUID().replaceAll("-", "")}`;
const admin = new Pool({ connectionString: url, max: 1 });
await admin.query(`CREATE SCHEMA ${schema}`);
const scoped = new URL(url);
scoped.searchParams.set("options", `-c search_path=${schema}`);
await migrate(scoped.href);
const learning = new PostgresRepository(scoped.href);
const authenticate = refuseStudentTokens(developmentAuth());
const api = buildApp({ repository: learning, authenticate });
await registerFamilyRoutes(api, { pool: learning.pool, authenticate });
let accountsMode = true,
  failConnect = false,
  paidStudents = 0,
  rosterRequests = 0;
let state: any;
const connectionId = randomUUID(),
  orgId = randomUUID(),
  schoolId = randomUUID();
const token = `po_${"a".repeat(43)}`;
const freshState = () => ({
  enabled: true,
  signInUrl: "/api/v1/school/sso/clever/start",
  districtSignupUrl: "https://schools.clever.com/signup/fixture",
  identity: null,
  connection: null,
  requests: [],
  existingSchools: [],
});
api.get("/api/v1/auth-config", async () =>
  accountsMode
    ? {
        mode: "accounts",
        passwords: true,
        providers: [],
        clever: true,
        cleverDistrictSignupUrl: "https://schools.clever.com/signup/fixture",
      }
    : { mode: "development" },
);
api.get("/api/v1/provider/session", async (_request, reply) =>
  reply.code(401).send({ error: "provider_session_absent" }),
);
api.get("/api/auth/get-session", async () => null);
api.get("/api/v1/provider/onboarding-session", async (request, reply) =>
  request.headers.authorization === `Bearer ${token}`
    ? {
        token,
        accountId: "amp|fixture",
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      }
    : reply.code(401).send({ error: "sign_in_required" }),
);
api.get("/api/v1/school/clever/status", async () => state);
api.post("/api/v1/school/buyer", async () => ({
  id: schoolId,
  schoolName: "Fixture school",
  seats: 30,
  status: "active",
  classCount: 1,
  students: 25,
  participating: 20,
  pilots: [
    {
      status: "expired",
      startedAt: null,
      endsAt: null,
      graceEndsAt: null,
      eligible: false,
      authorized: true,
      coverage: { students: 25, covered: paidStudents, paid: paidStudents },
    },
  ],
}));
api.post("/api/v1/school/sso/clever/link", async (_request, reply) =>
  reply.code(403).send({ error: "reauth_required" }),
);
api.post("/api/v1/school/clever/connect", async (request, reply) => {
  const input = request.body as { importNow: boolean };
  if (failConnect) {
    failConnect = false;
    return reply.code(503).send({ error: "clever_http_403" });
  }
  state.connection = {
    id: connectionId,
    orgId,
    status: "active",
    lastSyncAt: null,
    launchDate: null,
    lastError: null,
    syncing: input.importNow,
    syncPaused: !input.importNow,
  };
  return reply.code(202).send({
    connectionId,
    orgId,
    status: input.importNow ? "syncing" : "ready_to_import",
  });
});
api.post("/api/v1/school/clever/sync", async () => {
  state.connection.syncPaused = false;
  state.connection.syncing = true;
  return { status: "syncing" };
});
api.post("/api/v1/school/connection-requests", async (request, reply) => {
  rosterRequests++;
  assert.deepEqual(request.body, {
    institutionName: "Fixture school",
    contactEmail: "admin@example.test",
    method: "anyschool",
  });
  const row = {
    id: randomUUID(),
    method: "anyschool",
    status: "requested",
    createdAt: new Date().toISOString(),
  };
  state.requests = [row];
  return reply.code(202).send({
    ...row,
    next: "provider_invitation",
    manualStartUrl: "/school/start",
  });
});
await api.listen({ host: "127.0.0.1", port: port + 1 });
const vite = await createServer({
  ...(process.env.AMP_VITE_CACHE_DIR
    ? { cacheDir: process.env.AMP_VITE_CACHE_DIR }
    : {}),
  server: {
    // Edits elsewhere in the tree never reload a page mid-check.
    hmr: false,
    host: "127.0.0.1",
    port,
    strictPort: true,
    watch: null,
    proxy: { "/api": `http://127.0.0.1:${port + 1}` },
  },
});
await vite.listen();
const browser = await secureChromium(rawChromium).launch();
const artifacts = "artifacts/school-connect";
await mkdir(artifacts, { recursive: true });
const failures: string[] = [];
const paths: string[] = [];
const context = await browser.newContext({
    viewport: { width: 390, height: 900 },
  }),
  page = await context.newPage();
page.on("pageerror", (error) => failures.push(error.message));
page.on("framenavigated", (frame) => {
  if (frame === page.mainFrame()) paths.push(new URL(frame.url()).pathname);
});
page.setDefaultTimeout(30000);
async function capture(name: string) {
  await page.waitForFunction(
    () =>
      !document.querySelector(".app-loading") &&
      !document.documentElement.hasAttribute("data-arriving"),
  );
  for (const width of [320, 390, 768, 1280])
    for (const theme of ["light", "dark"]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
        window.scrollTo(0, 0);
      }, theme);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `${name} fits${width}`,
      );
      await page.screenshot({
        path: `${artifacts}/${name}-${width}-${theme}.png`,
        fullPage: true,
      });
    }
  await page.setViewportSize({ width: 390, height: 900 });
}
try {
  state = freshState();
  await page.goto(`${origin}/school/connect`);
  await page
    .getByRole("link", { name: "Continue with Clever", exact: true })
    .waitFor();
  // Started here, Clever's "not for you" answer is the district admin's
  // screen; and before any sign-in the admin's way to add AMP is here too.
  assert.equal(
    await page
      .getByRole("link", { name: "Continue with Clever", exact: true })
      .getAttribute("href"),
    "/api/v1/school/sso/clever/start?as=admin",
  );
  assert.equal(
    await page
      .getByRole("link", { name: "District admin? Add AMP in Clever" })
      .getAttribute("href"),
    "https://schools.clever.com/signup/fixture",
  );
  await capture("guest");
  state = {
    ...freshState(),
    identity: {
      districtId: "fixture",
      roles: ["district_admin"],
      personId: null,
      name: "Jane Smith",
      districtName: "Certification ISD",
    },
    existingSchools: [{ id: schoolId, name: "Existing school" }],
    connection: {
      id: connectionId,
      orgId,
      status: "disconnected",
      lastSyncAt: null,
      launchDate: null,
      lastError: null,
      syncing: false,
      syncPaused: false,
    },
  };
  await page.evaluate(() =>
    localStorage.setItem(
      "amp.student",
      JSON.stringify({ accountId: "school:fixture", token: "st_fixture" }),
    ),
  );
  const escapedProof: string[] = [];
  page.on("request", (request) => {
    if (
      request.headers().authorization === `Bearer ${token}` &&
      ![
        "/api/v1/provider/onboarding-session",
        "/api/v1/school/clever/status",
        "/api/v1/school/clever/connect",
      ].includes(new URL(request.url()).pathname)
    )
      escapedProof.push(new URL(request.url()).pathname);
  });
  // A stale student's expiry check must not replace the incoming adult setup.
  await page.route("**/api/v1/provider/onboarding-session", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  await page.goto(`${origin}/school/connect#clever-onboarding=${token}`);
  await page
    .getByRole("heading", { name: "Reconnect your district" })
    .waitFor();
  // Mid-setup, outside the app: who Clever signed in, the way out, and
  // their name already in the agreement (Clever certification).
  await page
    .getByText("Signed in as Jane Smith · Certification ISD", { exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Sign out", exact: true }).waitFor();
  assert.equal(
    await page.getByRole("textbox", { name: /name/i }).first().inputValue(),
    "Jane Smith",
  );
  assert.equal(new URL(page.url()).hash, "");
  assert.equal(
    await page.evaluate(() => localStorage.getItem("amp.student")),
    null,
  );
  await page.unroute("**/api/v1/provider/onboarding-session");
  await page.getByLabel("Your name", { exact: true }).fill("District Admin");
  await page.getByRole("checkbox", { name: /authorized to connect/ }).check();
  assert.ok(
    await page.getByRole("checkbox", { name: /Bring in schools/ }).isChecked(),
  );
  failConnect = true;
  await page
    .getByRole("button", { name: "Reconnect district", exact: true })
    .click();
  await page
    .getByRole("alert")
    .filter({ hasText: /hasn’t shared/ })
    .waitFor();
  assert.equal(
    await page.getByLabel("Your name", { exact: true }).inputValue(),
    "District Admin",
  );
  await capture("connection-error");
  await page
    .getByRole("button", { name: "Reconnect district", exact: true })
    .click();
  await page
    .getByText("Connected. Bring in your existing AMP schools")
    .waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Import roster" }).count(),
    0,
  );
  await page.getByRole("link", { name: "Review schools" }).waitFor();
  // A Clever sign-in mid-way is the sign-in: no second "Sign in" above it.
  assert.equal(await page.getByRole("link", { name: "Sign in" }).count(), 0);
  await capture("paused-proof");
  await page.evaluate(() => sessionStorage.clear());
  accountsMode = false;
  // The signed-in AMP account administers the connected district: only an
  // AMP admin is offered a sync.
  await page.route("**/api/v1/school/orgs", (route) =>
    route.fulfill({
      json: {
        orgs: [
          {
            id: orgId,
            kind: "district",
            name: "Fixture district",
            parentId: null,
            timezone: "UTC",
            roles: ["admin"],
            can: ["integrations.manage"],
          },
        ],
      },
    }),
  );
  await page.goto(`${origin}/school/connect`);
  await page.getByRole("link", { name: "Review schools" }).waitFor();
  state.connection.lastError = "clever_district_admin_required";
  await page.reload();
  await page
    .getByText("Sign in with Clever again to confirm you’re a district admin.")
    .waitFor();
  await page.getByRole("link", { name: "Sign in with Clever" }).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Import roster" }).count(),
    0,
  );
  assert.equal(
    await page.getByRole("link", { name: "Review schools" }).count(),
    0,
  );
  await capture("paused-authority-error");
  state.connection.lastError = null;
  await page.reload();
  await page.getByRole("button", { name: "Import roster" }).click();
  await page.getByText("Importing").waitFor();
  state.connection = {
    ...state.connection,
    lastSyncAt: new Date().toISOString(),
    syncing: false,
  };
  state.identity.personId = randomUUID();
  await page.getByText(/^Synced /).waitFor();
  await page.getByRole("link", { name: "Open your classes" }).waitFor();
  await capture("ready");
  state.connection.syncState = "delayed";
  state.connection.syncing = true;
  state.connection.lastSyncAt = null;
  await page.reload();
  await page
    .getByText("Your connection is saved. The roster import is delayed.")
    .waitFor();
  assert.equal(await page.getByText("Importing", { exact: true }).count(), 0);
  assert.equal(
    await page.getByRole("button", { name: "Retry import" }).isDisabled(),
    false,
  );
  await capture("import-delayed");
  state.connection.syncState = "ready";
  state.connection.syncing = false;
  state.connection.lastSyncAt = new Date().toISOString();
  await page.reload();
  // Right after a sync the next isn't open yet: no button that would be
  // refused, only when it opens; a refresh keeps it so (server state).
  Object.assign(state.connection, {
    syncAvailableAt: new Date(Date.now() + 15 * 60_000).toISOString(),
  });
  await page.reload();
  await page.getByText(/· next sync /).waitFor();
  assert.equal(await page.getByRole("button", { name: "Sync now" }).count(), 0);
  Object.assign(state.connection, { syncAvailableAt: null });
  await page.reload();
  await page.getByRole("button", { name: "Sync now" }).waitFor();
  state = freshState();
  await page.reload();
  await page.getByRole("button", { name: "Link Clever", exact: true }).click();
  await page
    .getByRole("link", { name: "Sign in again", exact: true })
    .waitFor();
  assert.ok(
    (
      await page
        .getByRole("link", { name: "Sign in again" })
        .getAttribute("href")
    )?.includes("next=%2Fschool%2Fconnect"),
  );
  // The prompt takes the button's place, under the pointer: the router
  // preloads /sign-in on that hover (defaultPreload "intent"), and a
  // preload never leaves the screen (it once handed this deployment's
  // sign-in off to `/`).
  await page.getByRole("link", { name: "Sign in again", exact: true }).hover();
  // The screen polls, so the network never idles: a settle window instead
  // (the old hand-off left within ~100 ms of the hover).
  await page.waitForTimeout(1500);
  assert.equal(new URL(page.url()).pathname, "/school/connect");
  await capture("link-reauth");
  assert.equal(new URL(page.url()).pathname, "/school/connect");
  // Not on Clever: one quiet way to tell us, never a form or a vendor's
  // name in the way of Link Clever.
  await page
    .getByRole("link", { name: "Another roster system? Tell us", exact: true })
    .waitFor();
  await page
    .getByRole("link", { name: "Set up a class without Clever", exact: true })
    .waitFor();
  assert.equal(await page.getByText(/AnySchool/).count(), 0);
  assert.equal(rosterRequests, 0);
  // Signing in again comes back to this screen and its Link Clever, never
  // `/` (this deployment's sign-in is its external authority's).
  const beforeSignIn = paths.length;
  await page.getByRole("link", { name: "Sign in again", exact: true }).click();
  await page
    .getByRole("button", { name: "Link Clever", exact: true })
    .waitFor();
  assert.equal(new URL(page.url()).pathname, "/school/connect");
  assert.ok(!paths.slice(beforeSignIn).includes("/"), String(paths));
  // A connection already asked for says where it stands, in one line.
  state.requests = [
    {
      id: randomUUID(),
      method: "anyschool",
      status: "requested",
      createdAt: new Date().toISOString(),
    },
  ];
  // Back on the screen itself (the failed link's sign-in prompt above is
  // its own state).
  await page.goto(`${origin}/school/connect`);
  await page
    .getByText("Roster connection requested. We’ll email you the invitation.")
    .waitFor();
  await capture("anyschool-requested");
  state.requests[0].status = "invited";
  await page.reload();
  await page.getByText("Your roster invitation is in your email.").waitFor();
  state = {
    ...freshState(),
    identity: { districtId: "fixture", roles: ["teacher"], personId: null },
  };
  await page.reload();
  // A teacher whose district added AMP in Clever but hasn't connected it:
  // the pilot now, and the admin's one sign-in to forward.
  await page
    .getByRole("heading", { name: "Your district admin finishes setup" })
    .waitFor();
  assert.equal(
    await page
      .getByRole("link", { name: "Start a free pilot" })
      .getAttribute("href"),
    "/school/start",
  );
  const handOff = page.getByRole("region", {
    name: "Send this to your district admin",
  });
  assert.match(
    (await handOff.locator("[data-district-message]").textContent())!,
    new RegExp(`${origin}/school/connect`),
  );
  assert.match(
    (await handOff
      .getByRole("link", { name: "Email it" })
      .getAttribute("href"))!,
    /^mailto:\?subject=/,
  );
  assert.equal(
    await page.getByText("Your roster invitation is in your email.").count(),
    0,
  );
  await capture("teacher-waits");
  await page.goto(`${origin}/schools/continue#token=${"b".repeat(43)}`);
  await page.getByText("Your seats are confirmed.").waitFor();
  assert.equal(new URL(page.url()).hash, "");
  assert.equal(await page.getByText(/Students have access/).count(), 0);
  assert.equal(
    await page.getByRole("heading", { name: "Get a quote" }).count(),
    0,
  );
  await page.route("**/api/v1/school/buyer", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "school_service_unavailable" },
    }),
  );
  await page.reload();
  await page
    .getByRole("heading", { name: "This request couldn’t load" })
    .waitFor();
  assert.equal(
    await page.getByRole("heading", { name: "This link has expired" }).count(),
    0,
  );
  await page.unroute("**/api/v1/school/buyer");
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await page.getByText("Your seats are confirmed.").waitFor();
  paidStudents = 25;
  await page.reload();
  await page.getByText("Your seats are confirmed.").waitFor();
  await page.getByText(/Students have access/).waitFor();
  await capture("purchase-active");
  assert.deepEqual(escapedProof, []);
  accountsMode = true;
  await page.goto(`${origin}/sign-in?error=clever_sign_in_busy`);
  // Exact: the toast's own words, not Radix's screen-reader announcement
  // of them ("Notification …"), which can be in the page at the same time.
  await page
    .getByText("Clever sign-in is busy. Try again in a moment.", {
      exact: true,
    })
    .waitFor();
  const cleverLink = () =>
    page.getByRole("link", { name: "Log in with Clever", exact: true });
  await cleverLink().waitFor();
  await capture("clever-sign-in-busy");
  // Each Clever refusal a person can act on says what to do, under Clever's
  // own button (dev.clever.com/docs/clever-sso-assets).
  for (const [code, text] of [
    ["clever_sign_in_failed", "Clever sign-in didn’t finish. Try again."],
    ["clever_sign_in_canceled", "Clever sign-in was canceled."],
    [
      "clever_student_not_rostered",
      "AMP can’t find your class yet. Ask your teacher.",
    ],
    [
      "clever_contact_unsupported",
      "Clever sign-in is for students and school staff.",
    ],
  ]) {
    await page.goto(`${origin}/sign-in?error=${code}`);
    await page.getByText(text, { exact: true }).waitFor();
    await cleverLink().waitFor();
  }
  await capture("clever-student-not-rostered");
  // A stopped Clever sign-in has its own screen by cause, never the adult
  // sign-in form: a child's words and Clever's button to try again.
  await page.goto(`${origin}/clever/not-connected`);
  await page
    .getByRole("heading", { name: "Your school hasn’t set up AMP yet." })
    .waitFor();
  await page.getByText("Ask your teacher.", { exact: true }).waitFor();
  assert.equal(await page.getByLabel(/password/i).count(), 0);
  // No Clever button that can only fail: the teacher's class code can work.
  assert.equal(await cleverLink().count(), 0);
  await page.getByRole("link", { name: "Type a class code" }).waitFor();
  await capture("clever-not-connected");
  await page.goto(`${origin}/clever/guardian`);
  await page.getByRole("link", { name: "Sign in", exact: true }).waitFor();
  assert.equal(await cleverLink().count(), 0);
  await capture("clever-guardian");
  await page.goto(`${origin}/clever/failed`);
  await page.getByText("support@corpora.inc", { exact: true }).waitFor();
  // A teacher or school leader whose district hasn't added AMP in Clever is
  // never blocked: the pilot first, then the request to forward.
  await page.goto(`${origin}/clever/not-added`);
  await page
    .getByRole("heading", { name: "AMP isn’t in your Clever account yet" })
    .waitFor();
  assert.equal(
    await page
      .getByRole("link", { name: "Start a free pilot" })
      .getAttribute("href"),
    "/school/start",
  );
  const ask = page.getByRole("region", {
    name: "Ask your district to add AMP",
  });
  assert.match(
    (await ask.locator("[data-district-message]").textContent())!,
    /https:\/\/schools\.clever\.com\/signup\/fixture/,
  );
  assert.equal(
    await ask
      .getByRole("link", { name: "District admin? Add AMP in Clever" })
      .getAttribute("href"),
    "https://schools.clever.com/signup/fixture",
  );
  assert.match(
    (await ask.getByRole("link", { name: "Email it" }).getAttribute("href"))!,
    /^mailto:\?subject=/,
  );
  assert.equal(await page.getByLabel(/password/i).count(), 0);
  // Copying says so in place; the button keeps its size whatever it says.
  const copyButton = ask.getByRole("button", { name: "Copy message" });
  const before = (await copyButton.boundingBox())!;
  await copyButton.click();
  const after = ask.getByRole("button", { name: /^(Copied|Selected)$/ });
  await after.waitFor();
  const settled = (await after.boundingBox())!;
  assert.deepEqual(
    [settled.width, settled.height, settled.x, settled.y],
    [before.width, before.height, before.x, before.y],
  );
  await page.reload();
  await ask.waitFor();
  await capture("clever-not-added");
  // Started from district setup: adding AMP in Clever first, the pilot
  // beside it, and the request for anyone who isn't the admin.
  await page.goto(`${origin}/clever/add-amp`);
  const add = page.getByRole("link", {
    name: "Add AMP in Clever",
    exact: true,
  });
  assert.equal(
    await add.getAttribute("href"),
    "https://schools.clever.com/signup/fixture",
  );
  await page
    .getByRole("region", { name: "Not a district admin? Send them this" })
    .waitFor();
  await capture("clever-add-amp");
  // Students and staff always have a way in from sign-in, not only after a
  // failure, and a student signed out on a shared computer from /join.
  for (const path of ["/sign-in", "/join", "/clever/not-on-roster"]) {
    await page.goto(`${origin}${path}`);
    await cleverLink().waitFor();
    // The student entry's sign-in says so: a district that hasn't added
    // AMP then answers with the student's screen.
    assert.equal(
      await cleverLink().getAttribute("href"),
      path === "/sign-in"
        ? "/api/v1/school/sso/clever/start"
        : "/api/v1/school/sso/clever/start?as=student",
    );
    // Clever's artwork at its own size, whole and inside a phone's width.
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const box = (await cleverLink().locator("img").boundingBox())!;
      assert.ok(box.width > 200 && box.width <= width - 16, `${path} ${width}`);
      assert.ok(Math.abs(box.width / box.height - 267 / 50) < 0.05);
      assert.equal(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
        true,
      );
      assert.equal(
        await cleverLink()
          .locator("img")
          .evaluate((image: HTMLImageElement) => image.naturalWidth > 0),
        true,
      );
    }
    await capture(`clever-log-in-${path.slice(1).replaceAll("/", "-")}`);
  }
  assert.deepEqual(failures, []);
  console.info(
    "Clever connection, paused authority recovery, teacher hand-off and confirmed purchase browser states passed.",
  );
} catch (error) {
  console.info("Connection navigation paths", paths);
  await page.screenshot({ path: `${artifacts}/failure.png`, fullPage: true });
  throw error;
} finally {
  await context.close();
  await browser.close();
  await vite.close();
  await api.close();
  await learning.close();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
}
