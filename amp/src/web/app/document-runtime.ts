import { errorDetails } from "../../analytics/error-details";
import { startRuntimeRecovery } from "../lib/chunk-recovery";
import { takeArrivalWord } from "../lib/clean-arrival";
import { captureOpenAIEntry } from "../lib/openai-acquisition";
import { startEngagement } from "../lib/engagement";
import {
  screenOf,
  trackClientError,
  trackGooglePage,
  trackSessionStart,
} from "../lib/analytics";
import { watchForNewRelease } from "../lib/app-recovery";
import { discardStalePurchaseReturn } from "../purchase-return";
import { STATIC_PAINT_ATTRIBUTE } from "../static-paint-rule";

export const reportRender = (boundary: "caught" | "uncaught") => (error: unknown) =>
  trackClientError({
    ...errorDetails(error, undefined, location.origin),
    kind: "render",
    boundary,
    screen: screenOf(location.pathname),
  });

type DocumentRuntime = { engagement: ReturnType<typeof startEngagement> };
let runtime: DocumentRuntime | undefined;

/**
 * What every AMP document runs once, whichever entry starts it: the app
 * (`app/boot.tsx`), or the light home document (`home-entry.tsx`), whose app
 * then takes these over instead of starting its own.
 */
export function startDocumentRuntime(): DocumentRuntime {
  if (runtime) return runtime;
  // The page's words for readers that never run the app (docs/seo.md),
  // never painted here: the app paints the page itself, and the copy would
  // repeat its ids. A copy that is the page's first paint (the gate said
  // `on`) stays until the app's screen is up beneath it (app/static-paint.ts).
  if (document.documentElement.getAttribute(STATIC_PAINT_ATTRIBUTE) !== "on")
    for (const words of document.querySelectorAll("[data-static-words]"))
      words.remove();
  // After consent-entry has removed any private fragment from the URL.
  discardStalePurchaseReturn();
  takeArrivalWord();
  startRuntimeRecovery();
  captureOpenAIEntry();
  const engagement = startEngagement({ awaitRoute: true });
  trackGooglePage();
  trackSessionStart();
  watchForNewRelease();
  return (runtime = { engagement });
}
