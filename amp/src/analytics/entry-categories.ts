/**
 * Where a visit came from and on what, as closed categories: no referring
 * URL and no screen size is kept. No imports: the open library's small
 * script uses them (src/library/collect.ts); entry-context.ts validates.
 */
export const REFERRER_CATEGORIES = [
  "direct",
  "search",
  "social",
  "email",
  "internal",
  "other",
] as const;
export const DEVICE_CLASSES = ["phone", "tablet", "desktop"] as const;
export type ReferrerCategory = (typeof REFERRER_CATEGORIES)[number];
export type DeviceClass = (typeof DEVICE_CLASSES)[number];

/** Keep only a category; no referring URL is retained. */
export function referrerCategory(
  referrer: string,
  ownHost: string,
): ReferrerCategory {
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
): DeviceClass {
  return width < 600 ? "phone" : coarse && width < 1100 ? "tablet" : "desktop";
}
