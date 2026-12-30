/*
 * The public arcade's page script (docs/public-arcade.md): it counts that
 * the page opened, and starts the player (web/arcade-player.tsx) when a
 * visitor presses the way in. The player's module and stylesheet load when
 * the visitor reaches for it, so a page that is only read costs neither.
 *
 * The page is directed to children: this script and the player load AMP's
 * own files only (src/public-arcade/pages.tsx says why, and what checks it).
 */
import { askGate } from "../library/ask-rule";
import { ASK_ATTR } from "../library/contract";
import { count } from "../public-arcade/count";
import { ARCADE } from "../public-arcade/page-contract";
import type { openPlayer } from "./arcade-player";

type Player = { openPlayer: typeof openPlayer };

const named = (meta: string) => {
  const content = document.querySelector<HTMLMetaElement>(`meta[name="${meta}"]`)?.content;
  if (!content) throw new Error(`The page names no ${meta}`);
  return content;
};

let loading: Promise<Player> | undefined;
function player(): Promise<Player> {
  loading ??= Promise.all([
    import(/* @vite-ignore */ named(ARCADE.playerMeta)) as Promise<Player>,
    new Promise<void>((resolve, reject) => {
      const sheet = document.createElement("link");
      sheet.rel = "stylesheet";
      sheet.href = named(ARCADE.playerCssMeta);
      sheet.onload = () => resolve();
      sheet.onerror = () => reject(new Error(`${sheet.href} did not load`));
      document.head.append(sheet);
    }),
  ])
    .then(([module]) => module)
    .catch((error: unknown) => {
      // The next press asks again.
      loading = undefined;
      throw error;
    });
  return loading;
}

// The gate ran once, before first paint (web/library-gate.ts). A page the
// browser brings back later, or one left open while AMP was used in another
// tab, may be on a device that is a student's by now.
function mayPlay(): boolean {
  const ask = askGate();
  document.documentElement.setAttribute(ASK_ATTR, ask);
  return ask !== "off";
}
addEventListener("pageshow", (event) => {
  // Loaded again, so a game left open over it is gone too.
  if (event.persisted && !mayPlay()) location.reload();
});

const page = document.querySelector(`[${ARCADE.page}]`)?.getAttribute(ARCADE.page);
if (page) count({ page, what: "opened" });

const start = document.querySelector<HTMLElement>(`[${ARCADE.start}]`);
const button = start?.querySelector<HTMLButtonElement>("button");
const line = document.querySelector<HTMLElement>(`[${ARCADE.line}] .arcade-line-free`);
if (start && button && line) {
  const id = start.getAttribute(ARCADE.start)!;
  const freeLine = line.innerHTML;
  const ahead = () =>
    void player().catch((error: unknown) =>
      console.warn("The player did not load ahead of the press", error),
    );
  start.addEventListener("pointerenter", ahead, { once: true });
  button.addEventListener("focus", ahead, { once: true });
  button.addEventListener("click", () => {
    if (start.hasAttribute(ARCADE.state)) return;
    if (!mayPlay()) return;
    start.setAttribute(ARCADE.state, "starting");
    button.setAttribute("aria-busy", "true");
    line.innerHTML = freeLine;
    const broken = (error: unknown) => {
      console.error(`${id} did not start`, error);
      line.textContent =
        "That didn’t start. Check your connection and try again.";
    };
    player()
      .then(({ openPlayer }) =>
        openPlayer(id, button, start.querySelector("img")!.currentSrc, broken),
      )
      .catch(broken)
      .finally(() => {
        start.removeAttribute(ARCADE.state);
        button.removeAttribute("aria-busy");
      });
  });
}
