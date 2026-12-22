/**
 * Whether AMP's games and avatar maker are on the web for anyone to play
 * with no account (docs/public-arcade.md). Off: no page is built, nothing
 * links to one, the sitemap has none, and the server answers none of their
 * requests.
 *
 * The web build and the server both read this one word, so turning the
 * arcade on is one line here. `AMP_PUBLIC_ARCADE` (`on` or `off`) says
 * otherwise for one build or one server: a preview, a test.
 */
export const PUBLIC_ARCADE: boolean = false;

export function publicArcadeOn(
  env: Record<string, string | undefined>,
): boolean {
  const said = env.AMP_PUBLIC_ARCADE?.trim();
  if (!said) return PUBLIC_ARCADE;
  if (said === "on") return true;
  if (said === "off") return false;
  throw new Error(`AMP_PUBLIC_ARCADE is "on" or "off"; "${said}" is neither`);
}
