/** What the poster renderer loads (film/posters.ts): the live player's stage,
 * drawing one film at a time at its poster's moment. */
import "../src/web/app/styles";
import "./film.css";
import { mountExample } from "./example";
import { posterTime, type LiveLesson } from "./player";
import { settledTime } from "./settled-time";
import { Film, WIDE } from "./stage";

const root = document.getElementById("film")!;
let unmounts: (() => void)[] = [];
const fonts = (async () => {
  await document.fonts.ready;
  await Promise.all(
    ["Main", "Math", "AMS", "Size1", "Size2"].map((face) =>
      document.fonts.load(`40px KaTeX_${face}`),
    ),
  );
})();

async function draw(lesson: LiveLesson) {
  await fonts;
  for (const unmount of unmounts) unmount();
  unmounts = [];
  root.replaceChildren();
  const film = new Film(
    root,
    lesson.script,
    lesson.timing,
    (host, shot, actions) =>
      mountExample(lesson.figure, host, shot, actions, (unmount) =>
        unmounts.push(unmount),
      ),
    { checks: false, layout: WIDE },
  );
  film.seek(
    settledTime(
      posterTime(lesson.timing),
      film.shots[1]?.t0 ?? film.duration,
      film.moving(),
    ),
  );
  // A face first used by this film loads now; then the frame it draws in.
  await document.fonts.ready;
  await new Promise((done) =>
    requestAnimationFrame(() => requestAnimationFrame(done)),
  );
}
declare global {
  interface Window {
    __poster: { draw: typeof draw };
  }
}
window.__poster = { draw };
