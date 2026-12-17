/**
 * Browsers that aren't people, recognized by the collector from the request
 * itself, so funnel counts stay counts of people. The address and user agent
 * are read here and never stored; the visitor is marked `automated`.
 *
 * - Meta's ad review loads each ad's landing page and presses its buttons, from
 *   Meta's own address space (57.141.0.0/16, "FB-BLOCK, Meta Route"). Seen in
 *   production on 2026-11-06, 11-09, 11-14 and 11-17: 30 to 50 events each,
 *   Try clicks and sign-up attempts, no session.
 * - Meta's page renderer leaves through its forward proxies (fwdproxy-*.fbsv.net)
 *   with an ordinary desktop user agent. It opens a saved copy of a page without
 *   asking for the page's files, so each visit reports a failed chunk. Two such
 *   visits on 2026-12-17 read as customers the invoice page had failed.
 * - Headless and driven browsers, and crawlers that run pages, say so in their
 *   user agent.
 */
const AUTOMATED_AGENT =
  /HeadlessChrome|\bHeadless\b|PhantomJS|Selenium|WebDriver|Puppeteer|Playwright|facebookexternalhit|meta-external|Facebot|AdsBot-Google|Googlebot|Google-InspectionTool|bingbot|Bytespider|GPTBot|ClaudeBot/i;

/** Meta's own address space, as network and prefix length (ARIN: THEFA-3).
 * People on Facebook's and Instagram's in-app browsers come from their own
 * networks, never from these. */
const META_NETWORKS: readonly (readonly [number, number, number, number])[] = [
  [57, 141, 0, 16],
  [69, 63, 176, 20],
  [69, 171, 224, 19],
  [173, 252, 64, 18],
];

/** An IPv4 address, plain or IPv6-mapped (`::ffff:57.141.0.1`). */
function ipv4(address: string): number[] | null {
  const parts = address.replace(/^::ffff:/i, "").split(".");
  if (parts.length !== 4) return null;
  const octets = parts.map((part) =>
    /^\d{1,3}$/.test(part) ? Number(part) : NaN,
  );
  return octets.every((octet) => octet <= 255) ? octets : null;
}

function inNetwork(
  octets: readonly number[],
  [a, b, c, bits]: readonly [number, number, number, number],
): boolean {
  const mask = 256 - 2 ** (24 - bits);
  return octets[0] === a && octets[1] === b && (octets[2]! & mask) === c;
}

export function automatedClient(
  address: string | undefined,
  userAgent: string | undefined,
): boolean {
  const octets = address ? ipv4(address) : null;
  if (octets && META_NETWORKS.some((network) => inNetwork(octets, network)))
    return true;
  return !!userAgent && AUTOMATED_AGENT.test(userAgent.slice(0, 1024));
}
