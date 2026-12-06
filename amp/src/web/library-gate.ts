/*
 * The open library's pre-paint gate (design §4.3): a classic script in each
 * library document's `<head>`, run before the body is parsed, so what it
 * decides is in place before first paint and nothing moves after it.
 * External, since the content policy allows no inline script. Its budget is
 * half a kilobyte (scripts/check-bundle-budget.ts), so it decides one thing:
 * `data-ask`, the ask slot's state (library/ask-rule.ts), which also names
 * a signed-in browser (`member`: the header's "Open AMP" for "Sign in").
 *
 * Nothing else: no history entry or earlier visit in the tab ever makes a
 * library address show anything but its own page (no app over it).
 */
import { askGate } from "../library/ask-rule";
import { ASK_ATTR } from "../library/contract";

// Storage that can't be read (even `localStorage` itself can throw) hides
// the ask, as on a student's device; askGate logs it.
document.documentElement.setAttribute(ASK_ATTR, askGate(location.pathname));
