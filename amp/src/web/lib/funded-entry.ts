import { setupSteps } from "../features/school/paths";
import { appReturn } from "../features/spaces/returns";
import { carriedLink } from "./link-carry";
import { returnTarget } from "./return-to";
import {
  isPitchEntry,
  signupEntrySchema,
  type SignupIntent,
} from "../../parent-followup/contracts";
import { z } from "zod";
import {
  CAMPAIGN_NAMES,
  CAMPAIGN_PROGRAMS,
  CAMPAIGN_MEDIA,
  CAMPAIGN_SOURCES,
  CAMPAIGN_CREATIVES,
} from "../../analytics/campaign";

/** `fund`: what the program's account is called ("your EFA balance").
 * Refund terms come from each program's offer (`refundPolicy`). */
export const fundedPrograms = {
  "arkansas-efa": {
    slug: "arkansas-efa",
    path: "/purchase/arkansas-efa",
    id: "ar-efa",
    jurisdiction: "AR",
    name: "Arkansas EFA",
    fund: "EFA",
    helpUrl: "https://corpora.inc/esa/arkansas-efa/",
  },
  "new-hampshire-efa": {
    slug: "new-hampshire-efa",
    path: "/purchase/new-hampshire-efa",
    id: "nh-efa",
    jurisdiction: "NH",
    name: "New Hampshire EFA",
    fund: "EFA",
    helpUrl: "https://corpora.inc/esa/new-hampshire-efa/",
  },
  "arizona-esa": {
    slug: "arizona-esa",
    path: "/purchase/arizona-esa",
    id: "az-esa",
    jurisdiction: "AZ",
    name: "Arizona ESA",
    fund: "ESA",
    helpUrl: "https://corpora.inc/esa/arizona-esa/",
  },
} as const;
export type FundedProgramSlug = keyof typeof fundedPrograms;
export type FundedProgram = (typeof fundedPrograms)[FundedProgramSlug];
export type FundedPath = FundedProgram["path"];
export const fundedPath = fundedPrograms["arkansas-efa"].path;
export const fundedReturnSchema = z.enum([
  "arkansas-efa",
  "new-hampshire-efa",
  "arizona-esa",
]);
export function isFundedReturn(value: unknown): value is FundedProgramSlug {
  return typeof value === "string" && Object.hasOwn(fundedPrograms, value);
}
export function fundedProgramForPath(path: string): FundedProgram | undefined {
  return Object.values(fundedPrograms).find((program) => program.path === path);
}
const labels = z.object({
  utm_campaign: z.enum(CAMPAIGN_NAMES),
  utm_source: z.enum(CAMPAIGN_SOURCES),
  utm_medium: z.enum(CAMPAIGN_MEDIA),
  utm_content: z.enum(CAMPAIGN_CREATIVES).optional().catch(undefined),
});
export type CampaignSearch = Partial<z.infer<typeof labels>>;
export type FundedSearch = CampaignSearch & {
  return?:
    | "security"
    | "access"
    | "free-practice"
    | "school"
    | "school-invite"
    | "family-approval"
    | "billing"
    | FundedProgramSlug;
  program?: "ar-efa" | "az-esa" | "nh-efa";
  entry?: SignupIntent["entry"];
  next?: string;
};
/** A school's own setup steps, which a sign-in must come back to (an
 * invitation's `/school/new?org=…`). Only each step's own fields, each
 * validated: an org or district id, a setup step, `manage=1`. Nothing else
 * in the query, and never a fragment. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SETUP_STEPS: readonly string[] = setupSteps;
const schoolStep = (value: unknown) => {
  if (typeof value !== "string" || value.length > 2048) return undefined;
  let url: URL;
  try {
    url = new URL(value, "https://amp.invalid");
  } catch (error) {
    console.warn(
      "AMP: ignored a school setup return that isn’t an address",
      error,
    );
    return undefined;
  }
  if (url.origin !== "https://amp.invalid") return undefined;
  const step = /^\/school\/(new|start|start\/school|connect|adopt)$/.exec(
    url.pathname,
  )?.[1];
  if (!step || !value.startsWith("/school/")) return undefined;
  const kept = new URLSearchParams();
  const org = url.searchParams.get("org");
  if ((step === "new" || step === "start") && org && UUID.test(org))
    kept.set("org", org);
  const at = url.searchParams.get("step");
  if (step === "new" && at && SETUP_STEPS.includes(at)) kept.set("step", at);
  const district = url.searchParams.get("district");
  if (step === "adopt" && district && UUID.test(district))
    kept.set("district", district);
  if (step === "adopt" && url.searchParams.get("manage") === "1")
    kept.set("manage", "1");
  const query = kept.toString();
  return query ? `${url.pathname}?${query}` : url.pathname;
};
/** Where a sign-in continues: any place, by the one return contract
 * (`appReturn`), or a school's own setup step. */
export const safeSchoolPath = (value: unknown) =>
  appReturn(value) ?? schoolStep(value);

export function measurementOptOut() {
  if (typeof navigator === "undefined") return false;
  const privacy = navigator as Navigator & { globalPrivacyControl?: boolean };
  return privacy.globalPrivacyControl === true;
}

/** Fixed labels only. No visitor, click, account or learner identifier. */
export function campaignSearch(
  search: Record<string, unknown>,
  optedOut = measurementOptOut(),
): CampaignSearch {
  const parsed = labels.safeParse(search);
  if (optedOut || !parsed.success) return {};
  const { utm_content, ...required } = parsed.data;
  return { ...required, ...(utm_content ? { utm_content } : {}) };
}

/** Only allowlisted internal destinations can survive authentication. */
export function continuationSearch(
  search: Record<string, unknown>,
): FundedSearch {
  return {
    ...campaignSearch(search),
    // An ad entry label is measurement; a pitch choice is where the parent
    // asked to go, so it survives a privacy preference.
    ...(isPitchEntry(search.entry) ||
    (signupEntrySchema.safeParse(search.entry).success && !measurementOptOut())
      ? { entry: signupEntrySchema.parse(search.entry) }
      : {}),
    ...(search.program === "ar-efa" ||
    search.program === "az-esa" ||
    search.program === "nh-efa"
      ? { program: search.program }
      : {}),
    ...(search.return === "security" ||
    search.return === "access" ||
    search.return === "free-practice" ||
    search.return === "school" ||
    search.return === "school-invite" ||
    search.return === "family-approval" ||
    search.return === "billing" ||
    isFundedReturn(search.return)
      ? { return: search.return }
      : {}),
    // Deleting the account asks for a fresh sign-in, then returns to its
    // overlay (app/account-overlays.tsx); its older addresses return there
    // too.
    ...(search.return === "security" &&
    [
      "/account/delete-account",
      "/account/security/delete",
      "/family/security/delete",
    ].includes(returnTarget(search.next) ?? "")
      ? { next: "/account/delete-account" }
      : {}),
    // A signed-out visit to any place (a family, a class, a school) signs
    // in and comes back to it, by the one return contract.
    ...(search.return === "school" && safeSchoolPath(search.next)
      ? { next: safeSchoolPath(search.next) }
      : {}),
  };
}

/** What an address may carry that is the visitor's arrival, not the
 * sign-in gate's way back: the tab keeps it (lib/program-choice.ts). */
export const ARRIVAL_KEYS = [
  "entry",
  "plan",
  "program",
  "utm_campaign",
  "utm_source",
  "utm_medium",
  "utm_content",
] as const;

/** Whether an address carries an arrival (an ad's, an older sign-up link's,
 * another browser's handoff) for the tab to keep. */
export function carriesArrival(search: Record<string, unknown>) {
  return (
    ARRIVAL_KEYS.some((key) => search[key] !== undefined) ||
    search.return === "free-practice"
  );
}

/** The sign-in gate's own continuation (a school, an invitation, a funded
 * purchase, security): `continuationSearch` without the arrival, which the
 * tab keeps instead of the address. */
export function gateContinuation(
  search: Record<string, unknown>,
): FundedSearch {
  const kept: FundedSearch = { ...continuationSearch(search) };
  for (const key of ARRIVAL_KEYS) delete (kept as Record<string, unknown>)[key];
  if (kept.return === "free-practice") delete kept.return;
  return kept;
}

export function continuationUrl(
  search: Record<string, unknown>,
  fallback = "/",
) {
  const safe = continuationSearch(search);
  if (safe.return === "security") return safe.next ?? "/account/security";
  if (safe.return === "school") return safe.next ?? "/school";
  // A link carried across sign-in on this device (lib/link-carry.ts). Its
  // token goes only in the fragment, never a query string a server or report
  // could see.
  if (safe.return === "school-invite") {
    const invite = carriedLink("/school/invite");
    return `/school/invite${invite ? `#${invite}` : ""}`;
  }
  if (safe.return === "family-approval") {
    const approval = carriedLink("/family/approve");
    return `/family/approve${approval ? `#${approval}` : ""}`;
  }
  const path =
    safe.return === "free-practice"
      ? "/"
      : safe.return === "access"
        ? "/access"
        : safe.return === "billing"
          ? "/account/billing"
          : isFundedReturn(safe.return)
            ? fundedPrograms[safe.return].path
            : fallback;
  const params = new URLSearchParams({
    ...campaignSearch(safe),
    ...(safe.program ? { program: safe.program } : {}),
    ...(safe.entry ? { entry: safe.entry } : {}),
  } as Record<string, string>);
  return path + (params.size ? `?${params}` : "");
}

/** Moving authentication to another browser must establish its own invitation
 * state first. Carry only a complete token/optional proof in the canonical
 * link's fragment; never put bearer values in the query string. */
export function browserHandoffUrl(href: string) {
  const current = new URL(href);
  const target = current.searchParams.get("return");
  if (target !== "school-invite" && target !== "family-approval") return href;
  const continuation = continuationUrl({ return: target });
  const fragment = continuation.slice(continuation.indexOf("#") + 1);
  if (!fragment || !/^[A-Za-z0-9_-]{43}(\.[A-Za-z0-9_-]{43})?$/.test(fragment))
    return href;
  return new URL(continuation, current.origin).href;
}

/** Recheck privacy at the moment the parent prepares the financial request. */
export function fundedAttribution(
  search: Record<string, unknown>,
  program?: { programId: string; jurisdiction: string },
) {
  const safe = campaignSearch(search);
  if (
    program &&
    (!safe.utm_campaign ||
      CAMPAIGN_PROGRAMS[safe.utm_campaign].programId !== program.programId ||
      CAMPAIGN_PROGRAMS[safe.utm_campaign].state !== program.jurisdiction)
  )
    return undefined;
  return safe.utm_campaign && safe.utm_source && safe.utm_medium
    ? {
        campaign: safe.utm_campaign,
        source: safe.utm_source,
        medium: safe.utm_medium,
        ...(safe.utm_content ? { creative: safe.utm_content } : {}),
      }
    : undefined;
}

const pendingPrefix = "amp.pending-funded-purchase.";
const pendingLifetime = 7 * 24 * 60 * 60 * 1000;
const pendingSchema = z.strictObject({
  expiresAt: z.number().finite(),
  destination: fundedReturnSchema.optional(),
  labels: labels.partial(),
});

/** A pending parent purchase, scoped to the authenticated account on this device.
 * Needed when the two consent emails open new tabs. Never holds a consent token. */
export function rememberFundedPurchase(
  accountId: string,
  search: Record<string, unknown>,
) {
  try {
    localStorage.setItem(
      pendingPrefix + accountId,
      JSON.stringify({
        expiresAt: Date.now() + pendingLifetime,
        destination: isFundedReturn(search.return)
          ? search.return
          : "arkansas-efa",
        labels: campaignSearch(search),
      }),
    );
  } catch (error) {
    // The current tab's URL still supports continuation.
    console.warn("AMP: the funded purchase wasn’t kept on this device", error);
  }
}

export function forgetFundedPurchase(accountId: string) {
  try {
    localStorage.removeItem(pendingPrefix + accountId);
  } catch (error) {
    console.warn(
      "AMP: the funded purchase wasn’t cleared on this device",
      error,
    );
  }
}

/** The funded program this account's pending purchase is for, on this
 * device, or null. */
export function fundedReturnOf(accountId: string): FundedProgramSlug | null {
  try {
    const raw = localStorage.getItem(pendingPrefix + accountId);
    if (!raw) return null;
    const parsed = pendingSchema.safeParse(JSON.parse(raw));
    if (
      !parsed.success ||
      parsed.data.expiresAt <= Date.now() ||
      parsed.data.expiresAt > Date.now() + pendingLifetime
    )
      return null;
    return parsed.data.destination ?? "arkansas-efa";
  } catch (error) {
    console.warn("The pending funded purchase couldn’t be read", error);
    return null;
  }
}

/**
 * The funded program an account's first-run steps (`/start/…`) are for. The
 * address names it on arrival (a sign-in's continuation, a funding page's
 * "Set up learner"), which is kept for the account on this device; the next
 * steps are plain paths and read it back. False when there is none.
 */
export function fundedSetup(
  accountId: string,
  search: Record<string, unknown>,
): FundedProgramSlug | false {
  if (isFundedReturn(search.return)) {
    rememberFundedPurchase(accountId, search);
    return search.return;
  }
  return fundedReturnOf(accountId) ?? false;
}

/**
 * A funded program's purchase for an account with no learner yet: its first
 * run (who's learning, then the birth year), kept for the account
 * (`fundedSetup`), which ends on the program's tab of the new learner's pay
 * overlay, where an invoice the account already has is used.
 */
export function fundedFirstRun(
  accountId: string,
  program: FundedProgramSlug,
): "/start/name" {
  if (fundedReturnOf(accountId) !== program)
    rememberFundedPurchase(accountId, { return: program });
  return "/start/name";
}

export function pendingFundedPurchase(accountId: string): string | null {
  try {
    const raw = localStorage.getItem(pendingPrefix + accountId);
    if (!raw) return null;
    const parsed = pendingSchema.safeParse(JSON.parse(raw));
    if (
      !parsed.success ||
      parsed.data.expiresAt <= Date.now() ||
      parsed.data.expiresAt > Date.now() + pendingLifetime
    ) {
      forgetFundedPurchase(accountId);
      return null;
    }
    const safe = campaignSearch(parsed.data.labels);
    // Honor a privacy preference changed after the purchase flow began.
    localStorage.setItem(
      pendingPrefix + accountId,
      JSON.stringify({ ...parsed.data, labels: safe }),
    );
    return continuationUrl({
      ...safe,
      return: parsed.data.destination ?? "arkansas-efa",
    });
  } catch (error) {
    console.warn("AMP: the funded purchase on this device wasn’t read", error);
    return null;
  }
}
