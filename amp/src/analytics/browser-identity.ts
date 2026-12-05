import * as z from "zod/mini";
import { entryContextSchema, type EntryContext } from "./entry-context.js";
import {
  MAX_AGE,
  browserEnvironment,
  internalTraffic,
  readCookie,
  sharedDomain,
  visitorIdIn,
  writeCookie,
  type IdentityEnvironment,
} from "./visitor-id.js";
export {
  VISITOR_KEY,
  FIRST_VISIT_KEY,
  TRAFFIC_KEY,
  type IdentityEnvironment,
} from "./visitor-id.js";
const CONTEXT_COOKIE = "amp_analytics_entry";
const CONTEXT_KEY = "amp.analytics.entry";
const storedContextSchema = z.strictObject({
  visitorId: z.uuidv4(),
  context: entryContextSchema,
  expiresAt: z.int().check(z.positive(), z.maximum(Number.MAX_SAFE_INTEGER)),
});
export function createBrowserIdentity(e: IdentityEnvironment) {
  let memory: string | undefined;
  let memoryContext: z.infer<typeof storedContextSchema> | undefined;
  const readContext = (raw: string | undefined | null, visitorId: string) => {
    if (!raw || raw.length > 2048) return;
    try {
      const parsed = storedContextSchema.safeParse(
        JSON.parse(decodeURIComponent(raw)),
      );
      if (
        parsed.success &&
        parsed.data.visitorId === visitorId &&
        parsed.data.expiresAt > e.now()
      )
        return parsed.data;
    } catch {
      /* Ignore malformed storage; never forward its raw contents. */
    }
  };
  return {
    visitor() {
      memory = visitorIdIn(e, memory);
      return memory;
    },
    context(candidate: EntryContext): EntryContext {
      const visitorId = this.visitor();
      const shared = sharedDomain(e)
        ? readContext(readCookie(e, CONTEXT_COOKIE), visitorId)
        : undefined;
      let local: typeof shared;
      try {
        local = readContext(e.storage.getItem(CONTEXT_KEY), visitorId);
      } catch {
        /* Memory fallback. */
      }
      const record = shared ??
        local ??
        (memoryContext?.visitorId === visitorId &&
        memoryContext.expiresAt > e.now()
          ? memoryContext
          : undefined) ?? {
          visitorId,
          context: entryContextSchema.parse(candidate),
          expiresAt: e.now() + MAX_AGE * 1000,
        };
      record.expiresAt = e.now() + MAX_AGE * 1000;
      memoryContext = record;
      const encoded = encodeURIComponent(JSON.stringify(record));
      try {
        e.storage.setItem(CONTEXT_KEY, encoded);
      } catch {
        /* Cookie may still work. */
      }
      writeCookie(e, CONTEXT_COOKIE, encoded);
      return record.context;
    },
    internal() {
      return internalTraffic(e);
    },
  };
}
export function browserIdentity() {
  return createBrowserIdentity(browserEnvironment());
}
