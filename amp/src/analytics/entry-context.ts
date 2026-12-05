import * as z from "zod/mini";

export const REFERRER_CATEGORIES = [
  "direct",
  "search",
  "social",
  "email",
  "internal",
  "other",
] as const;
export const DEVICE_CLASSES = ["phone", "tablet", "desktop"] as const;
// Pure, so a bundle that reads only the categories (the open library's)
// leaves the schemas, and zod, out.
const label = /* @__PURE__ */ z
  .string()
  .check(
    /* @__PURE__ */ z.trim(),
    /* @__PURE__ */ z.toLowerCase(),
    /* @__PURE__ */ z.regex(/^[a-z0-9._~-]{1,64}$/),
  );
export const entryContextSchema = /* @__PURE__ */ z.strictObject({
  utmSource: /* @__PURE__ */ z.optional(label),
  utmMedium: /* @__PURE__ */ z.optional(label),
  utmCampaign: /* @__PURE__ */ z.optional(label),
  utmContent: /* @__PURE__ */ z.optional(label),
  referrer: /* @__PURE__ */ z.enum(REFERRER_CATEGORIES),
  device: /* @__PURE__ */ z.enum(DEVICE_CLASSES),
});
export type EntryContext = z.infer<typeof entryContextSchema>;

/** Keep only a category; no referring URL is retained. */
export function referrerCategory(
  referrer: string,
  ownHost: string,
): EntryContext["referrer"] {
  if (!referrer) return "direct";
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return "other";
  }
  if (
    host === ownHost.toLowerCase() ||
    host === "corpora.inc" ||
    host.endsWith(".corpora.inc")
  )
    return "internal";
  if (/(^|\.)(mail\.google|outlook\.live|mail\.yahoo)\./.test(host))
    return "email";
  if (
    /(^|\.)(google|bing|duckduckgo|yahoo|baidu|yandex|ecosia|brave)\./.test(
      host,
    )
  )
    return "search";
  if (
    /(^|\.)(facebook|instagram|t|x|twitter|linkedin|pinterest|reddit|youtube|tiktok|threads)\.(com|co|net)$/.test(
      host,
    )
  )
    return "social";
  return "other";
}
export function deviceClass(
  width: number,
  coarse: boolean,
): EntryContext["device"] {
  return width < 600 ? "phone" : coarse && width < 1100 ? "tablet" : "desktop";
}
export function entryContext(input: {
  search: string;
  hostname: string;
  referrer: string;
  width: number;
  coarse: boolean;
}): EntryContext {
  const query = new URLSearchParams(input.search);
  const clean = (name: string) => {
    const parsed = label.safeParse(query.get(name));
    return parsed.success ? parsed.data : undefined;
  };
  return {
    utmSource: clean("utm_source"),
    utmMedium: clean("utm_medium"),
    utmCampaign: clean("utm_campaign"),
    utmContent: clean("utm_content"),
    referrer: referrerCategory(input.referrer, input.hostname),
    device: deviceClass(input.width, input.coarse),
  };
}
