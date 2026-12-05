/*
 * The open library's script (design §2.4): every library document runs it,
 * and no app. No React and no zod (the build stands stubs in for the two,
 * which the modules it shares with the app import but this never calls);
 * its budget is 8 KB gzip
 * (scripts/check-bundle-budget.ts). The page reads in full without it.
 *
 * 1. The ask card: seen, followed, or "Not now" (library/ask-rule.ts), and
 *    what Try it free says (`data-visit`).
 * 2. The hand-off to `/try-it`, as the pitch's Try it free does it
 *    (features/pitch/TryFree.tsx): to `/try-it` where this server takes
 *    answers before an account, else to sign-up, which learns why.
 * 3. First-party events (library/collect.ts).
 * 4. A library video's play and end.
 * 5. "Check" panels opened.
 * 6. "See it on the map": the app boots over the page, at the same address.
 */
import { dismissAsk } from "../library/ask-rule";
import { flushNow, record, recordLanding } from "../library/collect";
import {
  ASK_ATTR,
  BOOT_ATTR,
  DATA,
  LIBRARY_CLASS,
  VISIT_ATTR,
  type LibraryKind,
  type VisitLabel,
} from "../library/contract";
import { visitAvailable } from "./features/pitch/visit-available";
import { visitPresence } from "./features/try/visit-store";
import { keepSignUpIntent } from "./lib/program-choice";

const html = document.documentElement;
const main = document.querySelector<HTMLElement>(`[${DATA.kind}]`);
const kind = (main?.getAttribute(DATA.kind) ?? "skill") as LibraryKind;
const skill = main?.getAttribute(DATA.skill) ?? undefined;
const band = main?.getAttribute(DATA.band) ?? undefined;

/** The app, over this page: its stylesheets first, so its first paint is
 * styled, then its entry, which routes this same address. The library's
 * content steps aside; on a failure it comes back, and the error is logged. */
let booting: Promise<void> | undefined;
function bootApp(): Promise<void> {
  return (booting ??= (async () => {
    html.setAttribute(BOOT_ATTR, "app");
    try {
      const entry = document
        .querySelector<HTMLMetaElement>(`meta[name="${DATA.appEntryMeta}"]`)
        ?.content;
      if (!entry) throw new Error("This page names no app entry");
      const sheets = [
        ...document.querySelectorAll<HTMLMetaElement>(
          `meta[name="${DATA.appCssMeta}"]`,
        ),
      ].map((meta) => meta.content);
      await Promise.all(
        sheets.map(
          (href) =>
            new Promise<void>((resolve, reject) => {
              const link = document.createElement("link");
              link.rel = "stylesheet";
              link.href = href;
              link.onload = () => resolve();
              link.onerror = () => reject(new Error(`${href} didn't load`));
              document.head.append(link);
            }),
        ),
      );
      // The library's own sheets would restyle the app's elements; its
      // content steps aside (its sheet hid it already on a refresh).
      for (const link of document.querySelectorAll<HTMLLinkElement>(
        "link[data-library-css]",
      ))
        link.disabled = true;
      for (const child of document.body.children)
        (child as HTMLElement).hidden = true;
      document.body.classList.remove(LIBRARY_CLASS);
      const root = document.createElement("div");
      root.id = "root";
      document.body.prepend(root);
      await import(/* @vite-ignore */ entry);
    } catch (error) {
      console.error("AMP library: the map didn’t open", error);
      html.removeAttribute(BOOT_ATTR);
      document.getElementById("root")?.remove();
      for (const child of document.body.children)
        (child as HTMLElement).hidden = false;
      document.body.classList.add(LIBRARY_CLASS);
      for (const link of document.querySelectorAll<HTMLLinkElement>(
        "link[data-library-css]",
      ))
        link.disabled = false;
      booting = undefined;
    }
  })());
}

/** Try it free: `/try-it` where answers are taken before an account, else
 * sign-up for the same reason the pitch's sends a visitor there. */
function handOff(place: "ask" | "page") {
  if (place === "ask") record("library_ask_click", { kind });
  record("try_click", { place: "library", ...(skill ? { skill } : {}) });
  keepSignUpIntent({ entry: "pitch-try" });
  void visitAvailable().then((available) => {
    if (!available) record("visit_unavailable", { reason: "unavailable" });
    flushNow();
    location.assign(available ? "/try-it" : "/sign-up");
  });
}

function foldAsk(slot: HTMLElement) {
  slot.style.height = `${slot.offsetHeight}px`;
  slot.setAttribute("data-ask-folding", "");
  requestAnimationFrame(() => {
    slot.style.height = "0px";
    slot.style.marginTop = "0px";
  });
  const done = () => {
    slot.hidden = true;
    slot.removeAttribute("style");
  };
  slot.addEventListener("transitionend", done, { once: true });
  // Reduced motion has no transition to end.
  setTimeout(done, 400);
}

function start() {
  if (html.getAttribute(BOOT_ATTR) === "app") {
    void bootApp();
    return;
  }
  // What Try it free says, from the visit this browser holds. Its links sit
  // below the first screen, so the words settle before they are seen.
  try {
    const visit = visitPresence();
    const label: VisitLabel = !visit
      ? "fresh"
      : visit.done
        ? "result"
        : "resume";
    html.setAttribute(VISIT_ATTR, label);
  } catch (error) {
    console.warn("AMP library: the visit couldn’t be read", error);
  }
  recordLanding();
  record("library_view", {
    kind,
    ...(band ? { band: band as never } : {}),
    ...(skill ? { skill } : {}),
  });

  document.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    const link = target?.closest<HTMLAnchorElement>(`a[${DATA.tryLink}]`);
    if (
      link &&
      html.getAttribute(ASK_ATTR) !== "member" &&
      !(event as MouseEvent).metaKey &&
      !(event as MouseEvent).ctrlKey &&
      !(event as MouseEvent).shiftKey &&
      (event as MouseEvent).button === 0
    ) {
      event.preventDefault();
      handOff(link.getAttribute(DATA.tryLink) === "ask" ? "ask" : "page");
      return;
    }
    const dismiss = target?.closest(`[${DATA.askDismiss}]`);
    const slot = dismiss?.closest<HTMLElement>(`[${DATA.askSlot}]`);
    if (slot) {
      dismissAsk();
      record("library_ask_dismiss", { kind });
      foldAsk(slot);
      return;
    }
    if (target?.closest(`[${DATA.mapBoot}]`)) void bootApp();
  });

  // A "Check" opened, once a panel.
  for (const panel of document.querySelectorAll<HTMLDetailsElement>(
    `details[${DATA.check}]`,
  ))
    panel.addEventListener(
      "toggle",
      () => {
        if (!panel.open || !skill) return;
        record("library_check", {
          skill,
          index: Number(panel.getAttribute(DATA.check)),
        });
      },
      { once: true },
    );

  for (const video of document.querySelectorAll<HTMLVideoElement>(
    `video[${DATA.video}]`,
  )) {
    const film = video.getAttribute(DATA.video)!;
    const place = kind === "film" ? "film" : "skill";
    video.addEventListener(
      "play",
      () => record("library_video", { film, place, step: "play" }),
      { once: true },
    );
    video.addEventListener(
      "ended",
      () => record("library_video", { film, place, step: "complete" }),
      { once: true },
    );
  }

  // The ask card seen: once, when half of it is on screen.
  const slot = document.querySelector<HTMLElement>(`[${DATA.askSlot}]`);
  if (
    slot &&
    html.getAttribute(ASK_ATTR) === "card" &&
    "IntersectionObserver" in window
  ) {
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        record("library_ask_view", { kind });
      },
      { threshold: 0.5 },
    );
    seen.observe(slot);
  }
  // No request to `/api/v1/visit` until Try it free is chosen: a class
  // reading these pages from one address must not spend the visit allowance
  // its students' visits need (server/visit/routes.ts).
}

try {
  start();
} catch (error) {
  console.error("AMP library: the page script stopped", error);
}
