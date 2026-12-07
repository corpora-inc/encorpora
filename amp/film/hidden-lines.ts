/**
 * An authoring check, run by the page `make.ts` draws (page.tsx), never by
 * the live player, so learners do not download it.
 *
 * On a phone `concealCut` (stage.ts) hides a line whole rather than cut it at
 * the board's edge. A line hidden for as long as it is the newest is never
 * seen, while the voice works it: that is a problem `--dry` names.
 */
import type { Film } from "./stage";

type Item = Film["board"]["items"][number];
type Side = "side" | "top" | "bottom";

/**
 * Lines hidden at every moment from when they are written, for up to `look`
 * seconds (and not past the recap). One moment in view is enough; lines that
 * newer ones push out later are not counted.
 */
export function hiddenWhole(film: Film, look = 6): { it: Item; t: number; side: Side }[] {
  if (film.L.name !== "tall") return [];
  const board = film.board;
  const recap = Math.min(Infinity, ...board.recapItems.map((r) => r.t0));
  const out: { it: Item; t: number; side: Side }[] = [];
  for (const it of board.items) {
    const from = it.t0 + it.dur + 0.05, to = Math.min(from + look, recap, film.duration);
    let first: { t: number; side: Side } | undefined;
    let seen = false;
    for (let t = from; t < to && !seen; t += 0.25) {
      board.draw(t, 1);
      if (board.colOpacity(it.col, t) < 0.5) continue;
      if (it.el.style.visibility !== "hidden") seen = true;
      else if (!first) {
        // drawn hidden, it still has its place: what crosses the board's edge
        const b = board.win.getBoundingClientRect(), r = board.inkBox(it);
        first = { t, side: !r || r.left < b.left - 2 || r.right > b.right + 2 ? "side" : r.top < b.top - 2 ? "top" : "bottom" };
      }
    }
    if (!seen && first) out.push({ it, ...first });
  }
  return out;
}

/** The problem for each line a phone hides whole. */
export function hiddenLineIssues(film: Film): string[] {
  const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  return hiddenWhole(film).map(({ it, t, side }) => {
    const what = it.stack ? `the stack "${it.id ?? ""}"` : `the ${it.kind} "${(it.el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40)}"`;
    const fix = side === "side" ? "Use fewer places or a shorter line, or split the work." : "Leave it on screen longer before the next line, or make it shorter.";
    return `Shot ${it.shot + 1}, at ${clock(t)}: ${what} is hidden on the phone: it reaches past the ${side} of the board, so it never shows. ${fix}`;
  });
}
