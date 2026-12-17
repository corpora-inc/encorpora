import assert from "node:assert/strict";
import { test } from "node:test";
import { SOCIAL_PROVIDERS } from "../src/server/accounts.ts";
import {
  authProviders,
  registeredRedirects,
  socialProviders,
} from "../infra/auth-providers.ts";
import {
  applyRegistration,
  desiredRegistration,
  planRegistration,
  type GraphClient,
  type Registration,
} from "../infra/entra.ts";
import { environments, localOrigin } from "../infra/environments.ts";
import { oidcRedirectUris } from "../src/schools/oidc.ts";
import { checkProviders, classify } from "../infra/provider-drift.ts";
import {
  checkEnvironment,
  environmentSettings,
  settingGroups,
} from "../infra/secrets.ts";

/** Every declared setting for an environment, with synthetic values. */
function completeEnv(environment: "stage" | "prod") {
  const env: Record<string, string> = {};
  for (const group of environmentSettings[environment])
    for (const name of settingGroups[group]) env[name] = "synthetic";
  env.AMP_ACCOUNTS_URL = environments[environment].origin;
  env.AMP_STRIPE_APP_ORIGIN = environments[environment].origin;
  env.AMP_STRIPE_MODE = environments[environment].stripe.mode;
  if (env.AMP_APPLE_CLIENT_ID)
    env.AMP_APPLE_CLIENT_ID = authProviders.apple.servicesId.identifier;
  if (env.AMP_CLEVER_ENVIRONMENT) Object.assign(env, cleverEnv(environment));
  return env;
}

/** A complete Clever set for an environment, with synthetic credentials. */
function cleverEnv(environment: "stage" | "prod") {
  return {
    AMP_CLEVER_CLIENT_ID: "synthetic",
    AMP_CLEVER_CLIENT_SECRET: "synthetic",
    AMP_CLEVER_ENVIRONMENT: environments[environment].clever.environment,
    AMP_CLEVER_API_VERSION: "3.0",
  };
}

test("the declared providers are the ones the server offers", () => {
  assert.deepEqual([...socialProviders].sort(), [...SOCIAL_PROVIDERS].sort());
});

test("redirect URIs use HTTPS except local development, and Apple has none local", () => {
  for (const environment of ["stage", "prod"] as const)
    for (const provider of socialProviders)
      for (const uri of registeredRedirects(provider, environment)) {
        const url = new URL(uri);
        assert.ok(
          url.pathname === `/api/auth/callback/${provider}` ||
            (["google", "microsoft"].includes(provider) &&
              url.pathname ===
                `/api/v1/school/join/oidc/${provider}/callback`) ||
            (provider === "google" &&
              url.pathname === "/api/v1/school/google-classroom/callback"),
          uri,
        );
        assert.ok(
          url.protocol === "https:" ||
            (url.hostname === "localhost" && provider !== "apple"),
          uri,
        );
      }
});

test("student sign-in's callbacks are declared wherever the server sends students", () => {
  for (const environment of ["stage", "prod"] as const) {
    const origins =
      environment === "stage"
        ? [environments.stage.origin, localOrigin]
        : [environments.prod.origin];
    for (const origin of origins) {
      const student = oidcRedirectUris(origin);
      assert.ok(
        registeredRedirects("google", environment).includes(student.google),
        student.google,
      );
      assert.ok(
        registeredRedirects("microsoft", environment).includes(
          student.microsoft,
        ),
        student.microsoft,
      );
    }
  }
});

test("a complete environment passes the settings check", () => {
  for (const environment of ["stage", "prod"] as const)
    assert.deepEqual(
      checkEnvironment(environment, completeEnv(environment)).errors,
      [],
    );
});

test("a missing setting or a partial provider fails, naming the settings", () => {
  const env = completeEnv("stage");
  delete env.AMP_STRIPE_WEBHOOK_SECRET;
  delete env.AMP_APPLE_KEY_ID;
  assert.deepEqual(checkEnvironment("stage", env).errors, [
    "stripe: missing AMP_STRIPE_WEBHOOK_SECRET",
    "apple: missing AMP_APPLE_KEY_ID",
  ]);

  // An undeclared provider may be absent or complete, never partial.
  const prod = completeEnv("prod");
  for (const name of settingGroups.github) delete prod[name];
  assert.match(checkEnvironment("prod", prod).errors[0], /^github: missing/);
});

test("an undeclared provider is complete or absent, never partial", () => {
  const declared = environmentSettings.stage.filter((g) => g !== "github");
  const env = completeEnv("stage");
  assert.deepEqual(checkEnvironment("stage", env, declared).warnings, [
    "github is configured but not declared for stage (infra/secrets.ts)",
  ]);
  delete env.AMP_GITHUB_CLIENT_SECRET;
  assert.deepEqual(checkEnvironment("stage", env, declared).errors, [
    "github is partly configured: missing AMP_GITHUB_CLIENT_SECRET (set all or none)",
  ]);
  for (const name of settingGroups.github) delete env[name];
  assert.deepEqual(checkEnvironment("stage", env, declared).errors, []);
});

test("Clever is required on stage, all or none on prod, in its own namespace", () => {
  assert.equal(environments.stage.clever.environment, "sandbox");
  assert.equal(environments.prod.clever.environment, "production");
  assert.ok(environmentSettings.stage.includes("clever"));

  const stage = completeEnv("stage");
  assert.deepEqual(checkEnvironment("stage", stage).errors, []);
  delete stage.AMP_CLEVER_API_VERSION;
  assert.deepEqual(checkEnvironment("stage", stage).errors, [
    "clever: missing AMP_CLEVER_API_VERSION",
  ]);
  stage.AMP_CLEVER_API_VERSION = "4.0";
  stage.AMP_CLEVER_ENVIRONMENT = "production";
  assert.deepEqual(checkEnvironment("stage", stage).errors, [
    "AMP_CLEVER_ENVIRONMENT is not sandbox",
    "AMP_CLEVER_API_VERSION is not a supported version",
  ]);

  // Prod before certification: absent passes; after, the production set.
  const prod = completeEnv("prod");
  assert.equal(prod.AMP_CLEVER_ENVIRONMENT, undefined);
  assert.deepEqual(checkEnvironment("prod", prod).errors, []);
  Object.assign(prod, cleverEnv("prod"), { AMP_CLEVER_API_VERSION: "3.1" });
  const live = checkEnvironment("prod", prod);
  assert.deepEqual(live.errors, []);
  assert.ok(live.ok.includes("clever"));
  assert.deepEqual(live.warnings, []);
  prod.AMP_CLEVER_ENVIRONMENT = "sandbox";
  assert.deepEqual(checkEnvironment("prod", prod).errors, [
    "AMP_CLEVER_ENVIRONMENT is not production",
  ]);
  delete prod.AMP_CLEVER_CLIENT_SECRET;
  prod.AMP_CLEVER_ENVIRONMENT = "production";
  assert.deepEqual(checkEnvironment("prod", prod).errors, [
    "clever is partly configured: missing AMP_CLEVER_CLIENT_SECRET (set all or none)",
  ]);
});

test("whatever passes the Clever check also starts the API", () => {
  const prod = completeEnv("prod");
  const signup = "https://schools.clever.com/example";
  // A signup URL alone turns Clever on in the API without credentials.
  assert.deepEqual(
    checkEnvironment("prod", {
      ...prod,
      AMP_CLEVER_DISTRICT_SIGNUP_URL: signup,
    }).errors,
    ["clever: Missing or invalid AMP_CLEVER_CLIENT_ID"],
  );
  const live = { ...prod, ...cleverEnv("prod") };
  assert.deepEqual(
    checkEnvironment("prod", {
      ...live,
      AMP_CLEVER_DISTRICT_SIGNUP_URL: signup,
    }).errors,
    [],
  );
  // A pasted value with a trailing newline or space.
  for (const padded of ["secret\n", "secret "])
    assert.deepEqual(
      checkEnvironment("prod", { ...live, AMP_CLEVER_CLIENT_SECRET: padded })
        .errors,
      ["clever: Missing or invalid AMP_CLEVER_CLIENT_SECRET"],
    );
  const bad = checkEnvironment("prod", {
    ...live,
    AMP_CLEVER_DISTRICT_SIGNUP_URL: "http://schools.clever.com/example",
  }).errors;
  assert.equal(bad.length, 1);
  assert.match(bad[0], /^clever: AMP_CLEVER_DISTRICT_SIGNUP_URL must be/);
  // Messages name settings, never values.
  for (const message of bad) assert.doesNotMatch(message, /secret|example/);
});

test("public values must match the declarations", () => {
  const env = completeEnv("prod");
  env.AMP_ACCOUNTS_URL = environments.stage.origin;
  env.AMP_STRIPE_MODE = "test";
  assert.deepEqual(checkEnvironment("prod", env).errors, [
    `AMP_ACCOUNTS_URL is not ${environments.prod.origin}`,
    "AMP_STRIPE_MODE is not live",
  ]);
});

test("provider pages are classified by their own rejection markers", () => {
  const google = "https://accounts.google.com";
  assert.deepEqual(
    classify("google", {
      status: 200,
      url: `${google}/v3/signin/identifier`,
      body: "",
    }),
    { status: "ok" },
  );
  assert.equal(
    classify("google", {
      status: 200,
      url: `${google}/signin/oauth/error?authError=x`,
      body: 'data-error="redirect_uri_mismatch"',
    }).status,
    "drift",
  );
  assert.equal(
    classify("microsoft", {
      status: 200,
      url: "https://login.live.com/oauth20_authorize.srf",
      body: "invalid_request: The provided value for the input parameter 'redirect_uri' is not valid.",
    }).status,
    "drift",
  );
  assert.equal(
    classify("microsoft", {
      status: 200,
      url: "https://login.live.com/oauth20_authorize.srf",
      body: "<form>",
    }).status,
    "ok",
  );
  assert.equal(
    classify("apple", {
      status: 403,
      url: "https://appleid.apple.com/auth/authorize",
      body: "",
    }).status,
    "drift",
  );
  assert.equal(
    classify("apple", {
      status: 503,
      url: "https://appleid.apple.com/auth/authorize",
      body: "",
    }).status,
    "unknown",
  );
});

test("only a recognised rejection counts as drift; outages are warnings", async () => {
  const env = completeEnv("stage");
  const rejectGoogle = await checkProviders("stage", env, async (url) =>
    url.includes("accounts.google.com")
      ? {
          status: 200,
          url: "https://accounts.google.com/signin/oauth/error",
          body: "redirect_uri_mismatch",
        }
      : {
          status: 200,
          url: url.replace("login.microsoftonline.com", "login.live.com"),
          body: "",
        },
  );
  assert.equal(
    rejectGoogle.drift,
    registeredRedirects("google", "stage").length,
  );
  assert.ok(rejectGoogle.lines.some((l) => l.startsWith("  - github")));

  const outage = await checkProviders("stage", env, async () => {
    throw new Error("network down");
  });
  assert.equal(outage.drift, 0);
  assert.ok(outage.lines.some((l) => l.includes("not checked (network down)")));
});

test("Apple's bare 403 is drift only when Apple answered another return URL", async () => {
  const env = completeEnv("stage");
  const [first] = registeredRedirects("apple", "stage");
  const answer = (blockAll: boolean) => async (url: string) => {
    if (!url.includes("appleid.apple.com"))
      return {
        status: 200,
        url: url
          .replace("login.microsoftonline.com", "login.live.com")
          .replace(/o\/oauth2.*/, "v3/signin/identifier"),
        body: "",
      };
    const rejected = blockAll || url.includes(encodeURIComponent(first));
    return { status: rejected ? 403 : 200, url, body: "" };
  };
  assert.equal((await checkProviders("stage", env, answer(false))).drift, 1);
  const blocked = await checkProviders("stage", env, answer(true));
  assert.equal(blocked.drift, 0);
  assert.ok(
    blocked.lines.some((l) => l.includes("Apple refused every request")),
  );
});

/** A registration as the Entra portal creates it, before the setup steps. */
function portalDefault(): Registration {
  return {
    id: "object-id",
    appId: "00000000-0000-0000-0000-000000000000",
    displayName: "AMP",
    signInAudience: "AzureADMyOrg",
    api: { requestedAccessTokenVersion: null, oauth2PermissionScopes: [] },
    web: {
      homePageUrl: null,
      redirectUris: ["https://amp.corpora.inc/api/auth/callback/microsoft"],
      implicitGrantSettings: {
        enableAccessTokenIssuance: false,
        enableIdTokenIssuance: true,
      },
    },
    optionalClaims: null,
    requiredResourceAccess: [
      {
        resourceAppId: "00000003-0000-0000-c000-000000000000",
        resourceAccess: [
          { id: "e1fe6dd8-ba31-4d61-89e7-88639da4683d", type: "Scope" },
        ],
      },
    ],
  };
}

class FakeGraph implements GraphClient {
  patches: Record<string, unknown>[] = [];
  constructor(public registration: Registration) {}
  async read() {
    return structuredClone(this.registration);
  }
  async patch(_appId: string, body: Record<string, unknown>) {
    if (
      body.signInAudience === "AzureADandPersonalMicrosoftAccount" &&
      this.registration.api.requestedAccessTokenVersion !== 2
    )
      throw new Error("personal accounts require token version 2 first");
    this.patches.push(body);
    Object.assign(this.registration, structuredClone(body));
  }
}

test("the Entra plan names every difference and patches the token version first", () => {
  const plan = planRegistration(portalDefault());
  assert.deepEqual(
    plan.changes.map((c) => c.field),
    [
      "api.requestedAccessTokenVersion",
      "signInAudience",
      "web.redirectUris",
      "web.implicitGrantSettings",
      "optionalClaims.idToken",
      "requiredResourceAccess",
    ],
  );
  assert.deepEqual(Object.keys(plan.patches[0]), ["api"]);
  assert.equal(
    (plan.patches[0].api as { oauth2PermissionScopes: unknown[] })
      .oauth2PermissionScopes.length,
    0,
    "keeps the api properties it does not manage",
  );
});

test("Entra apply converges, then a second apply changes nothing", async () => {
  const graph = new FakeGraph(portalDefault());
  await applyRegistration(graph, "app", () => {});
  assert.equal(graph.patches.length, 2);
  assert.deepEqual(planRegistration(graph.registration).changes, []);
  const want = desiredRegistration();
  assert.deepEqual(graph.registration.web.redirectUris, want.redirectUris);
  assert.deepEqual(
    graph.registration.optionalClaims?.idToken.map((c) => c.name),
    ["email", "xms_edov"],
  );
  await applyRegistration(graph, "app", () => {});
  assert.equal(graph.patches.length, 2);
});
