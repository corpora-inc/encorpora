/** One live player for learner routes and the review page. The audio is its clock. */
import "./film.css";
import "./live.css";
import { Film, TALL, WIDE, type Layout } from "./stage";
import { mountExample } from "./example";
import { captionCues, type Cue } from "./captions";
import type { Script, Timing } from "./schema";
import { WAVE_PATH } from "../src/web/ui/Loading";

export type LiveLesson = {
  id: string;
  title: string;
  script: Script;
  timing: Timing;
  /** The template's example, for {example: true} shots. A shot's own scene is in `script`. */
  figure: unknown;
};
export type PlayerOptions = {
  dataUrl: string;
  audioUrl: string;
  title?: string;
  duration?: number;
  /** A text link out (the review page's "All"). */
  backHref?: string;
  backLabel?: string;
  onBack?: () => void;
  /** The film is an overlay over the screen it was opened from: ✕ closes it
   * there (the learner route), never an in-page "Back to …". */
  close?: { href: string; onClose: () => void };
  fullscreen?: boolean;
  /** Called as playback starts and stops (the learner route counts it as
   * attention). */
  onPlayingChange?: (playing: boolean) => void;
  /** Called when the film plays to its end. */
  onEnded?: () => void;
  /** "Report this film" (the learner route): a flag in the controls that
   * pauses the film and hands over the moment it was pressed. Absent: no
   * flag. */
  report?: (moment: { seconds: number; layout: Layout["name"] }) => void;
  /** Play as soon as the picture and the narration are ready (a page whose
   * own play button opened the player). A browser that holds it for a press
   * leaves the film at its poster, as without it. */
  autoplay?: boolean;
  /** The element to play the narration through, when the host made one in
   * the press that opened the player (a browser lets that element play). */
  audio?: HTMLAudioElement;
  /** Called when the film can't load or play, as its message shows. */
  onError?: () => void;
};
export const filmClock = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  parent: HTMLElement,
  text = "",
) {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  parent.appendChild(node);
  return node;
}

/** The poster's moment: the end of the film's first shot, its picture
 * complete before the next shot clears it (a third of the way in when the
 * timing names no shot). */
export function posterTime(timing: Timing) {
  const end = timing.shots[0]?.at(-1)?.end;
  const at = typeof end === "number" ? end - 0.1 : timing.duration / 3;
  return Math.max(0, Math.min(timing.duration, at));
}

/** Returns synchronously so route changes can cancel even the first fetch. */
export function mountFilmPlayer(
  host: HTMLElement,
  options: PlayerOptions,
): () => void {
  // Framed from the first paint: the poster's title is where it stays when
  // the picture comes in under it.
  const shell = el("section", "live framed", host);
  shell.tabIndex = -1;
  shell.setAttribute("aria-label", options.title ?? "Lesson film");
  const frame = el("div", "live-frame", shell);
  const scale = el("div", "live-scale", frame);
  const root = el("div", "", scale);
  root.id = "film";
  const poster = el("div", "live-poster", frame);
  const title = el(
    "h1",
    "live-poster-title",
    poster,
    options.title ?? "Lesson film",
  );
  const meta = el(
    "p",
    "live-poster-meta",
    poster,
    options.duration ? filmClock(options.duration) : "",
  );
  const cover = el("button", "live-cover", frame);
  cover.setAttribute("aria-label", "Play lesson film");
  const status = el("div", "live-status", frame);
  status.setAttribute("role", "status");
  const wave = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  wave.setAttribute("class", "amp-wave");
  wave.setAttribute("viewBox", "0 0 44 28");
  wave.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(wave.namespaceURI, "path");
  path.setAttribute("d", WAVE_PATH);
  wave.appendChild(path);
  status.appendChild(wave);
  const message = el("p", "", status);
  const retry = el("button", "live-retry", status, "Retry");
  retry.hidden = true;
  // Captions: the narration's words under the picture, where they cover
  // none of it. The band is there only while captions are on.
  const captions = el("div", "live-captions", shell);
  captions.hidden = true;
  const captionWords = captions.appendChild(document.createTextNode(""));
  const bar = el("div", "live-bar", shell);
  const toggle = el("button", "live-toggle", bar);
  toggle.setAttribute("aria-label", "Play");
  const scrub = el("input", "live-scrub", bar);
  scrub.type = "range";
  scrub.min = "0";
  scrub.max = String(options.duration ?? 1);
  scrub.step = "0.1";
  scrub.value = "0";
  scrub.setAttribute("aria-label", "Film position");
  const time = el("span", "live-time", bar);
  const clock = time.appendChild(
    document.createTextNode(`0:00 / ${filmClock(options.duration ?? 0)}`),
  );
  const controls = el("div", "live-tools", bar);
  const speedWrap = el("div", "live-speed-wrap", controls);
  const speed = el("button", "live-speed", speedWrap, "1×");
  speed.title = "Change playback speed";
  speed.setAttribute("aria-label", "Playback speed: 1×");
  speed.setAttribute("aria-haspopup", "menu");
  speed.setAttribute("aria-expanded", "false");
  const speedMenu = el("div", "live-speed-menu", speedWrap);
  speedMenu.setAttribute("role", "menu");
  speedMenu.hidden = true;
  // A switch, as a video player's own: pressed while captions show.
  const cc = el("button", "live-cc", controls, "CC");
  cc.type = "button";
  cc.title = "Captions";
  cc.setAttribute("aria-label", "Captions");
  cc.setAttribute("aria-pressed", "false");
  // An icon, as the flag and ✕ are: the corners point out to enter full
  // screen and in to leave it. Its name says which.
  const fullscreen = el("button", "live-fullscreen", controls);
  fullscreen.type = "button";
  fullscreen.hidden =
    options.fullscreen === false || !document.fullscreenEnabled;
  const corners = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  corners.setAttribute("viewBox", "0 0 24 24");
  corners.setAttribute("aria-hidden", "true");
  const cornersPath = document.createElementNS(corners.namespaceURI, "path");
  corners.appendChild(cornersPath);
  fullscreen.appendChild(corners);
  /** The element full screen now. Safari before 16.4 says it only with the
   * webkit prefix. */
  const fullscreenNow = () =>
    document.fullscreenElement ??
    (document as Document & { webkitFullscreenElement?: Element | null })
      .webkitFullscreenElement ??
    null;
  /** The button follows the real state: Esc and the browser's own exit
   * leave full screen without it. */
  const showFullscreen = () => {
    const on = fullscreenNow() === shell;
    const name = on ? "Exit full screen" : "Full screen";
    fullscreen.setAttribute("aria-label", name);
    fullscreen.title = name;
    cornersPath.setAttribute(
      "d",
      on
        ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"
        : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
    );
  };
  showFullscreen();
  document.addEventListener("fullscreenchange", showFullscreen);
  document.addEventListener("webkitfullscreenchange", showFullscreen);
  const plainClick = (event: MouseEvent) =>
    !event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0;
  if (options.backHref && options.backLabel) {
    const back = el("a", "live-back", controls, options.backLabel);
    back.href = options.backHref;
    back.onclick = (event) => {
      if (options.onBack && plainClick(event)) {
        event.preventDefault();
        options.onBack();
      }
    };
  }
  if (options.report) {
    const report = options.report;
    // An icon, never a label that could wrap; its name says what it does.
    const flag = el("button", "live-flag", controls);
    flag.type = "button";
    flag.setAttribute("aria-label", "Report this film");
    flag.title = "Report this film";
    const mark = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    mark.setAttribute("viewBox", "0 0 24 24");
    mark.setAttribute("aria-hidden", "true");
    for (const d of ["M6 21V3.5", "M6 4.5h11l-2.6 4 2.6 4H6"]) {
      const line = document.createElementNS(mark.namespaceURI, "path");
      line.setAttribute("d", d);
      mark.appendChild(line);
    }
    flag.appendChild(mark);
    flag.onclick = () => {
      // The moment is where the film stands now: paused there, so closing
      // the report returns to the same frame.
      audio.pause();
      const seconds =
        Number.isFinite(audio.currentTime) && audio.currentTime > 0
          ? audio.currentTime
          : t;
      report({
        seconds: Math.max(0, Math.min(duration, seconds)),
        layout:
          layout?.name ??
          (frame.clientHeight > frame.clientWidth ? "tall" : "wide"),
      });
    };
  }
  if (options.close) {
    const { href, onClose } = options.close;
    const close = el("a", "live-close", controls);
    close.href = href;
    close.setAttribute("aria-label", "Close film");
    close.title = "Close";
    const mark = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    mark.setAttribute("viewBox", "0 0 20 20");
    mark.setAttribute("aria-hidden", "true");
    const cross = document.createElementNS(mark.namespaceURI, "path");
    cross.setAttribute("d", "M5 5l10 10M15 5L5 15");
    mark.appendChild(cross);
    close.appendChild(mark);
    close.onclick = (event) => {
      if (!plainClick(event)) return;
      event.preventDefault();
      onClose();
    };
  }
  const audio = options.audio ?? document.createElement("audio");
  shell.appendChild(audio);
  audio.preload = "auto";
  let disposed = false,
    film: Film | undefined,
    lesson: LiveLesson | undefined,
    /** The poster's picture: a real frame of the film (its first shot,
     * finished), shown until the film is played or moved. */
    posterAt = 0;
  const unplayed = () =>
    !shell.classList.contains("started") && !shell.classList.contains("moved");
  const showPoster = () => {
    if (unplayed()) film?.seek(posterAt);
  };
  let layout: Layout | undefined,
    t = 0,
    duration = options.duration ?? 1,
    raf = 0;
  let abort: AbortController | undefined;
  const unmounts: (() => void)[] = [];
  const clearFigures = () => {
    unmounts.splice(0).forEach((unmount) => unmount());
  };
  const disable = (value: boolean) => {
    toggle.disabled = cover.disabled = scrub.disabled = value;
  };
  const waiting = (text: string) => {
    status.hidden = false;
    message.textContent = text;
    retry.hidden = true;
    wave.style.display = "";
    status.classList.add("is-loading");
  };
  const fail = (text: string) => {
    if (disposed) return;
    audio.pause();
    disable(true);
    console.error("Lesson film playback failed.");
    status.hidden = false;
    status.classList.remove("is-loading");
    wave.style.display = "none";
    message.textContent = text;
    retry.hidden = false;
    options.onError?.();
  };
  /** The stage's transform as last set. Read back from the style it comes
   * rounded (CSSOM keeps six digits), and the stage would move a fraction of
   * a pixel each time it is put back. */
  let staged = "";
  const stage = (transform: string) => {
    staged = transform;
    scale.style.transform = transform;
  };
  const fit = () => {
    if (!layout) return;
    const k = Math.min(
      frame.clientWidth / layout.w,
      frame.clientHeight / layout.h,
    );
    stage(
      `translate(${(frame.clientWidth - layout.w * k) / 2}px, ${(frame.clientHeight - layout.h * k) / 2}px) scale(${k})`,
    );
  };
  // A film being built a step at a time, before it is first shown, and what
  // waits for it.
  let pending: Film | undefined;
  let built: (() => void) | undefined;
  // The build's next step runs as a task of its own: a message, which a
  // background tab does not throttle the way it does timers.
  const steps = new MessageChannel();
  let nextStep: (() => void) | undefined;
  steps.port1.onmessage = () => {
    const step = nextStep;
    nextStep = undefined;
    step?.();
  };
  const later = (step: () => void) => {
    nextStep = step;
    steps.port2.postMessage(null);
  };
  /** Builds the film for the frame's shape. `sliced`: the first build of a
   * lesson, run a step at a time between tasks (the stage hidden until it is
   * done, as nothing showed while it was built in one go); a film already
   * showing is replaced at once, as before. */
  const build = (sliced = false) => {
    if (!lesson || disposed) return;
    const next = frame.clientHeight > frame.clientWidth ? TALL : WIDE;
    if ((film || pending) && next === layout) {
      if (film) fit();
      return;
    }
    const slice = sliced || !!pending;
    nextStep = undefined;
    pending = undefined;
    clearFigures();
    layout = next;
    stage("none");
    scale.style.width = `${next.w}px`;
    scale.style.height = `${next.h}px`;
    root.replaceChildren();
    const made = new Film(
      root,
      lesson.script,
      lesson.timing,
      (host, shot, actions) =>
        mountExample(lesson!.figure, host, shot, actions, (unmount) =>
          unmounts.push(unmount),
        ),
      // The shots on screen are fitted as they are first drawn, the rest a
      // step at a time between frames (fitAhead), each as it is while the
      // film is built: on the unscaled stage.
      { checks: false, layout: next, lazy: true, measure: unscaled },
    );
    const show = () => {
      pending = undefined;
      film = made;
      root.style.opacity = "";
      duration = made.duration;
      scrub.max = String(duration);
      fit();
      made.seek(unplayed() ? posterAt : t);
      fitAhead();
      const waiter = built;
      built = undefined;
      waiter?.();
    };
    if (!slice) {
      show();
      return;
    }
    pending = made;
    root.style.opacity = "0";
    const at = unplayed() ? posterAt : t;
    const run = () => {
      if (disposed || pending !== made) return;
      try {
        const start = performance.now();
        while (made.prepare(at))
          if (performance.now() - start > 30) {
            later(run);
            return;
          }
        show();
      } catch (error) {
        pending = undefined;
        console.error("Lesson film: the picture could not be built.", error);
        fail("The lesson picture could not load. Please retry.");
      }
    };
    run();
  };
  /** Work that measures the stage, run with it unscaled as when it is built. */
  const unscaled = (work: () => void) => {
    scale.style.transform = "none";
    try {
      work();
    } finally {
      scale.style.transform = staged;
    }
  };
  // Fitting the shots not yet on screen, nearest the playhead first: one
  // drawn moment per step, in idle time, so no task holds the page.
  let ahead = 0;
  const idle =
    typeof requestIdleCallback === "function"
      ? (run: (deadline?: IdleDeadline) => void) =>
          requestIdleCallback(run, { timeout: 100 })
      : (run: (deadline?: IdleDeadline) => void) => window.setTimeout(run, 16);
  const stopIdle = (id: number) =>
    typeof cancelIdleCallback === "function"
      ? cancelIdleCallback(id)
      : clearTimeout(id);
  const fitAhead = () => {
    stopIdle(ahead);
    const current = film;
    const run = (deadline?: IdleDeadline) => {
      ahead = 0;
      if (disposed || !current || current !== film) return;
      try {
        let more = current.step(t);
        while (more && deadline && deadline.timeRemaining() > 8)
          more = current.step(t);
        if (more) ahead = idle(run);
      } catch (error) {
        console.error("Lesson film: a shot could not be fitted.", error);
        fail("The lesson picture could not load. Please retry.");
      }
    };
    ahead = idle(run);
  };
  let cues: Cue[] = [];
  let cueAt = 0;
  /** The caption for the film's moment. Its text changes only when the cue
   * does, as the clock's (see below). The search starts from the last cue
   * shown: a film plays forward. */
  const caption = () => {
    let words = "";
    if (!captions.hidden && cues.length) {
      if (cueAt >= cues.length || cues[cueAt]!.start > t) cueAt = 0;
      while (cueAt + 1 < cues.length && cues[cueAt + 1]!.start <= t) cueAt++;
      const cue = cues[cueAt]!;
      if (cue.start <= t && t < cue.end) words = cue.text;
    }
    if (captionWords.data !== words) captionWords.data = words;
  };
  const setCaptions = (on: boolean, keep = true) => {
    captions.hidden = !on;
    cc.setAttribute("aria-pressed", String(on));
    caption();
    if (!keep) return;
    try {
      localStorage.setItem("live-captions", on ? "on" : "off");
    } catch (error) {
      console.warn("Lesson film: the captions choice could not be kept.", error);
    }
  };
  cc.onclick = () => setCaptions(captions.hidden);
  try {
    setCaptions(localStorage.getItem("live-captions") === "on", false);
  } catch (error) {
    console.warn("Lesson film: the kept captions choice could not be read.", error);
  }
  const draw = (value: number) => {
    t = Math.max(0, Math.min(duration, value));
    try {
      film?.seek(t);
    } catch (error) {
      console.error("Lesson film: a frame could not be drawn.", error);
      fail("The lesson picture could not load. Please retry.");
    }
    scrub.value = String(t);
    scrub.style.setProperty("--live-done", `${(100 * t) / duration}%`);
    scrub.setAttribute(
      "aria-valuetext",
      `${filmClock(t)} of ${filmClock(duration)}`,
    );
    // The clock's own text changes, only when its reading does. Replacing the
    // span's text every frame inserts a node into the page, and the app's
    // :has() rules then restyle the whole document (every element of a large
    // film) on every frame.
    const reading = `${filmClock(t)} / ${filmClock(duration)}`;
    if (clock.data !== reading) clock.data = reading;
    caption();
    shell.classList.toggle("moved", t > 0.05);
  };
  let wasPlaying = false;
  const state = () => {
    const playing = !audio.paused && !audio.ended;
    if (playing !== wasPlaying) {
      wasPlaying = playing;
      options.onPlayingChange?.(playing);
    }
    shell.classList.toggle("playing", playing);
    if (playing) shell.classList.add("started");
    toggle.setAttribute("aria-label", playing ? "Pause" : "Play");
    cover.setAttribute(
      "aria-label",
      playing ? "Pause lesson film" : "Play lesson film",
    );
    cancelAnimationFrame(raf);
    if (playing) tick();
  };
  const tick = () => {
    if (disposed) return;
    draw(audio.currentTime);
    if (!audio.paused) raf = requestAnimationFrame(tick);
  };
  const flip = () => {
    if (audio.ended || t >= duration - 0.05) audio.currentTime = 0;
    if (audio.paused)
      void audio
        .play()
        .catch(() =>
          fail(
            "The narration could not start. Check your connection and retry.",
          ),
        );
    else audio.pause();
  };
  toggle.onclick = cover.onclick = flip;
  scrub.oninput = () => {
    audio.currentTime = Number(scrub.value);
    draw(audio.currentTime);
  };
  audio.onplay = audio.onpause = state;
  audio.onended = () => {
    draw(duration);
    state();
    options.onEnded?.();
  };
  audio.onseeked = () => draw(audio.currentTime);
  // Before a film shows, the lesson is what is loading.
  audio.onwaiting = () => {
    if (film) waiting("Loading narration…");
  };
  audio.onplaying = () => {
    status.hidden = true;
  };
  audio.onerror = () =>
    fail("The narration could not load. Check your connection and retry.");
  let autoplay = !!options.autoplay;
  /** The film shows and its narration can play: the controls work, and a
   * film asked to start on its own starts, once. */
  const playable = () => {
    disable(false);
    status.hidden = true;
    if (autoplay && audio.paused) {
      autoplay = false;
      void audio.play().catch((error: unknown) => {
        console.warn("Lesson film: the browser held playback for a press.", error);
      });
    }
  };
  audio.oncanplay = () => {
    if (film) playable();
  };
  const rates = [0.75, 1, 1.25, 1.5, 2];
  const setRate = (rate: number) => {
    // Loading narration (a new film, a retry) resets the element's speed to
    // its default speed: the default is the chosen speed too, or a stored
    // speed shows on the button and the film plays at 1×.
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    audio.preservesPitch = true;
    speed.textContent = `${rate}×`;
    speed.setAttribute("aria-label", `Playback speed: ${rate}×`);
    for (const button of speedMenu.querySelectorAll("button"))
      button.setAttribute(
        "aria-checked",
        String(Number(button.dataset.rate) === rate),
      );
    try {
      localStorage.setItem("live-speed", String(rate));
    } catch (error) {
      console.warn("Lesson film: the speed could not be kept.", error);
    }
  };
  const closeSpeed = () => {
    speedMenu.hidden = true;
    speedWrap.classList.remove("is-open");
    speed.setAttribute("aria-expanded", "false");
  };
  for (const rate of rates) {
    const button = el("button", "live-speed-option", speedMenu, `${rate}×`);
    button.dataset.rate = String(rate);
    button.setAttribute("role", "menuitemradio");
    button.onclick = () => {
      setRate(rate);
      closeSpeed();
      speed.focus();
    };
  }
  let savedRate = 1;
  try {
    const value = Number(localStorage.getItem("live-speed"));
    if (rates.includes(value)) savedRate = value;
  } catch (error) {
    console.warn("Lesson film: the kept speed could not be read.", error);
  }
  setRate(savedRate);
  speed.onclick = () => {
    const open = speedMenu.hidden;
    speedMenu.hidden = !open;
    speedWrap.classList.toggle("is-open", open);
    speed.setAttribute("aria-expanded", String(open));
  };
  shell.addEventListener("pointerdown", (event) => {
    if (!speedWrap.contains(event.target as Node)) closeSpeed();
  });
  speedWrap.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeSpeed();
      speed.focus();
      event.stopPropagation();
    }
  });
  fullscreen.onclick = () => {
    const leaving = !!fullscreenNow();
    const operation = leaving
      ? document.exitFullscreen()
      : shell.requestFullscreen();
    void operation.catch((error: unknown) => {
      console.error(
        `Lesson film full screen could not ${leaving ? "close" : "open"}.`,
        error,
      );
    });
  };
  const keydown = (event: KeyboardEvent) => {
    if (
      event.key === " " &&
      !(event.target as HTMLElement).closest("input, button, a") &&
      !toggle.disabled
    ) {
      event.preventDefault();
      flip();
    }
  };
  shell.addEventListener("keydown", keydown);
  const observer = new ResizeObserver(() => {
    try {
      build();
    } catch (error) {
      console.error("Lesson film: the picture could not be rebuilt.", error);
      fail("The lesson picture could not load. Please retry.");
    }
  });
  observer.observe(frame);
  async function load() {
    abort?.abort();
    const controller = new AbortController();
    abort = controller;
    audio.pause();
    disable(true);
    waiting("Loading lesson…");
    try {
      const response = await fetch(options.dataUrl, {
        signal: controller.signal,
        credentials: "omit",
      });
      if (!response.ok) throw new Error("Film data unavailable");
      const data = (await response.json()) as LiveLesson;
      await document.fonts.ready;
      await Promise.all(
        [
          "KaTeX_Main",
          "KaTeX_Math",
          "KaTeX_AMS",
          "KaTeX_Size1",
          "KaTeX_Size2",
        ].map((font) => document.fonts.load(`40px ${font}`).catch(() => null)),
      );
      if (disposed || controller.signal.aborted) return;
      lesson = data;
      film = undefined;
      posterAt = posterTime(data.timing);
      cues = captionCues(data.timing, data.script);
      cueAt = 0;
      title.textContent = data.title;
      meta.textContent = filmClock(data.timing.duration);
      shell.setAttribute("aria-label", data.title);
      // The narration loads while the picture is built.
      audio.src = options.audioUrl;
      audio.load();
      audio.currentTime = t;
      // A build left from an earlier load (a retry) gives way to this one.
      nextStep = undefined;
      pending = undefined;
      built?.();
      const shown = new Promise<void>((resolve) => {
        built = resolve;
      });
      build(true);
      await shown;
      if (disposed || controller.signal.aborted) return;
      draw(t);
      showPoster();
      shell.classList.add("ready");
      // What the narration did meanwhile, as its events say once a film shows.
      if (audio.error)
        fail("The narration could not load. Check your connection and retry.");
      else if (audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA)
        playable();
      else waiting("Loading narration…");
    } catch (error) {
      if (!disposed && !controller.signal.aborted) {
        console.error("Lesson film: the lesson could not load.", error);
        fail("The lesson could not load. Check your connection and retry.");
      }
    }
  }
  retry.onclick = () => {
    void load();
  };
  void load();
  shell.focus({ preventScroll: true });
  return () => {
    disposed = true;
    abort?.abort();
    observer.disconnect();
    document.removeEventListener("fullscreenchange", showFullscreen);
    document.removeEventListener("webkitfullscreenchange", showFullscreen);
    cancelAnimationFrame(raf);
    stopIdle(ahead);
    nextStep = undefined;
    steps.port1.close();
    pending = undefined;
    audio.onplay =
      audio.onpause =
      audio.onended =
      audio.onerror =
      audio.oncanplay =
      audio.onwaiting =
      audio.onplaying =
      audio.onseeked =
        null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    clearFigures();
    shell.remove();
    // Nothing keeps the film's stage alive once it is closed.
    film = undefined;
    lesson = undefined;
  };
}
