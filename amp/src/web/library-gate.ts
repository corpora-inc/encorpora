/*
 * The open library's pre-paint gate (design §4.3): a classic script in each
 * library document's `<head>`, run before the body is parsed, so what it
 * decides is in place before first paint and nothing moves after it.
 * External, since the content policy allows no inline script. Its budget is
 * half a kilobyte (scripts/check-bundle-budget.ts), so it decides only two
 * things:
 *
 * - `data-boot="app"`: this history entry is the app's (its router keys
 *   every entry it touches), so this load is a refresh or a return inside
 *   the map: the app boots over the document at once (web/library-entry.ts).
 * - `data-ask`: the ask slot's state (library/ask-rule.ts).
 */
import { askGate } from "../library/ask-rule";
import { ASK_ATTR, BOOT_ATTR } from "../library/contract";

const html = document.documentElement;
if ((history.state as { __TSR_key?: unknown } | null)?.__TSR_key)
  html.setAttribute(BOOT_ATTR, "app");
// Storage that can't be read (even `localStorage` itself can throw) hides
// the ask, as on a student's device; askGate logs it.
html.setAttribute(ASK_ATTR, askGate(location.pathname));
