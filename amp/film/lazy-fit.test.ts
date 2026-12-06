/**
 * The live player fits each shot when it is first needed, and the rest a step
 * at a time between frames (`Film` with `lazy`), not all while the film is
 * built: a large film used to hold the page for minutes on a slow computer.
 * The film itself is built a step at a time before it first shows (`prepare`).
 * A shot fitted late must be fitted exactly as one fitted up front. Real
 * exports are built both ways in Chrome, at both layouts; every shot's pose
 * and the whole stage's markup at moments across each film must match.
 */
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";
import { secureChromium } from "../browser-security.mjs";

const FIX = fileURLToPath(new URL("./fixtures/frame/", import.meta.url));
const FILMS = readdirSync(FIX)
  .filter((name) => name.endsWith(".json"))
  .map((name) => name.slice(0, -5));

let server: ViteDevServer;
let browser: Browser;
let origin = "";

beforeAll(async () => {
  server = await createServer({
    configFile: fileURLToPath(new URL("./vite.live.config.ts", import.meta.url)),
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0 },
  });
  await server.listen();
  const addr = server.httpServer?.address();
  origin = `http://127.0.0.1:${addr && typeof addr === "object" ? addr.port : 0}`;
  browser = await secureChromium(chromium).launch();
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 30_000);

test.each(FILMS)("a shot fitted late is fitted as one fitted up front: %s", async (id) => {
  const lesson = JSON.parse(readFileSync(`${FIX}${id}.json`, "utf8"));
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    // The kit's own page, for its styles and fonts; the player it mounts is not used.
    await page.goto(`${origin}/live.html`, { waitUntil: "domcontentloaded" });
    const got = await page.evaluate(async (lesson) => {
      // A string, so the test runner leaves the page's own imports alone.
      const load = (path: string) => (0, eval)(`import(${JSON.stringify(path)})`);
      const { Film, TALL, WIDE } = (await load("/stage.ts")) as typeof import("./stage");
      const { mountExample } = (await load("/example.tsx")) as typeof import("./example");
      const { posterTime } = (await load("/player.ts")) as typeof import("./player");
      await document.fonts.ready;
      await Promise.all(
        ["KaTeX_Main", "KaTeX_Math", "KaTeX_AMS", "KaTeX_Size1", "KaTeX_Size2"].map((font) =>
          document.fonts.load(`40px ${font}`).catch(() => null),
        ),
      );
      document.body.replaceChildren();
      // The player's frame: the stage sits at its top left, scaled to fit.
      const shell = document.createElement("section");
      shell.className = "live ready";
      const frame = document.createElement("div");
      frame.className = "live-frame";
      const scale = document.createElement("div");
      scale.className = "live-scale";
      const root = document.createElement("div");
      root.id = "film";
      scale.append(root);
      frame.append(scale);
      shell.append(frame);
      document.body.append(shell);
      const fitted = "translate(31px, 17px) scale(0.6)";
      const unscaled = (work: () => void) => {
        const transform = scale.style.transform;
        scale.style.transform = "none";
        try {
          work();
        } finally {
          scale.style.transform = transform;
        }
      };
      // Clip and React ids count up across films; name them by first use.
      const normal = (html: string) => {
        const names = new Map<string, string>();
        return html.replace(/film-clip-\d+|«[^»]+»|:r[0-9a-z]+:/g, (id) => {
          if (!names.has(id)) names.set(id, `id${names.size}`);
          return names.get(id)!;
        });
      };
      const out: Record<string, { poses: unknown[]; frames: string[] }> = {};
      for (const layout of [WIDE, TALL]) {
        const moments = (film: InstanceType<typeof Film>) => {
          const at = [posterTime(lesson.timing)];
          for (const s of film.shots) {
            const end = Math.min(s.t1, film.duration);
            at.push(s.t0 + 0.05, (s.t0 + end) / 2, end - 0.1);
          }
          at.push(film.duration);
          return at.map((t) => Math.max(0, Math.min(film.duration, t)));
        };
        const build = (lazy: boolean) => {
          const unmounts: (() => void)[] = [];
          scale.style.transform = "none";
          scale.style.width = `${layout.w}px`;
          scale.style.height = `${layout.h}px`;
          root.replaceChildren();
          const film = new Film(
            root,
            lesson.script,
            lesson.timing,
            (host, shot, actions) => mountExample(lesson.figure, host, shot, actions, (u) => unmounts.push(u)),
            lazy ? { checks: false, layout, lazy: true, measure: unscaled } : { checks: false, layout },
          );
          scale.style.transform = fitted;
          return { film, unmounts };
        };
        const record = (film: InstanceType<typeof Film>) => ({
          poses: film.shots.map((s) => s.pose),
          frames: moments(film).map((t) => {
            film.seek(t);
            // What shows: a hidden shot keeps whatever it last drew, and the
            // order attributes were first set in does not draw.
            const shown = root.cloneNode(true) as HTMLElement;
            for (const shot of shown.querySelectorAll<HTMLElement>(".film-shot"))
              if (shot.style.visibility === "hidden") {
                shot.replaceChildren();
                shot.style.removeProperty("opacity");
              }
            for (const el of [shown, ...shown.querySelectorAll("*")]) {
              const attrs = [...el.attributes].map((a) => [a.name, a.value] as const).sort(([a], [b]) => (a < b ? -1 : 1));
              for (const [name] of attrs) el.removeAttribute(name);
              for (const [name, value] of attrs) el.setAttribute(name, value);
            }
            return normal(shown.innerHTML);
          }),
        });
        const eager = build(false);
        // The same openings as the lazy film below: the poster, then a jump.
        eager.film.seek(posterTime(lesson.timing));
        eager.film.seek(eager.film.duration * 0.6);
        const upFront = record(eager.film);
        eager.unmounts.forEach((u) => u());
        const late = build(true);
        // As the player: built and its poster's shots fitted a step at a
        // time, the poster, a jump far ahead (fitted on the spot), then the
        // rest between frames.
        let preparing = 0;
        while (late.film.prepare(posterTime(lesson.timing))) preparing++;
        late.film.seek(posterTime(lesson.timing));
        late.film.seek(late.film.duration * 0.6);
        let steps = 0;
        while (late.film.step(late.film.duration * 0.6)) steps++;
        const lazy = record(late.film);
        late.unmounts.forEach((u) => u());
        out[`${layout.name}:eager`] = upFront;
        out[`${layout.name}:lazy`] = { ...lazy, poses: [...lazy.poses, { steps, preparing }] };
      }
      return out;
    }, lesson);
    expect(errors).toEqual([]);
    for (const layout of ["wide", "tall"]) {
      const eager = got[`${layout}:eager`]!, lazy = got[`${layout}:lazy`]!;
      expect(lazy.poses.slice(0, -1)).toEqual(eager.poses);
      // Built in more than one step.
      expect((lazy.poses.at(-1) as { preparing: number }).preparing).toBeGreaterThan(1);
      expect(eager.frames.length).toBeGreaterThan(2);
      eager.frames.forEach((html, i) => {
        // Where they part, with some markup either side.
        const got = lazy.frames[i]!;
        let at = 0;
        while (at < html.length && html[at] === got[at]) at++;
        expect(got.slice(Math.max(0, at - 240), at + 160), `${layout} moment ${i}`).toBe(html.slice(Math.max(0, at - 240), at + 160));
      });
    }
  } finally {
    await page.close();
  }
}, 180_000);
