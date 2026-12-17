/**
 * The app's shell (index.html) preloads three KaTeX fonts, so a problem
 * screen loaded at its own address has its formulas' faces before the app's
 * code runs. A document whose first screen shows no math (the pitch at `/`,
 * the school, research and comparison pages, the skill map) leaves them out:
 * at the top of the head they share a phone's first bandwidth with the
 * app's script and stylesheets, for faces nothing on that screen draws.
 * The app starts the fonts itself as it boots
 * (src/web/app/preload-math-fonts.ts), ahead of any screen with math, and
 * KaTeX's stylesheet still loads any face that text uses. So nothing looks
 * different; only the first paint comes sooner.
 */
const mathFontPreload = /<link\b[^>]*\bas="font"[^>]*KaTeX_[^>]*>\s*/g;

/** The shell's math-font preloads, as many as index.html has. */
export const SHELL_MATH_FONTS = 3;

/** `html` without the shell's math-font preloads. `where` names the
 * document for the error when the shell no longer has exactly three. */
export function withoutMathFontPreloads(html: string, where: string): string {
  const found = html.match(mathFontPreload)?.length ?? 0;
  if (found !== SHELL_MATH_FONTS)
    throw new Error(
      `${where}: expected ${SHELL_MATH_FONTS} math font preloads, found ${found}`,
    );
  return html.replace(mathFontPreload, "");
}
