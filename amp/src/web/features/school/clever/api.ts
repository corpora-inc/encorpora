import { jsonOrNull } from "../../../lib/report-error";
import { requestFetch } from "../../../lib/request-transport";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { plainName, timezone } from "../../../../schools/contracts";
import { AppError } from "../../../lib/AppError";
import { qk } from "../../../lib/keys";
export { cleverEnabled } from "./enabled";

export type ConnectionCredential = {
  token: string;
  accountId: string;
  onboarding?: boolean;
};
export const connectionStatusSchema = z.object({
  enabled: z.boolean(),
  signInUrl: z.literal("/api/v1/school/sso/clever/start"),
  districtSignupUrl: z.url().nullable(),
  existingSchools: z
    .array(z.object({ id: z.uuid(), name: z.string() }))
    .default([]),
  identity: z
    .object({
      districtId: z.string(),
      roles: z.array(z.string()),
      personId: z.string().nullable(),
      // Clever's names for the person and district, for display only.
      name: z.string().nullable().optional(),
      districtName: z.string().nullable().optional(),
    })
    .nullable(),
  connection: z
    .object({
      id: z.uuid(),
      orgId: z.uuid(),
      status: z.enum(["active", "disconnected"]),
      syncPaused: z.boolean().default(false),
      lastSyncAt: z.iso.datetime({ offset: true }).nullable(),
      launchDate: z.string().nullable(),
      lastError: z.string().nullable(),
      syncing: z.boolean(),
      syncState: z
        .enum(["queued", "delayed", "running", "retrying", "ready", "idle"])
        .optional(),
      syncRequestedAt: z.iso.datetime({ offset: true }).nullable().optional(),
      nextAttemptAt: z.iso.datetime({ offset: true }).nullable().optional(),
      lastAttemptAt: z.iso.datetime({ offset: true }).nullable().optional(),
      /** A sync asked for before this would be refused: no button until. */
      syncAvailableAt: z.iso.datetime({ offset: true }).nullable().optional(),
    })
    .nullable(),
  /** The district's agreement in force, for its administrator. */
  agreement: z
    .object({
      version: z.string(),
      signerName: z.string(),
      acceptedAt: z.string(),
    })
    .nullable()
    .default(null),
  requests: z.array(
    z.object({
      id: z.uuid(),
      method: z.enum(["clever", "anyschool"]),
      status: z.enum(["requested", "invited", "connected", "closed"]),
      createdAt: z.iso.datetime({ offset: true }),
    }),
  ),
});
export type ConnectionStatus = z.infer<typeof connectionStatusSchema>;
export const connectInstitutionSchema = z.strictObject({
  signerName: plainName,
  agreementVersion: z.string().max(40),
  authorized: z.literal(true),
  timezone,
  importNow: z.boolean().optional(),
});
const messages: Record<string, string> = {
  clever_account_link_required:
    "These staff records need a review. Contact support@corpora.inc.",
  clever_link_expired: "Linking Clever timed out. Sign in again and retry.",
  reauth_required: "Sign in again to link Clever to this account.",
  clever_identity_already_linked:
    "That Clever sign-in belongs to another AMP account. Use that account.",
  clever_sign_in_required: "Sign in with Clever to continue.",
  sign_in_required: "Your Clever session ended. Sign in with Clever again.",
  clever_district_admin_required:
    "A Clever district admin authorizes this connection.",
  clever_http_403:
    "Clever hasn’t shared this roster with AMP. Ask your Clever admin to check sharing.",
  district_not_authorized:
    "Your district hasn’t connected AMP in Clever yet. Ask your Clever admin.",
  clever_sync_already_running: "Your roster is already importing.",
  clever_sync_rate_limited: "Synced recently. Try again in 15 minutes.",
  clever_admin_required: "Only an AMP admin of the district can sync Clever.",
  clever_institution_agreement_required:
    "A district admin accepts the student data agreement first.",
  agreement_changed:
    "The agreement was just updated. Reload, read the new version, then accept it.",
  confirm_email: "Confirm your AMP email address first.",
  request_origin_invalid: "Open AMP in a new tab and try again.",
};
export function connectionError(code: string | null | undefined) {
  return code
    ? (messages[code] ?? "The roster didn’t finish importing. Try again.")
    : "";
}
/** An onboarding proof is deliberately isolated from ordinary app auth. A
 * rejected proof must never sign out or replace another account's session. */
async function connectionCall<T>(
  path: string,
  schema: z.ZodType<T>,
  credential: ConnectionCredential,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  if (
    credential.onboarding &&
    path !== "/clever/status" &&
    path !== "/clever/connect"
  )
    throw new AppError(
      "permission",
      "Sign in with Clever again to continue.",
      false,
    );
  let response: Response;
  try {
    response = await requestFetch(`/api/v1/school${path}`, {
      method: body === undefined ? "GET" : "POST",
      credentials: credential.onboarding ? "omit" : "same-origin",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(30_000)])
        : AbortSignal.timeout(30_000),
      headers: {
        Authorization: `Bearer ${credential.token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (signal?.aborted || error instanceof AppError) throw error;
    throw new AppError("network", "Check your connection and try again.", true);
  }
  const data: unknown = await jsonOrNull(response);
  if (!response.ok) {
    const code =
      data &&
      typeof data === "object" &&
      "error" in data &&
      typeof data.error === "string"
        ? data.error
        : "";
    throw new AppError(
      response.status === 401
        ? "authentication"
        : response.status === 403
          ? "permission"
          : response.status >= 500
            ? "unavailable"
            : "validation",
      messages[code] ??
        (response.status >= 500
          ? "Clever setup is unavailable. Try again in a moment."
          : "That didn’t go through. Try again."),
      response.status >= 500,
      response.headers.get("x-request-id"),
      code,
      response.status,
      null,
      { retryAfter: Number(response.headers.get("retry-after")) || 900 },
    );
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success)
    throw new AppError(
      "contract",
      "Clever setup didn’t load. Try again.",
      true,
    );
  return parsed.data;
}
export const connectionOptions = (credential: ConnectionCredential) =>
  queryOptions({
    queryKey: qk.account(
      credential.accountId,
      "school",
      "connection",
      credential.onboarding ? "onboarding" : "account",
    ),
    queryFn: ({ signal }) =>
      connectionCall(
        "/clever/status",
        connectionStatusSchema,
        credential,
        undefined,
        signal,
      ),
    retry: false,
    refetchInterval: (query) =>
      ["delayed", "retrying"].includes(
        query.state.data?.connection?.syncState ?? "",
      )
        ? 15000
        : query.state.data?.connection?.syncing ||
            (query.state.data?.connection?.status === "active" &&
              !query.state.data.connection.lastSyncAt &&
              !query.state.data.connection.lastError &&
              !query.state.data.connection.syncPaused)
          ? 3000
          : false,
  });
export const connectionApi = {
  link: (credential: ConnectionCredential) =>
    connectionCall(
      "/sso/clever/link",
      z.object({
        url: z.url().refine((value) => {
          const url = new URL(value);
          return (
            url.origin === "https://clever.com" &&
            url.pathname === "/oauth/authorize"
          );
        }),
      }),
      credential,
      {},
    ),
  connect: (
    credential: ConnectionCredential,
    body: z.infer<typeof connectInstitutionSchema>,
  ) =>
    connectionCall(
      "/clever/connect",
      z.object({
        connectionId: z.uuid(),
        orgId: z.uuid(),
        status: z.enum(["syncing", "ready_to_import"]),
      }),
      credential,
      connectInstitutionSchema.parse(body),
    ),
  sync: (credential: ConnectionCredential) =>
    connectionCall(
      "/clever/sync",
      z.object({ status: z.literal("syncing") }),
      credential,
      {},
    ),
  request: (
    credential: ConnectionCredential,
    body: {
      institutionName: string;
      contactEmail: string;
      method: "clever" | "anyschool";
      orgId?: string;
    },
  ) =>
    connectionCall(
      "/connection-requests",
      z.object({
        id: z.uuid(),
        status: z.enum(["requested", "invited", "connected", "closed"]),
        next: z.literal("provider_invitation"),
        manualStartUrl: z.literal("/school/start"),
      }),
      credential,
      body,
    ),
};
