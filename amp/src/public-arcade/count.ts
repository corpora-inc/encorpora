import { COUNTS_PATH, type ArcadeCount } from "./contracts";

/**
 * Counts one thing that happened on a public arcade page (contracts.ts
 * `Counted`): which page, what, and which ask. The server adds one to that
 * day's total and keeps nothing else.
 *
 * These pages are directed to children, so nothing that could recognize a
 * browser again goes with it: no visitor or session id, no referrer, no
 * cookie (16 CFR 312.2, "persistent identifier"; 312.5(a)). That is why it
 * is not the site's funnel (library/collect.ts), which knows a browser by an
 * id it keeps.
 */
export function count(entry: ArcadeCount): void {
  void fetch(COUNTS_PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(entry),
    // An ask taken is a link away: the count outlives the page.
    keepalive: true,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  })
    .then((response) => {
      if (!response.ok)
        console.warn(`The arcade's count was not taken (${response.status})`);
    })
    .catch((error: unknown) => console.warn("The arcade's count was not sent", error));
}
