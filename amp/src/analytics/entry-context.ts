import * as z from "zod/mini";
import {
  DEVICE_CLASSES,
  REFERRER_CATEGORIES,
  deviceClass,
  referrerCategory,
} from "./entry-categories.js";
export {
  DEVICE_CLASSES,
  REFERRER_CATEGORIES,
  deviceClass,
  referrerCategory,
} from "./entry-categories.js";
const label = z.string().check(z.trim(), z.toLowerCase(), z.regex(/^[a-z0-9._~-]{1,64}$/));
export const entryContextSchema = z.strictObject({
  utmSource: z.optional(label),
  utmMedium: z.optional(label),
  utmCampaign: z.optional(label),
  utmContent: z.optional(label),
  referrer: z.enum(REFERRER_CATEGORIES),
  device: z.enum(DEVICE_CLASSES),
});
export type EntryContext = z.infer<typeof entryContextSchema>;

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
