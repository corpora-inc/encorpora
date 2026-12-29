/** The play triangle's outline, for a drawing that holds other marks too
 * (the bar's Practice, which becomes a pause). In a 16 by 16 box. */
export const PLAY_PATH = "M4.5 2.8v10.4L13 8 4.5 2.8Z";

/** The one play mark: start practice, start a class, play a game, play a
 * film. Its size and color are its place's (a class on it, or the place's
 * own rule for its `svg`); it is filled with the text's color. Imports no
 * stylesheet: lessons draw it under Node too. The pitch film's button keeps a
 * drawing of its own: the pitch page is its own small bundle. */
export function PlayGlyph({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      data-play-glyph=""
    >
      <path d={PLAY_PATH} />
    </svg>
  );
}
