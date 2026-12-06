/*
 * The open library's film player: the app's own live player (film/player.ts),
 * which draws the film in the browser from its published data and plays
 * its narration. A separate module (scripts/build-library.tsx), loaded only
 * when a visitor reaches for a film (src/library/film-host.ts), so a page
 * costs nothing for its film until then.
 */
export { mountFilmPlayer } from "../../film/player";
