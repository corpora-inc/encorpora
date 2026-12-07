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
 * 4. A page's films: the placeholder, then the app's live player on a
 *    press (library/film-host.ts), and each film's play and end.
 * 5. "Check" panels opened.
 * 6. "See it on the map": a link to the map, which opens the skill's sheet.
 */
import { dismissAsk } from "../library/ask-rule";
import { filmBoxes } from "../library/film-host";
import { flushNow, record, recordLanding } from "../library/collect";
import {
  ASK_ATTR,
  DATA,
  MAP_ARRIVAL_KEY,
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

/** "See it on the map": the link goes to the map, `/pathways`, and this
 * tab hands it the skill whose sheet to open there (MAP_ARRIVAL_KEY, read
 * once by web/nav/map-arrival.ts). A new tab gets the map alone. */
function handMapSkill(link: HTMLAnchorElement) {
  const skill = link.getAttribute(DATA.mapLink);
  if (!skill) return;
  try {
    sessionStorage.setItem(
      MAP_ARRIVAL_KEY,
      JSON.stringify({ skill, at: Date.now() }),
    );
  } catch (error) {
    // The map still opens, without the skill's sheet.
    console.warn("AMP library: the skill wasn’t handed to the map", error);
  }
}

/** Try it free: `/try-it` where answers are taken before an account, else
 * sign-up for the same reason the pitch's sends a visitor there. */
function handOff(place: "ask" | "page") {
  if (place === "ask") record("library_ask_click", { kind });
  record("try_click", { place: "library", ...(skill ? { skill } : {}) });
  keepSignUpIntent({ entry: "pitch-try" });
  void visitAvailable().then((answer) => {
    if (!answer.available)
      record("visit_unavailable", { reason: answer.reason });
    flushNow();
    location.assign(answer.available ? "/try-it" : "/sign-up");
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
    const press = event as MouseEvent;
    const plain =
      !press.metaKey && !press.ctrlKey && !press.shiftKey && press.button === 0;
    const map = target?.closest<HTMLAnchorElement>(`a[${DATA.mapLink}]`);
    if (map) {
      if (plain) handMapSkill(map);
      return;
    }
    const link = target?.closest<HTMLAnchorElement>(`a[${DATA.tryLink}]`);
    if (link && html.getAttribute(ASK_ATTR) !== "member" && plain) {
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

  const place = kind === "film" ? "film" : "skill";
  filmBoxes((film, step) => record("library_video", { film, place, step }));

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
