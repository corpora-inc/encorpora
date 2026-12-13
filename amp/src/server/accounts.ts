import {
  isAnonymous,
  passwordAttemptsExhausted,
  recordWrongPassword,
} from "./rate-limits";
import {
  completeSignup,
  markSignupVerified,
} from "../parent-followup/repository.js";
import { advertisingOptOut } from "../advertising/permission-contracts.js";
import {
  rememberVerifiedProvider,
  sessionMethodAuthority,
} from "./account-authority";
import { google, github, microsoft, apple } from "better-auth/social-providers";
import {
  accountSecurity,
  accountLinkSession,
  serializeSecurityEndpoint,
  SECURITY_FRESH_SECONDS,
} from "./account-security";
import { betterAuth } from "better-auth";
import { bearer, emailOTP, twoFactor } from "better-auth/plugins";
import { fromNodeHeaders } from "better-auth/node";
import { APIError } from "better-auth/api";
import { passkey } from "@better-auth/passkey";
import { microsoftEmailVerified } from "./provider-email";
import { passkeySignup, PASSKEY_SIGNUP_SECONDS } from "./passkey-signup";
import {
  accountSignInMethods,
  confirmationMessage,
  existingAccountEmail,
  resetPasswordEmail,
  signInLink,
  CODE_VERIFY_PATH,
  SIGN_UP_CODE_LENGTH,
  SIGN_UP_CODE_SECONDS,
  signInMethodLookup,
} from "./sign-in-methods";
import { tryGetCurrentAuthEndpointContext } from "@better-auth/core/context";
import {
  PROVIDER_COOKIE,
  PROVIDER_HINT_COOKIE,
  requestCookie,
  revokeProviderSession,
} from "../identity/provider-principals.js";
import { SignJWT, importPKCS8 } from "jose";
import { createHash } from "node:crypto";
import { accountsDatabase, RESET_HASH_PREFIX } from "./session-tokens";
import { Resend } from "resend";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { ApiError } from "./repository";
import { recordActivation } from "../analytics/activation.js";
import type { Authenticator } from "./auth";
import { brand } from "../brand";
import {
  deliverable,
  linkedEmail,
  signUpCodeEmail,
  type AccountMail,
  type Email,
} from "../email/email.js";
import {
  invitationProvesAddress,
  isFamilyInvitee,
  isSchoolSignup,
  isSchoolStaff,
} from "../schools/staff-account.js";
import {
  approvalProvesAddress,
  approvalSignupClaim,
} from "../family/approvals.js";

/** AMP's own parent accounts: users, sessions and linked sign-in methods live
 * in AMP's database (Better Auth). An account id is `amp|<user id>`. */
export const ACCOUNT_PREFIX = "amp|";
export const SOCIAL_PROVIDERS = [
  "google",
  "apple",
  "microsoft",
  "github",
] as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];
/** Set by AMP from the trusted client address; any incoming value is replaced. */
const CLIENT_IP_HEADER = "x-amp-client-ip";

export interface AccountSecret {
  version: number;
  value: string;
}

export interface AccountsConfig {
  /** Clever school sign-in is registered separately from mailbox providers. */
  clever?: boolean;
  /** Clever's page where a district adds AMP: public, for anyone to forward. */
  cleverDistrictSignupUrl?: string;
  baseURL: string;
  /** The current secret: signs cookies and links, encrypts new authenticator
   * secrets. */
  secret: string;
  /** Its version (`AMP_ACCOUNTS_SECRET_VERSION`, default 1). */
  secretVersion?: number;
  /** Retired versions, kept only to decrypt what they encrypted
   * (`AMP_ACCOUNTS_PREVIOUS_SECRETS`). */
  previousSecrets?: AccountSecret[];
  production: boolean;
  /** Email and password sign-in; needs mail in production (verify, reset). */
  passwords: boolean;
  parentFollowup?: boolean;
  mail?: { apiKey: string; from: string };
  trustedOrigins: string[];
  google?: { clientId: string; clientSecret: string };
  microsoft?: { clientId: string; clientSecret: string; tenantId: string };
  github?: { clientId: string; clientSecret: string };
  apple?: {
    clientId: string;
    teamId: string;
    keyId: string;
    privateKey: string;
    bundleId?: string;
  };
}

/** Reads AMP_ACCOUNTS_* and provider settings. A provider is enabled only
 * when all of its settings are present; a partial set is an error. */
export function accountsConfiguration(env: NodeJS.ProcessEnv): AccountsConfig {
  const production = env.NODE_ENV === "production";
  const required = (name: string) => {
    const value = env[name];
    if (!value || value.trim() !== value)
      throw new Error(`Missing or invalid ${name}`);
    return value;
  };
  const baseURL = required("AMP_ACCOUNTS_URL");
  const url = new URL(baseURL);
  const loopback = ["127.0.0.1", "localhost"].includes(url.hostname);
  if (
    url.origin !== baseURL ||
    !(url.protocol === "https:" || (!production && loopback))
  )
    throw new Error(
      "AMP_ACCOUNTS_URL must be an HTTPS origin (loopback HTTP outside production)",
    );
  const secret = required("AMP_ACCOUNTS_SECRET");
  if (secret.length < 32)
    throw new Error("AMP_ACCOUNTS_SECRET must be at least 32 characters");
  const version = (name: string, value: string) => {
    const parsed = Number(value);
    if (!/^[1-9][0-9]{0,8}$/.test(value) || !Number.isSafeInteger(parsed))
      throw new Error(`${name}: a version is a whole number from 1`);
    return parsed;
  };
  const secretVersion = env.AMP_ACCOUNTS_SECRET_VERSION
    ? version("AMP_ACCOUNTS_SECRET_VERSION", env.AMP_ACCOUNTS_SECRET_VERSION)
    : 1;
  const previousSecrets = (env.AMP_ACCOUNTS_PREVIOUS_SECRETS ?? "")
    .split(",")
    .filter((entry) => entry !== "")
    .map((entry): AccountSecret => {
      const colon = entry.indexOf(":");
      const value = entry.slice(colon + 1);
      if (colon < 1 || value.length < 32 || value.trim() !== value)
        throw new Error(
          "AMP_ACCOUNTS_PREVIOUS_SECRETS: comma-separated <version>:<secret of at least 32 characters>",
        );
      return {
        version: version(
          "AMP_ACCOUNTS_PREVIOUS_SECRETS",
          entry.slice(0, colon),
        ),
        value,
      };
    });
  accountSecrets({ secret, secretVersion, previousSecrets });
  const group = <K extends string>(prefix: string, keys: readonly K[]) => {
    const present = keys.filter((k) => env[`${prefix}_${k}`]);
    if (!present.length) return undefined;
    if (present.length !== keys.length)
      throw new Error(
        `${prefix}: set all of ${keys.map((k) => `${prefix}_${k}`).join(", ")}`,
      );
    return Object.fromEntries(
      keys.map((k) => [k, required(`${prefix}_${k}`)]),
    ) as Record<K, string>;
  };
  const mail = group("AMP_MAIL", ["RESEND_API_KEY", "FROM"] as const);
  const google = group("AMP_GOOGLE", ["CLIENT_ID", "CLIENT_SECRET"] as const);
  const github = group("AMP_GITHUB", ["CLIENT_ID", "CLIENT_SECRET"] as const);
  const microsoft = group("AMP_MICROSOFT", [
    "CLIENT_ID",
    "CLIENT_SECRET",
  ] as const);
  const apple = group("AMP_APPLE", [
    "CLIENT_ID",
    "TEAM_ID",
    "KEY_ID",
    "PRIVATE_KEY",
  ] as const);
  return {
    baseURL,
    secret,
    secretVersion,
    previousSecrets,
    production,
    // Without mail, passwords cannot be verified or reset; in development the
    // links are printed to the server log instead.
    passwords: !!mail || !production,
    parentFollowup: env.AMP_PARENT_FOLLOWUP === "enabled",
    ...(mail && {
      mail: { apiKey: mail.RESEND_API_KEY, from: mail.FROM },
    }),
    trustedOrigins: (env.AMP_ACCOUNTS_TRUSTED_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    ...(google && {
      google: {
        clientId: google.CLIENT_ID,
        clientSecret: google.CLIENT_SECRET,
      },
    }),
    ...(github && {
      github: {
        clientId: github.CLIENT_ID,
        clientSecret: github.CLIENT_SECRET,
      },
    }),
    ...(microsoft && {
      microsoft: {
        clientId: microsoft.CLIENT_ID,
        clientSecret: microsoft.CLIENT_SECRET,
        tenantId: env.AMP_MICROSOFT_TENANT_ID ?? "common",
      },
    }),
    ...(apple && {
      apple: {
        clientId: apple.CLIENT_ID,
        teamId: apple.TEAM_ID,
        keyId: apple.KEY_ID,
        privateKey: apple.PRIVATE_KEY.replaceAll("\\n", "\n"),
        ...(env.AMP_APPLE_BUNDLE_ID && { bundleId: env.AMP_APPLE_BUNDLE_ID }),
      },
    }),
  };
}

/** Better Auth's versioned secrets (`secrets`): the first signs cookies and
 * encrypts new authenticator secrets and backup codes, tagged with its
 * version; the others only decrypt what their version encrypted. Values
 * encrypted before versioning carry no tag. They were written with the
 * secret AMP has run since its start, which is version 1, so version 1 stays
 * their key (`legacySecret`) for as long as it is listed. */
export function accountSecrets(
  config: Pick<AccountsConfig, "secret" | "secretVersion" | "previousSecrets">,
) {
  const secrets: AccountSecret[] = [
    { version: config.secretVersion ?? 1, value: config.secret },
    ...(config.previousSecrets ?? []),
  ];
  const versions = new Set(secrets.map((s) => s.version));
  if (versions.size !== secrets.length)
    throw new Error(
      "AMP_ACCOUNTS_PREVIOUS_SECRETS: each version once, and not the current one",
    );
  if (new Set(secrets.map((s) => s.value)).size !== secrets.length)
    throw new Error(
      "AMP_ACCOUNTS_PREVIOUS_SECRETS: a retired secret is not the current one",
    );
  return {
    secrets,
    legacySecret: secrets.find((s) => s.version === 1)?.value,
  };
}

/** A sign-in provider may create an account only for an email it has
 * verified. Otherwise anyone could pre-create an account under a parent's
 * address (e.g. a Microsoft tenant asserting any email); the parent's later
 * confirmation would hand that account to the attacker's login. Unverified
 * provider logins can still be linked to a signed-in account. */
export function providerSignupRefused(
  user: { emailVerified?: boolean | null },
  path: string | undefined,
) {
  const viaProvider =
    !!path && (path.startsWith("/callback/") || path === "/sign-in/social");
  return viaProvider && !user.emailVerified;
}

/** Thrown when a provider has not verified the email it reports; the sign-in
 * screen explains it from this code. */
export const PROVIDER_EMAIL_UNVERIFIED = "provider_email_unverified";

export { microsoftEmailVerified };

export function enabledProviders(config: AccountsConfig): SocialProvider[] {
  return SOCIAL_PROVIDERS.filter((p) => !!config[p]);
}

/** Apple's client secret is a JWT signed with the team's key, valid for at
 * most six months; it is minted at startup and deploys refresh it. */
async function appleClientSecret(apple: NonNullable<AccountsConfig["apple"]>) {
  const key = await importPKCS8(apple.privateKey, "ES256");
  return new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: apple.keyId })
    .setIssuer(apple.teamId)
    .setSubject(apple.clientId)
    .setAudience("https://appleid.apple.com")
    .setIssuedAt()
    .setExpirationTime("150d")
    .sign(key);
}

/** The account mail path: Resend when configured; outside production, the
 * server log. Every message carries both its HTML and plain-text parts
 * (src/email/email.ts). */
export function accountEmailSender(
  config: Pick<AccountsConfig, "mail" | "production">,
) {
  const mailer = config.mail && new Resend(config.mail.apiKey);
  /** `idempotencyKey`: Resend sends a retry with the same key once (24 h). */
  return async function sendEmail(
    to: string,
    email: Email,
    options: { idempotencyKey?: string } = {},
  ) {
    const { subject, html, text } = deliverable(email);
    if (mailer) {
      const { error } = await mailer.emails.send(
        {
          from: config.mail!.from,
          to,
          subject,
          html,
          text,
        },
        options.idempotencyKey
          ? { idempotencyKey: options.idempotencyKey }
          : undefined,
      );
      if (error) throw new Error(`Email not sent: ${error.message}`);
    } else if (!config.production) {
      // Development: the subject and the links, the main action last.
      const links = text.match(/https?:\/\/\S+/g) ?? [];
      console.info(
        `[accounts] email to ${to}: ${subject}\n${links.join("\n")}`,
      );
    } else throw new Error("Email delivery is not configured");
  };
}

/** The one-link account mail path. Shared with operator scripts that send
 * account mail. */
export function accountMail(
  config: Pick<AccountsConfig, "mail" | "production" | "baseURL">,
): AccountMail {
  const sendEmail = accountEmailSender(config);
  return (to, message) => sendEmail(to, linkedEmail(config.baseURL, message));
}

/** AMP uses a provider only to sign in: it never calls the provider's API for
 * the parent afterwards, so the provider's access, refresh and ID tokens are
 * not stored. A copy of the database then holds none. */
function withoutProviderTokens<T extends Record<string, unknown>>(
  account: T,
): T {
  const kept = { ...account };
  for (const field of ["accessToken", "refreshToken", "idToken"])
    if (field in kept) (kept as Record<string, unknown>)[field] = null;
  return kept;
}

export async function createAccounts(pool: Pool, config: AccountsConfig) {
  const send = accountMail(config);
  const sendEmail = accountEmailSender(config);
  const methodsEnabled = {
    providers: enabledProviders(config),
    passwords: config.passwords,
  };
  /** Account mail that names what it is; every send and failure is logged. */
  const sendLogged = async (
    kind: string,
    user: { id: string; email: string },
    message: Email,
  ) => {
    try {
      await sendEmail(user.email, message);
      console.info(`[accounts] ${kind} email sent`, { userId: user.id });
    } catch (error) {
      console.error(`[accounts] ${kind} email not sent`, {
        userId: user.id,
        error,
      });
      throw error;
    }
  };
  /** The sign-up code: the one email that proves a new email-and-password
   * account's address, typed on the sign-up screen (any browser, any app's
   * webview; no link to open in the right one). Only the recipient and the
   * code go in, so the shared email layout can take it over whole. */
  const sendSignUpCode = async (to: string, code: string) => {
    const message = signUpCodeEmail({
      code,
      origin: config.baseURL,
      expiresInMinutes: SIGN_UP_CODE_SECONDS / 60,
    });
    try {
      await sendEmail(to, message);
      console.info("[accounts] sign-up code email sent");
    } catch (error) {
      console.error("[accounts] sign-up code email not sent", { error });
      throw error;
    }
  };
  // A code confirms a new email-and-password account's own address. It is
  // only ever made for whoever just proved that account's password: the
  // sign-up that created it (the user's `create` hook, never a repeat
  // sign-up of an existing address, which would hand its first registrant's
  // account to whoever typed the code) or a sign-in with its password
  // (`sendVerificationEmail` on `/sign-in/email`). Nothing else asks for one:
  // the plugin's own send endpoint is off (`disabledPaths`), and a confirmed
  // address is never signed in by a code (`beforeEmailVerification`).
  const codePlugin = emailOTP({
    otpLength: SIGN_UP_CODE_LENGTH,
    expiresIn: SIGN_UP_CODE_SECONDS,
    allowedAttempts: 5,
    storeOTP: "hashed",
    disableSignUp: true,
    sendVerificationOnSignUp: false,
    async sendVerificationOTP() {
      console.error(
        "[accounts] a sign-up code was asked for outside its flows",
      );
    },
  });
  /** Makes a fresh code for this unconfirmed address and mails it. A failure
   * is logged; signing in again with the password sends another. */
  const mailSignUpCode = async (email: string) => {
    try {
      const code = await auth.api.createVerificationOTP({
        body: { email, type: "email-verification" },
      });
      await sendSignUpCode(email, code);
    } catch (error) {
      console.error("[accounts] sign-up code not made or sent", { error });
    }
  };
  const { origin, hostname } = new URL(config.baseURL);
  const twoFactorPlugin = twoFactor({
    issuer: brand.name,
    schema: { twoFactor: { modelName: "amp_auth_two_factors" } },
  });
  const protectedTwoFactor = new Set([
    "/two-factor/enable",
    "/two-factor/disable",
    "/two-factor/generate-backup-codes",
    "/two-factor/verify-totp",
  ]);
  for (const [key, endpoint] of Object.entries(twoFactorPlugin.endpoints)) {
    if (protectedTwoFactor.has(endpoint.path))
      Object.assign(twoFactorPlugin.endpoints, {
        [key]: serializeSecurityEndpoint(endpoint),
      });
  }
  const passkeyPlugin = passkey({
    rpID: hostname,
    rpName: brand.name,
    origin,
    schema: { passkey: { modelName: "amp_auth_passkeys" } },
  });
  // A new parent can start with a passkey wherever confirmation email can be
  // delivered (the same condition as passwords).
  const signupPlugin = passkeySignup({
    enabled: config.passwords,
    rpID: hostname,
    rpName: brand.name,
    origin,
  });
  passkeyPlugin.endpoints.verifyPasskeyRegistration = serializeSecurityEndpoint(
    passkeyPlugin.endpoints.verifyPasskeyRegistration,
  );
  passkeyPlugin.endpoints.updatePasskey = serializeSecurityEndpoint(
    passkeyPlugin.endpoints.updatePasskey,
  );
  const appleOptions = config.apple
    ? {
        clientId: config.apple.clientId,
        clientSecret: await appleClientSecret(config.apple),
        ...(config.apple.bundleId && {
          appBundleIdentifier: config.apple.bundleId,
        }),
      }
    : undefined;
  const microsoftOptions = config.microsoft && {
    ...config.microsoft,
    // Shared family devices must offer a choice rather than reuse the last login.
    prompt: "select_account" as const,
    // The profile photo is not used; skip the extra Graph request.
    disableProfilePhoto: true,
    mapProfileToUser: (profile: Record<string, unknown>) => ({
      emailVerified: microsoftEmailVerified(profile),
    }),
  };
  const enroll = async (userId: string, headers?: Headers, path?: string) => {
    if (!config.parentFollowup) return;
    try {
      await completeSignup(pool, headers?.get("cookie"), userId, {
        "user-agent": headers?.get("user-agent"),
        "sec-gpc": headers?.get("sec-gpc"),
      });
      await markSignupVerified(pool, userId);
      const method = path?.startsWith("/callback/")
        ? path.slice("/callback/".length)
        : path?.includes("passkey")
          ? "passkey"
          : path === "/sign-up/email" || path === CODE_VERIFY_PATH
            ? "password"
            : null;
      if (
        method &&
        [
          "google",
          "microsoft",
          "github",
          "apple",
          "password",
          "passkey",
        ].includes(method)
      )
        await pool.query(
          "UPDATE amp_parent_followups SET signup_method=COALESCE(signup_method,$2) WHERE user_id=$1",
          [userId, method],
        );
    } catch {
      console.warn("Parent follow-up enrollment needs retry");
    }
  };
  const auth = betterAuth({
    appName: brand.name,
    baseURL: config.baseURL,
    basePath: "/api/auth",
    ...(({ secrets, legacySecret }) => ({
      secrets,
      ...(legacySecret && { secret: legacySecret }),
    }))(accountSecrets(config)),
    // Session tokens are stored as their hash (src/server/session-tokens.ts).
    database: accountsDatabase(pool, { hashOnWrite: true }),
    trustedOrigins: [
      ...config.trustedOrigins,
      ...(config.apple ? ["https://appleid.apple.com"] : []),
    ],
    user: { modelName: "amp_auth_users" },
    session: {
      modelName: "amp_auth_sessions",
      freshAge: SECURITY_FRESH_SECONDS,
      additionalFields: {
        ampMethodKind: {
          type: "string",
          required: false,
          input: false,
          returned: false,
        },
        ampMethodId: {
          type: "string",
          required: false,
          input: false,
          returned: false,
        },
        ampMethodProvider: {
          type: "string",
          required: false,
          input: false,
          returned: false,
        },
      },
    },
    verification: {
      modelName: "amp_auth_verifications",
      // A reset link's token is stored as its hash, so a copy of the
      // database cannot reset a password. Better Auth still finds a row
      // stored before this as issued. The prefix stays readable for
      // operators (`scripts/revoke-sessions.ts`); a value presented as a
      // token is always `reset-password:<token>`, so it never equals one.
      storeIdentifier: {
        default: "plain",
        overrides: {
          "reset-password:": {
            hash: async (identifier: string) =>
              `${RESET_HASH_PREFIX}${createHash("sha256").update(identifier, "utf8").digest("base64url")}`,
          },
        },
      },
    },
    account: {
      modelName: "amp_auth_accounts",
      additionalFields: {
        ampLinkSessionId: {
          type: "string",
          required: false,
          input: false,
          returned: false,
        },
      },
      // A provider identity links to an existing parent only when the
      // provider verified the email and the parent's own address is verified
      // (Better Auth checks both; no provider is "trusted" past that). The
      // account trigger (0023) also refuses identities the parent removed and
      // parents with an authenticator; they link explicitly from Security,
      // where a different email is allowed.
      accountLinking: {
        enabled: true,
        disableImplicitLinking: false,
        requireLocalEmailVerified: true,
        trustedProviders: [],
        allowDifferentEmails: true,
      },
    },
    emailAndPassword: {
      enabled: config.passwords,
      requireEmailVerification: config.production,
      minPasswordLength: 10,
      revokeSessionsOnPasswordReset: true,
      // A reset link proves the address. Before it was confirmed, anyone could
      // have added sign-in methods under it, so they go; the address is confirmed.
      onPasswordReset: async ({ user }) => {
        if (!user.emailVerified) await confirmByReset(pool, user.id);
      },
      // Without a password, the email says how the account signs in and
      // offers the link only as a way to add one.
      sendResetPassword: async ({ user, url }) => {
        const methods = await accountSignInMethods(
          pool,
          { userId: user.id },
          methodsEnabled,
        );
        const signIn = signInLink(
          config.baseURL,
          new URL(url).searchParams.get("callbackURL"),
        );
        await sendLogged(
          "password reset",
          user,
          resetPasswordEmail(brand.name, methods, signIn, url),
        );
      },
      // With confirmation required, signing up with a used address answers
      // like a new one and sends nothing by default. The owner gets an email
      // that names how the account actually signs in. A failure is logged and
      // never changes the response.
      onExistingUserSignUp: async ({ user }) => {
        let message;
        try {
          const methods = await accountSignInMethods(
            pool,
            { userId: user.id },
            methodsEnabled,
          );
          const from = (
            tryGetCurrentAuthEndpointContext() as
              { body?: { callbackURL?: unknown } } | undefined
          )?.body?.callbackURL;
          message = existingAccountEmail(brand.name, methods ?? [], {
            signIn: signInLink(config.baseURL, from),
            forgot: signInLink(config.baseURL, from, "/sign-in/forgot"),
          });
        } catch (error) {
          console.error("[accounts] existing-account email not sent", {
            userId: user.id,
            error,
          });
          return;
        }
        // sendLogged has already logged a failure.
        await sendLogged("existing-account", user, message).catch(() => {});
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session, context) => ({
            data: { ...session, ...(await sessionMethodAuthority(context)) },
          }),
          after: async (session, context) =>
            enroll(session.userId, context?.headers, context?.path),
        },
      },
      account: {
        create: {
          before: async (account, context) => {
            const sessionId = await accountLinkSession(account.userId, context);
            return {
              data: {
                ...withoutProviderTokens(account),
                ...(sessionId && { ampLinkSessionId: sessionId }),
              },
            };
          },
        },
        update: {
          before: async (account) => ({ data: withoutProviderTokens(account) }),
        },
      },
      user: {
        create: {
          before: async (user, context) => {
            if (providerSignupRefused(user, context?.path))
              throw new APIError("FORBIDDEN", {
                code: PROVIDER_EMAIL_UNVERIFIED,
                message: "The provider has not verified this email address.",
              });
            // A mailed school invitation or family approval link already
            // proved this address.
            const cookie = context?.headers?.get("cookie");
            if (
              !user.emailVerified &&
              ((await invitationProvesAddress(pool, user.email, cookie)) ||
                (await approvalProvesAddress(
                  pool,
                  user.email,
                  approvalSignupClaim(cookie),
                )))
            )
              return { data: { ...user, emailVerified: true } };
          },
          after: async (user, context) => {
            await recordActivation(pool, {
              accountId: `${ACCOUNT_PREFIX}${user.id}`,
              step: "account_created",
            });
            // A new email-and-password account: its code, typed on the
            // sign-up screen, confirms the address and signs in.
            if (
              config.production &&
              context?.path === "/sign-up/email" &&
              !user.emailVerified
            )
              await mailSignUpCode(user.email);
            await enroll(user.id, context?.headers, context?.path);
          },
        },
      },
    },
    emailVerification: {
      // A code confirms an unconfirmed address only (`codePlugin`); an
      // address already confirmed is never signed in by a code.
      beforeEmailVerification: async (user, request) => {
        if (
          user.emailVerified &&
          request &&
          new URL(request.url).pathname.endsWith(CODE_VERIFY_PATH)
        )
          throw new APIError("BAD_REQUEST", {
            code: "INVALID_OTP",
            message: "Invalid OTP",
          });
      },
      afterEmailVerification: async (user) => {
        if (config.parentFollowup) await markSignupVerified(pool, user.id);
      },
      // A new email-and-password account confirms its address with a code
      // typed on the sign-up screen (`codePlugin`), not a link; an
      // unconfirmed one that signs in asks for a fresh code there.
      sendOnSignUp: false,
      // A sign-in with the password: a fresh code (below).
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }, request) => {
        // A school invitation already confirmed it: no second mail.
        if (user.emailVerified) return;
        // An unconfirmed account signing in with its password: the code
        // form takes over in place, so it gets a code, not a link.
        if (request && new URL(request.url).pathname.endsWith("/sign-in/email"))
          return mailSignUpCode(user.email);
        const school =
          !(await isFamilyInvitee(pool, user.email)) &&
          (isSchoolSignup(request?.headers.get("cookie")) ||
            new URL(url).searchParams
              .get("callbackURL")
              ?.startsWith("/school") ||
            (await isSchoolStaff(pool, user.id)));
        await send(user.email, confirmationMessage(brand.name, school, url));
      },
    },
    socialProviders: {
      ...(config.google && {
        google: {
          ...config.google,
          prompt: "select_account",
          getUserInfo: rememberVerifiedProvider(google(config.google)),
        },
      }),
      ...(config.github && {
        github: {
          ...config.github,
          getUserInfo: rememberVerifiedProvider(github(config.github)),
        },
      }),
      ...(microsoftOptions && {
        microsoft: {
          ...microsoftOptions,
          getUserInfo: rememberVerifiedProvider(microsoft(microsoftOptions)),
        },
      }),
      ...(appleOptions && {
        apple: {
          ...appleOptions,
          getUserInfo: rememberVerifiedProvider(apple(appleOptions)),
        },
      }),
    },
    plugins: [
      accountSecurity(pool, config),
      bearer(),
      twoFactorPlugin,
      passkeyPlugin,
      signupPlugin,
      signInMethodLookup(pool, methodsEnabled),
      codePlugin,
    ],
    // The code plugin's other ways in (a code instead of a password, a code
    // reset, a code email change) are not AMP's sign-in methods.
    disabledPaths: [
      // AMP's Security screen signs out other sessions by its own route.
      // These would hand a client every session's token, or act on one.
      "/list-sessions",
      "/revoke-session",
      "/revoke-other-sessions",
      "/sign-in/email-otp",
      "/email-otp/send-verification-otp",
      "/email-otp/check-verification-otp",
      "/email-otp/request-password-reset",
      "/forget-password/email-otp",
      "/email-otp/reset-password",
      "/email-otp/request-email-change",
      "/email-otp/change-email",
    ],
    rateLimit: {
      enabled: true,
      storage: "memory",
      // These are per address and path, and a whole school shares an address,
      // so the defaults (3 sign-ins per 10 s) would lock out a class. Password
      // guessing is limited per account instead (`passwordAttemptsExhausted`).
      window: 60,
      max: 6000,
      customRules: {
        "/sign-in/social": { window: 60, max: 600 },
        "/sign-in/email": { window: 60, max: 300 },
        "/sign-up/email": { window: 60, max: 60 },
        // Each attempt says whether an email has an account; keep that slow.
        "/passkey-signup/options": { window: PASSKEY_SIGNUP_SECONDS, max: 10 },
        "/passkey-signup/verify": { window: PASSKEY_SIGNUP_SECONDS, max: 10 },
        "/sign-in-methods": { window: PASSKEY_SIGNUP_SECONDS, max: 10 },
        // A whole school or carrier can share an address; guessing is held
        // by the code's own five tries (`codePlugin`).
        "/email-otp/verify-email": { window: 60, max: 120 },
      },
    },
    // Internal failures reach clients as a generic 500; log the cause.
    onAPIError: {
      onError: (error) => console.error("[accounts] request failed", error),
    },
    advanced: {
      cookiePrefix: "amp",
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
      // Migrations (0016) define the schema; skip the startup catalog scan.
      database: { validateSchema: false },
    },
  });
  return { auth, config, send, sendEmail, pool };
}
export type Accounts = Awaited<ReturnType<typeof createAccounts>>;

/** A password reset on an unconfirmed parent confirms the address and removes
 * every passkey, provider login and session that predates it, under the parent
 * lock that sign-in also takes. Otherwise whoever created the account under
 * someone else's address would keep a way in after the owner recovers it. */
export async function confirmByReset(pool: Pool, userId: string) {
  const db = await pool.connect();
  let discard = false;
  try {
    await db.query("BEGIN");
    const parent = await db.query<{ emailVerified: boolean }>(
      'SELECT "emailVerified" FROM amp_auth_users WHERE id=$1 FOR UPDATE',
      [userId],
    );
    if (parent.rows[0] && !parent.rows[0].emailVerified) {
      await db.query('DELETE FROM amp_auth_passkeys WHERE "userId"=$1', [
        userId,
      ]);
      await db.query(
        `DELETE FROM amp_auth_accounts WHERE "userId"=$1 AND "providerId"<>'credential'`,
        [userId],
      );
      await db.query('DELETE FROM amp_auth_sessions WHERE "userId"=$1', [
        userId,
      ]);
      await db.query(
        'UPDATE amp_auth_users SET "emailVerified"=true, "updatedAt"=now() WHERE id=$1',
        [userId],
      );
    }
    await db.query("COMMIT");
  } catch (error) {
    try {
      await db.query("ROLLBACK");
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    db.release(discard);
  }
}

/** Resolves a request's session (cookie, or `Authorization: Bearer <session
 * token>`) to its parent account id. */
export function accountsAuth({ auth }: Accounts): Authenticator {
  return async (request) => {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });
    if (!session) throw new ApiError(401, "Sign in to continue");
    return `${ACCOUNT_PREFIX}${session.user.id}`;
  };
}

/** Mounts the account endpoints under /api/auth. Bodies are forwarded raw:
 * Apple posts its callback as a form, which Fastify does not parse. */
export async function registerAccountRoutes(
  app: FastifyInstance,
  { auth, config, pool }: Accounts,
  privacyAuthenticate?: Authenticator,
  /** `visits`: whether a visitor may answer before an account here
   * (server/visit/routes.ts); off unless said. */
  { visits = false }: { visits?: boolean } = {},
) {
  // Tells the browser which sign-in methods this deployment offers, and
  // whether Try it free answers before an account or goes to sign-up.
  app.get("/api/v1/auth-config", async () => ({
    mode: "accounts",
    visits,
    passwords: config.passwords,
    passkeySignup: config.passwords,
    parentFollowup: !!config.parentFollowup,
    providers: enabledProviders(config),
    ...(config.clever ? { clever: true } : {}),
    ...(config.clever && config.cleverDistrictSignupUrl
      ? { cleverDistrictSignupUrl: config.cleverDistrictSignupUrl }
      : {}),
  }));
  await app.register(async (scope) => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser(
      "*",
      { parseAs: "buffer" },
      (_request, body, done) => done(null, body),
    );
    scope.route({
      method: ["GET", "POST"],
      url: "/api/auth/*",
      config: {
        rateLimit: {
          // Students arriving at once have no session yet and share an address.
          max: (_request, key) => (isAnonymous(key) ? 600 : 60),
          timeWindow: "1 minute",
        },
      },
      handler: async (request, reply) => {
        const passwordSignIn =
          request.method === "POST" &&
          request.url.split("?")[0] === "/api/auth/sign-in/email";
        if (
          passwordSignIn &&
          passwordAttemptsExhausted(request.body as Buffer, request.ip)
        )
          return reply.code(429).send({
            error:
              "Too many wrong passwords for this account. Try again in 5 minutes.",
          });
        if (privacyAuthenticate && advertisingOptOut(request.headers)) {
          try {
            await privacyAuthenticate(request);
          } catch (error) {
            // Anonymous sign-in/signup requests have no account to withdraw.
            // Never take identity from their body or a URL parameter.
            if (!(
              error &&
              typeof error === "object" &&
              "statusCode" in error &&
              error.statusCode === 401
            ))
              return reply
                .code(503)
                .send({ error: "purchase_measurement_unavailable" });
          }
        }
        const headers = fromNodeHeaders(request.headers);
        headers.set(CLIENT_IP_HEADER, request.ip);
        const body =
          request.method === "GET" ? undefined : (request.body as Buffer);
        // Only the path and query are taken from the request line.
        const { pathname, search } = new URL(request.url, "http://local");
        const response = await auth.handler(
          new Request(new URL(pathname + search, config.baseURL), {
            method: request.method,
            headers,
            ...(body?.length ? { body: new Uint8Array(body) } : {}),
          }),
        );
        if (passwordSignIn && response.status === 401)
          recordWrongPassword(request.body as Buffer, request.ip);
        reply.status(response.status);
        response.headers.forEach((value, key) => {
          if (key !== "set-cookie" && key !== "content-length")
            reply.header(key, value);
        });
        const cookies = response.headers.getSetCookie();
        // A deliberate mailbox sign-in supersedes the school identity on this
        // shared browser. Ordinary get-session refreshes prove no new identity.
        if (
          response.headers.has("set-auth-token") &&
          pathname !== "/api/auth/get-session" &&
          requestCookie(request, PROVIDER_COOKIE)
        ) {
          await revokeProviderSession(pool, request);
          cookies.push(
            `${PROVIDER_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${config.production ? "; Secure" : ""}`,
            `${PROVIDER_HINT_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0${config.production ? "; Secure" : ""}`,
          );
        }
        if (cookies.length) reply.header("set-cookie", cookies);
        return reply.send(
          response.body ? Buffer.from(await response.arrayBuffer()) : null,
        );
      },
    });
  });
}
