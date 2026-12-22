import {
  googleClickIdentifiersSchema,
  metaClickIdentifiersSchema,
  openaiClickIdentifiersSchema,
  type ClickEvidence,
} from "../../advertising/click-identifiers";
import { cleanArrival } from "./clean-arrival";
import { fundedAttribution } from "./funded-entry";
import { nativeRuntime } from "../native-runtime";
import { keepaliveFetch } from "./keepalive";
import { selfTitledPath } from "../../analytics/page-titles";

export let entryCapture: Promise<unknown> = Promise.resolve();
export function captureOpenAIEntry(): void {
  try {
    // Public landing pages only (home, sign-up, the study's page and the
    // comparisons, the last two with or without a trailing slash), read
    // before the router or any redirect can drop the query string. The
    // server checks the page and canonicalizes it
    // (advertising/ad-click-sources.ts); this stays small for the pitch.
    const path = location.pathname.replace(/\/$/, "");
    if (
      nativeRuntime ||
      location.origin !== "https://amp.corpora.inc" ||
      !(
        ["/", "/sign-up"].includes(location.pathname) ||
        path === "/research/pilot" ||
        selfTitledPath.test(path)
      )
    )
      return;
    const url = new URL(location.href);
    const keys = ["oppref", "gclid", "gbraid", "wbraid", "fbclid"];
    const original = new URLSearchParams(url.search);
    const values = original.getAll("oppref");
    if (keys.some((key) => original.has(key))) {
      // Remove the opaque identifier from the address bar before navigation.
      keys.forEach((key) => url.searchParams.delete(key));
      history.replaceState(
        history.state,
        "",
        url.pathname + url.search + url.hash,
      );
    }
    // From the children's games: nothing is read or sent, not even a no.
    if (cleanArrival()) return;
    const optedOut = (
      navigator as Navigator & { globalPrivacyControl?: boolean }
    ).globalPrivacyControl;
    if (optedOut) {
      void keepaliveFetch("/api/v1/advertising/acquisition", {
        method: "POST",
        credentials: "same-origin",
        signal: AbortSignal.timeout(1500),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optOut: true }),
      }).catch((error: unknown) =>
        console.warn("AMP: the advertising opt-out wasn’t sent", error),
      );
      return;
    }
    if (navigator.webdriver) return;
    const clicks: ClickEvidence[] = [];
    // The server keeps an OpenAI reference only from home or sign-up.
    const parsed =
      values.length === 1
        ? openaiClickIdentifiersSchema.safeParse({ oppref: values[0] })
        : null;
    if (parsed?.success)
      clicks.push({ provider: "openai", identifiers: parsed.data });
    const googleFields = ["gclid", "gbraid", "wbraid"];
    if (googleFields.every((key) => original.getAll(key).length <= 1)) {
      const google = googleClickIdentifiersSchema.safeParse(
        Object.fromEntries(
          googleFields
            .filter((key) => original.has(key))
            .map((key) => [key, original.get(key)]),
        ),
      );
      if (google.success)
        clicks.push({ provider: "google", identifiers: google.data });
    }
    if (original.getAll("fbclid").length === 1) {
      const meta = metaClickIdentifiersSchema.safeParse({
        fbclid: original.get("fbclid"),
      });
      if (meta.success)
        clicks.push({ provider: "meta", identifiers: meta.data });
    }
    if (!clicks.length) return;
    entryCapture = keepaliveFetch("/api/v1/advertising/acquisition", {
      method: "POST",
      credentials: "same-origin",
      signal: AbortSignal.timeout(1500),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourcePath: location.pathname,
        clicks,
        labels: fundedAttribution(Object.fromEntries(original)),
      }),
    }).catch((error: unknown) =>
      console.warn("AMP: the ad click wasn’t recorded", error),
    );
  } catch (error) {
    // Acquisition must never interrupt the app.
    console.warn("AMP: the ad click wasn’t read", error);
  }
}
