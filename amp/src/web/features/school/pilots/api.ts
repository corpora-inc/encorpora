import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import {
  buyerHandoffSchema,
  pilotStateSchema,
  schoolPurchaseSchema,
  startSchoolClassSchema,
  startSchoolSchema,
  type StartSchool,
  type StartSchoolClass,
} from "../../../../schools/pilot-contracts";
import type { AuthSession } from "../../../auth";
import { qk } from "../../../lib/keys";
import { call, keyFor, orgOptions, pilotOptions, preload } from "../core-api";
import { absoluteBuyerUrl } from "./buyer-url";
const buyerUrlSchema = z.string().transform((value, context) => {
  try {
    return absoluteBuyerUrl(value, window.location.origin);
  } catch (error) {
    console.warn(
      "The buyer link from the server isn’t one AMP can open",
      error,
    );
    context.addIssue({ code: "custom", message: "Invalid buyer link" });
    return z.NEVER;
  }
});

const classAuthorizationSchema = z.object({
  authorization: z
    .object({
      signerName: z.string(),
      signerTitle: z.string().nullable(),
      acceptedAt: z.string(),
      version: z.string(),
    })
    .nullable(),
  /** The school's or district's agreement in force: it covers a new class. */
  institution: z.object({ acceptedAt: z.string() }).nullable().default(null),
});
export const classAuthorizationOptions = (
  session: AuthSession,
  orgId: string,
) =>
  queryOptions({
    queryKey: keyFor(session, "org", orgId, "class-authorization"),
    queryFn: ({ signal }) =>
      call(
        `/orgs/${orgId}/class-authorization`,
        classAuthorizationSchema,
        session,
        { signal },
      ),
  });
// A class's pilot is the shell's (core-api.ts).
export { pilotOptions } from "../core-api";
export async function preloadClassPilot(
  session: AuthSession,
  orgId: string,
  classId: string,
) {
  const org = (await preload(orgOptions(session, orgId))) as
    | { kind?: string; demo?: boolean; teaches?: string[]; can?: string[] }
    | undefined;
  // As `useClassAccess`: only for someone the server lets read it.
  if (
    org?.kind === "school" &&
    !org.demo &&
    (org.teaches?.includes(classId) || org.can?.includes("pilot.read"))
  )
    await preload(pilotOptions(session, classId));
}
const purchaseRequestSchema = z.object({
  request: z
    .object({
      id: z.uuid(),
      url: buyerUrlSchema,
      classIds: z.array(z.uuid()),
      seats: z.number().int(),
      note: z.string(),
      status: z.string(),
      createdAt: z.string(),
      expiresAt: z.string(),
      canEdit: z.boolean().default(false),
    })
    .nullable(),
});
/** The class's open buyer link, so it survives a refresh and is never
 * made twice. */
export const purchaseRequestOptions = (session: AuthSession, classId: string) =>
  queryOptions({
    queryKey: keyFor(session, "class", classId, "purchase-request"),
    queryFn: ({ signal }) =>
      call(
        `/classes/${classId}/purchase-request`,
        purchaseRequestSchema,
        session,
        { signal },
      ),
  });
export const buyerOptions = (token: string) =>
  queryOptions({
    // The same for anyone holding the token: no account's data.
    queryKey: qk.account(null, "school", "buyer", token),
    queryFn: ({ signal }) =>
      call("/buyer", buyerHandoffSchema, null, {
        signal,
        body: { token },
      }),
    retry: false,
  });
export const pilotApi = {
  start: (session: AuthSession, body: StartSchoolClass) =>
    call("/start", z.object({ orgId: z.uuid(), classId: z.uuid() }), session, {
      body: startSchoolClassSchema.parse(body),
    }),
  startSchool: (session: AuthSession, body: StartSchool) =>
    call("/start-school", z.object({ orgId: z.uuid() }), session, {
      body: startSchoolSchema.parse(body),
    }),
  activate: (session: AuthSession, classId: string) =>
    call(`/classes/${classId}/pilot/activate`, pilotStateSchema, session, {
      body: {},
    }),
  authorize: (
    session: AuthSession,
    classId: string,
    body: {
      version: string;
      signerName: string;
      authorized: true;
    },
  ) =>
    call(
      `/classes/${classId}/authorization`,
      z.object({ classId: z.uuid() }),
      session,
      { body },
    ),
  purchase: (
    session: AuthSession,
    body: z.infer<typeof schoolPurchaseSchema>,
  ) =>
    call(
      "/purchase-requests",
      z.object({ id: z.uuid(), url: buyerUrlSchema }),
      session,
      { body: schoolPurchaseSchema.parse(body) },
    ),
};
