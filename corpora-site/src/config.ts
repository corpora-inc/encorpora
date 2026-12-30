import { readFile } from "node:fs/promises";
import { z } from "zod";
import {
  FUNDING_GUIDE_SLUG,
  FUNDING_GUIDE_SLUG_MAX,
} from "../../amp/src/advertising/landing-paths.js";
const text = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine((v) => !/[\u0000-\u001f\u007f]/.test(v));
const https = z.url().refine((v) => {
  const u = new URL(v);
  return u.protocol === "https:" && !u.username && !u.password;
});
const minor = z.number().int().positive().max(100_000_000);
const route = z.strictObject({
  state: z.string().regex(/^[A-Z]{2}$/),
  program: text,
  kind: z.enum([
    "marketplace",
    "classwallet-direct-pay",
    "reimbursement",
    "tax-benefit",
    "school-purchase",
    "information",
  ]),
  instructions: text,
  sourceUrl: https,
  reviewedUntil: z.iso.date(),
  page: z
    .strictObject({
      // The same rule the AMP server checks a guide's landing page by.
      slug: z.string().regex(FUNDING_GUIDE_SLUG).max(FUNDING_GUIDE_SLUG_MAX),
      summary: text.max(240),
      presentation: z
        .strictObject({
          headline: text.max(160),
          statusLabel: text.max(100),
          actionLabel: text.max(80),
          actionSubject: text.max(160),
          invoiceForm: z.enum(["arkansas-efa", "new-hampshire-efa", "arizona-esa"]).optional(),
        })
        .optional(),
      eligibility: text,
      ampStatus: text,
      steps: z.array(text).min(1).max(8),
      receiptChecklist: z.array(text).min(1).max(12),
      restrictions: z.array(text).max(8).default([]),
      questions: z
        .array(z.strictObject({ question: text, answer: text }))
        .max(8)
        .default([]),
      sources: z
        .array(z.strictObject({ title: text, url: https }))
        .min(1)
        .max(8),
      reviewedOn: z.iso.date(),
    })
    .optional(),
});
export const configSchema = z
  .strictObject({
    mode: z.enum(["preview", "production"]).default("preview"),
    siteUrl: https
      .refine((value) => {
        const u = new URL(value);
        return u.pathname === "/" && !u.search && !u.hash;
      }, "Site URL must be an origin")
      .transform((value) => new URL(value).origin)
      .optional(),
    appUrl: https.optional(),
    supportEmail: z.email().optional(),
    operator: z
      .strictObject({ legalName: text, postalAddress: text, telephone: text })
      .optional(),
    privacy: z
      .strictObject({
        retention: text,
        placementBasis: text,
        providers: z
          .array(z.strictObject({ name: text, purpose: text, retention: text }))
          .min(1)
          .max(30),
      })
      .optional(),
    legalReviewed: z.boolean().default(false),
    plans: z
      .array(
        z.strictObject({
          interval: z.enum(["year", "month"]),
          amountMinor: z.number().int().positive().max(100_000_000),
          currency: z.string().regex(/^[A-Z]{3}$/),
          renews: z.boolean(),
        }),
      )
      .max(2)
      .default([]),
    funding: z.array(route).max(100).default([]),
    // The Corpora Command list. Its page exists only when this is set.
    command: z
      .strictObject({
        currency: z.literal("USD"),
        listYear: z.number().int().min(2026).max(2100),
        // No longer shown: the page gives no delivery date, which would go
        // stale. Accepted so a configuration that still carries it builds.
        firstDeliveries: text.max(40).optional(),
        openPerPageMinor: minor,
        privatePerPageMinor: minor,
        // Source pages built into courses as part of the first year's licence,
        // once: the buyer's own material, and public material.
        includedPrivatePages: z.number().int().min(0).max(1_000_000),
        includedOpenPages: z.number().int().min(0).max(1_000_000),
        // A purchasing limit some buyers work under, named beside a first
        // order that falls below it. Its source is named with it.
        purchaseLimit: z.strictObject({ amountMinor: minor, name: text.max(80), source: text.max(40) }).optional(),
        // Per learner per year, in bands like a progressive tax: each rate
        // applies only to the learners inside its band. `learners` is the
        // band's width; the last band has none and runs without end.
        learnerBands: z
          .array(z.strictObject({ learners: z.number().int().positive().max(10_000_000).optional(), perLearnerMinor: minor }))
          .min(1)
          .max(6),
        licenceMinimumMinor: minor,
      })
      .optional(),
    discovery: z.strictObject({
      indexNowKey: z.string().regex(/^[A-Za-z0-9-]{8,128}$/).optional(),
      googleSiteVerification: z.string().regex(/^[A-Za-z0-9_-]{10,200}$/).optional(),
      bingSiteVerification: z.string().regex(/^[A-Za-z0-9_-]{10,200}$/).optional(),
    }).optional(),
  })
  .superRefine((value, ctx) => {
    const slugs = value.funding.flatMap((r) => (r.page ? [r.page.slug] : []));
    if (new Set(slugs).size !== slugs.length)
      ctx.addIssue({ code: "custom", message: "Duplicate funding page slug" });
    for (const [i, r] of value.funding.entries())
      if (r.page && r.page.reviewedOn > r.reviewedUntil)
        ctx.addIssue({
          code: "custom",
          path: ["funding", i],
          message: "Funding review date is after expiry",
        });
    for (const [i, r] of value.funding.entries()) {
      const form = r.page?.presentation?.invoiceForm;
      if (form && (!value.appUrl || r.page?.slug !== form ||
          r.state !== ({ "arkansas-efa": "AR", "new-hampshire-efa": "NH", "arizona-esa": "AZ" } as const)[form]))
        ctx.addIssue({ code: "custom", path: ["funding", i], message: "Invoice form requires an app URL and matching state/program page" });
    }
    if (new Set(value.plans.map((p) => p.interval)).size !== value.plans.length)
      ctx.addIssue({ code: "custom", message: "Duplicate plan interval" });
    if (value.command) {
      const { learnerBands: bands, licenceMinimumMinor: least } = value.command;
      const first = bands[0]!;
      if (
        !value.supportEmail ||
        bands.some((band, i) => (band.learners === undefined) !== (i === bands.length - 1)) ||
        bands.some((band, i) => i > 0 && band.perLearnerMinor > bands[i - 1]!.perLearnerMinor) ||
        least % first.perLearnerMinor !== 0 ||
        least / first.perLearnerMinor > (first.learners ?? Infinity)
      )
        ctx.addIssue({ code: "custom", path: ["command"], message: "Command prices need a contact address, bands whose rates never rise with only the last one open-ended, and a minimum that is a whole number of learners inside the first band" });
    }
    if (
      value.mode === "production" &&
      (!value.siteUrl ||
        !value.appUrl ||
        !value.supportEmail ||
        !value.operator ||
        !value.privacy ||
        !value.legalReviewed)
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Production requires app/site URLs, operator contacts and reviewed legal text",
      });
  });
export type SiteConfig = z.infer<typeof configSchema>;
/** The build's date (UTC), the day guidance reviews are judged against:
 * read once, so the warnings and every page of one build agree. */
let day: string | undefined;
export const buildDay = () => (day ??= new Date().toISOString().slice(0, 10));
/** A route whose `reviewedUntil` has passed. It still publishes: its pages
 * say when the guidance was last reviewed instead of claiming it is valid. */
export const reviewExpired = (
  route: Pick<SiteConfig["funding"][number], "reviewedUntil">,
  today = buildDay(),
) => route.reviewedUntil < today;
export async function loadConfig(
  path = process.env.CORPORA_SITE_CONFIG,
): Promise<SiteConfig> {
  const config = configSchema.parse(
    path ? JSON.parse(await readFile(path, "utf8")) : {},
  );
  const today = buildDay();
  if (config.funding.some((r) => r.page && r.page.reviewedOn > today))
    throw new Error("Funding guidance review is in the future");
  // An expired review never stops the site publishing; each one is loud.
  for (const route of config.funding.filter((r) => reviewExpired(r, today))) {
    const entry = `${route.state} ${route.program}, reviewed until ${route.reviewedUntil}`;
    console.warn(`Funding guidance review expired: ${entry}`);
    if (process.env.GITHUB_ACTIONS)
      console.log(
        `::warning title=Funding guidance review expired::${entry.replaceAll("%", "%25")}`,
      );
  }
  return config;
}
export function formatPrice(plan: SiteConfig["plans"][number]) {
  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: plan.currency,
  });
  if (formatter.resolvedOptions().maximumFractionDigits !== 2)
    throw new Error("Only two-decimal currencies are supported");
  return formatter.format(plan.amountMinor / 100);
}
