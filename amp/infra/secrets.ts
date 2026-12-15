/**
 * The settings each environment's secret must hold: names only, never values.
 * `npm run infra -- env check --env <env>` reads the environment the API will
 * run with and fails, naming the settings, when a declared group is missing or
 * a sign-in provider (or Clever) is only partly configured.
 */
import { campaignOrigin } from "../src/analytics/campaign-routes.ts";
import { cleverConfiguration } from "../src/server/clever.ts";
import {
  authProviders,
  socialProviders,
  type SocialProvider,
} from "./auth-providers.ts";
import { environments, type EnvironmentName } from "./environments.ts";

export const settingGroups = {
  server: [
    "AMP_DATABASE_URL",
    "AMP_DATABASE_POOL_MAX",
    "AMP_ACCOUNTS_URL",
    "AMP_ACCOUNTS_SECRET",
    "AMP_HOSTED_PILOT_READY",
    "AMP_CONSENT_POLICY_FILE",
  ],
  campaign: ["AMP_CAMPAIGN_SITE_ORIGIN"],
  mail: ["AMP_MAIL_RESEND_API_KEY", "AMP_MAIL_FROM"],
  stripe: [
    "AMP_STRIPE_ENABLED",
    "AMP_STRIPE_MODE",
    "AMP_STRIPE_SECRET_KEY",
    "AMP_STRIPE_WEBHOOK_SECRET",
    "AMP_STRIPE_ACCOUNT_ID",
    "AMP_STRIPE_PRODUCT_ID",
    "AMP_STRIPE_PRICE_ID",
    "AMP_STRIPE_AMOUNT_MINOR",
    "AMP_STRIPE_MONTHLY_PRICE_ID",
    "AMP_STRIPE_MONTHLY_AMOUNT_MINOR",
    "AMP_STRIPE_CURRENCY",
    "AMP_STRIPE_SKU",
    "AMP_STRIPE_APP_ORIGIN",
    "AMP_STRIPE_PORTAL_CONFIGURATION_ID",
    "AMP_STRIPE_AUTOMATIC_TAX",
    "AMP_STRIPE_CONSENT_POLICY_VERSION",
    "AMP_PAYMENT_DOCUMENT_PROFILE",
    "AMP_PAYMENT_MONTHLY_DOCUMENT_PROFILE",
  ],
  "stripe-live": ["AMP_STRIPE_LIVE_APPROVED"],
  /** Each additional child's price (docs/stripe.md): all six or none. */
  "stripe-extra": [
    "AMP_STRIPE_EXTRA_PRICE_ID",
    "AMP_STRIPE_EXTRA_AMOUNT_MINOR",
    "AMP_STRIPE_EXTRA_MONTHLY_PRICE_ID",
    "AMP_STRIPE_EXTRA_MONTHLY_AMOUNT_MINOR",
    "AMP_PAYMENT_EXTRA_DOCUMENT_PROFILE",
    "AMP_PAYMENT_EXTRA_MONTHLY_DOCUMENT_PROFILE",
  ],
  google: ["AMP_GOOGLE_CLIENT_ID", "AMP_GOOGLE_CLIENT_SECRET"],
  github: ["AMP_GITHUB_CLIENT_ID", "AMP_GITHUB_CLIENT_SECRET"],
  microsoft: ["AMP_MICROSOFT_CLIENT_ID", "AMP_MICROSOFT_CLIENT_SECRET"],
  apple: [
    "AMP_APPLE_CLIENT_ID",
    "AMP_APPLE_TEAM_ID",
    "AMP_APPLE_KEY_ID",
    "AMP_APPLE_PRIVATE_KEY",
  ],
  /** Clever SSO and roster sync (docs/clever-onboarding.md): all four or none.
   * AMP_CLEVER_DISTRICT_SIGNUP_URL is optional; the API's loader checks it. */
  clever: [
    "AMP_CLEVER_CLIENT_ID",
    "AMP_CLEVER_CLIENT_SECRET",
    "AMP_CLEVER_ENVIRONMENT",
    "AMP_CLEVER_API_VERSION",
  ],
  /** AI help (docs/ai-help.md): both or neither. Without them it is off.
   * AMP_AI_AUDIENCE and AMP_AI_DAILY_BUDGET_USD are optional. */
  ai: ["AMP_AI_BEDROCK_API_KEY", "AMP_AI_BEDROCK_REGION"],
} as const satisfies Record<string, readonly string[]>;
export type SettingGroup = keyof typeof settingGroups;

/** The groups each environment must have in full. */
export const environmentSettings: Record<
  EnvironmentName,
  readonly SettingGroup[]
> = {
  stage: [
    "server",
    "mail",
    "stripe",
    "google",
    "github",
    "microsoft",
    "apple",
    "clever",
  ],
  // Clever joins prod when Clever certifies AMP; until then it is all or none.
  prod: [
    "server",
    "mail",
    "stripe",
    "stripe-live",
    "google",
    "github",
    "microsoft",
    "apple",
  ],
};

export interface EnvReport {
  ok: string[];
  warnings: string[];
  errors: string[];
}

export function checkEnvironment(
  environment: EnvironmentName,
  env: Record<string, string | undefined>,
  declared: readonly SettingGroup[] = environmentSettings[environment],
): EnvReport {
  const report: EnvReport = { ok: [], warnings: [], errors: [] };
  const set = (name: string) => !!env[name]?.trim();
  const required = new Set<SettingGroup>(declared);
  for (const [group, names] of Object.entries(settingGroups) as [
    SettingGroup,
    readonly string[],
  ][]) {
    const missing = names.filter((name) => !set(name));
    const provider = (socialProviders as readonly string[]).includes(group);
    const allOrNone =
      provider ||
      group === "stripe-extra" ||
      group === "clever" ||
      group === "ai";
    if (!missing.length) {
      report.ok.push(group);
      if (provider && !required.has(group))
        report.warnings.push(
          `${group} is configured but not declared for ${environment} (infra/secrets.ts)`,
        );
    } else if (required.has(group)) {
      report.errors.push(`${group}: missing ${missing.join(", ")}`);
    } else if (allOrNone && missing.length < names.length) {
      // The API refuses to start with a partial provider; say which settings.
      report.errors.push(
        `${group} is partly configured: missing ${missing.join(", ")} (set all or none)`,
      );
    }
  }

  if (set("AMP_CAMPAIGN_SITE_ORIGIN")) {
    try {
      campaignOrigin(env.AMP_CAMPAIGN_SITE_ORIGIN);
    } catch {
      report.errors.push("AMP_CAMPAIGN_SITE_ORIGIN must be an HTTPS origin");
    }
  }

  // Public values that must match the declarations.
  const origin = environments[environment].origin;
  const expect = (name: string, wanted: string) => {
    if (set(name) && env[name] !== wanted)
      report.errors.push(`${name} is not ${wanted}`);
  };
  expect("AMP_ACCOUNTS_URL", origin);
  expect("AMP_STRIPE_APP_ORIGIN", origin);
  expect("AMP_STRIPE_MODE", environments[environment].stripe.mode);
  expect("AMP_APPLE_CLIENT_ID", authProviders.apple.servicesId.identifier);
  // Sandbox credentials never reach prod, nor production credentials stage.
  expect(
    "AMP_CLEVER_ENVIRONMENT",
    environments[environment].clever.environment,
  );
  // Then the API's own loader, so whatever passes here also starts the API:
  // a signup URL alone, padded values and a bad URL or version all fail.
  // Its messages name settings, never values.
  const clever = [
    ...settingGroups.clever,
    "AMP_CLEVER_DISTRICT_SIGNUP_URL",
  ] as const;
  if (
    clever.some((name) => env[name]) &&
    !report.errors.some((e) => /^clever\b/.test(e))
  ) {
    try {
      cleverConfiguration(env as NodeJS.ProcessEnv, {
        baseURL: origin,
        production: true,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      report.errors.push(
        message === "clever_api_version_invalid"
          ? "AMP_CLEVER_API_VERSION is not a supported version"
          : `clever: ${message || "invalid configuration"}`,
      );
    }
  }
  return report;
}

export function configuredProviders(
  env: Record<string, string | undefined>,
): SocialProvider[] {
  return socialProviders.filter((p) =>
    settingGroups[p].every((name) => !!env[name]?.trim()),
  );
}

export function formatEnvReport(
  environment: EnvironmentName,
  report: EnvReport,
) {
  return [
    `Settings: ${environment}`,
    ...report.errors.map((e) => `  ! ${e}`),
    ...report.warnings.map((w) => `  ? ${w}`),
    `  = complete: ${report.ok.join(", ") || "none"}`,
    report.errors.length
      ? `${report.errors.length} error(s).`
      : "All declared settings are present.",
  ].join("\n");
}
