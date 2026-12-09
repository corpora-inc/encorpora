/** The address parameters an ad's click arrives with on a library page
 * (as on AMP's other landing pages, web/lib/openai-acquisition.ts). The
 * library's script loads the capture (web/library-ad-click.ts) only when
 * one is there. No dependencies: the library's script carries this. */
export const AD_CLICK_KEYS = [
  "oppref",
  "gclid",
  "gbraid",
  "wbraid",
  "fbclid",
] as const;

export const carriesAdClick = (search: string) => {
  const query = new URLSearchParams(search);
  return AD_CLICK_KEYS.some((key) => query.has(key));
};
